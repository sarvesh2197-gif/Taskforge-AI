import type {
  Challenge,
  ReferenceSolution,
  RepositoryInfo,
  TestSuiteArtifact,
  ValidationCheck,
  ValidationReport,
  ValidationStatus,
} from '../src/types/taskforge.ts';

export const EXECUTION_DISCLAIMER =
  'Code execution has not been performed in this MVP. Reference solutions and tests are generated artifacts and require execution in an isolated sandbox before they can be certified as working.';

function isSafeRelativePath(p: string): boolean {
  if (!p || typeof p !== 'string') return false;
  const trimmed = p.trim();
  if (!trimmed || trimmed.startsWith('/') || trimmed.startsWith('\\') || trimmed.includes('\0')) {
    return false;
  }
  const normalized = trimmed.replace(/\\/g, '/');
  const parts = normalized.split('/');
  return !parts.some((seg) => seg === '..' || seg === '.');
}

function extractPythonModuleCandidates(filePath: string): string[] {
  const clean = filePath.replace(/\\/g, '/').replace(/^src\//, '');
  if (!clean.endsWith('.py')) return [];
  const withoutExt = clean.slice(0, -3);
  const dotted = withoutExt.replace(/\//g, '.').replace(/\.__init__$/, '');
  const parts = dotted.split('.').filter(Boolean);
  const candidates = new Set<string>();
  if (dotted) candidates.add(dotted);
  if (parts.length > 0) {
    candidates.add(parts[0]);
    candidates.add(parts[parts.length - 1]);
  }
  return Array.from(candidates);
}

export interface ValidationInput {
  repository: RepositoryInfo;
  challenge: Challenge;
  solution?: ReferenceSolution | null;
  testSuite?: TestSuiteArtifact | null;
}

/**
 * Performs strictly artifact-level validation.
 * Never executes arbitrary repository or generated Python code.
 */
export function runArtifactValidation(input: ValidationInput): ValidationReport {
  const { repository, challenge, solution, testSuite } = input;
  const checks: ValidationCheck[] = [];

  // 1. Required challenge fields are present
  const missingFields: string[] = [];
  if (!challenge.id?.trim()) missingFields.push('id');
  if (!challenge.title?.trim()) missingFields.push('title');
  if (!challenge.problemStatement?.trim()) missingFields.push('problemStatement');
  if (!challenge.userStory?.trim()) missingFields.push('userStory');
  if (!['Easy', 'Medium', 'Hard'].includes(challenge.difficulty)) missingFields.push('difficulty');
  if (!challenge.category?.trim()) missingFields.push('category');
  if (typeof challenge.estimatedMinutes !== 'number' || challenge.estimatedMinutes <= 0) {
    missingFields.push('estimatedMinutes');
  }
  if (!Array.isArray(challenge.relevantFiles) || challenge.relevantFiles.length === 0) {
    missingFields.push('relevantFiles');
  }
  if (!Array.isArray(challenge.edgeCases) || challenge.edgeCases.length === 0) {
    missingFields.push('edgeCases');
  }

  const repoPathSet = new Set([...repository.fileTree, ...repository.inspectedFiles]);
  const unverifiedRelevantFiles = (challenge.relevantFiles ?? []).filter(
    (f) => !repoPathSet.has(f)
  );

  if (missingFields.length > 0) {
    checks.push({
      id: 'challenge-required-fields',
      name: 'Required challenge fields present',
      status: 'failed',
      details: `Missing or invalid challenge fields: ${missingFields.join(', ')}.`,
    });
  } else if (unverifiedRelevantFiles.length > 0) {
    checks.push({
      id: 'challenge-required-fields',
      name: 'Required challenge fields present',
      status: 'warning',
      details: `All required fields exist, but ${unverifiedRelevantFiles.length} referenced file(s) were not in the inspected file tree (${unverifiedRelevantFiles.join(', ')}).`,
    });
  } else {
    checks.push({
      id: 'challenge-required-fields',
      name: 'Required challenge fields present',
      status: 'passed',
      details: `All required challenge metadata, problem statement, user story, edge cases, and ${challenge.relevantFiles.length} verified repository file reference(s) are present.`,
    });
  }

  // 2. Functional requirements count (>= 3)
  const validReqs = (challenge.requirements ?? []).filter(
    (r) => r.id?.trim() && r.description?.trim()
  );
  if (validReqs.length >= 3) {
    checks.push({
      id: 'functional-requirements',
      name: 'Functional requirements coverage',
      status: 'passed',
      details: `${validReqs.length} structured functional requirements defined with stable identifiers.`,
    });
  } else if (validReqs.length > 0) {
    checks.push({
      id: 'functional-requirements',
      name: 'Functional requirements coverage',
      status: 'warning',
      details: `Only ${validReqs.length} functional requirement(s) found; at least 3 are recommended for clear task specification.`,
    });
  } else {
    checks.push({
      id: 'functional-requirements',
      name: 'Functional requirements coverage',
      status: 'failed',
      details: 'No functional requirements are defined for this challenge.',
    });
  }

  // 3. Acceptance criteria present
  const validCriteria = (challenge.acceptanceCriteria ?? []).filter(
    (ac) => ac.id?.trim() && ac.description?.trim()
  );
  const validCriteriaIds = new Set(validCriteria.map((ac) => ac.id.trim()));
  if (validCriteria.length >= 2) {
    checks.push({
      id: 'acceptance-criteria',
      name: 'Acceptance criteria specification',
      status: 'passed',
      details: `${validCriteria.length} testable acceptance criteria defined (${Array.from(validCriteriaIds).join(', ')}).`,
    });
  } else if (validCriteria.length === 1) {
    checks.push({
      id: 'acceptance-criteria',
      name: 'Acceptance criteria specification',
      status: 'warning',
      details: 'Only 1 acceptance criterion is defined. Multiple criteria improve evaluation rigor.',
    });
  } else {
    checks.push({
      id: 'acceptance-criteria',
      name: 'Acceptance criteria specification',
      status: 'failed',
      details: 'Challenge has no acceptance criteria.',
    });
  }

  // 4. Tests are present and non-empty
  const testFiles = testSuite?.files ?? [];
  const nonEmptyTestFiles = testFiles.filter((f) => f.path?.trim() && f.content?.trim().length > 20);
  const totalPytestFunctions = nonEmptyTestFiles.reduce((sum, file) => {
    const matches = file.content.match(/^\s*(?:async\s+)?def\s+test_[a-zA-Z0-9_]+\s*\(/gm);
    return sum + (matches ? matches.length : 0);
  }, 0);

  if (!testSuite || nonEmptyTestFiles.length === 0) {
    checks.push({
      id: 'tests-present',
      name: 'Automated test files present',
      status: 'failed',
      details: 'No pytest test files have been generated yet. Run "Generate Tests" before exporting.',
    });
  } else if (totalPytestFunctions === 0) {
    checks.push({
      id: 'tests-present',
      name: 'Automated test files present',
      status: 'warning',
      details: `${nonEmptyTestFiles.length} test file(s) exist, but no standard "def test_*" pytest functions were detected.`,
    });
  } else {
    checks.push({
      id: 'tests-present',
      name: 'Automated test files present',
      status: 'passed',
      details: `${nonEmptyTestFiles.length} non-empty test file(s) containing ${totalPytestFunctions} pytest test function(s).`,
    });
  }

  // 5. Test-to-acceptance-criteria traceability
  if (!testSuite || nonEmptyTestFiles.length === 0) {
    checks.push({
      id: 'test-criteria-mapping',
      name: 'Test purpose and acceptance criteria mapping',
      status: 'failed',
      details: 'Cannot verify test traceability because no test suite is present.',
    });
  } else {
    const allMappings = nonEmptyTestFiles.flatMap((f) => f.testMappings ?? []);
    const mappingsWithPurpose = allMappings.filter((m) => m.testName?.trim() && m.purpose?.trim());
    const mappingsWithValidIds = allMappings.filter(
      (m) =>
        Array.isArray(m.acceptanceCriteriaIds) &&
        m.acceptanceCriteriaIds.some((id) => validCriteriaIds.has(id.trim()))
    );

    const coveredCriteria = new Set<string>();
    for (const m of allMappings) {
      for (const id of m.acceptanceCriteriaIds ?? []) {
        if (validCriteriaIds.has(id.trim())) {
          coveredCriteria.add(id.trim());
        }
      }
    }
    const uncoveredCriteria = Array.from(validCriteriaIds).filter((id) => !coveredCriteria.has(id));

    if (allMappings.length === 0) {
      checks.push({
        id: 'test-criteria-mapping',
        name: 'Test purpose and acceptance criteria mapping',
        status: 'failed',
        details: 'Generated test files lack structured mappings to acceptance criteria.',
      });
    } else if (
      mappingsWithPurpose.length < allMappings.length ||
      mappingsWithValidIds.length < allMappings.length ||
      uncoveredCriteria.length > 0
    ) {
      const notes: string[] = [];
      if (mappingsWithPurpose.length < allMappings.length) {
        notes.push(`${allMappings.length - mappingsWithPurpose.length} test(s) missing stated purpose`);
      }
      if (mappingsWithValidIds.length < allMappings.length) {
        notes.push(`${allMappings.length - mappingsWithValidIds.length} test(s) reference unknown criteria IDs`);
      }
      if (uncoveredCriteria.length > 0) {
        notes.push(`uncovered criteria: ${uncoveredCriteria.join(', ')}`);
      }
      checks.push({
        id: 'test-criteria-mapping',
        name: 'Test purpose and acceptance criteria mapping',
        status: 'warning',
        details: `${coveredCriteria.size}/${validCriteriaIds.size} acceptance criteria mapped across ${allMappings.length} test(s). Notes: ${notes.join('; ')}.`,
      });
    } else {
      checks.push({
        id: 'test-criteria-mapping',
        name: 'Test purpose and acceptance criteria mapping',
        status: 'passed',
        details: `All ${allMappings.length} mapped test(s) include a stated purpose and cover all ${validCriteriaIds.size} acceptance criteria.`,
      });
    }
  }

  // 6. Reference solution files present
  const solutionFiles = solution?.files ?? [];
  const validSolutionFiles = solutionFiles.filter(
    (f) => f.path?.trim() && f.content?.trim().length > 0 && (f.action === 'create' || f.action === 'modify')
  );

  if (!solution || validSolutionFiles.length === 0) {
    checks.push({
      id: 'reference-solution-present',
      name: 'Reference solution artifacts present',
      status: 'failed',
      details: 'No reference solution files are present. Run "Generate Reference Solution" to complete the package.',
    });
  } else {
    const unsafePaths = validSolutionFiles.filter((f) => !isSafeRelativePath(f.path));
    if (unsafePaths.length > 0) {
      checks.push({
        id: 'reference-solution-present',
        name: 'Reference solution artifacts present',
        status: 'failed',
        details: `Unsafe file path(s) detected in reference solution: ${unsafePaths.map((f) => f.path).join(', ')}.`,
      });
    } else {
      checks.push({
        id: 'reference-solution-present',
        name: 'Reference solution artifacts present',
        status: 'passed',
        details: `${validSolutionFiles.length} reference solution file artifact(s) present (marked unexecuted).`,
      });
    }
  }

  // 7. Path and interface compatibility between reference solution, repository, and tests
  if (!solution || !testSuite || validSolutionFiles.length === 0 || nonEmptyTestFiles.length === 0) {
    checks.push({
      id: 'path-interface-compatibility',
      name: 'Solution and test path/interface compatibility',
      status: 'warning',
      details: 'Both reference solution and test artifacts are needed to cross-check file paths and module imports.',
    });
  } else {
    const issues: string[] = [];

    // Check modified paths exist in repo
    const missingModifyTargets = validSolutionFiles
      .filter((f) => f.action === 'modify' && !repoPathSet.has(f.path))
      .map((f) => f.path);
    if (missingModifyTargets.length > 0) {
      issues.push(
        `Solution marks non-inspected path(s) as "modify": ${missingModifyTargets.join(', ')}`
      );
    }

    // Check test file paths are safe
    const unsafeTestPaths = nonEmptyTestFiles.filter((f) => !isSafeRelativePath(f.path));
    if (unsafeTestPaths.length > 0) {
      issues.push(`Unsafe test path(s): ${unsafeTestPaths.map((f) => f.path).join(', ')}`);
    }

    // Check whether test code references at least one module/symbol from solution or repo files
    const candidateModules = new Set<string>();
    for (const f of validSolutionFiles) {
      for (const mod of extractPythonModuleCandidates(f.path)) {
        candidateModules.add(mod);
      }
    }
    for (const f of challenge.relevantFiles) {
      for (const mod of extractPythonModuleCandidates(f)) {
        candidateModules.add(mod);
      }
    }

    const combinedTestCode = nonEmptyTestFiles.map((f) => f.content).join('\n');
    const matchedModules = Array.from(candidateModules).filter((mod) =>
      combinedTestCode.includes(mod)
    );

    if (candidateModules.size > 0 && matchedModules.length === 0) {
      issues.push(
        'Test files do not appear to import or reference module names matching the repository or reference solution paths.'
      );
    }

    if (unsafeTestPaths.length > 0) {
      checks.push({
        id: 'path-interface-compatibility',
        name: 'Solution and test path/interface compatibility',
        status: 'failed',
        details: issues.join(' '),
      });
    } else if (issues.length > 0) {
      checks.push({
        id: 'path-interface-compatibility',
        name: 'Solution and test path/interface compatibility',
        status: 'warning',
        details: issues.join(' '),
      });
    } else {
      checks.push({
        id: 'path-interface-compatibility',
        name: 'Solution and test path/interface compatibility',
        status: 'passed',
        details: `All solution and test paths are valid relative paths, and test imports align with target module(s): ${matchedModules.slice(0, 5).join(', ')}.`,
      });
    }
  }

  // 8. Generation metadata recorded
  const missingMeta: string[] = [];
  if (!repository.metadata?.model || !repository.metadata?.generatedAt || !repository.metadata?.repositoryUrl) {
    missingMeta.push('repository analysis');
  }
  if (!challenge.metadata?.model || !challenge.metadata?.generatedAt) {
    missingMeta.push('challenge');
  }
  if (solution && (!solution.metadata?.model || !solution.metadata?.generatedAt)) {
    missingMeta.push('reference solution');
  }
  if (testSuite && (!testSuite.metadata?.model || !testSuite.metadata?.generatedAt)) {
    missingMeta.push('test suite');
  }

  if (missingMeta.length > 0) {
    checks.push({
      id: 'generation-metadata',
      name: 'Generation metadata recorded',
      status: 'warning',
      details: `Incomplete model/timestamp provenance on: ${missingMeta.join(', ')}.`,
    });
  } else {
    checks.push({
      id: 'generation-metadata',
      name: 'Generation metadata recorded',
      status: 'passed',
      details: `Model (${challenge.metadata.model}), schema (${challenge.metadata.schemaVersion}), repository URL, and UTC timestamps are recorded across all generated artifacts.`,
    });
  }

  let overallStatus: ValidationStatus = 'passed';
  if (checks.some((c) => c.status === 'failed')) {
    overallStatus = 'failed';
  } else if (checks.some((c) => c.status === 'warning')) {
    overallStatus = 'warning';
  }

  return {
    checks,
    overallStatus,
    codeExecutionPerformed: false,
    disclaimer: EXECUTION_DISCLAIMER,
    generatedAt: new Date().toISOString(),
    challengeId: challenge.id,
  };
}
