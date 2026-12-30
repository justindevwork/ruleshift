import { useState } from 'react';
import type { FyCode, IsoDateString, SharedRulesetV1 } from '../domain/ruleset.schema';
import { formatAud } from '../domain/tokenEngine';
import { AiAssistPanel } from './AiAssistPanel';
import { IconAlertTriangle, IconDownload, IconShieldCheck, IconSparkles } from './Icons';
import { InfoTooltip } from './InfoTooltip';

export interface RulesetEditorProps {
  ruleset: SharedRulesetV1;
  developerMode: boolean;
  onChange: (next: SharedRulesetV1) => void;
}

function parseNum(raw: string, fallback: number): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeFyInput(raw: string): FyCode {
  return raw.replace(/-/g, '–') as FyCode;
}

export function RulesetEditor({ ruleset, developerMode, onChange }: RulesetEditorProps) {
  const [drawerMode, setDrawerMode] = useState<'none' | 'ai' | 'transfer'>('none');
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);

  const update = (mutator: (draft: SharedRulesetV1) => void) => {
    const next = structuredClone(ruleset);
    mutator(next);
    onChange(next);
  };

  const t2 = ruleset.practicePolicy.papertrail.ticket02;
  const partialRollover = t2.legacyBalanceAud - t2.minInsuranceRetentionAud;
  const retentionInvalid =
    t2.minInsuranceRetentionAud < 0 || t2.minInsuranceRetentionAud > t2.legacyBalanceAud;

  const bondMult = ruleset.atoStatutory.investmentBond125PctRuleCapMultiplier;
  const bondMultInvalid = !Number.isFinite(bondMult) || bondMult <= 0 || bondMult > 5;
  const bondPct = bondMultInvalid ? 0 : Math.round(bondMult * 100);
  const bondYear4Max = bondMultInvalid ? 0 : Math.round(20000 * bondMult);

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Financial Year &amp; Scenario Dates</h2>
          <p className="panel-desc">
            Sets the active financial year and reference dates used across FP Admin (PaperTrail) and
            Paraplanning (PlanCheck).
          </p>
        </div>
        <div className="btn-row">
          <button
            type="button"
            className={`btn btn-sm ${drawerMode === 'ai' ? 'btn-primary' : 'btn-secondary'}`}
            aria-expanded={drawerMode === 'ai'}
            onClick={() => setDrawerMode((m) => (m === 'ai' ? 'none' : 'ai'))}
          >
            <IconSparkles size={14} />
            <span>AI Assist</span>
          </button>
          <button
            type="button"
            className={`btn btn-sm ${drawerMode === 'transfer' ? 'btn-primary' : 'btn-secondary'}`}
            aria-expanded={drawerMode === 'transfer'}
            onClick={() => setDrawerMode((m) => (m === 'transfer' ? 'none' : 'transfer'))}
          >
            <IconDownload size={14} />
            <span>Share / Import File</span>
          </button>
          <span className={`status-chip ${ruleset.isSyntheticTestFixture ? 'is-amber' : 'is-green'}`}>
            <span>{ruleset.isSyntheticTestFixture ? 'Sample Data' : 'Live Baseline'}</span>
          </span>
        </div>
      </div>

      {appliedBanner && (
        <div className="callout is-green" style={{ marginBottom: 14 }} role="status">
          <div className="callout-main">
            <IconShieldCheck size={16} />
            <div className="callout-body">{appliedBanner}</div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setAppliedBanner(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {drawerMode !== 'none' && (
        <AiAssistPanel
          mode={drawerMode}
          ruleset={ruleset}
          developerMode={developerMode}
          onApplyRuleset={(next, message) => {
            onChange(next);
            setAppliedBanner(message);
            setDrawerMode('none');
          }}
          onClose={() => setDrawerMode('none')}
        />
      )}

      <div className="field-grid">
        <div className="field">
          <div className="label-row">
            <label htmlFor="rs-effective-fy">Financial Year</label>
            <InfoTooltip
              label="Financial Year help"
              text="Updates every financial year label across PaperTrail and PlanCheck (for example, FY2026–27). Standard hyphens are formatted automatically."
            />
          </div>
          <input
            id="rs-effective-fy"
            className="input input-tabular"
            type="text"
            value={ruleset.effectiveFy}
            onChange={(e) =>
              update((d) => {
                d.effectiveFy = normalizeFyInput(e.target.value);
              })
            }
          />
          <span className="field-hint">Example: FY2026–27</span>
        </div>

        <div className="field">
          <label htmlFor="rs-fy-start">Financial Year Start</label>
          <input
            id="rs-fy-start"
            className="input input-tabular"
            type="date"
            value={ruleset.fyStartDate}
            onChange={(e) =>
              update((d) => {
                d.fyStartDate = e.target.value as IsoDateString;
              })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="rs-fy-end">Financial Year End</label>
          <input
            id="rs-fy-end"
            className="input input-tabular"
            type="date"
            value={ruleset.fyEndDate}
            onChange={(e) =>
              update((d) => {
                d.fyEndDate = e.target.value as IsoDateString;
              })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="rs-prev-fy-end">Prior 30 June Date</label>
          <input
            id="rs-prev-fy-end"
            className="input input-tabular"
            type="date"
            value={ruleset.prevFyEndDate}
            onChange={(e) =>
              update((d) => {
                d.prevFyEndDate = e.target.value as IsoDateString;
              })
            }
          />
        </div>

        <div className="field is-wide">
          <label htmlFor="rs-asic-label">ASIC Regulatory Reference Label</label>
          <input
            id="rs-asic-label"
            className="input"
            type="text"
            value={ruleset.regulatoryCitations.asicAdviceUpdateLabel}
            onChange={(e) =>
              update((d) => {
                d.regulatoryCitations.asicAdviceUpdateLabel = e.target.value;
              })
            }
          />
        </div>
      </div>

      <div className="policy-group">
        <div className="policy-group-head">
          <h3 className="policy-group-title">Scenario Reference Dates</h3>
          <p className="policy-group-desc">
            Sets the simulated &ldquo;today&rdquo; date for each track so relative document dates,
            expiries, and goals shift automatically.
          </p>
        </div>

        <div className="field-grid">
          <div className="field">
            <div className="label-row">
              <label htmlFor="rs-anchor-pt">FP Admin (PaperTrail) Review Date</label>
              <InfoTooltip
                label="FP Admin (PaperTrail) Review Date help"
                text="The shared 'today' date for FP Admin (PaperTrail) Tickets 01–07. Signed ATP dates, ID expiry checks, contribution dates, and ticket reference numbers shift automatically around this date and the financial year start."
              />
            </div>
            <input
              id="rs-anchor-pt"
              className="input input-tabular"
              type="date"
              value={ruleset.reviewAnchors.papertrail}
              onChange={(e) =>
                update((d) => {
                  d.reviewAnchors.papertrail = e.target.value as IsoDateString;
                })
              }
            />
            <span className="field-hint">Applies to Tickets 01–07</span>
          </div>

          <div className="field">
            <div className="label-row">
              <label htmlFor="rs-anchor-pc1">Paraplanning (PlanCheck) Case 01 Date</label>
              <InfoTooltip
                label="Paraplanning (PlanCheck) Case 01 Advice Date help"
                text="Sets the Statement of Advice date for Daniel & Priya Mercer and shifts verification file notes and their 12-month renovation goal automatically."
              />
            </div>
            <input
              id="rs-anchor-pc1"
              className="input input-tabular"
              type="date"
              value={ruleset.reviewAnchors.plancheckCase01}
              onChange={(e) =>
                update((d) => {
                  d.reviewAnchors.plancheckCase01 = e.target.value as IsoDateString;
                })
              }
            />
            <span className="field-hint">Applies to Case 01</span>
          </div>

          <div className="field">
            <div className="label-row">
              <label htmlFor="rs-anchor-pc2">Paraplanning (PlanCheck) Case 02 Date</label>
              <InfoTooltip
                label="Paraplanning (PlanCheck) Case 02 Advice Date help"
                text="Sets the advice date for Alex & Sam Mercer and shifts their Age Pension claim window and term deposit maturity date."
              />
            </div>
            <input
              id="rs-anchor-pc2"
              className="input input-tabular"
              type="date"
              value={ruleset.reviewAnchors.plancheckCase02}
              onChange={(e) =>
                update((d) => {
                  d.reviewAnchors.plancheckCase02 = e.target.value as IsoDateString;
                })
              }
            />
            <span className="field-hint">Applies to Case 02</span>
          </div>
        </div>
      </div>

      <hr className="section-divider" />

      <div className="panel-header">
        <div>
          <h2 className="panel-title">ATO Statutory Caps &amp; Rates (1 July Update)</h2>
          <p className="panel-desc">
            Annual superannuation caps, Transfer Balance Cap, Superannuation Guarantee, and resident
            tax brackets.
          </p>
        </div>
      </div>

      <div className="field-grid">
        <div className="field">
          <label htmlFor="rs-ato-eff">ATO Effective Date</label>
          <input
            id="rs-ato-eff"
            className="input input-tabular"
            type="date"
            value={ruleset.atoStatutory.effectiveDate}
            onChange={(e) =>
              update((d) => {
                d.atoStatutory.effectiveDate = e.target.value as IsoDateString;
              })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="rs-ato-next">Next ATO Review Date</label>
          <input
            id="rs-ato-next"
            className="input input-tabular"
            type="date"
            value={ruleset.atoStatutory.nextReviewDate}
            onChange={(e) =>
              update((d) => {
                d.atoStatutory.nextReviewDate = e.target.value as IsoDateString;
              })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="rs-sg-rate">Superannuation Guarantee Rate (%)</label>
          <input
            id="rs-sg-rate"
            className="input input-tabular"
            type="number"
            step="0.5"
            value={ruleset.atoStatutory.sgRatePct}
            onChange={(e) =>
              update((d) => {
                d.atoStatutory.sgRatePct = parseNum(e.target.value, d.atoStatutory.sgRatePct);
              })
            }
          />
        </div>

        <div className="field">
          <div className="label-row">
            <label htmlFor="rs-cc-cap">Concessional Cap ($)</label>
            <InfoTooltip
              label="Concessional Cap help"
              text="Automatically updates PlanCheck Case 01 (Daniel's max salary sacrifice and excess contribution calculations) and Case 02."
            />
          </div>
          <input
            id="rs-cc-cap"
            className="input input-tabular"
            type="number"
            step="500"
            value={ruleset.atoStatutory.concessionalCapAud}
            onChange={(e) =>
              update((d) => {
                d.atoStatutory.concessionalCapAud = parseNum(
                  e.target.value,
                  d.atoStatutory.concessionalCapAud,
                );
              })
            }
          />
        </div>

        <div className="field">
          <div className="label-row">
            <label htmlFor="rs-tsb-cutoff">Carry-Forward TSB Limit ($)</label>
            <InfoTooltip
              label="Carry-Forward TSB Limit help"
              text="Prior 30 June Total Super Balance threshold used in PlanCheck Case 01 to test carry-forward concessional cap eligibility."
            />
          </div>
          <input
            id="rs-tsb-cutoff"
            className="input input-tabular"
            type="number"
            step="10000"
            value={ruleset.atoStatutory.carryForwardTsbCutoffAud}
            onChange={(e) =>
              update((d) => {
                d.atoStatutory.carryForwardTsbCutoffAud = parseNum(
                  e.target.value,
                  d.atoStatutory.carryForwardTsbCutoffAud,
                );
              })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="rs-ncc-annual">Annual Non-Concessional Cap ($)</label>
          <input
            id="rs-ncc-annual"
            className="input input-tabular"
            type="number"
            step="5000"
            value={ruleset.atoStatutory.nonConcessionalAnnualCapAud}
            onChange={(e) =>
              update((d) => {
                d.atoStatutory.nonConcessionalAnnualCapAud = parseNum(
                  e.target.value,
                  d.atoStatutory.nonConcessionalAnnualCapAud,
                );
              })
            }
          />
        </div>

        <div className="field">
          <div className="label-row">
            <label htmlFor="rs-ncc-bf">3-Year Bring-Forward Cap ($)</label>
            <InfoTooltip
              label="3-Year Bring-Forward Cap help"
              text="Used in PlanCheck Case 02 to compare the new bring-forward cap against Alex's earlier locked bring-forward period."
            />
          </div>
          <input
            id="rs-ncc-bf"
            className="input input-tabular"
            type="number"
            step="10000"
            value={ruleset.atoStatutory.nonConcessionalBringForward3YrAud}
            onChange={(e) =>
              update((d) => {
                d.atoStatutory.nonConcessionalBringForward3YrAud = parseNum(
                  e.target.value,
                  d.atoStatutory.nonConcessionalBringForward3YrAud,
                );
              })
            }
          />
        </div>

        <div className="field">
          <div className="label-row">
            <label htmlFor="rs-tbc">Transfer Balance Cap ($)</label>
            <InfoTooltip
              label="Transfer Balance Cap help"
              text="Updates the general Transfer Balance Cap cited in PlanCheck Case 02 (Alex's Account-Based Pension eligibility)."
            />
          </div>
          <input
            id="rs-tbc"
            className="input input-tabular"
            type="number"
            step="100000"
            value={ruleset.atoStatutory.generalTransferBalanceCapAud}
            onChange={(e) =>
              update((d) => {
                d.atoStatutory.generalTransferBalanceCapAud = parseNum(
                  e.target.value,
                  d.atoStatutory.generalTransferBalanceCapAud,
                );
              })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="rs-medicare">Medicare Levy (%)</label>
          <input
            id="rs-medicare"
            className="input input-tabular"
            type="number"
            step="0.1"
            value={ruleset.atoStatutory.medicareLevyPct}
            onChange={(e) =>
              update((d) => {
                d.atoStatutory.medicareLevyPct = parseNum(
                  e.target.value,
                  d.atoStatutory.medicareLevyPct,
                );
              })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="rs-cgt">CGT Discount (%)</label>
          <input
            id="rs-cgt"
            className="input input-tabular"
            type="number"
            step="1"
            value={ruleset.atoStatutory.cgtDiscountPct}
            onChange={(e) =>
              update((d) => {
                d.atoStatutory.cgtDiscountPct = parseNum(
                  e.target.value,
                  d.atoStatutory.cgtDiscountPct,
                );
              })
            }
          />
        </div>
      </div>

      <div className="table-wrap" style={{ marginTop: 14 }}>
        <table className="data-table">
          <thead>
            <tr>
              <th>Tax Tier</th>
              <th>Income From ($)</th>
              <th>Income To ($)</th>
              <th>Marginal Rate (%)</th>
            </tr>
          </thead>
          <tbody>
            {ruleset.atoStatutory.residentTaxBrackets.map((bracket, idx) => (
              <tr key={bracket.id}>
                <td className="tabular">
                  Bracket {idx + 1}
                  {developerMode && (
                    <span className="tech-tag" style={{ marginLeft: 8 }}>
                      {bracket.id}
                    </span>
                  )}
                </td>
                <td className="tabular">{formatAud(bracket.minAud)}</td>
                <td className="tabular">
                  {bracket.maxAud === null ? 'No upper limit' : formatAud(bracket.maxAud)}
                </td>
                <td>
                  <input
                    aria-label={`Tax bracket ${idx + 1} marginal rate`}
                    className="input input-tabular"
                    style={{ maxWidth: 100, padding: '4px 8px' }}
                    type="number"
                    step="1"
                    value={bracket.marginalRatePct}
                    onChange={(e) =>
                      update((d) => {
                        d.atoStatutory.residentTaxBrackets[idx].marginalRatePct = parseNum(
                          e.target.value,
                          d.atoStatutory.residentTaxBrackets[idx].marginalRatePct,
                        );
                      })
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <hr className="section-divider" />

      <div className="panel-header">
        <div>
          <h2 className="panel-title">Services Australia / Centrelink (20 Mar &amp; 20 Sep)</h2>
          <p className="panel-desc">
            Homeowner couple Age Pension thresholds, fortnightly rates, and combined deeming rates.
          </p>
        </div>
      </div>

      <div className="field-grid">
        <div className="field">
          <div className="label-row">
            <label htmlFor="rs-sa-eff">Effective Date</label>
            <InfoTooltip
              label="Services Australia Effective Date help"
              text="Services Australia indexes Age Pension thresholds every 20 March and 20 September. After updating these, use the Case 02 Free-AI Prompt Kit in Safety Checks."
            />
          </div>
          <input
            id="rs-sa-eff"
            className="input input-tabular"
            type="date"
            value={ruleset.servicesAustralia.effectiveDate}
            onChange={(e) =>
              update((d) => {
                d.servicesAustralia.effectiveDate = e.target.value as IsoDateString;
              })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="rs-sa-next">Next Indexation Date</label>
          <input
            id="rs-sa-next"
            className="input input-tabular"
            type="date"
            value={ruleset.servicesAustralia.nextReviewDate}
            onChange={(e) =>
              update((d) => {
                d.servicesAustralia.nextReviewDate = e.target.value as IsoDateString;
              })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="rs-sa-full">Full Pension Assets Limit ($)</label>
          <input
            id="rs-sa-full"
            className="input input-tabular"
            type="number"
            step="500"
            value={ruleset.servicesAustralia.homeownerCouple.assetsFullThresholdAud}
            onChange={(e) =>
              update((d) => {
                d.servicesAustralia.homeownerCouple.assetsFullThresholdAud = parseNum(
                  e.target.value,
                  d.servicesAustralia.homeownerCouple.assetsFullThresholdAud,
                );
              })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="rs-sa-cutoff">Part Pension Cut-off ($)</label>
          <input
            id="rs-sa-cutoff"
            className="input input-tabular"
            type="number"
            step="1000"
            value={ruleset.servicesAustralia.homeownerCouple.assetsCutoffAud}
            onChange={(e) =>
              update((d) => {
                d.servicesAustralia.homeownerCouple.assetsCutoffAud = parseNum(
                  e.target.value,
                  d.servicesAustralia.homeownerCouple.assetsCutoffAud,
                );
              })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="rs-sa-max">Max Rate Per Partner ($ per fortnight)</label>
          <input
            id="rs-sa-max"
            className="input input-tabular"
            type="number"
            step="0.1"
            value={ruleset.servicesAustralia.homeownerCouple.maxRatePerPartnerFnAud}
            onChange={(e) =>
              update((d) => {
                d.servicesAustralia.homeownerCouple.maxRatePerPartnerFnAud = parseNum(
                  e.target.value,
                  d.servicesAustralia.homeownerCouple.maxRatePerPartnerFnAud,
                );
              })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="rs-deem-thresh">Deeming Lower Threshold ($)</label>
          <input
            id="rs-deem-thresh"
            className="input input-tabular"
            type="number"
            step="200"
            value={ruleset.servicesAustralia.deemingCoupleCombined.lowerThresholdAud}
            onChange={(e) =>
              update((d) => {
                d.servicesAustralia.deemingCoupleCombined.lowerThresholdAud = parseNum(
                  e.target.value,
                  d.servicesAustralia.deemingCoupleCombined.lowerThresholdAud,
                );
              })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="rs-deem-low">Deeming Lower Rate (%)</label>
          <input
            id="rs-deem-low"
            className="input input-tabular"
            type="number"
            step="0.05"
            value={ruleset.servicesAustralia.deemingCoupleCombined.lowerRatePct}
            onChange={(e) =>
              update((d) => {
                d.servicesAustralia.deemingCoupleCombined.lowerRatePct = parseNum(
                  e.target.value,
                  d.servicesAustralia.deemingCoupleCombined.lowerRatePct,
                );
              })
            }
          />
        </div>

        <div className="field">
          <label htmlFor="rs-deem-high">Deeming Upper Rate (%)</label>
          <input
            id="rs-deem-high"
            className="input input-tabular"
            type="number"
            step="0.05"
            value={ruleset.servicesAustralia.deemingCoupleCombined.upperRatePct}
            onChange={(e) =>
              update((d) => {
                d.servicesAustralia.deemingCoupleCombined.upperRatePct = parseNum(
                  e.target.value,
                  d.servicesAustralia.deemingCoupleCombined.upperRatePct,
                );
              })
            }
          />
        </div>
      </div>

      <hr className="section-divider" />

      <div className="panel-header">
        <div>
          <h2 className="panel-title">Practice Policy &amp; Ticket-Specific Rules</h2>
          <p className="panel-desc">
            Shared office rules apply across scenarios, followed by separate sections for each
            ticket or case with its own figures.
          </p>
        </div>
      </div>

      <div className="policy-group is-first">
        <div className="policy-group-head">
          <h3 className="policy-group-title">Shared Office Rules (All Scenarios)</h3>
          <p className="policy-group-desc">
            Used across FP Admin (PaperTrail) Tickets 01–07 and Paraplanning (PlanCheck) Cases
            01–02.
          </p>
        </div>

        <div className="field-grid">
          <div className="field">
            <div className="label-row">
              <label htmlFor="rs-atp-days">ATP Validity (Calendar Days)</label>
              <InfoTooltip
                label="ATP Validity help"
                text="Updates the Authority to Proceed validity window across FP Admin (PaperTrail) Tickets 02 and 03."
              />
            </div>
            <input
              id="rs-atp-days"
              className="input input-tabular"
              type="number"
              value={ruleset.practicePolicy.atpValidityCalendarDays}
              onChange={(e) =>
                update((d) => {
                  d.practicePolicy.atpValidityCalendarDays = parseNum(
                    e.target.value,
                    d.practicePolicy.atpValidityCalendarDays,
                  );
                })
              }
            />
          </div>

          <div className="field">
            <label htmlFor="rs-cooling-days">Cooling-Off Period (Calendar Days)</label>
            <input
              id="rs-cooling-days"
              className="input input-tabular"
              type="number"
              value={ruleset.practicePolicy.coolingOffCalendarDays}
              onChange={(e) =>
                update((d) => {
                  d.practicePolicy.coolingOffCalendarDays = parseNum(
                    e.target.value,
                    d.practicePolicy.coolingOffCalendarDays,
                  );
                })
              }
            />
          </div>

          <div className="field">
            <label htmlFor="rs-cpi">Licensee CPI Assumption (%)</label>
            <input
              id="rs-cpi"
              className="input input-tabular"
              type="number"
              step="0.1"
              value={ruleset.practicePolicy.licenseeCpiAssumptionPct}
              onChange={(e) =>
                update((d) => {
                  d.practicePolicy.licenseeCpiAssumptionPct = parseNum(
                    e.target.value,
                    d.practicePolicy.licenseeCpiAssumptionPct,
                  );
                })
              }
            />
          </div>
        </div>
      </div>

      <div className="policy-group">
        <div className="policy-group-head">
          <h3 className="policy-group-title">
            FP Admin (PaperTrail) — Ticket 02: Super Rollover &amp; Insurance
          </h3>
          <p className="policy-group-desc">
            Controls David Nguyen’s VistaSuper balance, mandatory insurance retention, personal
            deductible contribution, and partial rollover answer key.
          </p>
        </div>

        <div className="field-grid">
          <div className="field">
            <label htmlFor="rs-t2-balance">Legacy Super Balance ($)</label>
            <input
              id="rs-t2-balance"
              className="input input-tabular"
              type="number"
              step="1000"
              value={t2.legacyBalanceAud}
              onChange={(e) =>
                update((d) => {
                  d.practicePolicy.papertrail.ticket02.legacyBalanceAud = parseNum(
                    e.target.value,
                    d.practicePolicy.papertrail.ticket02.legacyBalanceAud,
                  );
                })
              }
            />
          </div>

          <div className="field">
            <div className="label-row">
              <label htmlFor="rs-t2-retention">Minimum Retention ($)</label>
              <InfoTooltip
                label="Ticket 02 Minimum Retention help"
                text="Changing this automatically updates the office rule, VistaSuper summary, rollover transfer answer key, debriefs, and Critical Risk threshold in Ticket 02."
              />
            </div>
            <input
              id="rs-t2-retention"
              className={`input input-tabular${retentionInvalid ? ' is-invalid' : ''}`}
              type="number"
              step="500"
              value={t2.minInsuranceRetentionAud}
              onChange={(e) =>
                update((d) => {
                  d.practicePolicy.papertrail.ticket02.minInsuranceRetentionAud = parseNum(
                    e.target.value,
                    d.practicePolicy.papertrail.ticket02.minInsuranceRetentionAud,
                  );
                })
              }
            />
            {retentionInvalid && (
              <span className="field-error">
                Must be between $0 and {formatAud(t2.legacyBalanceAud)}
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor="rs-t2-contrib">Personal Contribution ($)</label>
            <input
              id="rs-t2-contrib"
              className="input input-tabular"
              type="number"
              step="500"
              value={t2.personalContributionAud}
              onChange={(e) =>
                update((d) => {
                  d.practicePolicy.papertrail.ticket02.personalContributionAud = parseNum(
                    e.target.value,
                    d.practicePolicy.papertrail.ticket02.personalContributionAud,
                  );
                })
              }
            />
          </div>
        </div>

        <div className="readout-strip">
          <div className="readout-item">
            <div className="label-row">
              <span className="readout-label">Ticket 02 Calculated Partial Rollover</span>
              <InfoTooltip
                label="Calculated Partial Rollover help"
                text="Automatically calculated as Legacy Super Balance minus Minimum Retention. If this drops below $0, downloads are paused to prevent a broken answer key."
              />
              {developerMode && <span className="tech-tag">calc:ticket02_partial_rollover</span>}
            </div>
            <span className={`readout-value${retentionInvalid ? ' is-red' : ''}`}>
              {formatAud(partialRollover)}
            </span>
          </div>
          <div className="readout-item">
            <span className="readout-label">Calculation</span>
            <span className="tabular">
              {formatAud(t2.legacyBalanceAud)} − {formatAud(t2.minInsuranceRetentionAud)}
            </span>
          </div>
        </div>

        {retentionInvalid && (
          <div className="callout is-red" style={{ marginTop: 12 }} role="alert">
            <div className="callout-main">
              <IconAlertTriangle size={18} />
              <div className="callout-body">
                <strong className="callout-title">
                  Download Paused — Impossible Rollover Amount
                </strong>
                Minimum insurance retention ({formatAud(t2.minInsuranceRetentionAud)}) must stay
                between $0 and the legacy balance ({formatAud(t2.legacyBalanceAud)}). Adjust this
                value before downloading FP Admin Ticket 02.
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="policy-group">
        <div className="policy-group-head">
          <h3 className="policy-group-title">
            FP Admin (PaperTrail) — Ticket 03: Investment Wrap Setup
          </h3>
          <p className="policy-group-desc">
            Ticket 03 (Rebecca Patel) currently applies Meridian Wrap’s 2.0% cash reserve ($2,000 on
            $100,000 funded, leaving $98,000 for buy orders) alongside the shared ATP Validity
            window above.
          </p>
        </div>

        <div className="field-grid">
          <div className="field">
            <div className="label-row">
              <label htmlFor="rs-t3-cash">Minimum Wrap Cash Reserve Reference ($)</label>
              <InfoTooltip
                label="Ticket 03 Min Wrap Cash Reserve help"
                text="Stored in the shared ruleset as the licensee flat-dollar wrap cash reserve reference. Ticket 03's compiled scenario currently preserves the baseline 2.0% ($2,000 / $98,000) calculation."
              />
            </div>
            <input
              id="rs-t3-cash"
              className="input input-tabular"
              type="text"
              readOnly
              aria-readonly="true"
              value={formatAud(ruleset.practicePolicy.papertrail.ticket03.minWrapCashReserveAud)}
            />
            <span className="field-hint">
              Read-only reference — Ticket 03 uses Meridian Wrap’s 2.0% baseline ($2,000 on $100,000).
            </span>
          </div>
        </div>
      </div>

      <div className="policy-group">
        <div className="policy-group-head">
          <h3 className="policy-group-title">
            FP Admin (PaperTrail) — Ticket 07: Specialist Lodgments (Investment Bond s26AH)
          </h3>
          <p className="policy-group-desc">
            Controls the statutory s26AH annual contribution cap multiplier used to calculate Claire
            Mercer’s maximum Year 4 Investment Bond top-up across all Ticket 07 rules and debriefs.
          </p>
        </div>

        <div className="field-grid">
          <div className="field">
            <div className="label-row">
              <label htmlFor="rs-t7-bond-mult">Annual Top-Up Cap Multiplier (×)</label>
              <InfoTooltip
                label="Investment Bond Cap Multiplier help"
                text="Statutory s26AH multiplier applied to the prior policy year's contribution (1.25 = 125%). Updating this recalculates every percentage and Year 4 cap dollar figure in Ticket 07."
              />
            </div>
            <input
              id="rs-t7-bond-mult"
              className={`input input-tabular${bondMultInvalid ? ' is-invalid' : ''}`}
              type="number"
              step="0.05"
              value={bondMult}
              onChange={(e) =>
                update((d) => {
                  d.atoStatutory.investmentBond125PctRuleCapMultiplier = parseNum(
                    e.target.value,
                    d.atoStatutory.investmentBond125PctRuleCapMultiplier,
                  );
                })
              }
            />
            {bondMultInvalid ? (
              <span className="field-error">Must be greater than 0 and at most 5 (standard rule is 1.25)</span>
            ) : (
              <span className="field-hint">Standard Australian s26AH rule: 1.25 (125%)</span>
            )}
          </div>
        </div>

        <div className="readout-strip">
          <div className="readout-item">
            <div className="label-row">
              <span className="readout-label">Ticket 07 Year 4 Maximum Top-Up</span>
              {developerMode && <span className="tech-tag">calc:ticket07_bond_max_topup</span>}
            </div>
            <span className={`readout-value${bondMultInvalid ? ' is-red' : ''}`}>
              {formatAud(bondYear4Max)}
            </span>
          </div>
          <div className="readout-item">
            <span className="readout-label">Calculation (Year 3 $20,000 × Rule)</span>
            <span className="tabular">
              $20,000 × {bondPct}% = {formatAud(bondYear4Max)}
            </span>
          </div>
        </div>
      </div>

      <div className="policy-group">
        <div className="policy-group-head">
          <h3 className="policy-group-title">
            Paraplanning (PlanCheck) — Case 01 &amp; Case 02 Scoring Rules
          </h3>
          <p className="policy-group-desc">
            Default passing grade and flaw detection threshold recorded in the shared ruleset for
            Paraplanning cases.
          </p>
        </div>

        <div className="field-grid">
          <div className="field">
            <label htmlFor="rs-pc-pass">Default Pass Threshold (%)</label>
            <input
              id="rs-pc-pass"
              className="input input-tabular"
              type="number"
              step="5"
              value={ruleset.practicePolicy.plancheck.defaultPassThresholdPct}
              onChange={(e) =>
                update((d) => {
                  d.practicePolicy.plancheck.defaultPassThresholdPct = parseNum(
                    e.target.value,
                    d.practicePolicy.plancheck.defaultPassThresholdPct,
                  );
                })
              }
            />
          </div>

          <div className="field">
            <label htmlFor="rs-pc-flaws">Minimum Flaws to Pass (Out of 5)</label>
            <input
              id="rs-pc-flaws"
              className="input input-tabular"
              type="number"
              step="1"
              value={ruleset.practicePolicy.plancheck.defaultMinFlawsToPass}
              onChange={(e) =>
                update((d) => {
                  d.practicePolicy.plancheck.defaultMinFlawsToPass = parseNum(
                    e.target.value,
                    d.practicePolicy.plancheck.defaultMinFlawsToPass,
                  );
                })
              }
            />
          </div>
        </div>
      </div>

      <p className="policy-footnote">
        FP Admin (PaperTrail) Tickets 01, 04, 05, and 06 do not require custom dollar settings —
        their dates, financial year labels, and work order numbers roll over automatically from{' '}
        <strong>Financial Year &amp; Scenario Dates</strong> above.
      </p>
    </div>
  );
}
