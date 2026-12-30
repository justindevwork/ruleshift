import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { LivePreview } from '../src/components/LivePreview';
import {
  createInMemoryBrandCssStore,
  persistSessionDraftToStorage,
  validateBrandCss,
} from '../src/domain/brandCss';
import { parseCartridgeDataJs, type CartridgeBundleV1 } from '../src/domain/cartridgeBundle';
import {
  parseScormManifest,
  patchScormPackage,
  validateScormZip,
} from '../src/domain/scormPatcher';
import {
  buildPaperTrailTicket02BaseShellZip,
  buildPlanCheckCase01BaseShellZip,
} from './helpers/scormShellFixtures';
import rulesetFy2627Raw from '../src/data/ruleset.fy2026-27.json';
import rulesetFy2728MockRaw from '../fixtures/ruleset.fy2027-28.mock.json';
import papertrailTicket02Baseline from '../fixtures/baselines/papertrail/ticket-02.json';
import papertrailManifestBaseline from '../fixtures/baselines/papertrail/manifest.json';
import plancheckCase01Baseline from '../fixtures/baselines/plancheck/case-01.json';
import plancheckCase02Baseline from '../fixtures/baselines/plancheck/case-02.json';
import plancheckManifestBaseline from '../fixtures/baselines/plancheck/manifest.json';
import papertrailTicket02Template from '../src/data/templates/papertrail/ticket-02.template.json';
import papertrailManifestTemplate from '../src/data/templates/papertrail/manifest.template.json';
import plancheckCase01Template from '../src/data/templates/plancheck/case-01.template.json';
import plancheckCase02Template from '../src/data/templates/plancheck/case-02.template.json';
import plancheckManifestTemplate from '../src/data/templates/plancheck/manifest.template.json';
import type { SharedRulesetV1 } from '../src/domain/ruleset.schema';
import { compileTemplate } from '../src/domain/tokenEngine';
import {
  PAPERTRAIL_VENDOR_BANNED_TERMS,
  UNIVERSAL_BANNED_TERMS,
} from '../src/domain/driftLinter';
import { ExportBlockedError, exportSafetyGatedZip } from '../src/domain/exportGuard';
import {
  buildSaturatedPersistedState,
  encodeSuspendData,
  evaluateTicket,
  validatePaperTrailCartridge,
  validatePaperTrailManifest,
  type PaperTrailManifest,
  type TicketCartridge,
} from '../src/domain/papertrailAdapter';
import {
  shouldSkipPlanCheckManifestEntry,
  validatePlanCheckCase,
  validatePlanCheckManifest,
  type PlanCheckCaseV1,
  type PlanCheckManifestV1,
} from '../src/domain/plancheckAdapter';
import { getRuleShiftStorageKey, RULESHIFT_STORAGE_PREFIX } from '../src/domain/storageKeys';

const rulesetFy2627 = rulesetFy2627Raw as SharedRulesetV1;
const rulesetFy2728Mock = rulesetFy2728MockRaw as SharedRulesetV1;

function cloneRuleset(rs: SharedRulesetV1): SharedRulesetV1 {
  return structuredClone(rs);
}

