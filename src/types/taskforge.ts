export type Difficulty = 'Easy' | 'Medium' | 'Hard';

export interface GenerationMetadata {
  model: string;
  schemaVersion: string;
  promptVersion: string;
  generatedAt: string;
  repositoryUrl: string;
}

export interface FileSnippet {
  path: string;
  content: string;
  sizeBytes: number;
  isTest: boolean;
  truncated?: boolean;
}

export interface RepositoryModule {
  name: string;
  responsibility: string;
  files: string[];
}

export interface RepositoryAnalysis {
  summary: string;
  mainLanguageFramework: string;
  architecture: string;
  modules: RepositoryModule[];
  existingFeatures: string[];
  testStrategy: string;
  opportunities: string[];
  uncertainties: string[];
  confidence: 'High' | 'Medium' | 'Low';
}

export interface RepositoryInfo {
  owner: string;
  name: string;
  url: string;
  defaultBranch: string;
  description?: string;
  detectedLanguage: string;
  inspectedFiles: string[];
  testFiles: string[];
  fileTree: string[];
  totalFilesInRepo: number;
  analysisLimited: boolean;
  limitNotice?: string;
  totalBytesSentToAi: number;
  analysis: RepositoryAnalysis;
  metadata: GenerationMetadata;
}

export interface ChallengeRequirement {
  id: string;
  description: string;
}

export interface AcceptanceCriterion {
  id: string;
  description: string;
}

export interface Challenge {
  id: string;
  title: string;
  problemStatement: string;
  userStory: string;
  difficulty: Difficulty;
  category: string;
  estimatedMinutes: number;
  relevantFiles: string[];
  potentialImplementationAreas: string[];
  requirements: ChallengeRequirement[];
  acceptanceCriteria: AcceptanceCriterion[];
  edgeCases: string[];
  assumptions: string[];
  uncertainty: string[];
  metadata: GenerationMetadata;
}

export interface GeneratedFile {
  path: string;
  action: 'create' | 'modify';
  content: string;
  explanation?: string;
  unifiedDiff?: string;
}

export interface ReferenceSolution {
  summary: string;
  files: GeneratedFile[];
  assumptions: string[];
  unresolvedQuestions: string[];
  executionStatus: 'not_executed';
  metadata: GenerationMetadata;
}

export interface TestMapping {
  testName: string;
  acceptanceCriteriaIds: string[];
  purpose: string;
}

export interface GeneratedTestFile {
  path: string;
  content: string;
  testMappings: TestMapping[];
}

export interface TestSuiteArtifact {
  files: GeneratedTestFile[];
  requiredFixtures: string[];
  requiredDependencies: string[];
  assumptions: string[];
  executionStatus: 'not_executed';
  metadata: GenerationMetadata;
}

export type ValidationStatus = 'passed' | 'warning' | 'failed';

export interface ValidationCheck {
  id: string;
  name: string;
  status: ValidationStatus;
  details: string;
}

export interface ValidationReport {
  checks: ValidationCheck[];
  overallStatus: ValidationStatus;
  codeExecutionPerformed: false;
  disclaimer: string;
  generatedAt: string;
  challengeId: string;
}

export interface WorkspaceRecord {
  id: string;
  repository: RepositoryInfo;
  fileContext: FileSnippet[];
  challenges: Challenge[];
  selectedChallengeId: string | null;
  solutionsByChallengeId: Record<string, ReferenceSolution>;
  testsByChallengeId: Record<string, TestSuiteArtifact>;
  validationsByChallengeId: Record<string, ValidationReport>;
  updatedAt: string;
}

export type AnalysisStageId =
  | 'connecting'
  | 'structure'
  | 'reading_files'
  | 'preparing_context';

export interface AnalysisProgressEvent {
  type: 'progress' | 'complete' | 'error';
  stage?: AnalysisStageId;
  status?: 'running' | 'completed';
  message?: string;
  payload?: {
    repository: RepositoryInfo;
    fileContext: FileSnippet[];
  };
  error?: string;
  code?: string;
}
