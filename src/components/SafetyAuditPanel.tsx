import { useMemo, useState } from 'react';
import type { SafetyFinding } from '../domain/driftLinter';
import { formatFriendlyJsonPath, getPlainFindingCopy } from '../domain/findingLabels';
import {
  SUSPEND_DATA_HARD_CEILING_CHARS,
  SUSPEND_DATA_TARGET_MAX_CHARS,
} from '../domain/papertrailAdapter';
import { buildFreeAiPromptKit } from '../domain/promptKit';
import type { RuleShiftAppId, SharedRulesetV1 } from '../domain/ruleset.schema';
import type { CompiledArtifactId, WorkspaceSnapshot } from '../domain/workspaceCompiler';
import {
  IconAlertTriangle,
  IconCheck,
  IconCopy,
  IconShieldCheck,
  IconXOctagon,
} from './Icons';
import { InfoTooltip } from './InfoTooltip';

export interface SafetyAuditPanelProps {
  workspace: WorkspaceSnapshot;
  ruleset: SharedRulesetV1;
  developerMode: boolean;
}

interface ScopedFinding extends SafetyFinding {
  artifactId: CompiledArtifactId;
  artifactLabel: string;
  appId: RuleShiftAppId;
}

export function SafetyAuditPanel({
  workspace,
  ruleset,
  developerMode,
}: SafetyAuditPanelProps) {
  const [severityFilter, setSeverityFilter] = useState<'ALL' | 'RED' | 'AMBER'>('ALL');
  const [appFilter, setAppFilter] = useState<'ALL' | RuleShiftAppId>('ALL');
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const allFindings = useMemo<ScopedFinding[]>(() => {
    const out: ScopedFinding[] = [];
    for (const art of workspace.artifacts) {
      for (const f of art.report.findings) {
        out.push({
          ...f,
          artifactId: art.id,
          artifactLabel: art.label,
          appId: art.appId,
        });
      }
    }
    return out;
  }, [workspace.artifacts]);

  const filteredFindings = useMemo(
    () =>
      allFindings.filter((f) => {
        if (severityFilter !== 'ALL' && f.severity !== severityFilter) return false;
        if (appFilter !== 'ALL' && f.appId !== appFilter) return false;
        return true;
      }),
    [allFindings, appFilter, severityFilter],
  );

  const papertrailTickets = workspace.artifacts.filter(
    (a) => a.appId === 'papertrail' && typeof a.suspendDataChars === 'number',
  );
  const largestSaveTicket = papertrailTickets.reduce(
    (best, cur) => ((cur.suspendDataChars ?? 0) > (best.suspendDataChars ?? 0) ? cur : best),
    papertrailTickets[0],
  );
  const maxSuspendChars = largestSaveTicket?.suspendDataChars ?? 0;
  const meterPct = Math.min(
    100,
    Math.round((maxSuspendChars / SUSPEND_DATA_HARD_CEILING_CHARS) * 100),
  );
  const meterClass =
    maxSuspendChars > SUSPEND_DATA_HARD_CEILING_CHARS
      ? 'is-red'
      : maxSuspendChars > SUSPEND_DATA_TARGET_MAX_CHARS
        ? 'is-amber'
        : '';

  const case02NeedsPrompt = workspace.artifactMap['plancheck-case-02'].report.findings.some(
    (f) => f.code === 'COMPLEX_DERIVED_MODELLING_REVIEW',
  );
  const promptText = useMemo(() => buildFreeAiPromptKit(ruleset, 'case-02'), [ruleset]);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      setCopiedPrompt(false);
    }
  };

  const gateHeadline =
    workspace.overallStatus === 'RED'
      ? 'Download Paused'
      : workspace.overallStatus === 'AMBER'
        ? 'Review Recommended'
        : 'All Clear';

  return (
    <>
      <div className="metrics-row">
        <div className="metric-tile">
          <span className="metric-label">Overall Status</span>
          <span className="metric-value">{gateHeadline}</span>
          <span className="metric-sub">
            {workspace.canExport ? 'Moodle download ready' : 'Fix red issues to unlock download'}
          </span>
        </div>

        <div className="metric-tile">
          <div className="label-row">
            <span className="metric-label">Red Blockers</span>
            <InfoTooltip
              label="Red Blockers help"
              text="Critical issues (impossible math, restricted compliance terms, or broken scoring totals) that pause downloads until fixed."
            />
          </div>
          <span className="metric-value">{workspace.totalRed}</span>
          <span className="metric-sub">Must be 0 before downloading</span>
        </div>

        <div className="metric-tile">
          <div className="label-row">
            <span className="metric-label">Amber Reviews</span>
            <InfoTooltip
              label="Amber Reviews help"
              text="Advisory checks that do not block downloads, such as verifying complex multi-step calculations in PlanCheck Case 02."
            />
          </div>
          <span className="metric-value">{workspace.totalAmber}</span>
          <span className="metric-sub">Optional manual verification</span>
        </div>

        <div className="metric-tile">
          <div className="label-row">
            <span className="metric-label">Moodle Progress Save Size</span>
            <InfoTooltip
              label="Moodle Progress Save Size help"
              text="Moodle limits how many characters a SCORM activity can store to resume learner progress mid-attempt. Staying under 700 characters keeps saves fast and reliable."
            />
          </div>
          <span className="metric-value">{maxSuspendChars} characters</span>
          <span className="metric-sub">
            Peak across {papertrailTickets.length} FP Admin tickets (
            {largestSaveTicket?.label.split(' ')[0]} {largestSaveTicket?.label.split(' ')[1]}) ·
            Target &le; {SUSPEND_DATA_TARGET_MAX_CHARS} · Max {SUSPEND_DATA_HARD_CEILING_CHARS}
            {developerMode ? ' (cmi.suspend_data)' : ''}
          </span>
          <div className="meter-track" aria-hidden="true">
            <div className={`meter-fill ${meterClass}`} style={{ width: `${meterPct}%` }} />
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="filter-bar">
          <div>
            <h2 className="panel-title">Safety &amp; Compliance Checks</h2>
            <p className="panel-desc">
              Checks for missing values, outdated financial years, answer-key math parity, scoring
              totals, and restricted compliance terms.
            </p>
          </div>
          <div className="btn-row">
            <div className="segmented" role="group" aria-label="Filter by status">
              {(['ALL', 'RED', 'AMBER'] as const).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  className={severityFilter === sev ? 'is-active' : ''}
                  onClick={() => setSeverityFilter(sev)}
                >
                  {sev === 'ALL' ? 'All' : sev === 'RED' ? 'Red Blockers' : 'Amber Reviews'}
                </button>
              ))}
            </div>
            <div className="segmented" role="group" aria-label="Filter by simulator">
              {(['ALL', 'papertrail', 'plancheck'] as const).map((app) => (
                <button
                  key={app}
                  type="button"
                  className={appFilter === app ? 'is-active' : ''}
                  onClick={() => setAppFilter(app)}
                >
                  {app === 'ALL'
                    ? 'Both Tracks'
                    : app === 'papertrail'
                      ? 'FP Admin (PaperTrail)'
                      : 'Paraplanning (PlanCheck)'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredFindings.length === 0 ? (
          <div className="empty-state">
            <strong>No matching items</strong>
            {allFindings.length === 0
              ? `All ${workspace.artifacts.length} training files passed every safety check with zero issues.`
              : 'Change the status or simulator filter to see other items.'}
          </div>
        ) : (
          <div className="finding-list">
            {filteredFindings.map((finding, idx) => {
              const plain = getPlainFindingCopy(finding);
              return (
                <article
                  key={`${finding.artifactId}-${finding.code}-${idx}`}
                  className="finding-row"
                >
                  <div className="finding-row-head">
                    <div className="finding-title-group">
                      <span
                        className={`status-chip ${finding.severity === 'RED' ? 'is-red' : 'is-amber'}`}
                      >
                        {finding.severity === 'RED' ? (
                          <IconXOctagon size={14} />
                        ) : (
                          <IconAlertTriangle size={14} />
                        )}
                        <span>{finding.severity === 'RED' ? 'Blocker' : 'Review'}</span>
                      </span>
                      <span className="finding-title">{plain.title}</span>
                    </div>
                    {developerMode && <span className="tech-tag">{finding.code}</span>}
                  </div>
                  <p className="finding-message">{finding.message}</p>
                  <p className="finding-recovery">
                    <strong>Next step:</strong> {plain.recovery}
                  </p>
                  <div className="finding-meta">
                    {finding.appId === 'papertrail'
                      ? 'FP Admin (PaperTrail)'
                      : 'Paraplanning (PlanCheck)'}{' '}
                    · {finding.artifactLabel} · {formatFriendlyJsonPath(finding.jsonPath)}
                    {developerMode && (
                      <span className="tech-tag" style={{ marginLeft: 8 }}>
                        {finding.jsonPath}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {case02NeedsPrompt && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <div className="label-row">
                <h2 className="panel-title">
                  Free-AI Verification Prompt — Paraplanning (PlanCheck) Case 02
                </h2>
                <InfoTooltip
                  label="Free-AI Verification Prompt help"
                  text="Case 02 includes multi-step Age Pension, CGT, and retirement projections that need a human/AI double-check after statutory updates. Copy and paste into ChatGPT, Gemini, or Claude."
                />
              </div>
              <p className="panel-desc">
                Copy this ready-made checklist into any free AI chat to double-check Case 02’s
                Centrelink, CGT, and retirement projection figures.
              </p>
            </div>
            <button type="button" className="btn btn-primary" onClick={handleCopyPrompt}>
              {copiedPrompt ? <IconCheck size={15} /> : <IconCopy size={15} />}
              <span>{copiedPrompt ? 'Copied to Clipboard' : 'Copy Verification Prompt'}</span>
            </button>
          </div>
          <pre className="prompt-block">{promptText}</pre>
          <div className="callout is-green" style={{ marginTop: 12 }}>
            <div className="callout-main">
              <IconShieldCheck size={16} />
              <div className="callout-body">
                Safe to paste into external AI tools: includes only your active rates and fictional
                scenario checks—zero real client data and zero company brand files.
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
