import type { RuleShiftAppId, SharedRulesetV1 } from './ruleset.schema';
import {
  formatAud,
  formatNumberValue,
  getValueByJsonPath,
  type AppliedNumericBinding,
  type OutputSpan,
  type TemplateMeta,
  type TokenDiagnostic,
} from './tokenEngine';

export type FindingSeverity = 'RED' | 'AMBER';
export type GateStatus = 'GREEN' | 'AMBER' | 'RED';

export interface SafetyFinding {
  severity: FindingSeverity;
  code: string;
  message: string;
  jsonPath: string;
  details?: Record<string, unknown>;
}

export interface SafetyReport {
  status: GateStatus;
  canExport: boolean;
  redCount: number;
  amberCount: number;
  findings: SafetyFinding[];
}

export const UNIVERSAL_BANNED_TERMS = [
  'Fee Disclosure Statement',
  'FDS',
  'RITC',
  'Duty of Disclosure',
  'VA Platinum',
  'VAP',
] as const;

export const PAPERTRAIL_VENDOR_BANNED_TERMS = [
  'Xtools+',
  'WealthSolver',
  'Risk Researcher',
] as const;

export const DEFAULT_HISTORICAL_EXEMPT_PATHS = [
  'dob',
  'healthNotes',
  'atoContributionHistory',
  'disclaimer',
] as const;

export interface DriftLinterOptions {
  appId: RuleShiftAppId;
  appliedNumericBindings?: AppliedNumericBinding[];
  tokenOutputsByPath?: Record<string, string[]>;
  literalOutputsByPath?: Record<string, string[]>;
  outputSpansByPath?: Record<string, OutputSpan[]>;
  templateMeta?: TemplateMeta;
  historicalExemptPaths?: string[];
  compileDiagnostics?: TokenDiagnostic[];
}

const FY_REGEX = /FY\d{4}[–-]\d{2}/g;
const ISO_DATE_REGEX = /\b\d{4}-\d{2}-\d{2}\b/g;
const AU_DATE_REGEX =
  /\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}\b/g;
const AU_SLASH_DATE_REGEX = /\b\d{1,2}\/\d{1,2}\/\d{4}\b/g;

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildBannedTermRegex(term: string): RegExp {
  const escaped = escapeRegExp(term);
  const startsWithWord = /^\w/.test(term);
  const endsWithWord = /\w$/.test(term);
  const prefix = startsWithWord ? '\\b' : '(?<!\\w)';
  const suffix = endsWithWord ? '\\b' : '(?!\\w)';
  return new RegExp(`${prefix}${escaped}${suffix}`, 'i');
}

function isHistoricalExemptPath(jsonPath: string, exemptPaths: string[]): boolean {
  for (const exempt of exemptPaths) {
    if (
      jsonPath === exempt ||
      jsonPath.endsWith(`.${exempt}`) ||
      jsonPath.includes(`.${exempt}.`) ||
      jsonPath.includes(`.${exempt}[`) ||
      jsonPath.startsWith(`${exempt}.`) ||
      jsonPath.startsWith(`${exempt}[`)
    ) {
      return true;
    }
  }
  return false;
}

function isSkippedPlanCheckManifestItem(node: unknown): boolean {
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    return false;
  }
  const rec = node as Record<string, unknown>;
  return rec.status === 'archived' || rec.file === null;
}

function maskOutputSpans(text: string, spans: OutputSpan[]): string {
  if (spans.length === 0) return text;
  const chars = text.split('');
  for (const span of spans) {
    const start = Math.max(0, Math.min(span.start, chars.length));
    const end = Math.max(start, Math.min(span.end, chars.length));
    for (let i = start; i < end; i += 1) {
      chars[i] = ' ';
    }
  }
  return chars.join('');
}

function stripKnownOutputs(text: string, outputs: string[]): string {
  let remaining = text;
  const sorted = [...outputs].sort((a, b) => b.length - a.length);
  for (const token of sorted) {
    if (token.length === 0) continue;
    remaining = remaining.split(token).join(' '.repeat(token.length));
  }
  return remaining;
}

export function buildSafetyReport(findings: SafetyFinding[]): SafetyReport {
  let redCount = 0;
  let amberCount = 0;
  for (const f of findings) {
    if (f.severity === 'RED') redCount += 1;
    else amberCount += 1;
  }
  const status: GateStatus = redCount > 0 ? 'RED' : amberCount > 0 ? 'AMBER' : 'GREEN';
  return {
    status,
    canExport: redCount === 0,
    redCount,
    amberCount,
    findings,
  };
}

