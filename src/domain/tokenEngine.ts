import type {
  FyCode,
  IsoDateString,
  ReviewAnchorKey,
  RuleShiftAppId,
  SharedRulesetV1,
} from './ruleset.schema';

export type NumericBindingFormat = 'aud' | 'aud_2dp' | 'pct' | 'raw';

export interface OutputSpan {
  start: number;
  end: number;
}

export interface NumericBindingSpec {
  path: string;
  expr: string;
  format?: NumericBindingFormat;
  pairedProsePaths?: string[];
}

export interface TemplateMeta {
  appId?: RuleShiftAppId;
  anchorKey?: ReviewAnchorKey;
  hasComplexDerivedModelling?: boolean;
  complexModellingReason?: string;
  skipManifestFilter?: boolean;
}

export interface AppliedNumericBinding {
  path: string;
  expr: string;
  value: number;
  format?: NumericBindingFormat;
  pairedProsePaths?: string[];
}

export type TokenDiagnosticSeverity = 'RED' | 'AMBER';

export interface TokenDiagnostic {
  severity: TokenDiagnosticSeverity;
  code: string;
  message: string;
  jsonPath: string;
  details?: Record<string, unknown>;
}

export interface CompileOptions {
  anchorKey?: ReviewAnchorKey;
  appId?: RuleShiftAppId;
}

export interface CompileResult<T = unknown> {
  compiled: T;
  diagnostics: TokenDiagnostic[];
  appliedNumericBindings: AppliedNumericBinding[];
  tokenOutputsByPath: Record<string, string[]>;
  literalOutputsByPath: Record<string, string[]>;
  outputSpansByPath: Record<string, OutputSpan[]>;
  templateMeta?: TemplateMeta;
}

const TOKEN_PATTERN = /\{\{([^{}]+)\}\}/g;
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const FY_PATTERN = /^FY(\d{4})[–-](\d{2})$/;
const DATE_EXPR_PATTERN = /^([a-z_]+)((?:[+-]\d+[dmy])*)$/;
const DATE_OFFSET_SEGMENT_PATTERN = /([+-])(\d+)([dmy])/g;

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const MONTH_SEPT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sept',
  'Oct',
  'Nov',
  'Dec',
] as const;

const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

interface ParsedDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
}

