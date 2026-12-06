import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Circle,
  GitBranch,
  Loader2,
  Trash2,
} from 'lucide-react';
import type { AnalysisStageId, WorkspaceRecord } from '../types/taskforge';

export interface StageProgressState {
  status: 'pending' | 'running' | 'completed' | 'failed';
  message: string;
}

export type AnalysisProgressMap = Record<AnalysisStageId, StageProgressState>;

interface DashboardViewProps {
  repoUrl: string;
  onRepoUrlChange: (url: string) => void;
  onAnalyze: (url: string) => void;
  isAnalyzing: boolean;
  progress: AnalysisProgressMap | null;
  errorMessage: string | null;
  workspaces: WorkspaceRecord[];
  onOpenWorkspace: (id: string) => void;
  onDeleteWorkspace: (id: string) => void;
}

const ORDERED_STAGES: Array<{ id: AnalysisStageId; label: string }> = [
  { id: 'connecting', label: '1. Connecting to GitHub' },
  { id: 'structure', label: '2. Inspecting repository structure' },
  { id: 'reading_files', label: '3. Reading relevant Python files' },
  { id: 'preparing_context', label: '4. Preparing codebase context' },
];

const SAMPLE_PYTHON_REPOS = [
  { label: 'pallets/click', url: 'https://github.com/pallets/click' },
  { label: 'tiangolo/typer', url: 'https://github.com/tiangolo/typer' },
  { label: 'encode/httpx', url: 'https://github.com/encode/httpx' },
];

