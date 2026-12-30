import {
  AI_FIELD_MAP,
  getAllowedFieldDescriptors,
  type AiFieldDescriptor,
  type AiUpdateScope,
} from './aiAssistPrompt';
import type { SharedRulesetV1 } from './ruleset.schema';
import { formatAud, getValueByJsonPath, parseIsoDate } from './tokenEngine';

export type AiProposedStatus = 'legislated' | 'indexed' | 'unverified';

export interface AiProposedChange {
  field: string;
  proposedValue: string | number;
  sourceUrl?: string;
  effectiveDate?: string;
  status?: AiProposedStatus;
  note?: string;
}

export interface AiImportEnvelopeV1 {
  format: 'ruleshift_ai_update_v1';
  scope?: AiUpdateScope;
  targetFy?: string;
  summary?: string;
  changes: AiProposedChange[];
}

export interface StagedChangeRow {
  field: string;
  label: string;
  kind: AiFieldDescriptor['kind'];
  currentValue: string | number;
  proposedValue: string | number;
  currentDisplay: string;
  proposedDisplay: string;
  sourceUrl: string | null;
  sourceDomain: string | null;
  hasTrustedSource: boolean;
  status: AiProposedStatus;
  note: string | null;
  warnings: string[];
  blocked: boolean;
  approved: boolean;
}

export interface IgnoredFieldNotice {
  field: string;
  reason: string;
}

export interface AiStagedReviewResult {
  ok: boolean;
  error?: string;
  summary?: string;
  targetFy?: string;
  rows: StagedChangeRow[];
  ignoredFields: IgnoredFieldNotice[];
  unchangedCount: number;
}

const FY_REGEX = /^FY(\d{4})–(\d{2})$/;
const TRUSTED_GOV_HOST_RE =
  /(?:^|\.)(?:ato|servicesaustralia|asic|legislation)\.gov\.au$/i;
const DANGEROUS_PATH_SEGMENTS = new Set(['__proto__', 'constructor', 'prototype']);
const PLACEHOLDER_URL_RE = /(?:\.\.\.|\u2026|[\[\]<>]|%e2%80%a6|%5b|%5d|%3c|%3e)/i;

function parseFyStartYear(fy: string): { startYear: number; endShort: number } | null {
  const match = FY_REGEX.exec(fy);
  if (!match) return null;
  const startYear = Number(match[1]);
  const endShort = Number(match[2]);
  if ((startYear + 1) % 100 !== endShort) return null;
  return { startYear, endShort };
}

function checkFyDateAlignment(
  effectiveFy: string,
  fyStartDate: string,
  fyEndDate: string,
  prevFyEndDate: string,
): string | null {
  const parsed = parseFyStartYear(effectiveFy);
  if (!parsed) {
    return `Financial Year "${effectiveFy}" has mismatched start/end years (expected FY${String(fyStartDate).slice(0, 4)}–${String((Number(String(fyStartDate).slice(0, 4)) + 1) % 100).padStart(2, '0')}).`;
  }
  const { startYear } = parsed;
  const expectedStart = `${startYear}-07-01`;
  const expectedEnd = `${startYear + 1}-06-30`;
  const expectedPrevEnd = `${startYear}-06-30`;
  const mismatches: string[] = [];
  if (fyStartDate !== expectedStart) {
    mismatches.push(`fyStartDate expected ${expectedStart} (got ${fyStartDate})`);
  }
  if (fyEndDate !== expectedEnd) {
    mismatches.push(`fyEndDate expected ${expectedEnd} (got ${fyEndDate})`);
  }
  if (prevFyEndDate !== expectedPrevEnd) {
    mismatches.push(`prevFyEndDate expected ${expectedPrevEnd} (got ${prevFyEndDate})`);
  }
  return mismatches.length > 0
    ? `Dates do not align with ${effectiveFy}: ${mismatches.join('; ')}.`
    : null;
}

function hasDangerousSegment(path: string): boolean {
  const pattern = /([^[.\]]+)|\[(\d+)\]/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(path)) !== null) {
    if (match[1] !== undefined && DANGEROUS_PATH_SEGMENTS.has(match[1])) {
      return true;
    }
  }
  return false;
}

