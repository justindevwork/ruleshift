import {
  buildSafetyReport,
  runDriftLinter,
  type DriftLinterOptions,
  type SafetyFinding,
  type SafetyReport,
} from './driftLinter';
import type { IsoDateString, SharedRulesetV1 } from './ruleset.schema';
import type { CompileResult } from './tokenEngine';

export const PLANCHECK_EXPECTED_FLAW_COUNT = 5;
export const PLANCHECK_EXPECTED_MAX_POINTS = 100;

export interface PlanCheckLabelValue {
  label: string;
  value: string;
  notes?: string;
}

export interface PlanCheckClientProfile {
  name: string;
  dob: IsoDateString;
  age: number;
  employmentStatus: string;
  grossAnnualIncome: number;
  employerSG: number;
  riskProfile: string;
  healthNotes: string;
  additionalDetails: Array<{ label: string; value: string }>;
}

export interface PlanCheckBalanceSheetItem {
  name: string;
  owner: string;
  category: string;
  value: number;
  centrelinkAssessable?: number;
  notes: string;
}

export interface PlanCheckModellingSection {
  id: string;
  title: string;
  highlightFlag?: string;
  rows: Array<{ metric: string; value: string; notes: string }>;
}

export interface PlanCheckDraftClause {
  id: string;
  section: string;
  text: string;
  isFlaw: boolean;
  severity: 'None' | 'High' | 'Critical' | string;
  flawCategory: string;
  expectedRemediation: string;
  feedback: string;
  citation: string;
  points: number;
}

export interface PlanCheckCaseV1 {
  meta: {
    id: string;
    title: string;
    difficulty: string;
    targetExperience: string;
    domains: string[];
    regulatoryBaseline: string;
    reviewDueDate: IsoDateString;
    passThresholdPct: number;
    disclaimer: string;
  };
  crmTabs: {
    factFind: {
      adviceDate: IsoDateString;
      practiceName: string;
      adviserName: string;
      householdProfile: {
        relationshipStatus: string;
        location: string;
        residencyStatus: string;
        dependants: string;
      };
      clients: PlanCheckClientProfile[];
      goals: Array<{
        goal: string;
        target: string;
        timeframe: string;
        priority: string;
      }>;
      scopeOfAdvice: {
        inScope: string[];
        outOfScope: string[];
      };
      balanceSheet: {
        assets: PlanCheckBalanceSheetItem[];
        liabilities: PlanCheckBalanceSheetItem[];
        totals: {
          totalAssets: number;
          totalLiabilities: number;
          netWorth: number;
          additionalTotals: Array<{ label: string; value: string }>;
        };
      };
      cashflowSummary: PlanCheckLabelValue[];
      existingInsurance: Array<{
        owner: string;
        policy: string;
        lifeCover: number;
        tpdCover: number;
        annualPremium: number;
        notes: string;
      }>;
    };
    modellingFigures: {
      valuationBasis: string;
      regulatoryParameters: Array<{ parameter: string; value: string }>;
      sections: PlanCheckModellingSection[];
      feeScheduleReconciled: {
        initialFeeInclGST: number;
        ongoingAnnualFeeInclGST: number;
        fundingSource: string;
        breakdownNotes: string;
      };
    };
    adviserBriefAndFileNotes: {
      adviserBriefSummary: string;
      atoContributionHistory: Array<{
        client: string;
        financialYear: string;
        concessional: string | number;
        nonConcessional: number;
        note: string;
      }>;
      verificationFileNotes: Array<{
        date: IsoDateString;
        source: string;
        detail: string;
      }>;
    };
  };
  draftClauses: PlanCheckDraftClause[];
  scoringRules: {
    maxPoints: number;
    passThresholdPct: number;
    minFlawsRequiredToPass: number;
    truePositiveExactMatchPoints: number;
    truePositiveWrongCategoryPoints: number;
    falsePositiveDeduction: number;
    minScore: number;
    allowUnlimitedRetries: boolean;
    flawCategories: string[];
    gradingSummary: string;
  };
}

export interface PlanCheckManifestScenario {
  id: string;
  file: string | null;
  title: string;
  difficulty: string;
  targetExperience: string;
  domains: string[];
  regulatoryBaseline: string;
  reviewDueDate: IsoDateString;
  passThresholdPct: number;
  clauseCount: number;
  flawCount: number;
  status: 'active' | 'coming_soon' | 'archived' | string;
  version: string;
}

export interface PlanCheckManifestV1 {
  manifestVersion: string;
  appTitle: string;
  appSubtitle?: string;
  schemaVersion: string;
  lastReviewedDate: IsoDateString;
  nextScheduledRegulatoryCheck: IsoDateString;
  canonicalFlawCategories: string[];
  scenarios: PlanCheckManifestScenario[];
}

