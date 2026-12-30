# RuleShift — FP Simulator Updater (`v1.0`)

[![Live Demo](https://img.shields.io/badge/Launch-Live%20Demo-43307A?style=for-the-badge)](https://justindevwork.github.io/ruleshift/)
[![SCORM 1.2](https://img.shields.io/badge/Moodle-SCORM%201.2%20Patcher-15803D?style=for-the-badge)](#)
[![FY2026-27](https://img.shields.io/badge/Ruleset-AU%20FY2026--27-1E1B2E?style=for-the-badge)](#)

**RuleShift** is a zero-install, browser-native regulatory rollover, compliance safety-check, and Moodle 4.5 SCORM 1.2 packaging workbench built to maintain Australian financial planning training simulators without developer intervention.

It is the companion operations engine behind the **Advice Ops Training Suite**, updating all **11 scenario & manifest files** across [**PaperTrail**](https://justindevwork.github.io/fpadmin-workflow-sim/) (*Australian Financial Planning Admin Simulator* — 7 operational tickets) and [**PlanCheck**](https://justindevwork.github.io/advice-qa-simulator/) (*Australian Paraplanning QA Simulator* — 2 Statement of Advice pre-vet cases) from a single source of truth.

> **For Recruiters & Hiring Managers:** Click **Launch Live Demo** above (or run `npm run dev` locally) to test RuleShift in your browser with zero login or backend setup. Open **More → Try FY2027–28 Sample Data** to watch a full Australian financial-year rollover cascade live across all 7 FP Admin tickets and both Paraplanning cases, run automated compliance/math safety gates, and generate a ready-to-upload Moodle 4.5 SCORM 1.2 ZIP right in the browser. All data is 100% synthetic and unbranded.

<!-- Optional: Save a screenshot of RuleShift at docs/preview.png and uncomment the line below -->
<!-- ![RuleShift — FP Simulator Updater Preview](docs/preview.png) -->

---

### The L&D Maintenance Problem It Solves
Australian financial planning training simulators decay fast: **1 July** brings new ATO superannuation caps, Transfer Balance Cap indexation, and tax brackets; **20 March & 20 September** bring Services Australia Age Pension and deeming updates; and practices revise internal policy floors mid-year. Updating hardcoded scenario JSONs by hand across multiple SCORM packages invites silent answer-key drift, broken scoring totals, stale financial years, and accidentally mutated Moodle SCO IDs that wipe learner gradebook history.

RuleShift turns a multi-day developer maintenance task into a safe, repeatable 4-step trainer workflow:

1. **Update Rates & Rules Once** — Edit ATO statutory caps, Centrelink thresholds, shared office rules, or cleanly separated ticket-specific settings (or use the built-in **AI Assist** prompt & verification firewall).
2. **Review Changes Side-by-Side** — Inspect every cascaded date, dollar figure, work order number, and answer key across all 11 files while preserving historical facts (dates of birth, 2019 share cost bases, 2024 medical history, statutory commencement dates).
3. **Pass Automated Safety Checks** — Fail-closed gates block downloads if math becomes impossible, prose drifts from scoring keys, stage point totals break, restricted compliance terms appear, or `cmi.suspend_data` exceeds Moodle's byte budget.
4. **Download for Moodle 4.5** — Patch SCORM 1.2 ZIPs entirely in-browser via `fflate` (`./cartridge-data.js` runtime bundle), preserving frozen Moodle manifest/item IDs and strict dual-brand isolation.

---

### Part of the Advice Ops Training Suite

RuleShift was designed alongside two live Moodle-ready simulators that both implement its `./cartridge-data.js` (`window.__RULESHIFT_CARTRIDGE_BUNDLE__`) runtime boot hook:

| App | Role in the Suite | What It Covers | Live Demo |
| :--- | :--- | :--- | :--- |
| **PaperTrail** | *FP Admin Operations Simulator* | 7 Moodle Single-SCO operational cases (pre-advice checks, super rollover & s290-170 NOI sequencing, wrap setup & fee consent, PII/NDB quarantine, product research, insurance QA, OMT & investment bond 125% rule) + linked Day 1 → Day 5 Capstone. | [Launch PaperTrail](https://justindevwork.github.io/fpadmin-workflow-sim/) |
| **PlanCheck** | *Paraplanning Pre-Vet QA Simulator* | 2 interactive Statement of Advice (SOA) pre-vetting cases (Foundational Mid-Career Accumulators & Intermediate Pre-Retirement / Age Pension Transition) with 3-tab Mini-CRM, 15-clause SOA review, and anti-gaming scoring. | [Launch PlanCheck](https://justindevwork.github.io/advice-qa-simulator/) |
| **RuleShift** *(this repo)* | *FP Simulator Updater* | Single-source annual regulatory rollover, compliance/math drift linter, AI-assisted statutory research firewall, and browser-native Moodle 4.5 SCORM 1.2 packager powering both simulators. | [Launch RuleShift](https://justindevwork.github.io/ruleshift/) |

---

### Key Engineering & Instructional Design Highlights

- **Deterministic Zero-`eval()` Token Compiler (`src/domain/tokenEngine.ts`):** UTC-neutral calendar date arithmetic with chained offsets (`fy_start-6m+13d`, `anchor-1y-38d`), AUD/percentage/date formatters, genuine JSON `$numericBindings`, and strictly allowlisted `calc:` functions. Every template compiles 1:1 deep-equal back to its FY2026–27 baseline (`0` diffs).
- **Fail-Closed Compliance & Scoring Safety Linter (`src/domain/driftLinter.ts`, `papertrailAdapter.ts`, `plancheckAdapter.ts`):**
  - Catches unresolved tokens, stray FY/date references (with `{{lit:...}}` and historical exemptions), and prose-vs-scoring math mismatches.
  - Enforces universal banned compliance/brand terms (`Fee Disclosure Statement`, `FDS`, `RITC`, `Duty of Disclosure`, etc.) plus PaperTrail-only vendor-tool bans (`Xtools+`, `WealthSolver`, `Risk Researcher`).
  - Verifies PaperTrail Stage 2 point invariants (`25 / 45`), PlanCheck flaw invariants (`100` pts across `5` flaws), and worst-case `cmi.suspend_data` byte budgets (peak `446` chars across all 7 tickets, well inside the `<= 700` target and `<= 1,500` ceiling).
  - Surfaces an **AMBER** review gate + ready-to-copy **Free-AI Verification Prompt** for PlanCheck Case 02's multi-step Age Pension & CGT modelling.
- **Browser-Native Moodle 4.5 SCORM 1.2 Patcher (`src/domain/scormPatcher.ts`):** Patches all **9 Single-SCO targets** (7 FP Admin tickets + 2 PlanCheck cases) in-browser with `fflate`, enforcing frozen manifest/org/item IDs, lowercase `adlcp:scormtype="sco"`, `<file href>` parity, zero external CDNs, XSS-safe `./cartridge-data.js`, and PaperTrail Tier 2 sentinel checks.
- **Scoped AI Assist & Team Ruleset Sharing (`src/domain/aiAssistPrompt.ts`, `aiImportParser.ts`, `rulesetTransfer.ts`):** Generates strict `.gov.au` research prompts (Mode A web search or Mode B paste-official-text), filters AI JSON replies through a deterministic allowlist & sanity-range firewall (locking out office policies and rejecting placeholder URLs), and exports/imports audited `.json` ruleset files for team reuse.
- **Trainer-First UX & Dual-Edition Brand Isolation:**
  - Clean sans-serif Operate-mode UI with `tabular-nums`, dismissible 4-step Quick-Start guide, contextual tooltips, standalone printable [`docs/TRAINER_GUIDE.md`](docs/TRAINER_GUIDE.md), and an opt-in **Developer Mode** toggle (keeping raw JSON paths, error codes, and manifest IDs out of trainers' way by default).
  - **Portfolio Edition (`npm run build` → `dist/`):** Public *Editorial Midnight & Champagne* theme with temporary in-memory **Optional Company Brand Colours** (never saved to `localStorage`, never shown in `LivePreview`).
  - **Internal Company Edition (`npm run build:company` → `dist-company/`, gitignored):** Swaps to gitignored local brand CSS at build time, hides the temporary colour uploader in favour of a single **Download Moodle ZIP** button, and runs automated cross-brand leak audits on both builds.

### Built By
**Justin Carlo Yebes** — Training Specialist, Moodle LMS Admin & Australian Paraplanner  
[Portfolio Hub](https://github.com/justindevwork) | [LinkedIn](https://www.linkedin.com/in/justincarloyebes/)

---

## Quick Start & Commands

### Prerequisites
- Node.js `20+`

### Common Commands
```bash
# Install dependencies
npm install

# Run local dev server (Portfolio Edition)
npm run dev

# Run local dev server (Internal Company Edition — requires gitignored *.company.local.css)
npm run dev:company

# Strict TypeScript check
npx tsc --noEmit

# Run frozen 8-case eval matrix (EVAL-RS-01..08) -> STATUS: PASS | Failed: 0 | Total: 8
npm run eval

# Run full unit & integration suite (26 tests across 4 files)
npm test

# Build public Portfolio Edition into dist/ (verified zero local company colour leaks)
npm run build

# Build Internal Company Edition into gitignored dist-company/ (verified zero portfolio leaks & zero CDNs)
npm run build:company
```

---

## Architecture Overview

- `src/domain/` — Pure deterministic domain modules: `ruleset.schema.ts`, `tokenEngine.ts`, `driftLinter.ts`, `papertrailAdapter.ts`, `plancheckAdapter.ts`, `exportGuard.ts`, `cartridgeBundle.ts`, `brandCss.ts`, `scormPatcher.ts`, `scormShellBuilder.ts`, `workspaceCompiler.ts`, `diffEngine.ts`, `aiAssistPrompt.ts`, `aiImportParser.ts`, `rulesetTransfer.ts`, `editionConfig.ts`, `storageKeys.ts`.
- `src/data/` — Locked `ruleset.fy2026-27.json` baseline and tokenized templates for all 7 PaperTrail tickets, both PlanCheck cases, and both manifests (`src/data/templates/`).
- `fixtures/` — Synthetic `ruleset.fy2027-28.mock.json` rollover fixture and verbatim FY2026–27 baselines for 1:1 round-trip verification.
- `src/components/` — Trainer-facing workbench (`RulesetEditor`, `DiffPreviewPanel`, `LivePreview`, `SafetyAuditPanel`, `ScormExportPanel`, `AiAssistPanel`, `TrainerGuidePanel`, `InfoTooltip`).
- `scripts/` — Headless eval runner (`run-eval.mjs`) and dual-edition build/leak-check scripts (`check-portfolio-build.mjs`, `build-company.mjs`).
- `tests/` — Frozen 8-case eval matrix (`eval.matrix.test.ts`), 7-ticket & 9-SCO integration suite (`papertrailTickets.test.ts`), AI Assist firewall tests (`aiAssist.test.ts`), and UI/edition tests (`workspace.ui.test.ts`).

## Documentation & Guardrails

- **Printable Trainer Guide:** [`docs/TRAINER_GUIDE.md`](docs/TRAINER_GUIDE.md)
- **Browser Storage Namespace:** Strictly `ruleshift_v1_*` only; optional local brand CSS never touches `localStorage`.
- **Immutable Identifiers:** PaperTrail (`AU_FP_ADMIN_WB_V1_*` / `V2_*`) and PlanCheck SCO IDs are never mutated.
- **Zero External CDNs:** 100% self-contained static bundle (`fflate` in-browser ZIP patching, system font stack).
- **Disclaimer:** Synthetic FY2026–27 Educational Simulation — Not Financial Advice.
