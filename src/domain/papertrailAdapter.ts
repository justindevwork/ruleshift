import {
  buildSafetyReport,
  runDriftLinter,
  type DriftLinterOptions,
  type SafetyFinding,
  type SafetyReport,
} from './driftLinter';
import type { FyCode, SharedRulesetV1 } from './ruleset.schema';
import { formatAud, type CompileResult } from './tokenEngine';

export const SUSPEND_DATA_TARGET_MAX_CHARS = 700;
export const SUSPEND_DATA_HARD_CEILING_CHARS = 1500;

export const PAPERTRAIL_IMMUTABLE_SCO_ID_PATTERN = /^AU_FP_ADMIN_WB_V[12]_[A-Z0-9_]+$/;

export type SchemaVersion = 1 | 2;
export type TicketTier = 1 | 2 | 3;
export type DispositionCode = 'EN' | 'PH' | 'FH' | 'RP';
export type RecipientCode = 'CSM' | 'ADV' | 'PP' | 'CL';
export type RevealLevel = 'none' | 'attempt1_summary' | 'full';
export type Stage2ModuleType =
  | 'config_and_sequence'
  | 'batch_triage_table'
  | 'form_audit_inspector';

export interface KeyValueRow {
  label: string;
  value: string;
  isNumeric?: boolean;
}

export interface PolicyRuleItem {
  ruleCode: string;
  heading: string;
  ruleText: string;
}

export interface ChoiceOption {
  id: string;
  label: string;
}

interface Stage2ConfigFieldBase {
  id: string;
  label: string;
  helperText?: string;
  points: number;
  debriefExplanation: string;
  evidenceAnchor: string;
}

export interface Stage2RadioField extends Stage2ConfigFieldBase {
  controlType: 'radio';
  options: ChoiceOption[];
  correctOptionId: string;
}

export interface Stage2SelectField extends Stage2ConfigFieldBase {
  controlType: 'select';
  placeholder: string;
  options: ChoiceOption[];
  correctOptionId: string;
}

export interface Stage2NumberField extends Stage2ConfigFieldBase {
  controlType: 'number';
  prefix?: string;
  suffix?: string;
  min: number;
  max: number;
  step: number;
  correctValue: number;
  tolerance: number;
}

export type Stage2ConfigField = Stage2RadioField | Stage2SelectField | Stage2NumberField;

export interface SequenceStepOption {
  id: string;
  label: string;
}

export interface Stage2ConfigAndSequenceSpec {
  moduleType?: 'config_and_sequence';
  sectionTitle: string;
  antiSpoilerNotice: string;
  configFields: Stage2ConfigField[];
  sequencePrompt: string;
  sequenceSteps: [SequenceStepOption, SequenceStepOption, SequenceStepOption, SequenceStepOption];
  correctSequenceOrder: [string, string, string, string];
  sequenceDebrief: string;
}

export interface DualLabel {
  internalKey: string;
  learnerLabel: string;
}

export interface BatchTriageOption extends DualLabel {
  id: string;
}

export interface BatchTriageColumn extends DualLabel {
  id: string;
  placeholder: string;
  options: BatchTriageOption[];
}

export interface BatchTriageRow extends DualLabel {
  id: string;
  itemSubtitle: string;
  sourceTag: string;
  correctOptionByCol: Record<string, string>;
  pointsByCol: Record<string, number>;
  debriefExplanation: string;
  evidenceAnchor: string;
}

export interface Stage2BatchTriageSpec {
  moduleType: 'batch_triage_table';
  sectionTitle: string;
  taskInstruction: string;
  antiSpoilerNotice: string;
  itemColumnHeader: string;
  columns: [BatchTriageColumn, BatchTriageColumn];
  rows: BatchTriageRow[];
}

export interface FormAuditReasonOption extends DualLabel {
  id: string;
}

interface FormAuditItemBase extends DualLabel {
  id: string;
  formSectionLabel: string;
  submittedFormValue: string;
  supportingSnippet?: string;
  reasonOptions: FormAuditReasonOption[];
  debriefExplanation: string;
  evidenceAnchor: string;
}

export interface FormAuditDefectItem extends FormAuditItemBase {
  isDefect: true;
  correctReasonId: string;
  detectPoints: number;
  reasonPoints: number;
}

export interface FormAuditCleanItem extends FormAuditItemBase {
  isDefect: false;
  cleanPassPoints: number;
}

export type FormAuditItem = FormAuditDefectItem | FormAuditCleanItem;

export interface Stage2FormAuditSpec {
  moduleType: 'form_audit_inspector';
  sectionTitle: string;
  taskInstruction: string;
  antiSpoilerNotice: string;
  passOptionLabel: string;
  flagOptionLabel: string;
  reasonSelectPlaceholder: string;
  items: FormAuditItem[];
}

