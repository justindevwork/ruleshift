import type { SafetyFinding } from './driftLinter';

export interface PlainFindingCopy {
  title: string;
  recovery: string;
}

const FINDING_COPY_MAP: Record<string, PlainFindingCopy> = {
  UNRESOLVED_TOKEN: {
    title: 'Missing Value Placeholder',
    recovery: 'A dynamic placeholder did not fill in. Check the Ruleset values or contact support if a template needs fixing.',
  },
  STRAY_FY_REFERENCE: {
    title: 'Outdated Financial Year Found',
    recovery: 'An older financial year label is still written in the scenario text. Update it to match the active financial year.',
  },
  STRAY_DATE_REFERENCE: {
    title: 'Fixed Calendar Date Needs Review',
    recovery: 'Verify whether this date is historical (such as a client medical date) or should shift with the new financial year.',
  },
  PROSE_SCORING_MISMATCH: {
    title: 'Scenario Text Does Not Match Answer Key',
    recovery: 'Check that the dollar figures in the office rules, debriefs, and answer key all match after your policy change.',
  },
  COMPLEX_DERIVED_MODELLING_REVIEW: {
    title: 'Manual Calculation Check Needed (Case 02)',
    recovery: 'Use the Free-AI Verification Prompt below to verify Age Pension, tax, and retirement projection figures before uploading to Moodle.',
  },
  BANNED_TERM_DETECTED: {
    title: 'Restricted Compliance or Brand Term Found',
    recovery: 'Remove or replace the restricted term before downloading for Moodle.',
  },
  MATH_RETENTION_EXCEEDS_BALANCE: {
    title: 'Minimum Retention Exceeds Super Balance',
    recovery: 'Lower the Ticket 02 Minimum Retention amount so it is less than or equal to the Legacy Super Balance.',
  },
  MATH_NEGATIVE_RETENTION: {
    title: 'Negative Retention Amount Not Allowed',
    recovery: 'Enter $0 or a positive dollar amount for the Ticket 02 Minimum Retention balance.',
  },
  MATH_INVALID_BOND_MULTIPLIER: {
    title: 'Invalid Investment Bond Cap Multiplier',
    recovery: 'Enter a multiplier between 0 (exclusive) and 5 (standard statutory 125% rule is 1.25) under Ticket 07 in 1. Update Rates & Rules.',
  },
  NON_STANDARD_BOND_MULTIPLIER: {
    title: 'Non-Standard Investment Bond Multiplier',
    recovery: 'Confirm this change from the standard Australian s26AH 125% (1.25) rule is intentional before exporting Ticket 07.',
  },
  CALC_MAX_SAL_SAC_NON_POSITIVE: {
    title: 'Case 01 Salary Sacrifice Space Is Zero or Negative',
    recovery: 'Increase the Concessional Cap or reduce the SG rate so Daniel has positive salary sacrifice headroom in Case 01.',
  },
  CALC_EXCESS_CC_NON_POSITIVE: {
    title: 'Case 01 Contribution Flaw Broken',
    recovery: 'The higher concessional cap means Daniel’s drafted contribution no longer breaches the cap. Escalate to review Clause 4 in Case 01.',
  },
  CALC_REMAINING_NCC_NEGATIVE: {
    title: 'Case 02 Remaining Bring-Forward Space Is Negative',
    recovery: 'Check the locked 3-year bring-forward cap in Case 02 so remaining NCC space is not negative.',
  },
  CALC_EXCESS_NCC_NON_POSITIVE: {
    title: 'Case 02 Excess NCC Flaw Broken',
    recovery: 'The draft $230,000 NCC no longer exceeds Alex’s remaining locked bring-forward space. Escalate to review Case 02.',
  },
  CALC_TAX_BRACKET_NOT_FOUND: {
    title: 'Tax Bracket Missing for Daniel ($150,000)',
    recovery: 'Ensure residentTaxBrackets covers $150,000 cleanly in 1. Update Rates & Rules.',
  },
  CALC_TAX_BRACKET_CROSSED: {
    title: 'Case 01 Salary Sacrifice Crosses a Tax Bracket',
    recovery: 'Verify Daniel’s tax saving and net cashflow impact manually because the deduction drops taxable income below the $150,000 bracket threshold.',
  },
  RUNTIME_BUNDLE_HOOK_MISSING: {
    title: 'Base Package Missing Live-Update Hook',
    recovery: 'Upload a simulator base ZIP that includes the RuleShift runtime boot hook (__RULESHIFT_CARTRIDGE_BUNDLE__), or use the built-in base shell for testing.',
  },
  LEGACY_MASTERYSCORE_STRIPPED: {
    title: 'Legacy Mastery Score Removed for Moodle 4.5',
    recovery: 'RuleShift removed <adlcp:masteryscore> from imsmanifest.xml. Remember to set "Grade to pass" inside Moodle’s SCORM activity settings.',
  },
  STAGE_POINTS_MISMATCH: {
    title: 'Scoring Points Do Not Add Up to 100',
    recovery: 'PaperTrail Stage 2 configuration fields must total 25 points (45 points including sequence steps).',
  },
  PLANCHECK_FLAW_POINTS_MISMATCH: {
    title: 'Flaw Points Do Not Add Up to 100',
    recovery: 'PlanCheck scenarios must have exactly 5 planted flaws totalling 100 points.',
  },
  SUSPEND_DATA_CEILING_EXCEEDED: {
    title: 'Moodle Progress Save Size Too Large',
    recovery: 'Learner progress data exceeds Moodle’s 1,500-character hard limit. Shorten option or defect identifiers.',
  },
  SUSPEND_DATA_BUDGET_EXCEEDED: {
    title: 'Moodle Progress Save Size Over Limit',
    recovery: 'Progress data exceeds the 700-character target for this scenario version. Shorten identifiers before exporting.',
  },
  SUSPEND_DATA_TARGET_WARNING: {
    title: 'Moodle Progress Save Size Getting Large',
    recovery: 'Still within Moodle’s 1,500-character ceiling, but consider shortening option IDs to stay under 700 characters.',
  },
  IMMUTABLE_SCO_ID_INVALID: {
    title: 'Moodle Activity ID Changed',
    recovery: 'Restore the original Moodle Activity ID so existing learner completion records keep tracking.',
  },
  INVALID_BRAND_CSS: {
    title: 'Company Colour File Could Not Be Used',
    recovery: 'Remove markdown code fences, external links, or syntax errors from your colour stylesheet and try again.',
  },
  PORTFOLIO_BRAND_LEAK: {
    title: 'Personal Portfolio Colour Found in Company File',
    recovery: 'Remove personal portfolio hex colours before exporting a company-branded Moodle package.',
  },
};

