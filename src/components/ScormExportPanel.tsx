import { useMemo, useRef, useState } from 'react';
import { validateBrandCss, type InMemoryBrandCssStore } from '../domain/brandCss';
import type { CartridgeBundleV1 } from '../domain/cartridgeBundle';
import { ACTIVE_EDITION_CONFIG, type EditionConfig } from '../domain/editionConfig';
import { ExportBlockedError } from '../domain/exportGuard';
import { getPlainFindingCopy } from '../domain/findingLabels';
import { patchScormPackage, type PatchScormResult } from '../domain/scormPatcher';
import {
  buildBaseShellZipForTarget,
  SCORM_EXPORT_TARGET_MAP,
  SCORM_EXPORT_TARGETS,
  type ScormExportTargetId,
} from '../domain/scormShellBuilder';
import type { SharedRulesetV1 } from '../domain/ruleset.schema';
import type { WorkspaceSnapshot } from '../domain/workspaceCompiler';
import {
  IconAlertTriangle,
  IconDownload,
  IconLock,
  IconShieldCheck,
  IconUpload,
  IconXOctagon,
} from './Icons';
import { InfoTooltip } from './InfoTooltip';

export interface ScormExportPanelProps {
  workspace: WorkspaceSnapshot;
  ruleset: SharedRulesetV1;
  brandStore: InMemoryBrandCssStore;
  developerMode: boolean;
  editionConfig?: EditionConfig;
  initialTarget?: ScormExportTargetId;
}

const SAMPLE_LOCAL_BRAND_CSS = `:root {
  --brand-primary: #0F4C81;
  --brand-accent: #1E6BB8;
  /* Example Temporary Company Brand Colours */
}`;

interface ExportReceipt {
  fileName: string;
  sizeBytes: number;
  mode: 'neutral' | 'branded' | 'company';
  manifestId: string;
  organizationId: string;
  itemId: string;
  fileList: string[];
  amberNotices: string[];
}