describe('RuleShift v1.0 Frozen Eval Matrix (EVAL-RS-01..08)', () => {
  it('EVAL-RS-01: Clean FY+1 Rollover (Date Polarity & Cross-Simulator Parity)', () => {
    // 1. Verify 1:1 FY2026-27 baseline round-trip equality for all 5 templates
    const ptBase = compileTemplate<TicketCartridge>(papertrailTicket02Template, rulesetFy2627);
    expect(ptBase.compiled).toEqual(papertrailTicket02Baseline);
    expect(validatePaperTrailCartridge(ptBase.compiled, rulesetFy2627, ptBase).redCount).toBe(0);

    const ptManBase = compileTemplate<PaperTrailManifest>(papertrailManifestTemplate, rulesetFy2627);
    expect(ptManBase.compiled).toEqual(papertrailManifestBaseline);
    expect(validatePaperTrailManifest(ptManBase.compiled, rulesetFy2627, ptManBase).redCount).toBe(0);

    const pc1Base = compileTemplate<PlanCheckCaseV1>(plancheckCase01Template, rulesetFy2627);
    expect(pc1Base.compiled).toEqual(plancheckCase01Baseline);
    expect(validatePlanCheckCase(pc1Base.compiled, rulesetFy2627, pc1Base).redCount).toBe(0);

    const pc2Base = compileTemplate<PlanCheckCaseV1>(plancheckCase02Template, rulesetFy2627);
    expect(pc2Base.compiled).toEqual(plancheckCase02Baseline);
    const pc2BaseReport = validatePlanCheckCase(pc2Base.compiled, rulesetFy2627, pc2Base);
    expect(pc2BaseReport.status).toBe('AMBER');
    expect(pc2BaseReport.redCount).toBe(0);
    expect(pc2BaseReport.findings.some((f) => f.code === 'COMPLEX_DERIVED_MODELLING_REVIEW')).toBe(true);

    const pcManBase = compileTemplate<PlanCheckManifestV1>(plancheckManifestTemplate, rulesetFy2627);
    expect(pcManBase.compiled).toEqual(plancheckManifestBaseline);
    expect(validatePlanCheckManifest(pcManBase.compiled, rulesetFy2627, pcManBase).redCount).toBe(0);

    // 2. Rollover under FY2027-28 mock ruleset (ticket02.minInsuranceRetentionAud held at 6000)
    const fy2728 = cloneRuleset(rulesetFy2728Mock);
    fy2728.practicePolicy.papertrail.ticket02.minInsuranceRetentionAud = 6000;

    const ptNext = compileTemplate<TicketCartridge>(papertrailTicket02Template, fy2728);
    const ptManNext = compileTemplate<PaperTrailManifest>(papertrailManifestTemplate, fy2728);
    const pc1Next = compileTemplate<PlanCheckCaseV1>(plancheckCase01Template, fy2728);
    const pc2Next = compileTemplate<PlanCheckCaseV1>(plancheckCase02Template, fy2728);
    const pcManNext = compileTemplate<PlanCheckManifestV1>(plancheckManifestTemplate, fy2728);

    // Assertion 1: Zero unresolved {{ or }} tokens in any compiled string value
    const assertNoUnresolvedTokens = (node: unknown, path = ''): void => {
      if (typeof node === 'string') {
        expect(node, `Unresolved "{{" at ${path}`).not.toContain('{{');
        expect(node, `Unresolved "}}" at ${path}`).not.toContain('}}');
      } else if (Array.isArray(node)) {
        node.forEach((item, i) => assertNoUnresolvedTokens(item, `${path}[${i}]`));
      } else if (node && typeof node === 'object') {
        for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
          assertNoUnresolvedTokens(v, path ? `${path}.${k}` : k);
        }
      }
    };
    for (const out of [
      ptNext.compiled,
      ptManNext.compiled,
      pc1Next.compiled,
      pc2Next.compiled,
      pcManNext.compiled,
    ]) {
      assertNoUnresolvedTokens(out);
    }

    // Assertion 2: PaperTrail ticket-02 FY, date polarity, ref, immutable SCO ID
    expect(ptNext.compiled.effectiveFy).toBe('FY2027–28');
    expect(ptNext.compiled.scormScoId).toBe('AU_FP_ADMIN_WB_V1_TICKET_02');
    expect(ptNext.compiled.evidence.tab1WorkOrder.receivedAt.startsWith('22 Oct 2027')).toBe(true);
    expect(ptNext.compiled.evidence.tab2ComplianceFile.documents[0].dated).toBe('19 Oct 2027');
    const d4 = ptNext.compiled.stages.stage1.defects.find((d) => d.id === 'd4');
    expect(d4?.isTrueBlocker).toBe(false);
    expect(d4?.label).toContain('19 Oct 2027');
    expect(ptNext.compiled.evidence.tab1WorkOrder.ticketRef).toBe('OPS-2027-1108');

    // Assertion 3: PlanCheck case-01 dates, regulatoryBaseline, historical preservation
    expect(pc1Next.compiled.crmTabs.factFind.adviceDate).toBe('2027-12-01');
    expect(pc1Next.compiled.meta.reviewDueDate).toBe('2028-07-01');
    expect(pc1Next.compiled.meta.regulatoryBaseline).toContain('FY2027–28');
    expect(pc1Next.compiled.meta.regulatoryBaseline).toContain('1 July 2027');
    const pc1Json = JSON.stringify(pc1Next.compiled);
    expect(pc1Json).toContain('$35,000');
    expect(pc1Json).toContain('30 June 2027');
    expect(pc1Json).toContain('2024');
    expect(pc1Next.compiled.crmTabs.factFind.clients[0].dob).toBe('1980-04-18');

    // Assertion 4: Archived case-00-fy2526-legacy & file:null case-03-ai-qa skipped verbatim
    const archivedEntry = pcManNext.compiled.scenarios.find((s) => s.id === 'case-00-fy2526-legacy');
    const comingSoonEntry = pcManNext.compiled.scenarios.find((s) => s.id === 'case-03-ai-qa');
    expect(archivedEntry && shouldSkipPlanCheckManifestEntry(archivedEntry)).toBe(true);
    expect(comingSoonEntry && shouldSkipPlanCheckManifestEntry(comingSoonEntry)).toBe(true);
    expect(archivedEntry).toEqual(
      plancheckManifestBaseline.scenarios.find((s) => s.id === 'case-00-fy2526-legacy'),
    );
    expect(comingSoonEntry).toEqual(
      plancheckManifestBaseline.scenarios.find((s) => s.id === 'case-03-ai-qa'),
    );

    // Assertion 5: Drift linter returns 0 RED errors across all rolled-over outputs
    expect(validatePaperTrailCartridge(ptNext.compiled, fy2728, ptNext).redCount).toBe(0);
    expect(validatePaperTrailManifest(ptManNext.compiled, fy2728, ptManNext).redCount).toBe(0);
    expect(validatePlanCheckCase(pc1Next.compiled, fy2728, pc1Next).redCount).toBe(0);
    const pc2NextReport = validatePlanCheckCase(pc2Next.compiled, fy2728, pc2Next);
    expect(pc2NextReport.redCount).toBe(0);
    expect(pc2NextReport.status).toBe('AMBER');
    expect(validatePlanCheckManifest(pcManNext.compiled, fy2728, pcManNext).redCount).toBe(0);

    // Storage namespace guardrail
    expect(RULESHIFT_STORAGE_PREFIX).toBe('ruleshift_v1_');
    expect(getRuleShiftStorageKey('draft')).toBe('ruleshift_v1_draft');
  });

  it('EVAL-RS-02: Policy Math Cascade (PaperTrail Retention Update 6000 -> 7500)', () => {
    const rs = cloneRuleset(rulesetFy2627);
    rs.practicePolicy.papertrail.ticket02.minInsuranceRetentionAud = 7500;

    const compiledResult = compileTemplate<TicketCartridge>(papertrailTicket02Template, rs);
    const t2 = compiledResult.compiled;
    const report = validatePaperTrailCartridge(t2, rs, compiledResult);
    expect(report.redCount).toBe(0);
    expect(report.canExport).toBe(true);

    // Assertions 1-3: genuine JSON number bindings
    if (
      t2.stages.stage2.moduleType === 'batch_triage_table' ||
      t2.stages.stage2.moduleType === 'form_audit_inspector'
    ) {
      throw new Error('Expected ticket-02 Stage 2 to use config_and_sequence.');
    }
    const c2Field = t2.stages.stage2.configFields[1];
    const c3Field = t2.stages.stage2.configFields[2];
    if (!c2Field || c2Field.controlType !== 'number' || !c3Field || c3Field.controlType !== 'number') {
      throw new Error('Expected ticket-02 configFields[1] and [2] to be numeric fields.');
    }
    expect(c2Field.correctValue).toBe(7500);
    expect(typeof c2Field.correctValue).toBe('number');
    expect(c3Field.correctValue).toBe(134500);
    expect(typeof c3Field.correctValue).toBe('number');

    const ch3 = t2.criticalHarmRules[2];
    expect(ch3.triggerType).toBe('stage2_number_bound');
    if (ch3.triggerType === 'stage2_number_bound') {
      expect(ch3.threshold).toBe(7500);
      expect(typeof ch3.threshold).toBe('number');
    }

    // Assertion 4: paired prose updated with zero stale $6,000 or $136,000
    const polRet02 = t2.evidence.tab1WorkOrder.opsPolicyCard.rules[1].ruleText;
    const vistaRetention = t2.evidence.tab2ComplianceFile.documents[2].fields[3].value;
    const seqStep = t2.stages.stage2.sequenceSteps[0]?.label ?? '';
    const debriefC2 = c2Field.debriefExplanation;
    const debriefC3 = c3Field.debriefExplanation;
    const modelNote = t2.stages.stage3.modelEscalationNote;

    for (const text of [polRet02, vistaRetention, seqStep, debriefC2, debriefC3, modelNote]) {
      expect(text).toContain('$7,500');
      expect(text).not.toContain('$6,000');
      expect(text).not.toContain('$136,000');
    }
    for (const text of [seqStep, debriefC3, modelNote]) {
      expect(text).toContain('$134,500');
    }

    // Assertion 5: real PaperTrail scoring parity
    const passResult = evaluateTicket(t2, {
      stage1: { disposition: 'PH', selectedDefectIds: ['d1', 'd2', 'd3'] },
      stage2: {
        configValues: { c1: 'o2', c2: 7500, c3: 134500 },
        sequenceOrder: ['s1', 's2', 's3', 's4'],
      },
      stage3: { recipient: 'CSM', boundaryRuleId: 'b3', selectedFactIds: ['f1', 'f2', 'f3'] },
    });
    expect(passResult.finalScore).toBe(100);
    expect(passResult.passed).toBe(true);
    expect(passResult.criticalHarmTriggered).toBe(false);

    const breachResult = evaluateTicket(t2, {
      stage1: { disposition: 'PH', selectedDefectIds: ['d1', 'd2', 'd3'] },
      stage2: {
        configValues: { c1: 'o2', c2: 7000, c3: 135000 },
        sequenceOrder: ['s1', 's2', 's3', 's4'],
      },
      stage3: { recipient: 'CSM', boundaryRuleId: 'b3', selectedFactIds: ['f1', 'f2', 'f3'] },
    });
    expect(breachResult.criticalHarmTriggered).toBe(true);
    expect(breachResult.triggeredCriticalHarms.some((h) => h.id === 'ch3')).toBe(true);
    expect(breachResult.finalScore).toBeLessThanOrEqual(65);
    expect(breachResult.passed).toBe(false);
  });

  it('EVAL-RS-03: Impossible Math Block (Fail-Closed Export Lock)', () => {
    // Sub-case A: retention 150000 > legacy balance 142000
    const rsHigh = cloneRuleset(rulesetFy2627);
    rsHigh.practicePolicy.papertrail.ticket02.minInsuranceRetentionAud = 150000;

    const compiledHigh = compileTemplate<TicketCartridge>(papertrailTicket02Template, rsHigh);
    const reportHigh = validatePaperTrailCartridge(compiledHigh.compiled, rsHigh, compiledHigh);

    expect(reportHigh.status).toBe('RED');
    expect(reportHigh.canExport).toBe(false);
    const exceedsFinding = reportHigh.findings.find(
      (f) => f.code === 'MATH_RETENTION_EXCEEDS_BALANCE',
    );
    expect(exceedsFinding).toBeDefined();
    expect(exceedsFinding?.message).toContain('$150,000');
    expect(exceedsFinding?.message).toContain('$142,000');

    // Assertion 3: ZIP export throws immediately without returning a blob
    expect(() =>
      exportSafetyGatedZip({ 'test.txt': new Uint8Array([1, 2, 3]) }, reportHigh),
    ).toThrow(ExportBlockedError);

    // Sub-case B: negative retention -500
    const rsNeg = cloneRuleset(rulesetFy2627);
    rsNeg.practicePolicy.papertrail.ticket02.minInsuranceRetentionAud = -500;

    const compiledNeg = compileTemplate<TicketCartridge>(papertrailTicket02Template, rsNeg);
    const reportNeg = validatePaperTrailCartridge(compiledNeg.compiled, rsNeg, compiledNeg);

    expect(reportNeg.status).toBe('RED');
    expect(reportNeg.canExport).toBe(false);
    expect(reportNeg.findings.some((f) => f.code === 'MATH_NEGATIVE_RETENTION')).toBe(true);
    expect(() =>
      exportSafetyGatedZip({ 'test.txt': new Uint8Array([1, 2, 3]) }, reportNeg),
    ).toThrow(ExportBlockedError);
  });

  it('EVAL-RS-04: Banned Compliance & Brand Term Catch', () => {
    const ptBase = compileTemplate<TicketCartridge>(papertrailTicket02Template, rulesetFy2627);
    const pc1Base = compileTemplate<PlanCheckCaseV1>(plancheckCase01Template, rulesetFy2627);
    const pc2Base = compileTemplate<PlanCheckCaseV1>(plancheckCase02Template, rulesetFy2627);

    // Universal banlist fails closed on BOTH PaperTrail and PlanCheck
    for (const term of UNIVERSAL_BANNED_TERMS) {
      const ptMutated = structuredClone(ptBase.compiled);
      ptMutated.scenarioBrief = `${ptMutated.scenarioBrief} ${term}`;
      const ptReport = validatePaperTrailCartridge(ptMutated, rulesetFy2627);
      expect(ptReport.status).toBe('RED');
      expect(ptReport.canExport).toBe(false);
      const ptFinding = ptReport.findings.find(
        (f) => f.code === 'BANNED_TERM_DETECTED' && f.details?.term === term,
      );
      expect(ptFinding?.jsonPath).toBe('scenarioBrief');

      const pcMutated = structuredClone(pc1Base.compiled);
      pcMutated.meta.title = `${pcMutated.meta.title} ${term}`;
      const pcReport = validatePlanCheckCase(pcMutated, rulesetFy2627);
      expect(pcReport.status).toBe('RED');
      expect(pcReport.canExport).toBe(false);
      const pcFinding = pcReport.findings.find(
        (f) => f.code === 'BANNED_TERM_DETECTED' && f.details?.term === term,
      );
      expect(pcFinding?.jsonPath).toBe('meta.title');
    }

    // PaperTrail vendor-tool banlist catches WealthSolver, Xtools+, Risk Researcher
    for (const vendorTerm of PAPERTRAIL_VENDOR_BANNED_TERMS) {
      const ptMutated = structuredClone(ptBase.compiled);
      ptMutated.evidence.tab1WorkOrder.workOrderSummary = `Prepared in ${vendorTerm}.`;
      const ptReport = validatePaperTrailCartridge(ptMutated, rulesetFy2627);
      expect(ptReport.status).toBe('RED');
      expect(ptReport.canExport).toBe(false);
      expect(
        ptReport.findings.some(
          (f) =>
            f.code === 'BANNED_TERM_DETECTED' &&
            f.jsonPath === 'evidence.tab1WorkOrder.workOrderSummary' &&
            f.details?.term === vendorTerm,
        ),
      ).toBe(true);
    }

    // PlanCheck case-02 intentionally uses "WealthSolver" — must NOT trigger BANNED_TERM_DETECTED
    expect(JSON.stringify(pc2Base.compiled)).toContain('WealthSolver');
    const pc2Report = validatePlanCheckCase(pc2Base.compiled, rulesetFy2627, pc2Base);
    expect(pc2Report.redCount).toBe(0);
    expect(pc2Report.canExport).toBe(true);
    expect(pc2Report.findings.some((f) => f.code === 'BANNED_TERM_DETECTED')).toBe(false);
  });

  it('EVAL-RS-05: Broken Stage Point Sum & Scoring Invariant Block', () => {
    // PaperTrail: Stage 2 configFields points [9, 7, 7] => 23 !== 25
    const ptBase = compileTemplate<TicketCartridge>(papertrailTicket02Template, rulesetFy2627);
    const ptBroken = structuredClone(ptBase.compiled);
    if (!ptBroken.stages.stage2.moduleType || ptBroken.stages.stage2.moduleType === 'config_and_sequence') {
      ptBroken.stages.stage2.configFields[0].points = 9;
      ptBroken.stages.stage2.configFields[1].points = 7;
      ptBroken.stages.stage2.configFields[2].points = 7;
    }
    const ptReport = validatePaperTrailCartridge(ptBroken, rulesetFy2627);
    expect(ptReport.status).toBe('RED');
    expect(ptReport.canExport).toBe(false);
    const ptMismatch = ptReport.findings.find((f) => f.code === 'STAGE_POINTS_MISMATCH');
    expect(ptMismatch).toBeDefined();
    expect(ptMismatch?.details?.expected).toBe(25);
    expect(ptMismatch?.details?.actual).toBe(23);

    // PlanCheck: only 4 clauses set to isFlaw: true => 80 !== 100
    const pc1Base = compileTemplate<PlanCheckCaseV1>(plancheckCase01Template, rulesetFy2627);
    const pc1Broken = structuredClone(pc1Base.compiled);
    const firstFlaw = pc1Broken.draftClauses.find((c) => c.isFlaw);
    expect(firstFlaw).toBeDefined();
    if (firstFlaw) {
      firstFlaw.isFlaw = false;
      firstFlaw.points = 0;
    }
    const pcReport = validatePlanCheckCase(pc1Broken, rulesetFy2627);
    expect(pcReport.status).toBe('RED');
    expect(pcReport.canExport).toBe(false);
    const pcMismatch = pcReport.findings.find((f) => f.code === 'PLANCHECK_FLAW_POINTS_MISMATCH');
    expect(pcMismatch).toBeDefined();
    expect(pcMismatch?.details?.expected).toBe(100);
    expect(pcMismatch?.details?.actual).toBe(80);
  });

  it('EVAL-RS-06: cmi.suspend_data Byte-Budget Warning & Ceiling Breach', () => {
    const ptBase = compileTemplate<TicketCartridge>(papertrailTicket02Template, rulesetFy2627);

    // Sub-case A: > 1,500 chars via 45-char bloated IDs
    const bloated = structuredClone(ptBase.compiled);
    const pad = (prefix: string) => `${prefix}_${'x'.repeat(45 - prefix.length - 1)}`;
    bloated.stages.stage1.defects.forEach((d, i) => {
      d.id = pad(`d${i}`);
    });
    bloated.stages.stage3.factPoints.forEach((f, i) => {
      f.id = pad(`f${i}`);
    });
    bloated.stages.stage3.boundaryRules.forEach((b, i) => {
      b.id = pad(`b${i}`);
    });
    if (!bloated.stages.stage2.moduleType || bloated.stages.stage2.moduleType === 'config_and_sequence') {
      bloated.stages.stage2.sequenceSteps.forEach((s, i) => {
        s.id = pad(`s${i}`);
      });
    }
    const bloatedEncodedLen = encodeSuspendData(buildSaturatedPersistedState(bloated), bloated).length;
    expect(bloatedEncodedLen).toBeGreaterThan(1500);

    const bloatedReport = validatePaperTrailCartridge(bloated, rulesetFy2627);
    expect(bloatedReport.status).toBe('RED');
    expect(bloatedReport.canExport).toBe(false);
    const ceilingFinding = bloatedReport.findings.find(
      (f) => f.code === 'SUSPEND_DATA_CEILING_EXCEEDED',
    );
    expect(ceilingFinding).toBeDefined();
    expect(ceilingFinding?.details?.charCount).toBe(bloatedEncodedLen);
    expect(ceilingFinding?.message).toContain(String(bloatedEncodedLen));

    // Sub-case B: 701..1500 chars (target ~820 chars)
    const moderateV1 = structuredClone(ptBase.compiled);
    moderateV1.schemaVersion = 1;
    const modPad = (prefix: string) => `${prefix}_${'m'.repeat(16)}`;
    moderateV1.stages.stage1.defects.forEach((d, i) => {
      d.id = modPad(`d${i}`);
    });
    moderateV1.stages.stage3.factPoints.forEach((f, i) => {
      f.id = modPad(`f${i}`);
    });
    const modLenV1 = encodeSuspendData(buildSaturatedPersistedState(moderateV1), moderateV1).length;
    expect(modLenV1).toBeGreaterThan(700);
    expect(modLenV1).toBeLessThanOrEqual(1500);

    const modV1Report = validatePaperTrailCartridge(moderateV1, rulesetFy2627);
    expect(modV1Report.status).toBe('AMBER');
    expect(modV1Report.canExport).toBe(true);
    const modV1Finding = modV1Report.findings.find((f) => f.code === 'SUSPEND_DATA_TARGET_WARNING');
    expect(modV1Finding?.details?.charCount).toBe(modLenV1);

    // Same payload shape under schemaVersion: 2 must fail closed (RED <= 700 strict gate)
    const moderateV2 = structuredClone(moderateV1);
    moderateV2.schemaVersion = 2;
    const modLenV2 = encodeSuspendData(buildSaturatedPersistedState(moderateV2), moderateV2).length;
    expect(modLenV2).toBeGreaterThan(700);
    expect(modLenV2).toBeLessThanOrEqual(1500);

    const modV2Report = validatePaperTrailCartridge(moderateV2, rulesetFy2627);
    expect(modV2Report.status).toBe('RED');
    expect(modV2Report.canExport).toBe(false);
    const modV2Finding = modV2Report.findings.find((f) => f.code === 'SUSPEND_DATA_BUDGET_EXCEEDED');
    expect(modV2Finding?.details?.charCount).toBe(modLenV2);
  });

  it('EVAL-RS-07: Immutable Moodle 4.5 SCORM 1.2 Manifest & Zero-CDN Gate', () => {
    const fy2728 = cloneRuleset(rulesetFy2728Mock);
    fy2728.practicePolicy.papertrail.ticket02.minInsuranceRetentionAud = 6000;

    const ptCompiled = compileTemplate<TicketCartridge>(papertrailTicket02Template, fy2728);
    const ptReport = validatePaperTrailCartridge(ptCompiled.compiled, fy2728, ptCompiled);
    expect(ptReport.redCount).toBe(0);

    const pc1Compiled = compileTemplate<PlanCheckCaseV1>(plancheckCase01Template, fy2728);
    const pc1Report = validatePlanCheckCase(pc1Compiled.compiled, fy2728, pc1Compiled);
    expect(pc1Report.redCount).toBe(0);

    const ptBundle: CartridgeBundleV1 = {
      bundleVersion: 1,
      appId: 'papertrail',
      rulesetId: fy2728.rulesetId,
      effectiveFy: fy2728.effectiveFy,
      generatedAtIso: '2027-10-22T00:00:00.000Z',
      ruleset: fy2728,
      manifest: compileTemplate<PaperTrailManifest>(papertrailManifestTemplate, fy2728).compiled,
      scenarios: { 'ticket-02': ptCompiled.compiled },
    };

    const pc1Bundle: CartridgeBundleV1 = {
      bundleVersion: 1,
      appId: 'plancheck',
      rulesetId: fy2728.rulesetId,
      effectiveFy: fy2728.effectiveFy,
      generatedAtIso: '2027-12-01T00:00:00.000Z',
      ruleset: fy2728,
      manifest: compileTemplate<PlanCheckManifestV1>(plancheckManifestTemplate, fy2728).compiled,
      scenarios: { 'case-01': pc1Compiled.compiled },
    };

    // Sub-case A: Clean fflate patch of PaperTrail ticket-02 & PlanCheck case-01
    const ptPatched = patchScormPackage({
      appId: 'papertrail',
      baseZipBytes: buildPaperTrailTicket02BaseShellZip(),
      bundle: ptBundle,
      safetyReport: ptReport,
      expectedIds: {
        manifestId: 'AU_FP_ADMIN_WB_V1_TICKET_02',
        organizationId: 'ORG_AU_FP_ADMIN_WB_V1_TICKET_02',
        itemId: 'ITEM_AU_FP_ADMIN_WB_V1_TICKET_02',
      },
    });
    expect(ptPatched.report.canExport).toBe(true);
    expect(ptPatched.report.redCount).toBe(0);

    const ptEntries = unzipSync(ptPatched.zipBytes);
    const ptParsed = parseScormManifest(strFromU8(ptEntries['imsmanifest.xml']));
    expect(ptParsed.manifestId).toBe('AU_FP_ADMIN_WB_V1_TICKET_02');
    expect(ptParsed.organizationId).toBe('ORG_AU_FP_ADMIN_WB_V1_TICKET_02');
    expect(ptParsed.itemIds).toEqual(['ITEM_AU_FP_ADMIN_WB_V1_TICKET_02']);
    expect(ptParsed.hasLowercaseScormType).toBe(true);
    expect(ptParsed.hasCamelCaseScormType).toBe(false);
    expect(ptParsed.hasMasteryScore).toBe(false);
    expect(ptParsed.fileHrefs).toContain('cartridge-data.js');
    expect(ptParsed.fileHrefs).toContain('theme-override.css');
    const ptRoundTripped = parseCartridgeDataJs(strFromU8(ptEntries['cartridge-data.js']));
    expect(ptRoundTripped.effectiveFy).toBe('FY2027–28');
    expect(ptRoundTripped.appId).toBe('papertrail');

    const pc1Patched = patchScormPackage({
      appId: 'plancheck',
      baseZipBytes: buildPlanCheckCase01BaseShellZip(),
      bundle: pc1Bundle,
      safetyReport: pc1Report,
      expectedIds: {
        manifestId: 'AU_PARAPLANNING_PREVET_QA_CASE_01_V1',
        organizationId: 'ORG_PREVET_QA_CASE_01',
        itemId: 'ITEM_CASE_01',
      },
    });
    expect(pc1Patched.report.canExport).toBe(true);
    expect(pc1Patched.report.redCount).toBe(0);

    const pc1Entries = unzipSync(pc1Patched.zipBytes);
    const pc1Parsed = parseScormManifest(strFromU8(pc1Entries['imsmanifest.xml']));
    expect(pc1Parsed.manifestId).toBe('AU_PARAPLANNING_PREVET_QA_CASE_01_V1');
    expect(pc1Parsed.itemIds).toEqual(['ITEM_CASE_01']);
    expect(pc1Parsed.hasLowercaseScormType).toBe(true);
    expect(pc1Parsed.hasMasteryScore).toBe(false);
    expect(pc1Parsed.fileHrefs).toContain('cartridge-data.js');
    expect(pc1Parsed.fileHrefs).toContain('theme-override.css');

    // Sub-case B: Adversarial shells fail closed with exact codes
    const mutatedItemZip = buildPaperTrailTicket02BaseShellZip({
      mutateItemId: 'ITEM_MUTATED_999',
    });
    let mutatedErr: unknown;
    try {
      patchScormPackage({
        appId: 'papertrail',
        baseZipBytes: mutatedItemZip,
        bundle: ptBundle,
        safetyReport: ptReport,
        expectedIds: { itemId: 'ITEM_AU_FP_ADMIN_WB_V1_TICKET_02' },
      });
    } catch (err) {
      mutatedErr = err;
    }
    expect(mutatedErr).toBeInstanceOf(ExportBlockedError);
    expect(
      (mutatedErr as ExportBlockedError).report.findings.some(
        (f) => f.code === 'MANIFEST_ID_MUTATED',
      ),
    ).toBe(true);

    const masteryReport = validateScormZip(
      buildPaperTrailTicket02BaseShellZip({ injectMasteryScore: 80 }),
      { appId: 'papertrail' },
    );
    expect(masteryReport.status).toBe('RED');
    expect(masteryReport.canExport).toBe(false);
    expect(masteryReport.findings.some((f) => f.code === 'MASTERYSCORE_FORBIDDEN')).toBe(true);

    const camelReport = validateScormZip(
      buildPaperTrailTicket02BaseShellZip({ camelCaseScormType: true }),
      { appId: 'papertrail' },
    );
    expect(camelReport.status).toBe('RED');
    expect(camelReport.canExport).toBe(false);
    expect(camelReport.findings.some((f) => f.code === 'SCORMTYPE_CASE_INVALID')).toBe(true);

    const cdnReport = validateScormZip(
      buildPlanCheckCase01BaseShellZip({
        injectExternalCdn: 'https://cdn.example.com/fonts.css',
      }),
      { appId: 'plancheck' },
    );
    expect(cdnReport.status).toBe('RED');
    expect(cdnReport.canExport).toBe(false);
    expect(cdnReport.findings.some((f) => f.code === 'EXTERNAL_CDN_DETECTED')).toBe(true);

    const sentinelReport = validateScormZip(
      buildPaperTrailTicket02BaseShellZip({ injectTier2Sentinel: 'ReviewerPeek' }),
      { appId: 'papertrail' },
    );
    expect(sentinelReport.status).toBe('RED');
    expect(sentinelReport.canExport).toBe(false);
    expect(sentinelReport.findings.some((f) => f.code === 'TIER2_SENTINEL_LEAKED')).toBe(true);
  });

  it('EVAL-RS-08: Optional Local Brand CSS Isolation (Zero Portfolio Leak)', () => {
    const brandStore = createInMemoryBrandCssStore();
    const internalBrandCss = ':root { --brand-primary: #0F4C81; /* Internal Brand */ }';
    const setReport = brandStore.set(internalBrandCss);
    expect(setReport.canExport).toBe(true);

    const ptCompiled = compileTemplate<TicketCartridge>(papertrailTicket02Template, rulesetFy2627);
    const ptReport = validatePaperTrailCartridge(ptCompiled.compiled, rulesetFy2627, ptCompiled);
    const bundle: CartridgeBundleV1 = {
      bundleVersion: 1,
      appId: 'papertrail',
      rulesetId: rulesetFy2627.rulesetId,
      effectiveFy: rulesetFy2627.effectiveFy,
      generatedAtIso: '2026-10-22T00:00:00.000Z',
      ruleset: rulesetFy2627,
      manifest: compileTemplate<PaperTrailManifest>(papertrailManifestTemplate, rulesetFy2627)
        .compiled,
      scenarios: { 'ticket-02': ptCompiled.compiled },
    };

    // Export Branded Moodle ZIP
    const branded = patchScormPackage({
      appId: 'papertrail',
      baseZipBytes: buildPaperTrailTicket02BaseShellZip(),
      bundle,
      safetyReport: ptReport,
      brandCss: brandStore.get(),
    });
    const brandedThemeCss = strFromU8(unzipSync(branded.zipBytes)['theme-override.css']);
    expect(brandedThemeCss).toContain('#0F4C81');
    expect(brandedThemeCss.toUpperCase()).not.toContain('#43307A');
    expect(brandedThemeCss.toUpperCase()).not.toContain('#6D4CC2');
    expect(brandedThemeCss.toUpperCase()).not.toContain('#FDE68A');

    // Export Neutral ZIP
    const neutral = patchScormPackage({
      appId: 'papertrail',
      baseZipBytes: buildPaperTrailTicket02BaseShellZip(),
      bundle,
      safetyReport: ptReport,
      brandCss: null,
    });
    const neutralThemeCss = strFromU8(unzipSync(neutral.zipBytes)['theme-override.css']);
    expect(neutralThemeCss).not.toContain('#0F4C81');

    // Live Preview DOM and localStorage (ruleshift_v1_*) contain zero #0F4C81 / "Internal Brand"
    const previewHtml = renderToStaticMarkup(
      createElement(LivePreview, {
        appId: 'papertrail',
        title: ptCompiled.compiled.title,
        effectiveFy: ptCompiled.compiled.effectiveFy,
        summary: ptCompiled.compiled.scenarioBrief,
        status: ptReport.status,
        redCount: ptReport.redCount,
        amberCount: ptReport.amberCount,
      }),
    );
    expect(previewHtml).not.toContain('#0F4C81');
    expect(previewHtml).not.toContain('Internal Brand');

    const storageBacking = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => storageBacking.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storageBacking.set(k, v);
      },
      removeItem: (k: string) => {
        storageBacking.delete(k);
      },
    };
    const storedKey = persistSessionDraftToStorage(mockStorage, 'session', {
      rulesetId: rulesetFy2627.rulesetId,
      brandCss: brandStore.get(),
      localBrandCss: internalBrandCss,
      themeOverrideCss: internalBrandCss,
    });
    expect(storedKey.startsWith('ruleshift_v1_')).toBe(true);
    const storedJson = mockStorage.getItem(storedKey) ?? '';
    expect(storedJson).not.toContain('#0F4C81');
    expect(storedJson).not.toContain('Internal Brand');

    // Malformed CSS with markdown fences or @import https://... is blocked (INVALID_BRAND_CSS)
    const fencedCssReport = validateBrandCss(
      '```css\n:root { --brand-primary: #0F4C81; }\n```',
    );
    expect(fencedCssReport.status).toBe('RED');
    expect(fencedCssReport.canExport).toBe(false);
    expect(fencedCssReport.findings.some((f) => f.code === 'INVALID_BRAND_CSS')).toBe(true);

    const importCssReport = validateBrandCss(
      '@import url("https://cdn.example.com/theme.css");\n:root { --brand-primary: #0F4C81; }',
    );
    expect(importCssReport.status).toBe('RED');
    expect(importCssReport.canExport).toBe(false);
    expect(importCssReport.findings.some((f) => f.code === 'INVALID_BRAND_CSS')).toBe(true);

    expect(() =>
      patchScormPackage({
        appId: 'papertrail',
        baseZipBytes: buildPaperTrailTicket02BaseShellZip(),
        bundle,
        safetyReport: ptReport,
        brandCss: '@import url("https://cdn.example.com/theme.css");',
      }),
    ).toThrow(ExportBlockedError);
  });
});
