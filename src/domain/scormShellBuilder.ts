import { strToU8, zipSync } from 'fflate';
import type { RuleShiftAppId } from './ruleset.schema';

export interface BaseShellSpec {
  manifestId: string;
  orgId: string;
  itemId: string;
  title: string;
  parameters?: string;
}

export type ScormExportTargetId =
  | 'papertrail-ticket-01'
  | 'papertrail-ticket-02'
  | 'papertrail-ticket-03'
  | 'papertrail-ticket-04'
  | 'papertrail-ticket-05'
  | 'papertrail-ticket-06'
  | 'papertrail-ticket-07'
  | 'plancheck-case-01'
  | 'plancheck-case-02';

export interface ScormTargetDescriptor extends BaseShellSpec {
  id: ScormExportTargetId;
  appId: RuleShiftAppId;
  scenarioKey: string;
  shortLabel: string;
  fileSlug: string;
}

export const SCORM_EXPORT_TARGETS: readonly ScormTargetDescriptor[] = [
  {
    id: 'papertrail-ticket-01',
    appId: 'papertrail',
    scenarioKey: 'ticket-01',
    shortLabel: 'Ticket 01 — New Client File Check (Before Advice Starts)',
    fileSlug: 'papertrail-ticket-01',
    manifestId: 'AU_FP_ADMIN_WB_V1_TICKET_01',
    orgId: 'ORG_AU_FP_ADMIN_WB_V1_TICKET_01',
    itemId: 'ITEM_AU_FP_ADMIN_WB_V1_TICKET_01',
    title: 'Level 1 Foundational — New Client File Check (Before Advice Starts)',
  },
  {
    id: 'papertrail-ticket-02',
    appId: 'papertrail',
    scenarioKey: 'ticket-02',
    shortLabel: 'Ticket 02 — Super Rollover, Insurance & NOI',
    fileSlug: 'papertrail-ticket-02',
    manifestId: 'AU_FP_ADMIN_WB_V1_TICKET_02',
    orgId: 'ORG_AU_FP_ADMIN_WB_V1_TICKET_02',
    itemId: 'ITEM_AU_FP_ADMIN_WB_V1_TICKET_02',
    title: 'Level 2 Intermediate — Super Rollover, Insurance Replacement & Tax Deduction Notice',
  },
  {
    id: 'papertrail-ticket-03',
    appId: 'papertrail',
    scenarioKey: 'ticket-03',
    shortLabel: 'Ticket 03 — Investment Wrap, Ongoing Fees & Client Email',
    fileSlug: 'papertrail-ticket-03',
    manifestId: 'AU_FP_ADMIN_WB_V1_TICKET_03',
    orgId: 'ORG_AU_FP_ADMIN_WB_V1_TICKET_03',
    itemId: 'ITEM_AU_FP_ADMIN_WB_V1_TICKET_03',
    title: 'Level 3 Advanced — Investment Account Setup, Ongoing Fees & Direct Client Email',
  },
  {
    id: 'papertrail-ticket-04',
    appId: 'papertrail',
    scenarioKey: 'ticket-04',
    shortLabel: 'Ticket 04 — Document Filing & Wrong-Client Privacy Quarantine',
    fileSlug: 'papertrail-ticket-04',
    manifestId: 'AU_FP_ADMIN_WB_V2_TICKET_04',
    orgId: 'ORG_AU_FP_ADMIN_WB_V2_TICKET_04',
    itemId: 'ITEM_AU_FP_ADMIN_WB_V2_TICKET_04',
    title: 'Level 1 Foundational — Document Filing, Naming Hygiene & Wrong-Client PII Quarantine',
  },
  {
    id: 'papertrail-ticket-05',
    appId: 'papertrail',
    scenarioKey: 'ticket-05',
    shortLabel: 'Ticket 05 — Pre-Advice Product Research & Data Pack Prep',
    fileSlug: 'papertrail-ticket-05',
    manifestId: 'AU_FP_ADMIN_WB_V2_TICKET_05',
    orgId: 'ORG_AU_FP_ADMIN_WB_V2_TICKET_05',
    itemId: 'ITEM_AU_FP_ADMIN_WB_V2_TICKET_05',
    title: 'Level 2 Intermediate — Pre-Advice Product Research & Data Pack Prep',
  },
  {
    id: 'papertrail-ticket-06',
    appId: 'papertrail',
    scenarioKey: 'ticket-06',
    shortLabel: 'Ticket 06 — Investment & Retail Insurance Application QA',
    fileSlug: 'papertrail-ticket-06',
    manifestId: 'AU_FP_ADMIN_WB_V2_TICKET_06',
    orgId: 'ORG_AU_FP_ADMIN_WB_V2_TICKET_06',
    itemId: 'ITEM_AU_FP_ADMIN_WB_V2_TICKET_06',
    title: 'Level 2 Intermediate — Investment & Retail Insurance Application QA',
  },
  {
    id: 'papertrail-ticket-07',
    appId: 'papertrail',
    scenarioKey: 'ticket-07',
    shortLabel: 'Ticket 07 — Off-Market ASX Transfer & Investment Bond Top-Up',
    fileSlug: 'papertrail-ticket-07',
    manifestId: 'AU_FP_ADMIN_WB_V2_TICKET_07',
    orgId: 'ORG_AU_FP_ADMIN_WB_V2_TICKET_07',
    itemId: 'ITEM_AU_FP_ADMIN_WB_V2_TICKET_07',
    title: 'Level 3 Advanced — Specialist Lodgments (Off-Market ASX Transfer & Investment Bond Top-Up)',
  },
  {
    id: 'plancheck-case-01',
    appId: 'plancheck',
    scenarioKey: 'case-01',
    shortLabel: 'Case 01 — Mid-Career Accumulators',
    fileSlug: 'plancheck-case-01',
    manifestId: 'AU_PARAPLANNING_PREVET_QA_CASE_01_V1',
    orgId: 'ORG_PREVET_QA_CASE_01',
    itemId: 'ITEM_CASE_01',
    title: 'Level 1 Foundational — Mid-Career Accumulators (Daniel & Priya Mercer)',
    parameters: '?scenario=case-01',
  },
  {
    id: 'plancheck-case-02',
    appId: 'plancheck',
    scenarioKey: 'case-02',
    shortLabel: 'Case 02 — Pre-Retirement & Age Pension Transition',
    fileSlug: 'plancheck-case-02',
    manifestId: 'AU_PARAPLANNING_PREVET_QA_CASE_02_V1',
    orgId: 'ORG_PREVET_QA_CASE_02',
    itemId: 'ITEM_CASE_02',
    title: 'Level 2 Intermediate — Pre-Retirement & Age Pension Transition (Alex & Sam Mercer)',
    parameters: '?scenario=case-02',
  },
];

