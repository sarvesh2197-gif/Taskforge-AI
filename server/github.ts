import type { FileSnippet } from '../src/types/taskforge.ts';

export const MAX_INSPECTED_FILES = 40;
export const MAX_FILE_SIZE_BYTES = 30 * 1024; // 30 KB per file
export const MAX_TOTAL_TEXT_BYTES = 100 * 1024; // 100 KB total sent to Gemini
const GITHUB_FETCH_TIMEOUT_MS = 15_000;
const RAW_FILE_TIMEOUT_MS = 10_000;

export class GitHubError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 400, code = 'GITHUB_ERROR') {
    super(message);
    this.name = 'GitHubError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export interface ParsedGitHubRepo {
  owner: string;
  repo: string;
  normalizedUrl: string;
}

const VALID_SEGMENT_RE = /^[A-Za-z0-9._-]+$/;

/**
 * Validates and normalizes a public GitHub repository URL.
 * Only accepts standard github.com/owner/repo URLs (blocks SSRF and unsupported hosts).
 */
export function parseGitHubUrl(rawInput: string): ParsedGitHubRepo {
  if (typeof rawInput !== 'string') {
    throw new GitHubError('Please provide a valid GitHub repository URL.', 400, 'INVALID_URL');
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new GitHubError('Repository URL cannot be empty.', 400, 'EMPTY_URL');
  }

  let candidate = trimmed;
  if (/^(www\.)?github\.com\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new GitHubError(
      'Malformed URL. Enter a standard public GitHub URL such as https://github.com/owner/repository.',
      400,
      'MALFORMED_URL'
    );
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new GitHubError(
      'Unsupported URL protocol. Use an https://github.com/owner/repository URL.',
      400,
      'UNSUPPORTED_PROTOCOL'
    );
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') {
    throw new GitHubError(
      `Unsupported host "${parsed.hostname}". TaskForge AI currently supports public github.com repositories only.`,
      400,
      'NON_GITHUB_HOST'
    );
  }

  if (parsed.username || parsed.password) {
    throw new GitHubError(
      'Credentials in repository URLs are not permitted. Submit a public repository URL without embedded tokens.',
      400,
      'URL_CREDENTIALS_DISALLOWED'
    );
  }

  const segments = parsed.pathname
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length < 2) {
    throw new GitHubError(
      'Incomplete GitHub URL. Provide both owner and repository name, e.g. https://github.com/owner/repository.',
      400,
      'INCOMPLETE_GITHUB_URL'
    );
  }

  // Allow standard owner/repo or owner/repo.git; reject deep non-repo paths like /issues/1 or /pull/2
  if (segments.length > 2) {
    throw new GitHubError(
      'Unsupported GitHub URL format. Submit the root repository URL (https://github.com/owner/repository) without subpaths.',
      400,
      'UNSUPPORTED_URL_FORMAT'
    );
  }

  const owner = segments[0];
  let repo = segments[1];
  if (repo.endsWith('.git')) {
    repo = repo.slice(0, -4);
  }

  if (
    !owner ||
    !repo ||
    owner === '.' ||
    owner === '..' ||
    repo === '.' ||
    repo === '..' ||
    !VALID_SEGMENT_RE.test(owner) ||
    !VALID_SEGMENT_RE.test(repo)
  ) {
    throw new GitHubError(
      'Invalid GitHub owner or repository name in URL.',
      400,
      'INVALID_REPO_NAME'
    );
  }

  return {
    owner,
    repo,
    normalizedUrl: `https://github.com/${owner}/${repo}`,
  };
}

function buildGitHubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'TaskForge-AI-MVP',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchGitHubApiJson<T>(endpointPath: string): Promise<T> {
  const url = `https://api.github.com${endpointPath}`;
  let response: Response;
  try {
    response = await fetch(url, {
      headers: buildGitHubHeaders(),
      signal: AbortSignal.timeout(GITHUB_FETCH_TIMEOUT_MS),
    });
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    throw new GitHubError(
      isTimeout
        ? 'Timed out while contacting the GitHub API. Please try again.'
        : 'Unable to reach GitHub API. Check network connectivity and try again.',
      504,
      'GITHUB_NETWORK_ERROR'
    );
  }

  if (response.status === 404) {
    throw new GitHubError(
      'Repository not found or inaccessible. Confirm the repository exists and is public.',
      404,
      'REPO_NOT_FOUND'
    );
  }

  if (response.status === 403 || response.status === 429) {
    const remaining = response.headers.get('x-ratelimit-remaining');
    const resetHeader = response.headers.get('x-ratelimit-reset');
    if (remaining === '0' || response.status === 429) {
      let resetNote = '';
      if (resetHeader) {
        const resetDate = new Date(Number(resetHeader) * 1000);
        if (!Number.isNaN(resetDate.getTime())) {
          resetNote = ` Rate limit resets at ${resetDate.toLocaleTimeString()}.`;
        }
      }
      throw new GitHubError(
        `GitHub API rate limit exceeded for unauthenticated requests.${resetNote} Try again shortly or set an optional GITHUB_TOKEN in the server environment.`,
        429,
        'GITHUB_RATE_LIMIT'
      );
    }
    throw new GitHubError(
      'GitHub refused access to this repository (HTTP 403). Confirm it is a public repository.',
      403,
      'GITHUB_FORBIDDEN'
    );
  }

  if (!response.ok) {
    throw new GitHubError(
      `GitHub API returned an unexpected error (HTTP ${response.status}).`,
      502,
      'GITHUB_UPSTREAM_ERROR'
    );
  }

  return (await response.json()) as T;
}

interface GitHubRepoApiResponse {
  name: string;
  full_name: string;
  private: boolean;
  description: string | null;
  default_branch: string;
  language: string | null;
  size: number;
  archived: boolean;
  html_url: string;
  owner: {
    login: string;
  };
}

interface GitHubTreeItem {
  path: string;
  mode: string;
  type: 'blob' | 'tree' | 'commit';
  size?: number;
  sha: string;
}

interface GitHubTreeApiResponse {
  sha: string;
  truncated: boolean;
  tree: GitHubTreeItem[];
}

const EXCLUDED_DIR_SEGMENTS = new Set([
  '.git',
  'node_modules',
  'venv',
  '.venv',
  'env',
  '.env',
  '__pycache__',
  'dist',
  'build',
  '.next',
  '.tox',
  '.mypy_cache',
  '.pytest_cache',
  '.ruff_cache',
  '.eggs',
  'eggs',
  'htmlcov',
  'site-packages',
  'vendor',
  '.idea',
  '.vscode',
  '.github',
  'docs/_build',
]);

const EXCLUDED_FILENAMES = new Set([
  'poetry.lock',
  'pipfile.lock',
  'uv.lock',
  'pdm.lock',
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'composer.lock',
  'cargo.lock',
  'gemfile.lock',
  '.ds_store',
]);

const BINARY_OR_SKIPPED_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.bmp', '.tiff', '.svg',
  '.pdf', '.zip', '.tar', '.gz', '.bz2', '.xz', '.7z', '.rar', '.whl',
  '.pyc', '.pyo', '.pyd', '.so', '.dylib', '.dll', '.exe', '.bin', '.o', '.a',
  '.db', '.sqlite', '.sqlite3', '.parquet', '.feather', '.pkl', '.pickle',
  '.pt', '.pth', '.onnx', '.h5', '.hdf5', '.npy', '.npz',
  '.woff', '.woff2', '.ttf', '.otf', '.eot',
  '.mp3', '.wav', '.ogg', '.mp4', '.mov', '.avi', '.mkv',
  '.min.js', '.min.css', '.map',
]);

const CONFIG_PRIORITY_FILES = new Set([
  'readme.md',
  'readme.rst',
  'readme.txt',
  'pyproject.toml',
  'setup.py',
  'setup.cfg',
  'requirements.txt',
]);

