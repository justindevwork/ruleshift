import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import {
  NEUTRAL_THEME_OVERRIDE_CSS,
  PORTFOLIO_BRAND_HEXES,
  PORTFOLIO_BRAND_HEX_REGEXES,
  validateBrandCss,
} from './brandCss';
import { emitCartridgeDataJs, type CartridgeBundleV1 } from './cartridgeBundle';
import { buildSafetyReport, type SafetyFinding, type SafetyReport } from './driftLinter';
import { ExportBlockedError } from './exportGuard';
import type { RuleShiftAppId } from './ruleset.schema';

export const PAPERTRAIL_TIER2_SENTINELS = [
  'pf-2turn-01',
  'fp_admin_wb_v2_pf_',
  'ReviewerPeek',
  'Load Sample Progress',
  'CompetencyDashboard',
] as const;

const IGNORED_MANIFEST_FILES = new Set(['imsmanifest.xml', '.DS_Store', 'Thumbs.db']);
const TEXT_EXTS = new Set(['.html', '.js', '.css', '.json']);
const BRAND_SCAN_EXTS = new Set(['.html', '.js', '.css']);

const CDN_DOMAIN_RE = /(?:fonts\.googleapis|fonts\.gstatic|unpkg\.com|jsdelivr|cdnjs\.cloudflare)/gi;
const ACTIVE_EXTERNAL_LOADER_PATTERNS = [
  /<script\b[^>]*\bsrc\s*=\s*["']?(?:https?:\/\/|\/\/)[^\s"'<>]+/gi,
  /<link\b[^>]*\bhref\s*=\s*["']?(?:https?:\/\/|\/\/)[^\s"'<>]+/gi,
  /@import\s+(?:url\(\s*)?["']?(?:https?:\/\/|\/\/)[^"';)\s]+/gi,
  /url\(\s*["']?(?:https?:\/\/|\/\/)[^"')]+/gi,
  /\bfetch\s*\(\s*["'`](?:https?:\/\/|\/\/)[^"'`]+/gi,
  /\b(?:import|importScripts)\s*\(\s*["'`](?:https?:\/\/|\/\/)[^"'`]+/gi,
] as const;
const PROTOCOL_RELATIVE_ATTR_RE =
  /(?:src|href)\s*=\s*["']\/\/[^\s"'<>]+|url\(\s*["']?\/\/[^\s"')]+|@import\s+(?:url\(\s*)?["']\/\/[^\s"';)]+/gi;
const MASTERYSCORE_TAG_RE =
  /[ \t]*<adlcp:masteryscore\b[^>]*>[\s\S]*?<\/adlcp:masteryscore>[ \t]*\r?\n?|[ \t]*<adlcp:masteryscore\b[^>]*\/>[ \t]*\r?\n?/gi;
const RUNTIME_BUNDLE_HOOK = '__RULESHIFT_CARTRIDGE_BUNDLE__';
const VITE_ENTRY_SCRIPT_RE = /<script\b[^>]*\bsrc=["']\.\/assets\/[^"']+\.js["'][^>]*><\/script>/i;
const THEME_OVERRIDE_LINK_RE = /<link\b[^>]*\bhref=["']\.\/theme-override\.css["'][^>]*\/?>/i;
const CARTRIDGE_SCRIPT_RE = /<script\b[^>]*\bsrc=["']\.\/cartridge-data\.js["'][^>]*><\/script>/i;

function normalizeManifestHref(href: string): string {
  return href.trim().replace(/^(?:\.\/)+/, '');
}

export interface ScormManifestIds {
  manifestId: string | null;
  organizationId: string | null;
  itemIds: string[];
}

export interface ParsedScormManifest extends ScormManifestIds {
  hasMasteryScore: boolean;
  hasLowercaseScormType: boolean;
  hasCamelCaseScormType: boolean;
  fileHrefs: string[];
}

export interface ScormValidationOptions {
  appId: RuleShiftAppId;
  expectedIds?: Partial<{
    manifestId: string;
    organizationId: string;
    itemId: string;
    itemIds: string[];
  }>;
  requireInjectedAssets?: boolean;
  brandMode?: 'branded' | 'neutral';
  allowLegacyMasteryScoreOnInput?: boolean;
}

export interface PatchScormInput {
  appId: RuleShiftAppId;
  baseZipBytes: Uint8Array;
  bundle: CartridgeBundleV1;
  safetyReport: SafetyReport;
  brandCss?: string | null;
  expectedIds?: ScormValidationOptions['expectedIds'];
}

export interface PatchScormResult {
  zipBytes: Uint8Array;
  report: SafetyReport;
  manifestIds: {
    manifestId: string;
    organizationId: string;
    itemId: string;
  };
  fileList: string[];
}

function getFileExtension(path: string): string {
  const idx = path.lastIndexOf('.');
  return idx === -1 ? '' : path.slice(idx).toLowerCase();
}

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function unescapeXml(value: string): string {
  return value
    .replaceAll('&apos;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&gt;', '>')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&');
}

export function parseScormManifest(xml: string): ParsedScormManifest {
  const manifestMatch = /<manifest\b[^>]*\bidentifier="([^"]+)"/i.exec(xml);
  const orgMatch = /<organization\b[^>]*\bidentifier="([^"]+)"/i.exec(xml);
  const itemIds = [...xml.matchAll(/<item\b[^>]*\bidentifier="([^"]+)"/gi)].map((m) => m[1]);
  const fileHrefs = [...xml.matchAll(/<file\b[^>]*\bhref="([^"]+)"\s*\/?>/gi)].map((m) =>
    unescapeXml(m[1]),
  );

  const hasMasteryScore = /<adlcp:masteryscore\b/i.test(xml);
  const hasLowercaseScormType = /adlcp:scormtype="sco"/.test(xml);
  const hasCamelCaseScormType = /adlcp:scormType\s*=/.test(xml) || /\bscormType\s*=/.test(xml);

  return {
    manifestId: manifestMatch?.[1] ?? null,
    organizationId: orgMatch?.[1] ?? null,
    itemIds,
    hasMasteryScore,
    hasLowercaseScormType,
    hasCamelCaseScormType,
    fileHrefs,
  };
}

function ensureManifestFileEntries(xml: string, requiredHrefs: string[]): string {
  const parsed = parseScormManifest(xml);
  const existing = new Set(parsed.fileHrefs.map(normalizeManifestHref));
  const toInsert = requiredHrefs.filter((href) => !existing.has(normalizeManifestHref(href)));
  if (toInsert.length === 0) {
    return xml;
  }
  const closingIdx = xml.lastIndexOf('</resource>');
  if (closingIdx === -1) {
    throw new Error('imsmanifest.xml is missing closing </resource> tag.');
  }
  const tags = toInsert.map((href) => `      <file href="${escapeXml(href)}"/>\n`).join('');
  return `${xml.slice(0, closingIdx)}${tags}${xml.slice(closingIdx)}`;
}

function patchIndexHtml(html: string): string {
  // Strip any previously injected RuleShift override/bundle tags for idempotency
  let cleaned = html
    .replace(/\s*<link\b[^>]*href=["']\.\/theme-override\.css["'][^>]*\/?>/gi, '')
    .replace(/\s*<script\b[^>]*src=["']\.\/cartridge-data\.js["'][^>]*><\/script>/gi, '');

  const cssTag = '<link rel="stylesheet" href="./theme-override.css" />';
  const jsTag = '<script src="./cartridge-data.js"></script>';

  // 1. Inject theme-override.css immediately before </head> so it follows all base stylesheets
  const headCloseRe = /<\/head>/i;
  if (headCloseRe.test(cleaned)) {
    cleaned = cleaned.replace(headCloseRe, `  ${cssTag}\n  </head>`);
  } else {
    cleaned = `${cleaned}\n${cssTag}\n`;
  }

  // 2. Inject cartridge-data.js immediately before the first Vite entry script (hashed or unhashed)
  if (VITE_ENTRY_SCRIPT_RE.test(cleaned)) {
    return cleaned.replace(VITE_ENTRY_SCRIPT_RE, (match) => `${jsTag}\n    ${match}`);
  }

  const bodyCloseRe = /<\/body>/i;
  if (bodyCloseRe.test(cleaned)) {
    return cleaned.replace(bodyCloseRe, `  ${jsTag}\n  </body>`);
  }

  return `${cleaned}\n${jsTag}\n`;
}

export function validateScormZip(
  zipBytes: Uint8Array,
  options: ScormValidationOptions,
): SafetyReport {
  const findings: SafetyFinding[] = [];
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(zipBytes);
  } catch (err) {
    findings.push({
      severity: 'RED',
      code: 'SCORM_ZIP_INVALID',
      message: `Failed to unzip SCORM package: ${err instanceof Error ? err.message : String(err)}`,
      jsonPath: 'package.zip',
    });
    return buildSafetyReport(findings);
  }

  const fileNames = Object.keys(entries)
    .filter((name) => !name.endsWith('/'))
    .sort();

  if (!entries['imsmanifest.xml']) {
    findings.push({
      severity: 'RED',
      code: 'MANIFEST_MISSING',
      message: 'SCORM package is missing imsmanifest.xml at ZIP root.',
      jsonPath: 'imsmanifest.xml',
    });
  } else {
    const xml = strFromU8(entries['imsmanifest.xml']);
    const parsed = parseScormManifest(xml);

    // 1. Immutable manifest / organization / item IDs
    if (options.expectedIds?.manifestId && parsed.manifestId !== options.expectedIds.manifestId) {
      findings.push({
        severity: 'RED',
        code: 'MANIFEST_ID_MUTATED',
        message: `Manifest identifier mutated: expected "${options.expectedIds.manifestId}", got "${String(parsed.manifestId)}".`,
        jsonPath: 'imsmanifest.xml#manifest',
        details: {
          expected: options.expectedIds.manifestId,
          actual: parsed.manifestId,
        },
      });
    }
    if (
      options.expectedIds?.organizationId &&
      parsed.organizationId !== options.expectedIds.organizationId
    ) {
      findings.push({
        severity: 'RED',
        code: 'MANIFEST_ID_MUTATED',
        message: `Organization identifier mutated: expected "${options.expectedIds.organizationId}", got "${String(parsed.organizationId)}".`,
        jsonPath: 'imsmanifest.xml#organization',
        details: {
          expected: options.expectedIds.organizationId,
          actual: parsed.organizationId,
        },
      });
    }
    if (options.expectedIds?.itemId && !parsed.itemIds.includes(options.expectedIds.itemId)) {
      findings.push({
        severity: 'RED',
        code: 'MANIFEST_ID_MUTATED',
        message: `Item identifier mutated: expected "${options.expectedIds.itemId}", got [${parsed.itemIds.join(', ')}].`,
        jsonPath: 'imsmanifest.xml#item',
        details: {
          expected: options.expectedIds.itemId,
          actual: parsed.itemIds,
        },
      });
    }
    if (options.expectedIds?.itemIds) {
      const expectedSet = new Set(options.expectedIds.itemIds);
      const matchesExact =
        parsed.itemIds.length === options.expectedIds.itemIds.length &&
        parsed.itemIds.every((id) => expectedSet.has(id));
      if (!matchesExact) {
        findings.push({
          severity: 'RED',
          code: 'MANIFEST_ID_MUTATED',
          message: `Item identifiers mutated: expected [${options.expectedIds.itemIds.join(', ')}], got [${parsed.itemIds.join(', ')}].`,
          jsonPath: 'imsmanifest.xml#item',
        });
      }
    }

    // 2. Zero <adlcp:masteryscore> (optionally allowed only on input before stripping)
    if (parsed.hasMasteryScore && !options.allowLegacyMasteryScoreOnInput) {
      findings.push({
        severity: 'RED',
        code: 'MASTERYSCORE_FORBIDDEN',
        message: 'Manifest contains forbidden <adlcp:masteryscore> element.',
        jsonPath: 'imsmanifest.xml#masteryscore',
      });
    }

    // 3. Lowercase adlcp:scormtype="sco" only
    if (parsed.hasCamelCaseScormType || !parsed.hasLowercaseScormType) {
      findings.push({
        severity: 'RED',
        code: 'SCORMTYPE_CASE_INVALID',
        message: 'Manifest must use exact lowercase adlcp:scormtype="sco" with zero camelCase scormType=.',
        jsonPath: 'imsmanifest.xml#scormtype',
      });
    }

    // 4. <file href="..."/> parity when checking patched output
    if (options.requireInjectedAssets) {
      const stagedFiles = fileNames.filter((f) => !IGNORED_MANIFEST_FILES.has(f));
      const hrefSet = new Set(parsed.fileHrefs.map(normalizeManifestHref));
      for (const req of ['cartridge-data.js', 'theme-override.css']) {
        if (!entries[req]) {
          findings.push({
            severity: 'RED',
            code: 'MANIFEST_FILE_PARITY_ERROR',
            message: `Patched SCORM ZIP is missing required injected file "${req}".`,
            jsonPath: req,
          });
        }
        if (!hrefSet.has(req)) {
          findings.push({
            severity: 'RED',
            code: 'MANIFEST_FILE_PARITY_ERROR',
            message: `Manifest is missing <file href="${req}"/> entry.`,
            jsonPath: 'imsmanifest.xml#files',
          });
        }
      }
      for (const file of stagedFiles) {
        if (!hrefSet.has(normalizeManifestHref(file))) {
          findings.push({
            severity: 'RED',
            code: 'MANIFEST_FILE_PARITY_ERROR',
            message: `ZIP file "${file}" is missing matching <file href="${file}"/> in imsmanifest.xml.`,
            jsonPath: `imsmanifest.xml#${file}`,
          });
        }
      }
    }
  }

  // 5. index.html presence & load order (hashed Vite assets + CSS cascade order)
  if (!entries['index.html']) {
    findings.push({
      severity: 'RED',
      code: 'INDEX_HTML_MISSING',
      message: 'SCORM package is missing index.html at ZIP root.',
      jsonPath: 'index.html',
    });
  } else if (options.requireInjectedAssets) {
    const html = strFromU8(entries['index.html']);
    if (/(?:src|href)=["']\/assets\//i.test(html)) {
      findings.push({
        severity: 'RED',
        code: 'SHELL_LOAD_ORDER_INVALID',
        message: 'index.html contains root-relative /assets/ path instead of ./assets/.',
        jsonPath: 'index.html',
      });
    }
    const cssMatch = THEME_OVERRIDE_LINK_RE.exec(html);
    const bundleMatch = CARTRIDGE_SCRIPT_RE.exec(html);
    const appMatch = VITE_ENTRY_SCRIPT_RE.exec(html);
    if (!cssMatch || !bundleMatch) {
      findings.push({
        severity: 'RED',
        code: 'SHELL_LOAD_ORDER_INVALID',
        message: 'index.html must reference both ./theme-override.css and ./cartridge-data.js.',
        jsonPath: 'index.html',
      });
    } else {
      if (appMatch && bundleMatch.index > appMatch.index) {
        findings.push({
          severity: 'RED',
          code: 'SHELL_LOAD_ORDER_INVALID',
          message: './cartridge-data.js must load before the first ./assets/*.js entry script.',
          jsonPath: 'index.html',
        });
      }

      const headCloseIdx = html.search(/<\/head>/i);
      if (headCloseIdx !== -1 && cssMatch.index > headCloseIdx) {
        findings.push({
          severity: 'RED',
          code: 'SHELL_LOAD_ORDER_INVALID',
          message: './theme-override.css must be placed inside <head> before </head>.',
          jsonPath: 'index.html',
        });
      }

      const linkRe = /<link\b[^>]*>/gi;
      let linkMatch: RegExpExecArray | null;
      while ((linkMatch = linkRe.exec(html)) !== null) {
        const tag = linkMatch[0];
        if (!/\brel=["']stylesheet["']/i.test(tag)) continue;
        if (THEME_OVERRIDE_LINK_RE.test(tag)) continue;
        if (linkMatch.index > cssMatch.index) {
          findings.push({
            severity: 'RED',
            code: 'SHELL_LOAD_ORDER_INVALID',
            message: './theme-override.css must load after all base stylesheets to win the CSS cascade.',
            jsonPath: 'index.html',
          });
          break;
        }
      }
    }
  }

  // 6. Zero-CDN scan + PaperTrail Tier 2 sentinel scan + brand isolation scan
  for (const rel of fileNames) {
    if (rel === 'imsmanifest.xml') continue;
    const ext = getFileExtension(rel);
    if (!TEXT_EXTS.has(ext)) continue;

    const content = strFromU8(entries[rel]);

    // Zero external CDNs & active external loaders (allows benign .gov.au citations in data/comments)
    const seenMatches = new Set<string>();
    const cdnMatches = content.match(CDN_DOMAIN_RE) ?? [];
    for (const match of cdnMatches) {
      const key = match.toLowerCase();
      if (seenMatches.has(key)) continue;
      seenMatches.add(key);
      findings.push({
        severity: 'RED',
        code: 'EXTERNAL_CDN_DETECTED',
        message: `External CDN domain detected in "${rel}": ${match}`,
        jsonPath: rel,
        details: { url: match },
      });
    }

    for (const pattern of ACTIVE_EXTERNAL_LOADER_PATTERNS) {
      pattern.lastIndex = 0;
      const loaderMatches = content.match(pattern) ?? [];
      for (const match of loaderMatches) {
        const key = match.toLowerCase();
        if (seenMatches.has(key)) continue;
        seenMatches.add(key);
        findings.push({
          severity: 'RED',
          code: 'EXTERNAL_CDN_DETECTED',
          message: `Active external network loader detected in "${rel}": ${match}`,
          jsonPath: rel,
          details: { url: match },
        });
      }
    }

    PROTOCOL_RELATIVE_ATTR_RE.lastIndex = 0;
    const protoMatches = content.match(PROTOCOL_RELATIVE_ATTR_RE) ?? [];
    for (const match of protoMatches) {
      const key = match.toLowerCase();
      if (seenMatches.has(key)) continue;
      seenMatches.add(key);
      findings.push({
        severity: 'RED',
        code: 'EXTERNAL_CDN_DETECTED',
        message: `Protocol-relative external URL detected in "${rel}": ${match}`,
        jsonPath: rel,
        details: { url: match },
      });
    }

    // PaperTrail Tier 2 sentinel check
    if (options.appId === 'papertrail') {
      for (const sentinel of PAPERTRAIL_TIER2_SENTINELS) {
        if (content.includes(sentinel)) {
          findings.push({
            severity: 'RED',
            code: 'TIER2_SENTINEL_LEAKED',
            message: `PaperTrail Tier 2 sentinel "${sentinel}" leaked in "${rel}".`,
            jsonPath: rel,
            details: { sentinel },
          });
        }
      }
    }

    // Dual-brand portfolio leak check for branded exports
    if (options.brandMode === 'branded' && BRAND_SCAN_EXTS.has(ext)) {
      for (let i = 0; i < PORTFOLIO_BRAND_HEX_REGEXES.length; i += 1) {
        if (PORTFOLIO_BRAND_HEX_REGEXES[i].test(content)) {
          findings.push({
            severity: 'RED',
            code: 'PORTFOLIO_BRAND_LEAK',
            message: `Personal portfolio hex "${PORTFOLIO_BRAND_HEXES[i]}" leaked in branded SCORM asset "${rel}".`,
            jsonPath: rel,
            details: { hex: PORTFOLIO_BRAND_HEXES[i] },
          });
        }
      }
    }
  }

  // Branded CSS structural validation
  if (options.brandMode === 'branded' && entries['theme-override.css']) {
    const cssReport = validateBrandCss(strFromU8(entries['theme-override.css']));
    findings.push(...cssReport.findings);
  }

  return buildSafetyReport(findings);
}

export function patchScormPackage(input: PatchScormInput): PatchScormResult {
  // 1. Fail-closed on upstream domain/lint safety gate
  if (!input.safetyReport.canExport || input.safetyReport.status === 'RED') {
    throw new ExportBlockedError(input.safetyReport);
  }

  // 2. Validate optional local brand CSS before patching
  const trimmedBrandCss = input.brandCss?.trim() ?? '';
  const hasBrandCss = trimmedBrandCss.length > 0;
  if (hasBrandCss) {
    const cssReport = validateBrandCss(trimmedBrandCss);
    if (!cssReport.canExport) {
      throw new ExportBlockedError(cssReport);
    }
  }

  // 3. Pre-validate base shell ZIP (allow legacy masteryscore on input so we can strip it)
  const preReport = validateScormZip(input.baseZipBytes, {
    appId: input.appId,
    expectedIds: input.expectedIds,
    requireInjectedAssets: false,
    allowLegacyMasteryScoreOnInput: true,
  });
  if (!preReport.canExport) {
    throw new ExportBlockedError(preReport);
  }

  const files = unzipSync(input.baseZipBytes);

  // Fail closed if the base simulator package lacks the RuleShift runtime boot hook
  const hasRuntimeHook = Object.keys(files).some((rel) => {
    if (rel.endsWith('/')) return false;
    const lower = rel.toLowerCase();
    if (normalizeManifestHref(lower) === 'cartridge-data.js') return false;
    if (lower !== 'index.html' && !lower.endsWith('.js')) return false;
    return strFromU8(files[rel]).includes(RUNTIME_BUNDLE_HOOK);
  });
  if (!hasRuntimeHook) {
    throw new ExportBlockedError(
      buildSafetyReport([
        {
          severity: 'RED',
          code: 'RUNTIME_BUNDLE_HOOK_MISSING',
          message:
            'Base simulator package does not reference __RULESHIFT_CARTRIDGE_BUNDLE__. Add the RuleShift runtime boot hook to the simulator base package before live patching.',
          jsonPath: 'package.zip',
        },
      ]),
    );
  }

  const baseManifestXml = strFromU8(files['imsmanifest.xml']);
  const parsedBase = parseScormManifest(baseManifestXml);
  if (!parsedBase.manifestId || !parsedBase.organizationId || parsedBase.itemIds.length !== 1) {
    throw new ExportBlockedError(
      buildSafetyReport([
        {
          severity: 'RED',
          code: 'MANIFEST_ID_MUTATED',
          message: 'Base SCORM manifest must contain exactly one manifestId, organizationId, and itemId.',
          jsonPath: 'imsmanifest.xml',
        },
      ]),
    );
  }

  const frozenIds = {
    manifestId: parsedBase.manifestId,
    organizationId: parsedBase.organizationId,
    itemId: parsedBase.itemIds[0],
  };

  // Strip legacy <adlcp:masteryscore> for Moodle 4.5 compatibility
  const sanitizedManifestXml = parsedBase.hasMasteryScore
    ? baseManifestXml.replace(MASTERYSCORE_TAG_RE, '')
    : baseManifestXml;

  // 4. Inject ./cartridge-data.js and ./theme-override.css
  const bundleJs = emitCartridgeDataJs(input.bundle);
  const overrideCss = hasBrandCss ? `${trimmedBrandCss}\n` : NEUTRAL_THEME_OVERRIDE_CSS;

  files['cartridge-data.js'] = strToU8(bundleJs);
  files['theme-override.css'] = strToU8(overrideCss);
  files['index.html'] = strToU8(patchIndexHtml(strFromU8(files['index.html'])));
  files['imsmanifest.xml'] = strToU8(
    ensureManifestFileEntries(sanitizedManifestXml, ['cartridge-data.js', 'theme-override.css']),
  );

  // 5. Zip with fflate and run post-patch invariants (MASTERYSCORE_FORBIDDEN remains strictly RED)
  const zipBytes = zipSync(files);
  const postReport = validateScormZip(zipBytes, {
    appId: input.appId,
    expectedIds: frozenIds,
    requireInjectedAssets: true,
    brandMode: hasBrandCss ? 'branded' : 'neutral',
  });
  if (!postReport.canExport) {
    throw new ExportBlockedError(postReport);
  }

  const finalReport = parsedBase.hasMasteryScore
    ? buildSafetyReport([
        ...postReport.findings,
        {
          severity: 'AMBER',
          code: 'LEGACY_MASTERYSCORE_STRIPPED',
          message:
            'Removed legacy <adlcp:masteryscore> from imsmanifest.xml for Moodle 4.5 compatibility. Enforce "Grade to pass" in Moodle activity settings.',
          jsonPath: 'imsmanifest.xml#masteryscore',
        },
      ])
    : postReport;

  return {
    zipBytes,
    report: finalReport,
    manifestIds: frozenIds,
    fileList: Object.keys(files).sort(),
  };
}
