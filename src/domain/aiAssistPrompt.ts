import type { SharedRulesetV1 } from './ruleset.schema';
import { getValueByJsonPath } from './tokenEngine';

export type AiUpdateScope = 'ato_july' | 'centrelink_indexation' | 'full_annual';
export type AiResearchMode = 'web_search' | 'paste_text';
export type AiFieldKind = 'fy' | 'iso_date' | 'string' | 'aud' | 'aud_2dp' | 'pct' | 'int';

export interface AiFieldDescriptor {
  path: string;
  label: string;
  kind: AiFieldKind;
  scopeGroup: 'ato_july' | 'centrelink_indexation';
  min?: number;
  max?: number;
  maxJumpPct?: number;
}

/**
 * Strict allowlist of statutory & date fields that AI Assist may propose.
 * practicePolicy.* and immutable simulator/SCORM IDs are intentionally excluded.
 */
export const AI_ALLOWED_FIELDS: readonly AiFieldDescriptor[] = [
  // 1 July ATO Statutory & FY Dates
  { path: 'effectiveFy', label: 'Financial Year', kind: 'fy', scopeGroup: 'ato_july' },
  { path: 'fyStartDate', label: 'Financial Year Start', kind: 'iso_date', scopeGroup: 'ato_july' },
  { path: 'fyEndDate', label: 'Financial Year End', kind: 'iso_date', scopeGroup: 'ato_july' },
  { path: 'prevFyEndDate', label: 'Prior 30 June Date', kind: 'iso_date', scopeGroup: 'ato_july' },
  {
    path: 'reviewAnchors.papertrail',
    label: 'FP Admin (PaperTrail) Review Date',
    kind: 'iso_date',
    scopeGroup: 'ato_july',
  },
  {
    path: 'reviewAnchors.plancheckCase01',
    label: 'Paraplanning (PlanCheck) Case 01 Date',
    kind: 'iso_date',
    scopeGroup: 'ato_july',
  },
  {
    path: 'reviewAnchors.plancheckCase02',
    label: 'Paraplanning (PlanCheck) Case 02 Date',
    kind: 'iso_date',
    scopeGroup: 'ato_july',
  },
  {
    path: 'regulatoryCitations.asicAdviceUpdateLabel',
    label: 'ASIC Regulatory Reference Label',
    kind: 'string',
    scopeGroup: 'ato_july',
  },
  {
    path: 'regulatoryCitations.papertrailDisclaimerFooter',
    label: 'PaperTrail Footer Disclaimer',
    kind: 'string',
    scopeGroup: 'ato_july',
  },
  {
    path: 'atoStatutory.effectiveDate',
    label: 'ATO Effective Date',
    kind: 'iso_date',
    scopeGroup: 'ato_july',
  },
  {
    path: 'atoStatutory.nextReviewDate',
    label: 'Next ATO Review Date',
    kind: 'iso_date',
    scopeGroup: 'ato_july',
  },
  {
    path: 'atoStatutory.sgRatePct',
    label: 'Superannuation Guarantee Rate (%)',
    kind: 'pct',
    scopeGroup: 'ato_july',
    min: 9,
    max: 20,
  },
  {
    path: 'atoStatutory.concessionalCapAud',
    label: 'Concessional Cap ($)',
    kind: 'aud',
    scopeGroup: 'ato_july',
    min: 20000,
    max: 100000,
    maxJumpPct: 35,
  },
  {
    path: 'atoStatutory.carryForwardTsbCutoffAud',
    label: 'Carry-Forward TSB Limit ($)',
    kind: 'aud',
    scopeGroup: 'ato_july',
    min: 250000,
    max: 2000000,
  },
  {
    path: 'atoStatutory.nonConcessionalAnnualCapAud',
    label: 'Annual Non-Concessional Cap ($)',
    kind: 'aud',
    scopeGroup: 'ato_july',
    min: 80000,
    max: 300000,
    maxJumpPct: 35,
  },
  {
    path: 'atoStatutory.nonConcessionalBringForward3YrAud',
    label: '3-Year Bring-Forward Cap ($)',
    kind: 'aud',
    scopeGroup: 'ato_july',
    min: 240000,
    max: 900000,
    maxJumpPct: 35,
  },
  {
    path: 'atoStatutory.priorBringForwardReference.triggerFy',
    label: 'Prior Bring-Forward Trigger FY',
    kind: 'fy',
    scopeGroup: 'ato_july',
  },
  {
    path: 'atoStatutory.priorBringForwardReference.annualCapAud',
    label: 'Prior Bring-Forward Annual Cap ($)',
    kind: 'aud',
    scopeGroup: 'ato_july',
    min: 80000,
    max: 300000,
  },
  {
    path: 'atoStatutory.priorBringForwardReference.locked3YrCapAud',
    label: 'Prior Bring-Forward Locked 3-Yr Cap ($)',
    kind: 'aud',
    scopeGroup: 'ato_july',
    min: 240000,
    max: 900000,
  },
  {
    path: 'atoStatutory.generalTransferBalanceCapAud',
    label: 'Transfer Balance Cap ($)',
    kind: 'aud',
    scopeGroup: 'ato_july',
    min: 1600000,
    max: 4000000,
    maxJumpPct: 25,
  },
  {
    path: 'atoStatutory.medicareLevyPct',
    label: 'Medicare Levy (%)',
    kind: 'pct',
    scopeGroup: 'ato_july',
    min: 0,
    max: 5,
  },
  {
    path: 'atoStatutory.cgtDiscountPct',
    label: 'CGT Discount (%)',
    kind: 'pct',
    scopeGroup: 'ato_july',
    min: 0,
    max: 100,
  },
  {
    path: 'atoStatutory.residentTaxBrackets[0].marginalRatePct',
    label: 'Tax Bracket 1 Rate (%)',
    kind: 'pct',
    scopeGroup: 'ato_july',
    min: 0,
    max: 60,
  },
  {
    path: 'atoStatutory.residentTaxBrackets[1].marginalRatePct',
    label: 'Tax Bracket 2 Rate (%)',
    kind: 'pct',
    scopeGroup: 'ato_july',
    min: 0,
    max: 60,
  },
  {
    path: 'atoStatutory.residentTaxBrackets[2].marginalRatePct',
    label: 'Tax Bracket 3 Rate (%)',
    kind: 'pct',
    scopeGroup: 'ato_july',
    min: 0,
    max: 60,
  },
  {
    path: 'atoStatutory.residentTaxBrackets[3].marginalRatePct',
    label: 'Tax Bracket 4 Rate (%)',
    kind: 'pct',
    scopeGroup: 'ato_july',
    min: 0,
    max: 60,
  },
  {
    path: 'atoStatutory.residentTaxBrackets[4].marginalRatePct',
    label: 'Tax Bracket 5 Rate (%)',
    kind: 'pct',
    scopeGroup: 'ato_july',
    min: 0,
    max: 60,
  },

  // 20 Mar / 20 Sep Services Australia (Centrelink)
  {
    path: 'servicesAustralia.effectiveDate',
    label: 'Centrelink Effective Date',
    kind: 'iso_date',
    scopeGroup: 'centrelink_indexation',
  },
  {
    path: 'servicesAustralia.nextReviewDate',
    label: 'Next Centrelink Indexation Date',
    kind: 'iso_date',
    scopeGroup: 'centrelink_indexation',
  },
  {
    path: 'servicesAustralia.agePensionQualifyingAge',
    label: 'Age Pension Qualifying Age',
    kind: 'int',
    scopeGroup: 'centrelink_indexation',
    min: 65,
    max: 75,
  },
  {
    path: 'servicesAustralia.residencyRequirementYears',
    label: 'Age Pension Residency Years',
    kind: 'int',
    scopeGroup: 'centrelink_indexation',
    min: 5,
    max: 25,
  },
  {
    path: 'servicesAustralia.earlyClaimWindowWeeks',
    label: 'Early Claim Window (Weeks)',
    kind: 'int',
    scopeGroup: 'centrelink_indexation',
    min: 4,
    max: 26,
  },
  {
    path: 'servicesAustralia.homeownerCouple.assetsFullThresholdAud',
    label: 'Full Pension Assets Limit ($)',
    kind: 'aud',
    scopeGroup: 'centrelink_indexation',
    min: 300000,
    max: 1500000,
    maxJumpPct: 25,
  },
  {
    path: 'servicesAustralia.homeownerCouple.assetsCutoffAud',
    label: 'Part Pension Cut-off ($)',
    kind: 'aud',
    scopeGroup: 'centrelink_indexation',
    min: 700000,
    max: 2500000,
    maxJumpPct: 25,
  },
  {
    path: 'servicesAustralia.homeownerCouple.assetsTaperPer1000CombinedFnAud',
    label: 'Assets Taper Combined ($/fn)',
    kind: 'aud_2dp',
    scopeGroup: 'centrelink_indexation',
    min: 1,
    max: 10,
  },
  {
    path: 'servicesAustralia.homeownerCouple.assetsTaperPer1000EligiblePartnerFnAud',
    label: 'Assets Taper Per Partner ($/fn)',
    kind: 'aud_2dp',
    scopeGroup: 'centrelink_indexation',
    min: 0.5,
    max: 5,
  },
  {
    path: 'servicesAustralia.homeownerCouple.maxRatePerPartnerFnAud',
    label: 'Max Rate Per Partner ($/fn)',
    kind: 'aud_2dp',
    scopeGroup: 'centrelink_indexation',
    min: 500,
    max: 2500,
    maxJumpPct: 25,
  },
  {
    path: 'servicesAustralia.deemingCoupleCombined.lowerThresholdAud',
    label: 'Deeming Lower Threshold ($)',
    kind: 'aud',
    scopeGroup: 'centrelink_indexation',
    min: 60000,
    max: 300000,
    maxJumpPct: 25,
  },
  {
    path: 'servicesAustralia.deemingCoupleCombined.lowerRatePct',
    label: 'Deeming Lower Rate (%)',
    kind: 'pct',
    scopeGroup: 'centrelink_indexation',
    min: 0,
    max: 10,
  },
  {
    path: 'servicesAustralia.deemingCoupleCombined.upperRatePct',
    label: 'Deeming Upper Rate (%)',
    kind: 'pct',
    scopeGroup: 'centrelink_indexation',
    min: 0,
    max: 15,
  },
];

