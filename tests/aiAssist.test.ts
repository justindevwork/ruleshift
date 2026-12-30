import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import rulesetFy2627Raw from '../src/data/ruleset.fy2026-27.json';
import rulesetFy2728MockRaw from '../fixtures/ruleset.fy2027-28.mock.json';
import { AiAssistPanel } from '../src/components/AiAssistPanel';
import {
  buildAiResearchPrompt,
  getAllowedFieldDescriptors,
  type AiResearchMode,
  type AiUpdateScope,
} from '../src/domain/aiAssistPrompt';
import {
  applyApprovedChanges,
  extractJsonObject,
  isTrustedGovAuUrl,
  parseAiUpdateInput,
} from '../src/domain/aiImportParser';
import { createInMemoryBrandCssStore } from '../src/domain/brandCss';
import type { SharedRulesetV1 } from '../src/domain/ruleset.schema';
import {
  exportVerifiedRulesetJson,
  parseSharedRulesetFile,
} from '../src/domain/rulesetTransfer';
import { compileWorkspace } from '../src/domain/workspaceCompiler';

const rulesetFy2627 = rulesetFy2627Raw as SharedRulesetV1;
const rulesetFy2728Mock = rulesetFy2728MockRaw as SharedRulesetV1;

describe('RuleShift v1.0 AI Research Assist & Team Ruleset Transfer', () => {
  it('generates scoped prompts for all 3 scopes x 2 modes and never exposes practicePolicy', () => {
    const scopes: AiUpdateScope[] = ['ato_july', 'centrelink_indexation', 'full_annual'];
    const modes: AiResearchMode[] = ['web_search', 'paste_text'];

    for (const scope of scopes) {
      const allowedPaths = getAllowedFieldDescriptors(scope).map((f) => f.path);
      expect(allowedPaths.some((p) => p.startsWith('practicePolicy'))).toBe(false);

      if (scope === 'ato_july') {
        expect(allowedPaths).toContain('atoStatutory.concessionalCapAud');
        expect(allowedPaths.some((p) => p.startsWith('servicesAustralia.'))).toBe(false);
      } else if (scope === 'centrelink_indexation') {
        expect(allowedPaths).toContain('servicesAustralia.homeownerCouple.assetsFullThresholdAud');
        expect(allowedPaths.some((p) => p.startsWith('atoStatutory.'))).toBe(false);
      } else {
        expect(allowedPaths).toContain('atoStatutory.concessionalCapAud');
        expect(allowedPaths).toContain('servicesAustralia.homeownerCouple.assetsFullThresholdAud');
      }

      for (const mode of modes) {
        const prompt = buildAiResearchPrompt(rulesetFy2627, scope, mode);
        expect(prompt).toContain('ruleshift_ai_update_v1');
        expect(prompt).toContain('NEVER output practicePolicy');
        if (mode === 'web_search') {
          expect(prompt).toContain('Search ONLY official Australian government sources');
          expect(prompt).not.toContain('PASTE OFFICIAL .GOV.AU PAGE TEXT BELOW THIS LINE');
        } else {
          expect(prompt).toContain('Extract values STRICTLY from the official government page text');
          expect(prompt).toContain('PASTE OFFICIAL .GOV.AU PAGE TEXT BELOW THIS LINE');
        }
      }
    }
  });

  it('forgivingly parses markdown-fenced JSON with prose wrappers, trailing commas, and formatted numbers', () => {
    const messyReply = `Sure! Here are the verified FY2027–28 ATO updates:

\`\`\`json
{
  "format": "ruleshift_ai_update_v1",
  "scope": "ato_july",
  "targetFy": "FY2027-28",
  "summary": "Indexed ATO super caps for FY2027–28.",
  "changes": [
    {
      "field": "effectiveFy",
      "proposedValue": "FY2027-28",
      "status": "legislated",
    },
    {
      "field": "atoStatutory.concessionalCapAud",
      "proposedValue": "$35,000",
      "sourceUrl": "https://www.ato.gov.au/tax-rates-and-codes/key-superannuation-rates-and-thresholds",
      "status": "legislated",
    },
    {
      "field": "atoStatutory.sgRatePct",
      "proposedValue": "12.0%",
      "sourceUrl": "https://www.ato.gov.au/tax-rates-and-codes/key-superannuation-rates-and-thresholds",
      "status": "legislated",
    },
  ],
}
\`\`\`

Let me know if you need anything else!`;

    const extracted = extractJsonObject(messyReply);
    expect(extracted.ok).toBe(true);

    const review = parseAiUpdateInput(messyReply, rulesetFy2627, 'ato_july');
    expect(review.ok).toBe(true);
    expect(review.unchangedCount).toBe(1); // sgRatePct 12.0% matches baseline 12.0
    expect(review.rows).toHaveLength(2);

    const fyRow = review.rows.find((r) => r.field === 'effectiveFy');
    expect(fyRow?.proposedValue).toBe('FY2027–28'); // hyphen normalized to en-dash
    // All staged AI rows now default to unticked for explicit human review
    expect(fyRow?.approved).toBe(false);

    const ccRow = review.rows.find((r) => r.field === 'atoStatutory.concessionalCapAud');
    expect(ccRow?.proposedValue).toBe(35000);
    expect(ccRow?.hasTrustedSource).toBe(true);
    expect(ccRow?.warnings.some((w) => w.includes('Converted formatted text'))).toBe(true);
    // Coerced strings stay unticked by default so trainer explicitly confirms the parsed number
    expect(ccRow?.approved).toBe(false);
  });

  it('strictly blocks practicePolicy edits and out-of-scope fields', () => {
    const adversarial = JSON.stringify({
      format: 'ruleshift_ai_update_v1',
      scope: 'ato_july',
      changes: [
        {
          field: 'practicePolicy.papertrail.ticket02.minInsuranceRetentionAud',
          proposedValue: 99999,
          sourceUrl: 'https://www.ato.gov.au/caps',
          status: 'legislated',
        },
        {
          field: 'servicesAustralia.homeownerCouple.assetsFullThresholdAud',
          proposedValue: 511500,
          sourceUrl: 'https://www.servicesaustralia.gov.au/assets-test',
          status: 'indexed',
        },
        {
          field: 'atoStatutory.concessionalCapAud',
          proposedValue: 35000,
          sourceUrl: 'https://www.ato.gov.au/tax-rates-and-codes/super-caps',
          status: 'legislated',
        },
      ],
    });

    const review = parseAiUpdateInput(adversarial, rulesetFy2627, 'ato_july');
    expect(review.ok).toBe(true);
    expect(review.rows).toHaveLength(1);
    expect(review.rows[0].field).toBe('atoStatutory.concessionalCapAud');
    // All staged AI rows default to unticked for explicit human review
    expect(review.rows[0].approved).toBe(false);
    expect(review.ignoredFields).toHaveLength(2);
    expect(review.ignoredFields[0].reason).toContain('Office policy');
    expect(review.ignoredFields[1].reason).toContain('Outside the selected update scope');
  });

  it('validates official .gov.au URLs strictly and rejects spoofing, http, javascript, and placeholders', () => {
    expect(isTrustedGovAuUrl('https://www.ato.gov.au/super-caps').trusted).toBe(true);
    expect(isTrustedGovAuUrl('https://servicesaustralia.gov.au/age-pension').trusted).toBe(true);
    expect(isTrustedGovAuUrl('https://www.asic.gov.au/update').trusted).toBe(true);

    expect(isTrustedGovAuUrl('https://www.ato.gov.au/...').trusted).toBe(false);
    expect(isTrustedGovAuUrl('http://www.ato.gov.au/super-caps').trusted).toBe(false);
    expect(isTrustedGovAuUrl('https://ato.gov.au.evil-blog.com/caps').trusted).toBe(false);
    expect(isTrustedGovAuUrl('https://superguide.com.au/caps').trusted).toBe(false);
    expect(isTrustedGovAuUrl('javascript:alert(1)').trusted).toBe(false);
  });

  it('enforces sanity bounds, cross-field checks, and unticked defaults for unverified/risky rows', () => {
    const risky = JSON.stringify({
      format: 'ruleshift_ai_update_v1',
      scope: 'full_annual',
      changes: [
        {
          field: 'atoStatutory.sgRatePct',
          proposedValue: 45, // impossible > 20%
          sourceUrl: 'https://www.ato.gov.au/sg',
          status: 'legislated',
        },
        {
          field: 'atoStatutory.concessionalCapAud',
          proposedValue: 35000,
          sourceUrl: 'https://some-finance-blog.com/super', // non-gov source
          status: 'legislated',
        },
        {
          field: 'atoStatutory.residentTaxBrackets[1].marginalRatePct',
          proposedValue: 14,
          sourceUrl: 'https://www.ato.gov.au/tax-rates',
          status: 'unverified', // explicitly unverified
        },
        {
          field: 'servicesAustralia.homeownerCouple.assetsFullThresholdAud',
          proposedValue: 1200000, // exceeds cut-off 1,121,000!
          sourceUrl: 'https://www.servicesaustralia.gov.au/assets',
          status: 'indexed',
        },
        {
          field: 'atoStatutory.nonConcessionalAnnualCapAud',
          proposedValue: 140000,
          sourceUrl: 'https://www.ato.gov.au/ncc',
          status: 'legislated',
        },
        {
          field: 'atoStatutory.nonConcessionalBringForward3YrAud',
          proposedValue: 400000, // inconsistent: != 3 x 140,000 (420,000)
          sourceUrl: 'https://www.ato.gov.au/ncc',
          status: 'legislated',
        },
      ],
    });

    const review = parseAiUpdateInput(risky, rulesetFy2627, 'full_annual');
    expect(review.ok).toBe(true);

    const sg = review.rows.find((r) => r.field === 'atoStatutory.sgRatePct');
    expect(sg?.blocked).toBe(true);
    expect(sg?.approved).toBe(false);

    const cc = review.rows.find((r) => r.field === 'atoStatutory.concessionalCapAud');
    expect(cc?.blocked).toBe(false);
    expect(cc?.hasTrustedSource).toBe(false);
    expect(cc?.approved).toBe(false);

    const taxB2 = review.rows.find(
      (r) => r.field === 'atoStatutory.residentTaxBrackets[1].marginalRatePct',
    );
    expect(taxB2?.status).toBe('unverified');
    expect(taxB2?.approved).toBe(false);

    const assetsFull = review.rows.find(
      (r) => r.field === 'servicesAustralia.homeownerCouple.assetsFullThresholdAud',
    );
    expect(assetsFull?.blocked).toBe(true);
    expect(assetsFull?.approved).toBe(false);

    const bf = review.rows.find((r) => r.field === 'atoStatutory.nonConcessionalBringForward3YrAud');
    expect(bf?.approved).toBe(false);
    expect(bf?.warnings.some((w) => w.includes('3×'))).toBe(true);

    // All rows start unticked by default; explicitly tick only the clean annual NCC row
    expect(review.rows.every((r) => r.approved === false)).toBe(true);
    const nccRow = review.rows.find((r) => r.field === 'atoStatutory.nonConcessionalAnnualCapAud');
    expect(nccRow).toBeDefined();
    if (nccRow) nccRow.approved = true;

    // Apply selectively: ONLY explicitly approved annual NCC (140000) is mutated
    const applied = applyApprovedChanges(rulesetFy2627, review.rows);
    expect(applied.atoStatutory.nonConcessionalAnnualCapAud).toBe(140000);
    expect(applied.atoStatutory.sgRatePct).toBe(12); // blocked row untouched
    expect(applied.atoStatutory.concessionalCapAud).toBe(32500); // unticked row untouched
    expect(applied.atoStatutory.residentTaxBrackets[1].marginalRatePct).toBe(15); // unverified untouched
    expect(applied.isSyntheticTestFixture).toBe(false);
  });

  it('supports Option C team ruleset export/import round-trip with zero brand CSS leakage and rejects truncated files', () => {
    // Ensure local brand store never touches exported ruleset JSON
    const brandStore = createInMemoryBrandCssStore();
    brandStore.set(':root { --brand-primary: #0F4C81; /* Internal Brand */ }');

    const exported = exportVerifiedRulesetJson(rulesetFy2728Mock);
    expect(exported.fileName).toBe('ruleset-fy2027-28-sample.json');
    expect(exported.json).not.toContain('#0F4C81');
    expect(exported.json).not.toContain('Internal Brand');

    // Inject an extraneous brandCss property to verify parseSharedRulesetFile strips it
    const polluted = JSON.stringify({
      ...JSON.parse(exported.json),
      brandCss: ':root { --brand-primary: #0F4C81; }',
    });
    const imported = parseSharedRulesetFile(polluted, rulesetFy2627);
    expect(imported.ok).toBe(true);
    expect(imported.ruleset).toEqual(rulesetFy2728Mock);
    expect(imported.diffs.length).toBeGreaterThan(10);

    // Verify imported ruleset compiles cleanly across all 5 workspace artifacts with 0 RED findings
    const snapshot = compileWorkspace(imported.ruleset!);
    expect(snapshot.totalRed).toBe(0);
    expect(snapshot.canExport).toBe(true);

    // Reject truncated/malformed files cleanly
    const broken = parseSharedRulesetFile(
      JSON.stringify({ schemaVersion: 1, effectiveFy: 'FY2027–28' }),
      rulesetFy2627,
    );
    expect(broken.ok).toBe(false);
    expect(broken.error).toBeDefined();

    // Passing a full team ruleset into AI Assist nudges trainer to use Share / Import Ruleset
    const wrongDoor = parseAiUpdateInput(exported.json, rulesetFy2627, 'ato_july');
    expect(wrongDoor.ok).toBe(false);
    expect(wrongDoor.error).toContain('Share / Import Ruleset');
  });

  it('renders AiAssistPanel cleanly in both AI and Transfer modes with zero brand CSS leakage', () => {
    const aiHtml = renderToStaticMarkup(
      createElement(AiAssistPanel, {
        mode: 'ai',
        ruleset: rulesetFy2627,
        developerMode: false,
        onApplyRuleset: () => {},
        onClose: () => {},
      }),
    );
    expect(aiHtml).toContain('AI Research Assistant');
    expect(aiHtml).toContain('1 July ATO Rollover');
    expect(aiHtml).toContain('Mode A: AI Searches .gov.au');
    expect(aiHtml).toContain('Mode B: Extract From Text I Paste');
    expect(aiHtml).toContain('Copy AI Research Prompt');
    expect(aiHtml).not.toContain('#0F4C81');

    const transferHtml = renderToStaticMarkup(
      createElement(AiAssistPanel, {
        mode: 'transfer',
        ruleset: rulesetFy2627,
        developerMode: false,
        onApplyRuleset: () => {},
        onClose: () => {},
      }),
    );
    expect(transferHtml).toContain('Share or Import Team Ruleset');
    expect(transferHtml).toContain('Save Verified Ruleset File');
    expect(transferHtml).toContain('Import Team Ruleset File');
  });
});