export type Stage2Spec =
  | Stage2ConfigAndSequenceSpec
  | Stage2BatchTriageSpec
  | Stage2FormAuditSpec;

export interface DefectOption {
  id: string;
  label: string;
  internalKey?: string;
  learnerLabel?: string;
  isTrueBlocker: boolean;
  debriefExplanation: string;
  evidenceAnchor: string;
}

export interface FactPointOption {
  id: string;
  label: string;
  isMandatory: boolean;
  debriefExplanation: string;
}

interface CriticalHarmRuleBase {
  id: string;
  stage: 1 | 2 | 3;
  riskCategory: string;
  learnerRiskHeading?: string;
  attempt1Hint: string;
  fullDebrief: string;
}

export type CriticalHarmRule =
  | (CriticalHarmRuleBase & { triggerType: 'stage1_disposition'; disposition: DispositionCode })
  | (CriticalHarmRuleBase & { triggerType: 'stage1_missed_defect'; defectId: string })
  | (CriticalHarmRuleBase & { triggerType: 'stage2_option'; fieldId: string; optionId: string })
  | (CriticalHarmRuleBase & {
      triggerType: 'stage2_number_bound';
      fieldId: string;
      comparator: 'lt' | 'lte' | 'gt' | 'gte';
      threshold: number;
      whenFieldEquals?: { fieldId: string; optionId: string };
    })
  | (CriticalHarmRuleBase & {
      triggerType: 'stage2_sequence_precedence';
      mustPrecedeStepId: string;
      mustFollowStepId: string;
    })
  | (CriticalHarmRuleBase & { triggerType: 'stage3_recipient'; recipient: RecipientCode })
  | (CriticalHarmRuleBase & { triggerType: 'stage3_fact_selected'; factId: string })
  | (CriticalHarmRuleBase & {
      triggerType: 'stage2_triage_cell';
      rowId: string;
      colId: string;
      matchMode: 'equals' | 'not_equals';
      optionId: string;
    })
  | (CriticalHarmRuleBase & {
      triggerType: 'stage2_audit_item';
      itemId: string;
      triggerCondition: 'missed_defect' | 'wrong_or_missed_reason' | 'false_flag_clean';
      requiredReasonId?: string;
    });

export interface TicketCartridge {
  schemaVersion: SchemaVersion;
  id: string;
  scormScoId: string;
  tier: TicketTier;
  title: string;
  scenarioBrief: string;
  effectiveFy: FyCode;
  passThreshold: number;
  criticalHarmCap: number;
  evidence: {
    tab1WorkOrder: {
      ticketRef: string;
      receivedAt: string;
      requestedBy: string;
      slaLabel: string;
      workOrderSummary: string;
      requestedTasks: string[];
      crmSnapshot: {
        householdType: 'Individual' | 'Joint';
        clientNames: string[];
        adviserName: string;
        onshoreCsmName: string;
        crmFields: KeyValueRow[];
        accountsTable: { columns: string[]; rows: string[][] };
      };
      opsPolicyCard: {
        cardTitle: string;
        effectiveFy: FyCode;
        rules: PolicyRuleItem[];
      };
    };
    tab2ComplianceFile: {
      documents: Array<{
        id: string;
        docCategory: string;
        title: string;
        factualStatusLabel: string;
        dated: string;
        fields: KeyValueRow[];
        excerpts?: string[];
      }>;
    };
    tab3Inbox: {
      messages: Array<{
        id: string;
        channel: string;
        fromName: string;
        fromRole: string;
        to: string;
        timestamp: string;
        subject: string;
        bodyParagraphs: string[];
        attachments?: string[];
      }>;
    };
  };
  stages: {
    stage1: {
      prompt: string;
      dispositionOptions: Array<{ code: DispositionCode; label: string; helperText: string }>;
      correctDisposition: DispositionCode;
      dispositionDebrief: string;
      defectsPrompt: string;
      defects: DefectOption[];
    };
    stage2: Stage2Spec;
    stage3: {
      prompt: string;
      recipientOptions: Array<{ code: RecipientCode; label: string }>;
      correctRecipient: RecipientCode;
      recipientDebrief: string;
      boundaryRulePrompt: string;
      boundaryRules: ChoiceOption[];
      correctBoundaryRuleId: string;
      boundaryRuleDebrief: string;
      factPointsPrompt: string;
      factPoints: FactPointOption[];
      modelEscalationNote: string;
    };
  };
  criticalHarmRules: CriticalHarmRule[];
}

export interface PaperTrailManifestTicket {
  id: string;
  scormScoId: string;
  tier: TicketTier;
  tierLabel: string;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  cartridgePath: string;
}

