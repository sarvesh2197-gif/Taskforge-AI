import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  FileCode2,
  FolderTree,
  Loader2,
  Search,
  Sparkles,
} from 'lucide-react';
import type { FileSnippet, RepositoryInfo } from '../types/taskforge';
import { CodeViewer } from './CodeViewer';

interface AnalysisViewProps {
  repository: RepositoryInfo | null;
  fileContext: FileSnippet[];
  hasChallenges: boolean;
  isGeneratingChallenges: boolean;
  challengeError: string | null;
  onGenerateChallenges: () => void;
  onGoToDashboard: () => void;
  onGoToChallenges: () => void;
}

export function AnalysisView({
  repository,
  fileContext,
  hasChallenges,
  isGeneratingChallenges,
  challengeError,
  onGenerateChallenges,
  onGoToDashboard,
  onGoToChallenges,
}: AnalysisViewProps) {
  const [fileFilter, setFileFilter] = useState('');
  const [fileScope, setFileScope] = useState<'inspected' | 'tests' | 'tree'>('inspected');
  const [selectedSnippetPath, setSelectedSnippetPath] = useState<string | null>(null);

  const snippetMap = useMemo(
    () => new Map(fileContext.map((s) => [s.path, s])),
    [fileContext]
  );

  const filteredPaths = useMemo(() => {
    if (!repository) return [];
    const base =
      fileScope === 'inspected'
        ? repository.inspectedFiles
        : fileScope === 'tests'
        ? repository.testFiles
        : repository.fileTree;
    const query = fileFilter.trim().toLowerCase();
    if (!query) return base;
    return base.filter((p) => p.toLowerCase().includes(query));
  }, [repository, fileScope, fileFilter]);

  if (!repository) {
    return (
      <div className="max-w-3xl mx-auto border border-[#223042] rounded-xl bg-[#111923] p-10 text-center space-y-4">
        <FolderTree className="w-8 h-8 text-[#64748B] mx-auto" />
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold text-[#E6EDF3]">No Repository Analyzed</h2>
          <p className="text-sm text-[#94A3B8]">
            Analyze a public Python GitHub repository from the Dashboard to inspect its structure
            and architecture summary.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToDashboard}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Go to Dashboard</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const activeSnippet = selectedSnippetPath ? snippetMap.get(selectedSnippetPath) ?? null : null;
  const safeGitHubUrl = repository.url.startsWith('https://github.com/') ? repository.url : '#';

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Repository Header & Action */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 pb-6 border-b border-[#223042]">
        <div className="space-y-2 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold text-[#F1F5F9] font-mono break-all">
              {repository.owner}/{repository.name}
            </h1>
            <a
              href={safeGitHubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-[#93C5FD] hover:text-blue-300 whitespace-nowrap shrink-0"
            >
              <span>GitHub</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>

          {repository.description && (
            <p className="text-sm text-[#CBD5E1] max-w-3xl leading-relaxed">
              {repository.description}
            </p>
          )}

          {/* Unboxed clean metadata line */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#8B9BB0] tabular-nums">
            <span>Branch: {repository.defaultBranch}</span>
            <span aria-hidden="true">·</span>
            <span>{repository.detectedLanguage}</span>
            <span aria-hidden="true">·</span>
            <span>{repository.inspectedFiles.length} files inspected</span>
            <span aria-hidden="true">·</span>
            <span>{repository.testFiles.length} test files detected</span>
            <span aria-hidden="true">·</span>
            <span>{(repository.totalBytesSentToAi / 1024).toFixed(1)} KB analyzed</span>
            <span aria-hidden="true">·</span>
            <span>Confidence: {repository.analysis.confidence}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {hasChallenges && (
            <button
              type="button"
              onClick={onGoToChallenges}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#E2E8F0] bg-[#16202D] hover:bg-[#1E2B3C] border border-[#2A3A4F] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>View Challenges</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onGenerateChallenges}
            disabled={isGeneratingChallenges}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            {isGeneratingChallenges ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Generating 3 Challenges...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>{hasChallenges ? 'Regenerate Challenges' : 'Generate Challenges'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Analysis Limitations Notice */}
      {repository.analysisLimited && repository.limitNotice && (
        <div className="flex items-start gap-3 p-4 rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-100 text-sm">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-medium text-amber-200">Bounded Repository Inspection</p>
            <p className="text-xs text-amber-100/90 leading-relaxed">{repository.limitNotice}</p>
          </div>
        </div>
      )}

      {challengeError && (
        <div
          role="alert"
          className="flex items-start gap-3 p-4 rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-200 text-sm"
        >
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">{challengeError}</p>
        </div>
      )}

      {/* Architecture Summary & Strategy */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 border border-[#223042] rounded-xl bg-[#111923] p-5 space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold text-[#E6EDF3]">Project Summary</h2>
            <p className="text-sm text-[#CBD5E1] leading-relaxed">{repository.analysis.summary}</p>
          </div>

          <div className="pt-4 border-t border-[#1D2836] space-y-1.5">
            <h2 className="text-sm font-semibold text-[#E6EDF3]">Architecture Overview</h2>
            <p className="text-sm text-[#CBD5E1] leading-relaxed">
              {repository.analysis.architecture}
            </p>
          </div>

          <div className="pt-4 border-t border-[#1D2836] space-y-1.5">
            <h2 className="text-sm font-semibold text-[#E6EDF3]">Existing Test Strategy</h2>
            <p className="text-sm text-[#CBD5E1] leading-relaxed">
              {repository.analysis.testStrategy}
            </p>
          </div>
        </div>

        <div className="border border-[#223042] rounded-xl bg-[#111923] p-5 space-y-5">
          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold text-[#E6EDF3]">Language & Framework</h2>
            <p className="text-sm text-[#CBD5E1]">{repository.analysis.mainLanguageFramework}</p>
          </div>

          <div className="pt-4 border-t border-[#1D2836] space-y-2">
            <h2 className="text-sm font-semibold text-[#E6EDF3]">Inferred Existing Features</h2>
            <ul className="space-y-1.5 text-xs text-[#CBD5E1] leading-relaxed list-disc pl-4">
              {repository.analysis.existingFeatures.map((feat, i) => (
                <li key={i}>{feat}</li>
              ))}
            </ul>
          </div>

          <div className="pt-4 border-t border-[#1D2836] space-y-2">
            <h2 className="text-sm font-semibold text-[#E6EDF3]">Potential Extension Points</h2>
            <ul className="space-y-1.5 text-xs text-[#CBD5E1] leading-relaxed list-disc pl-4">
              {repository.analysis.opportunities.map((opp, i) => (
                <li key={i}>{opp}</li>
              ))}
            </ul>
          </div>

          {repository.analysis.uncertainties.length > 0 && (
            <div className="pt-4 border-t border-[#1D2836] space-y-2">
              <h2 className="text-sm font-semibold text-amber-300">Uncertainties & Caveats</h2>
              <ul className="space-y-1.5 text-xs text-[#CBD5E1] leading-relaxed list-disc pl-4">
                {repository.analysis.uncertainties.map((u, i) => (
                  <li key={i}>{u}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Modules Table */}
      {repository.analysis.modules.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-[#E6EDF3]">Key Modules & Responsibilities</h2>
          <div className="border border-[#223042] rounded-xl bg-[#111923] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#223042] text-xs font-medium text-[#8B9BB0]">
                  <th className="py-3 px-4 w-56">Module</th>
                  <th className="py-3 px-4">Responsibility</th>
                  <th className="py-3 px-4 w-72">Files</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1B2635] text-sm">
                {repository.analysis.modules.map((mod, idx) => (
                  <tr key={`${mod.name}-${idx}`} className="align-top">
                    <td className="py-3 px-4 font-medium text-[#E6EDF3]">{mod.name}</td>
                    <td className="py-3 px-4 text-xs text-[#CBD5E1] leading-relaxed">
                      {mod.responsibility}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#94A3B8]">
                      {mod.files.length > 0 ? mod.files.join(', ') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Repository Structure & Inspected File Browser */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-[#E6EDF3]">
            Repository Files & Code Context
          </h2>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[#111923] border border-[#223042]">
              {(
                [
                  { id: 'inspected', label: `Inspected (${repository.inspectedFiles.length})` },
                  { id: 'tests', label: `Tests (${repository.testFiles.length})` },
                  { id: 'tree', label: `Tree (${repository.fileTree.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFileScope(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                    fileScope === tab.id
                      ? 'bg-[#1E293B] text-[#F1F5F9]'
                      : 'text-[#8B9BB0] hover:text-[#E6EDF3]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={fileFilter}
                onChange={(e) => setFileFilter(e.target.value)}
                placeholder="Filter file paths..."
                className="pl-8 pr-3 py-1.5 text-xs bg-[#111923] border border-[#223042] rounded-lg text-[#E6EDF3] placeholder-[#64748B] focus:outline-none focus:border-blue-500 w-52"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 border border-[#223042] rounded-xl bg-[#111923] max-h-[420px] overflow-y-auto divide-y divide-[#1A2533]">
            {filteredPaths.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#8B9BB0]">
                No files match the current filter.
              </div>
            ) : (
              filteredPaths.map((filePath) => {
                const hasContent = snippetMap.has(filePath);
                const isSelected = selectedSnippetPath === filePath;
                return (
                  <button
                    key={filePath}
                    type="button"
                    onClick={() => hasContent && setSelectedSnippetPath(filePath)}
                    disabled={!hasContent}
                    className={`w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-mono transition-colors ${
                      isSelected
                        ? 'bg-blue-600/15 text-blue-200'
                        : hasContent
                        ? 'text-[#CBD5E1] hover:bg-[#16202D] cursor-pointer'
                        : 'text-[#64748B] cursor-default'
                    }`}
                  >
                    <span className="truncate">{filePath}</span>
                    <span className="text-[11px] font-sans shrink-0 text-[#64748B]">
                      {hasContent ? 'Read' : 'Tree only'}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="lg:col-span-7">
            {activeSnippet ? (
              <CodeViewer
                filename={activeSnippet.path}
                content={activeSnippet.content}
                subtitle={`${(activeSnippet.sizeBytes / 1024).toFixed(1)} KB${
                  activeSnippet.truncated ? ' · Truncated' : ''
                }`}
                maxHeightClass="max-h-[420px]"
              />
            ) : (
              <div className="h-full min-h-[260px] border border-[#223042] rounded-xl bg-[#111923] flex flex-col items-center justify-center p-6 text-center space-y-2">
                <FileCode2 className="w-6 h-6 text-[#52647A]" />
                <p className="text-sm text-[#CBD5E1] font-medium">Inspect Source Context</p>
                <p className="text-xs text-[#8B9BB0] max-w-sm">
                  Select any file marked &ldquo;Read&rdquo; on the left to inspect the exact
                  repository content sent to Gemini.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Provenance Footer Line */}
      <div className="pt-2 text-xs text-[#64748B] font-mono flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>Model: {repository.metadata.model}</span>
        <span aria-hidden="true">·</span>
        <span>Schema: {repository.metadata.schemaVersion}</span>
        <span aria-hidden="true">·</span>
        <span>Analyzed: {new Date(repository.metadata.generatedAt).toLocaleString()}</span>
      </div>
    </div>
  );
}