export function isExcludedPath(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  const segments = lower.split('/');

  for (let i = 0; i < segments.length - 1; i++) {
    if (EXCLUDED_DIR_SEGMENTS.has(segments[i]) || segments[i].endsWith('.egg-info')) {
      return true;
    }
  }

  const filename = segments[segments.length - 1];
  if (EXCLUDED_FILENAMES.has(filename)) {
    return true;
  }

  if (filename.endsWith('.min.js') || filename.endsWith('.min.css')) {
    return true;
  }

  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx !== -1) {
    const ext = filename.slice(dotIdx);
    if (BINARY_OR_SKIPPED_EXTENSIONS.has(ext)) {
      return true;
    }
  }

  return false;
}

export function isTestFilePath(filePath: string): boolean {
  const lower = filePath.toLowerCase();
  const segments = lower.split('/');
  const filename = segments[segments.length - 1];
  if (!filename.endsWith('.py')) return false;

  if (
    filename.startsWith('test_') ||
    filename.endsWith('_test.py') ||
    filename === 'conftest.py' ||
    filename === 'tests.py'
  ) {
    return true;
  }
  return segments.some((s) => s === 'tests' || s === 'test' || s === 'testing');
}

function scorePythonFile(item: GitHubTreeItem): number {
  const path = item.path;
  const lower = path.toLowerCase();
  const depth = path.split('/').length;
  const filename = lower.split('/').pop() ?? '';
  let score = 100 - depth * 8;

  // Prefer core source folders
  if (lower.startsWith('src/') || lower.startsWith('app/') || lower.startsWith('lib/')) {
    score += 18;
  }
  // Slightly deprioritize examples/benchmarks/scripts/migrations
  if (
    lower.includes('/examples/') ||
    lower.startsWith('examples/') ||
    lower.includes('/benchmarks/') ||
    lower.includes('/migrations/') ||
    lower.startsWith('docs/')
  ) {
    score -= 40;
  }
  // Prefer substantive Python files over tiny __init__.py
  const size = item.size ?? 0;
  if (filename === '__init__.py' && size < 250) {
    score -= 35;
  } else if (size >= 300 && size <= 12_000) {
    score += 15;
  } else if (size > 12_000 && size <= MAX_FILE_SIZE_BYTES) {
    score += 6;
  }

  return score;
}

