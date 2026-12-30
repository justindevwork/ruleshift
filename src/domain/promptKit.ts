import type { SharedRulesetV1 } from './ruleset.schema';
import { formatAud } from './tokenEngine';

/**
 * Generates a self-contained verification prompt for complex derived-modelling
 * scenarios (such as PlanCheck case-02) flagged with an AMBER review warning.
 * Safe to copy into any external free AI tool — contains only synthetic ruleset
 * figures, zero client PII, and zero local brand secrets.
 */
export function buildFreeAiPromptKit(ruleset: SharedRulesetV1, scenarioId: string): string {
  const ato = ruleset.atoStatutory;
  const sa = ruleset.servicesAustralia;
  const policy = ruleset.practicePolicy;
  const pbf = ato.priorBringForwardReference;

  return [
    `You are an Australian paraplanning QA reviewer verifying derived calculations for synthetic training scenario "${scenarioId}" under ${ruleset.effectiveFy}.`,
    '',
    'ACTIVE RULESET PARAMETERS',
    `- Ruleset ID: ${ruleset.rulesetId} (${ruleset.effectiveFy})`,
    `- ATO effective / next review: ${ato.effectiveDate} / ${ato.nextReviewDate}`,
    `- SG Rate: ${ato.sgRatePct.toFixed(1)}%`,
    `- Concessional Contributions Cap: ${formatAud(ato.concessionalCapAud)}`,
    `- Carry-Forward TSB Cutoff: ${formatAud(ato.carryForwardTsbCutoffAud)}`,
    `- Non-Concessional Annual Cap: ${formatAud(ato.nonConcessionalAnnualCapAud)}`,
    `- Non-Concessional 3-Yr Bring-Forward Cap: ${formatAud(ato.nonConcessionalBringForward3YrAud)}`,
    `- Prior Bring-Forward Lock (${pbf.triggerFy}): ${formatAud(pbf.annualCapAud)} annual / ${formatAud(pbf.locked3YrCapAud)} locked 3-yr cap`,
    `- General Transfer Balance Cap: ${formatAud(ato.generalTransferBalanceCapAud)}`,
    `- Medicare Levy: ${ato.medicareLevyPct.toFixed(1)}% | CGT Discount: ${ato.cgtDiscountPct.toFixed(0)}%`,
    `- Services Australia effective / next review: ${sa.effectiveDate} / ${sa.nextReviewDate}`,
    `- Homeowner Couple Assets Test: ${formatAud(sa.homeownerCouple.assetsFullThresholdAud)} full / ${formatAud(sa.homeownerCouple.assetsCutoffAud)} cut-off`,
    `- Assets Taper: ${formatAud(sa.homeownerCouple.assetsTaperPer1000CombinedFnAud, 2)}/fn combined (${formatAud(sa.homeownerCouple.assetsTaperPer1000EligiblePartnerFnAud, 2)}/fn eligible partner) | Max Rate: ${formatAud(sa.homeownerCouple.maxRatePerPartnerFnAud, 2)}/fn per partner`,
    `- Deeming (Couple Combined): ${sa.deemingCoupleCombined.lowerRatePct.toFixed(2)}% up to ${formatAud(sa.deemingCoupleCombined.lowerThresholdAud)}, ${sa.deemingCoupleCombined.upperRatePct.toFixed(2)}% above`,
    `- Licensee CPI Assumption: ${policy.licenseeCpiAssumptionPct.toFixed(2)}% p.a.`,
    '',
    'REQUIRED AUDIT CHECKS',
    '1. Locked Bring-Forward Check: Recompute Alex’s remaining NCC space against the prior bring-forward lock and confirm whether the drafted $230,000 contribution still triggers an excess determination.',
    '2. Age Pension Assets & Income Test: Recompute base-case (Sam in Accumulation) vs. draft SOA (Sam converts $310,000 to TTR) under the Services Australia parameters above. Confirm which test binds and the exact fortnightly entitlement.',
    '3. CGT Marginal Tax Waterfall: Recompute Sam’s FY net discounted capital gain ($120,000 gross / 50% discount) added to $52,800 other taxable income using the resident tax brackets plus Medicare levy.',
    '4. PV vs. FV Consistency: Verify that living expenses ($72,000 p.a.) indexed at the licensee CPI assumption match the projected closing balance basis (do not mix nominal FV with PV labels).',
    '5. Output a concise PASS / FLAG table listing every figure that needs updating in case-02.json before Moodle SCORM export.',
  ].join('\n');
}
