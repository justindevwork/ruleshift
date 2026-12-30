import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import rulesetFy2627Raw from '../src/data/ruleset.fy2026-27.json';
import rulesetFy2728MockRaw from '../fixtures/ruleset.fy2027-28.mock.json';
import { RulesetEditor } from '../src/components/RulesetEditor';
import { ScormExportPanel } from '../src/components/ScormExportPanel';
import {
  applyApprovedChanges,
  extractJsonObject,
  isTrustedGovAuUrl,
  parseAiUpdateInput,
  type StagedChangeRow,
} from '../src/domain/aiImportParser';
import { createInMemoryBrandCssStore } from '../src/domain/brandCss';
import {
  emitCartridgeDataJs,
  parseCartridgeDataJs,
  type CartridgeBundleV1,
} from '../src/domain/cartridgeBundle';
import { runDriftLinter } from '../src/domain/driftLinter';
import { ExportBlockedError } from '../src/domain/exportGuard';
import { resolveEditionConfig } from '../src/domain/editionConfig';
import type { SharedRulesetV1 } from '../src/domain/ruleset.schema';
import {
  exportVerifiedRulesetJson,
  parseSharedRulesetFile,
} from '../src/domain/rulesetTransfer';
import {
  patchScormPackage,
  validateScormZip,
} from '../src/domain/scormPatcher';
import {
  buildCleanBaseManifestXml,
  SCORM_EXPORT_TARGET_MAP,
} from '../src/domain/scormShellBuilder';
import { compileTemplate } from '../src/domain/tokenEngine';
import { compileWorkspace } from '../src/domain/workspaceCompiler';

const rulesetFy2627 = rulesetFy2627Raw as SharedRulesetV1;
const rulesetFy2728Mock = rulesetFy2728MockRaw as SharedRulesetV1;

function makeBundle(
  appId: 'papertrail' | 'plancheck',
  ruleset: SharedRulesetV1,
  scenarioKey: string,
  scenario: unknown,
  manifest: unknown,
): CartridgeBundleV1 {
  return {
    bundleVersion: 1,
    appId,
    rulesetId: ruleset.rulesetId,
    effectiveFy: ruleset.effectiveFy,
    generatedAtIso: '2026-10-22T00:00:00.000Z',
    ruleset,
    manifest,
    scenarios: { [scenarioKey]: scenario },
  };
}