export function DashboardView({
  repoUrl,
  onRepoUrlChange,
  onAnalyze,
  isAnalyzing,
  progress,
  errorMessage,
  workspaces,
  onOpenWorkspace,
  onDeleteWorkspace,
}: DashboardViewProps) {
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = repoUrl.trim();
    if (!trimmed) {
      setLocalError('Enter a public GitHub repository URL to begin analysis.');
      return;
    }
    setLocalError(null);
    onAnalyze(trimmed);
  };

  const displayError = localError || errorMessage;

  return (
    <div className="max-w-5xl mx-auto space-y-10">
      {/* Hero / Primary Input Anchor */}
      <section className="space-y-6">
        <div className="space-y-3 max-w-3xl">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#F1F5F9]">
            TaskForge AI
          </h1>
          <p className="text-lg text-[#CBD5E1] font-medium">
            From Existing Codebases to Verified Coding Challenges
          </p>
          <p className="text-sm sm:text-base text-[#94A3B8] leading-relaxed">
            Submit a public Python GitHub repository to inspect its architecture, generate three
            grounded engineering challenges, synthesize unexecuted reference solutions and
            independent pytest suites, and export a validated challenge package.
          </p>
        </div>

        {/* Repository URL Form */}
        <form
          onSubmit={handleSubmit}
          className="border border-[#223042] rounded-xl bg-[#111923] p-5 sm:p-6 space-y-4"
        >
          <div className="space-y-2">
            <label
              htmlFor="github-repo-url"
              className="block text-sm font-medium text-[#E2E8F0]"
            >
              Public GitHub Repository URL
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <GitBranch className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="github-repo-url"
                  type="url"
                  inputMode="url"
                  value={repoUrl}
                  onChange={(e) => {
                    onRepoUrlChange(e.target.value);
                    if (localError) setLocalError(null);
                  }}
                  placeholder="https://github.com/owner/repository"
                  disabled={isAnalyzing}
                  className="w-full pl-10 pr-4 py-2.5 text-sm font-mono bg-[#0B1117] border border-[#2A3A4F] rounded-lg text-[#F1F5F9] placeholder-[#52647A] focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:opacity-60"
                />
              </div>
              <button
                type="submit"
                disabled={isAnalyzing}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analyzing...</span>
                  </>
                ) : (
                  <>
                    <span>Analyze Repository</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8B9BB0]">
            <span>MVP supports public Python repositories. Read-only inspection — never modifies GitHub.</span>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[#64748B]">Examples:</span>
              {SAMPLE_PYTHON_REPOS.map((sample, idx) => (
                <span key={sample.url} className="inline-flex items-center gap-2">
                  {idx > 0 && (
                    <span className="text-[#334155]" aria-hidden="true">
                      ·
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => {
                      onRepoUrlChange(sample.url);
                      setLocalError(null);
                    }}
                    className="font-mono text-[#93C5FD] hover:text-blue-300 underline-offset-2 hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {sample.label}
                  </button>
                </span>
              ))}
            </div>
          </div>

          {displayError && (
            <div
              role="alert"
              className="flex items-start gap-3 p-3.5 rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-200 text-sm"
            >
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{displayError}</p>
            </div>
          )}
        </form>

        {/* Real-time Server Progress Panel */}
        {progress && (
          <div className="border border-[#223042] rounded-xl bg-[#111923] p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-sm font-semibold text-[#E6EDF3]">
                Repository Analysis Progress
              </h2>
              <span className="text-xs text-[#8B9BB0]">
                {isAnalyzing ? 'Running server inspection' : 'Inspection halted'}
              </span>
            </div>

            <div className="divide-y divide-[#1D2836]">
              {ORDERED_STAGES.map((stage) => {
                const state = progress[stage.id];
                return (
                  <div
                    key={stage.id}
                    className="py-3 first:pt-1 last:pb-1 flex items-start justify-between gap-4"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      {state.status === 'completed' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : state.status === 'running' ? (
                        <Loader2 className="w-4 h-4 text-blue-400 animate-spin shrink-0 mt-0.5" />
                      ) : state.status === 'failed' ? (
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-4 h-4 text-[#3B4C63] shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium ${
                            state.status === 'pending' ? 'text-[#64748B]' : 'text-[#E6EDF3]'
                          }`}
                        >
                          {stage.label}
                        </p>
                        {state.message && (
                          <p className="text-xs text-[#94A3B8] mt-0.5 break-words">
                            {state.message}
                          </p>
                        )}
                      </div>
                    </div>

                    <span
                      className={`text-xs font-medium shrink-0 ${
                        state.status === 'completed'
                          ? 'text-emerald-400'
                          : state.status === 'running'
                          ? 'text-blue-400'
                          : state.status === 'failed'
                          ? 'text-rose-400'
                          : 'text-[#64748B]'
                      }`}
                    >
                      {state.status === 'completed'
                        ? 'Completed'
                        : state.status === 'running'
                        ? 'In progress'
                        : state.status === 'failed'
                        ? 'Failed'
                        : 'Pending'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* End-to-End Workflow Overview */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold text-[#E6EDF3]">Workflow Overview</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              step: '01. Inspect Codebase',
              desc: 'Fetches metadata, file tree, and bounded Python source and test files (up to 40 files / 100 KB).',
            },
            {
              step: '02. Generate Challenges',
              desc: 'Produces 3 distinct, repo-grounded tasks with requirements, acceptance criteria, and edge cases.',
            },
            {
              step: '03. Solution & Pytest',
              desc: 'Synthesizes proposed solution files/diffs and an independent pytest suite in separate model calls.',
            },
            {
              step: '04. Validate & Export',
              desc: 'Runs artifact-level integrity checks without code execution and exports a portable .zip package.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="border border-[#223042] rounded-lg bg-[#111923] p-4 space-y-1.5"
            >
              <h3 className="text-sm font-semibold text-[#E6EDF3]">{item.step}</h3>
              <p className="text-xs text-[#94A3B8] leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Saved Workspaces */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-[#E6EDF3]">
            Saved Workspaces
          </h2>
          <span className="text-xs text-[#8B9BB0] tabular-nums">
            {workspaces.length} stored locally
          </span>
        </div>

        {workspaces.length === 0 ? (
          <div className="border border-[#223042] rounded-lg bg-[#111923] px-5 py-8 text-center space-y-1.5">
            <p className="text-sm text-[#CBD5E1] font-medium">No repositories analyzed yet</p>
            <p className="text-xs text-[#8B9BB0]">
              Submit a public Python GitHub URL above. Analyzed repositories and generated
              challenge packages are automatically saved in browser storage.
            </p>
          </div>
        ) : (
          <div className="border border-[#223042] rounded-lg bg-[#111923] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#223042] text-xs font-medium text-[#8B9BB0]">
                  <th className="py-3 px-4">Repository</th>
                  <th className="py-3 px-4">Branch</th>
                  <th className="py-3 px-4 text-right">Files Inspected</th>
                  <th className="py-3 px-4 text-right">Challenges</th>
                  <th className="py-3 px-4">Updated</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1B2635] text-sm">
                {workspaces.map((ws) => (
                  <tr
                    key={ws.id}
                    className="hover:bg-[#16202D] transition-colors"
                  >
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => onOpenWorkspace(ws.id)}
                        className="font-mono text-sm text-[#93C5FD] hover:text-blue-300 font-medium text-left cursor-pointer"
                      >
                        {ws.repository.owner}/{ws.repository.name}
                      </button>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#94A3B8]">
                      {ws.repository.defaultBranch}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#CBD5E1] tabular-nums">
                      {ws.repository.inspectedFiles.length}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#CBD5E1] tabular-nums">
                      {ws.challenges.length}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#8B9BB0] tabular-nums whitespace-nowrap">
                      {new Date(ws.updatedAt).toLocaleString()}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => onOpenWorkspace(ws.id)}
                          className="text-xs font-medium text-[#E2E8F0] hover:text-white cursor-pointer"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteWorkspace(ws.id)}
                          aria-label={`Delete ${ws.repository.owner}/${ws.repository.name}`}
                          className="text-[#64748B] hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
