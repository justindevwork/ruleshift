import { useMemo, useState } from 'react';
import { ACTIVE_EDITION_CONFIG, type EditionConfig } from '../domain/editionConfig';
import { formatFriendlyJsonPath } from '../domain/findingLabels';
import type { FyCode } from '../domain/ruleset.schema';
import type { CompiledArtifactId, WorkspaceSnapshot } from '../domain/workspaceCompiler';
import { LivePreview } from './LivePreview';

export interface DiffPreviewPanelProps {
  workspace: WorkspaceSnapshot;
  effectiveFy: FyCode;
  selectedId: CompiledArtifactId;
  developerMode: boolean;
  editionConfig?: EditionConfig;
  onSelectId: (id: CompiledArtifactId) => void;
}

const FRIENDLY_SUBTITLE: Record<CompiledArtifactId, string> = {
  'papertrail-ticket-01': 'Level 1 Foundational · Pre-Advice Gate',
  'papertrail-ticket-02': 'Level 2 Intermediate · Super Rollover',
  'papertrail-ticket-03': 'Level 3 Advanced · Wrap & Fees',
  'papertrail-ticket-04': 'Level 1 Foundational · Privacy & Filing',
  'papertrail-ticket-05': 'Level 2 Intermediate · Product Research',
  'papertrail-ticket-06': 'Level 2 Intermediate · Application QA',
  'papertrail-ticket-07': 'Level 3 Advanced · Specialist Lodgments',
  'papertrail-manifest': 'Course List (All 7 Tickets)',
  'plancheck-case-01': 'Level 1 Foundational (15 Clauses)',
  'plancheck-case-02': 'Level 2 Intermediate (Centrelink)',
  'plancheck-manifest': 'Course List (Active Only)',
};

export function DiffPreviewPanel({
  workspace,
  effectiveFy,
  selectedId,
  developerMode,
  editionConfig = ACTIVE_EDITION_CONFIG,
  onSelectId,
}: DiffPreviewPanelProps) {
  const [search, setSearch] = useState('');
  const selected = workspace.artifactMap[selectedId];

  const papertrailArtifacts = workspace.artifacts.filter((a) => a.appId === 'papertrail');
  const plancheckArtifacts = workspace.artifacts.filter((a) => a.appId === 'plancheck');

  const filteredDiffs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return selected.diffs;
    return selected.diffs.filter((d) => {
      const friendly = formatFriendlyJsonPath(d.jsonPath).toLowerCase();
      return (
        friendly.includes(q) ||
        d.jsonPath.toLowerCase().includes(q) ||
        d.before.toLowerCase().includes(q) ||
        d.after.toLowerCase().includes(q)
      );
    });
  }, [search, selected.diffs]);

  const renderArtifactGroup = (
    groupTitle: string,
    items: WorkspaceSnapshot['artifacts'],
  ) => (
    <div className="artifact-group">
      <div className="artifact-group-label">{groupTitle}</div>
      <div className="artifact-strip" role="tablist" aria-label={`${groupTitle} training files`}>
        {items.map((art) => {
          const isActive = art.id === selectedId;
          const badgeClass =
            art.report.status === 'RED'
              ? 'is-red'
              : art.report.status === 'AMBER'
                ? 'is-amber'
                : 'is-pass';
          const statusWord =
            art.report.status === 'RED'
              ? 'Blocked'
              : art.report.status === 'AMBER'
                ? 'Review'
                : 'Ready';
          return (
            <button
              key={art.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`artifact-tab${isActive ? ' is-active' : ''}`}
              onClick={() => onSelectId(art.id)}
            >
              <div className="artifact-tab-top">
                <span className="artifact-tab-title">{art.label}</span>
                <span className={`nav-badge ${badgeClass}`}>
                  {art.diffs.length === 1 ? '1 change' : `${art.diffs.length} changes`}
                </span>
              </div>
              <span className="artifact-tab-sub">
                {statusWord} · {developerMode ? art.subtitle : FRIENDLY_SUBTITLE[art.id]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <>
      <div className="artifact-groups">
        {renderArtifactGroup('FP Admin (PaperTrail)', papertrailArtifacts)}
        {renderArtifactGroup('Paraplanning (PlanCheck)', plancheckArtifacts)}
      </div>

      <LivePreview
        appId={selected.appId}
        title={selected.scenarioTitle}
        effectiveFy={effectiveFy}
        summary={selected.scenarioSummary}
        status={selected.report.status}
        redCount={selected.report.redCount}
        amberCount={selected.report.amberCount}
        isCompanyEdition={editionConfig.isCompanyEdition}
      />

      <div className="panel">
        <div className="filter-bar">
          <div>
            <h2 className="panel-title">What Changed From FY2026–27</h2>
            <p className="panel-desc">
              Showing {filteredDiffs.length} of {selected.diffs.length} updated fields for{' '}
              {selected.label}.
            </p>
          </div>
          <input
            aria-label="Filter changed fields"
            className="input"
            style={{ maxWidth: 260 }}
            type="search"
            placeholder="Search section or value…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {filteredDiffs.length === 0 ? (
          <div className="empty-state">
            <strong>
              {selected.diffs.length === 0
                ? 'Matches the FY2026–27 Baseline Exactly'
                : 'No changed fields match your search'}
            </strong>
            {selected.diffs.length === 0
              ? 'Edit a rate or policy in 1. Update Rates & Rules (or try the FY2027–28 sample under More) to see updated values here.'
              : 'Clear the search box to view all changes.'}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Location</th>
                  <th>FY2026–27 Baseline</th>
                  <th>Updated ({effectiveFy})</th>
                </tr>
              </thead>
              <tbody>
                {filteredDiffs.map((entry) => (
                  <tr key={`${entry.jsonPath}-${entry.kind}`}>
                    <td>
                      <div>{formatFriendlyJsonPath(entry.jsonPath)}</div>
                      {developerMode && (
                        <div style={{ marginTop: 3 }}>
                          <span className="tech-tag">{entry.jsonPath}</span>
                        </div>
                      )}
                    </td>
                    <td>{entry.before}</td>
                    <td>
                      <strong>{entry.after}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {developerMode && (
          <details className="json-details">
            <summary>Developer: Inspect Raw Compiled JSON ({selected.label})</summary>
            <pre className="prompt-block">{JSON.stringify(selected.compiled, null, 2)}</pre>
          </details>
        )}
      </div>
    </>
  );
}