export interface PaperTrailManifest {
  schemaVersion: SchemaVersion;
  appTitle: string;
  appSubtitle: string;
  practiceName: string;
  disclaimerFooter: string;
  passThreshold: number;
  criticalHarmCap: number;
  tickets: PaperTrailManifestTicket[];
}

export interface Stage2ConfigAndSequenceSubmission {
  moduleType?: 'config_and_sequence';
  configValues: Record<string, string | number | null>;
  sequenceOrder: [string | null, string | null, string | null, string | null];
}

export interface Stage2BatchTriageSubmission {
  moduleType: 'batch_triage_table';
  cellSelections: Record<string, Record<string, string | null>>;
}

export interface FormAuditItemDecision {
  status: 'ok' | 'flag' | null;
  reasonId: string | null;
}

export interface Stage2FormAuditSubmission {
  moduleType: 'form_audit_inspector';
  itemDecisions: Record<string, FormAuditItemDecision>;
}

export type Stage2Submission =
  | Stage2ConfigAndSequenceSubmission
  | Stage2BatchTriageSubmission
  | Stage2FormAuditSubmission;

export interface TicketSubmission<S2 extends Stage2Submission = Stage2Submission> {
  stage1: { disposition: DispositionCode | null; selectedDefectIds: string[] };
  stage2: S2;
  stage3: {
    recipient: RecipientCode | null;
    boundaryRuleId: string | null;
    selectedFactIds: string[];
  };
}

export interface PersistedTicketState {
  schemaVersion: SchemaVersion;
  ticketId: string;
  attempts: number;
  bestScore: number | null;
  bestPassed: boolean;
  revealLevel: RevealLevel;
  draft: TicketSubmission;
  lastSubmitted: TicketSubmission | null;
}

export interface TriggeredCriticalHarm {
  id: string;
  stage: 1 | 2 | 3;
  riskCategory: string;
  attempt1Hint: string;
  fullDebrief: string;
}

export interface EvaluationResult {
  rawScoreExact: number;
  rawScore: number;
  finalScore: number;
  criticalHarmTriggered: boolean;
  criticalHarmCapApplied: boolean;
  triggeredCriticalHarms: TriggeredCriticalHarm[];
  passed: boolean;
  stage1Points: number;
  stage2Points: number;
  stage3Points: number;
}

function resolveStage2ModuleType(stage2: Stage2Spec | Stage2Submission): Stage2ModuleType {
  return stage2.moduleType ?? 'config_and_sequence';
}

function isConfigAndSequenceSpec(stage2: Stage2Spec): stage2 is Stage2ConfigAndSequenceSpec {
  return resolveStage2ModuleType(stage2) === 'config_and_sequence';
}

function isBatchTriageSpec(stage2: Stage2Spec): stage2 is Stage2BatchTriageSpec {
  return resolveStage2ModuleType(stage2) === 'batch_triage_table';
}

function isConfigAndSequenceSubmission(
  stage2: Stage2Submission,
): stage2 is Stage2ConfigAndSequenceSubmission {
  return resolveStage2ModuleType(stage2) === 'config_and_sequence';
}

function isBatchTriageSubmission(
  stage2: Stage2Submission,
): stage2 is Stage2BatchTriageSubmission {
  return resolveStage2ModuleType(stage2) === 'batch_triage_table';
}

function isFormAuditSubmission(
  stage2: Stage2Submission,
): stage2 is Stage2FormAuditSubmission {
  return resolveStage2ModuleType(stage2) === 'form_audit_inspector';
}

type CompactRevealCode = 0 | 1 | 2;
type CompactModuleCode = 'cs' | 'bt' | 'fa';
type CompactConfigStage2 = [
  Record<string, string | number | null>,
  [string | null, string | null, string | null, string | null],
];
type CompactStage2V2 =
  | CompactConfigStage2
  | Record<string, [string | null, string | null]>
  | Record<string, string>;

function moduleTypeToCode(moduleType: Stage2ModuleType): CompactModuleCode {
  if (moduleType === 'batch_triage_table') return 'bt';
  if (moduleType === 'form_audit_inspector') return 'fa';
  return 'cs';
}

function revealToCode(reveal: RevealLevel): CompactRevealCode {
  if (reveal === 'full') return 2;
  if (reveal === 'attempt1_summary') return 1;
  return 0;
}

function packSubmissionV1(submission: TicketSubmission) {
  const s2 = isConfigAndSequenceSubmission(submission.stage2)
    ? submission.stage2
    : ({ configValues: {}, sequenceOrder: [null, null, null, null] } as Stage2ConfigAndSequenceSubmission);
  return {
    s1: [submission.stage1.disposition, [...submission.stage1.selectedDefectIds]] as [
      DispositionCode | null,
      string[],
    ],
    s2: [
      { ...s2.configValues },
      [s2.sequenceOrder[0], s2.sequenceOrder[1], s2.sequenceOrder[2], s2.sequenceOrder[3]],
    ] as CompactConfigStage2,
    s3: [
      submission.stage3.recipient,
      submission.stage3.boundaryRuleId,
      [...submission.stage3.selectedFactIds],
    ] as [RecipientCode | null, string | null, string[]],
  };
}

