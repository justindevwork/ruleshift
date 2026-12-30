# RuleShift — FP Simulator Updater (Trainer Instruction Guide)

A plain-English reference for **Financial Planning Training Specialists** updating **FP Admin (PaperTrail)** and **Paraplanning (PlanCheck)** for Moodle 4.5.

---

## What RuleShift Does in 30 Seconds

Update Australian statutory figures (ATO caps, tax rates, Centrelink thresholds) and office policy numbers **once**. RuleShift automatically updates both **FP Admin (PaperTrail)** and **Paraplanning (PlanCheck)** scenarios, runs compliance and math safety checks, and packages ready-to-upload Moodle SCORM 1.2 ZIPs right in your browser—with zero software installation.

> **Important — How to Open RuleShift:** Always open RuleShift through your team’s **internal HTTPS or Moodle link**. Never double-click `index.html` directly from your computer (`file://`), because browsers block module loading, local draft saves, and reliable ZIP downloads from disk.

### Company Edition vs. Portfolio Edition (UI Differences)

| Feature | Internal Company Edition | Public / Portfolio Edition |
| :--- | :--- | :--- |
| **App Appearance** | Pre-styled with internal company colours (loaded from local gitignored config). | Uses default Editorial Midnight & Champagne styling. |
| **Tab 4 Download Buttons** | Single **Download Moodle ZIP** button (company branding embedded automatically). | Two buttons: **Download Neutral Moodle ZIP** and **Download Company-Branded ZIP**. |
| **Optional Brand Colours Panel** | Hidden (no manual CSS upload needed). | Visible so users can paste/upload a temporary in-memory colour file. |

---

## How the 4 Workspace Tabs Fit Together

| Step | Tab | What You Do Here |
| :--- | :--- | :--- |
| **1** | **1. Update Rates & Rules** | Enter the new financial year, review dates, ATO caps, Services Australia thresholds, or office policy amounts. Your edits auto-save in your browser. |
| **2** | **2. Review Changes** | Compare every updated field side-by-side against the FY2026–27 baseline so you can confirm dates, dollar amounts, and answer keys cascaded accurately. |
| **3** | **3. Safety Checks** | Confirm there are **0 Red Blockers** (impossible math, restricted compliance terms, broken scoring totals, or oversized Moodle save files) and copy the Case 02 verification prompt when needed. |
| **4** | **4. Download for Moodle** | Download either a **Neutral Moodle ZIP** or a **Company-Branded ZIP** (using an optional colour file kept strictly in temporary browser memory) ready to upload to Moodle 4.5. |

---

## Ideal Step-by-Step Workflows by Use Case

### Use Case 1 — Annual 1 July ATO Rollover
1. Open **1. Update Rates & Rules** and update the Financial Year, start/end dates, and Review Dates for the new year.
2. Update the **ATO Statutory Caps & Rates** section (Superannuation Guarantee rate, Concessional Cap, Non-Concessional caps, Transfer Balance Cap, and any changed tax brackets).
3. Open **2. Review Changes** and scan all 7 FP Admin (PaperTrail) tickets, both Paraplanning (PlanCheck) cases, and both course lists to confirm dates rolled forward while historical dates (dates of birth, 2019 share cost bases, 2024 medical history) stayed untouched.
4. Open **3. Safety Checks**. Confirm **0 Red Blockers**, then copy the **Free-AI Verification Prompt** for Case 02 to double-check its complex tax and retirement projections. If any **Case 02 derived narrative edits** are needed (Age Pension taper, CGT waterfall, or multi-decade projections), escalate them to the technical owner.
5. Open **4. Download for Moodle**. For PlanCheck Case 02, tick the acknowledgement checkbox confirming you reviewed the complex-modelling warning, then export your updated SCORM ZIPs.

### Use Case 2 — 20 March / 20 September Centrelink (Services Australia) Update
1. In **1. Update Rates & Rules**, scroll to **Services Australia / Centrelink** and update the effective date, next indexation date, homeowner couple assets limits, max fortnightly rate, and deeming figures.
2. Open **2. Review Changes** and select **Case 02 (Age Pension)** to verify every threshold updated cleanly.
3. Open **3. Safety Checks** and copy the **Free-AI Verification Prompt** into ChatGPT, Gemini, or Claude to check whether the derived Age Pension figures in Case 02 need manual narrative tweaks. **Escalate any Case 02 derived narrative edits to the technical owner.**
4. Open **4. Download for Moodle**, tick the Case 02 complex-modelling acknowledgement checkbox, and export the updated PlanCheck package.

