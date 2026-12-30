export const RULESHIFT_RULESET_SCHEMA_VERSION = 1 as const;

export type FyCode = `FY${number}–${number}`;
export type IsoDateString = `${number}-${number}-${number}`;
export type RuleShiftAppId = 'papertrail' | 'plancheck';

export interface TaxBracketRule {
  id: string;
  minAud: number;
  maxAud: number | null;
  marginalRatePct: number;
}

export interface AtoStatutoryRules {
  effectiveDate: IsoDateString;
  nextReviewDate: IsoDateString;
  sgRatePct: number;
  concessionalCapAud: number;
  carryForwardTsbCutoffAud: number;
  nonConcessionalAnnualCapAud: number;
  nonConcessionalBringForward3YrAud: number;
  priorBringForwardReference: {
    triggerFy: FyCode;
    annualCapAud: number;
    locked3YrCapAud: number;
  };
  generalTransferBalanceCapAud: number;
  medicareLevyPct: number;
  residentTaxBrackets: TaxBracketRule[];
  minimumPensionDrawdownPct: {
    ttrUnder65: number;
    abpAge65To74: number;
  };
  cgtDiscountPct: number;
  investmentBond125PctRuleCapMultiplier: number;
}

export interface ServicesAustraliaRules {
  effectiveDate: IsoDateString;
  nextReviewDate: IsoDateString;
  agePensionQualifyingAge: number;
  residencyRequirementYears: number;
  earlyClaimWindowWeeks: number;
  homeownerCouple: {
    assetsFullThresholdAud: number;
    assetsCutoffAud: number;
    assetsTaperPer1000CombinedFnAud: number;
    assetsTaperPer1000EligiblePartnerFnAud: number;
    maxRatePerPartnerFnAud: number;
  };
  deemingCoupleCombined: {
    lowerThresholdAud: number;
    lowerRatePct: number;
    upperRatePct: number;
  };
}

export interface PracticePolicyRules {
  atpValidityCalendarDays: number;
  coolingOffCalendarDays: number;
  licenseeCpiAssumptionPct: number;
  papertrail: {
    ticket02: {
      legacyBalanceAud: number;
      minInsuranceRetentionAud: number;
      personalContributionAud: number;
    };
    ticket03: {
      minWrapCashReserveAud: number;
    };
  };
  plancheck: {
    defaultPassThresholdPct: number;
    defaultMinFlawsToPass: number;
  };
}

export interface SharedRulesetV1 {
  schemaVersion: typeof RULESHIFT_RULESET_SCHEMA_VERSION;
  rulesetId: string;
  isSyntheticTestFixture: boolean;
  effectiveFy: FyCode;
  fyStartDate: IsoDateString;
  fyEndDate: IsoDateString;
  prevFyEndDate: IsoDateString;
  reviewAnchors: {
    papertrail: IsoDateString;
    plancheckCase01: IsoDateString;
    plancheckCase02: IsoDateString;
  };
  regulatoryCitations: {
    asicAdviceUpdateLabel: string;
    papertrailDisclaimerFooter: string;
  };
  atoStatutory: AtoStatutoryRules;
  servicesAustralia: ServicesAustraliaRules;
  practicePolicy: PracticePolicyRules;
}

export type ReviewAnchorKey = keyof SharedRulesetV1['reviewAnchors'];
