import papertrailTicket01Baseline from '../../fixtures/baselines/papertrail/ticket-01.json';
import papertrailTicket02Baseline from '../../fixtures/baselines/papertrail/ticket-02.json';
import papertrailTicket03Baseline from '../../fixtures/baselines/papertrail/ticket-03.json';
import papertrailTicket04Baseline from '../../fixtures/baselines/papertrail/ticket-04.json';
import papertrailTicket05Baseline from '../../fixtures/baselines/papertrail/ticket-05.json';
import papertrailTicket06Baseline from '../../fixtures/baselines/papertrail/ticket-06.json';
import papertrailTicket07Baseline from '../../fixtures/baselines/papertrail/ticket-07.json';
import papertrailManifestBaseline from '../../fixtures/baselines/papertrail/manifest.json';
import plancheckCase01Baseline from '../../fixtures/baselines/plancheck/case-01.json';
import plancheckCase02Baseline from '../../fixtures/baselines/plancheck/case-02.json';
import plancheckManifestBaseline from '../../fixtures/baselines/plancheck/manifest.json';
import papertrailTicket01Template from '../data/templates/papertrail/ticket-01.template.json';
import papertrailTicket02Template from '../data/templates/papertrail/ticket-02.template.json';
import papertrailTicket03Template from '../data/templates/papertrail/ticket-03.template.json';
import papertrailTicket04Template from '../data/templates/papertrail/ticket-04.template.json';
import papertrailTicket05Template from '../data/templates/papertrail/ticket-05.template.json';
import papertrailTicket06Template from '../data/templates/papertrail/ticket-06.template.json';
import papertrailTicket07Template from '../data/templates/papertrail/ticket-07.template.json';
import papertrailManifestTemplate from '../data/templates/papertrail/manifest.template.json';
import plancheckCase01Template from '../data/templates/plancheck/case-01.template.json';
import plancheckCase02Template from '../data/templates/plancheck/case-02.template.json';
import plancheckManifestTemplate from '../data/templates/plancheck/manifest.template.json';
import { computeJsonDiff, type DiffEntry } from './diffEngine';
import type { GateStatus, SafetyReport } from './driftLinter';
import {
  buildSaturatedPersistedState,
  encodeSuspendData,
  validatePaperTrailCartridge,
  validatePaperTrailManifest,
  type PaperTrailManifest,
  type TicketCartridge,
} from './papertrailAdapter';
import {
  validatePlanCheckCase,
  validatePlanCheckManifest,
  type PlanCheckCaseV1,
  type PlanCheckManifestV1,
} from './plancheckAdapter';
import type { RuleShiftAppId, SharedRulesetV1 } from './ruleset.schema';
import { compileTemplate } from './tokenEngine';

export type CompiledArtifactId =
  | 'papertrail-ticket-01'
  | 'papertrail-ticket-02'
  | 'papertrail-ticket-03'
  | 'papertrail-ticket-04'
  | 'papertrail-ticket-05'
  | 'papertrail-ticket-06'
  | 'papertrail-ticket-07'
  | 'papertrail-manifest'
  | 'plancheck-case-01'
  | 'plancheck-case-02'
  | 'plancheck-manifest';

export interface CompiledArtifactSummary {
  id: CompiledArtifactId;
  appId: RuleShiftAppId;
  label: string;
  subtitle: string;
  compiled: unknown;
  baseline: unknown;
  report: SafetyReport;
  diffs: DiffEntry[];
  suspendDataChars?: number;
  scormScoId?: string;
  scenarioTitle: string;
  scenarioSummary: string;
}

export interface WorkspaceSnapshot {
  artifacts: CompiledArtifactSummary[];
  artifactMap: Record<CompiledArtifactId, CompiledArtifactSummary>;
  overallStatus: GateStatus;
  canExport: boolean;
  totalRed: number;
  totalAmber: number;
  totalChangedFields: number;
}