export function parseIsoDate(iso: string): ParsedDate {
  const match = ISO_DATE_PATTERN.exec(iso);
  if (!match) {
    throw new Error(`Invalid ISO date string: "${iso}"`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    throw new Error(`Non-existent calendar date: "${iso}"`);
  }
  return { year, month, day };
}

function daysInUtcMonth(year: number, month1To12: number): number {
  return new Date(Date.UTC(year, month1To12, 0)).getUTCDate();
}

function toIsoDate(year: number, month1To12: number, day: number): IsoDateString {
  const y = String(year).padStart(4, '0');
  const m = String(month1To12).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}` as IsoDateString;
}

export function addDateOffset(
  iso: string,
  amount: number,
  unit: 'd' | 'm' | 'y',
): IsoDateString {
  const parsed = parseIsoDate(iso);
  if (unit === 'd') {
    const utc = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + amount));
    return toIsoDate(utc.getUTCFullYear(), utc.getUTCMonth() + 1, utc.getUTCDate());
  }
  if (unit === 'm') {
    const totalMonths = parsed.year * 12 + (parsed.month - 1) + amount;
    const targetYear = Math.floor(totalMonths / 12);
    const targetMonth = ((totalMonths % 12) + 12) % 12 + 1;
    const maxDay = daysInUtcMonth(targetYear, targetMonth);
    return toIsoDate(targetYear, targetMonth, Math.min(parsed.day, maxDay));
  }
  const targetYear = parsed.year + amount;
  const maxDay = daysInUtcMonth(targetYear, parsed.month);
  return toIsoDate(targetYear, parsed.month, Math.min(parsed.day, maxDay));
}

export function formatDateValue(iso: string, formatter: string): string {
  const { year, month, day } = parseIsoDate(iso);
  const dd = String(day).padStart(2, '0');
  switch (formatter) {
    case 'iso':
      return toIsoDate(year, month, day);
    case 'd_mon_yyyy':
      return `${day} ${MONTH_SHORT[month - 1]} ${year}`;
    case 'dd_mon_yyyy':
      return `${dd} ${MONTH_SHORT[month - 1]} ${year}`;
    case 'd_sept_yyyy':
      return `${day} ${MONTH_SEPT[month - 1]} ${year}`;
    case 'd_month_yyyy':
      return `${day} ${MONTH_LONG[month - 1]} ${year}`;
    case 'month_yyyy':
      return `${MONTH_LONG[month - 1]} ${year}`;
    case 'dd_mon':
      return `${dd} ${MONTH_SHORT[month - 1]}`;
    case 'mon_yyyy':
      return `${MONTH_SHORT[month - 1]} ${year}`;
    case 'sept_yyyy':
      return `${MONTH_SEPT[month - 1]} ${year}`;
    case 'yyyy':
      return String(year);
    case 'yy':
      return String(year % 100).padStart(2, '0');
    default:
      throw new Error(`Unknown date formatter: "${formatter}"`);
  }
}

export function formatAud(value: number, decimals = 0): string {
  const isNegative = value < 0;
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('en-AU', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return isNegative ? `-$${formatted}` : `$${formatted}`;
}

function formatAudK(value: number): string {
  const isNegative = value < 0;
  const k = Math.abs(value) / 1000;
  const numStr = Number.isInteger(k) ? String(k) : Number(k.toFixed(1)).toString();
  return isNegative ? `-$${numStr}k` : `$${numStr}k`;
}

function formatAudMillions(value: number, shortLabel: boolean): string {
  const isNegative = value < 0;
  const m = Math.abs(value) / 1_000_000;
  const numStr = Number.isInteger(m) ? String(m) : Number(m.toFixed(2)).toString();
  const suffix = shortLabel ? 'M' : ' million';
  return isNegative ? `-$${numStr}${suffix}` : `$${numStr}${suffix}`;
}

export function formatNumberValue(value: number, formatter: string): string {
  switch (formatter) {
    case 'aud':
      return formatAud(Math.round(value), 0);
    case 'aud_2dp':
      return formatAud(value, 2);
    case 'aud_k':
      return formatAudK(value);
    case 'aud_millions':
      return formatAudMillions(value, false);
    case 'aud_m_short':
      return formatAudMillions(value, true);
    case 'pct':
      return `${Number.isInteger(value) ? String(value) : Number(value.toFixed(2)).toString()}%`;
    case 'pct_1dp':
      return `${value.toFixed(1)}%`;
    case 'pct_2dp':
      return `${value.toFixed(2)}%`;
    case 'raw':
      return String(value);
    default:
      throw new Error(`Unknown numeric formatter: "${formatter}"`);
  }
}

export function shiftFyCode(fy: FyCode, deltaYears: number): FyCode {
  const match = FY_PATTERN.exec(fy);
  if (!match) {
    throw new Error(`Invalid FyCode: "${fy}"`);
  }
  const startYear = Number(match[1]) + deltaYears;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `FY${startYear}–${endShort}` as FyCode;
}

export function fyShort(fy: FyCode): string {
  return fy.startsWith('FY') ? fy.slice(2) : fy;
}

function formatScalarValue(value: unknown, formatter: string): string {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error(`Non-finite numeric value: ${String(value)}`);
    }
    return formatNumberValue(value, formatter);
  }
  if (typeof value === 'string') {
    if (formatter === 'fy_short') {
      return value.startsWith('FY') ? value.slice(2) : value;
    }
    if (formatter === 'raw') {
      return value;
    }
    if (ISO_DATE_PATTERN.test(value)) {
      return formatDateValue(value, formatter);
    }
    throw new Error(`Unsupported formatter "${formatter}" for string value "${value}"`);
  }
  if (typeof value === 'boolean') {
    if (formatter === 'raw') return String(value);
  }
  throw new Error(`Cannot format value of type "${typeof value}" with "${formatter}"`);
}

function getByPath(root: unknown, dottedPath: string): unknown {
  const segments = dottedPath
    .split('.')
    .map((s) => s.trim())
    .filter(Boolean);
  let current: unknown = root;
  for (const segment of segments) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return current;
}

function parseJsonPathSegments(path: string): Array<string | number> {
  const segments: Array<string | number> = [];
  const pattern = /([^[.\]]+)|\[(\d+)\]/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(path)) !== null) {
    if (match[1] !== undefined) {
      segments.push(match[1]);
    } else if (match[2] !== undefined) {
      segments.push(Number(match[2]));
    }
  }
  return segments;
}

function setByPath(root: unknown, path: string, value: unknown): boolean {
  const segments = parseJsonPathSegments(path);
  if (segments.length === 0 || root === null || typeof root !== 'object') {
    return false;
  }
  let current: unknown = root;
  for (let i = 0; i < segments.length - 1; i += 1) {
    const seg = segments[i];
    if (current === null || current === undefined || typeof current !== 'object') {
      return false;
    }
    if (typeof seg === 'number') {
      if (!Array.isArray(current) || seg < 0 || seg >= current.length) return false;
      current = current[seg];
    } else {
      current = (current as Record<string, unknown>)[seg];
    }
  }
  const last = segments[segments.length - 1];
  if (current === null || current === undefined || typeof current !== 'object') {
    return false;
  }
  if (typeof last === 'number') {
    if (!Array.isArray(current) || last < 0 || last >= current.length) return false;
    current[last] = value;
    return true;
  }
  (current as Record<string, unknown>)[last] = value;
  return true;
}

interface CalcEvalResult {
  value: number;
  diagnostics: TokenDiagnostic[];
}

type AllowlistedCalcFn = (ruleset: SharedRulesetV1, jsonPath: string) => CalcEvalResult;

function resolveDanielTaxBracket(
  ruleset: SharedRulesetV1,
  maxSalSac: number,
  jsonPath: string,
): { marginalRatePct: number | null; diagnostics: TokenDiagnostic[] } {
  const DANIEL_INCOME = 150000;
  const diagnostics: TokenDiagnostic[] = [];
  const bracket = ruleset.atoStatutory.residentTaxBrackets.find(
    (b) => DANIEL_INCOME >= b.minAud && (b.maxAud === null || DANIEL_INCOME <= b.maxAud),
  );
  if (!bracket) {
    diagnostics.push({
      severity: 'RED',
      code: 'CALC_TAX_BRACKET_NOT_FOUND',
      message: `No resident tax bracket matches Daniel's $150,000 gross salary in ruleset.atoStatutory.residentTaxBrackets.`,
      jsonPath,
      details: { incomeAud: DANIEL_INCOME },
    });
    return { marginalRatePct: null, diagnostics };
  }
  if (maxSalSac > 0 && DANIEL_INCOME - maxSalSac < bracket.minAud) {
    diagnostics.push({
      severity: 'AMBER',
      code: 'CALC_TAX_BRACKET_CROSSED',
      message: `Daniel's max salary sacrifice (${formatAud(maxSalSac)}) reduces taxable income to ${formatAud(DANIEL_INCOME - maxSalSac)}, crossing below the ${formatAud(bracket.minAud)} bracket threshold. Verify tax saving and net cashflow manually.`,
      jsonPath,
      details: {
        incomeAud: DANIEL_INCOME,
        maxSalSac,
        postSacIncomeAud: DANIEL_INCOME - maxSalSac,
        bracketMinAud: bracket.minAud,
        bracketId: bracket.id,
        marginalRatePct: bracket.marginalRatePct,
      },
    });
  }
  return { marginalRatePct: bracket.marginalRatePct, diagnostics };
}