export function runDriftLinter(
  compiled: unknown,
  ruleset: SharedRulesetV1,
  options: DriftLinterOptions,
): SafetyReport {
  const findings: SafetyFinding[] = [];
  const exemptPaths = options.historicalExemptPaths ?? [...DEFAULT_HISTORICAL_EXEMPT_PATHS];
  const tokenOutputs = options.tokenOutputsByPath ?? {};
  const literalOutputs = options.literalOutputsByPath ?? {};
  const outputSpans = options.outputSpansByPath;
  const bannedTerms =
    options.appId === 'papertrail'
      ? [...UNIVERSAL_BANNED_TERMS, ...PAPERTRAIL_VENDOR_BANNED_TERMS]
      : [...UNIVERSAL_BANNED_TERMS];
  const bannedMatchers = bannedTerms.map((term) => ({
    term,
    regex: buildBannedTermRegex(term),
  }));

  if (options.compileDiagnostics) {
    for (const diag of options.compileDiagnostics) {
      findings.push({
        severity: diag.severity,
        code: diag.code,
        message: diag.message,
        jsonPath: diag.jsonPath,
        ...(diag.details ? { details: diag.details } : {}),
      });
    }
  }

  function scanString(text: string, jsonPath: string): void {
    // 1. Unresolved token markers
    if (text.includes('{{') || text.includes('}}')) {
      findings.push({
        severity: 'RED',
        code: 'UNRESOLVED_TOKEN',
        message: `Unresolved template token detected at "${jsonPath}".`,
        jsonPath,
        details: { snippet: text.slice(0, 140) },
      });
    }

    // 2. Banned compliance & brand terms (universal + app-specific)
    for (const { term, regex } of bannedMatchers) {
      if (regex.test(text)) {
        findings.push({
          severity: 'RED',
          code: 'BANNED_TERM_DETECTED',
          message: `Banned term "${term}" detected in ${options.appId} content at "${jsonPath}".`,
          jsonPath,
          details: { term, appId: options.appId },
        });
      }
    }

    // Skip FY/date drift checks for historical exempt paths
    if (isHistoricalExemptPath(jsonPath, exemptPaths)) {
      return;
    }

    let residual: string;
    if (outputSpans && Object.prototype.hasOwnProperty.call(outputSpans, jsonPath)) {
      residual = maskOutputSpans(text, outputSpans[jsonPath]);
    } else if (outputSpans) {
      residual = text;
    } else {
      const knownOutputs = [
        ...(tokenOutputs[jsonPath] ?? []),
        ...(literalOutputs[jsonPath] ?? []),
      ];
      residual = knownOutputs.length > 0 ? stripKnownOutputs(text, knownOutputs) : text;
    }

    // 3. Stray hardcoded FY strings not matching effectiveFy
    const fyMatches = residual.match(FY_REGEX) ?? [];
    for (const fy of fyMatches) {
      if (fy !== ruleset.effectiveFy) {
        findings.push({
          severity: 'RED',
          code: 'STRAY_FY_REFERENCE',
          message: `Stray financial year "${fy}" does not match active ruleset effectiveFy "${ruleset.effectiveFy}".`,
          jsonPath,
          details: { found: fy, expected: ruleset.effectiveFy },
        });
      }
    }

    // 4. Stray raw calendar dates not wrapped in {{date:...}} or {{lit:...}}
    const isoMatches = residual.match(ISO_DATE_REGEX) ?? [];
    for (const dateStr of isoMatches) {
      findings.push({
        severity: 'AMBER',
        code: 'STRAY_DATE_REFERENCE',
        message: `Hardcoded calendar date "${dateStr}" is not tokenized or wrapped in {{lit:...}}.`,
        jsonPath,
        details: { found: dateStr },
      });
    }

    const auMatches = residual.match(AU_DATE_REGEX) ?? [];
    for (const dateStr of auMatches) {
      findings.push({
        severity: 'AMBER',
        code: 'STRAY_DATE_REFERENCE',
        message: `Hardcoded calendar date "${dateStr}" is not tokenized or wrapped in {{lit:...}}.`,
        jsonPath,
        details: { found: dateStr },
      });
    }

    const slashMatches = residual.match(AU_SLASH_DATE_REGEX) ?? [];
    for (const dateStr of slashMatches) {
      findings.push({
        severity: 'AMBER',
        code: 'STRAY_DATE_REFERENCE',
        message: `Hardcoded calendar date "${dateStr}" is not tokenized or wrapped in {{lit:...}}.`,
        jsonPath,
        details: { found: dateStr },
      });
    }
  }

  function walk(node: unknown, jsonPath: string): void {
    if (typeof node === 'string') {
      scanString(node, jsonPath);
      return;
    }
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i += 1) {
        const item = node[i];
        if (jsonPath === 'scenarios' && isSkippedPlanCheckManifestItem(item)) {
          continue;
        }
        walk(item, `${jsonPath}[${i}]`);
      }
      return;
    }
    if (node && typeof node === 'object') {
      for (const [key, val] of Object.entries(node as Record<string, unknown>)) {
        const childPath = jsonPath ? `${jsonPath}.${key}` : key;
        walk(val, childPath);
      }
    }
  }

  walk(compiled, '');

  // 5. Prose-vs-scoring math parity check for numeric bindings
  if (options.appliedNumericBindings) {
    for (const binding of options.appliedNumericBindings) {
      if (!binding.pairedProsePaths || binding.pairedProsePaths.length === 0) {
        continue;
      }
      const expectedText = formatNumberValue(binding.value, binding.format ?? 'aud');
      for (const prosePath of binding.pairedProsePaths) {
        const proseVal = getValueByJsonPath(compiled, prosePath);
        if (typeof proseVal !== 'string' || !proseVal.includes(expectedText)) {
          findings.push({
            severity: 'RED',
            code: 'PROSE_SCORING_MISMATCH',
            message: `Numeric binding "${binding.path}" (${expectedText}) is missing or mismatched in paired prose at "${prosePath}".`,
            jsonPath: prosePath,
            details: { bindingPath: binding.path, expectedText, value: binding.value },
          });
        }
      }
    }
  }

  // 6. Stale baseline retention/rollover/balance sentinel check for PaperTrail ticket-02
  if (
    options.appId === 'papertrail' &&
    compiled &&
    typeof compiled === 'object' &&
    (compiled as Record<string, unknown>).id === 'ticket-02'
  ) {
    const t2 = ruleset.practicePolicy.papertrail.ticket02;
    const partialRollover = t2.legacyBalanceAud - t2.minInsuranceRetentionAud;
    const baselineChanged =
      t2.minInsuranceRetentionAud !== 6000 || t2.legacyBalanceAud !== 142000;
    if (
      baselineChanged &&
      t2.minInsuranceRetentionAud >= 0 &&
      t2.minInsuranceRetentionAud <= t2.legacyBalanceAud
    ) {
      const currentValues = new Set([
        t2.minInsuranceRetentionAud,
        partialRollover,
        t2.legacyBalanceAud,
      ]);
      const staleSentinels: string[] = [];
      if (!currentValues.has(6000)) staleSentinels.push('$6,000');
      if (!currentValues.has(136000)) staleSentinels.push('$136,000');
      if (!currentValues.has(142000)) staleSentinels.push('$142,000');

      const stalePaths = [
        'evidence.tab1WorkOrder.opsPolicyCard.rules[1].ruleText',
        'evidence.tab1WorkOrder.crmSnapshot.accountsTable.rows[0][2]',
        'evidence.tab2ComplianceFile.documents[2].fields[2].value',
        'evidence.tab2ComplianceFile.documents[2].fields[3].value',
        'stages.stage2.configFields[1].debriefExplanation',
        'stages.stage2.configFields[2].helperText',
        'stages.stage2.configFields[2].debriefExplanation',
        'stages.stage2.sequenceSteps[0].label',
        'stages.stage2.sequenceDebrief',
        'stages.stage3.modelEscalationNote',
      ];
      for (const p of stalePaths) {
        const v = getValueByJsonPath(compiled, p);
        if (typeof v !== 'string') continue;
        const hit = staleSentinels.find((s) => v.includes(s));
        if (hit) {
          findings.push({
            severity: 'RED',
            code: 'PROSE_SCORING_MISMATCH',
            message: `Stale FY2026–27 baseline value (${hit}) lingered at "${p}" after ticket-02 policy changed (balance ${formatAud(t2.legacyBalanceAud)}, retention ${formatAud(t2.minInsuranceRetentionAud)}).`,
            jsonPath: p,
            details: {
              staleSentinel: hit,
              currentRetentionAud: t2.minInsuranceRetentionAud,
              currentBalanceAud: t2.legacyBalanceAud,
            },
          });
        }
      }
    }
  }

  // 7. Complex derived-modelling AMBER guard (PlanCheck case-02 / flagged templates)
  const metaId =
    compiled && typeof compiled === 'object' && (compiled as Record<string, unknown>).meta
      ? ((compiled as Record<string, unknown>).meta as Record<string, unknown>).id
      : undefined;
  if (
    options.templateMeta?.hasComplexDerivedModelling === true ||
    (options.appId === 'plancheck' && metaId === 'case-02')
  ) {
    findings.push({
      severity: 'AMBER',
      code: 'COMPLEX_DERIVED_MODELLING_REVIEW',
      message:
        options.templateMeta?.complexModellingReason ??
        'Scenario contains complex derived modelling (e.g. Age Pension taper, CGT waterfall, or multi-decade projections). Route through the Free-AI Prompt Kit before publishing.',
      jsonPath: 'meta.id',
      details: { appId: options.appId, scenarioId: metaId ?? null },
    });
  }

  return buildSafetyReport(findings);
}