describe('Phase 4 Pre-Mortem P0 & P1 Regression Suite', () => {
  it('P0-1: parseCartridgeDataJs preserves scenario prose containing ); without truncation', () => {
    const prose = 'Note: verify fee cap (see ATO s290-170); confirm before rollover.';
    const bundle = makeBundle(
      'papertrail',
      rulesetFy2627,
      'ticket-02',
      { id: 'ticket-02', note: prose, url: 'https://www.ato.gov.au/super-caps' },
      { tickets: [] },
    );
    const emitted = emitCartridgeDataJs(bundle);
    const parsed = parseCartridgeDataJs(emitted);
    expect((parsed.scenarios['ticket-02'] as { note: string }).note).toBe(prose);
    expect((parsed.scenarios['ticket-02'] as { url: string }).url).toBe(
      'https://www.ato.gov.au/super-caps',
    );
  });

  it('P0-2a: patchScormPackage handles hashed Vite entry scripts, CSS cascade order, and ./ href normalization', () => {
    const target = SCORM_EXPORT_TARGET_MAP['papertrail-ticket-02'];
    const manifestWithDotSlash = buildCleanBaseManifestXml(target)
      .replace('href="assets/index.css"', 'href="./assets/index-XyZ987.css"')
      .replace('href="assets/index.js"', 'href="./assets/index-AbC123.js"')
      .replace('href="index.html"', 'href="./index.html"');

    const baseZip = zipSync({
      'imsmanifest.xml': strToU8(manifestWithDotSlash),
      'index.html': strToU8(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <script type="module" crossorigin src="./assets/index-AbC123.js"></script>
    <link rel="stylesheet" crossorigin href="./assets/index-XyZ987.css" />
  </head>
  <body><div id="root"></div></body>
</html>`),
      'assets/index-XyZ987.css': strToU8(':root { --surface: #FFFFFF; }\n'),
      'assets/index-AbC123.js': strToU8(
        'const b = globalThis.__RULESHIFT_CARTRIDGE_BUNDLE__ || null; void b;\n',
      ),
    });

    const snap = compileWorkspace(rulesetFy2627);
    const art = snap.artifactMap['papertrail-ticket-02'];
    const patched = patchScormPackage({
      appId: 'papertrail',
      baseZipBytes: baseZip,
      bundle: makeBundle(
        'papertrail',
        rulesetFy2627,
        'ticket-02',
        art.compiled,
        snap.artifactMap['papertrail-manifest'].compiled,
      ),
      safetyReport: art.report,
    });
    expect(patched.report.canExport).toBe(true);
    expect(patched.report.redCount).toBe(0);

    const outHtml = strFromU8(unzipSync(patched.zipBytes)['index.html']);
    const bundleIdx = outHtml.indexOf('./cartridge-data.js');
    const appIdx = outHtml.indexOf('./assets/index-AbC123.js');
    const baseCssIdx = outHtml.indexOf('./assets/index-XyZ987.css');
    const overrideCssIdx = outHtml.indexOf('./theme-override.css');
    const headCloseIdx = outHtml.indexOf('</head>');

    expect(bundleIdx).toBeGreaterThan(-1);
    expect(bundleIdx).toBeLessThan(appIdx);
    expect(overrideCssIdx).toBeGreaterThan(baseCssIdx);
    expect(overrideCssIdx).toBeLessThan(headCloseIdx);

    // Reversed CSS order must fail validateScormZip
    const reversedZip = zipSync({
      ...unzipSync(patched.zipBytes),
      'index.html': strToU8(`<!doctype html>
<html lang="en">
  <head>
    <link rel="stylesheet" href="./theme-override.css" />
    <link rel="stylesheet" href="./assets/index-XyZ987.css" />
    <script src="./cartridge-data.js"></script>
    <script type="module" src="./assets/index-AbC123.js"></script>
  </head>
  <body></body>
</html>`),
    });
    const revReport = validateScormZip(reversedZip, {
      appId: 'papertrail',
      requireInjectedAssets: true,
    });
    expect(revReport.canExport).toBe(false);
    expect(revReport.findings.some((f) => f.code === 'SHELL_LOAD_ORDER_INVALID')).toBe(true);
  });

  it('P0-2b: patchScormPackage fails closed with RUNTIME_BUNDLE_HOOK_MISSING when base lacks runtime hook', () => {
    const target = SCORM_EXPORT_TARGET_MAP['papertrail-ticket-02'];
    const hooklessZip = zipSync({
      'imsmanifest.xml': strToU8(buildCleanBaseManifestXml(target)),
      'index.html': strToU8(`<!doctype html><html><head><link rel="stylesheet" href="./assets/index.css"/></head><body><script src="./assets/index.js"></script></body></html>`),
      'assets/index.css': strToU8(':root { --surface: #FFFFFF; }\n'),
      'assets/index.js': strToU8('console.log("no runtime hook here");\n'),
    });

    const snap = compileWorkspace(rulesetFy2627);
    const art = snap.artifactMap['papertrail-ticket-02'];
    let caught: unknown;
    try {
      patchScormPackage({
        appId: 'papertrail',
        baseZipBytes: hooklessZip,
        bundle: makeBundle(
          'papertrail',
          rulesetFy2627,
          'ticket-02',
          art.compiled,
          snap.artifactMap['papertrail-manifest'].compiled,
        ),
        safetyReport: art.report,
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(ExportBlockedError);
    expect(
      (caught as ExportBlockedError).report.findings.some(
        (f) => f.severity === 'RED' && f.code === 'RUNTIME_BUNDLE_HOOK_MISSING',
      ),
    ).toBe(true);
  });

  it('P0-2c: Zero-CDN scanner permits .gov.au data citations and doc comments but blocks active loaders', () => {
    const target = SCORM_EXPORT_TARGET_MAP['plancheck-case-01'];
    const baseClean = zipSync({
      'imsmanifest.xml': strToU8(buildCleanBaseManifestXml(target)),
      'index.html': strToU8(`<!doctype html><html><head><link rel="stylesheet" href="./assets/index.css"/></head><body><script src="./assets/index.js"></script></body></html>`),
      'assets/index.css': strToU8(':root { --surface: #FFFFFF; }\n'),
      'assets/index.js': strToU8(
        '/* docs: https://developer.mozilla.org/en-US/docs/Web */\nconst b = globalThis.__RULESHIFT_CARTRIDGE_BUNDLE__ || null; void b;\n',
      ),
    });

    const snap = compileWorkspace(rulesetFy2627);
    const art = snap.artifactMap['plancheck-case-01'];
    const patched = patchScormPackage({
      appId: 'plancheck',
      baseZipBytes: baseClean,
      bundle: makeBundle(
        'plancheck',
        rulesetFy2627,
        'case-01',
        { citation: 'https://www.ato.gov.au/tax-rates-and-codes/super-caps' },
        snap.artifactMap['plancheck-manifest'].compiled,
      ),
      safetyReport: art.report,
    });
    expect(patched.report.redCount).toBe(0);

    // Active loaders must still fail RED
    const loaderSamples = [
      { file: 'index.html', body: '<script src="https://example.com/app.js"></script>' },
      { file: 'assets/index.css', body: '@import url("https://example.com/style.css");' },
      { file: 'assets/index.css', body: 'body { background: url(https://example.com/bg.png); }' },
      { file: 'assets/index.js', body: 'fetch("https://example.com/data.json");' },
      { file: 'assets/index.js', body: 'const cdn = "unpkg.com/pkg";' },
      { file: 'index.html', body: '<link rel="stylesheet" href="//example.com/a.css" />' },
    ];
    for (const sample of loaderSamples) {
      const files = unzipSync(patched.zipBytes);
      files[sample.file] = strToU8(sample.body);
      const report = validateScormZip(zipSync(files), { appId: 'plancheck' });
      expect(report.canExport, sample.body).toBe(false);
      expect(
        report.findings.some((f) => f.severity === 'RED' && f.code === 'EXTERNAL_CDN_DETECTED'),
        sample.body,
      ).toBe(true);
    }
  });

  it('P0-2d: patchScormPackage auto-strips legacy <adlcp:masteryscore> with AMBER warning while post-check keeps RED', () => {
    const target = SCORM_EXPORT_TARGET_MAP['plancheck-case-01'];
    const legacyManifest = buildCleanBaseManifestXml(target).replace(
      '</title>',
      '</title>\n        <adlcp:masteryscore>80</adlcp:masteryscore>',
    );
    const legacyZip = zipSync({
      'imsmanifest.xml': strToU8(legacyManifest),
      'index.html': strToU8(`<!doctype html><html><head><link rel="stylesheet" href="./assets/index.css"/></head><body><script src="./assets/index.js"></script></body></html>`),
      'assets/index.css': strToU8(':root { --surface: #FFFFFF; }\n'),
      'assets/index.js': strToU8(
        'const b = globalThis.__RULESHIFT_CARTRIDGE_BUNDLE__ || null; void b;\n',
      ),
    });

    // Direct validation on legacy input must still report RED MASTERYSCORE_FORBIDDEN
    const preStrict = validateScormZip(legacyZip, { appId: 'plancheck' });
    expect(preStrict.canExport).toBe(false);
    expect(preStrict.findings.some((f) => f.code === 'MASTERYSCORE_FORBIDDEN')).toBe(true);

    const snap = compileWorkspace(rulesetFy2627);
    const art = snap.artifactMap['plancheck-case-01'];
    const patched = patchScormPackage({
      appId: 'plancheck',
      baseZipBytes: legacyZip,
      bundle: makeBundle(
        'plancheck',
        rulesetFy2627,
        'case-01',
        art.compiled,
        snap.artifactMap['plancheck-manifest'].compiled,
      ),
      safetyReport: art.report,
    });
    expect(patched.report.canExport).toBe(true);
    expect(patched.report.status).toBe('AMBER');
    expect(
      patched.report.findings.some(
        (f) => f.severity === 'AMBER' && f.code === 'LEGACY_MASTERYSCORE_STRIPPED',
      ),
    ).toBe(true);

    const outXml = strFromU8(unzipSync(patched.zipBytes)['imsmanifest.xml']);
    expect(outXml).not.toContain('masteryscore');
  });

  it('P1-3a: exact span masking stops short tokens from hiding stray FY/dates, detects AU slash-dates, and formats non-AUD numeric bindings', () => {
    const tpl = {
      shortTokenField: 'WO-{{date:fy_start|yy}}08 stray FY2025–26 and 19/04/2026',
      dob: '19/04/1978',
      pctTarget: 0,
      pctProse: 'Threshold is 12% p.a.',
      $numericBindings: [
        {
          path: 'pctTarget',
          expr: 'rates:sgRatePct',
          format: 'pct',
          pairedProsePaths: ['pctProse'],
        },
      ],
    };
    const res = compileTemplate<typeof tpl>(tpl, rulesetFy2627);
    const report = runDriftLinter(res.compiled, rulesetFy2627, {
      appId: 'papertrail',
      appliedNumericBindings: res.appliedNumericBindings,
      outputSpansByPath: res.outputSpansByPath,
      tokenOutputsByPath: res.tokenOutputsByPath,
      literalOutputsByPath: res.literalOutputsByPath,
      compileDiagnostics: res.diagnostics,
    });
    expect(
      report.findings.some(
        (f) => f.code === 'STRAY_FY_REFERENCE' && f.jsonPath === 'shortTokenField',
      ),
    ).toBe(true);
    expect(
      report.findings.some(
        (f) =>
          f.code === 'STRAY_DATE_REFERENCE' &&
          f.jsonPath === 'shortTokenField' &&
          f.details?.found === '19/04/2026',
      ),
    ).toBe(true);
    expect(report.findings.some((f) => f.jsonPath === 'dob')).toBe(false);
    expect(report.findings.some((f) => f.code === 'PROSE_SCORING_MISMATCH')).toBe(false);

    // Broadened Ticket 02 stale sentinel check triggers when legacyBalanceAud changes
    const rsBal = structuredClone(rulesetFy2627);
    rsBal.practicePolicy.papertrail.ticket02.legacyBalanceAud = 160000;
    const staleT2 = {
      id: 'ticket-02',
      evidence: {
        tab1WorkOrder: {
          opsPolicyCard: { rules: [{}, { ruleText: 'Retain $6,000.' }] },
          crmSnapshot: { accountsTable: { rows: [['Vista', 'Exit', '$142,000']] } },
        },
        tab2ComplianceFile: {
          documents: [{}, {}, { fields: [{}, {}, { value: '$142,000' }, { value: '$6,000' }] }],
        },
      },
      stages: {
        stage2: {
          configFields: [{}, { debriefExplanation: 'ok' }, { helperText: 'ok', debriefExplanation: 'ok' }],
          sequenceSteps: [{ label: 'ok' }],
          sequenceDebrief: 'ok',
        },
        stage3: { modelEscalationNote: 'ok' },
      },
    };
    const staleReport = runDriftLinter(staleT2, rsBal, { appId: 'papertrail' });
    expect(
      staleReport.findings.some(
        (f) =>
          f.code === 'PROSE_SCORING_MISMATCH' &&
          f.jsonPath === 'evidence.tab1WorkOrder.crmSnapshot.accountsTable.rows[0][2]',
      ),
    ).toBe(true);
  });

  it('P1-3b: Case 01/02 sign-flip guards are RED, tax bracket resolves dynamically, and Ticket 07 multiplier enforces (0, 5] & AMBER != 1.25', () => {
    // Case 01 excess CC <= 0 and max sal sac <= 0 => RED
    const highCc = structuredClone(rulesetFy2627);
    highCc.atoStatutory.concessionalCapAud = 40000;
    const highCcSnap = compileWorkspace(highCc);
    expect(
      highCcSnap.artifactMap['plancheck-case-01'].report.findings.some(
        (f) => f.severity === 'RED' && f.code === 'CALC_EXCESS_CC_NON_POSITIVE',
      ),
    ).toBe(true);

    const tinyCc = structuredClone(rulesetFy2627);
    tinyCc.atoStatutory.concessionalCapAud = 15000;
    const tinyCcSnap = compileWorkspace(tinyCc);
    expect(
      tinyCcSnap.artifactMap['plancheck-case-01'].report.findings.some(
        (f) => f.severity === 'RED' && f.code === 'CALC_MAX_SAL_SAC_NON_POSITIVE',
      ),
    ).toBe(true);

    // Dynamic bracket crossing warning (FY2027–28 mock: 150000 - 17000 = 133000 < 135001)
    const fy2728Snap = compileWorkspace(rulesetFy2728Mock);
    expect(
      fy2728Snap.artifactMap['plancheck-case-01'].report.findings.some(
        (f) => f.severity === 'AMBER' && f.code === 'CALC_TAX_BRACKET_CROSSED',
      ),
    ).toBe(true);

    // Case 02 remaining NCC < 0 and excess NCC <= 0 => RED
    const lowBf = structuredClone(rulesetFy2627);
    lowBf.atoStatutory.priorBringForwardReference.locked3YrCapAud = 100000;
    expect(
      compileWorkspace(lowBf).artifactMap['plancheck-case-02'].report.findings.some(
        (f) => f.severity === 'RED' && f.code === 'CALC_REMAINING_NCC_NEGATIVE',
      ),
    ).toBe(true);

    const hugeBf = structuredClone(rulesetFy2627);
    hugeBf.atoStatutory.priorBringForwardReference.locked3YrCapAud = 500000;
    expect(
      compileWorkspace(hugeBf).artifactMap['plancheck-case-02'].report.findings.some(
        (f) => f.severity === 'RED' && f.code === 'CALC_EXCESS_NCC_NON_POSITIVE',
      ),
    ).toBe(true);

    // Ticket 07 multiplier: 125 => RED, 1.3 => AMBER
    const hugeMult = structuredClone(rulesetFy2627);
    hugeMult.atoStatutory.investmentBond125PctRuleCapMultiplier = 125;
    const hugeMultReport = compileWorkspace(hugeMult).artifactMap['papertrail-ticket-07'].report;
    expect(hugeMultReport.canExport).toBe(false);
    expect(
      hugeMultReport.findings.some(
        (f) => f.severity === 'RED' && f.code === 'MATH_INVALID_BOND_MULTIPLIER',
      ),
    ).toBe(true);

    const nonStdMult = structuredClone(rulesetFy2627);
    nonStdMult.atoStatutory.investmentBond125PctRuleCapMultiplier = 1.3;
    const nonStdReport = compileWorkspace(nonStdMult).artifactMap['papertrail-ticket-07'].report;
    expect(nonStdReport.canExport).toBe(true);
    expect(
      nonStdReport.findings.some(
        (f) => f.severity === 'AMBER' && f.code === 'NON_STANDARD_BOND_MULTIPLIER',
      ),
    ).toBe(true);
  });

  it('P1-4: AI Assist defaults all rows unticked, rejects bare/placeholder URLs, parses multi-fenced JSON with // comments, and guards applyApprovedChanges', () => {
    expect(isTrustedGovAuUrl('https://www.ato.gov.au/').trusted).toBe(false);
    expect(isTrustedGovAuUrl('https://www.ato.gov.au/super\u2026').trusted).toBe(false);
    expect(isTrustedGovAuUrl('https://www.ato.gov.au/[page]').trusted).toBe(false);
    expect(isTrustedGovAuUrl('https://www.ato.gov.au/<slug>').trusted).toBe(false);

    const multiFence = `First example:
\`\`\`json
{ "hello": "world" }
\`\`\`
Actual payload:
\`\`\`json
{
  // comment explaining cap
  "format": "ruleshift_ai_update_v1",
  "changes": [
    {
      "field": "effectiveFy",
      "proposedValue": "FY2027–28",
      "status": "legislated"
    },
    {
      "field": "atoStatutory.concessionalCapAud",
      "proposedValue": 35000,
      "sourceUrl": "https://www.ato.gov.au/tax-rates-and-codes/key-superannuation-rates-and-thresholds",
      "status": "legislated"
    }
  ]
}
\`\`\``;
    const extracted = extractJsonObject(multiFence);
    expect(extracted.ok).toBe(true);
    const review = parseAiUpdateInput(multiFence, rulesetFy2627, 'ato_july');
    expect(review.ok).toBe(true);
    expect(review.rows.every((r) => r.approved === false)).toBe(true);

    // effectiveFy misaligned with fyStartDate => blocked
    const fyRow = review.rows.find((r) => r.field === 'effectiveFy');
    expect(fyRow?.blocked).toBe(true);

    // NCC != 4x CC => AMBER warning (not blocked)
    const ccRow = review.rows.find((r) => r.field === 'atoStatutory.concessionalCapAud');
    expect(ccRow?.blocked).toBe(false);
    expect(ccRow?.warnings.some((w) => w.includes('4×'))).toBe(true);

    // applyApprovedChanges ignores prototype pollution rows and re-validates cross-field invariants
    const maliciousRow: StagedChangeRow = {
      field: '__proto__.polluted',
      label: 'Bad',
      kind: 'string',
      currentValue: '',
      proposedValue: 'yes',
      currentDisplay: '',
      proposedDisplay: 'yes',
      sourceUrl: null,
      sourceDomain: null,
      hasTrustedSource: false,
      status: 'legislated',
      note: null,
      warnings: [],
      blocked: false,
      approved: true,
    };
    const afterMalicious = applyApprovedChanges(rulesetFy2627, [maliciousRow]);
    expect(({} as { polluted?: string }).polluted).toBeUndefined();
    expect(afterMalicious.rulesetId).toBe(rulesetFy2627.rulesetId);

    const badInvariantRows: StagedChangeRow[] = [
      {
        ...maliciousRow,
        field: 'servicesAustralia.homeownerCouple.assetsFullThresholdAud',
        kind: 'aud',
        proposedValue: 1_500_000,
      },
    ];
    expect(() => applyApprovedChanges(rulesetFy2627, badInvariantRows)).toThrow();
  });

  it('P1-5: rulesetTransfer warns on synthetic fixtures and older FY, and blocks FY-date mismatches & invalid schemas', () => {
    const mockJson = exportVerifiedRulesetJson(rulesetFy2728Mock).json;
    const mockRes = parseSharedRulesetFile(mockJson, rulesetFy2627);
    expect(mockRes.ok).toBe(true);
    expect(mockRes.warnings.some((w) => w.includes('Synthetic sample fixture'))).toBe(true);

    const olderRes = parseSharedRulesetFile(
      exportVerifiedRulesetJson(rulesetFy2627).json,
      rulesetFy2728Mock,
    );
    expect(olderRes.ok).toBe(true);
    expect(olderRes.warnings.some((w) => w.includes('earlier than your current active ruleset'))).toBe(
      true,
    );

    const badDates = structuredClone(rulesetFy2627);
    badDates.fyStartDate = '2027-07-01';
    const badDateRes = parseSharedRulesetFile(JSON.stringify(badDates), rulesetFy2627);
    expect(badDateRes.ok).toBe(false);
    expect(badDateRes.error).toContain('do not align');

    const badSynth = { ...structuredClone(rulesetFy2627), isSyntheticTestFixture: 'no' };
    expect(parseSharedRulesetFile(JSON.stringify(badSynth), rulesetFy2627).ok).toBe(false);

    const badId = { ...structuredClone(rulesetFy2627), rulesetId: '   ' };
    expect(parseSharedRulesetFile(JSON.stringify(badId), rulesetFy2627).ok).toBe(false);
  });

  it('P1-6: RulesetEditor makes Ticket 03 cash reserve read-only and ScormExportPanel gates PlanCheck Case 02 behind acknowledgement', () => {
    const editorHtml = renderToStaticMarkup(
      createElement(RulesetEditor, {
        ruleset: rulesetFy2627,
        developerMode: false,
        onChange: () => {},
      }),
    );
    expect(editorHtml).toContain('id="rs-t3-cash"');
    expect(editorHtml).toContain('readonly=""');

    const snap = compileWorkspace(rulesetFy2627);
    const exportHtml = renderToStaticMarkup(
      createElement(ScormExportPanel, {
        workspace: snap,
        ruleset: rulesetFy2627,
        brandStore: createInMemoryBrandCssStore(),
        developerMode: false,
        editionConfig: resolveEditionConfig('portfolio', null),
        initialTarget: 'plancheck-case-02',
      }),
    );
    expect(exportHtml).toContain('id="ack-complex-modelling"');
    expect(exportHtml).toContain('Complex Modelling Review Required Before Exporting PlanCheck');
    expect(exportHtml).toMatch(/disabled=""[^>]*>[\s\S]*Download Neutral Moodle ZIP/);
  });
});
