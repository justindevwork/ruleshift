import type { FyCode, RuleShiftAppId, SharedRulesetV1 } from './ruleset.schema';

export interface CartridgeBundleV1 {
  bundleVersion: 1;
  appId: RuleShiftAppId;
  rulesetId: string;
  effectiveFy: FyCode;
  generatedAtIso: string;
  ruleset: SharedRulesetV1;
  manifest: unknown;
  scenarios: Record<string, unknown>;
}

const BUNDLE_PREFIX = '(function (root) {\n  root.__RULESHIFT_CARTRIDGE_BUNDLE__ = Object.freeze(';
const BUNDLE_SUFFIX = ');\n})(typeof window !== \'undefined\' ? window : globalThis);\n';

/**
 * Serializes JSON safely for embedding inside a JavaScript file / script context.
 * Escapes characters that could break out of <script> tags or confuse JS parsers.
 */
export function serializeXssSafeJson(value: unknown): string {
  const raw = JSON.stringify(value);
  if (raw === undefined) {
    throw new Error('Cannot serialize undefined value into cartridge bundle.');
  }
  return raw
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}

/**
 * Emits the locked Phase 1 Section 4 ./cartridge-data.js global bundle.
 */
export function emitCartridgeDataJs(bundle: CartridgeBundleV1): string {
  const safeJson = serializeXssSafeJson(bundle);
  return `${BUNDLE_PREFIX}${safeJson}${BUNDLE_SUFFIX}`;
}

/**
 * Pure parser for ./cartridge-data.js using string extraction + JSON.parse (zero eval()).
 */
export function parseCartridgeDataJs(source: string): CartridgeBundleV1 {
  const trimmed = source.trim();
  const marker = 'Object.freeze(';
  const startIdx = trimmed.indexOf(marker);
  if (startIdx === -1) {
    throw new Error('Invalid cartridge-data.js: missing Object.freeze( marker.');
  }
  const jsonStart = startIdx + marker.length;
  const suffixTrimmed = BUNDLE_SUFFIX.trim();
  let endIdx = trimmed.lastIndexOf(suffixTrimmed);
  let sliceSource = trimmed;
  if (endIdx === -1 || endIdx < jsonStart) {
    // Handle unwrapped Object.freeze({...}); or alternative trailing IIFE formatting
    // without matching an outer IIFE closing `);` after `globalThis`.
    sliceSource = trimmed.replace(/\s*\}\)\s*\([^)]*\)\s*;$/, '');
    endIdx = sliceSource.lastIndexOf(');');
  }
  if (endIdx === -1 || endIdx < jsonStart) {
    throw new Error('Invalid cartridge-data.js: missing closing ); delimiter.');
  }
  const jsonText = sliceSource.slice(jsonStart, endIdx).trim();
  const parsed: unknown = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid cartridge-data.js: root payload must be a JSON object.');
  }
  const rec = parsed as Record<string, unknown>;
  if (rec.bundleVersion !== 1 || (rec.appId !== 'papertrail' && rec.appId !== 'plancheck')) {
    throw new Error('Invalid cartridge-data.js: unsupported bundleVersion or appId.');
  }
  return parsed as CartridgeBundleV1;
}
