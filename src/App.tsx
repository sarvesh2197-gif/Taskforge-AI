import { useEffect, useState } from 'react';
import {
  Download,
  FolderGit2,
  LayoutDashboard,
  ListChecks,
  Menu,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AnalysisProgressEvent,
  Challenge,
  WorkspaceRecord,
} from './types/taskforge';
import {
  analyzeRepositoryWithProgress,
  generateChallengesApi,
  generateReferenceSolutionApi,
  generateTestsApi,
  runValidationApi,
} from './services/api';
import { exportChallengePackageZip } from './services/exporter';
import { workspaceStore } from './storage/workspaceStore';
import {
  DashboardView,
  type AnalysisProgressMap,
} from './components/DashboardView';
import { AnalysisView } from './components/AnalysisView';
import { ChallengesView } from './components/ChallengesView';
import { ValidationView } from './components/ValidationView';

type NavSection = 'dashboard' | 'analysis' | 'challenges' | 'validation';

function createInitialProgress(): AnalysisProgressMap {
  return {
    connecting: { status: 'pending', message: 'Waiting to contact GitHub API' },
    structure: { status: 'pending', message: 'Waiting for repository metadata' },
    reading_files: { status: 'pending', message: 'Waiting for file selection' },
    preparing_context: { status: 'pending', message: 'Waiting for source files' },
  };
}

