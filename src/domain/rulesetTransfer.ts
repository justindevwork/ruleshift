import { computeJsonDiff, type DiffEntry } from './diffEngine';
import {
  RULESHIFT_RULESET_SCHEMA_VERSION,
  type SharedRulesetV1,
} from './ruleset.schema';
import { parseIsoDate } from './tokenEngine';

const FY_REGEX = /^FY(\d{4})–(\d{2})$/;

export interface ExportedRulesetFile {
  fileName: string;
  json: string;
}

export interface ParsedSharedRulesetResult {
  ok: boolean;
  error?: string;
  ruleset?: SharedRulesetV1;
  diffs: DiffEntry[];
  warnings: string[];
}

function fail(error: string): ParsedSharedRulesetResult {
  return { ok: false, error, diffs: [], warnings: [] };
}

function isFiniteInRange(val: unknown, min: number, max: number): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= min && val <= max;
}

function isValidIsoDate(val: unknown): val is string {
  if (typeof val !== 'string') return false;
  try {
    parseIsoDate(val);
    return true;
  } catch {
    return false;
  }
}

function parseFyYear(fy: string): number | null {
  const match = FY_REGEX.exec(fy);
  if (!match) return null;
  const startYear = Number(match[1]);
  const endShort = Number(match[2]);
  if ((startYear + 1) % 100 !== endShort) return null;
  return startYear;
}

/**
 * Serializes a clean SharedRulesetV1 JSON file for team sharing (Option C).
 * Explicitly whitelists only SharedRulesetV1 properties so local brand CSS or
 * temporary UI state can never leak into a shared ruleset file.
 */
export function exportVerifiedRulesetJson(ruleset: SharedRulesetV1): ExportedRulesetFile {
  const clean: SharedRulesetV1 = {
    schemaVersion: RULESHIFT_RULESET_SCHEMA_VERSION,
    rulesetId: ruleset.rulesetId,
    isSyntheticTestFixture: ruleset.isSyntheticTestFixture,
    effectiveFy: ruleset.effectiveFy,
    fyStartDate: ruleset.fyStartDate,
    fyEndDate: ruleset.fyEndDate,
    prevFyEndDate: ruleset.prevFyEndDate,
    reviewAnchors: { ...ruleset.reviewAnchors },
    regulatoryCitations: { ...ruleset.regulatoryCitations },
    atoStatutory: structuredClone(ruleset.atoStatutory),
    servicesAustralia: structuredClone(ruleset.servicesAustralia),
    practicePolicy: structuredClone(ruleset.practicePolicy),
  };

  const fySlug = clean.effectiveFy.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const suffix = clean.isSyntheticTestFixture ? 'sample' : 'verified';
  return {
    fileName: `ruleset-${fySlug}-${suffix}.json`,
    json: `${JSON.stringify(clean, null, 2)}\n`,
  };
}

/**
 * Validates an uploaded or pasted Team Ruleset JSON file and computes a
 * field-by-field preview diff against the trainer's current ruleset.
 */