function validateBondMultiplier(mult: number, jsonPath: string): TokenDiagnostic[] {
  if (!Number.isFinite(mult) || mult <= 0 || mult > 5) {
    return [
      {
        severity: 'RED',
        code: 'MATH_INVALID_BOND_MULTIPLIER',
        message: `Investment Bond annual cap multiplier (${String(mult)}) must be greater than 0 and at most 5.`,
        jsonPath,
        details: { multiplier: mult },
      },
    ];
  }
  if (mult !== 1.25) {
    return [
      {
        severity: 'AMBER',
        code: 'NON_STANDARD_BOND_MULTIPLIER',
        message: `Investment Bond annual cap multiplier (${mult}) differs from the standard Australian s26AH 125% (1.25) rule.`,
        jsonPath,
        details: { multiplier: mult },
      },
    ];
  }
  return [];
}

const ALLOWLISTED_CALCS: Record<string, AllowlistedCalcFn> = {
  ticket02_partial_rollover(ruleset, jsonPath) {
    const { legacyBalanceAud, minInsuranceRetentionAud } = ruleset.practicePolicy.papertrail.ticket02;
    const diagnostics: TokenDiagnostic[] = [];
    if (minInsuranceRetentionAud < 0) {
      diagnostics.push({
        severity: 'RED',
        code: 'MATH_NEGATIVE_RETENTION',
        message: `Ticket 02 minimum insurance retention (${formatAud(minInsuranceRetentionAud)}) cannot be negative (legacy balance: ${formatAud(legacyBalanceAud)}).`,
        jsonPath,
        details: { minInsuranceRetentionAud, legacyBalanceAud },
      });
    } else if (minInsuranceRetentionAud > legacyBalanceAud) {
      diagnostics.push({
        severity: 'RED',
        code: 'MATH_RETENTION_EXCEEDS_BALANCE',
        message: `Ticket 02 minimum insurance retention (${formatAud(minInsuranceRetentionAud)}) exceeds legacy super balance (${formatAud(legacyBalanceAud)}). Partial rollover cannot be negative.`,
        jsonPath,
        details: { minInsuranceRetentionAud, legacyBalanceAud },
      });
    }
    return {
      value: legacyBalanceAud - minInsuranceRetentionAud,
      diagnostics,
    };
  },

  case01_daniel_sg(ruleset) {
    return {
      value: Math.round((150000 * ruleset.atoStatutory.sgRatePct) / 100),
      diagnostics: [],
    };
  },

  case01_daniel_max_sal_sac(ruleset, jsonPath) {
    const sg = (150000 * ruleset.atoStatutory.sgRatePct) / 100;
    const maxSalSac = ruleset.atoStatutory.concessionalCapAud - sg;
    const diagnostics: TokenDiagnostic[] = [];
    if (maxSalSac <= 0) {
      diagnostics.push({
        severity: 'RED',
        code: 'CALC_MAX_SAL_SAC_NON_POSITIVE',
        message: `Daniel's mandatory SG (${formatAud(sg)}) meets or exceeds the concessional cap (${formatAud(ruleset.atoStatutory.concessionalCapAud)}), leaving no salary sacrifice headroom.`,
        jsonPath,
        details: { sg, concessionalCapAud: ruleset.atoStatutory.concessionalCapAud, maxSalSac },
      });
    }
    return {
      value: maxSalSac,
      diagnostics,
    };
  },

  case01_daniel_excess_cc(ruleset, jsonPath) {
    const sg = (150000 * ruleset.atoStatutory.sgRatePct) / 100;
    const excess = sg + 20000 - ruleset.atoStatutory.concessionalCapAud;
    const diagnostics: TokenDiagnostic[] = [];
    if (excess <= 0) {
      diagnostics.push({
        severity: 'RED',
        code: 'CALC_EXCESS_CC_NON_POSITIVE',
        message: `Daniel's draft salary sacrifice ($20,000 + SG ${formatAud(sg)}) no longer exceeds the concessional cap (${formatAud(ruleset.atoStatutory.concessionalCapAud)}). Review case-01 flaw premise.`,
        jsonPath,
        details: { sg, concessionalCapAud: ruleset.atoStatutory.concessionalCapAud, excess },
      });
    }
    return { value: excess, diagnostics };
  },

  case01_daniel_sal_sac_tax_saving(ruleset, jsonPath) {
    const sg = (150000 * ruleset.atoStatutory.sgRatePct) / 100;
    const maxSalSac = ruleset.atoStatutory.concessionalCapAud - sg;
    const { marginalRatePct, diagnostics } = resolveDanielTaxBracket(ruleset, maxSalSac, jsonPath);
    if (marginalRatePct === null) {
      return { value: 0, diagnostics };
    }
    const mtrMinusSuperTax = (marginalRatePct + ruleset.atoStatutory.medicareLevyPct - 15) / 100;
    return {
      value: Math.round(maxSalSac * mtrMinusSuperTax),
      diagnostics,
    };
  },

  case01_daniel_sal_sac_net_cost(ruleset, jsonPath) {
    const sg = (150000 * ruleset.atoStatutory.sgRatePct) / 100;
    const maxSalSac = ruleset.atoStatutory.concessionalCapAud - sg;
    const { marginalRatePct, diagnostics } = resolveDanielTaxBracket(ruleset, maxSalSac, jsonPath);
    if (marginalRatePct === null) {
      return { value: 0, diagnostics };
    }
    const netFactor = 1 - (marginalRatePct + ruleset.atoStatutory.medicareLevyPct) / 100;
    return {
      value: Math.round(maxSalSac * netFactor),
      diagnostics,
    };
  },

  case01_priya_sg(ruleset) {
    return {
      value: Math.round((95000 * ruleset.atoStatutory.sgRatePct) / 100),
      diagnostics: [],
    };
  },

  case01_priya_total_cc(ruleset) {
    return {
      value: Math.round((95000 * ruleset.atoStatutory.sgRatePct) / 100) + 6000,
      diagnostics: [],
    };
  },

  case02_sam_sg(ruleset) {
    return {
      value: Math.round((48000 * ruleset.atoStatutory.sgRatePct) / 100),
      diagnostics: [],
    };
  },

  case02_alex_remaining_ncc(ruleset, jsonPath) {
    const remaining = ruleset.atoStatutory.priorBringForwardReference.locked3YrCapAud - 160000;
    const diagnostics: TokenDiagnostic[] = [];
    if (remaining < 0) {
      diagnostics.push({
        severity: 'RED',
        code: 'CALC_REMAINING_NCC_NEGATIVE',
        message: `Alex's remaining bring-forward NCC space (${formatAud(remaining)}) is negative (locked cap ${formatAud(ruleset.atoStatutory.priorBringForwardReference.locked3YrCapAud)} minus $160,000 used).`,
        jsonPath,
        details: {
          locked3YrCapAud: ruleset.atoStatutory.priorBringForwardReference.locked3YrCapAud,
          remaining,
        },
      });
    }
    return { value: remaining, diagnostics };
  },

  case02_alex_excess_ncc(ruleset, jsonPath) {
    const remaining = ruleset.atoStatutory.priorBringForwardReference.locked3YrCapAud - 160000;
    const excess = 230000 - remaining;
    const diagnostics: TokenDiagnostic[] = [];
    if (excess <= 0) {
      diagnostics.push({
        severity: 'RED',
        code: 'CALC_EXCESS_NCC_NON_POSITIVE',
        message: `Alex's drafted $230,000 NCC no longer exceeds remaining bring-forward space (${formatAud(remaining)}). Review case-02 flaw premise.`,
        jsonPath,
        details: { remaining, excess },
      });
    }
    return { value: excess, diagnostics };
  },

  ticket07_bond_pct(ruleset, jsonPath) {
    const mult = ruleset.atoStatutory.investmentBond125PctRuleCapMultiplier;
    return {
      value: Math.round(mult * 100),
      diagnostics: validateBondMultiplier(mult, jsonPath),
    };
  },

  ticket07_bond_max_topup(ruleset, jsonPath) {
    const mult = ruleset.atoStatutory.investmentBond125PctRuleCapMultiplier;
    return {
      value: Math.round(20000 * mult),
      diagnostics: validateBondMultiplier(mult, jsonPath),
    };
  },
};

