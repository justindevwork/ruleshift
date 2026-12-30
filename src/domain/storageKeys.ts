export const RULESHIFT_STORAGE_PREFIX = 'ruleshift_v1_' as const;

export function getRuleShiftStorageKey(key: string): string {
  const normalized = key.startsWith(RULESHIFT_STORAGE_PREFIX)
    ? key.slice(RULESHIFT_STORAGE_PREFIX.length)
    : key;
  return `${RULESHIFT_STORAGE_PREFIX}${normalized}`;
}
