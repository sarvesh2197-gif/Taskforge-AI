import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileArchive,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  Challenge,
  ReferenceSolution,
  RepositoryInfo,
  TestSuiteArtifact,
  ValidationReport,
  ValidationStatus,
} from '../types/taskforge';

interface ValidationViewProps {
  repository: RepositoryInfo | null;
  challenges: Challenge[];
  selectedChallengeId: string | null;
  solutionsByChallengeId: Record<string, ReferenceSolution>;
  testsByChallengeId: Record<string, TestSuiteArtifact>;
  validationsByChallengeId: Record<string, ValidationReport>;
  isRunningValidation: boolean;
  errorMessage: string | null;
  onSelectChallenge: (id: string) => void;
  onRunValidation: (challenge: Challenge) => void;
  onExportPackage: (challenge: Challenge) => void;
  onGoToChallenges: () => void;
  onGoToDashboard: () => void;
}

const MANDATORY_DISCLAIMER =
  'Code execution has not been performed in this MVP. Reference solutions and tests are generated artifacts and require execution in an isolated sandbox before they can be certified as working.';

function StatusCell({ status }: { status: ValidationStatus }) {
  if (status === 'passed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>Passed</span>
      </span>
    );
  }
  if (status === 'warning') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>Warning</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 whitespace-nowrap">
      <XCircle className="w-4 h-4 shrink-0" />
      <span>Failed</span>
    </span>
  );
}

