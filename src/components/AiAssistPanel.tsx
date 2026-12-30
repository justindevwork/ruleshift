import { useMemo, useRef, useState } from 'react';
import {
  buildAiResearchPrompt,
  type AiResearchMode,
  type AiUpdateScope,
} from '../domain/aiAssistPrompt';
import {
  applyApprovedChanges,
  parseAiUpdateInput,
  type AiStagedReviewResult,
  type StagedChangeRow,
} from '../domain/aiImportParser';
import {
  exportVerifiedRulesetJson,
  parseSharedRulesetFile,
  type ParsedSharedRulesetResult,
} from '../domain/rulesetTransfer';
import type { SharedRulesetV1 } from '../domain/ruleset.schema';
import {
  IconAlertTriangle,
  IconCheck,
  IconCopy,
  IconDownload,
  IconExternalLink,
  IconShieldCheck,
  IconSparkles,
  IconUpload,
  IconX,
  IconXOctagon,
} from './Icons';
import { InfoTooltip } from './InfoTooltip';

export interface AiAssistPanelProps {
  mode: 'ai' | 'transfer';
  ruleset: SharedRulesetV1;
  developerMode: boolean;
  onApplyRuleset: (next: SharedRulesetV1, confirmationMessage: string) => void;
  onClose: () => void;
}