function packStage2V2(stage2: Stage2Submission, cartridge?: TicketCartridge): CompactStage2V2 {
  if (isConfigAndSequenceSubmission(stage2)) {
    return [
      { ...stage2.configValues },
      [
        stage2.sequenceOrder[0],
        stage2.sequenceOrder[1],
        stage2.sequenceOrder[2],
        stage2.sequenceOrder[3],
      ],
    ];
  }
  if (isBatchTriageSubmission(stage2)) {
    const colIds: [string, string] =
      cartridge && isBatchTriageSpec(cartridge.stages.stage2)
        ? [cartridge.stages.stage2.columns[0].id, cartridge.stages.stage2.columns[1].id]
        : ['c1', 'c2'];
    const compact: Record<string, [string | null, string | null]> = {};
    for (const [rowId, rowSel] of Object.entries(stage2.cellSelections)) {
      const v0 = rowSel[colIds[0]] ?? null;
      const v1 = rowSel[colIds[1]] ?? null;
      if (v0 === null && v1 === null) continue;
      compact[rowId] = [v0, v1];
    }
    return compact;
  }
  const compact: Record<string, string> = {};
  for (const [itemId, dec] of Object.entries(stage2.itemDecisions)) {
    if (dec.status === null) continue;
    compact[itemId] = dec.status === 'ok' ? 'ok' : (dec.reasonId ?? 'f');
  }
  return compact;
}

function packSubmissionV2(submission: TicketSubmission, cartridge?: TicketCartridge) {
  return {
    s1: [submission.stage1.disposition, [...submission.stage1.selectedDefectIds]] as [
      DispositionCode | null,
      string[],
    ],
    s2: packStage2V2(submission.stage2, cartridge),
    s3: [
      submission.stage3.recipient,
      submission.stage3.boundaryRuleId,
      [...submission.stage3.selectedFactIds],
    ] as [RecipientCode | null, string | null, string[]],
  };
}

/**
 * Faithful port of PaperTrail's suspendCodec.ts encodeSuspendData().
 */
export function encodeSuspendData(
  state: PersistedTicketState,
  cartridge?: TicketCartridge,
): string {
  if (state.schemaVersion === 1) {
    const payload: Record<string, unknown> = {
      v: 1,
      tid: state.ticketId,
      a: Math.max(0, Math.floor(state.attempts)),
      b: state.bestScore === null ? null : Math.max(0, Math.min(100, Math.round(state.bestScore))),
      p: state.bestPassed ? 1 : 0,
      r: revealToCode(state.revealLevel),
      d: packSubmissionV1(state.draft),
    };
    if (state.lastSubmitted) {
      payload.ls = packSubmissionV1(state.lastSubmitted);
    }
    return JSON.stringify(payload);
  }

  const moduleType = cartridge
    ? resolveStage2ModuleType(cartridge.stages.stage2)
    : resolveStage2ModuleType(state.draft.stage2);
  const payload: Record<string, unknown> = {
    v: 2,
    m: moduleTypeToCode(moduleType),
    tid: state.ticketId,
    a: Math.max(0, Math.floor(state.attempts)),
    b: state.bestScore === null ? null : Math.max(0, Math.min(100, Math.round(state.bestScore))),
    p: state.bestPassed ? 1 : 0,
    r: revealToCode(state.revealLevel),
    d: packSubmissionV2(state.draft, cartridge),
  };
  if (state.lastSubmitted) {
    payload.ls = packSubmissionV2(state.lastSubmitted, cartridge);
  }
  return JSON.stringify(payload);
}

function longestString(values: string[]): string {
  return values.reduce((best, cur) => (cur.length > best.length ? cur : best), values[0] ?? '');
}

/**
 * Constructs a worst-case saturated persisted ticket state for byte-budget checking.
 */