export function ValidationView({
  repository,
  challenges,
  selectedChallengeId,
  solutionsByChallengeId,
  testsByChallengeId,
  validationsByChallengeId,
  isRunningValidation,
  errorMessage,
  onSelectChallenge,
  onRunValidation,
  onExportPackage,
  onGoToChallenges,
  onGoToDashboard,
}: ValidationViewProps) {
  if (!repository) {
    return (
      <div className="max-w-3xl mx-auto border border-[#223042] rounded-xl bg-[#111923] p-10 text-center space-y-4">
        <ShieldCheck className="w-8 h-8 text-[#64748B] mx-auto" />
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold text-[#E6EDF3]">No Validation Reports Yet</h2>
          <p className="text-sm text-[#94A3B8]">
            Analyze a repository and generate a challenge package to run artifact-level validation.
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

  if (challenges.length === 0) {
    return (
      <div className="max-w-3xl mx-auto border border-[#223042] rounded-xl bg-[#111923] p-10 text-center space-y-4">
        <ShieldCheck className="w-8 h-8 text-[#64748B] mx-auto" />
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold text-[#E6EDF3]">No Challenges Available</h2>
          <p className="text-sm text-[#94A3B8]">
            Generate coding challenges for {repository.owner}/{repository.name} before running
            artifact validation.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoToChallenges}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>Go to Challenges</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const activeChallenge =
    challenges.find((c) => c.id === selectedChallengeId) ?? challenges[0];
  const report = validationsByChallengeId[activeChallenge.id] ?? null;
  const solution = solutionsByChallengeId[activeChallenge.id] ?? null;
  const testSuite = testsByChallengeId[activeChallenge.id] ?? null;

  const passedCount = report ? report.checks.filter((c) => c.status === 'passed').length : 0;
  const warningCount = report ? report.checks.filter((c) => c.status === 'warning').length : 0;
  const failedCount = report ? report.checks.filter((c) => c.status === 'failed').length : 0;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#F1F5F9]">Artifact Validation Report</h1>
          <p className="text-xs text-[#8B9BB0] mt-0.5 font-mono">
            {repository.owner}/{repository.name} · Structural & traceability verification
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select challenge to validate"
            value={activeChallenge.id}
            onChange={(e) => onSelectChallenge(e.target.value)}
            className="px-3 py-2 text-xs bg-[#111923] border border-[#223042] rounded-lg text-[#E6EDF3] focus:outline-none focus:border-blue-500 max-w-xs"
          >
            {challenges.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id} — {c.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onRunValidation(activeChallenge)}
            disabled={isRunningValidation}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            {isRunningValidation ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Validating...</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{report ? 'Re-run Validation' : 'Run Validation'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onExportPackage(activeChallenge)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#E2E8F0] bg-[#16202D] hover:bg-[#1E2B3C] border border-[#2A3A4F] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Package (.zip)</span>
          </button>
        </div>
      </div>

      {/* Mandatory Execution Disclaimer */}
      <div className="flex items-start gap-3 p-4 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-100 text-sm">
        <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-amber-200">Artifact-Level Validation Only</p>
          <p className="text-xs sm:text-sm text-amber-100/90 leading-relaxed">
            {report?.disclaimer ?? MANDATORY_DISCLAIMER}
          </p>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-3 p-4 rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-200 text-sm"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <p>{errorMessage}</p>
        </div>
      )}

      {/* Report Body */}
      {!report ? (
        <div className="border border-[#223042] rounded-xl bg-[#111923] p-10 text-center space-y-4">
          <ShieldCheck className="w-7 h-7 text-[#52647A] mx-auto" />
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#E6EDF3]">
              Validation Not Yet Run for {activeChallenge.id}
            </h2>
            <p className="text-xs text-[#94A3B8] max-w-md mx-auto">
              Run artifact-level validation to verify challenge completeness, requirements,
              reference solution files, pytest traceability, and generation metadata.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRunValidation(activeChallenge)}
            disabled={isRunningValidation}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Run Artifact Validation</span>
          </button>
        </div>
      ) : (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 border border-[#223042] rounded-xl bg-[#111923] p-5">
            <div className="space-y-1">
              <p className="text-xs text-[#8B9BB0]">Overall Artifact Status</p>
              <div className="pt-0.5">
                <StatusCell status={report.overallStatus} />
              </div>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-[#8B9BB0]">Passed Checks</p>
              <p className="text-lg font-semibold font-mono text-emerald-400 tabular-nums">
                {passedCount}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-[#8B9BB0]">Warnings</p>
              <p className="text-lg font-semibold font-mono text-amber-400 tabular-nums">
                {warningCount}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-[#8B9BB0]">Failed Checks</p>
              <p className="text-lg font-semibold font-mono text-rose-400 tabular-nums">
                {failedCount}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-[#8B9BB0]">Code Execution</p>
              <p className="text-sm font-medium text-[#CBD5E1] pt-0.5">Not Performed</p>
            </div>
          </div>

          {/* Detailed Checks Table */}
          <div className="border border-[#223042] rounded-xl bg-[#111923] overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#223042] text-xs font-medium text-[#8B9BB0]">
                  <th className="py-3 px-4 w-72">Validation Check</th>
                  <th className="py-3 px-4 w-28">Status</th>
                  <th className="py-3 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1B2635] text-sm">
                {report.checks.map((check) => (
                  <tr key={check.id} className="align-top">
                    <td className="py-3.5 px-4 font-medium text-[#E6EDF3] text-xs sm:text-sm">
                      {check.name}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusCell status={check.status} />
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#CBD5E1] leading-relaxed">
                      {check.details}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Exportable Package Manifest Preview */}
      <section className="border border-[#223042] rounded-xl bg-[#111923] p-5 space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <FileArchive className="w-4 h-4 text-[#64748B]" />
            <h2 className="text-sm font-semibold text-[#E6EDF3]">
              Exportable Challenge Package Contents
            </h2>
          </div>
          <span className="font-mono text-xs text-[#8B9BB0]">
            {repository.name}-{activeChallenge.id}-package.zip
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs font-mono">
          <div className="p-3 rounded-lg bg-[#0D141C] border border-[#1E2A3A] space-y-1">
            <p className="text-[#E6EDF3]">README.md</p>
            <p className="font-sans text-[#8B9BB0]">Overview, metadata, sandbox run steps</p>
          </div>
          <div className="p-3 rounded-lg bg-[#0D141C] border border-[#1E2A3A] space-y-1">
            <p className="text-[#E6EDF3]">challenge.json</p>
            <p className="font-sans text-[#8B9BB0]">Full machine-readable challenge artifact</p>
          </div>
          <div className="p-3 rounded-lg bg-[#0D141C] border border-[#1E2A3A] space-y-1">
            <p className="text-[#E6EDF3]">requirements.md</p>
            <p className="font-sans text-[#8B9BB0]">Specification, criteria, edge cases</p>
          </div>
          <div className="p-3 rounded-lg bg-[#0D141C] border border-[#1E2A3A] space-y-1">
            <p className="text-[#E6EDF3]">reference_solution/</p>
            <p className="font-sans text-[#8B9BB0]">
              {solution
                ? `${solution.files.length} proposed file(s) + diffs & notes`
                : 'Pending generation'}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-[#0D141C] border border-[#1E2A3A] space-y-1">
            <p className="text-[#E6EDF3]">tests/</p>
            <p className="font-sans text-[#8B9BB0]">
              {testSuite
                ? `${testSuite.files.length} pytest file(s) + TEST_MAPPINGS.json`
                : 'Pending generation'}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-[#0D141C] border border-[#1E2A3A] space-y-1">
            <p className="text-[#E6EDF3]">validation_report.json</p>
            <p className="font-sans text-[#8B9BB0]">
              {report
                ? `Status: ${report.overallStatus} (unexecuted)`
                : 'Run validation to populate checks'}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
