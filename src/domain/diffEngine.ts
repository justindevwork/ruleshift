export interface DiffEntry {
  jsonPath: string;
  before: string;
  after: string;
  kind: 'changed' | 'added' | 'removed';
}

function formatScalar(value: unknown): string {
  if (value === undefined) return '—';
  if (value === null) return 'null';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Computes a deterministic, leaf-level diff between a baseline JSON object
 * and a compiled output object.
 */
export function computeJsonDiff(baseline: unknown, compiled: unknown): DiffEntry[] {
  const entries: DiffEntry[] = [];

  function walk(left: unknown, right: unknown, path: string): void {
    if (Object.is(left, right)) {
      return;
    }

    if (Array.isArray(left) && Array.isArray(right)) {
      const maxLen = Math.max(left.length, right.length);
      for (let i = 0; i < maxLen; i += 1) {
        const itemPath = `${path}[${i}]`;
        if (i >= left.length) {
          entries.push({
            jsonPath: itemPath,
            before: '—',
            after: formatScalar(right[i]),
            kind: 'added',
          });
        } else if (i >= right.length) {
          entries.push({
            jsonPath: itemPath,
            before: formatScalar(left[i]),
            after: '—',
            kind: 'removed',
          });
        } else {
          walk(left[i], right[i], itemPath);
        }
      }
      return;
    }

    if (isPlainObject(left) && isPlainObject(right)) {
      const keys = Array.from(new Set([...Object.keys(left), ...Object.keys(right)]));
      for (const key of keys) {
        const childPath = path ? `${path}.${key}` : key;
        const hasLeft = Object.prototype.hasOwnProperty.call(left, key);
        const hasRight = Object.prototype.hasOwnProperty.call(right, key);
        if (!hasLeft && hasRight) {
          entries.push({
            jsonPath: childPath,
            before: '—',
            after: formatScalar(right[key]),
            kind: 'added',
          });
        } else if (hasLeft && !hasRight) {
          entries.push({
            jsonPath: childPath,
            before: formatScalar(left[key]),
            after: '—',
            kind: 'removed',
          });
        } else {
          walk(left[key], right[key], childPath);
        }
      }
      return;
    }

    entries.push({
      jsonPath: path || '(root)',
      before: formatScalar(left),
      after: formatScalar(right),
      kind: 'changed',
    });
  }

  walk(baseline, compiled, '');
  return entries;
}