function stripUnquotedLineComments(input: string): string {
  let out = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    const next = input[i + 1];

    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }

    if (ch === '/' && next === '/') {
      while (i < input.length && input[i] !== '\n') {
        i += 1;
      }
      if (i < input.length && input[i] === '\n') {
        out += '\n';
      }
      continue;
    }

    out += ch;
  }

  return out;
}

export function isTrustedGovAuUrl(rawUrl: unknown): {
  trusted: boolean;
  normalizedUrl: string | null;
  domain: string | null;
} {
  if (typeof rawUrl !== 'string' || rawUrl.trim().length === 0) {
    return { trusted: false, normalizedUrl: null, domain: null };
  }
  const trimmed = rawUrl.trim();
  if (PLACEHOLDER_URL_RE.test(trimmed)) {
    return { trusted: false, normalizedUrl: null, domain: null };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { trusted: false, normalizedUrl: null, domain: parsed.hostname || null };
    }
    const strippedPath = parsed.pathname.replace(/\/+$/, '');
    if (
      strippedPath.length === 0 ||
      PLACEHOLDER_URL_RE.test(parsed.pathname) ||
      PLACEHOLDER_URL_RE.test(parsed.href)
    ) {
      return { trusted: false, normalizedUrl: null, domain: parsed.hostname };
    }
    const trusted = TRUSTED_GOV_HOST_RE.test(parsed.hostname);
    return {
      trusted,
      normalizedUrl: trusted ? parsed.toString() : null,
      domain: parsed.hostname,
    };
  } catch {
    return { trusted: false, normalizedUrl: null, domain: null };
  }
}

function tryParseCandidateObject(candidate: string): { ok: true; data: unknown } | { ok: false; error: string } {
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return {
      ok: false,
      error: 'Could not find a JSON object in the pasted text. Copy the full JSON reply from your AI tool.',
    };
  }
  const sliced = candidate.slice(firstBrace, lastBrace + 1);
  const withoutComments = stripUnquotedLineComments(sliced);
  const sanitized = withoutComments.replace(/,\s*([}\]])/g, '$1');
  try {
    return { ok: true, data: JSON.parse(sanitized) };
  } catch (err) {
    return {
      ok: false,
      error: `Could not read the pasted JSON (${err instanceof Error ? err.message : 'syntax error'}). Check for missing quotes or brackets.`,
    };
  }
}

/**
 * Forgiving JSON extractor for AI chat copy-paste output.
 * Inspects multiple fenced code blocks (preferring one containing "changes"),
 * strips unquoted // comments and trailing commas, and ignores surrounding prose.
 */