interface PaperTrailTicketSpec {
  id: CompiledArtifactId;
  label: string;
  subtitle: string;
  template: unknown;
  baseline: unknown;
}

const PAPERTRAIL_TICKET_SPECS: readonly PaperTrailTicketSpec[] = [
  {
    id: 'papertrail-ticket-01',
    label: 'Ticket 01 (New Client File Check)',
    subtitle: 'PaperTrail Cartridge · schemaVersion 1 · Tier 1',
    template: papertrailTicket01Template,
    baseline: papertrailTicket01Baseline,
  },
  {
    id: 'papertrail-ticket-02',
    label: 'Ticket 02 (Rollover & NOI)',
    subtitle: 'PaperTrail Cartridge · schemaVersion 1 · Tier 2',
    template: papertrailTicket02Template,
    baseline: papertrailTicket02Baseline,
  },
  {
    id: 'papertrail-ticket-03',
    label: 'Ticket 03 (Wrap Setup & Fees)',
    subtitle: 'PaperTrail Cartridge · schemaVersion 1 · Tier 3',
    template: papertrailTicket03Template,
    baseline: papertrailTicket03Baseline,
  },
  {
    id: 'papertrail-ticket-04',
    label: 'Ticket 04 (Filing & Privacy)',
    subtitle: 'PaperTrail Cartridge · schemaVersion 2 · Tier 1',
    template: papertrailTicket04Template,
    baseline: papertrailTicket04Baseline,
  },
  {
    id: 'papertrail-ticket-05',
    label: 'Ticket 05 (Product Research Pack)',
    subtitle: 'PaperTrail Cartridge · schemaVersion 2 · Tier 2',
    template: papertrailTicket05Template,
    baseline: papertrailTicket05Baseline,
  },
  {
    id: 'papertrail-ticket-06',
    label: 'Ticket 06 (Insurance & Wrap QA)',
    subtitle: 'PaperTrail Cartridge · schemaVersion 2 · Tier 2',
    template: papertrailTicket06Template,
    baseline: papertrailTicket06Baseline,
  },
  {
    id: 'papertrail-ticket-07',
    label: 'Ticket 07 (OMT & Bond Top-Up)',
    subtitle: 'PaperTrail Cartridge · schemaVersion 2 · Tier 3',
    template: papertrailTicket07Template,
    baseline: papertrailTicket07Baseline,
  },
];