export function buildSaturatedPersistedState(cartridge: TicketCartridge): PersistedTicketState {
  const s1 = cartridge.stages.stage1;
  const s2 = cartridge.stages.stage2;
  const s3 = cartridge.stages.stage3;

  const disp = longestString(s1.dispositionOptions.map((o) => o.code)) as DispositionCode;
  const allDefectIds = s1.defects.map((d) => d.id);
  const recip = longestString(s3.recipientOptions.map((r) => r.code)) as RecipientCode;
  const boundary = longestString(s3.boundaryRules.map((b) => b.id));
  const allFactIds = s3.factPoints.map((f) => f.id);

  let stage2: Stage2Submission;
  if (isConfigAndSequenceSpec(s2)) {
    const configValues: Record<string, string | number | null> = {};
    for (const field of s2.configFields) {
      if (field.controlType === 'number') {
        configValues[field.id] = field.max;
      } else {
        configValues[field.id] = longestString(field.options.map((o) => o.id));
      }
    }
    const seq: [string | null, string | null, string | null, string | null] = [
      s2.sequenceSteps[0]?.id ?? null,
      s2.sequenceSteps[1]?.id ?? null,
      s2.sequenceSteps[2]?.id ?? null,
      s2.sequenceSteps[3]?.id ?? null,
    ];
    stage2 =
      cartridge.schemaVersion === 1
        ? { configValues, sequenceOrder: seq }
        : { moduleType: 'config_and_sequence', configValues, sequenceOrder: seq };
  } else if (isBatchTriageSpec(s2)) {
    const cellSelections: Record<string, Record<string, string | null>> = {};
    const [col0, col1] = s2.columns;
    for (const row of s2.rows) {
      cellSelections[row.id] = {
        [col0.id]: longestString(col0.options.map((o) => o.id)),
        [col1.id]: longestString(col1.options.map((o) => o.id)),
      };
    }
    stage2 = { moduleType: 'batch_triage_table', cellSelections };
  } else {
    const itemDecisions: Record<string, FormAuditItemDecision> = {};
    for (const item of s2.items) {
      const longestReason = longestString(item.reasonOptions.map((r) => r.id));
      itemDecisions[item.id] = { status: 'flag', reasonId: longestReason || null };
    }
    stage2 = { moduleType: 'form_audit_inspector', itemDecisions };
  }

  const submission: TicketSubmission = {
    stage1: { disposition: disp, selectedDefectIds: allDefectIds },
    stage2,
    stage3: { recipient: recip, boundaryRuleId: boundary, selectedFactIds: allFactIds },
  };

  return {
    schemaVersion: cartridge.schemaVersion,
    ticketId: cartridge.id,
    attempts: 99,
    bestScore: 100,
    bestPassed: true,
    revealLevel: 'full',
    draft: submission,
    lastSubmitted: structuredClone(submission),
  };
}

function evaluateNumberComparator(
  value: number,
  comparator: 'lt' | 'lte' | 'gt' | 'gte',
  threshold: number,
): boolean {
  switch (comparator) {
    case 'lt':
      return value < threshold;
    case 'lte':
      return value <= threshold;
    case 'gt':
      return value > threshold;
    case 'gte':
      return value >= threshold;
  }
}

function isRuleTriggered(rule: CriticalHarmRule, submission: TicketSubmission): boolean {
  switch (rule.triggerType) {
    case 'stage1_disposition':
      return submission.stage1.disposition === rule.disposition;
    case 'stage1_missed_defect':
      return !submission.stage1.selectedDefectIds.includes(rule.defectId);
    case 'stage2_option':
      if (!isConfigAndSequenceSubmission(submission.stage2)) return false;
      return submission.stage2.configValues[rule.fieldId] === rule.optionId;
    case 'stage2_number_bound': {
      if (!isConfigAndSequenceSubmission(submission.stage2)) return false;
      if (
        rule.whenFieldEquals &&
        submission.stage2.configValues[rule.whenFieldEquals.fieldId] !== rule.whenFieldEquals.optionId
      ) {
        return false;
      }
      const val = submission.stage2.configValues[rule.fieldId];
      if (typeof val !== 'number' || !Number.isFinite(val)) return false;
      return evaluateNumberComparator(val, rule.comparator, rule.threshold);
    }
    case 'stage2_sequence_precedence': {
      if (!isConfigAndSequenceSubmission(submission.stage2)) return false;
      const precedeIdx = submission.stage2.sequenceOrder.indexOf(rule.mustPrecedeStepId);
      const followIdx = submission.stage2.sequenceOrder.indexOf(rule.mustFollowStepId);
      if (precedeIdx === -1 || followIdx === -1) return false;
      return precedeIdx > followIdx;
    }
    case 'stage2_triage_cell': {
      if (!isBatchTriageSubmission(submission.stage2)) return false;
      const val = submission.stage2.cellSelections[rule.rowId]?.[rule.colId] ?? null;
      return rule.matchMode === 'equals' ? val === rule.optionId : val !== rule.optionId;
    }
    case 'stage2_audit_item': {
      if (!isFormAuditSubmission(submission.stage2)) return false;
      const dec = submission.stage2.itemDecisions[rule.itemId];
      if (rule.triggerCondition === 'missed_defect') return !dec || dec.status !== 'flag';
      if (rule.triggerCondition === 'wrong_or_missed_reason') {
        return !dec || dec.status !== 'flag' || dec.reasonId !== rule.requiredReasonId;
      }
      return dec?.status === 'flag';
    }
    case 'stage3_recipient':
      return submission.stage3.recipient === rule.recipient;
    case 'stage3_fact_selected':
      return submission.stage3.selectedFactIds.includes(rule.factId);
  }
}

