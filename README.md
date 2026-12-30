# RuleShift — FP Simulator Updater (`v1.0`)

Zero-install static browser utility supporting annual regulatory rollover, safety checks, and Moodle 4.5 SCORM 1.2 packaging for **FP Admin (PaperTrail)** and **Paraplanning (PlanCheck)**.

## Slice 1 (Pure Domain Engine)

- **Contracts & Rulesets:**
  - `src/domain/ruleset.schema.ts` — locked `SharedRulesetV1` schema.
  - `src/data/ruleset.fy2026-27.json` — verified FY2026–27 baseline.
  - `fixtures/ruleset.fy2027-28.mock.json` — synthetic FY2027–28 rollover test fixture.
- **Pure Domain Engine:**
  - `src/domain/storageKeys.ts` — `ruleshift_v1_*` namespace helper.
  - `src/domain/tokenEngine.ts` — zero-`eval()` token compiler, UTC-neutral calendar arithmetic, formatters, exact `[start, end)` output span tracking, `$numericBindings` (with optional `format`), allowlisted `calc:` functions, dynamic tax bracket resolution, and fail-closed Case 01/02 & Ticket 07 bounds.
  - `src/domain/driftLinter.ts` — unresolved token check, span-masked stray FY/date check (ISO, AU text, and AU slash-dates with `{{lit:...}}` and historical exemptions), prose-vs-scoring math parity, Ticket 02 stale baseline sentinel check, complex derived-modelling AMBER guard, and universal + PaperTrail-only vendor-tool banlists.
  - `src/domain/exportGuard.ts` — fail-closed `exportSafetyGatedZip` backed by `fflate`.
  - `src/domain/papertrailAdapter.ts` — PaperTrail cartridge/manifest validator, faithful `encodeSuspendData()` byte-budget gate (`<= 700` v2 / `<= 1,500` ceiling), stage point sum invariant (`25 / 45`), and `evaluateTicket()` parity scorer.
  - `src/domain/plancheckAdapter.ts` — `PlanCheckCaseV1` / `PlanCheckManifestV1` schema, skip rules for `archived` / `file: null`, 100-point / 5-flaw invariant, and universal-only banlist.
- **Tokenized Templates (`src/data/templates/`):**
  - FP Admin (PaperTrail): `ticket-01.template.json` through `ticket-07.template.json` + `manifest.template.json` (all 7 tickets across `schemaVersion` 1 and 2)
  - Paraplanning (PlanCheck): `case-01.template.json`, `case-02.template.json`, `manifest.template.json`
  - Verbatim FY2026–27 baselines stored under `fixtures/baselines/` for 1:1 round-trip verification across all 11 artifacts.

## Slice 2 (SCORM 1.2 Patcher & Local Brand CSS Isolation)

- `src/domain/cartridgeBundle.ts` — XSS-safe `./cartridge-data.js` bundle emitter (`window.__RULESHIFT_CARTRIDGE_BUNDLE__`) and pure parser (zero `eval()`, handles `);` inside scenario prose).
- `src/domain/brandCss.ts` — local brand CSS validator (blocks markdown fences, external `@import`/`url()` CDNs, script breakouts, unbalanced braces, and portfolio hexes `#43307A` / `#6D4CC2` / `#FDE68A`), in-memory-only brand store, and storage sanitizer under `ruleshift_v1_*`.
- `src/domain/scormPatcher.ts` — browser-native `fflate` Moodle 4.5 SCORM 1.2 patcher enforcing frozen manifest/org/item IDs, lowercase `adlcp:scormtype="sco"`, legacy `<adlcp:masteryscore>` auto-strip with `AMBER` reminder (strictly `RED` post-patch), `<file href>` parity (with `./` normalization), hashed Vite entry script & CSS cascade order, fail-closed `__RULESHIFT_CARTRIDGE_BUNDLE__` runtime boot hook check, scoped zero-CDN/active-loader scan, PaperTrail Tier 2 sentinel checks, and dual-brand isolation.
- `src/components/LivePreview.tsx` — isolated preview component that never accepts or reads local brand CSS.

## Slice 3 (Trainer-Facing UI Workbench & Guide)