function triggerJsonDownload(json: string, fileName: string): void {
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AiAssistPanel({
  mode,
  ruleset,
  developerMode,
  onApplyRuleset,
  onClose,
}: AiAssistPanelProps) {
  const [scope, setScope] = useState<AiUpdateScope>('ato_july');
  const [researchMode, setResearchMode] = useState<AiResearchMode>('web_search');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [rawAiInput, setRawAiInput] = useState('');
  const [reviewResult, setReviewResult] = useState<AiStagedReviewResult | null>(null);
  const [stagedRows, setStagedRows] = useState<StagedChangeRow[]>([]);

  // Team Ruleset Share (Option C) state
  const [transferPreview, setTransferPreview] = useState<ParsedSharedRulesetResult | null>(null);
  const [exportedFileName, setExportedFileName] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);

  const aiFileRef = useRef<HTMLInputElement | null>(null);
  const teamFileRef = useRef<HTMLInputElement | null>(null);

  const promptText = useMemo(
    () => buildAiResearchPrompt(ruleset, scope, researchMode),
    [ruleset, scope, researchMode],
  );

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      setCopiedPrompt(false);
    }
  };

  const handleParseAi = (textOverride?: string) => {
    const sourceText = textOverride ?? rawAiInput;
    const parsed = parseAiUpdateInput(sourceText, ruleset, scope);
    setReviewResult(parsed);
    setStagedRows(parsed.rows);
  };

  const handleAiFileUpload = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setRawAiInput(text);
    handleParseAi(text);
  };

  const toggleRowApproval = (field: string) => {
    setStagedRows((prev) =>
      prev.map((row) =>
        row.field === field && !row.blocked ? { ...row, approved: !row.approved } : row,
      ),
    );
  };

  const setAllVerified = (approve: boolean) => {
    setStagedRows((prev) =>
      prev.map((row) => {
        if (row.blocked) return row;
        if (approve) {
          return row.status !== 'unverified' && row.warnings.length === 0
            ? { ...row, approved: true }
            : row;
        }
        return { ...row, approved: false };
      }),
    );
  };

  const approvedCount = stagedRows.filter((r) => r.approved && !r.blocked).length;

  const handleApplyAiChanges = () => {
    if (approvedCount === 0) return;
    setApplyError(null);
    try {
      const updated = applyApprovedChanges(ruleset, stagedRows);
      onApplyRuleset(
        updated,
        `Applied ${approvedCount} verified change${approvedCount === 1 ? '' : 's'} from AI Assist. Review updated scenarios in 2. Review Changes.`,
      );
    } catch (err) {
      setApplyError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleExportTeamFile = () => {
    const { fileName, json } = exportVerifiedRulesetJson(ruleset);
    triggerJsonDownload(json, fileName);
    setExportedFileName(fileName);
  };

  const handleTeamFileUpload = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setTransferPreview(parseSharedRulesetFile(text, ruleset));
  };

  const handleApplyTeamFile = () => {
    if (!transferPreview?.ok || !transferPreview.ruleset) return;
    onApplyRuleset(
      transferPreview.ruleset,
      `Imported team ruleset (${transferPreview.ruleset.effectiveFy}) with ${transferPreview.diffs.length} updated field${transferPreview.diffs.length === 1 ? '' : 's'}.`,
    );
  };

  if (mode === 'transfer') {
    return (
      <section className="assist-drawer" aria-label="Share or Import Team Ruleset">
        <div className="panel-header">
          <div>
            <div className="label-row">
              <h2 className="panel-title">Share or Import Team Ruleset</h2>
              <InfoTooltip
                label="Team Ruleset Share help"
                text="One lead Training Specialist verifies the new year's rates once and saves a Ruleset file to Teams or SharePoint. Other trainers import that single file so everyone stays 100% consistent."
              />
            </div>
            <p className="panel-desc">
              Save your verified rates as a small file for colleagues, or import a verified file
              shared by your lead specialist. Company brand colours are never included.
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            <IconX size={14} />
            <span>Close</span>
          </button>
        </div>

        <div className="btn-row">
          <button type="button" className="btn btn-primary" onClick={handleExportTeamFile}>
            <IconDownload size={15} />
            <span>Save Verified Ruleset File</span>
          </button>

          <input
            ref={teamFileRef}
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={(e) => handleTeamFileUpload(e.target.files?.[0])}
          />
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => teamFileRef.current?.click()}
          >
            <IconUpload size={15} />
            <span>Import Team Ruleset File</span>
          </button>
        </div>

        {exportedFileName && (
          <div className="callout is-green" style={{ marginTop: 12 }} role="status">
            <div className="callout-main">
              <IconShieldCheck size={16} />
              <div className="callout-body">
                <strong className="callout-title">Saved {exportedFileName}</strong>
                Share this file on Teams or SharePoint so colleagues can import the exact same
                verified figures in one click.
              </div>
            </div>
          </div>
        )}

        {transferPreview && !transferPreview.ok && (
          <div className="callout is-red" style={{ marginTop: 12 }} role="alert">
            <div className="callout-main">
              <IconXOctagon size={16} />
              <div className="callout-body">
                <strong className="callout-title">Could Not Import Ruleset File</strong>
                {transferPreview.error}
              </div>
            </div>
          </div>
        )}

        {transferPreview?.ok && transferPreview.ruleset && (
          <>
            {transferPreview.warnings.length > 0 && (
              <div className="callout is-amber" style={{ marginTop: 12 }} role="alert">
                <div className="callout-main">
                  <IconAlertTriangle size={16} />
                  <div className="callout-body">
                    <strong className="callout-title">Review Before Importing</strong>
                    {transferPreview.warnings.map((w, i) => (
                      <div key={`transfer-warn-${i}`}>{w}</div>
                    ))}
                  </div>
                </div>
              </div>
            )}
            <div className="callout is-green" style={{ marginTop: 12 }} role="status">
              <div className="callout-main">
                <IconShieldCheck size={16} />
                <div className="callout-body">
                  <strong className="callout-title">
                    Team Ruleset Ready ({transferPreview.ruleset.effectiveFy})
                  </strong>
                  {transferPreview.diffs.length === 0
                    ? 'This file matches your current rates exactly (0 changes).'
                    : `${transferPreview.diffs.length} field${transferPreview.diffs.length === 1 ? '' : 's'} will update when applied.`}
                </div>
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleApplyTeamFile}>
                <span>Apply Team Ruleset</span>
              </button>
            </div>
          </>
        )}
      </section>
    );
  }

  return (
    <section className="assist-drawer" aria-label="AI Research Assistant">
      <div className="panel-header">
        <div>
          <div className="label-row">
            <h2 className="panel-title">AI Research Assistant (Copy Prompt → Review → Apply)</h2>
            <InfoTooltip
              label="AI Research Assistant help"
              text="Generates a scoped prompt for your free AI tool (Gemini, ChatGPT, or Claude). When you paste the reply back, RuleShift validates every number and lets you approve changes row by row—office policies are locked and never touched."
            />
          </div>
          <p className="panel-desc">
            Speed up annual ATO or Centrelink updates without blind trust. Nothing overwrites your
            form until you verify and approve the staged rows below.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          <IconX size={14} />
          <span>Close</span>
        </button>
      </div>

      {/* Step 1: Scope & Research Mode */}
      <div className="assist-step">
        <div className="assist-step-title">Step 1 — Choose What You Are Updating &amp; Copy Prompt</div>

        <div className="radio-row" role="radiogroup" aria-label="Update scope">
          {(
            [
              ['ato_july', '1 July ATO Rollover'],
              ['centrelink_indexation', '20 Mar / 20 Sep Centrelink'],
              ['full_annual', 'Full Annual Refresh'],
            ] as const
          ).map(([val, label]) => (
            <label key={val} className={`radio-pill${scope === val ? ' is-selected' : ''}`}>
              <input
                type="radio"
                name="ai-scope"
                checked={scope === val}
                onChange={() => {
                  setScope(val);
                  setReviewResult(null);
                  setStagedRows([]);
                }}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <div className="btn-row" style={{ marginTop: 10 }}>
          <div className="segmented" role="group" aria-label="AI research mode">
            <button
              type="button"
              className={researchMode === 'web_search' ? 'is-active' : ''}
              onClick={() => setResearchMode('web_search')}
            >
              Mode A: AI Searches .gov.au
            </button>
            <button
              type="button"
              className={researchMode === 'paste_text' ? 'is-active' : ''}
              onClick={() => setResearchMode('paste_text')}
            >
              Mode B: Extract From Text I Paste
            </button>
          </div>
          <InfoTooltip
            label="Mode A vs Mode B help"
            text="Mode A asks a web-connected AI to look up official .gov.au pages and cite links. Mode B is safest for free AI models without reliable web search: copy the official ato.gov.au or servicesaustralia.gov.au table yourself and paste it under the prompt."
          />
        </div>

        {researchMode === 'paste_text' && (
          <p className="field-hint" style={{ margin: '8px 0 0' }}>
            Tip: Open <strong>ato.gov.au</strong> (search &ldquo;Key superannuation rates and
            thresholds&rdquo; or &ldquo;Individual income tax rates&rdquo;) or{' '}
            <strong>servicesaustralia.gov.au</strong> (search &ldquo;Age Pension assets test&rdquo;
            or &ldquo;Deeming&rdquo;), copy the page text, and paste it below the prompt line in
            your AI chat.
          </p>
        )}

        <div className="btn-row" style={{ marginTop: 12 }}>
          <button type="button" className="btn btn-primary" onClick={handleCopyPrompt}>
            {copiedPrompt ? <IconCheck size={15} /> : <IconCopy size={15} />}
            <span>{copiedPrompt ? 'Copied AI Research Prompt' : 'Copy AI Research Prompt'}</span>
          </button>
        </div>

        <details className="json-details">
          <summary>Preview Generated Prompt</summary>
          <pre className="prompt-block">{promptText}</pre>
        </details>
      </div>

      <hr className="section-divider" />

      {/* Step 2: Paste AI Output */}
      <div className="assist-step">
        <div className="panel-header" style={{ marginBottom: 8 }}>
          <div className="assist-step-title">Step 2 — Paste the AI Reply (or Upload File)</div>
          <div className="btn-row">
            <input
              ref={aiFileRef}
              type="file"
              accept=".json,.txt,application/json,text/plain"
              style={{ display: 'none' }}
              onChange={(e) => handleAiFileUpload(e.target.files?.[0])}
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => aiFileRef.current?.click()}
            >
              <IconUpload size={14} />
              <span>Upload File</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={rawAiInput.length === 0}
              onClick={() => {
                setRawAiInput('');
                setReviewResult(null);
                setStagedRows([]);
              }}
            >
              <span>Clear</span>
            </button>
          </div>
        </div>

        <textarea
          aria-label="Paste AI response here"
          className="textarea"
          placeholder="Paste the full JSON reply from Gemini, ChatGPT, or Claude here…"
          value={rawAiInput}
          onChange={(e) => setRawAiInput(e.target.value)}
        />

        <div className="btn-row" style={{ marginTop: 10 }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={rawAiInput.trim().length === 0}
            onClick={() => handleParseAi()}
          >
            <IconSparkles size={15} />
            <span>Review Proposed Changes</span>
          </button>
        </div>

        {reviewResult && !reviewResult.ok && (
          <div className="callout is-red" style={{ marginTop: 12 }} role="alert">
            <div className="callout-main">
              <IconXOctagon size={16} />
              <div className="callout-body">
                <strong className="callout-title">Could Not Read AI Response</strong>
                {reviewResult.error}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Step 3: Staged Verify-Before-Apply Table */}
      {reviewResult?.ok && (
        <>
          <hr className="section-divider" />
          <div className="assist-step">
            <div className="panel-header" style={{ marginBottom: 10 }}>
              <div>
                <div className="assist-step-title">Step 3 — Verify Sources &amp; Apply Approved Changes</div>
                {reviewResult.summary && <p className="panel-desc">{reviewResult.summary}</p>}
              </div>
              {stagedRows.length > 0 && (
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setAllVerified(true)}
                  >
                    Select Verified
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setAllVerified(false)}
                  >
                    Clear All
                  </button>
                </div>
              )}
            </div>

            {reviewResult.ignoredFields.length > 0 && (
              <div className="callout is-amber" style={{ marginBottom: 12 }}>
                <div className="callout-main">
                  <IconAlertTriangle size={16} />
                  <div className="callout-body">
                    <strong className="callout-title">
                      {reviewResult.ignoredFields.length} Out-of-Scope or Locked Field
                      {reviewResult.ignoredFields.length === 1 ? '' : 's'} Safely Ignored
                    </strong>
                    {reviewResult.ignoredFields
                      .map((item) => {
                        const displayField =
                          !developerMode && item.field.startsWith('practicePolicy')
                            ? 'Office Policy setting'
                            : item.field;
                        return `${displayField}: ${item.reason}`;
                      })
                      .join(' · ')}
                  </div>
                </div>
              </div>
            )}

            {stagedRows.length === 0 ? (
              <div className="empty-state">
                <strong>No New Changes to Apply</strong>
                {reviewResult.unchangedCount > 0
                  ? `All ${reviewResult.unchangedCount} proposed field(s) already match your current rates.`
                  : 'The AI response did not include any allowed changes for the selected scope.'}
              </div>
            ) : (
              <>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Field</th>
                        <th>Current</th>
                        <th>Proposed</th>
                        <th>Official Source &amp; Check</th>
                        <th style={{ textAlign: 'center' }}>Approve</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stagedRows.map((row) => (
                        <tr key={row.field}>
                          <td>
                            <strong>{row.label}</strong>
                            {developerMode && (
                              <div style={{ marginTop: 3 }}>
                                <span className="tech-tag">{row.field}</span>
                              </div>
                            )}
                          </td>
                          <td className="tabular">{row.currentDisplay}</td>
                          <td className="tabular">
                            <strong>{row.proposedDisplay}</strong>
                          </td>
                          <td>
                            <div className="btn-row" style={{ gap: 6 }}>
                              {row.blocked ? (
                                <span className="status-chip is-red">Blocked</span>
                              ) : row.status === 'unverified' || row.warnings.length > 0 ? (
                                <span className="status-chip is-amber">Verify Manually</span>
                              ) : (
                                <span className="status-chip is-green">
                                  {row.status === 'indexed' ? 'Indexed' : 'Legislated'}
                                </span>
                              )}

                              {row.hasTrustedSource && row.sourceUrl && (
                                <a
                                  href={row.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="source-link"
                                >
                                  <span>{row.sourceDomain}</span>
                                  <IconExternalLink size={12} />
                                </a>
                              )}
                            </div>

                            {row.note && (
                              <div className="field-hint" style={{ marginTop: 4 }}>
                                {row.note}
                              </div>
                            )}

                            {row.warnings.map((warn, i) => (
                              <div
                                key={`${row.field}-w-${i}`}
                                className={row.blocked ? 'field-error' : 'field-hint'}
                                style={{ marginTop: 3 }}
                              >
                                {warn}
                              </div>
                            ))}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              aria-label={`Approve ${row.label}`}
                              checked={row.approved}
                              disabled={row.blocked}
                              onChange={() => toggleRowApproval(row.field)}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {applyError && (
                  <div className="callout is-red" style={{ marginTop: 12 }} role="alert">
                    <div className="callout-main">
                      <IconXOctagon size={16} />
                      <div className="callout-body">
                        <strong className="callout-title">Could Not Apply Selected Changes</strong>
                        {applyError}
                      </div>
                    </div>
                  </div>
                )}

                <div className="btn-row" style={{ marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={approvedCount === 0}
                    onClick={handleApplyAiChanges}
                  >
                    <IconCheck size={15} />
                    <span>
                      Apply {approvedCount} Approved Change{approvedCount === 1 ? '' : 's'}
                    </span>
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={onClose}>
                    <span>Cancel</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