export default function App() {
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [workspaces, setWorkspaces] = useState<WorkspaceRecord[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);

  const [repoUrlInput, setRepoUrlInput] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState<AnalysisProgressMap | null>(null);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const [isGeneratingChallenges, setIsGeneratingChallenges] = useState(false);
  const [isGeneratingSolution, setIsGeneratingSolution] = useState(false);
  const [isGeneratingTests, setIsGeneratingTests] = useState(false);
  const [isRunningValidation, setIsRunningValidation] = useState(false);
  const [workflowError, setWorkflowError] = useState<string | null>(null);

  // Hydrate persisted workspaces from localStorage abstraction
  useEffect(() => {
    const saved = workspaceStore.listWorkspaces();
    setWorkspaces(saved);
    if (saved.length > 0) {
      setActiveWorkspaceId(saved[0].id);
    }
  }, []);

  const activeWorkspace =
    workspaces.find((w) => w.id === activeWorkspaceId) ?? null;

  const persistWorkspace = (updated: WorkspaceRecord) => {
    workspaceStore.saveWorkspace(updated);
    setWorkspaces(workspaceStore.listWorkspaces());
    setActiveWorkspaceId(updated.id);
  };

  const handleAnalyzeRepository = async (url: string) => {
    setDashboardError(null);
    setWorkflowError(null);
    setIsAnalyzing(true);
    setAnalysisProgress(createInitialProgress());

    try {
      const result = await analyzeRepositoryWithProgress(url, (event: AnalysisProgressEvent) => {
        if (event.type === 'progress' && event.stage && event.status) {
          const stage = event.stage;
          const status = event.status;
          const message = event.message ?? '';
          setAnalysisProgress((prev) => {
            const base = prev ?? createInitialProgress();
            return {
              ...base,
              [stage]: { status, message },
            };
          });
        }
      });

      const workspaceId = `${result.repository.owner.toLowerCase()}/${result.repository.name.toLowerCase()}`;
      const record: WorkspaceRecord = {
        id: workspaceId,
        repository: result.repository,
        fileContext: result.fileContext,
        challenges: [],
        selectedChallengeId: null,
        solutionsByChallengeId: {},
        testsByChallengeId: {},
        validationsByChallengeId: {},
        updatedAt: new Date().toISOString(),
      };

      persistWorkspace(record);
      setActiveNav('analysis');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Repository analysis failed unexpectedly.';
      setDashboardError(message);
      setAnalysisProgress((prev) => {
        if (!prev) return null;
        const next = { ...prev };
        const runningKey = (
          ['connecting', 'structure', 'reading_files', 'preparing_context'] as const
        ).find((k) => next[k].status === 'running');
        const targetKey = runningKey ?? 'connecting';
        next[targetKey] = { status: 'failed', message };
        return next;
      });
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleGenerateChallenges = async () => {
    if (!activeWorkspace) return;
    setWorkflowError(null);
    setIsGeneratingChallenges(true);

    try {
      const challenges = await generateChallengesApi(
        activeWorkspace.repository,
        activeWorkspace.fileContext
      );
      const updated: WorkspaceRecord = {
        ...activeWorkspace,
        challenges,
        selectedChallengeId: challenges[0]?.id ?? null,
        updatedAt: new Date().toISOString(),
      };
      persistWorkspace(updated);
      setActiveNav('challenges');
    } catch (err) {
      setWorkflowError(
        err instanceof Error ? err.message : 'Failed to generate coding challenges.'
      );
    } finally {
      setIsGeneratingChallenges(false);
    }
  };

  const handleSelectChallenge = (challengeId: string) => {
    if (!activeWorkspace) return;
    setWorkflowError(null);
    const updated: WorkspaceRecord = {
      ...activeWorkspace,
      selectedChallengeId: challengeId,
      updatedAt: activeWorkspace.updatedAt,
    };
    persistWorkspace(updated);
  };

  const handleGenerateSolution = async (challenge: Challenge) => {
    if (!activeWorkspace) return;
    setWorkflowError(null);
    setIsGeneratingSolution(true);

    try {
      const solution = await generateReferenceSolutionApi(
        activeWorkspace.repository,
        activeWorkspace.fileContext,
        challenge
      );

      // Re-run validation automatically if tests already exist so report stays current
      const existingTests = activeWorkspace.testsByChallengeId[challenge.id] ?? null;
      let nextValidations = activeWorkspace.validationsByChallengeId;
      if (existingTests) {
        try {
          const report = await runValidationApi(
            activeWorkspace.repository,
            challenge,
            solution,
            existingTests
          );
          nextValidations = { ...nextValidations, [challenge.id]: report };
        } catch {
          // Keep solution even if automatic validation call fails
        }
      }

      const updated: WorkspaceRecord = {
        ...activeWorkspace,
        selectedChallengeId: challenge.id,
        solutionsByChallengeId: {
          ...activeWorkspace.solutionsByChallengeId,
          [challenge.id]: solution,
        },
        validationsByChallengeId: nextValidations,
        updatedAt: new Date().toISOString(),
      };
      persistWorkspace(updated);
    } catch (err) {
      setWorkflowError(
        err instanceof Error ? err.message : 'Failed to generate reference solution.'
      );
    } finally {
      setIsGeneratingSolution(false);
    }
  };

  const handleGenerateTests = async (challenge: Challenge) => {
    if (!activeWorkspace) return;
    setWorkflowError(null);
    setIsGeneratingTests(true);

    try {
      const existingSolution = activeWorkspace.solutionsByChallengeId[challenge.id] ?? null;
      const testSuite = await generateTestsApi(
        activeWorkspace.repository,
        activeWorkspace.fileContext,
        challenge,
        existingSolution
      );

      let nextValidations = activeWorkspace.validationsByChallengeId;
      try {
        const report = await runValidationApi(
          activeWorkspace.repository,
          challenge,
          existingSolution,
          testSuite
        );
        nextValidations = { ...nextValidations, [challenge.id]: report };
      } catch {
        // Keep generated tests even if automatic validation fails
      }

      const updated: WorkspaceRecord = {
        ...activeWorkspace,
        selectedChallengeId: challenge.id,
        testsByChallengeId: {
          ...activeWorkspace.testsByChallengeId,
          [challenge.id]: testSuite,
        },
        validationsByChallengeId: nextValidations,
        updatedAt: new Date().toISOString(),
      };
      persistWorkspace(updated);
    } catch (err) {
      setWorkflowError(
        err instanceof Error ? err.message : 'Failed to generate automated pytest suite.'
      );
    } finally {
      setIsGeneratingTests(false);
    }
  };

  const handleRunValidation = async (challenge: Challenge) => {
    if (!activeWorkspace) return;
    setWorkflowError(null);
    setIsRunningValidation(true);

    try {
      const report = await runValidationApi(
        activeWorkspace.repository,
        challenge,
        activeWorkspace.solutionsByChallengeId[challenge.id] ?? null,
        activeWorkspace.testsByChallengeId[challenge.id] ?? null
      );
      const updated: WorkspaceRecord = {
        ...activeWorkspace,
        selectedChallengeId: challenge.id,
        validationsByChallengeId: {
          ...activeWorkspace.validationsByChallengeId,
          [challenge.id]: report,
        },
        updatedAt: new Date().toISOString(),
      };
      persistWorkspace(updated);
      setActiveNav('validation');
    } catch (err) {
      setWorkflowError(
        err instanceof Error ? err.message : 'Artifact validation failed.'
      );
    } finally {
      setIsRunningValidation(false);
    }
  };

  const handleExportPackage = async (challenge: Challenge) => {
    if (!activeWorkspace) return;
    try {
      await exportChallengePackageZip({
        repository: activeWorkspace.repository,
        challenge,
        solution: activeWorkspace.solutionsByChallengeId[challenge.id] ?? null,
        testSuite: activeWorkspace.testsByChallengeId[challenge.id] ?? null,
        validationReport: activeWorkspace.validationsByChallengeId[challenge.id] ?? null,
      });
    } catch (err) {
      setWorkflowError(
        err instanceof Error ? err.message : 'Failed to export challenge ZIP package.'
      );
    }
  };

  const handleOpenWorkspace = (id: string) => {
    setActiveWorkspaceId(id);
    setWorkflowError(null);
    setActiveNav('analysis');
    setMobileNavOpen(false);
  };

  const handleDeleteWorkspace = (id: string) => {
    workspaceStore.deleteWorkspace(id);
    const remaining = workspaceStore.listWorkspaces();
    setWorkspaces(remaining);
    if (activeWorkspaceId === id) {
      setActiveWorkspaceId(remaining[0]?.id ?? null);
    }
  };

  const selectedChallenge =
    activeWorkspace?.challenges.find((c) => c.id === activeWorkspace.selectedChallengeId) ??
    activeWorkspace?.challenges[0] ??
    null;

  const navItems: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'analysis', label: 'Repository Analysis', icon: FolderGit2 },
    { id: 'challenges', label: 'Challenges', icon: ListChecks },
    { id: 'validation', label: 'Validation Reports', icon: ShieldCheck },
  ];

  const sectionLabelMap: Record<NavSection, string> = {
    dashboard: 'Dashboard',
    analysis: 'Repository Analysis',
    challenges: 'Challenges',
    validation: 'Validation Reports',
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-14 px-5 flex items-center justify-between border-b border-[#223042]">
        <button
          type="button"
          onClick={() => {
            setActiveNav('dashboard');
            setMobileNavOpen(false);
          }}
          className="text-base font-bold tracking-tight text-[#F1F5F9] whitespace-nowrap shrink-0 cursor-pointer"
        >
          TaskForge AI
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden text-[#94A3B8] hover:text-white p-1"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="p-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveNav(item.id);
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-[#192536] text-[#F1F5F9]'
                  : 'text-[#8B9BB0] hover:text-[#E6EDF3] hover:bg-[#141D29]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Saved Workspaces in Sidebar */}
      <div className="mt-4 pt-4 px-3 border-t border-[#1D2836] flex-1 overflow-y-auto space-y-2">
        <div className="px-2 flex items-center justify-between">
          <span className="text-xs font-medium text-[#64748B]">Recent Repositories</span>
          <span className="text-[11px] font-mono text-[#52647A] tabular-nums">
            {workspaces.length}
          </span>
        </div>

        {workspaces.length === 0 ? (
          <p className="px-2 text-xs text-[#52647A]">No repositories analyzed yet.</p>
        ) : (
          <div className="space-y-1">
            {workspaces.map((ws) => {
              const isCurrent = ws.id === activeWorkspace?.id;
              return (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => handleOpenWorkspace(ws.id)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-[#162232] text-[#E6EDF3]'
                      : 'text-[#8B9BB0] hover:bg-[#141D29] hover:text-[#CBD5E1]'
                  }`}
                >
                  <p className="font-mono text-xs truncate">
                    {ws.repository.owner}/{ws.repository.name}
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                    {ws.challenges.length} challenge(s)
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="p-4 border-t border-[#1D2836] text-[11px] text-[#64748B] leading-relaxed">
        Read-only public Python repository inspection. Generated artifacts are unexecuted.
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B1117] text-[#E6EDF3] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[#223042] bg-[#0F1620] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-[#0F1620] border-r border-[#223042] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on Left, Single Contextual Primary Action on Right */}
        <header className="h-14 px-4 sm:px-6 border-b border-[#223042] bg-[#0F1620] sticky top-0 z-30 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 text-[#94A3B8] hover:text-white rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
              <span className="text-[#8B9BB0] whitespace-nowrap shrink-0">
                {sectionLabelMap[activeNav]}
              </span>
              {activeWorkspace && activeNav !== 'dashboard' && (
                <>
                  <span className="text-[#475569]" aria-hidden="true">
                    /
                  </span>
                  <span className="font-mono text-[#E6EDF3] truncate">
                    {activeWorkspace.repository.owner}/{activeWorkspace.repository.name}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="shrink-0">
            {selectedChallenge && activeNav !== 'dashboard' ? (
              <button
                type="button"
                onClick={() => handleExportPackage(selectedChallenge)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#E2E8F0] bg-[#172230] hover:bg-[#1F2E42] border border-[#2A3A4F] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Package (.zip)</span>
              </button>
            ) : activeNav !== 'dashboard' ? (
              <button
                type="button"
                onClick={() => setActiveNav('dashboard')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#E2E8F0] bg-[#172230] hover:bg-[#1F2E42] border border-[#2A3A4F] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>New Analysis</span>
              </button>
            ) : null}
          </div>
        </header>

        {/* Active Section Viewport */}
        <main className="flex-1 p-5 sm:p-8">
          {activeNav === 'dashboard' && (
            <DashboardView
              repoUrl={repoUrlInput}
              onRepoUrlChange={setRepoUrlInput}
              onAnalyze={handleAnalyzeRepository}
              isAnalyzing={isAnalyzing}
              progress={analysisProgress}
              errorMessage={dashboardError}
              workspaces={workspaces}
              onOpenWorkspace={handleOpenWorkspace}
              onDeleteWorkspace={handleDeleteWorkspace}
            />
          )}

          {activeNav === 'analysis' && (
            <AnalysisView
              repository={activeWorkspace?.repository ?? null}
              fileContext={activeWorkspace?.fileContext ?? []}
              hasChallenges={(activeWorkspace?.challenges.length ?? 0) > 0}
              isGeneratingChallenges={isGeneratingChallenges}
              challengeError={workflowError}
              onGenerateChallenges={handleGenerateChallenges}
              onGoToDashboard={() => setActiveNav('dashboard')}
              onGoToChallenges={() => setActiveNav('challenges')}
            />
          )}

          {activeNav === 'challenges' && (
            <ChallengesView
              repository={activeWorkspace?.repository ?? null}
              challenges={activeWorkspace?.challenges ?? []}
              selectedChallengeId={activeWorkspace?.selectedChallengeId ?? null}
              solutionsByChallengeId={activeWorkspace?.solutionsByChallengeId ?? {}}
              testsByChallengeId={activeWorkspace?.testsByChallengeId ?? {}}
              validationsByChallengeId={activeWorkspace?.validationsByChallengeId ?? {}}
              isGeneratingChallenges={isGeneratingChallenges}
              isGeneratingSolution={isGeneratingSolution}
              isGeneratingTests={isGeneratingTests}
              isRunningValidation={isRunningValidation}
              errorMessage={workflowError}
              onSelectChallenge={handleSelectChallenge}
              onGenerateChallenges={handleGenerateChallenges}
              onGenerateSolution={handleGenerateSolution}
              onGenerateTests={handleGenerateTests}
              onRunValidation={handleRunValidation}
              onExportPackage={handleExportPackage}
              onGoToDashboard={() => setActiveNav('dashboard')}
            />
          )}

          {activeNav === 'validation' && (
            <ValidationView
              repository={activeWorkspace?.repository ?? null}
              challenges={activeWorkspace?.challenges ?? []}
              selectedChallengeId={activeWorkspace?.selectedChallengeId ?? null}
              solutionsByChallengeId={activeWorkspace?.solutionsByChallengeId ?? {}}
              testsByChallengeId={activeWorkspace?.testsByChallengeId ?? {}}
              validationsByChallengeId={activeWorkspace?.validationsByChallengeId ?? {}}
              isRunningValidation={isRunningValidation}
              errorMessage={workflowError}
              onSelectChallenge={handleSelectChallenge}
              onRunValidation={handleRunValidation}
              onExportPackage={handleExportPackage}
              onGoToChallenges={() => setActiveNav('challenges')}
              onGoToDashboard={() => setActiveNav('dashboard')}
            />
          )}
        </main>
      </div>
    </div>
  );
}