export function parseSharedRulesetFile(
  rawText: string,
  currentRuleset: SharedRulesetV1,
): ParsedSharedRulesetResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return fail(`Could not read ruleset JSON (${err instanceof Error ? err.message : 'invalid JSON'}).`);
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return fail('Ruleset file must contain a JSON object.');
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.schemaVersion !== RULESHIFT_RULESET_SCHEMA_VERSION) {
    return fail(`Unsupported ruleset version (${String(obj.schemaVersion)}). Expected version 1.`);
  }

  if (typeof obj.rulesetId !== 'string' || obj.rulesetId.trim().length === 0) {
    return fail('Ruleset file is missing a valid non-empty rulesetId.');
  }

  if (typeof obj.isSyntheticTestFixture !== 'boolean') {
    return fail('Ruleset file must explicitly declare boolean isSyntheticTestFixture.');
  }

  if (typeof obj.effectiveFy !== 'string') {
    return fail(`Invalid Financial Year "${String(obj.effectiveFy)}" in ruleset file.`);
  }
  const fyStartYear = parseFyYear(obj.effectiveFy);
  if (fyStartYear === null) {
    return fail(`Invalid Financial Year "${obj.effectiveFy}" in ruleset file.`);
  }

  const requiredDates = [
    ['fyStartDate', obj.fyStartDate],
    ['fyEndDate', obj.fyEndDate],
    ['prevFyEndDate', obj.prevFyEndDate],
  ] as const;
  for (const [key, val] of requiredDates) {
    if (!isValidIsoDate(val)) {
      return fail(`Missing or invalid calendar date "${String(val)}" for "${key}".`);
    }
  }

  // FY-to-date alignment checks
  const expectedStart = `${fyStartYear}-07-01`;
  const expectedEnd = `${fyStartYear + 1}-06-30`;
  const expectedPrevEnd = `${fyStartYear}-06-30`;
  if (
    obj.fyStartDate !== expectedStart ||
    obj.fyEndDate !== expectedEnd ||
    obj.prevFyEndDate !== expectedPrevEnd
  ) {
    return fail(
      `Financial year dates do not align with ${obj.effectiveFy}: expected fyStartDate=${expectedStart}, fyEndDate=${expectedEnd}, prevFyEndDate=${expectedPrevEnd}.`,
    );
  }

  if (
    !obj.reviewAnchors ||
    !obj.regulatoryCitations ||
    !obj.atoStatutory ||
    !obj.servicesAustralia ||
    !obj.practicePolicy
  ) {
    return fail(
      'Ruleset file is missing required sections (reviewAnchors, regulatoryCitations, atoStatutory, servicesAustralia, or practicePolicy).',
    );
  }

  const anchors = obj.reviewAnchors as Record<string, unknown>;
  for (const anchorKey of ['papertrail', 'plancheckCase01', 'plancheckCase02'] as const) {
    if (!isValidIsoDate(anchors[anchorKey])) {
      return fail(`Missing or invalid review anchor date "${String(anchors[anchorKey])}" for "${anchorKey}".`);
    }
  }

  const citations = obj.regulatoryCitations as Record<string, unknown>;
  if (
    typeof citations.asicAdviceUpdateLabel !== 'string' ||
    citations.asicAdviceUpdateLabel.trim().length === 0 ||
    typeof citations.papertrailDisclaimerFooter !== 'string' ||
    citations.papertrailDisclaimerFooter.trim().length === 0
  ) {
    return fail('Ruleset file has invalid or empty regulatoryCitations labels.');
  }

  // ATO statutory numeric bounds & tax bracket validation
  const ato = obj.atoStatutory as Record<string, unknown>;
  if (!isValidIsoDate(ato.effectiveDate) || !isValidIsoDate(ato.nextReviewDate)) {
    return fail('Ruleset file has invalid ATO effectiveDate or nextReviewDate.');
  }

  const atoBounds: Array<[string, unknown, number, number]> = [
    ['sgRatePct', ato.sgRatePct, 0, 50],
    ['concessionalCapAud', ato.concessionalCapAud, 1, 500_000],
    ['carryForwardTsbCutoffAud', ato.carryForwardTsbCutoffAud, 1, 10_000_000],
    ['nonConcessionalAnnualCapAud', ato.nonConcessionalAnnualCapAud, 1, 2_000_000],
    ['nonConcessionalBringForward3YrAud', ato.nonConcessionalBringForward3YrAud, 1, 6_000_000],
    ['generalTransferBalanceCapAud', ato.generalTransferBalanceCapAud, 1, 20_000_000],
    ['medicareLevyPct', ato.medicareLevyPct, 0, 20],
    ['cgtDiscountPct', ato.cgtDiscountPct, 0, 100],
    ['investmentBond125PctRuleCapMultiplier', ato.investmentBond125PctRuleCapMultiplier, 0.01, 5],
  ];
  for (const [label, val, min, max] of atoBounds) {
    if (!isFiniteInRange(val, min, max)) {
      return fail(`Ruleset file has invalid or out-of-bounds ATO field "${label}".`);
    }
  }

  const priorBf = ato.priorBringForwardReference as Record<string, unknown> | undefined;
  if (
    !priorBf ||
    typeof priorBf.triggerFy !== 'string' ||
    parseFyYear(priorBf.triggerFy) === null ||
    !isFiniteInRange(priorBf.annualCapAud, 1, 2_000_000) ||
    !isFiniteInRange(priorBf.locked3YrCapAud, 1, 6_000_000)
  ) {
    return fail('Ruleset file has invalid ATO priorBringForwardReference values.');
  }

  const minDrawdown = ato.minimumPensionDrawdownPct as Record<string, unknown> | undefined;
  if (
    !minDrawdown ||
    !isFiniteInRange(minDrawdown.ttrUnder65, 0, 100) ||
    !isFiniteInRange(minDrawdown.abpAge65To74, 0, 100)
  ) {
    return fail('Ruleset file has invalid ATO minimumPensionDrawdownPct values.');
  }

  if (!Array.isArray(ato.residentTaxBrackets) || ato.residentTaxBrackets.length === 0) {
    return fail('Ruleset file has invalid ATO residentTaxBrackets.');
  }
  for (let i = 0; i < ato.residentTaxBrackets.length; i += 1) {
    const b = ato.residentTaxBrackets[i] as Record<string, unknown> | null;
    if (
      !b ||
      typeof b !== 'object' ||
      typeof b.id !== 'string' ||
      b.id.trim().length === 0 ||
      typeof b.minAud !== 'number' ||
      !Number.isFinite(b.minAud) ||
      b.minAud < 0 ||
      !(
        b.maxAud === null ||
        (typeof b.maxAud === 'number' && Number.isFinite(b.maxAud) && b.maxAud >= b.minAud)
      ) ||
      !isFiniteInRange(b.marginalRatePct, 0, 100)
    ) {
      return fail(`Ruleset file has invalid residentTaxBrackets entry at index ${i}.`);
    }
  }

  // Services Australia numeric bounds & cross-field checks
  const sa = obj.servicesAustralia as Record<string, unknown>;
  if (!isValidIsoDate(sa.effectiveDate) || !isValidIsoDate(sa.nextReviewDate)) {
    return fail('Ruleset file has invalid Services Australia effectiveDate or nextReviewDate.');
  }
  if (
    !isFiniteInRange(sa.agePensionQualifyingAge, 55, 85) ||
    !isFiniteInRange(sa.residencyRequirementYears, 0, 50) ||
    !isFiniteInRange(sa.earlyClaimWindowWeeks, 0, 52)
  ) {
    return fail('Ruleset file has invalid Services Australia qualifying rules.');
  }

  const couple = sa.homeownerCouple as Record<string, unknown> | undefined;
  const deeming = sa.deemingCoupleCombined as Record<string, unknown> | undefined;
  if (
    !couple ||
    !deeming ||
    !isFiniteInRange(couple.assetsFullThresholdAud, 0, 10_000_000) ||
    !isFiniteInRange(couple.assetsCutoffAud, 1, 20_000_000) ||
    !isFiniteInRange(couple.assetsTaperPer1000CombinedFnAud, 0, 100) ||
    !isFiniteInRange(couple.assetsTaperPer1000EligiblePartnerFnAud, 0, 100) ||
    !isFiniteInRange(couple.maxRatePerPartnerFnAud, 0, 10_000) ||
    !isFiniteInRange(deeming.lowerThresholdAud, 0, 5_000_000) ||
    !isFiniteInRange(deeming.lowerRatePct, 0, 25) ||
    !isFiniteInRange(deeming.upperRatePct, 0, 25)
  ) {
    return fail('Ruleset file has invalid or out-of-bounds Services Australia threshold fields.');
  }

  if (couple.assetsFullThresholdAud >= couple.assetsCutoffAud) {
    return fail(
      'Services Australia assetsFullThresholdAud must be strictly lower than assetsCutoffAud.',
    );
  }
  if (deeming.lowerRatePct >= deeming.upperRatePct) {
    return fail('Services Australia deeming lowerRatePct must be strictly lower than upperRatePct.');
  }

  // Practice Policy numeric bounds & cross-field checks
  const policy = obj.practicePolicy as Record<string, unknown>;
  const ptPolicy = policy.papertrail as Record<string, unknown> | undefined;
  const t2Policy = ptPolicy?.ticket02 as Record<string, unknown> | undefined;
  const t3Policy = ptPolicy?.ticket03 as Record<string, unknown> | undefined;
  const pcPolicy = policy.plancheck as Record<string, unknown> | undefined;
  if (
    !isFiniteInRange(policy.atpValidityCalendarDays, 1, 365) ||
    !isFiniteInRange(policy.coolingOffCalendarDays, 0, 365) ||
    !isFiniteInRange(policy.licenseeCpiAssumptionPct, 0, 25) ||
    !t2Policy ||
    !isFiniteInRange(t2Policy.legacyBalanceAud, 1, 100_000_000) ||
    !isFiniteInRange(t2Policy.minInsuranceRetentionAud, 0, 100_000_000) ||
    !isFiniteInRange(t2Policy.personalContributionAud, 0, 10_000_000) ||
    !t3Policy ||
    !isFiniteInRange(t3Policy.minWrapCashReserveAud, 0, 10_000_000) ||
    !pcPolicy ||
    !isFiniteInRange(pcPolicy.defaultPassThresholdPct, 0, 100) ||
    !isFiniteInRange(pcPolicy.defaultMinFlawsToPass, 0, 5)
  ) {
    return fail('Ruleset file has invalid or out-of-bounds Practice Policy fields.');
  }

  if (t2Policy.minInsuranceRetentionAud > t2Policy.legacyBalanceAud) {
    return fail(
      'Practice Policy ticket02 minInsuranceRetentionAud cannot exceed legacyBalanceAud.',
    );
  }

  const imported = exportVerifiedRulesetJson(parsed as SharedRulesetV1);
  const cleanRuleset = JSON.parse(imported.json) as SharedRulesetV1;
  const diffs = computeJsonDiff(currentRuleset, cleanRuleset);

  const warnings: string[] = [];
  if (cleanRuleset.isSyntheticTestFixture) {
    warnings.push('Synthetic sample fixture — do not publish to live Moodle.');
  }
  const currentFyYear = parseFyYear(currentRuleset.effectiveFy);
  if (currentFyYear !== null && fyStartYear < currentFyYear) {
    warnings.push(
      `Imported ruleset (${cleanRuleset.effectiveFy}) is earlier than your current active ruleset (${currentRuleset.effectiveFy}). Verify before applying.`,
    );
  }

  return {
    ok: true,
    ruleset: cleanRuleset,
    diffs,
    warnings,
  };
}
