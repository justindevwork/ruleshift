import { strToU8, zipSync } from 'fflate';
import {
  buildPaperTrailTicket02BaseShellZip as buildCleanPaperTrailShell,
  buildPlanCheckCase01BaseShellZip as buildCleanPlanCheckShell,
} from '../../src/domain/scormShellBuilder';

export interface ScormShellOverrides {
  mutateItemId?: string;
  injectMasteryScore?: number;
  camelCaseScormType?: boolean;
  injectExternalCdn?: string;
  injectTier2Sentinel?: string;
}

function buildAdversarialManifest(opts: {
  manifestId: string;
  orgId: string;
  itemId: string;
  title: string;
  parameters?: string;
  overrides: ScormShellOverrides;
}): string {
  const itemId = opts.overrides.mutateItemId ?? opts.itemId;
  const scormTypeAttr = opts.overrides.camelCaseScormType
    ? 'adlcp:scormType="sco"'
    : 'adlcp:scormtype="sco"';
  const paramAttr = opts.parameters ? ` parameters="${opts.parameters}"` : '';
  const masteryTag =
    opts.overrides.injectMasteryScore !== undefined
      ? `\n        <adlcp:masteryscore>${opts.overrides.injectMasteryScore}</adlcp:masteryscore>`
      : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${opts.manifestId}" version="1.0.0"
          xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
          xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
          xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
          xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd
                              http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="${opts.orgId}">
    <organization identifier="${opts.orgId}">
      <title>${opts.title}</title>
      <item identifier="${itemId}" identifierref="RES_APP"${paramAttr}>
        <title>${opts.title}</title>${masteryTag}
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES_APP" type="webcontent" ${scormTypeAttr} href="index.html">
      <file href="assets/index.css"/>
      <file href="assets/index.js"/>
      <file href="index.html"/>
    </resource>
  </resources>
</manifest>
`;
}

function buildAdversarialHtml(title: string, overrides: ScormShellOverrides): string {
  const cdnTag = overrides.injectExternalCdn
    ? `\n    <link rel="stylesheet" href="${overrides.injectExternalCdn}" />`
    : '';
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>${cdnTag}
    <link rel="stylesheet" href="./assets/index.css" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="./assets/index.js"></script>
  </body>
</html>
`;
}

function buildAdversarialJs(overrides: ScormShellOverrides): string {
  const sentinelNote = overrides.injectTier2Sentinel
    ? `\nconst __leaked = "${overrides.injectTier2Sentinel}"; void __leaked;`
    : '';
  return `const bundle = globalThis.__RULESHIFT_CARTRIDGE_BUNDLE__ || null; void bundle;${sentinelNote}\n`;
}

export function buildPaperTrailTicket02BaseShellZip(
  overrides?: ScormShellOverrides,
): Uint8Array {
  if (!overrides) return buildCleanPaperTrailShell();
  const title = 'Level 2 Intermediate — Super Rollover, Insurance Replacement & Tax Deduction Notice';
  return zipSync({
    'imsmanifest.xml': strToU8(
      buildAdversarialManifest({
        manifestId: 'AU_FP_ADMIN_WB_V1_TICKET_02',
        orgId: 'ORG_AU_FP_ADMIN_WB_V1_TICKET_02',
        itemId: 'ITEM_AU_FP_ADMIN_WB_V1_TICKET_02',
        title,
        overrides,
      }),
    ),
    'index.html': strToU8(buildAdversarialHtml(title, overrides)),
    'assets/index.css': strToU8(':root { --surface: #FFFFFF; }\n'),
    'assets/index.js': strToU8(buildAdversarialJs(overrides)),
  });
}

export function buildPlanCheckCase01BaseShellZip(
  overrides?: ScormShellOverrides,
): Uint8Array {
  if (!overrides) return buildCleanPlanCheckShell();
  const title = 'Level 1 Foundational — Mid-Career Accumulators (Daniel & Priya Mercer)';
  return zipSync({
    'imsmanifest.xml': strToU8(
      buildAdversarialManifest({
        manifestId: 'AU_PARAPLANNING_PREVET_QA_CASE_01_V1',
        orgId: 'ORG_PREVET_QA_CASE_01',
        itemId: 'ITEM_CASE_01',
        title,
        parameters: '?scenario=case-01',
        overrides,
      }),
    ),
    'index.html': strToU8(buildAdversarialHtml(title, overrides)),
    'assets/index.css': strToU8(':root { --surface: #FFFFFF; }\n'),
    'assets/index.js': strToU8(buildAdversarialJs(overrides)),
  });
}
