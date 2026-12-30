import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import rulesetFy2627Raw from '../src/data/ruleset.fy2026-27.json';
import rulesetFy2728MockRaw from '../fixtures/ruleset.fy2027-28.mock.json';
import { App } from '../src/App';
import { ScormExportPanel } from '../src/components/ScormExportPanel';
import { TrainerGuidePanel } from '../src/components/TrainerGuidePanel';
import { createInMemoryBrandCssStore } from '../src/domain/brandCss';
import { resolveEditionConfig } from '../src/domain/editionConfig';
import { formatFriendlyJsonPath, getPlainFindingCopy } from '../src/domain/findingLabels';
import { buildFreeAiPromptKit } from '../src/domain/promptKit';
import type { SharedRulesetV1 } from '../src/domain/ruleset.schema';
import { compileWorkspace } from '../src/domain/workspaceCompiler';

const rulesetFy2627 = rulesetFy2627Raw as SharedRulesetV1;
const rulesetFy2728Mock = rulesetFy2728MockRaw as SharedRulesetV1;

describe('RuleShift v1.0 Slice 3 UI Integration', () => {
  it('compiles FY2026–27 baseline with 0 diffs and 0 RED findings across all 11 artifacts', () => {
    const snapshot = compileWorkspace(rulesetFy2627);
    expect(snapshot.artifacts).toHaveLength(11);
    expect(snapshot.totalChangedFields).toBe(0);
    expect(snapshot.totalRed).toBe(0);
    expect(snapshot.canExport).toBe(true);
    expect(snapshot.overallStatus).toBe('AMBER'); // case-02 complex derived modelling review
  });

  it('compiles FY2027–28 mock rollover with live diffs across all 7 FP Admin tickets and both PlanCheck cases', () => {
    const snapshot = compileWorkspace(rulesetFy2728Mock);
    expect(snapshot.totalRed).toBe(0);
    expect(snapshot.canExport).toBe(true);
    expect(snapshot.totalChangedFields).toBeGreaterThan(80);

    const ptTicketIds = [
      'papertrail-ticket-01',
      'papertrail-ticket-02',
      'papertrail-ticket-03',
      'papertrail-ticket-04',
      'papertrail-ticket-05',
      'papertrail-ticket-06',
      'papertrail-ticket-07',
    ] as const;
    for (const id of ptTicketIds) {
      expect(snapshot.artifactMap[id].diffs.length, `${id} should roll over`).toBeGreaterThan(0);
      expect(snapshot.artifactMap[id].report.redCount, `${id} should have 0 RED`).toBe(0);
      expect(snapshot.artifactMap[id].suspendDataChars).toBeGreaterThan(0);
      expect(snapshot.artifactMap[id].suspendDataChars).toBeLessThanOrEqual(700);
    }

    expect(snapshot.artifactMap['plancheck-case-01'].diffs.length).toBeGreaterThan(0);
    expect(snapshot.artifactMap['plancheck-case-02'].diffs.length).toBeGreaterThan(0);
  });

  it('builds Free-AI Prompt Kit using the active FY2027–28 parameters', () => {
    const prompt = buildFreeAiPromptKit(rulesetFy2728Mock, 'case-02');
    expect(prompt).toContain('FY2027–28');
    expect(prompt).toContain('$35,000');
    expect(prompt).toContain('$511,500');
    expect(prompt).toContain('$1,149,000');
    expect(prompt).toContain('$956.30');
    expect(prompt).toContain('case-02');
  });

  it('maps technical finding codes and JSON paths to plain-English trainer labels', () => {
    const copy = getPlainFindingCopy({
      severity: 'RED',
      code: 'MATH_RETENTION_EXCEEDS_BALANCE',
      message: 'Retention exceeds balance',
      jsonPath: 'stages.stage2.configFields[2].correctValue',
    });
    expect(copy.title).toContain('Minimum Retention Exceeds Super Balance');
    expect(copy.recovery.length).toBeGreaterThan(10);

    expect(formatFriendlyJsonPath('evidence.tab1WorkOrder.ticketRef')).toBe(
      'Tab 1: Work Order → Ticket Reference',
    );
    expect(formatFriendlyJsonPath('draftClauses[3].text')).toBe('Draft SOA → Clause 4');
    expect(formatFriendlyJsonPath('crmTabs.factFind.adviceDate')).toBe(
      'CRM Tab 1: Fact Find → Advice Date',
    );
  });

  it('renders App cleanly in trainer-default mode with shared title, Developer Mode hidden, and zero brand leak', () => {
    const html = renderToStaticMarkup(createElement(App));
    expect(html).toContain('RuleShift');
    expect(html).toContain('FP Simulator Updater');
    expect(html).toContain('1. Update Rates &amp; Rules');
    expect(html).toContain('FP Admin (PaperTrail)');
    expect(html).toContain('Paraplanning (PlanCheck)');
    expect(html).toContain('FP Admin (PaperTrail) — Ticket 02: Super Rollover &amp; Insurance');
    expect(html).toContain('FP Admin (PaperTrail) — Ticket 03: Investment Wrap Setup');
    expect(html).toContain(
      'FP Admin (PaperTrail) — Ticket 07: Specialist Lodgments (Investment Bond s26AH)',
    );
    expect(html).toContain('Trainer Guide');
    expect(html).toContain('How to Use RuleShift (4 Steps)');
    // Developer-only version pill and tokens stay hidden when Developer Mode is OFF
    expect(html).not.toContain('topbar-version');
    expect(html).not.toContain('calc:ticket02_partial_rollover');
    expect(html).not.toContain('ruleshift_v1_*');
    expect(html).not.toContain('#0F4C81');
    expect(html).not.toContain('Internal Brand');
  });

  it('drops Optional Company Brand Colours in company edition while preserving it in portfolio edition', () => {
    const snapshot = compileWorkspace(rulesetFy2627);
    const portfolioConfig = resolveEditionConfig('portfolio', null);
    const companyConfig = resolveEditionConfig('company', ':root { --brand-primary: #112233; }');

    const portfolioExportHtml = renderToStaticMarkup(
      createElement(ScormExportPanel, {
        workspace: snapshot,
        ruleset: rulesetFy2627,
        brandStore: createInMemoryBrandCssStore(),
        developerMode: false,
        editionConfig: portfolioConfig,
      }),
    );
    expect(portfolioExportHtml).toContain('Optional Company Brand Colours');
    expect(portfolioExportHtml).toContain('Download Neutral Moodle ZIP');
    expect(portfolioExportHtml).toContain('Download Company-Branded ZIP');

    const companyExportHtml = renderToStaticMarkup(
      createElement(ScormExportPanel, {
        workspace: snapshot,
        ruleset: rulesetFy2627,
        brandStore: createInMemoryBrandCssStore(),
        developerMode: false,
        editionConfig: companyConfig,
      }),
    );
    expect(companyExportHtml).not.toContain('Optional Company Brand Colours');
    expect(companyExportHtml).not.toContain('Download Neutral Moodle ZIP');
    expect(companyExportHtml).not.toContain('Download Company-Branded ZIP');
    expect(companyExportHtml).toContain('Download Moodle ZIP');

    const companyAppHtml = renderToStaticMarkup(createElement(App, { edition: 'company' }));
    expect(companyAppHtml).toContain('RuleShift');
    expect(companyAppHtml).toContain('FP Simulator Updater');
    expect(companyAppHtml).toContain('keep your company branding');
  });

  it('renders the printable Trainer Guide panel with all 5 use cases and optional glossary', () => {
    const html = renderToStaticMarkup(
      createElement(TrainerGuidePanel, { onClose: () => {} }),
    );
    expect(html).toContain('Trainer Instruction Guide');
    expect(html).toContain('Print / Save as PDF');
    expect(html).toContain('Use Case 1');
    expect(html).toContain('Use Case 5');
    expect(html).toContain('Optional Glossary');
  });
});