/**
 * Faithful port of PaperTrail's evaluator.ts evaluateTicket() scoring rules (30 / 45 / 25).
 */
export function evaluateTicket(
  cartridge: TicketCartridge,
  submission: TicketSubmission,
): EvaluationResult {
  // Stage 1 (30 pts): Disposition (10) + Defects (20)
  const s1Spec = cartridge.stages.stage1;
  const dispPts = submission.stage1.disposition === s1Spec.correctDisposition ? 10 : 0;
  const defectMap = new Map(s1Spec.defects.map((d) => [d.id, d]));
  const totalTrueBlockers = s1Spec.defects.filter((d) => d.isTrueBlocker).length;
  let s1TP = 0;
  let s1FP = 0;
  for (const id of new Set(submission.stage1.selectedDefectIds)) {
    const def = defectMap.get(id);
    if (!def) continue;
    if (def.isTrueBlocker) s1TP += 1;
    else s1FP += 1;
  }
  const defectPts = totalTrueBlockers > 0 ? Math.max(0, (s1TP - s1FP) / totalTrueBlockers) * 20 : 0;
  const stage1Points = dispPts + defectPts;

  // Stage 2 (45 pts)
  const s2Spec = cartridge.stages.stage2;
  let stage2Points = 0;
  if (isConfigAndSequenceSpec(s2Spec)) {
    const s2Sub = isConfigAndSequenceSubmission(submission.stage2)
      ? submission.stage2
      : { configValues: {}, sequenceOrder: [null, null, null, null] as [null, null, null, null] };
    for (const field of s2Spec.configFields) {
      const val = s2Sub.configValues[field.id] ?? null;
      if (field.controlType === 'number') {
        if (
          typeof val === 'number' &&
          Number.isFinite(val) &&
          Math.abs(val - field.correctValue) <= field.tolerance
        ) {
          stage2Points += field.points;
        }
      } else if (val === field.correctOptionId) {
        stage2Points += field.points;
      }
    }
    const stepCounts = new Map<string, number>();
    for (const stepId of s2Sub.sequenceOrder) {
      if (stepId) stepCounts.set(stepId, (stepCounts.get(stepId) ?? 0) + 1);
    }
    for (let i = 0; i < 4; i += 1) {
      const step = s2Sub.sequenceOrder[i];
      if (step !== null && stepCounts.get(step) === 1 && step === s2Spec.correctSequenceOrder[i]) {
        stage2Points += 5;
      }
    }
  } else if (isBatchTriageSpec(s2Spec)) {
    const s2Sub = isBatchTriageSubmission(submission.stage2)
      ? submission.stage2
      : { moduleType: 'batch_triage_table' as const, cellSelections: {} };
    for (const row of s2Spec.rows) {
      for (const col of s2Spec.columns) {
        const val = s2Sub.cellSelections[row.id]?.[col.id] ?? null;
        if (val === row.correctOptionByCol[col.id]) {
          stage2Points += row.pointsByCol[col.id] ?? 0;
        }
      }
    }
  } else {
    const s2Sub = isFormAuditSubmission(submission.stage2)
      ? submission.stage2
      : { moduleType: 'form_audit_inspector' as const, itemDecisions: {} };
    for (const item of s2Spec.items) {
      const dec = s2Sub.itemDecisions[item.id];
      if (item.isDefect) {
        if (dec?.status === 'flag') {
          stage2Points +=
            dec.reasonId === item.correctReasonId
              ? item.detectPoints + item.reasonPoints
              : item.detectPoints;
        }
      } else if (dec?.status === 'ok') {
        stage2Points += item.cleanPassPoints;
      }
    }
  }

  // Stage 3 (25 pts): Recipient (8) + Boundary Rule (7) + Mandatory Facts (10)
  const s3Spec = cartridge.stages.stage3;
  const recipPts = submission.stage3.recipient === s3Spec.correctRecipient ? 8 : 0;
  const boundPts = submission.stage3.boundaryRuleId === s3Spec.correctBoundaryRuleId ? 7 : 0;
  const factMap = new Map(s3Spec.factPoints.map((f) => [f.id, f]));
  const totalMandatoryFacts = s3Spec.factPoints.filter((f) => f.isMandatory).length;
  let s3TP = 0;
  let s3FP = 0;
  for (const id of new Set(submission.stage3.selectedFactIds)) {
    const fact = factMap.get(id);
    if (!fact) continue;
    if (fact.isMandatory) s3TP += 1;
    else s3FP += 1;
  }
  const factPts =
    totalMandatoryFacts > 0 ? Math.max(0, (s3TP - s3FP) / totalMandatoryFacts) * 10 : 0;
  const stage3Points = recipPts + boundPts + factPts;

  const rawScoreExact = stage1Points + stage2Points + stage3Points;
  const rawScore = Math.max(0, Math.min(100, Math.round(rawScoreExact)));

  const triggeredCriticalHarms: TriggeredCriticalHarm[] = [];
  for (const rule of cartridge.criticalHarmRules) {
    if (isRuleTriggered(rule, submission)) {
      triggeredCriticalHarms.push({
        id: rule.id,
        stage: rule.stage,
        riskCategory: rule.riskCategory,
        attempt1Hint: rule.attempt1Hint,
        fullDebrief: rule.fullDebrief,
      });
    }
  }
  const criticalHarmTriggered = triggeredCriticalHarms.length > 0;
  const finalScore = criticalHarmTriggered
    ? Math.min(rawScore, cartridge.criticalHarmCap)
    : rawScore;
  const criticalHarmCapApplied = criticalHarmTriggered && rawScore > cartridge.criticalHarmCap;
  const passed = !criticalHarmTriggered && finalScore >= cartridge.passThreshold;

  return {
    rawScoreExact,
    rawScore,
    finalScore,
    criticalHarmTriggered,
    criticalHarmCapApplied,
    triggeredCriticalHarms,
    passed,
    stage1Points,
    stage2Points,
    stage3Points,
  };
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

export function validatePaperTrailCartridge(
  cartridge: TicketCartridge,
  ruleset: SharedRulesetV1,
  compileContext?: CompileResult<TicketCartridge>,
): SafetyReport {
  const findings: SafetyFinding[] = [];

  // Immutable SCO ID guard
  if (!PAPERTRAIL_IMMUTABLE_SCO_ID_PATTERN.test(cartridge.scormScoId)) {
    findings.push({
      severity: 'RED',
      code: 'IMMUTABLE_SCO_ID_INVALID',
      message: `PaperTrail scormScoId "${cartridge.scormScoId}" must remain immutable (AU_FP_ADMIN_WB_V1_* / V2_*).`,
      jsonPath: 'scormScoId',
    });
  }

  // Policy math sanity check for ticket-02
  if (cartridge.id === 'ticket-02') {
    const { legacyBalanceAud, minInsuranceRetentionAud } =
      ruleset.practicePolicy.papertrail.ticket02;
    if (minInsuranceRetentionAud < 0) {
      findings.push({
        severity: 'RED',
        code: 'MATH_NEGATIVE_RETENTION',
        message: `Ticket 02 minimum insurance retention (${formatAud(minInsuranceRetentionAud)}) cannot be negative (legacy balance: ${formatAud(legacyBalanceAud)}).`,
        jsonPath: 'stages.stage2.configFields[1].correctValue',
        details: { minInsuranceRetentionAud, legacyBalanceAud },
      });
    } else if (minInsuranceRetentionAud > legacyBalanceAud) {
      findings.push({
        severity: 'RED',
        code: 'MATH_RETENTION_EXCEEDS_BALANCE',
        message: `Ticket 02 minimum insurance retention (${formatAud(minInsuranceRetentionAud)}) exceeds legacy super balance (${formatAud(legacyBalanceAud)}). Partial rollover cannot be negative.`,
        jsonPath: 'stages.stage2.configFields[2].correctValue',
        details: { minInsuranceRetentionAud, legacyBalanceAud },
      });
    }
  }

  // Stage 2 point sum invariants (PaperTrail: 25 config + 20 sequence = 45 total)
  const s2 = cartridge.stages.stage2;
  if (isConfigAndSequenceSpec(s2)) {
    const actualConfigSum = s2.configFields.reduce((sum, f) => sum + f.points, 0);
    if (actualConfigSum !== 25) {
      findings.push({
        severity: 'RED',
        code: 'STAGE_POINTS_MISMATCH',
        message: `Stage 2 configFields points sum must equal 25 (got ${actualConfigSum}).`,
        jsonPath: 'stages.stage2.configFields',
        details: { expected: 25, actual: actualConfigSum, stageTotalExpected: 45 },
      });
    }
    if (s2.sequenceSteps.length !== 4 || s2.correctSequenceOrder.length !== 4) {
      findings.push({
        severity: 'RED',
        code: 'STAGE_POINTS_MISMATCH',
        message: `Stage 2 sequence must contain exactly 4 steps (20 points total).`,
        jsonPath: 'stages.stage2.sequenceSteps',
        details: {
          expected: 4,
          actualSteps: s2.sequenceSteps.length,
          actualOrder: s2.correctSequenceOrder.length,
        },
      });
    }
  } else if (isBatchTriageSpec(s2)) {
    let total = 0;
    for (const row of s2.rows) {
      for (const col of s2.columns) {
        total += row.pointsByCol[col.id] ?? 0;
      }
    }
    if (total !== 45) {
      findings.push({
        severity: 'RED',
        code: 'STAGE_POINTS_MISMATCH',
        message: `Stage 2 batch triage points sum must equal 45 (got ${total}).`,
        jsonPath: 'stages.stage2.rows',
        details: { expected: 45, actual: total },
      });
    }
  } else {
    let total = 0;
    for (const item of s2.items) {
      total += item.isDefect ? item.detectPoints + item.reasonPoints : item.cleanPassPoints;
    }
    if (total !== 45) {
      findings.push({
        severity: 'RED',
        code: 'STAGE_POINTS_MISMATCH',
        message: `Stage 2 form audit points sum must equal 45 (got ${total}).`,
        jsonPath: 'stages.stage2.items',
        details: { expected: 45, actual: total },
      });
    }
  }

  // cmi.suspend_data byte-budget check
  const saturatedState = buildSaturatedPersistedState(cartridge);
  const encoded = encodeSuspendData(saturatedState, cartridge);
  const charCount = encoded.length;
  if (charCount > SUSPEND_DATA_HARD_CEILING_CHARS) {
    findings.push({
      severity: 'RED',
      code: 'SUSPEND_DATA_CEILING_EXCEEDED',
      message: `Saturated cmi.suspend_data payload is ${charCount} chars, exceeding the hard ceiling of ${SUSPEND_DATA_HARD_CEILING_CHARS} chars.`,
      jsonPath: 'cmi.suspend_data',
      details: {
        charCount,
        targetMax: SUSPEND_DATA_TARGET_MAX_CHARS,
        hardCeiling: SUSPEND_DATA_HARD_CEILING_CHARS,
        schemaVersion: cartridge.schemaVersion,
      },
    });
  } else if (charCount > SUSPEND_DATA_TARGET_MAX_CHARS) {
    if (cartridge.schemaVersion === 2) {
      findings.push({
        severity: 'RED',
        code: 'SUSPEND_DATA_BUDGET_EXCEEDED',
        message: `Saturated cmi.suspend_data payload is ${charCount} chars, exceeding the strict schemaVersion 2 budget of ${SUSPEND_DATA_TARGET_MAX_CHARS} chars.`,
        jsonPath: 'cmi.suspend_data',
        details: {
          charCount,
          targetMax: SUSPEND_DATA_TARGET_MAX_CHARS,
          hardCeiling: SUSPEND_DATA_HARD_CEILING_CHARS,
          schemaVersion: cartridge.schemaVersion,
        },
      });
    } else {
      findings.push({
        severity: 'AMBER',
        code: 'SUSPEND_DATA_TARGET_WARNING',
        message: `Saturated cmi.suspend_data payload is ${charCount} chars, exceeding the ${SUSPEND_DATA_TARGET_MAX_CHARS}-char target (within ${SUSPEND_DATA_HARD_CEILING_CHARS}-char ceiling for schemaVersion 1).`,
        jsonPath: 'cmi.suspend_data',
        details: {
          charCount,
          targetMax: SUSPEND_DATA_TARGET_MAX_CHARS,
          hardCeiling: SUSPEND_DATA_HARD_CEILING_CHARS,
          schemaVersion: cartridge.schemaVersion,
        },
      });
    }
  }

  // Core drift linter (with PaperTrail vendor-tool banlist enabled)
  const lintOptions: DriftLinterOptions = {
    appId: 'papertrail',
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
  const lintReport = runDriftLinter(cartridge, ruleset, lintOptions);
  return buildSafetyReport(deduplicateFindings([...findings, ...lintReport.findings]));
}

export function validatePaperTrailManifest(
  manifest: PaperTrailManifest,
  ruleset: SharedRulesetV1,
  compileContext?: CompileResult<PaperTrailManifest>,
): SafetyReport {
  const findings: SafetyFinding[] = [];
  for (let i = 0; i < manifest.tickets.length; i += 1) {
    const ticket = manifest.tickets[i];
    if (!PAPERTRAIL_IMMUTABLE_SCO_ID_PATTERN.test(ticket.scormScoId)) {
      findings.push({
        severity: 'RED',
        code: 'IMMUTABLE_SCO_ID_INVALID',
        message: `PaperTrail manifest ticket "${ticket.id}" has invalid scormScoId "${ticket.scormScoId}".`,
        jsonPath: `tickets[${i}].scormScoId`,
      });
    }
  }
  const lintReport = runDriftLinter(manifest, ruleset, {
    appId: 'papertrail',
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
  return buildSafetyReport(deduplicateFindings([...findings, ...lintReport.findings]));
}
