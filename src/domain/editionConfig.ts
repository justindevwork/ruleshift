export type RuleShiftEdition = 'portfolio' | 'company';

export interface EditionConfig {
  edition: RuleShiftEdition;
  isCompanyEdition: boolean;
  showOptionalBrandPanel: boolean;
  companyScormCss: string | null;
}

function getBuildInjectedCompanyScormCss(): string {
  return typeof __RULESHIFT_COMPANY_SCORM_CSS__ === 'string'
    ? __RULESHIFT_COMPANY_SCORM_CSS__
    : '';
}

export function resolveEditionConfig(
  editionOverride?: RuleShiftEdition,
  scormCssOverride?: string | null,
): EditionConfig {
  const rawEdition = editionOverride ?? import.meta.env?.VITE_EDITION;
  const edition: RuleShiftEdition = rawEdition === 'company' ? 'company' : 'portfolio';
  const isCompanyEdition = edition === 'company';
  const injected = getBuildInjectedCompanyScormCss();
  const resolvedCss =
    scormCssOverride !== undefined
      ? scormCssOverride
      : isCompanyEdition && injected.trim().length > 0
        ? injected
        : null;

  return {
    edition,
    isCompanyEdition,
    showOptionalBrandPanel: !isCompanyEdition,
    companyScormCss: resolvedCss,
  };
}

export const ACTIVE_EDITION_CONFIG: EditionConfig = resolveEditionConfig();