export const SCORM_EXPORT_TARGET_MAP: Record<ScormExportTargetId, ScormTargetDescriptor> =
  Object.fromEntries(SCORM_EXPORT_TARGETS.map((t) => [t.id, t])) as Record<
    ScormExportTargetId,
    ScormTargetDescriptor
  >;

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export function buildCleanBaseManifestXml(spec: BaseShellSpec): string {
  const paramAttr = spec.parameters ? ` parameters="${escapeXml(spec.parameters)}"` : '';
  const escapedTitle = escapeXml(spec.title);
  return `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${escapeXml(spec.manifestId)}" version="1.0.0"
          xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
          xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
          xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
          xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd
                              http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="${escapeXml(spec.orgId)}">
    <organization identifier="${escapeXml(spec.orgId)}">
      <title>${escapedTitle}</title>
      <item identifier="${escapeXml(spec.itemId)}" identifierref="RES_APP"${paramAttr}>
        <title>${escapedTitle}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES_APP" type="webcontent" adlcp:scormtype="sco" href="index.html">
      <file href="assets/index.css"/>
      <file href="assets/index.js"/>
      <file href="index.html"/>
    </resource>
  </resources>
</manifest>
`;
}

export function buildCleanShellZip(spec: BaseShellSpec): Uint8Array {
  const escapedTitle = escapeXml(spec.title);
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapedTitle}</title>
    <link rel="stylesheet" href="./assets/index.css" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="./assets/index.js"></script>
  </body>
</html>
`;
  return zipSync({
    'imsmanifest.xml': strToU8(buildCleanBaseManifestXml(spec)),
    'index.html': strToU8(html),
    'assets/index.css': strToU8(':root { --surface: #FFFFFF; }\n'),
    'assets/index.js': strToU8(
      'const bundle = globalThis.__RULESHIFT_CARTRIDGE_BUNDLE__ || null; void bundle;\n',
    ),
  });
}

export function buildBaseShellZipForTarget(targetId: ScormExportTargetId): Uint8Array {
  return buildCleanShellZip(SCORM_EXPORT_TARGET_MAP[targetId]);
}

export function buildPaperTrailTicket02BaseShellZip(): Uint8Array {
  return buildBaseShellZipForTarget('papertrail-ticket-02');
}

export function buildPlanCheckCase01BaseShellZip(): Uint8Array {
  return buildBaseShellZipForTarget('plancheck-case-01');
}