function resolveDateBase(
  baseName: string,
  ruleset: SharedRulesetV1,
  anchorKey: ReviewAnchorKey,
): IsoDateString | null {
  switch (baseName) {
    case 'anchor':
      return ruleset.reviewAnchors[anchorKey];
    case 'fy_start':
      return ruleset.fyStartDate;
    case 'fy_end':
      return ruleset.fyEndDate;
    case 'prev_fy_end':
      return ruleset.prevFyEndDate;
    case 'ato_eff':
      return ruleset.atoStatutory.effectiveDate;
    case 'ato_next_review':
      return ruleset.atoStatutory.nextReviewDate;
    case 'sa_eff':
      return ruleset.servicesAustralia.effectiveDate;
    case 'sa_next_review':
      return ruleset.servicesAustralia.nextReviewDate;
    default:
      return null;
  }
}

function resolveExpression(
  namespace: string,
  expression: string,
  ruleset: SharedRulesetV1,
  anchorKey: ReviewAnchorKey,
  jsonPath: string,
): { value: unknown; diagnostics: TokenDiagnostic[] } | { error: string } {
  switch (namespace) {
    case 'date': {
      const match = DATE_EXPR_PATTERN.exec(expression);
      if (!match) {
        return { error: `Invalid date expression "${expression}"` };
      }
      const base = resolveDateBase(match[1], ruleset, anchorKey);
      if (!base) {
        return { error: `Unknown date base "${match[1]}"` };
      }
      if (!match[2]) {
        return { value: base, diagnostics: [] };
      }
      let current: IsoDateString = base;
      DATE_OFFSET_SEGMENT_PATTERN.lastIndex = 0;
      let seg: RegExpExecArray | null;
      while ((seg = DATE_OFFSET_SEGMENT_PATTERN.exec(match[2])) !== null) {
        const sign = seg[1] === '-' ? -1 : 1;
        const amount = sign * Number(seg[2]);
        const unit = seg[3] as 'd' | 'm' | 'y';
        current = addDateOffset(current, amount, unit);
      }
      return { value: current, diagnostics: [] };
    }

    case 'ruleset': {
      if (expression === 'effectiveFy') {
        return { value: ruleset.effectiveFy, diagnostics: [] };
      }
      if (expression === 'effectiveFyShort') {
        return { value: fyShort(ruleset.effectiveFy), diagnostics: [] };
      }
      if (expression === 'prevFy') {
        return { value: shiftFyCode(ruleset.effectiveFy, -1), diagnostics: [] };
      }
      if (expression === 'prev2Fy') {
        return { value: shiftFyCode(ruleset.effectiveFy, -2), diagnostics: [] };
      }
      if (expression === 'prev3Fy') {
        return { value: shiftFyCode(ruleset.effectiveFy, -3), diagnostics: [] };
      }
      if (expression === 'nextFy') {
        return { value: shiftFyCode(ruleset.effectiveFy, 1), diagnostics: [] };
      }
      const val = getByPath(ruleset, expression);
      if (val === undefined) {
        return { error: `Unknown ruleset path "${expression}"` };
      }
      return { value: val, diagnostics: [] };
    }

    case 'caps': {
      const val = getByPath(ruleset.atoStatutory, expression);
      if (val === undefined) {
        return { error: `Unknown caps path "${expression}"` };
      }
      return { value: val, diagnostics: [] };
    }

    case 'rates': {
      if (expression.startsWith('taxBracket.')) {
        const bracketId = expression.slice('taxBracket.'.length);
        const bracket = ruleset.atoStatutory.residentTaxBrackets.find((b) => b.id === bracketId);
        if (!bracket) {
          return { error: `Unknown resident tax bracket id "${bracketId}"` };
        }
        return { value: bracket.marginalRatePct, diagnostics: [] };
      }
      const val = getByPath(ruleset.atoStatutory, expression);
      if (val === undefined) {
        return { error: `Unknown rates path "${expression}"` };
      }
      return { value: val, diagnostics: [] };
    }

    case 'centrelink': {
      const val = getByPath(ruleset.servicesAustralia, expression);
      if (val === undefined) {
        return { error: `Unknown centrelink path "${expression}"` };
      }
      return { value: val, diagnostics: [] };
    }

    case 'policy': {
      const val = getByPath(ruleset.practicePolicy, expression);
      if (val === undefined) {
        return { error: `Unknown policy path "${expression}"` };
      }
      return { value: val, diagnostics: [] };
    }

    case 'calc': {
      const fn = ALLOWLISTED_CALCS[expression];
      if (!fn) {
        return { error: `Calc function "${expression}" is not allowlisted` };
      }
      return fn(ruleset, jsonPath);
    }

    default:
      return { error: `Unknown token namespace "${namespace}"` };
  }
}