export function shouldSkipPlanCheckManifestEntry(entry: PlanCheckManifestScenario): boolean {
  return entry.status === 'archived' || entry.file === null;
}

function deduplicateFindings(findings: SafetyFinding[]): SafetyFinding[] {
  const seen = new Set<string>();
  const out: SafetyFinding[] = [];
  for (const f of findings) {
    const key = `${f.severity}|${f.code}|${f.jsonPath}|${f.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(f);
  }
  return out;
}

export function validatePlanCheckCase(
  scenario: PlanCheckCaseV1,
  ruleset: SharedRulesetV1,
  compileContext?: CompileResult<PlanCheckCaseV1>,
): SafetyReport {
  const findings: SafetyFinding[] = [];

  const flawClauses = scenario.draftClauses.filter((c) => c.isFlaw);
  const actualFlawCount = flawClauses.length;
  const actualPoints = flawClauses.reduce((sum, c) => sum + c.points, 0);

  if (actualPoints !== PLANCHECK_EXPECTED_MAX_POINTS || actualFlawCount !== PLANCHECK_EXPECTED_FLAW_COUNT) {
    findings.push({
      severity: 'RED',
      code: 'PLANCHECK_FLAW_POINTS_MISMATCH',
      message: `PlanCheck flaw points must sum to ${PLANCHECK_EXPECTED_MAX_POINTS} across ${PLANCHECK_EXPECTED_FLAW_COUNT} flaws (got ${actualPoints} points across ${actualFlawCount} flaws).`,
      jsonPath: 'draftClauses',
      details: {
        expected: PLANCHECK_EXPECTED_MAX_POINTS,
        actual: actualPoints,
        expectedFlawCount: PLANCHECK_EXPECTED_FLAW_COUNT,
        actualFlawCount,
      },
    });
  }

  for (let i = 0; i < scenario.draftClauses.length; i += 1) {
    const clause = scenario.draftClauses[i];
    if (!clause.isFlaw && clause.points !== 0) {
      findings.push({
        severity: 'RED',
        code: 'PLANCHECK_FLAW_POINTS_MISMATCH',
        message: `Non-flaw clause "${clause.id}" must have 0 points (got ${clause.points}).`,
        jsonPath: `draftClauses[${i}].points`,
        details: { expected: 0, actual: clause.points },
      });
    }
  }

  if (scenario.scoringRules.maxPoints !== PLANCHECK_EXPECTED_MAX_POINTS) {
    findings.push({
      severity: 'RED',
      code: 'PLANCHECK_FLAW_POINTS_MISMATCH',
      message: `PlanCheck scoringRules.maxPoints must equal ${PLANCHECK_EXPECTED_MAX_POINTS} (got ${scenario.scoringRules.maxPoints}).`,
      jsonPath: 'scoringRules.maxPoints',
      details: {
        expected: PLANCHECK_EXPECTED_MAX_POINTS,
        actual: scenario.scoringRules.maxPoints,
      },
    });
  }

  // Core drift linter (PlanCheck uses UNIVERSAL banlist ONLY — "WealthSolver" is allowed!)
  const lintOptions: DriftLinterOptions = {
    appId: 'plancheck',
    ...(compileContext
      ? {
          appliedNumericBindings: compileContext.appliedNumericBindings,
          tokenOutputsByPath: compileContext.tokenOutputsByPath,
          literalOutputsByPath: compileContext.literalOutputsByPath,
          outputSpansByPath: compileContext.outputSpansByPath,
          templateMeta: compileContext.templateMeta,
          compileDiagnostics: compileContext.diagnostics,
        }
      : {}),
  };
  const lintReport = runDriftLinter(scenario, ruleset, lintOptions);
  return buildSafetyReport(deduplicateFindings([...findings, ...lintReport.findings]));
}

export function validatePlanCheckManifest(
  manifest: PlanCheckManifestV1,
  ruleset: SharedRulesetV1,
  compileContext?: CompileResult<PlanCheckManifestV1>,
): SafetyReport {
  const lintReport = runDriftLinter(manifest, ruleset, {
    appId: 'plancheck',
    ...(compileContext
      ? {
          appliedNumericBindings: compileContext.appliedNumericBindings,
          tokenOutputsByPath: compileContext.tokenOutputsByPath,
          literalOutputsByPath: compileContext.literalOutputsByPath,
          outputSpansByPath: compileContext.outputSpansByPath,
          templateMeta: compileContext.templateMeta,
          compileDiagnostics: compileContext.diagnostics,
        }
      : {}),
  });
  return buildSafetyReport(deduplicateFindings(lintReport.findings));
}
