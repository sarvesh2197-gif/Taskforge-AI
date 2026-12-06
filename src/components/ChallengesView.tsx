import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Code2,
  Download,
  FlaskConical,
  Info,
  Loader2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  Challenge,
  ReferenceSolution,
  RepositoryInfo,
  TestSuiteArtifact,
  ValidationReport,
} from '../types/taskforge';
import { CodeViewer } from './CodeViewer';

interface ChallengesViewProps {
  repository: RepositoryInfo | null;
  challenges: Challenge[];
  selectedChallengeId: string | null;
  solutionsByChallengeId: Record<string, ReferenceSolution>;
  testsByChallengeId: Record<string, TestSuiteArtifact>;
  validationsByChallengeId: Record<string, ValidationReport>;
  isGeneratingChallenges: boolean;
  isGeneratingSolution: boolean;
  isGeneratingTests: boolean;
  isRunningValidation: boolean;
  errorMessage: string | null;
  onSelectChallenge: (id: string) => void;
  onGenerateChallenges: () => void;
  onGenerateSolution: (challenge: Challenge) => void;
  onGenerateTests: (challenge: Challenge) => void;
  onRunValidation: (challenge: Challenge) => void;
  onExportPackage: (challenge: Challenge) => void;
  onGoToDashboard: () => void;
}

type DetailTab = 'spec' | 'solution' | 'tests';

function difficultyTextClass(difficulty: Challenge['difficulty']): string {
  if (difficulty === 'Easy') return 'text-emerald-400';
  if (difficulty === 'Hard') return 'text-rose-400';
  return 'text-amber-400';
}