async function fetchRawFileContent(
  owner: string,
  repo: string,
  branch: string,
  filePath: string
): Promise<string | null> {
  const encodedPath = filePath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const url = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(
    repo
  )}/${encodeURIComponent(branch)}/${encodedPath}`;

  try {
    const headers: Record<string, string> = {
      'User-Agent': 'TaskForge-AI-MVP',
    };
    const token = process.env.GITHUB_TOKEN?.trim();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(RAW_FILE_TIMEOUT_MS),
    });

    if (!res.ok) {
      return null;
    }

    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_FILE_SIZE_BYTES) {
      return null;
    }

    const bytes = new Uint8Array(arrayBuffer);
    // Reject binary files containing null bytes in the first 4 KB
    const checkLen = Math.min(bytes.length, 4096);
    for (let i = 0; i < checkLen; i++) {
      if (bytes[i] === 0) {
        return null;
      }
    }

    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return null;
  }
}

export interface InspectedRepositoryData {
  owner: string;
  name: string;
  url: string;
  defaultBranch: string;
  description?: string;
  detectedLanguage: string;
  fileTree: string[];
  totalFilesInRepo: number;
  allTestFiles: string[];
  snippets: FileSnippet[];
  analysisLimited: boolean;
  limitNotice?: string;
  totalBytesSentToAi: number;
}

export async function inspectPublicPythonRepository(
  rawUrl: string,
  onProgress?: (stage: 'connecting' | 'structure' | 'reading_files', status: 'running' | 'completed', message: string) => void
): Promise<InspectedRepositoryData> {
  const parsed = parseGitHubUrl(rawUrl);

  // Step 1: Connecting to GitHub & fetching metadata
  onProgress?.('connecting', 'running', `Connecting to GitHub for ${parsed.owner}/${parsed.repo}...`);
  const meta = await fetchGitHubApiJson<GitHubRepoApiResponse>(
    `/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`
  );

  if (meta.private) {
    throw new GitHubError(
      'Private repositories are not supported. TaskForge AI MVP supports public GitHub repositories only.',
      403,
      'PRIVATE_REPO'
    );
  }

  const defaultBranch = meta.default_branch || 'main';
  onProgress?.(
    'connecting',
    'completed',
    `Connected to ${meta.owner.login}/${meta.name} (branch: ${defaultBranch})`
  );

  // Step 2: Inspecting repository structure
  onProgress?.('structure', 'running', `Fetching recursive file tree on branch "${defaultBranch}"...`);
  const treeResp = await fetchGitHubApiJson<GitHubTreeApiResponse>(
    `/repos/${encodeURIComponent(meta.owner.login)}/${encodeURIComponent(
      meta.name
    )}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`
  );

  const allBlobs = treeResp.tree.filter((item) => item.type === 'blob' && !isExcludedPath(item.path));
  const allPythonBlobs = allBlobs.filter((item) => item.path.toLowerCase().endsWith('.py'));

  if (allPythonBlobs.length === 0) {
    const langLabel = meta.language || 'Unknown';
    throw new GitHubError(
      `No Python (.py) source files were found in ${meta.owner.login}/${meta.name} (detected language: ${langLabel}). TaskForge AI MVP currently supports public Python repositories.`,
      422,
      'UNSUPPORTED_LANGUAGE'
    );
  }

  const allTestFiles = allPythonBlobs
    .filter((item) => isTestFilePath(item.path))
    .map((item) => item.path);

  const nonTestPythonBlobs = allPythonBlobs.filter((item) => !isTestFilePath(item.path));
  const testPythonBlobs = allPythonBlobs.filter((item) => isTestFilePath(item.path));

  // Select top config/doc files (at most 3, max 15 KB each so source code dominates)
  const configBlobs = allBlobs
    .filter((item) => {
      const lower = item.path.toLowerCase();
      return !lower.includes('/') && CONFIG_PRIORITY_FILES.has(lower) && (item.size ?? 0) <= 15 * 1024;
    })
    .slice(0, 3);

  const limitReasons: string[] = [];
  if (treeResp.truncated) {
    limitReasons.push('GitHub truncated the recursive file tree because the repository is very large.');
  }

  const oversizedPython = allPythonBlobs.filter((item) => (item.size ?? 0) > MAX_FILE_SIZE_BYTES);
  if (oversizedPython.length > 0) {
    limitReasons.push(
      `${oversizedPython.length} Python file(s) exceeded the ${Math.round(MAX_FILE_SIZE_BYTES / 1024)} KB per-file limit and were skipped.`
    );
  }

  const eligibleSource = nonTestPythonBlobs
    .filter((item) => (item.size ?? 0) <= MAX_FILE_SIZE_BYTES)
    .sort((a, b) => scorePythonFile(b) - scorePythonFile(a));

  const eligibleTests = testPythonBlobs
    .filter((item) => (item.size ?? 0) <= MAX_FILE_SIZE_BYTES)
    .sort((a, b) => scorePythonFile(b) - scorePythonFile(a));

  // Budget up to MAX_INSPECTED_FILES (40): up to 3 config files, up to 10 test files, remainder source files
  const maxTests = Math.min(eligibleTests.length, 10);
  const maxSource = Math.max(1, MAX_INSPECTED_FILES - configBlobs.length - maxTests);

  const selectedCandidates: Array<{ item: GitHubTreeItem; isTest: boolean }> = [
    ...configBlobs.map((item) => ({ item, isTest: false })),
    ...eligibleSource.slice(0, maxSource).map((item) => ({ item, isTest: false })),
    ...eligibleTests.slice(0, maxTests).map((item) => ({ item, isTest: true })),
  ];

  const totalEligiblePython = eligibleSource.length + eligibleTests.length;
  if (totalEligiblePython > selectedCandidates.filter((c) => c.item.path.endsWith('.py')).length) {
    limitReasons.push(
      `Inspected a prioritized subset of Python files out of ${allPythonBlobs.length} Python files (cap: ${MAX_INSPECTED_FILES} files).`
    );
  }

  // Keep file tree compact (max 300 paths for UI & prompt clarity)
  const visibleFileTree = allBlobs.slice(0, 300).map((b) => b.path);

  onProgress?.(
    'structure',
    'completed',
    `Found ${allPythonBlobs.length} Python file(s) and ${allTestFiles.length} test file(s)`
  );

  // Step 3: Reading relevant Python files
  onProgress?.(
    'reading_files',
    'running',
    `Reading up to ${selectedCandidates.length} prioritized source and test files...`
  );

  const snippets: FileSnippet[] = [];
  let totalBytes = 0;
  let hitByteCap = false;

  const BATCH_SIZE = 6;
  for (let i = 0; i < selectedCandidates.length; i += BATCH_SIZE) {
    if (hitByteCap) break;
    const batch = selectedCandidates.slice(i, i + BATCH_SIZE);
    const contents = await Promise.all(
      batch.map((entry) =>
        fetchRawFileContent(meta.owner.login, meta.name, defaultBranch, entry.item.path)
      )
    );

    for (let j = 0; j < batch.length; j++) {
      const content = contents[j];
      if (content === null) continue;

      const byteLen = Buffer.byteLength(content, 'utf8');
      if (byteLen === 0) continue;

      if (totalBytes + byteLen > MAX_TOTAL_TEXT_BYTES) {
        const remaining = MAX_TOTAL_TEXT_BYTES - totalBytes;
        if (remaining >= 1500) {
          // Include a truncated slice only if meaningful content fits
          const sliced = content.slice(0, remaining);
          const slicedBytes = Buffer.byteLength(sliced, 'utf8');
          snippets.push({
            path: batch[j].item.path,
            content: sliced + '\n# [Truncated to stay within 100 KB context budget]',
            sizeBytes: slicedBytes,
            isTest: batch[j].isTest,
            truncated: true,
          });
          totalBytes += slicedBytes;
        }
        hitByteCap = true;
        break;
      }

      snippets.push({
        path: batch[j].item.path,
        content,
        sizeBytes: byteLen,
        isTest: batch[j].isTest,
      });
      totalBytes += byteLen;
    }
  }

  if (hitByteCap) {
    limitReasons.push(
      `Total code sent to Gemini was capped at ${Math.round(MAX_TOTAL_TEXT_BYTES / 1024)} KB to stay within context bounds.`
    );
  }

  if (snippets.filter((s) => s.path.toLowerCase().endsWith('.py')).length === 0) {
    throw new GitHubError(
      'Unable to fetch readable Python source files from this repository. The files may all exceed the 30 KB per-file limit or be inaccessible.',
      422,
      'NO_READABLE_PYTHON_FILES'
    );
  }

  onProgress?.(
    'reading_files',
    'completed',
    `Read ${snippets.length} file(s) (${(totalBytes / 1024).toFixed(1)} KB total context)`
  );

  const detectedLanguage =
    meta.language && meta.language.toLowerCase() === 'python'
      ? 'Python'
      : meta.language
      ? `Python (primary GitHub language: ${meta.language})`
      : 'Python';

  return {
    owner: meta.owner.login,
    name: meta.name,
    url: `https://github.com/${meta.owner.login}/${meta.name}`,
    defaultBranch,
    description: meta.description ?? undefined,
    detectedLanguage,
    fileTree: visibleFileTree,
    totalFilesInRepo: allBlobs.length,
    allTestFiles,
    snippets,
    analysisLimited: limitReasons.length > 0,
    limitNotice: limitReasons.length > 0 ? limitReasons.join(' ') : undefined,
    totalBytesSentToAi: totalBytes,
  };
}
