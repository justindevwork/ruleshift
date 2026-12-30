import { buildSafetyReport, type SafetyFinding, type SafetyReport } from './driftLinter';
import { getRuleShiftStorageKey } from './storageKeys';

export const PORTFOLIO_BRAND_HEXES = ['#43307A', '#6D4CC2', '#FDE68A'] as const;

export const PORTFOLIO_BRAND_HEX_REGEXES = [
  /#43307a\b/i,
  /#6d4cc2\b/i,
  /#fde68a\b/i,
] as const;

export const NEUTRAL_THEME_OVERRIDE_CSS =
  '/* RuleShift Neutral Theme Override — No Local Brand Applied */\n';

const MARKDOWN_FENCE_RE = /(?:```|~~~)/m;
const STRAY_MARKDOWN_LINE_RE = /^(?:---|##\s)/m;
const EXTERNAL_URL_RE =
  /(?:https?:\/\/|\/\/[a-z0-9.-]+\.[a-z]{2,}|fonts\.googleapis|fonts\.gstatic|unpkg\.com|jsdelivr|cdnjs\.cloudflare)/i;
const EXTERNAL_AT_IMPORT_RE = /@import\s+(?:url\(\s*)?["']?(?:https?:|\/\/)/i;
const EXTERNAL_CSS_URL_RE = /url\(\s*["']?(?:https?:|\/\/)/i;
const DANGEROUS_CSS_RE = /(?:<script|<\/style|javascript:|expression\s*\()/i;

const STRIPPED_STORAGE_BRAND_KEYS = new Set([
  'brandCss',
  'localBrandCss',
  'themeOverrideCss',
]);

function hasBalancedBraces(css: string): boolean {
  let depth = 0;
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inComment = false;

  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i];
    const next = css[i + 1];

    if (inComment) {
      if (ch === '*' && next === '/') {
        inComment = false;
        i += 1;
      }
      continue;
    }

    if (!inSingleQuote && !inDoubleQuote && ch === '/' && next === '*') {
      inComment = true;
      i += 1;
      continue;
    }

    if (ch === '\\') {
      i += 1;
      continue;
    }

    if (ch === "'" && !inDoubleQuote) {
      inSingleQuote = !inSingleQuote;
      continue;
    }

    if (ch === '"' && !inSingleQuote) {
      inDoubleQuote = !inDoubleQuote;
      continue;
    }

    if (inSingleQuote || inDoubleQuote) continue;

    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth < 0) return false;
    }
  }

  return depth === 0 && !inComment && !inSingleQuote && !inDoubleQuote;
}

/**
 * Validates optional local brand CSS before it is accepted in-memory or packaged
 * into a Moodle ZIP's theme-override.css. Fails closed on markdown fences,
 * external URLs / @import CDNs, script breakouts, unbalanced braces, and
 * personal portfolio brand hexes (#43307A, #6D4CC2, #FDE68A).
 */
export function validateBrandCss(rawCss: string): SafetyReport {
  const findings: SafetyFinding[] = [];
  const trimmed = rawCss.trim();

  if (trimmed.length === 0) {
    return buildSafetyReport(findings);
  }

  if (MARKDOWN_FENCE_RE.test(trimmed) || STRAY_MARKDOWN_LINE_RE.test(trimmed)) {
    findings.push({
      severity: 'RED',
      code: 'INVALID_BRAND_CSS',
      message: 'Local brand CSS contains markdown code fences or stray markdown headers.',
      jsonPath: 'theme-override.css',
    });
  }

  if (EXTERNAL_AT_IMPORT_RE.test(trimmed)) {
    findings.push({
      severity: 'RED',
      code: 'INVALID_BRAND_CSS',
      message: 'Local brand CSS must not contain external @import URLs.',
      jsonPath: 'theme-override.css',
    });
  }

  if (EXTERNAL_CSS_URL_RE.test(trimmed) || EXTERNAL_URL_RE.test(trimmed)) {
    findings.push({
      severity: 'RED',
      code: 'INVALID_BRAND_CSS',
      message: 'Local brand CSS must not reference external network URLs or CDNs.',
      jsonPath: 'theme-override.css',
    });
  }

  if (DANGEROUS_CSS_RE.test(trimmed)) {
    findings.push({
      severity: 'RED',
      code: 'INVALID_BRAND_CSS',
      message: 'Local brand CSS contains disallowed script/HTML tokens.',
      jsonPath: 'theme-override.css',
    });
  }

  if (!hasBalancedBraces(trimmed)) {
    findings.push({
      severity: 'RED',
      code: 'INVALID_BRAND_CSS',
      message: 'Local brand CSS has unbalanced braces, quotes, or unclosed comments.',
      jsonPath: 'theme-override.css',
    });
  }

  for (let i = 0; i < PORTFOLIO_BRAND_HEX_REGEXES.length; i += 1) {
    if (PORTFOLIO_BRAND_HEX_REGEXES[i].test(trimmed)) {
      findings.push({
        severity: 'RED',
        code: 'PORTFOLIO_BRAND_LEAK',
        message: `Local brand CSS contains forbidden personal portfolio hex "${PORTFOLIO_BRAND_HEXES[i]}".`,
        jsonPath: 'theme-override.css',
        details: { hex: PORTFOLIO_BRAND_HEXES[i] },
      });
    }
  }

  return buildSafetyReport(findings);
}

export interface InMemoryBrandCssStore {
  set: (css: string | null) => SafetyReport;
  get: () => string | null;
  clear: () => void;
}

/**
 * Holds optional local brand CSS strictly in memory for the current session only.
 * Never reads from or writes to localStorage or sessionStorage.
 */
export function createInMemoryBrandCssStore(): InMemoryBrandCssStore {
  let css: string | null = null;

  return {
    set(nextCss: string | null): SafetyReport {
      if (nextCss === null || nextCss.trim().length === 0) {
        css = null;
        return buildSafetyReport([]);
      }
      const report = validateBrandCss(nextCss);
      if (report.canExport) {
        css = nextCss;
      }
      return report;
    },
    get(): string | null {
      return css;
    },
    clear(): void {
      css = null;
    },
  };
}

/**
 * Persists non-brand session draft state strictly under the ruleshift_v1_* prefix,
 * stripping any brand CSS fields so local brand CSS can never leak into storage.
 */
export function persistSessionDraftToStorage(
  storage: Pick<Storage, 'setItem' | 'getItem' | 'removeItem'>,
  keySuffix: string,
  payload: Record<string, unknown>,
): string {
  const storageKey = getRuleShiftStorageKey(keySuffix);
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload)) {
    if (STRIPPED_STORAGE_BRAND_KEYS.has(key)) {
      continue;
    }
    sanitized[key] = value;
  }
  storage.setItem(storageKey, JSON.stringify(sanitized));
  return storageKey;
}