export function extractJsonObject(rawText: string): { ok: true; data: unknown } | { ok: false; error: string } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste the AI JSON response before reviewing changes.' };
  }

  const fenceBlocks: string[] = [];
  const fenceRe = /```(?:json)?\s*([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = fenceRe.exec(trimmed)) !== null) {
    const body = match[1].trim();
    if (body.length > 0) {
      fenceBlocks.push(body);
    }
  }

  // Prioritize fenced blocks containing "changes", then remaining fenced blocks, then raw text
  const prioritized = [
    ...fenceBlocks.filter((b) => b.includes('"changes"')),
    ...fenceBlocks.filter((b) => !b.includes('"changes"')),
  ];

  let lastError: string | null = null;
  for (const block of prioritized) {
    const parsed = tryParseCandidateObject(block);
    if (parsed.ok) return parsed;
    lastError = parsed.error;
  }

  const rawAttempt = tryParseCandidateObject(trimmed);
  if (rawAttempt.ok) return rawAttempt;

  return {
    ok: false,
    error: lastError ?? rawAttempt.error,
  };
}

function formatFieldDisplay(value: unknown, kind: AiFieldDescriptor['kind']): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (kind === 'aud') return formatAud(Math.round(value), 0);
    if (kind === 'aud_2dp') return formatAud(value, 2);
    if (kind === 'pct') return `${Number.isInteger(value) ? value : Number(value.toFixed(2))}%`;
    return String(value);
  }
  return value === undefined || value === null ? '—' : String(value);
}

function coerceFieldValue(
  rawValue: unknown,
  descriptor: AiFieldDescriptor,
): { ok: true; value: string | number; coercedNote?: string } | { ok: false; error: string } {
  if (descriptor.kind === 'fy') {
    if (typeof rawValue !== 'string') {
      return { ok: false, error: 'Financial Year must be text such as FY2027–28.' };
    }
    const normalized = rawValue.trim().replace(/-/g, '–');
    if (!FY_REGEX.test(normalized)) {
      return { ok: false, error: `Invalid Financial Year format "${rawValue}". Expected FY20XX–XX.` };
    }
    return { ok: true, value: normalized };
  }

  if (descriptor.kind === 'iso_date') {
    if (typeof rawValue !== 'string') {
      return { ok: false, error: 'Date must be in YYYY-MM-DD format.' };
    }
    const cleaned = rawValue.trim();
    try {
      parseIsoDate(cleaned);
      return { ok: true, value: cleaned };
    } catch {
      return { ok: false, error: `Invalid calendar date "${rawValue}". Expected YYYY-MM-DD.` };
    }
  }

  if (descriptor.kind === 'string') {
    if (typeof rawValue !== 'string' || rawValue.trim().length === 0) {
      return { ok: false, error: 'Value must be non-empty text.' };
    }
    return { ok: true, value: rawValue.trim() };
  }

  // Numeric fields (aud, aud_2dp, pct, int)
  let num: number;
  let coercedNote: string | undefined;
  if (typeof rawValue === 'number') {
    num = rawValue;
  } else if (typeof rawValue === 'string') {
    const stripped = rawValue.trim().replace(/[$,%\s]/g, '');
    if (stripped.length === 0) {
      return { ok: false, error: `Value "${rawValue}" is not a valid number.` };
    }
    num = Number(stripped);
    coercedNote = `Converted formatted text "${rawValue}" to a number.`;
  } else {
    return { ok: false, error: 'Expected a numeric value.' };
  }

  if (!Number.isFinite(num)) {
    return { ok: false, error: `Value "${String(rawValue)}" is not a valid number.` };
  }

  if (descriptor.kind === 'int' && !Number.isInteger(num)) {
    return { ok: false, error: `Expected a whole number (got ${num}).` };
  }

  return { ok: true, value: num, ...(coercedNote ? { coercedNote } : {}) };
}

function setByPathImmutable(root: unknown, path: string, value: unknown): void {
  if (hasDangerousSegment(path)) {
    throw new Error(`Disallowed property segment in field path "${path}".`);
  }
  const segments: Array<string | number> = [];
  const pattern = /([^[.\]]+)|\[(\d+)\]/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(path)) !== null) {
    if (match[1] !== undefined) segments.push(match[1]);
    else if (match[2] !== undefined) segments.push(Number(match[2]));
  }
  let current: unknown = root;
  for (let i = 0; i < segments.length - 1; i += 1) {
    const seg = segments[i];
    if (typeof seg === 'number' && Array.isArray(current)) {
      current = current[seg];
    } else if (current && typeof current === 'object') {
      current = (current as Record<string, unknown>)[String(seg)];
    }
  }
  const last = segments[segments.length - 1];
  if (typeof last === 'number' && Array.isArray(current)) {
    current[last] = value;
  } else if (current && typeof current === 'object') {
    (current as Record<string, unknown>)[String(last)] = value;
  }
}

export function parseAiUpdateInput(
  rawText: string,
  currentRuleset: SharedRulesetV1,
  expectedScope: AiUpdateScope,
): AiStagedReviewResult {
  const extracted = extractJsonObject(rawText);
  if (!extracted.ok) {
    return {
      ok: false,
      error: extracted.error,
      rows: [],
      ignoredFields: [],
      unchangedCount: 0,
    };
  }

  const parsed = extracted.data;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'Pasted JSON must be an object.',
      rows: [],
      ignoredFields: [],
      unchangedCount: 0,
    };
  }

  const rec = parsed as Record<string, unknown>;

  // Friendly nudge if user pasted a full team ruleset file instead of an AI envelope
  if (rec.schemaVersion === 1 && rec.atoStatutory && rec.servicesAustralia && !Array.isArray(rec.changes)) {
    return {
      ok: false,
      error:
        'This looks like a full Team Ruleset file rather than an AI Assist response. Use "Share / Import Ruleset" to import a full ruleset file.',
      rows: [],
      ignoredFields: [],
      unchangedCount: 0,
    };
  }

  if (!Array.isArray(rec.changes)) {
    return {
      ok: false,
      error:
        'Missing "changes" list in the AI response. Make sure you copied the full JSON block generated by the AI Assist prompt.',
      rows: [],
      ignoredFields: [],
      unchangedCount: 0,
    };
  }

  const allowedForScope = new Set(getAllowedFieldDescriptors(expectedScope).map((f) => f.path));
  const rows: StagedChangeRow[] = [];
  const ignoredFields: IgnoredFieldNotice[] = [];
  const seenFields = new Set<string>();
  let unchangedCount = 0;

  for (const item of rec.changes) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const change = item as Record<string, unknown>;
    const field = typeof change.field === 'string' ? change.field.trim() : '';
    if (!field) continue;

    if (seenFields.has(field)) {
      ignoredFields.push({ field, reason: 'Duplicate entry in AI response was skipped.' });
      continue;
    }
    seenFields.add(field);

    // Hard Policy Lock: never allow practicePolicy or immutable metadata
    if (
      field.startsWith('practicePolicy') ||
      field === 'schemaVersion' ||
      field === 'rulesetId' ||
      field === 'isSyntheticTestFixture'
    ) {
      ignoredFields.push({
        field,
        reason: 'Office policy and internal metadata cannot be modified by AI Assist.',
      });
      continue;
    }

    const descriptor = Object.prototype.hasOwnProperty.call(AI_FIELD_MAP, field)
      ? AI_FIELD_MAP[field]
      : undefined;
    if (!descriptor || hasDangerousSegment(field)) {
      ignoredFields.push({
        field,
        reason: 'Unrecognised field name (not part of the statutory allowlist).',
      });
      continue;
    }

    if (!allowedForScope.has(field)) {
      ignoredFields.push({
        field: descriptor.label,
        reason: 'Outside the selected update scope and safely ignored.',
      });
      continue;
    }

    const currentValue = getValueByJsonPath(currentRuleset, field) as string | number;
    const coerced = coerceFieldValue(change.proposedValue, descriptor);
    if (!coerced.ok) {
      rows.push({
        field,
        label: descriptor.label,
        kind: descriptor.kind,
        currentValue,
        proposedValue: String(change.proposedValue ?? ''),
        currentDisplay: formatFieldDisplay(currentValue, descriptor.kind),
        proposedDisplay: String(change.proposedValue ?? 'Invalid'),
        sourceUrl: null,
        sourceDomain: null,
        hasTrustedSource: false,
        status: 'unverified',
        note: typeof change.note === 'string' ? change.note : null,
        warnings: [coerced.error],
        blocked: true,
        approved: false,
      });
      continue;
    }

    if (Object.is(currentValue, coerced.value)) {
      unchangedCount += 1;
      continue;
    }

    const warnings: string[] = [];
    if (coerced.coercedNote) {
      warnings.push(coerced.coercedNote);
    }

    // Numeric sanity bounds
    let blocked = false;
    if (typeof coerced.value === 'number') {
      if (descriptor.min !== undefined && coerced.value < descriptor.min) {
        warnings.push(
          `Value (${formatFieldDisplay(coerced.value, descriptor.kind)}) is below expected range (${formatFieldDisplay(descriptor.min, descriptor.kind)}).`,
        );
        blocked = true;
      }
      if (descriptor.max !== undefined && coerced.value > descriptor.max) {
        warnings.push(
          `Value (${formatFieldDisplay(coerced.value, descriptor.kind)}) is above expected range (${formatFieldDisplay(descriptor.max, descriptor.kind)}).`,
        );
        blocked = true;
      }
      if (
        !blocked &&
        descriptor.maxJumpPct !== undefined &&
        typeof currentValue === 'number' &&
        currentValue > 0
      ) {
        const jumpPct = Math.abs(((coerced.value - currentValue) / currentValue) * 100);
        if (jumpPct > descriptor.maxJumpPct) {
          warnings.push(
            `Large single-update change (${jumpPct.toFixed(0)}%) — verify carefully against official source.`,
          );
        }
      }
    }

    const rawStatus = change.status;
    const status: AiProposedStatus =
      rawStatus === 'legislated' || rawStatus === 'indexed' || rawStatus === 'unverified'
        ? rawStatus
        : 'unverified';

    const sourceCheck = isTrustedGovAuUrl(change.sourceUrl);
    const isDateOrLabel =
      descriptor.kind === 'fy' || descriptor.kind === 'iso_date' || descriptor.kind === 'string';

    if (change.sourceUrl && !sourceCheck.trusted) {
      warnings.push(
        `Source (${sourceCheck.domain ?? 'invalid URL'}) is not an official .gov.au site — verify manually.`,
      );
    } else if (!sourceCheck.trusted && !isDateOrLabel) {
      warnings.push('No official .gov.au source link provided — verify manually before approving.');
    }

    if (status === 'unverified') {
      warnings.push('Marked unverified by AI — check against official source before approving.');
    }

    // All staged AI rows default to unticked — require explicit human verification before applying
    rows.push({
      field,
      label: descriptor.label,
      kind: descriptor.kind,
      currentValue,
      proposedValue: coerced.value,
      currentDisplay: formatFieldDisplay(currentValue, descriptor.kind),
      proposedDisplay: formatFieldDisplay(coerced.value, descriptor.kind),
      sourceUrl: sourceCheck.normalizedUrl,
      sourceDomain: sourceCheck.domain,
      hasTrustedSource: sourceCheck.trusted,
      status,
      note: typeof change.note === 'string' && change.note.trim() ? change.note.trim() : null,
      warnings,
      blocked,
      approved: false,
    });
  }

  // Cross-field sanity checks on combined proposed state
  const proposedMap = new Map(rows.map((r) => [r.field, r]));

  // (a) effectiveFy alignment with fyStartDate, fyEndDate, and prevFyEndDate
  const fyKeys = ['effectiveFy', 'fyStartDate', 'fyEndDate', 'prevFyEndDate'] as const;
  if (fyKeys.some((k) => proposedMap.has(k))) {
    const effFy = String(proposedMap.get('effectiveFy')?.proposedValue ?? currentRuleset.effectiveFy);
    const effStart = String(proposedMap.get('fyStartDate')?.proposedValue ?? currentRuleset.fyStartDate);
    const effEnd = String(proposedMap.get('fyEndDate')?.proposedValue ?? currentRuleset.fyEndDate);
    const effPrevEnd = String(
      proposedMap.get('prevFyEndDate')?.proposedValue ?? currentRuleset.prevFyEndDate,
    );
    const fyAlignError = checkFyDateAlignment(effFy, effStart, effEnd, effPrevEnd);
    if (fyAlignError) {
      for (const k of fyKeys) {
        const row = proposedMap.get(k);
        if (row) {
          row.warnings.push(fyAlignError);
          row.blocked = true;
          row.approved = false;
        }
      }
    }
  }

  const effFull =
    (proposedMap.get('servicesAustralia.homeownerCouple.assetsFullThresholdAud')?.proposedValue as
      | number
      | undefined) ?? currentRuleset.servicesAustralia.homeownerCouple.assetsFullThresholdAud;
  const effCutoff =
    (proposedMap.get('servicesAustralia.homeownerCouple.assetsCutoffAud')?.proposedValue as
      | number
      | undefined) ?? currentRuleset.servicesAustralia.homeownerCouple.assetsCutoffAud;
  if (typeof effFull === 'number' && typeof effCutoff === 'number' && effFull >= effCutoff) {
    for (const key of [
      'servicesAustralia.homeownerCouple.assetsFullThresholdAud',
      'servicesAustralia.homeownerCouple.assetsCutoffAud',
    ]) {
      const row = proposedMap.get(key);
      if (row) {
        row.warnings.push('Full Pension Assets Limit must be lower than the Part Pension Cut-off.');
        row.blocked = true;
        row.approved = false;
      }
    }
  }

  const effDeemLow =
    (proposedMap.get('servicesAustralia.deemingCoupleCombined.lowerRatePct')?.proposedValue as
      | number
      | undefined) ?? currentRuleset.servicesAustralia.deemingCoupleCombined.lowerRatePct;
  const effDeemHigh =
    (proposedMap.get('servicesAustralia.deemingCoupleCombined.upperRatePct')?.proposedValue as
      | number
      | undefined) ?? currentRuleset.servicesAustralia.deemingCoupleCombined.upperRatePct;
  if (typeof effDeemLow === 'number' && typeof effDeemHigh === 'number' && effDeemLow >= effDeemHigh) {
    for (const key of [
      'servicesAustralia.deemingCoupleCombined.lowerRatePct',
      'servicesAustralia.deemingCoupleCombined.upperRatePct',
    ]) {
      const row = proposedMap.get(key);
      if (row) {
        row.warnings.push('Deeming Lower Rate must be lower than Deeming Upper Rate.');
        row.blocked = true;
        row.approved = false;
      }
    }
  }

  const effCcCap =
    (proposedMap.get('atoStatutory.concessionalCapAud')?.proposedValue as number | undefined) ??
    currentRuleset.atoStatutory.concessionalCapAud;
  const effAnnualNcc =
    (proposedMap.get('atoStatutory.nonConcessionalAnnualCapAud')?.proposedValue as
      | number
      | undefined) ?? currentRuleset.atoStatutory.nonConcessionalAnnualCapAud;
  const effBringForward =
    (proposedMap.get('atoStatutory.nonConcessionalBringForward3YrAud')?.proposedValue as
      | number
      | undefined) ?? currentRuleset.atoStatutory.nonConcessionalBringForward3YrAud;

  // (b) AMBER warning when nonConcessionalAnnualCapAud !== concessionalCapAud * 4
  if (
    typeof effCcCap === 'number' &&
    typeof effAnnualNcc === 'number' &&
    effAnnualNcc !== effCcCap * 4
  ) {
    const nccWarning = `Annual NCC Cap (${formatAud(effAnnualNcc)}) is normally 4× the Concessional Cap (${formatAud(effCcCap * 4)}). Confirm before applying.`;
    for (const key of [
      'atoStatutory.nonConcessionalAnnualCapAud',
      'atoStatutory.concessionalCapAud',
    ]) {
      const row = proposedMap.get(key);
      if (row) {
        row.warnings.push(nccWarning);
        row.approved = false;
      }
    }
  }

  if (
    typeof effAnnualNcc === 'number' &&
    typeof effBringForward === 'number' &&
    effBringForward !== effAnnualNcc * 3
  ) {
    const bfRow = proposedMap.get('atoStatutory.nonConcessionalBringForward3YrAud');
    if (bfRow) {
      bfRow.warnings.push(
        `3-Year Bring-Forward (${formatAud(effBringForward)}) is normally 3× the Annual NCC Cap (${formatAud(effAnnualNcc * 3)}).`,
      );
      bfRow.approved = false;
    }
  }

  return {
    ok: true,
    summary: typeof rec.summary === 'string' ? rec.summary.trim() : undefined,
    targetFy: typeof rec.targetFy === 'string' ? rec.targetFy.trim() : undefined,
    rows,
    ignoredFields,
    unchangedCount,
  };
}

export function applyApprovedChanges(
  currentRuleset: SharedRulesetV1,
  rows: StagedChangeRow[],
): SharedRulesetV1 {
  const next = structuredClone(currentRuleset);
  let appliedAny = false;
  let touchedFyDates = false;
  const fyKeySet = new Set(['effectiveFy', 'fyStartDate', 'fyEndDate', 'prevFyEndDate']);

  for (const row of rows) {
    if (!row.approved || row.blocked) continue;
    if (
      hasDangerousSegment(row.field) ||
      !Object.prototype.hasOwnProperty.call(AI_FIELD_MAP, row.field)
    ) {
      continue;
    }
    setByPathImmutable(next, row.field, row.proposedValue);
    appliedAny = true;
    if (fyKeySet.has(row.field)) {
      touchedFyDates = true;
    }
  }

  if (appliedAny) {
    // Re-validate cross-field invariants on the approved-only subset before returning
    if (
      next.servicesAustralia.homeownerCouple.assetsFullThresholdAud >=
      next.servicesAustralia.homeownerCouple.assetsCutoffAud
    ) {
      throw new Error(
        'Approved changes violate invariant: Full Pension Assets Limit must be lower than Part Pension Cut-off.',
      );
    }
    if (
      next.servicesAustralia.deemingCoupleCombined.lowerRatePct >=
      next.servicesAustralia.deemingCoupleCombined.upperRatePct
    ) {
      throw new Error(
        'Approved changes violate invariant: Deeming Lower Rate must be lower than Deeming Upper Rate.',
      );
    }
    if (touchedFyDates) {
      const fyError = checkFyDateAlignment(
        next.effectiveFy,
        next.fyStartDate,
        next.fyEndDate,
        next.prevFyEndDate,
      );
      if (fyError) {
        throw new Error(`Approved changes violate FY-date alignment: ${fyError}`);
      }
    }

    next.isSyntheticTestFixture = false;
    const fySlug = next.effectiveFy.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    next.rulesetId = `au-fp-${fySlug}-verified`;
  }

  return next;
}
