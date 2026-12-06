import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  AnalysisProgressEvent,
  Challenge,
  FileSnippet,
  ReferenceSolution,
  RepositoryInfo,
  TestSuiteArtifact,
} from './src/types/taskforge.ts';
import {
  GEMINI_MODEL,
  GeminiServiceError,
  analyzeRepositoryWithGemini,
  generateChallengesWithGemini,
  generateReferenceSolutionWithGemini,
  generateTestsWithGemini,
} from './server/gemini.ts';
import { GitHubError, inspectPublicPythonRepository } from './server/github.ts';
import { runArtifactValidation } from './server/validator.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function sendApiError(res: Response, err: unknown) {
  if (err instanceof GitHubError || err instanceof GeminiServiceError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
    });
    return;
  }
  const message =
    err instanceof Error ? err.message : 'An unexpected server error occurred.';
  res.status(500).json({
    error: message,
    code: 'INTERNAL_SERVER_ERROR',
  });
}

function sendSseEvent(res: Response, event: AnalysisProgressEvent) {
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

function isValidRepositoryInfo(obj: unknown): obj is RepositoryInfo {
  if (!obj || typeof obj !== 'object') return false;
  const r = obj as Record<string, unknown>;
  return (
    typeof r.owner === 'string' &&
    typeof r.name === 'string' &&
    typeof r.url === 'string' &&
    Array.isArray(r.fileTree) &&
    Boolean(r.analysis && typeof r.analysis === 'object')
  );
}

function isValidChallenge(obj: unknown): obj is Challenge {
  if (!obj || typeof obj !== 'object') return false;
  const c = obj as Record<string, unknown>;
  return (
    typeof c.id === 'string' &&
    typeof c.title === 'string' &&
    typeof c.problemStatement === 'string' &&
    Array.isArray(c.requirements) &&
    Array.isArray(c.acceptanceCriteria)
  );
}

function sanitizeFileSnippets(raw: unknown): FileSnippet[] {
  if (!Array.isArray(raw)) return [];
  const valid: FileSnippet[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Record<string, unknown>;
    if (typeof s.path === 'string' && typeof s.content === 'string') {
      valid.push({
        path: s.path,
        content: s.content,
        sizeBytes: typeof s.sizeBytes === 'number' ? s.sizeBytes : Buffer.byteLength(s.content, 'utf8'),
        isTest: Boolean(s.isTest),
        truncated: Boolean(s.truncated),
      });
    }
  }
  return valid;
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      model: GEMINI_MODEL,
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY?.trim() &&
          process.env.GEMINI_API_KEY.trim() !== 'MY_GEMINI_API_KEY'
      ),
    });
  });

  // 1. POST /api/repository/analyze (supports SSE real-time progress or JSON)
  app.post('/api/repository/analyze', async (req: Request, res: Response) => {
    const wantsStream = req.headers.accept?.includes('text/event-stream') ?? false;
    const url = typeof req.body?.url === 'string' ? req.body.url : '';

    if (wantsStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
    }

    const emit = (event: AnalysisProgressEvent) => {
      if (wantsStream && !res.writableEnded) {
        sendSseEvent(res, event);
      }
    };

    try {
      const inspected = await inspectPublicPythonRepository(url, (stage, status, message) => {
        emit({ type: 'progress', stage, status, message });
      });

      emit({
        type: 'progress',
        stage: 'preparing_context',
        status: 'running',
        message: 'Preparing codebase context and synthesizing architecture summary with Gemini...',
      });

      const { analysis, metadata } = await analyzeRepositoryWithGemini({
        owner: inspected.owner,
        name: inspected.name,
        url: inspected.url,
        defaultBranch: inspected.defaultBranch,
        description: inspected.description,
        detectedLanguage: inspected.detectedLanguage,
        fileTree: inspected.fileTree,
        allTestFiles: inspected.allTestFiles,
        snippets: inspected.snippets,
        analysisLimited: inspected.analysisLimited,
        limitNotice: inspected.limitNotice,
      });

      const repository: RepositoryInfo = {
        owner: inspected.owner,
        name: inspected.name,
        url: inspected.url,
        defaultBranch: inspected.defaultBranch,
        description: inspected.description,
        detectedLanguage: inspected.detectedLanguage,
        inspectedFiles: inspected.snippets.map((s) => s.path),
        testFiles: inspected.allTestFiles,
        fileTree: inspected.fileTree,
        totalFilesInRepo: inspected.totalFilesInRepo,
        analysisLimited: inspected.analysisLimited,
        limitNotice: inspected.limitNotice,
        totalBytesSentToAi: inspected.totalBytesSentToAi,
        analysis,
        metadata,
      };

      emit({
        type: 'progress',
        stage: 'preparing_context',
        status: 'completed',
        message: 'Codebase context ready.',
      });

      if (wantsStream) {
        emit({
          type: 'complete',
          payload: {
            repository,
            fileContext: inspected.snippets,
          },
        });
        res.end();
      } else {
        res.json({
          repository,
          fileContext: inspected.snippets,
        });
      }
    } catch (err) {
      if (wantsStream) {
        const message =
          err instanceof Error ? err.message : 'Repository analysis failed unexpectedly.';
        const code =
          err instanceof GitHubError || err instanceof GeminiServiceError
            ? err.code
            : 'ANALYSIS_ERROR';
        emit({
          type: 'error',
          error: message,
          code,
        });
        res.end();
      } else {
        sendApiError(res, err);
      }
    }
  });

  // 2. POST /api/challenges/generate
  app.post('/api/challenges/generate', async (req: Request, res: Response) => {
    try {
      const { repository, fileContext } = req.body ?? {};
      if (!isValidRepositoryInfo(repository)) {
        res.status(400).json({
          error: 'Valid analyzed repository context is required to generate challenges.',
          code: 'INVALID_REQUEST',
        });
        return;
      }
      const snippets = sanitizeFileSnippets(fileContext);
      if (snippets.length === 0) {
        res.status(400).json({
          error: 'Repository source file excerpts are required to generate grounded challenges.',
          code: 'MISSING_FILE_CONTEXT',
        });
        return;
      }

      const challenges = await generateChallengesWithGemini({
        repository,
        fileContext: snippets,
      });

      res.json({ challenges });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 3. POST /api/solution/generate
  app.post('/api/solution/generate', async (req: Request, res: Response) => {
    try {
      const { repository, fileContext, challenge } = req.body ?? {};
      if (!isValidRepositoryInfo(repository) || !isValidChallenge(challenge)) {
        res.status(400).json({
          error: 'Valid repository context and selected challenge are required.',
          code: 'INVALID_REQUEST',
        });
        return;
      }
      const snippets = sanitizeFileSnippets(fileContext);

      const solution = await generateReferenceSolutionWithGemini({
        repository,
        fileContext: snippets,
        challenge,
      });

      res.json({ solution });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 4. POST /api/tests/generate
  app.post('/api/tests/generate', async (req: Request, res: Response) => {
    try {
      const { repository, fileContext, challenge, referenceSolution } = req.body ?? {};
      if (!isValidRepositoryInfo(repository) || !isValidChallenge(challenge)) {
        res.status(400).json({
          error: 'Valid repository context and selected challenge are required.',
          code: 'INVALID_REQUEST',
        });
        return;
      }
      const snippets = sanitizeFileSnippets(fileContext);

      const testSuite = await generateTestsWithGemini({
        repository,
        fileContext: snippets,
        challenge,
        referenceSolution: (referenceSolution as ReferenceSolution | null | undefined) ?? null,
      });

      res.json({ testSuite });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // 5. POST /api/validation/run (Artifact-level validation only — NO code execution)
  app.post('/api/validation/run', (req: Request, res: Response) => {
    try {
      const { repository, challenge, solution, testSuite } = req.body ?? {};
      if (!isValidRepositoryInfo(repository) || !isValidChallenge(challenge)) {
        res.status(400).json({
          error: 'Repository info and challenge specification are required for validation.',
          code: 'INVALID_REQUEST',
        });
        return;
      }

      const report = runArtifactValidation({
        repository,
        challenge,
        solution: (solution as ReferenceSolution | null | undefined) ?? null,
        testSuite: (testSuite as TestSuiteArtifact | null | undefined) ?? null,
      });

      res.json({ report });
    } catch (err) {
      sendApiError(res, err);
    }
  });

  // Catch unknown API routes as JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
  });

  // Frontend serving (Vite dev middleware or built dist/)
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(503).send('Application build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TaskForge AI server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start TaskForge AI server:', err);
  process.exit(1);
});