export function getPlainFindingCopy(finding: SafetyFinding): PlainFindingCopy {
  return (
    FINDING_COPY_MAP[finding.code] ?? {
      title: 'Check Needed Before Download',
      recovery: 'Review the detail below and adjust your settings before exporting to Moodle.',
    }
  );
}

/**
 * Translates raw internal JSON paths into clear, trainer-friendly location names.
 */
export function formatFriendlyJsonPath(jsonPath: string): string {
  if (!jsonPath || jsonPath === '(root)') return 'Scenario Summary';

  if (jsonPath === 'effectiveFy') return 'Financial Year';
  if (jsonPath === 'disclaimerFooter') return 'Footer Disclaimer';
  if (jsonPath === 'lastReviewedDate') return 'Last Reviewed Date';
  if (jsonPath === 'nextScheduledRegulatoryCheck') return 'Next Scheduled Review Date';
  if (jsonPath === 'cmi.suspend_data') return 'Moodle Progress Save Data';

  if (jsonPath.startsWith('meta.')) {
    const field = jsonPath.slice(5);
    if (field === 'regulatoryBaseline') return 'Case Header → Regulatory Baseline';
    if (field === 'reviewDueDate') return 'Case Header → Next Review Due Date';
    if (field === 'id') return 'Case Overview (Complex Calculations)';
    if (field === 'title') return 'Case Header → Title';
    return `Case Header → ${field}`;
  }

  if (jsonPath.startsWith('evidence.tab1WorkOrder.')) {
    const rest = jsonPath.slice('evidence.tab1WorkOrder.'.length);
    if (rest === 'ticketRef') return 'Tab 1: Work Order → Ticket Reference';
    if (rest === 'receivedAt') return 'Tab 1: Work Order → Received Date & Time';
    if (rest === 'workOrderSummary') return 'Tab 1: Work Order → Summary';
    if (rest.startsWith('requestedTasks')) return 'Tab 1: Work Order → Requested Tasks';
    if (rest.startsWith('crmSnapshot.crmFields')) return 'Tab 1: Client Record (CRM) → Details';
    if (rest.startsWith('crmSnapshot.accountsTable')) return 'Tab 1: Client Record (CRM) → Accounts Table';
    if (rest.startsWith('opsPolicyCard.effectiveFy')) return 'Tab 1: Office Rules → Financial Year';
    if (rest.startsWith('opsPolicyCard.rules')) return 'Tab 1: Office Rules';
    return 'Tab 1: Request & Office Rules';
  }

  if (jsonPath.startsWith('evidence.tab2ComplianceFile.')) {
    return 'Tab 2: Client Documents';
  }

  if (jsonPath.startsWith('evidence.tab3Inbox.')) {
    return 'Tab 3: Emails & Call Notes';
  }

  if (jsonPath.startsWith('stages.stage1.')) {
    if (jsonPath.includes('defects')) return 'Step 1: Issue Checklist';
    return 'Step 1: Triage & Debrief';
  }

  if (jsonPath.startsWith('stages.stage2.')) {
    if (jsonPath.includes('configFields[1]')) return 'Step 2: Retention / Config Field 2';
    if (jsonPath.includes('configFields[2]')) return 'Step 2: Rollover / Config Field 3';
    if (jsonPath.includes('configFields')) return 'Step 2: Action Setup Fields';
    if (jsonPath.includes('sequence')) return 'Step 2: Action Order Steps';
    if (jsonPath.includes('rows[')) return 'Step 2: Batch Triage Table';
    if (jsonPath.includes('items[')) return 'Step 2: Form Audit Checklist';
    return 'Step 2: Plan Actions & Audit';
  }

  if (jsonPath.startsWith('stages.stage3.')) {
    if (jsonPath.includes('modelEscalationNote')) return 'Step 3: Model Handover Note';
    if (jsonPath.includes('factPoints')) return 'Step 3: Key Details Checklist';
    return 'Step 3: Escalation & Team Rules';
  }

  if (jsonPath.startsWith('criticalHarmRules')) {
    return 'Critical Risk Rules (Score Cap)';
  }

  if (jsonPath.startsWith('crmTabs.factFind.')) {
    if (jsonPath.includes('adviceDate')) return 'CRM Tab 1: Fact Find → Advice Date';
    if (jsonPath.includes('clients')) return 'CRM Tab 1: Fact Find → Client Profiles';
    if (jsonPath.includes('goals')) return 'CRM Tab 1: Fact Find → Client Goals';
    if (jsonPath.includes('scopeOfAdvice')) return 'CRM Tab 1: Fact Find → Scope of Advice';
    if (jsonPath.includes('balanceSheet')) return 'CRM Tab 1: Fact Find → Balance Sheet';
    if (jsonPath.includes('cashflowSummary')) return 'CRM Tab 1: Fact Find → Cashflow Summary';
    if (jsonPath.includes('existingInsurance')) return 'CRM Tab 1: Fact Find → Existing Insurance';
    return 'CRM Tab 1: Fact Find';
  }

  if (jsonPath.startsWith('crmTabs.modellingFigures.')) {
    if (jsonPath.includes('regulatoryParameters')) return 'CRM Tab 2: Modelling → Regulatory Parameters';
    if (jsonPath.includes('valuationBasis')) return 'CRM Tab 2: Modelling → Valuation Basis';
    if (jsonPath.includes('feeScheduleReconciled')) return 'CRM Tab 2: Modelling → Fee Schedule';
    return 'CRM Tab 2: Modelling Figures';
  }

  if (jsonPath.startsWith('crmTabs.adviserBriefAndFileNotes.')) {
    if (jsonPath.includes('verificationFileNotes')) return 'CRM Tab 3: File Notes → Verification Dates';
    if (jsonPath.includes('atoContributionHistory')) return 'CRM Tab 3: File Notes → ATO Contribution History';
    return 'CRM Tab 3: Adviser Brief & File Notes';
  }

  const clauseMatch = /^draftClauses\[(\d+)\]/.exec(jsonPath);
  if (clauseMatch) {
    const clauseNum = Number(clauseMatch[1]) + 1;
    return `Draft SOA → Clause ${clauseNum}`;
  }

  const scenarioMatch = /^scenarios\[(\d+)\]/.exec(jsonPath);
  if (scenarioMatch) {
    const idx = Number(scenarioMatch[1]) + 1;
    return `Scenario List → Entry ${idx}`;
  }

  return jsonPath;
}