export const AI_FIELD_MAP: Record<string, AiFieldDescriptor> = Object.fromEntries(
  AI_ALLOWED_FIELDS.map((f) => [f.path, f]),
);

export function getAllowedFieldDescriptors(scope: AiUpdateScope): AiFieldDescriptor[] {
  if (scope === 'full_annual') {
    return [...AI_ALLOWED_FIELDS];
  }
  return AI_ALLOWED_FIELDS.filter((f) => f.scopeGroup === scope);
}

export function getScopeLabel(scope: AiUpdateScope): string {
  switch (scope) {
    case 'ato_july':
      return '1 July ATO Rollover';
    case 'centrelink_indexation':
      return '20 Mar / 20 Sep Centrelink Update';
    case 'full_annual':
      return 'Full Annual Refresh (ATO + Centrelink)';
  }
}

export function buildAiResearchPrompt(
  currentRuleset: SharedRulesetV1,
  scope: AiUpdateScope,
  mode: AiResearchMode,
): string {
  const allowed = getAllowedFieldDescriptors(scope);
  const currentSnapshot: Record<string, unknown> = {};
  for (const field of allowed) {
    currentSnapshot[field.path] = getValueByJsonPath(currentRuleset, field.path);
  }

  const officialDomains =
    scope === 'centrelink_indexation'
      ? 'servicesaustralia.gov.au'
      : scope === 'ato_july'
        ? 'ato.gov.au and asic.gov.au'
        : 'ato.gov.au, servicesaustralia.gov.au, and asic.gov.au';

  const modeInstructions =
    mode === 'web_search'
      ? [
          `1. Search ONLY official Australian government sources (${officialDomains}). Reject blogs, news articles, or third-party calculators.`,
          '2. Use ONLY legislated or officially indexed figures—never Treasury proposals or unpassed Bills.',
          '3. For every changed field, include the exact https:// .gov.au sourceUrl where you verified the figure.',
          '4. If you cannot verify a figure directly on an official .gov.au page, either omit it or set "status": "unverified".',
        ]
      : [
          '1. Extract values STRICTLY from the official government page text pasted at the bottom of this prompt. Do NOT guess or pull numbers from memory.',
          '2. If a field is not explicitly stated in the pasted text, omit it from "changes" (or mark "status": "unverified").',
          `3. Cite the official .gov.au source URL if present in the pasted text (for example from ${officialDomains}).`,
        ];

  const lines = [
    `You are an Australian financial planning regulatory data assistant preparing a structured update for RuleShift (${getScopeLabel(scope)}).`,
    '',
    'STRICT RULES',
    ...modeInstructions,
    '5. ONLY propose fields from the CURRENT BASELINE VALUES list below. NEVER output practicePolicy fields or scenario text.',
    '6. Output a single valid JSON object matching the exact schema below—no comments, no trailing commas, and plain numbers (e.g. 35000, not "$35,000"; 12.0, not "12%").',
    '7. Financial Year codes must use an en-dash (for example "FY2027–28"). Dates must use ISO YYYY-MM-DD format.',
    '',
    `CURRENT BASELINE VALUES (${currentRuleset.effectiveFy})`,
    JSON.stringify(currentSnapshot, null, 2),
    '',
    'REQUIRED JSON OUTPUT FORMAT',
    JSON.stringify(
      {
        format: 'ruleshift_ai_update_v1',
        scope,
        targetFy: 'FY2027–28',
        summary: 'Brief 1-sentence summary of verified statutory updates.',
        changes: [
          {
            field: allowed[0]?.path ?? 'atoStatutory.concessionalCapAud',
            proposedValue: currentSnapshot[allowed[0]?.path ?? ''] ?? 35000,
            sourceUrl: 'https://www.ato.gov.au/...',
            effectiveDate: '2027-07-01',
            status: 'legislated',
            note: 'Short verification note',
          },
        ],
      },
      null,
      2,
    ),
  ];

  if (mode === 'paste_text') {
    lines.push(
      '',
      '--- PASTE OFFICIAL .GOV.AU PAGE TEXT BELOW THIS LINE ---',
      '[Paste copied text or tables from ato.gov.au / servicesaustralia.gov.au here before sending]',
    );
  }

  return lines.join('\n');
}
