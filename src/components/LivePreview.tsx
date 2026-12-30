import type { GateStatus } from '../domain/driftLinter';
import type { FyCode, RuleShiftAppId } from '../domain/ruleset.schema';
import { IconAlertTriangle, IconShieldCheck, IconXOctagon } from './Icons';

export interface LivePreviewProps {
  appId: RuleShiftAppId;
  title: string;
  effectiveFy: FyCode;
  summary: string;
  status: GateStatus;
  redCount: number;
  amberCount: number;
  isCompanyEdition?: boolean;
}

/**
 * Isolated RuleShift Live Preview surface.
 * Intentionally accepts NO local brand CSS prop and never reads localStorage,
 * ensuring optional local brand CSS stays strictly inside downloaded Moodle ZIPs.
 */
export function LivePreview({
  appId,
  title,
  effectiveFy,
  summary,
  status,
  redCount,
  amberCount,
  isCompanyEdition = false,
}: LivePreviewProps) {
  const chipClass =
    status === 'RED' ? 'is-red' : status === 'AMBER' ? 'is-amber' : 'is-green';
  const statusLabel =
    status === 'RED' ? 'Action Required' : status === 'AMBER' ? 'Review Recommended' : 'Ready';

  return (
    <section
      className="live-preview"
      data-testid="ruleshift-live-preview"
      data-app-id={appId}
      data-status={status}
      aria-label="Scenario Preview"
    >
      <header className="live-preview-head">
        <span className="live-preview-meta">
          <span>
            {appId === 'papertrail' ? 'FP Admin (PaperTrail)' : 'Paraplanning (PlanCheck)'}
          </span>
          <span>·</span>
          <span>{effectiveFy}</span>
        </span>
        <span className={`status-chip ${chipClass}`}>
          {status === 'RED' ? (
            <IconXOctagon size={14} />
          ) : status === 'AMBER' ? (
            <IconAlertTriangle size={14} />
          ) : (
            <IconShieldCheck size={14} />
          )}
          <span>{statusLabel}</span>
        </span>
      </header>
      <h2 className="live-preview-title">{title}</h2>
      <p className="live-preview-summary">{summary}</p>
      <footer className="live-preview-foot">
        <span>Blockers: {redCount}</span>
        <span>Reviews: {amberCount}</span>
        <span>
          {isCompanyEdition
            ? 'Preview only (company branding and Moodle course IDs preserved on download)'
            : 'Preview only (company brand colours are never shown here)'}
        </span>
      </footer>
    </section>
  );
}