function recordPathOutput(map: Record<string, string[]>, path: string, value: string): void {
  if (!map[path]) {
    map[path] = [];
  }
  map[path].push(value);
}

function recordOutputSpan(
  map: Record<string, OutputSpan[]>,
  path: string,
  span: OutputSpan,
): void {
  if (!map[path]) {
    map[path] = [];
  }
  map[path].push(span);
}

function isSkippedPlanCheckManifestEntry(node: unknown): boolean {
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    return false;
  }
  const rec = node as Record<string, unknown>;
  return rec.status === 'archived' || rec.file === null;
}

export function compileTemplate<T = Record<string, unknown>>(
  template: unknown,
  ruleset: SharedRulesetV1,
  options: CompileOptions = {},
): CompileResult<T> {
  const diagnostics: TokenDiagnostic[] = [];
  const appliedNumericBindings: AppliedNumericBinding[] = [];
  const tokenOutputsByPath: Record<string, string[]> = {};
  const literalOutputsByPath: Record<string, string[]> = {};
  const outputSpansByPath: Record<string, OutputSpan[]> = {};

  let templateMeta: TemplateMeta | undefined;
  let numericBindings: NumericBindingSpec[] = [];

  if (template && typeof template === 'object' && !Array.isArray(template)) {
    const root = template as Record<string, unknown>;
    if (root.$templateMeta && typeof root.$templateMeta === 'object') {
      templateMeta = structuredClone(root.$templateMeta) as TemplateMeta;
    }
    if (Array.isArray(root.$numericBindings)) {
      numericBindings = root.$numericBindings as NumericBindingSpec[];
    }
  }

  const anchorKey: ReviewAnchorKey =
    options.anchorKey ?? templateMeta?.anchorKey ?? 'papertrail';

  function compileString(input: string, jsonPath: string): string {
    const pattern = new RegExp(TOKEN_PATTERN.source, 'g');
    let out = '';
    let lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = pattern.exec(input)) !== null) {
      out += input.slice(lastIndex, match.index);
      const fullMatch = match[0];
      const rawBody = match[1];
      const colonIdx = rawBody.indexOf(':');

      let replacement = fullMatch;
      let shouldRecordSpan = false;

      if (colonIdx === -1) {
        diagnostics.push({
          severity: 'RED',
          code: 'INVALID_TOKEN_SYNTAX',
          message: `Token "${fullMatch}" is missing a namespace separator ":".`,
          jsonPath,
        });
      } else {
        const namespace = rawBody.slice(0, colonIdx).trim();
        const rest = rawBody.slice(colonIdx + 1);

        if (namespace === 'lit') {
          recordPathOutput(literalOutputsByPath, jsonPath, rest);
          replacement = rest;
          shouldRecordSpan = true;
        } else {
          const pipeIdx = rest.indexOf('|');
          const expression = (pipeIdx === -1 ? rest : rest.slice(0, pipeIdx)).trim();
          const formatter = (pipeIdx === -1 ? 'raw' : rest.slice(pipeIdx + 1)).trim();

          const resolved = resolveExpression(namespace, expression, ruleset, anchorKey, jsonPath);
          if ('error' in resolved) {
            diagnostics.push({
              severity: 'RED',
              code: 'UNKNOWN_TOKEN_EXPRESSION',
              message: `${resolved.error} in token "${fullMatch}".`,
              jsonPath,
            });
          } else {
            diagnostics.push(...resolved.diagnostics);

            try {
              const formatted = formatScalarValue(resolved.value, formatter);
              recordPathOutput(tokenOutputsByPath, jsonPath, formatted);
              replacement = formatted;
              shouldRecordSpan = true;
            } catch (err) {
              diagnostics.push({
                severity: 'RED',
                code: 'TOKEN_FORMAT_ERROR',
                message: `${err instanceof Error ? err.message : String(err)} in token "${fullMatch}".`,
                jsonPath,
              });
            }
          }
        }
      }

      const spanStart = out.length;
      out += replacement;
      if (shouldRecordSpan && out.length > spanStart) {
        recordOutputSpan(outputSpansByPath, jsonPath, { start: spanStart, end: out.length });
      }
      lastIndex = match.index + fullMatch.length;
    }

    out += input.slice(lastIndex);
    return out;
  }

  function walk(node: unknown, jsonPath: string, isRoot: boolean): unknown {
    if (typeof node === 'string') {
      return compileString(node, jsonPath);
    }
    if (Array.isArray(node)) {
      return node.map((item, index) => {
        const itemPath = `${jsonPath}[${index}]`;
        if (jsonPath === 'scenarios' && isSkippedPlanCheckManifestEntry(item)) {
          return structuredClone(item);
        }
        return walk(item, itemPath, false);
      });
    }
    if (node && typeof node === 'object') {
      const out: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
        if (isRoot && (key === '$numericBindings' || key === '$templateMeta')) {
          continue;
        }
        const childPath = jsonPath ? `${jsonPath}.${key}` : key;
        out[key] = walk(val, childPath, false);
      }
      return out;
    }
    return node;
  }

  const compiled = walk(template, '', true);

  for (const binding of numericBindings) {
    const colonIdx = binding.expr.indexOf(':');
    if (colonIdx === -1) {
      diagnostics.push({
        severity: 'RED',
        code: 'INVALID_NUMERIC_BINDING',
        message: `Numeric binding expression "${binding.expr}" is missing ":".`,
        jsonPath: binding.path,
      });
      continue;
    }
    const namespace = binding.expr.slice(0, colonIdx).trim();
    const expression = binding.expr.slice(colonIdx + 1).trim();
    const resolved = resolveExpression(namespace, expression, ruleset, anchorKey, binding.path);
    if ('error' in resolved) {
      diagnostics.push({
        severity: 'RED',
        code: 'INVALID_NUMERIC_BINDING',
        message: `${resolved.error} in numeric binding "${binding.expr}".`,
        jsonPath: binding.path,
      });
      continue;
    }
    diagnostics.push(...resolved.diagnostics);

    if (typeof resolved.value !== 'number' || !Number.isFinite(resolved.value)) {
      diagnostics.push({
        severity: 'RED',
        code: 'INVALID_NUMERIC_BINDING',
        message: `Numeric binding "${binding.expr}" resolved to non-number value ${String(resolved.value)}.`,
        jsonPath: binding.path,
      });
      continue;
    }

    const didSet = setByPath(compiled, binding.path, resolved.value);
    if (!didSet) {
      diagnostics.push({
        severity: 'RED',
        code: 'NUMERIC_BINDING_PATH_NOT_FOUND',
        message: `Numeric binding target path "${binding.path}" does not exist in compiled output.`,
        jsonPath: binding.path,
      });
      continue;
    }

    appliedNumericBindings.push({
      path: binding.path,
      expr: binding.expr,
      value: resolved.value,
      ...(binding.format ? { format: binding.format } : {}),
      ...(binding.pairedProsePaths ? { pairedProsePaths: [...binding.pairedProsePaths] } : {}),
    });
  }

  return {
    compiled: compiled as T,
    diagnostics,
    appliedNumericBindings,
    tokenOutputsByPath,
    literalOutputsByPath,
    outputSpansByPath,
    ...(templateMeta ? { templateMeta } : {}),
  };
}

export function getValueByJsonPath(root: unknown, path: string): unknown {
  const segments = parseJsonPathSegments(path);
  let current: unknown = root;
  for (const seg of segments) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    if (typeof seg === 'number') {
      if (!Array.isArray(current)) return undefined;
      current = current[seg];
    } else {
      current = (current as Record<string, unknown>)[seg];
    }
  }
  return current;
}