function triggerZipDownload(bytes: Uint8Array, fileName: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ScormExportPanel({
  workspace,
  ruleset,
  brandStore,
  developerMode,
  editionConfig = ACTIVE_EDITION_CONFIG,
  initialTarget = 'papertrail-ticket-02',
}: ScormExportPanelProps) {
  const [target, setTarget] = useState<ScormExportTargetId>(initialTarget);
  const [shellSource, setShellSource] = useState<'builtin' | 'upload'>('builtin');
  const [uploadedZip, setUploadedZip] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [brandCssDraft, setBrandCssDraft] = useState<string>(() => brandStore.get() ?? '');
  const [complexModellingAck, setComplexModellingAck] = useState(false);
  const [receipt, setReceipt] = useState<ExportReceipt | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const zipInputRef = useRef<HTMLInputElement | null>(null);
  const cssInputRef = useRef<HTMLInputElement | null>(null);

  const targetDescriptor = SCORM_EXPORT_TARGET_MAP[target];
  const targetArtifact = workspace.artifactMap[target];
  const cssReport = useMemo(() => validateBrandCss(brandCssDraft), [brandCssDraft]);
  const hasValidBrandCss = brandCssDraft.trim().length > 0 && cssReport.canExport;

  const needsComplexModellingAck =
    targetDescriptor.appId === 'plancheck' &&
    targetArtifact.report.findings.some(
      (f) => f.severity === 'AMBER' && f.code === 'COMPLEX_DERIVED_MODELLING_REVIEW',
    );
  const canBuildShell = shellSource === 'builtin' || uploadedZip !== null;
  const canExportNeutral =
    targetArtifact.report.canExport &&
    canBuildShell &&
    (!needsComplexModellingAck || complexModellingAck);
  const canExportBranded = canExportNeutral && hasValidBrandCss;

  const papertrailTargets = SCORM_EXPORT_TARGETS.filter((t) => t.appId === 'papertrail');
  const plancheckTargets = SCORM_EXPORT_TARGETS.filter((t) => t.appId === 'plancheck');

  const handleBrandCssChange = (next: string) => {
    setBrandCssDraft(next);
    setExportError(null);
    if (next.trim().length === 0) {
      brandStore.clear();
    } else {
      brandStore.set(next);
    }
  };

  const handleZipUpload = async (file: File | undefined) => {
    if (!file) return;
    const buffer = await file.arrayBuffer();
    setUploadedZip({ name: file.name, bytes: new Uint8Array(buffer) });
    setShellSource('upload');
    setExportError(null);
  };

  const handleCssUpload = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    handleBrandCssChange(text);
  };

  const runExport = (mode: 'neutral' | 'branded' | 'company') => {
    setExportError(null);
    try {
      const appId = targetDescriptor.appId;
      const baseZipBytes =
        shellSource === 'upload' && uploadedZip
          ? uploadedZip.bytes
          : buildBaseShellZipForTarget(target);

      const bundle: CartridgeBundleV1 = {
        bundleVersion: 1,
        appId,
        rulesetId: ruleset.rulesetId,
        effectiveFy: ruleset.effectiveFy,
        generatedAtIso: new Date().toISOString(),
        ruleset,
        manifest:
          appId === 'papertrail'
            ? workspace.artifactMap['papertrail-manifest'].compiled
            : workspace.artifactMap['plancheck-manifest'].compiled,
        scenarios: {
          [targetDescriptor.scenarioKey]: targetArtifact.compiled,
        },
      };

      const resolvedBrandCss =
        mode === 'company'
          ? editionConfig.companyScormCss
          : mode === 'branded'
            ? brandStore.get()
            : null;

      const result: PatchScormResult = patchScormPackage({
        appId,
        baseZipBytes,
        bundle,
        safetyReport: targetArtifact.report,
        brandCss: resolvedBrandCss,
      });

      const fySlug = ruleset.effectiveFy.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const fileName =
        mode === 'company'
          ? `${targetDescriptor.fileSlug}-${fySlug}.zip`
          : `${targetDescriptor.fileSlug}-${fySlug}-${mode}.zip`;

      const amberNotices = result.report.findings
        .filter((f) => f.severity === 'AMBER')
        .map((f) => f.message);

      triggerZipDownload(result.zipBytes, fileName);
      setReceipt({
        fileName,
        sizeBytes: result.zipBytes.byteLength,
        mode,
        manifestId: result.manifestIds.manifestId,
        organizationId: result.manifestIds.organizationId,
        itemId: result.manifestIds.itemId,
        fileList: result.fileList,
        amberNotices,
      });
    } catch (err) {
      if (err instanceof ExportBlockedError) {
        const summary = err.report.findings
          .filter((f) => f.severity === 'RED')
          .map((f) =>
            developerMode
              ? `${f.code}: ${f.message}`
              : `${getPlainFindingCopy(f).title}: ${f.message}`,
          )
          .join(' | ');
        setExportError(summary || err.message);
      } else {
        setExportError(err instanceof Error ? err.message : String(err));
      }
    }
  };

  const renderTargetRadio = (item: (typeof SCORM_EXPORT_TARGETS)[number]) => {
    const isSelected = target === item.id;
    const itemArtifact = workspace.artifactMap[item.id];
    const hasRed = itemArtifact.report.redCount > 0;
    const hasAmber = !hasRed && itemArtifact.report.amberCount > 0;
    return (
      <label key={item.id} className={`radio-pill${isSelected ? ' is-selected' : ''}`}>
        <input
          type="radio"
          name="scorm-target"
          checked={isSelected}
          onChange={() => {
            setTarget(item.id);
            setComplexModellingAck(false);
            setReceipt(null);
            setExportError(null);
          }}
        />
        <span>{item.shortLabel}</span>
        {hasRed && <span className="nav-badge is-red">Blocked</span>}
        {hasAmber && <span className="nav-badge is-amber">Review</span>}
        {developerMode && <span className="tech-tag">{item.manifestId}</span>}
      </label>
    );
  };

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <div className="label-row">
            <h2 className="panel-title">Choose Moodle Activity Package</h2>
            <InfoTooltip
              label="Moodle Activity Package help"
              text="Updates your Moodle SCORM 1.2 ZIP directly in this browser with no software install. Existing Moodle course IDs stay locked so past learner completions keep tracking."
            />
          </div>
          <p className="panel-desc">
            Updates any FP Admin (PaperTrail) ticket or Paraplanning (PlanCheck) case right in your
            browser while keeping existing Moodle course IDs unchanged.
          </p>
        </div>
        <span className={`status-chip ${targetArtifact.report.canExport ? 'is-green' : 'is-red'}`}>
          {targetArtifact.report.canExport ? (
            <IconShieldCheck size={14} />
          ) : (
            <IconLock size={14} />
          )}
          <span>{targetArtifact.report.canExport ? 'Ready to Download' : 'Download Paused'}</span>
        </span>
      </div>

      <div className="export-groups" role="radiogroup" aria-label="Select Moodle package">
        <div className="export-group">
          <div className="artifact-group-label">FP Admin (PaperTrail) — 7 Tickets</div>
          <div className="radio-row">{papertrailTargets.map(renderTargetRadio)}</div>
        </div>

        <div className="export-group">
          <div className="artifact-group-label">Paraplanning (PlanCheck) — 2 Cases</div>
          <div className="radio-row">{plancheckTargets.map(renderTargetRadio)}</div>
        </div>
      </div>

      <div className="base-shell-section">
        <div className="label-row" style={{ marginBottom: 8 }}>
          <span className="assist-step-title" style={{ marginBottom: 0 }}>
            Base Moodle Package Source
          </span>
          <InfoTooltip
            label="Base Moodle Package Source help"
            text="Choose Built-in Base Shell to test or preview a download right away. Choose Update Your Existing Moodle Package when you have the live simulator .zip file you want to update for Moodle."
          />
        </div>

        <div className="choice-stack" role="radiogroup" aria-label="Base Moodle package source">
          <label className={`choice-card${shellSource === 'builtin' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="shell-source"
              checked={shellSource === 'builtin'}
              onChange={() => {
                setShellSource('builtin');
                setExportError(null);
              }}
            />
            <div className="choice-card-body">
              <div className="choice-card-head">
                <strong>Use Built-in Base Shell</strong>
                <span className="nav-badge is-pass">Quickest for Testing</span>
              </div>
              <span className="choice-card-desc">
                Uses RuleShift’s built-in Moodle 4.5 package template so you can generate and check
                a download right away without uploading any file.
              </span>
            </div>
          </label>

          <label className={`choice-card${shellSource === 'upload' ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name="shell-source"
              checked={shellSource === 'upload'}
              onChange={() => {
                setShellSource('upload');
                setExportError(null);
              }}
            />
            <div className="choice-card-body">
              <div className="choice-card-head">
                <strong>Update Your Existing Moodle Package (.zip)</strong>
                <span className="nav-badge">Recommended for Live Moodle</span>
              </div>
              <span className="choice-card-desc">
                Upload the simulator .zip file you already use in Moodle. RuleShift updates the
                rates and scenarios inside it while keeping your existing course IDs untouched.
              </span>

              {shellSource === 'upload' && (
                <div className="choice-card-upload">
                  <input
                    ref={zipInputRef}
                    type="file"
                    accept=".zip,application/zip"
                    style={{ display: 'none' }}
                    onChange={(e) => handleZipUpload(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={(e) => {
                      e.preventDefault();
                      zipInputRef.current?.click();
                    }}
                  >
                    <IconUpload size={14} />
                    <span>
                      {uploadedZip ? 'Replace Uploaded .zip File' : 'Select Your Moodle .zip File'}
                    </span>
                  </button>
                  <span className="field-hint">
                    {uploadedZip
                      ? `Loaded: ${uploadedZip.name}`
                      : 'Select a .zip file to enable the download buttons below.'}
                  </span>
                </div>
              )}
            </div>
          </label>
        </div>
      </div>

      {editionConfig.showOptionalBrandPanel && (
        <>
          <hr className="section-divider" />

          <div className="panel-header">
            <div>
              <div className="label-row">
                <h2 className="panel-title">Optional Company Brand Colours (Temporary Only)</h2>
                <InfoTooltip
                  label="Optional Company Brand Colours help"
                  text="Paste or upload your organisation's CSS colour overrides if you want a branded Moodle package. It stays in temporary browser memory only—never saved and never shown in the preview."
                />
              </div>
              <p className="panel-desc">
                Included only inside your downloaded Branded Moodle ZIP. Never saved to this browser
                and never applied to the preview.
              </p>
            </div>
            <div className="btn-row">
              <input
                ref={cssInputRef}
                type="file"
                accept=".css,text/css"
                style={{ display: 'none' }}
                onChange={(e) => handleCssUpload(e.target.files?.[0])}
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => cssInputRef.current?.click()}
              >
                <IconUpload size={15} />
                <span>Upload Colour File</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleBrandCssChange(SAMPLE_LOCAL_BRAND_CSS)}
              >
                <span>Try Sample Colours</span>
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleBrandCssChange('')}
                disabled={brandCssDraft.length === 0}
              >
                <span>Clear</span>
              </button>
            </div>
          </div>

          <textarea
            aria-label="Optional company brand colours stylesheet"
            className={`textarea${brandCssDraft.trim() && !cssReport.canExport ? ' is-invalid' : ''}`}
            placeholder=":root { --brand-primary: #0F4C81; }"
            value={brandCssDraft}
            onChange={(e) => handleBrandCssChange(e.target.value)}
          />

          {brandCssDraft.trim().length > 0 && !cssReport.canExport && (
            <div className="callout is-red" style={{ marginTop: 10 }} role="alert">
              <div className="callout-main">
                <IconXOctagon size={18} />
                <div className="callout-body">
                  <strong className="callout-title">Company Colour File Needs Attention</strong>
                  {cssReport.findings.map((f, i) => (
                    <div key={`${f.code}-${i}`}>
                      {getPlainFindingCopy(f).title}: {f.message}
                      {developerMode && (
                        <span className="tech-tag" style={{ marginLeft: 8 }}>
                          {f.code}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {!targetArtifact.report.canExport && (
        <div className="callout is-red" style={{ marginTop: 14 }} role="alert">
          <div className="callout-main">
            <IconAlertTriangle size={18} />
            <div className="callout-body">
              <strong className="callout-title">Download Paused</strong>
              {targetArtifact.label} has {targetArtifact.report.redCount} red blocker(s). Open{' '}
              <strong>3. Safety Checks</strong> to fix them first.
            </div>
          </div>
        </div>
      )}

      {needsComplexModellingAck && targetArtifact.report.canExport && (
        <div className="callout is-amber" style={{ marginTop: 14 }} role="note">
          <div className="callout-main">
            <IconAlertTriangle size={18} />
            <div className="callout-body">
              <strong className="callout-title">
                Complex Modelling Review Required Before Exporting PlanCheck
              </strong>
              This scenario includes complex derived modelling (such as Age Pension taper, CGT
              waterfall, or multi-decade projections). Confirm you checked the Free-AI Prompt Kit
              in <strong>3. Safety Checks</strong> and escalated any derived narrative changes to
              the technical owner.
              <label
                htmlFor="ack-complex-modelling"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  marginTop: 8,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <input
                  id="ack-complex-modelling"
                  type="checkbox"
                  checked={complexModellingAck}
                  onChange={(e) => setComplexModellingAck(e.target.checked)}
                />
                <span>
                  I have reviewed Case 02’s derived modelling warning and escalated any narrative
                  updates if needed.
                </span>
              </label>
            </div>
          </div>
        </div>
      )}

      {exportError && (
        <div className="callout is-red" style={{ marginTop: 14 }} role="alert">
          <div className="callout-main">
            <IconXOctagon size={18} />
            <div className="callout-body">
              <strong className="callout-title">Could Not Create Moodle Package</strong>
              {exportError}
            </div>
          </div>
        </div>
      )}

      <div className="btn-row" style={{ marginTop: 18 }}>
        {editionConfig.showOptionalBrandPanel ? (
          <>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!canExportNeutral}
              onClick={() => runExport('neutral')}
            >
              <IconDownload size={15} />
              <span>Download Neutral Moodle ZIP</span>
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              disabled={!canExportBranded}
              onClick={() => runExport('branded')}
            >
              <IconDownload size={15} />
              <span>Download Company-Branded ZIP</span>
            </button>

            <InfoTooltip
              label="Neutral vs Company-Branded download help"
              text="Neutral ZIP uses clean default styling with zero company colours. Company-Branded ZIP applies your temporary colour file above and verifies zero personal portfolio colours leaked."
            />
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!canExportNeutral}
              onClick={() => runExport('company')}
            >
              <IconDownload size={15} />
              <span>Download Moodle ZIP</span>
            </button>

            <InfoTooltip
              label="Download Moodle ZIP help"
              text="Exports a ready-to-upload Moodle 4.5 SCORM 1.2 package with your updated rates, existing course IDs, and company-branded styling preserved."
            />
          </>
        )}
      </div>

      {receipt && (
        <div className="callout is-green" style={{ marginTop: 16 }} role="status">
          <div className="callout-main">
            <IconShieldCheck size={18} />
            <div className="callout-body">
              <strong className="callout-title">
                {receipt.mode === 'company'
                  ? 'Ready for Moodle — SCORM ZIP Downloaded'
                  : `Ready for Moodle — ${receipt.mode === 'branded' ? 'Company-Branded' : 'Neutral'} ZIP Downloaded`}
              </strong>
              <div className="receipt-grid">
                <div className="receipt-item">
                  <span>File Name</span>
                  <strong>{receipt.fileName}</strong>
                </div>
                <div className="receipt-item">
                  <span>File Size</span>
                  <strong className="tabular">
                    {(receipt.sizeBytes / 1024).toFixed(1)} KB
                  </strong>
                </div>
                <div className="receipt-item">
                  <span>Moodle Course Tracking</span>
                  <strong>
                    {receipt.mode === 'company'
                      ? 'Existing IDs & company branding preserved'
                      : 'Existing IDs preserved'}
                  </strong>
                </div>
                {developerMode && (
                  <>
                    <div className="receipt-item">
                      <span>Manifest ID</span>
                      <span className="tech-tag">{receipt.manifestId}</span>
                    </div>
                    <div className="receipt-item">
                      <span>Item ID</span>
                      <span className="tech-tag">{receipt.itemId}</span>
                    </div>
                  </>
                )}
              </div>
              {receipt.amberNotices.length > 0 && (
                <div style={{ marginTop: 8, fontSize: '0.84rem' }}>
                  <strong>Note:</strong> {receipt.amberNotices.join(' ')}
                </div>
              )}
              {developerMode && (
                <div style={{ marginTop: 8, fontSize: '0.78rem' }}>
                  Packaged files: {receipt.fileList.join(', ')}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
