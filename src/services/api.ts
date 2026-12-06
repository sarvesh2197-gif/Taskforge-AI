import type {
  AnalysisProgressEvent,
  Challenge,
  FileSnippet,
  ReferenceSolution,
  RepositoryInfo,
  TestSuiteArtifact,
  ValidationReport,
} from '../types/taskforge';

export class ApiClientError extends Error {
  code?: string;
  status?: number;

  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
  }
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new ApiClientError(
      `Server returned an unreadable response (HTTP ${res.status}).`,
      'INVALID_SERVER_RESPONSE',
      res.status
    );
  }

  if (!res.ok) {
    const errObj = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
    const msg =
      typeof errObj.error === 'string' && errObj.error.trim()
        ? errObj.error
        : `Request failed with HTTP ${res.status}.`;
    const code = typeof errObj.code === 'string' ? errObj.code : undefined;
    throw new ApiClientError(msg, code, res.status);
  }

  return body as T;
}

/**
 * Streams real server-side progress steps during repository inspection & analysis.
 */
export async function analyzeRepositoryWithProgress(
  url: string,
  onProgress: (event: AnalysisProgressEvent) => void
): Promise<{ repository: RepositoryInfo; fileContext: FileSnippet[] }> {
  const response = await fetch('/api/repository/analyze', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify({ url }),
  });

  const contentType = response.headers.get('content-type') ?? '';
  if (!response.ok && !contentType.includes('text/event-stream')) {
    await parseJsonResponse(response);
  }

  if (!contentType.includes('text/event-stream') || !response.body) {
    return parseJsonResponse<{ repository: RepositoryInfo; fileContext: FileSnippet[] }>(response);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalResult: { repository: RepositoryInfo; fileContext: FileSnippet[] } | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';

    for (const part of parts) {
      const dataLines = part
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim());
      if (dataLines.length === 0) continue;

      let event: AnalysisProgressEvent;
      try {
        event = JSON.parse(dataLines.join('\n')) as AnalysisProgressEvent;
      } catch {
        continue;
      }

      onProgress(event);

      if (event.type === 'error') {
        throw new ApiClientError(
          event.error || 'Repository analysis failed.',
          event.code || 'ANALYSIS_ERROR'
        );
      }

      if (event.type === 'complete' && event.payload) {
        finalResult = event.payload;
      }
    }
  }

  if (!finalResult) {
    throw new ApiClientError(
      'Repository analysis stream ended before returning results. Please retry.',
      'INCOMPLETE_STREAM'
    );
  }

  return finalResult;
}

export async function generateChallengesApi(
  repository: RepositoryInfo,
  fileContext: FileSnippet[]
): Promise<Challenge[]> {
  const res = await fetch('/api/challenges/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repository, fileContext }),
  });
  const data = await parseJsonResponse<{ challenges: Challenge[] }>(res);
  return data.challenges;
}

export async function generateReferenceSolutionApi(
  repository: RepositoryInfo,
  fileContext: FileSnippet[],
  challenge: Challenge
): Promise<ReferenceSolution> {
  const res = await fetch('/api/solution/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ repository, fileContext, challenge }),
  });
  const data = await parseJsonResponse<{ solution: ReferenceSolution }>(res);
  return data.solution;
}

export async function generateTestsApi(
  repository: RepositoryInfo,
  fileContext: FileSnippet[],
  challenge: Challenge,
  referenceSolution?: ReferenceSolution | null
): Promise<TestSuiteArtifact> {
  const res = await fetch('/api/tests/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      repository,
      fileContext,
      challenge,
      referenceSolution: referenceSolution ?? null,
    }),
  });
  const data = await parseJsonResponse<{ testSuite: TestSuiteArtifact }>(res);
  return data.testSuite;
}

export async function runValidationApi(
  repository: RepositoryInfo,
  challenge: Challenge,
  solution?: ReferenceSolution | null,
  testSuite?: TestSuiteArtifact | null
): Promise<ValidationReport> {
  const res = await fetch('/api/validation/run', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      repository,
      challenge,
      solution: solution ?? null,
      testSuite: testSuite ?? null,
    }),
  });
  const data = await parseJsonResponse<{ report: ValidationReport }>(res);
  return data.report;
}