export function compileWorkspace(ruleset: SharedRulesetV1): WorkspaceSnapshot {
  const ptTicketArtifacts: CompiledArtifactSummary[] = PAPERTRAIL_TICKET_SPECS.map((spec) => {
    const compiledResult = compileTemplate<TicketCartridge>(spec.template, ruleset);
    const report = validatePaperTrailCartridge(compiledResult.compiled, ruleset, compiledResult);
    const suspendDataChars = encodeSuspendData(
      buildSaturatedPersistedState(compiledResult.compiled),
      compiledResult.compiled,
    ).length;

    return {
      id: spec.id,
      appId: 'papertrail',
      label: spec.label,
      subtitle: spec.subtitle,
      compiled: compiledResult.compiled,
      baseline: spec.baseline,
      report,
      diffs: computeJsonDiff(spec.baseline, compiledResult.compiled),
      suspendDataChars,
      scormScoId: compiledResult.compiled.scormScoId,
      scenarioTitle: compiledResult.compiled.title,
      scenarioSummary: compiledResult.compiled.scenarioBrief,
    };
  });

  const ptManifestCompile = compileTemplate<PaperTrailManifest>(
    papertrailManifestTemplate,
    ruleset,
  );
  const ptManifestReport = validatePaperTrailManifest(
    ptManifestCompile.compiled,
    ruleset,
    ptManifestCompile,
  );

  const pcCase01Compile = compileTemplate<PlanCheckCaseV1>(plancheckCase01Template, ruleset);
  const pcCase01Report = validatePlanCheckCase(pcCase01Compile.compiled, ruleset, pcCase01Compile);

  const pcCase02Compile = compileTemplate<PlanCheckCaseV1>(plancheckCase02Template, ruleset);
  const pcCase02Report = validatePlanCheckCase(pcCase02Compile.compiled, ruleset, pcCase02Compile);

  const pcManifestCompile = compileTemplate<PlanCheckManifestV1>(
    plancheckManifestTemplate,
    ruleset,
  );
  const pcManifestReport = validatePlanCheckManifest(
    pcManifestCompile.compiled,
    ruleset,
    pcManifestCompile,
  );

  const artifacts: CompiledArtifactSummary[] = [
    ...ptTicketArtifacts,
    {
      id: 'papertrail-manifest',
      appId: 'papertrail',
      label: 'FP Admin Manifest',
      subtitle: '7 Tickets · Immutable SCO IDs',
      compiled: ptManifestCompile.compiled,
      baseline: papertrailManifestBaseline,
      report: ptManifestReport,
      diffs: computeJsonDiff(papertrailManifestBaseline, ptManifestCompile.compiled),
      scenarioTitle: ptManifestCompile.compiled.appTitle,
      scenarioSummary: ptManifestCompile.compiled.disclaimerFooter,
    },
    {
      id: 'plancheck-case-01',
      appId: 'plancheck',
      label: 'Case 01 (Accumulators)',
      subtitle: 'PlanCheck Foundational · 15 Clauses',
      compiled: pcCase01Compile.compiled,
      baseline: plancheckCase01Baseline,
      report: pcCase01Report,
      diffs: computeJsonDiff(plancheckCase01Baseline, pcCase01Compile.compiled),
      scenarioTitle: pcCase01Compile.compiled.meta.title,
      scenarioSummary: pcCase01Compile.compiled.meta.regulatoryBaseline,
    },
    {
      id: 'plancheck-case-02',
      appId: 'plancheck',
      label: 'Case 02 (Age Pension)',
      subtitle: 'PlanCheck Intermediate · Derived Audit',
      compiled: pcCase02Compile.compiled,
      baseline: plancheckCase02Baseline,
      report: pcCase02Report,
      diffs: computeJsonDiff(plancheckCase02Baseline, pcCase02Compile.compiled),
      scenarioTitle: pcCase02Compile.compiled.meta.title,
      scenarioSummary: pcCase02Compile.compiled.meta.regulatoryBaseline,
    },
    {
      id: 'plancheck-manifest',
      appId: 'plancheck',
      label: 'Paraplanning Manifest',
      subtitle: 'Active Only · Skips Archived/Null',
      compiled: pcManifestCompile.compiled,
      baseline: plancheckManifestBaseline,
      report: pcManifestReport,
      diffs: computeJsonDiff(plancheckManifestBaseline, pcManifestCompile.compiled),
      scenarioTitle: pcManifestCompile.compiled.appTitle,
      scenarioSummary: `Last reviewed ${pcManifestCompile.compiled.lastReviewedDate} · Next check ${pcManifestCompile.compiled.nextScheduledRegulatoryCheck}`,
    },
  ];

  const artifactMap = Object.fromEntries(
    artifacts.map((item) => [item.id, item]),
  ) as Record<CompiledArtifactId, CompiledArtifactSummary>;

  const totalRed = artifacts.reduce((sum, a) => sum + a.report.redCount, 0);
  const totalAmber = artifacts.reduce((sum, a) => sum + a.report.amberCount, 0);
  const totalChangedFields = artifacts.reduce((sum, a) => sum + a.diffs.length, 0);
  const overallStatus: GateStatus = totalRed > 0 ? 'RED' : totalAmber > 0 ? 'AMBER' : 'GREEN';

  return {
    artifacts,
    artifactMap,
    overallStatus,
    canExport: totalRed === 0,
    totalRed,
    totalAmber,
    totalChangedFields,
  };
}
