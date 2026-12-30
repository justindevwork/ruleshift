import { ACTIVE_EDITION_CONFIG, type EditionConfig } from '../domain/editionConfig';
import { IconBookOpen, IconPrinter, IconShieldCheck } from './Icons';

export interface TrainerGuidePanelProps {
  editionConfig?: EditionConfig;
  onClose: () => void;
}

export function TrainerGuidePanel({
  editionConfig = ACTIVE_EDITION_CONFIG,
  onClose,
}: TrainerGuidePanelProps) {
  const handlePrint = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  return (
    <div className="panel guide-panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Trainer Instruction Guide</h2>
          <p className="panel-desc">
            A plain-English reference for Financial Planning Training Specialists updating FP Admin
            (PaperTrail) and Paraplanning (PlanCheck) for Moodle.
          </p>
        </div>
        <div className="btn-row no-print">
          <button type="button" className="btn btn-secondary" onClick={handlePrint}>
            <IconPrinter size={15} />
            <span>Print / Save as PDF</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            <span>Back to Workbench</span>
          </button>
        </div>
      </div>

      <div className="callout is-green">
        <div className="callout-main">
          <IconBookOpen size={18} />
          <div className="callout-body">
            <strong className="callout-title">What RuleShift Does in 30 Seconds</strong>
            Update Australian statutory figures (ATO caps, tax rates, Centrelink thresholds) and
            office policy numbers once. RuleShift updates both <strong>FP Admin (PaperTrail)</strong>{' '}
            and <strong>Paraplanning (PlanCheck)</strong> scenarios automatically, runs compliance
            and math safety checks, and builds ready-to-upload Moodle SCORM packages right in your
            browser.
          </div>
        </div>
      </div>

      <div className="callout is-amber" style={{ marginTop: 12 }} role="note">
        <div className="callout-main">
          <IconShieldCheck size={18} />
          <div className="callout-body">
            <strong className="callout-title">Important — How to Open RuleShift</strong>
            Always open RuleShift through your team’s <strong>internal HTTPS or Moodle link</strong>.
            Never double-click <code>index.html</code> directly from your computer (
            <code>file://</code>), because browsers block module loading, local draft saves, and
            reliable ZIP downloads from disk.
          </div>
        </div>
      </div>

      <h3 className="guide-heading" style={{ marginTop: 18 }}>
        Company Edition vs. Portfolio Edition (UI Differences)
      </h3>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Feature</th>
              <th>Internal Company Edition</th>
              <th>Public / Portfolio Edition</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>App Appearance</strong></td>
              <td>Pre-styled with internal company colours (loaded from local gitignored config).</td>
              <td>Uses default Editorial Midnight &amp; Champagne styling.</td>
            </tr>
            <tr>
              <td><strong>Tab 4 Download Buttons</strong></td>
              <td>Single <strong>Download Moodle ZIP</strong> button (company branding embedded automatically).</td>
              <td>Two buttons: <strong>Download Neutral Moodle ZIP</strong> and <strong>Download Company-Branded ZIP</strong>.</td>
            </tr>
            <tr>
              <td><strong>Optional Brand Colours Panel</strong></td>
              <td>Hidden (no manual CSS upload needed).</td>
              <td>Visible so users can paste/upload a temporary in-memory colour file.</td>
            </tr>
          </tbody>
        </table>
      </div>

      <hr className="section-divider" />

      <h3 className="guide-heading">How the 4 Workspace Tabs Fit Together</h3>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Step</th>
              <th>Tab Name</th>
              <th>What You Do Here</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="tabular"><strong>1</strong></td>
              <td><strong>Update Rates &amp; Rules</strong></td>
              <td>
                Enter the new financial year, review dates, ATO caps, Services Australia thresholds,
                or office policy amounts. Your work auto-saves in this browser.
              </td>
            </tr>
            <tr>
              <td className="tabular"><strong>2</strong></td>
              <td><strong>Review Changes</strong></td>
              <td>
                Compare every updated field side-by-side against the FY2026–27 baseline so you can
                confirm dates, dollar amounts, and answer keys cascaded accurately.
              </td>
            </tr>
            <tr>
              <td className="tabular"><strong>3</strong></td>
              <td><strong>Safety Checks</strong></td>
              <td>
                Confirm there are zero red blockers (impossible math, restricted compliance terms,
                broken points, or oversized Moodle save files) and copy the Case 02 verification
                prompt if needed.
              </td>
            </tr>
            <tr>
              <td className="tabular"><strong>4</strong></td>
              <td><strong>Download for Moodle</strong></td>
              <td>
                {editionConfig.isCompanyEdition
                  ? 'Download your updated SCORM 1.2 ZIP with company branding and existing Moodle course IDs preserved.'
                  : 'Download either a Neutral SCORM ZIP or a Company-Branded SCORM ZIP (using an optional colour file kept strictly in memory) ready for Moodle 4.5.'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <hr className="section-divider" />

      <h3 className="guide-heading">Ideal Workflows by Use Case</h3>

      <div className="guide-usecase-list">
        <article className="guide-usecase">
          <h4>Use Case 1 — Annual 1 July ATO Rollover</h4>
          <ol className="guide-steps">
            <li>
              Open <strong>1. Update Rates &amp; Rules</strong> and update the Financial Year,
              start/end dates, and Review Anchor Dates for the new year.
            </li>
            <li>
              Update the ATO Statutory section (Superannuation Guarantee rate, Concessional Cap,
              Non-Concessional caps, Transfer Balance Cap, and any changed tax brackets).
            </li>
            <li>
              Open <strong>2. Review Changes</strong> and scan all 7 FP Admin (PaperTrail) tickets,
              both Paraplanning (PlanCheck) cases, and both manifests to confirm dates rolled
              forward and historical dates (such as dates of birth, 2019 share cost bases, or 2024
              medical history) stayed untouched.
            </li>
            <li>
              Open <strong>3. Safety Checks</strong>. Confirm <strong>0 Red Blockers</strong>, then
              copy the <strong>Free-AI Prompt Kit</strong> for Case 02 to double-check its complex
              tax and retirement projections. If any <strong>Case 02 derived narrative edits</strong>{' '}
              are needed (Age Pension taper, CGT waterfall, or multi-decade projections), escalate
              them to the technical owner.
            </li>
            <li>
              Open <strong>4. Download for Moodle</strong>. For PlanCheck Case 02, tick the
              acknowledgement checkbox confirming you reviewed the complex-modelling warning, then
              export your updated SCORM ZIPs.
            </li>
          </ol>
        </article>

        <article className="guide-usecase">
          <h4>Use Case 2 — 20 March / 20 September Centrelink (Services Australia) Update</h4>
          <ol className="guide-steps">
            <li>
              In <strong>1. Update Rates &amp; Rules</strong>, scroll to{' '}
              <strong>Services Australia (Centrelink)</strong> and update the effective date, next
              review date, homeowner couple assets thresholds, max fortnightly rate, and deeming
              figures.
            </li>
            <li>
              Open <strong>2. Review Changes</strong> and select <strong>Case 02 (Age Pension)</strong>{' '}
              to verify every threshold updated cleanly.
            </li>
            <li>
              Open <strong>3. Safety Checks</strong> and copy the <strong>Free-AI Prompt Kit</strong>{' '}
              into your preferred free AI chat to verify whether the Age Pension assets/income test
              numbers in Case 02 need manual narrative tweaks.{' '}
              <strong>Escalate any Case 02 derived narrative edits to the technical owner.</strong>
            </li>
            <li>
              Open <strong>4. Download for Moodle</strong>, tick the Case 02 complex-modelling
              acknowledgement checkbox, and export the updated PlanCheck ZIP.
            </li>
          </ol>
        </article>

        <article className="guide-usecase">
          <h4>Use Case 3 — Mid-Year Office Policy Change (Example: Ticket 02 Retention)</h4>
          <ol className="guide-steps">
            <li>
              In <strong>1. Update Rates &amp; Rules</strong>, go to{' '}
              <strong>Practice Policy &amp; Ticket-Specific Rules</strong> →{' '}
              <strong>FP Admin (PaperTrail) — Ticket 02</strong> and change{' '}
              <strong>Minimum Retention</strong> (for example, $6,000 to $7,500).
            </li>
            <li>
              Check the <strong>Calculated Partial Rollover</strong> box right underneath to confirm
              the new transfer amount ($134,500) is valid.
            </li>
            <li>
              Open <strong>2. Review Changes</strong> → <strong>Ticket 02</strong> to confirm the
              office rule, VistaSuper summary, sequence steps, debriefs, and Critical Risk threshold
              all updated with zero leftover $6,000 or $136,000 figures.
            </li>
            <li>
              Open <strong>4. Download for Moodle</strong> and export the updated PaperTrail ZIP.
            </li>
          </ol>
        </article>

        <article className="guide-usecase">
          <h4>
            {editionConfig.isCompanyEdition
              ? 'Use Case 4 — Downloading a Ready-to-Upload Moodle Package'
              : 'Use Case 4 — Exporting a Company-Branded vs. Neutral Moodle Package'}
          </h4>
          <ol className="guide-steps">
            <li>
              Open <strong>4. Download for Moodle</strong> and pick your target package under{' '}
              <strong>FP Admin (PaperTrail)</strong> or <strong>Paraplanning (PlanCheck)</strong>.
            </li>
            <li>
              Choose <strong>Use Built-in Base Shell</strong> (quickest for testing) or{' '}
              <strong>Update Your Existing Moodle Package (.zip)</strong> (recommended for live
              Moodle updates—upload your current simulator .zip when selected).
            </li>
            {editionConfig.isCompanyEdition ? (
              <li>
                Click <strong>Download Moodle ZIP</strong>. Your updated rates, existing Moodle
                course IDs, and company-branded styling are preserved automatically.
              </li>
            ) : (
              <>
                <li>
                  For a public or neutral version, click <strong>Download Neutral Moodle ZIP</strong>.
                </li>
                <li>
                  For internal corporate Moodle delivery, load or paste your company colour file
                  under <strong>Optional Company Brand Colours</strong> and click{' '}
                  <strong>Download Company-Branded ZIP</strong>. Your company colours stay strictly
                  in temporary browser memory and are never saved or shown in the preview.
                </li>
              </>
            )}
          </ol>
        </article>

        <article className="guide-usecase">
          <h4>Use Case 5 — Fixing a Red Download Lock</h4>
          <ol className="guide-steps">
            <li>
              RuleShift automatically pauses downloads whenever a critical error is detected (such as
              a retention amount larger than the account balance or a restricted compliance term).
            </li>
            <li>
              Open <strong>3. Safety Checks</strong> and filter by <strong>Red Blockers</strong> to
              read the plain-English problem and recovery step.
            </li>
            <li>
              Correct the value in <strong>1. Update Rates &amp; Rules</strong>. As soon as Red
              Blockers reach <strong>0</strong>, the download buttons unlock automatically.
            </li>
          </ol>
        </article>

        <article className="guide-usecase">
          <h4>Use Case 6 — Fast Updates With AI Assist &amp; Team File Sharing</h4>
          <ol className="guide-steps">
            <li>
              In <strong>1. Update Rates &amp; Rules</strong>, click <strong>AI Assist</strong>, pick
              your scope (1 July ATO, 20 Mar/Sep Centrelink, or Full Annual Refresh), and choose{' '}
              <strong>Mode A</strong> (AI searches .gov.au) or <strong>Mode B</strong> (paste
              official .gov.au text yourself for highest accuracy).
            </li>
            <li>
              Click <strong>Copy AI Research Prompt</strong> and paste it into your free AI tool
              (Gemini, ChatGPT, or Claude).
            </li>
            <li>
              Paste the AI’s JSON reply back into Step 2 and click{' '}
              <strong>Review Proposed Changes</strong>. Check the official .gov.au source links in
              the staged table—<strong>all rows start unticked by default</strong> so every change
              receives explicit human sign-off, and office policies are always locked.
            </li>
            <li>
              Click <strong>Apply Approved Changes</strong>, verify your scenarios in Tabs 2 and 3,
              then click <strong>Share / Import File</strong> →{' '}
              <strong>Save Verified Ruleset File</strong> to share one audited file with colleagues
              on Teams or SharePoint.
            </li>
          </ol>
        </article>
      </div>

      <hr className="section-divider" />

      <details className="glossary-details">
        <summary>Optional Glossary — Financial Planning &amp; Moodle Terms (Click to Expand)</summary>
        <div className="table-wrap" style={{ marginTop: 10 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Term</th>
                <th>Plain-English Meaning in RuleShift</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Review Anchor Date</strong></td>
                <td>
                  The reference &ldquo;today&rdquo; date inside a scenario. All relative dates
                  (signed ATP date, contribution date, document snapshots) shift automatically around
                  this date.
                </td>
              </tr>
              <tr>
                <td><strong>SG (Superannuation Guarantee)</strong></td>
                <td>Mandatory employer superannuation contribution percentage (12.0% in FY2026–27).</td>
              </tr>
              <tr>
                <td><strong>TSB (Total Super Balance)</strong></td>
                <td>
                  Prior 30 June superannuation balance used to check carry-forward concessional cap
                  eligibility (under $500,000).
                </td>
              </tr>
              <tr>
                <td><strong>NCC &amp; Bring-Forward Cap</strong></td>
                <td>
                  Non-Concessional (after-tax) contribution annual limit and 3-year bring-forward
                  limit. Triggering a bring-forward locks the cap from the year it started.
                </td>
              </tr>
              <tr>
                <td><strong>TBC (Transfer Balance Cap)</strong></td>
                <td>Lifetime cap on super moved into tax-free retirement-phase pensions.</td>
              </tr>
              <tr>
                <td><strong>ATP &amp; s290-170 NOI</strong></td>
                <td>
                  Authority to Proceed (valid 30 days) and Notice of Intent to claim a tax deduction
                  on a personal super contribution (must be acknowledged before rolling over).
                </td>
              </tr>
              <tr>
                <td><strong>Moodle Progress Save Size</strong></td>
                <td>
                  Moodle limits how many characters a SCORM activity can store to resume learner
                  attempts. RuleShift checks that PaperTrail stays safely under the limit.
                </td>
              </tr>
              <tr>
                <td><strong>SCORM 1.2 Package (ZIP)</strong></td>
                <td>
                  The zip file uploaded to Moodle. RuleShift keeps existing Moodle course IDs
                  unchanged so updating a package will not break past learner grades.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </details>

      <div className="callout is-green" style={{ marginTop: 14 }}>
        <div className="callout-main">
          <IconShieldCheck size={16} />
          <div className="callout-body">
            A matching printable copy of this guide is also saved in your project folder at{' '}
            <strong>docs/TRAINER_GUIDE.md</strong>.
          </div>
        </div>
      </div>
    </div>
  );
}