### Use Case 3 — Mid-Year Office Policy Change (Example: Ticket 02 Retention)
1. In **1. Update Rates & Rules**, go to **Practice Policy & Ticket-Specific Rules** → **FP Admin (PaperTrail) — Ticket 02** and change **Minimum Retention** (for example, `$6,000` to `$7,500`).
2. Check the **Calculated Partial Rollover** readout right underneath to confirm the new transfer amount (`$134,500`) is valid.
3. Open **2. Review Changes** → **Ticket 02** to confirm the office rule, VistaSuper summary, sequence steps, debriefs, and Critical Risk threshold all updated with zero leftover `$6,000` or `$136,000` figures.
4. Open **4. Download for Moodle** and export the updated PaperTrail ZIP.

### Use Case 4 — Downloading a Company-Branded vs. Neutral Moodle Package
1. Open **4. Download for Moodle** and pick your target activity under **FP Admin (PaperTrail)** or **Paraplanning (PlanCheck)**.
2. Choose **Use Built-in Base Shell** (quickest for testing) or **Update Your Existing Moodle Package (.zip)** (recommended for live Moodle updates—select your current `.zip` file once chosen).
3. For a public or neutral version, click **Download Neutral Moodle ZIP**.
4. For internal corporate Moodle delivery, upload or paste your company colour file under **Optional Company Brand Colours** and click **Download Company-Branded ZIP**.
   - **Privacy & Isolation:** Your company colours stay strictly in temporary browser memory for the downloaded ZIP only—they are never saved to browser storage and never appear in the preview.

### Use Case 5 — Unblocking a Red Download Lock
1. RuleShift automatically pauses downloads if a critical error is detected (such as a retention amount larger than the super balance, a restricted compliance term, or broken scoring totals).
2. Open **3. Safety Checks** and filter by **Red Blockers** to read the plain-English explanation and next step.
3. Fix the value in **1. Update Rates & Rules**. As soon as Red Blockers reach **0**, downloads unlock automatically.

### Use Case 6 — Fast Updates With AI Assist & Sharing a Verified Ruleset
1. In **1. Update Rates & Rules**, click **AI Assist**, pick your update scope (**1 July ATO Rollover**, **20 Mar / 20 Sep Centrelink**, or **Full Annual Refresh**), and choose:
   - **Mode A (AI Searches `.gov.au`):** Best with a web-enabled free AI tool.
   - **Mode B (Extract From Text I Paste):** Safest option—copy the official `ato.gov.au` or `servicesaustralia.gov.au` table yourself and paste it below the prompt.
2. Click **Copy AI Research Prompt**, run it in Gemini, ChatGPT, or Claude, then paste the JSON reply back into Step 2 and click **Review Proposed Changes**.
3. Verify each row's `.gov.au` source link in the **Verify Before Applying** table (**all rows start unticked by default** so every change receives explicit human sign-off, and office policies are locked against AI edits) and click **Apply Approved Changes**.
4. Once verified in Tabs 2 and 3, click **Share / Import File** → **Save Verified Ruleset File** and upload that `.json` file to Teams or SharePoint so every other trainer can import the exact same audited figures in one click.

---

## Practice Data & Developer Mode (Under the `More` Menu)

- **Try FY2027–28 Sample Data:** Located under **More** in the top bar so you can safely test a full rollover without touching live baseline figures. An amber banner appears while sample data is active so it is never confused with official ATO law.
- **Developer Mode:** Off by default to keep the workspace clean and trainer-focused. Technical staff can turn it on under **More** to inspect raw JSON paths, raw compiled JSON, internal error codes, and exact Moodle manifest identifiers.

---

## Optional Quick Glossary

| Term | Plain-English Meaning in RuleShift |
| :--- | :--- |
| **Review Date (Anchor Date)** | The reference "today" date inside a scenario. All relative dates (signed ATP, contribution date, document snapshots) shift automatically around this date. |
| **SG (Superannuation Guarantee)** | Mandatory employer superannuation contribution percentage (`12.0%` in FY2026–27). |
| **TSB (Total Super Balance)** | Prior 30 June super balance used to check carry-forward concessional cap eligibility (`< $500,000`). |
| **NCC & Bring-Forward Cap** | Non-Concessional (after-tax) annual limit and 3-year bring-forward limit. Triggering bring-forward locks the cap from the year it started. |
| **TBC (Transfer Balance Cap)** | Lifetime cap on super moved into tax-free retirement-phase pensions. |
| **ATP & s290-170 NOI** | Authority to Proceed (valid 30 days) and Notice of Intent to claim a personal super tax deduction (must be acknowledged before rolling over). |
| **Moodle Progress Save Size** | Moodle limits how many characters a SCORM activity can store to resume learner progress mid-attempt. RuleShift verifies PaperTrail stays safely under the limit. |
| **SCORM 1.2 Package (ZIP)** | The zip file uploaded to Moodle. RuleShift preserves existing Moodle course IDs so updating a package never breaks past learner grades. |