export function ChallengesView({
  repository,
  challenges,
  selectedChallengeId,
  solutionsByChallengeId,
  testsByChallengeId,
  validationsByChallengeId,
  isGeneratingChallenges,
  isGeneratingSolution,
  isGeneratingTests,
  isRunningValidation,
  errorMessage,
  onSelectChallenge,
  onGenerateChallenges,
  onGenerateSolution,
  onGenerateTests,
  onRunValidation,
  onExportPackage,
  onGoToDashboard,
}: ChallengesViewProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>('spec');
  const [selectedSolutionIdx, setSelectedSolutionIdx] = useState(0);
  const [selectedTestIdx, setSelectedTestIdx] = useState(0);

  const selectedChallenge =
    challenges.find((c) => c.id === selectedChallengeId) ?? challenges[0] ?? null;

  useEffect(() => {
    setSelectedSolutionIdx(0);
    setSelectedTestIdx(0);
  }, [selectedChallenge?.id]);

  if (!repository) {
    return (
      <div className="max-w-3xl mx-auto border border-[#223042] rounded-xl bg-[#111923] p-10 text-center space-y-4">
        <Code2 className="w-8 h-8 text-[#64748B] mx-auto" />
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold text-[#E6EDF3]">No Repository Selected</h2>
          <p className="text-sm text-[#94A3B8]">
            Analyze a public Python GitHub repository first to generate grounded coding challenges.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToDashboard}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Analyze a Repository</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  if (challenges.length === 0) {
    return (
      <div className="max-w-3xl mx-auto border border-[#223042] rounded-xl bg-[#111923] p-10 text-center space-y-4">
        <Sparkles className="w-8 h-8 text-[#64748B] mx-auto" />
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold text-[#E6EDF3]">
            Ready to Generate Challenges for {repository.owner}/{repository.name}
          </h2>
          <p className="text-sm text-[#94A3B8] max-w-lg mx-auto">
            Generate three distinct coding challenges grounded in the{' '}
            {repository.inspectedFiles.length} inspected repository files.
          </p>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="text-left flex items-start gap-2.5 p-3.5 rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-200 text-sm"
          >
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <p>{errorMessage}</p>
          </div>
        )}

        <button
          type="button"
          onClick={onGenerateChallenges}
          disabled={isGeneratingChallenges}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
        >
          {isGeneratingChallenges ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Generating 3 Challenges...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>Generate Challenges</span>
            </>
          )}
        </button>
      </div>
    );
  }

  const activeSolution = selectedChallenge
    ? solutionsByChallengeId[selectedChallenge.id] ?? null
    : null;
  const activeTests = selectedChallenge
    ? testsByChallengeId[selectedChallenge.id] ?? null
    : null;
  const activeValidation = selectedChallenge
    ? validationsByChallengeId[selectedChallenge.id] ?? null
    : null;

  const activeSolutionFile =
    activeSolution && activeSolution.files.length > 0
      ? activeSolution.files[Math.min(selectedSolutionIdx, activeSolution.files.length - 1)]
      : null;

  const activeTestFile =
    activeTests && activeTests.files.length > 0
      ? activeTests.files[Math.min(selectedTestIdx, activeTests.files.length - 1)]
      : null;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#F1F5F9]">
            Candidate Coding Challenges
          </h1>
          <p className="text-xs text-[#8B9BB0] mt-0.5 font-mono">
            {repository.owner}/{repository.name} · {challenges.length} candidate tasks generated
          </p>
        </div>

        <button
          type="button"
          onClick={onGenerateChallenges}
          disabled={isGeneratingChallenges}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#CBD5E1] hover:text-white bg-[#141E2B] hover:bg-[#1B2838] border border-[#223042] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          {isGeneratingChallenges ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Regenerating...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>Regenerate 3 Candidates</span>
            </>
          )}
        </button>
      </div>

      {/* 3 Candidate Challenge Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {challenges.map((challenge) => {
          const isSelected = selectedChallenge?.id === challenge.id;
          const hasSol = Boolean(solutionsByChallengeId[challenge.id]);
          const hasTst = Boolean(testsByChallengeId[challenge.id]);
          const val = validationsByChallengeId[challenge.id];

          return (
            <button
              key={challenge.id}
              type="button"
              onClick={() => onSelectChallenge(challenge.id)}
              className={`text-left p-4 rounded-xl border transition-colors flex flex-col justify-between gap-3 cursor-pointer ${
                isSelected
                  ? 'border-blue-500 bg-[#142030]'
                  : 'border-[#223042] bg-[#111923] hover:border-[#334660] hover:bg-[#141E2B]'
              }`}
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums">
                  <span className={`font-semibold ${difficultyTextClass(challenge.difficulty)}`}>
                    {challenge.difficulty}
                  </span>
                  <span className="text-[#475569]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#94A3B8]">{challenge.category}</span>
                  <span className="text-[#475569]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#94A3B8]">{challenge.estimatedMinutes} min</span>
                </div>

                <h2 className="text-sm font-semibold text-[#F1F5F9] leading-snug">
                  {challenge.title}
                </h2>
                <p className="text-xs text-[#94A3B8] line-clamp-2 leading-relaxed">
                  {challenge.problemStatement}
                </p>
              </div>

              <div className="pt-2.5 border-t border-[#1D2836] flex items-center justify-between gap-2 text-[11px] text-[#8B9BB0]">
                <span className="font-mono truncate">{challenge.id}</span>
                <span className="shrink-0">
                  {hasSol && hasTst
                    ? val
                      ? `Validated (${val.overallStatus})`
                      : 'Solution & tests ready'
                    : hasSol
                    ? 'Solution ready'
                    : hasTst
                    ? 'Tests ready'
                    : 'Spec only'}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-3 p-4 rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-200 text-sm"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">{errorMessage}</p>
        </div>
      )}

      {/* Selected Challenge Detail Area */}
      {selectedChallenge && (
        <div className="border border-[#223042] rounded-xl bg-[#111923] overflow-hidden">
          {/* Selected Challenge Header & Action Bar */}
          <div className="p-5 sm:p-6 border-b border-[#223042] space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums">
                  <span className="font-mono text-[#93C5FD]">{selectedChallenge.id}</span>
                  <span className="text-[#475569]" aria-hidden="true">
                    ·
                  </span>
                  <span className={`font-semibold ${difficultyTextClass(selectedChallenge.difficulty)}`}>
                    {selectedChallenge.difficulty}
                  </span>
                  <span className="text-[#475569]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#94A3B8]">{selectedChallenge.category}</span>
                  <span className="text-[#475569]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#94A3B8]">
                    Estimated {selectedChallenge.estimatedMinutes} min
                  </span>
                </div>
                <h2 className="text-xl font-semibold text-[#F1F5F9]">
                  {selectedChallenge.title}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onGenerateSolution(selectedChallenge);
                    setActiveTab('solution');
                  }}
                  disabled={isGeneratingSolution}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                >
                  {isGeneratingSolution ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Generating Solution...</span>
                    </>
                  ) : (
                    <>
                      <Code2 className="w-3.5 h-3.5" />
                      <span>
                        {activeSolution ? 'Regenerate Reference Solution' : 'Generate Reference Solution'}
                      </span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onGenerateTests(selectedChallenge);
                    setActiveTab('tests');
                  }}
                  disabled={isGeneratingTests}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#E2E8F0] bg-[#172332] hover:bg-[#1F2E42] border border-[#2C3E56] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                >
                  {isGeneratingTests ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Generating Pytest...</span>
                    </>
                  ) : (
                    <>
                      <FlaskConical className="w-3.5 h-3.5" />
                      <span>{activeTests ? 'Regenerate Tests' : 'Generate Tests'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onRunValidation(selectedChallenge)}
                  disabled={isRunningValidation}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#CBD5E1] hover:text-white bg-[#111923] hover:bg-[#182331] border border-[#223042] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {isRunningValidation ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  <span>Validate Package</span>
                </button>

                <button
                  type="button"
                  onClick={() => onExportPackage(selectedChallenge)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#CBD5E1] hover:text-white bg-[#111923] hover:bg-[#182331] border border-[#223042] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export .zip</span>
                </button>
              </div>
            </div>

            {/* Sub-view Segmented Control */}
            <div className="inline-flex items-center p-1 rounded-lg bg-[#0B1117] border border-[#223042]">
              {(
                [
                  { id: 'spec', label: 'Specification' },
                  {
                    id: 'solution',
                    label: activeSolution
                      ? `Reference Solution (${activeSolution.files.length})`
                      : 'Reference Solution',
                  },
                  {
                    id: 'tests',
                    label: activeTests
                      ? `Automated Tests (${activeTests.files.length})`
                      : 'Automated Tests',
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-[#1E293B] text-[#F1F5F9]'
                      : 'text-[#8B9BB0] hover:text-[#E6EDF3]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* TAB 1: SPECIFICATION */}
          {activeTab === 'spec' && (
            <div className="p-5 sm:p-6 space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-[#E6EDF3]">Problem Statement</h3>
                    <p className="text-sm text-[#CBD5E1] leading-relaxed">
                      {selectedChallenge.problemStatement}
                    </p>
                  </div>

                  <div className="space-y-1.5 pt-4 border-t border-[#1D2836]">
                    <h3 className="text-sm font-semibold text-[#E6EDF3]">User Story</h3>
                    <p className="text-sm text-[#CBD5E1] leading-relaxed">
                      {selectedChallenge.userStory}
                    </p>
                  </div>

                  <div className="space-y-2.5 pt-4 border-t border-[#1D2836]">
                    <h3 className="text-sm font-semibold text-[#E6EDF3]">
                      Functional Requirements ({selectedChallenge.requirements.length})
                    </h3>
                    <div className="divide-y divide-[#1A2533] border border-[#223042] rounded-lg bg-[#0D141C]">
                      {selectedChallenge.requirements.map((req) => (
                        <div key={req.id} className="px-4 py-3 flex items-start gap-3">
                          <span className="font-mono text-xs text-[#93C5FD] shrink-0 pt-0.5">
                            {req.id}
                          </span>
                          <p className="text-sm text-[#DCE5F0] leading-relaxed">
                            {req.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-4 border-t border-[#1D2836]">
                    <h3 className="text-sm font-semibold text-[#E6EDF3]">
                      Acceptance Criteria ({selectedChallenge.acceptanceCriteria.length})
                    </h3>
                    <div className="divide-y divide-[#1A2533] border border-[#223042] rounded-lg bg-[#0D141C]">
                      {selectedChallenge.acceptanceCriteria.map((ac) => (
                        <div key={ac.id} className="px-4 py-3 flex items-start gap-3">
                          <span className="font-mono text-xs text-emerald-400 shrink-0 pt-0.5">
                            {ac.id}
                          </span>
                          <p className="text-sm text-[#DCE5F0] leading-relaxed">
                            {ac.description}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Right Column: Relevant Files, Edge Cases, Assumptions, Metadata */}
                <div className="space-y-5 lg:border-l lg:border-[#1D2836] lg:pl-6">
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-[#E6EDF3]">
                      Relevant Existing Files
                    </h3>
                    <ul className="space-y-1.5 font-mono text-xs text-[#93C5FD]">
                      {selectedChallenge.relevantFiles.map((file) => (
                        <li key={file} className="break-all">
                          {file}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {selectedChallenge.potentialImplementationAreas.length > 0 && (
                    <div className="space-y-2 pt-4 border-t border-[#1D2836]">
                      <h3 className="text-sm font-semibold text-[#E6EDF3]">
                        Potential Implementation Areas
                      </h3>
                      <ul className="space-y-1.5 text-xs text-[#CBD5E1] list-disc pl-4 leading-relaxed">
                        {selectedChallenge.potentialImplementationAreas.map((area, idx) => (
                          <li key={idx}>{area}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="space-y-2 pt-4 border-t border-[#1D2836]">
                    <h3 className="text-sm font-semibold text-[#E6EDF3]">Edge Cases</h3>
                    <ul className="space-y-1.5 text-xs text-[#CBD5E1] list-disc pl-4 leading-relaxed">
                      {selectedChallenge.edgeCases.map((edge, idx) => (
                        <li key={idx}>{edge}</li>
                      ))}
                    </ul>
                  </div>

                  {selectedChallenge.assumptions.length > 0 && (
                    <div className="space-y-2 pt-4 border-t border-[#1D2836]">
                      <h3 className="text-sm font-semibold text-[#E6EDF3]">Assumptions</h3>
                      <ul className="space-y-1.5 text-xs text-[#94A3B8] list-disc pl-4 leading-relaxed">
                        {selectedChallenge.assumptions.map((a, idx) => (
                          <li key={idx}>{a}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {selectedChallenge.uncertainty.length > 0 && (
                    <div className="space-y-2 pt-4 border-t border-[#1D2836]">
                      <h3 className="text-sm font-semibold text-amber-300">Uncertainties</h3>
                      <ul className="space-y-1.5 text-xs text-[#CBD5E1] list-disc pl-4 leading-relaxed">
                        {selectedChallenge.uncertainty.map((u, idx) => (
                          <li key={idx}>{u}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="space-y-1 pt-4 border-t border-[#1D2836] text-xs text-[#64748B] font-mono">
                    <p>Model: {selectedChallenge.metadata.model}</p>
                    <p>Schema: {selectedChallenge.metadata.schemaVersion}</p>
                    <p>
                      Generated: {new Date(selectedChallenge.metadata.generatedAt).toLocaleString()}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: REFERENCE SOLUTION */}
          {activeTab === 'solution' && (
            <div className="p-5 sm:p-6 space-y-5">
              {isGeneratingSolution ? (
                <div className="py-12 text-center space-y-3">
                  <Loader2 className="w-6 h-6 text-blue-400 animate-spin mx-auto" />
                  <p className="text-sm text-[#E2E8F0] font-medium">
                    Generating reference solution grounded in {repository.name}...
                  </p>
                  <p className="text-xs text-[#8B9BB0]">
                    Proposing file modifications and computing unified diffs on the server.
                  </p>
                </div>
              ) : !activeSolution ? (
                <div className="py-12 text-center space-y-3">
                  <Code2 className="w-7 h-7 text-[#52647A] mx-auto" />
                  <p className="text-sm text-[#E2E8F0] font-medium">
                    No Reference Solution Generated Yet
                  </p>
                  <p className="text-xs text-[#8B9BB0] max-w-md mx-auto">
                    Generate a proposed reference implementation grounded in the repository&apos;s
                    conventions. Original GitHub files are never modified.
                  </p>
                  <button
                    type="button"
                    onClick={() => onGenerateSolution(selectedChallenge)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>Generate Reference Solution</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Explicit Unexecuted Artifact Notice */}
                  <div className="flex items-start gap-3 p-3.5 rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-100 text-xs leading-relaxed">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-amber-200">
                        Execution Status: Not Executed —{' '}
                      </span>
                      These proposed code changes are generated artifacts only. They have not been
                      applied to the original GitHub repository or executed in a sandbox.
                    </div>
                  </div>

                  {/* Implementation Summary */}
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-semibold text-[#E6EDF3]">
                      Implementation Explanation
                    </h3>
                    <p className="text-sm text-[#CBD5E1] leading-relaxed">
                      {activeSolution.summary}
                    </p>
                  </div>

                  {/* File Selector & Code Viewer */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    <div className="lg:col-span-4 border border-[#223042] rounded-lg bg-[#0D141C] divide-y divide-[#1A2533] self-start">
                      <div className="px-3.5 py-2.5 text-xs font-medium text-[#8B9BB0]">
                        Proposed Files ({activeSolution.files.length})
                      </div>
                      {activeSolution.files.map((file, idx) => (
                        <button
                          key={`${file.path}-${idx}`}
                          type="button"
                          onClick={() => setSelectedSolutionIdx(idx)}
                          className={`w-full text-left px-3.5 py-3 transition-colors space-y-1 cursor-pointer ${
                            idx === selectedSolutionIdx
                              ? 'bg-blue-600/15 text-blue-100'
                              : 'text-[#CBD5E1] hover:bg-[#141E2B]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs truncate">{file.path}</span>
                            <span
                              className={`text-[11px] font-medium shrink-0 ${
                                file.action === 'create' ? 'text-emerald-400' : 'text-amber-400'
                              }`}
                            >
                              {file.action === 'create' ? 'Create' : 'Modify'}
                            </span>
                          </div>
                          {file.explanation && (
                            <p className="text-[11px] text-[#8B9BB0] line-clamp-2 leading-snug">
                              {file.explanation}
                            </p>
                          )}
                        </button>
                      ))}
                    </div>

                    <div className="lg:col-span-8 space-y-3">
                      {activeSolutionFile && (
                        <>
                          {activeSolutionFile.explanation && (
                            <p className="text-xs text-[#94A3B8] leading-relaxed">
                              {activeSolutionFile.explanation}
                            </p>
                          )}
                          <CodeViewer
                            filename={activeSolutionFile.path}
                            content={activeSolutionFile.content}
                            unifiedDiff={activeSolutionFile.unifiedDiff}
                            subtitle={`${
                              activeSolutionFile.action === 'create' ? 'New file' : 'Modified file'
                            } · Unexecuted artifact`}
                          />
                        </>
                      )}
                    </div>
                  </div>

                  {/* Assumptions & Limitations */}
                  {(activeSolution.assumptions.length > 0 ||
                    activeSolution.unresolvedQuestions.length > 0) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-[#1D2836]">
                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-[#E6EDF3]">
                          Assumptions & Limitations
                        </h3>
                        {activeSolution.assumptions.length > 0 ? (
                          <ul className="space-y-1.5 text-xs text-[#CBD5E1] list-disc pl-4 leading-relaxed">
                            {activeSolution.assumptions.map((a, i) => (
                              <li key={i}>{a}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-[#64748B]">None recorded.</p>
                        )}
                      </div>
                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-[#E6EDF3]">
                          Unresolved Questions
                        </h3>
                        {activeSolution.unresolvedQuestions.length > 0 ? (
                          <ul className="space-y-1.5 text-xs text-[#CBD5E1] list-disc pl-4 leading-relaxed">
                            {activeSolution.unresolvedQuestions.map((q, i) => (
                              <li key={i}>{q}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-[#64748B]">None recorded.</p>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 text-xs text-[#64748B] font-mono">
                    Model: {activeSolution.metadata.model} · Generated:{' '}
                    {new Date(activeSolution.metadata.generatedAt).toLocaleString()}
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 3: AUTOMATED PYTEST SUITE */}
          {activeTab === 'tests' && (
            <div className="p-5 sm:p-6 space-y-6">
              {isGeneratingTests ? (
                <div className="py-12 text-center space-y-3">
                  <Loader2 className="w-6 h-6 text-blue-400 animate-spin mx-auto" />
                  <p className="text-sm text-[#E2E8F0] font-medium">
                    Generating independent pytest suite...
                  </p>
                  <p className="text-xs text-[#8B9BB0]">
                    Deriving normal, invalid-input, boundary, and regression tests from acceptance
                    criteria.
                  </p>
                </div>
              ) : !activeTests ? (
                <div className="py-12 text-center space-y-3">
                  <FlaskConical className="w-7 h-7 text-[#52647A] mx-auto" />
                  <p className="text-sm text-[#E2E8F0] font-medium">
                    No Automated Tests Generated Yet
                  </p>
                  <p className="text-xs text-[#8B9BB0] max-w-md mx-auto">
                    Generate an independent pytest test suite mapped directly to this
                    challenge&apos;s acceptance criteria.
                  </p>
                  <button
                    type="button"
                    onClick={() => onGenerateTests(selectedChallenge)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FlaskConical className="w-3.5 h-3.5" />
                    <span>Generate Tests</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Explicit Unexecuted Notice */}
                  <div className="flex items-start gap-3 p-3.5 rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-100 text-xs leading-relaxed">
                    <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-amber-200">
                        Execution Status: Not Executed —{' '}
                      </span>
                      Tests were generated independently from challenge specifications and have not
                      been executed against Python or pytest in this MVP.
                    </div>
                  </div>

                  {/* Test Files & Code Viewer */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                    <div className="lg:col-span-4 border border-[#223042] rounded-lg bg-[#0D141C] divide-y divide-[#1A2533] self-start">
                      <div className="px-3.5 py-2.5 text-xs font-medium text-[#8B9BB0]">
                        Pytest Files ({activeTests.files.length})
                      </div>
                      {activeTests.files.map((tf, idx) => (
                        <button
                          key={`${tf.path}-${idx}`}
                          type="button"
                          onClick={() => setSelectedTestIdx(idx)}
                          className={`w-full text-left px-3.5 py-3 transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                            idx === selectedTestIdx
                              ? 'bg-blue-600/15 text-blue-100'
                              : 'text-[#CBD5E1] hover:bg-[#141E2B]'
                          }`}
                        >
                          <span className="font-mono text-xs truncate">{tf.path}</span>
                          <span className="text-[11px] text-[#8B9BB0] tabular-nums shrink-0">
                            {tf.testMappings.length} tests
                          </span>
                        </button>
                      ))}
                    </div>

                    <div className="lg:col-span-8">
                      {activeTestFile && (
                        <CodeViewer
                          filename={activeTestFile.path}
                          content={activeTestFile.content}
                          subtitle={`pytest · ${activeTestFile.testMappings.length} mapped test(s) · Unexecuted`}
                        />
                      )}
                    </div>
                  </div>

                  {/* Traceability Matrix */}
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-semibold text-[#E6EDF3]">
                      Acceptance Criteria Traceability Matrix
                    </h3>
                    <div className="border border-[#223042] rounded-lg bg-[#0D141C] overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#223042] text-xs font-medium text-[#8B9BB0]">
                            <th className="py-2.5 px-4">Test Function</th>
                            <th className="py-2.5 px-4 w-36">Criteria IDs</th>
                            <th className="py-2.5 px-4">Purpose</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1A2533] text-xs">
                          {activeTests.files.flatMap((tf) =>
                            tf.testMappings.map((m, idx) => (
                              <tr key={`${tf.path}-${m.testName}-${idx}`} className="align-top">
                                <td className="py-2.5 px-4 font-mono text-[#93C5FD]">
                                  {m.testName}
                                </td>
                                <td className="py-2.5 px-4 font-mono text-emerald-400">
                                  {m.acceptanceCriteriaIds.join(', ') || '—'}
                                </td>
                                <td className="py-2.5 px-4 text-[#CBD5E1] leading-relaxed">
                                  {m.purpose}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Fixtures, Dependencies, Assumptions */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 border-t border-[#1D2836]">
                    <div className="space-y-1.5">
                      <h4 className="text-xs font-semibold text-[#E6EDF3]">Required Fixtures</h4>
                      {activeTests.requiredFixtures.length > 0 ? (
                        <ul className="space-y-1 text-xs font-mono text-[#94A3B8] list-disc pl-4">
                          {activeTests.requiredFixtures.map((f, i) => (
                            <li key={i}>{f}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-[#64748B]">Standard pytest fixtures only.</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <h4 className="text-xs font-semibold text-[#E6EDF3]">
                        Required Dependencies
                      </h4>
                      {activeTests.requiredDependencies.length > 0 ? (
                        <ul className="space-y-1 text-xs font-mono text-[#94A3B8] list-disc pl-4">
                          {activeTests.requiredDependencies.map((d, i) => (
                            <li key={i}>{d}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-[#64748B]">pytest</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <h4 className="text-xs font-semibold text-[#E6EDF3]">Test Assumptions</h4>
                      {activeTests.assumptions.length > 0 ? (
                        <ul className="space-y-1 text-xs text-[#94A3B8] list-disc pl-4 leading-relaxed">
                          {activeTests.assumptions.map((a, i) => (
                            <li key={i}>{a}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-[#64748B]">None recorded.</p>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 text-xs text-[#64748B] font-mono">
                    Model: {activeTests.metadata.model} · Generated:{' '}
                    {new Date(activeTests.metadata.generatedAt).toLocaleString()}
                  </div>
                </>
              )}
            </div>
          )}

          {/* Footer validation hint if validation exists */}
          {activeValidation && (
            <div className="px-6 py-3 bg-[#0D141C] border-t border-[#223042] flex flex-wrap items-center justify-between gap-2 text-xs text-[#8B9BB0]">
              <span>
                Latest artifact validation:{' '}
                <strong
                  className={
                    activeValidation.overallStatus === 'passed'
                      ? 'text-emerald-400'
                      : activeValidation.overallStatus === 'warning'
                      ? 'text-amber-400'
                      : 'text-rose-400'
                  }
                >
                  {activeValidation.overallStatus.toUpperCase()}
                </strong>{' '}
                (Code execution performed: No)
              </span>
              <span className="font-mono">
                {new Date(activeValidation.generatedAt).toLocaleString()}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