- **Support Modules:** `src/domain/aiAssistPrompt.ts`, `src/domain/aiImportParser.ts`, `src/domain/rulesetTransfer.ts`, `src/domain/diffEngine.ts`, `src/domain/findingLabels.ts`, `src/domain/promptKit.ts`, `src/domain/scormShellBuilder.ts`, `src/domain/workspaceCompiler.ts`.
- **Stylesheet:** `src/styles/ruleshift.css` (Editorial Midnight & Champagne tokens in restrained Operate mode, clean sans-serif throughout with zero monospace/typewriter font, zero external fonts/CDNs, `tabular-nums`, `prefers-reduced-motion`, and `@media print` for the Trainer Guide).
- **Trainer-First UX (`src/components/`):**
  - Dismissible 4-step **Quick-Start** orientation strip and secondary **More ▾** menu housing **Try FY2027–28 Sample Data**, **Reset All Edits**, and an opt-in **Developer Mode** toggle (off by default so raw JSON paths, raw JSON data, error codes, and manifest IDs stay out of the way).
  - `AiAssistPanel.tsx` — scoped AI research prompt generator (Mode A `.gov.au` search & Mode B extract-from-pasted-text), multi-fence JSON extractor with comment stripping, deterministic sanity/scope/policy firewall (all staged rows default unticked for explicit human sign-off), hardened `.gov.au` URL validator, Option C Team Ruleset `.json` export/import with synthetic/older-FY warnings and full FY-date/bounds validation.
  - `InfoTooltip.tsx` — keyboard- and hover-accessible contextual tooltips on key fields and buttons.
  - `TrainerGuidePanel.tsx` + standalone printable [`docs/TRAINER_GUIDE.md`](docs/TRAINER_GUIDE.md) — covers features, HTTPS/Moodle launch guidance, Company vs. Portfolio Edition differences, 6 real-world workflows, and an optional collapsible glossary.
  - `RulesetEditor.tsx`, `DiffPreviewPanel.tsx`, `SafetyAuditPanel.tsx`, `ScormExportPanel.tsx` — plain-English trainer controls (read-only Ticket 03 cash reserve reference, Case 02 pre-export acknowledgement checkbox) with full Developer Mode inspection when toggled on.

## Dual-Edition Build Architecture (Portfolio vs. Internal Company)

RuleShift supports two static editions from one codebase with strict dual-brand isolation:

- **Portfolio Edition (`npm run build` → `dist/`):** Public/GitHub default using Editorial Midnight & Champagne (`src/styles/theme.portfolio.css`), keeping the in-memory **Optional Company Brand Colours** workflow. Verified at build time (`scripts/check-portfolio-build.mjs`) to guarantee zero local company colours leak into `dist/`.
- **Internal Company Edition (`npm run build:company` → `dist-company/`, gitignored):** Loads gitignored `src/styles/theme.company.local.css` for the app UI and `src/styles/scorm.company.local.css` for Moodle SCORM packages, hides the Optional Company Brand Colours upload panel in favor of a single **Download Moodle ZIP** action, asserts Vite `define` injected SCORM CSS custom property tokens into the built JS bundle, blocks external `src=`/`href=` attributes in `dist-company/index.html`, and verifies zero portfolio hex codes leak into `dist-company/`.

## Commands

```bash
npm run dev            # Portfolio edition dev server
npm run dev:company    # Internal company edition dev server
npx tsc --noEmit
npm run eval
npm test
npm run build          # Portfolio edition -> dist/
npm run build:company  # Internal company edition -> dist-company/ (gitignored)
```

## Eval Gate & Test Suite

`npm run eval` executes all 8 frozen eval cases (`EVAL-RS-01` through `EVAL-RS-08`) headless via Vitest and prints:

`STATUS: PASS | Failed: 0 | Total: 8`

`npm test` runs all 5 test suites (**36 tests**), including `tests/premortem.patches.test.ts` covering the Phase 4 Pre-Mortem P0/P1 regression checks.

## Guardrails

- All browser storage keys use the `ruleshift_v1_*` prefix only.
- PaperTrail (`AU_FP_ADMIN_WB_V1_*` / `V2_*`) and PlanCheck SCO IDs are immutable.
- Zero external CDNs; `fflate` handles all SCORM ZIP patching in-browser.
- Optional local brand CSS stays strictly in memory for downloaded Moodle ZIPs only.
