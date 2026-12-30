import { useEffect, useMemo, useRef, useState } from 'react';
import rulesetFy2627Raw from './data/ruleset.fy2026-27.json';
import rulesetFy2728MockRaw from '../fixtures/ruleset.fy2027-28.mock.json';
import { DiffPreviewPanel } from './components/DiffPreviewPanel';
import {
  IconAlertTriangle,
  IconBookOpen,
  IconCheck,
  IconChevronDown,
  IconCode,
  IconFileDiff,
  IconLayers,
  IconPackage,
  IconRefresh,
  IconShieldCheck,
  IconSliders,
  IconX,
  IconXOctagon,
} from './components/Icons';
import { RulesetEditor } from './components/RulesetEditor';
import { SafetyAuditPanel } from './components/SafetyAuditPanel';
import { ScormExportPanel } from './components/ScormExportPanel';
import { TrainerGuidePanel } from './components/TrainerGuidePanel';
import { createInMemoryBrandCssStore, persistSessionDraftToStorage } from './domain/brandCss';
import {
  resolveEditionConfig,
  type EditionConfig,
  type RuleShiftEdition,
} from './domain/editionConfig';
import type { SharedRulesetV1 } from './domain/ruleset.schema';
import { getRuleShiftStorageKey } from './domain/storageKeys';
import { compileWorkspace, type CompiledArtifactId } from './domain/workspaceCompiler';

const BASELINE_RULESET = rulesetFy2627Raw as SharedRulesetV1;
const MOCK_NEXT_RULESET = rulesetFy2728MockRaw as SharedRulesetV1;

type WorkbenchTab = 'ruleset' | 'diff' | 'audit' | 'export' | 'guide';

interface UiPrefs {
  dismissedOrientation: boolean;
  developerMode: boolean;
}

function loadInitialRuleset(): SharedRulesetV1 {
  if (typeof window === 'undefined' || !window.localStorage) {
    return structuredClone(BASELINE_RULESET);
  }
  try {
    const raw = window.localStorage.getItem(getRuleShiftStorageKey('draft'));
    if (!raw) return structuredClone(BASELINE_RULESET);
    const parsed = JSON.parse(raw) as { ruleset?: SharedRulesetV1 };
    if (parsed.ruleset && parsed.ruleset.schemaVersion === 1 && parsed.ruleset.atoStatutory) {
      return parsed.ruleset;
    }
  } catch {
    // ignore corrupted local draft
  }
  return structuredClone(BASELINE_RULESET);
}

function loadInitialUiPrefs(): UiPrefs {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { dismissedOrientation: false, developerMode: false };
  }
  try {
    const raw = window.localStorage.getItem(getRuleShiftStorageKey('ui_prefs'));
    if (!raw) return { dismissedOrientation: false, developerMode: false };
    const parsed = JSON.parse(raw) as Partial<UiPrefs>;
    return {
      dismissedOrientation: Boolean(parsed.dismissedOrientation),
      developerMode: Boolean(parsed.developerMode),
    };
  } catch {
    return { dismissedOrientation: false, developerMode: false };
  }
}

function getViewMeta(editionConfig: EditionConfig): Record<WorkbenchTab, { title: string; subtitle: string }> {
  return {
    ruleset: {
      title: '1. Update Rates & Rules',
      subtitle:
        'Enter updated ATO caps, Centrelink thresholds, or office policy figures once to update both FP Admin (PaperTrail) and Paraplanning (PlanCheck).',
    },
    diff: {
      title: '2. Review Changes',
      subtitle:
        'Check every updated date, dollar amount, and answer key side-by-side against the FY2026–27 baseline.',
    },
    audit: {
      title: '3. Safety Checks',
      subtitle:
        'Confirm zero red blockers before downloading and copy the Case 02 verification prompt if Centrelink or tax figures changed.',
    },
    export: {
      title: '4. Download for Moodle',
      subtitle: editionConfig.isCompanyEdition
        ? 'Create a ready-to-upload Moodle 4.5 SCORM package while keeping existing course IDs and company branding intact.'
        : 'Create a ready-to-upload Moodle 4.5 SCORM package (Neutral or Company-Branded) while keeping existing course IDs intact.',
    },
    guide: {
      title: 'Trainer Instruction Guide',
      subtitle:
        'Step-by-step workflows for annual rollovers, mid-year policy updates, and Moodle uploads.',
    },
  };
}

export interface AppProps {
  edition?: RuleShiftEdition;
}

export function App({ edition }: AppProps) {
  const editionConfig = useMemo(() => resolveEditionConfig(edition), [edition]);
  const viewMeta = useMemo(() => getViewMeta(editionConfig), [editionConfig]);
  const [ruleset, setRuleset] = useState<SharedRulesetV1>(loadInitialRuleset);
  const [uiPrefs, setUiPrefs] = useState<UiPrefs>(loadInitialUiPrefs);
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('ruleset');
  const [previousTab, setPreviousTab] = useState<Exclude<WorkbenchTab, 'guide'>>('ruleset');
  const [selectedArtifactId, setSelectedArtifactId] =
    useState<CompiledArtifactId>('papertrail-ticket-02');
  const [menuOpen, setMenuOpen] = useState(false);

  const brandStoreRef = useRef(createInMemoryBrandCssStore());
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      persistSessionDraftToStorage(window.localStorage, 'draft', { ruleset });
    } catch {
      // ignore storage quota errors
    }
  }, [ruleset]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      persistSessionDraftToStorage(window.localStorage, 'ui_prefs', {
        dismissedOrientation: uiPrefs.dismissedOrientation,
        developerMode: uiPrefs.developerMode,
      });
    } catch {
      // ignore storage quota errors
    }
  }, [uiPrefs]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, [menuOpen]);

  const workspace = useMemo(() => compileWorkspace(ruleset), [ruleset]);

  const isBaselineActive = ruleset.rulesetId === BASELINE_RULESET.rulesetId;
  const isSampleActive = ruleset.isSyntheticTestFixture;

  const statusChipClass =
    workspace.overallStatus === 'RED'
      ? 'is-red'
      : workspace.overallStatus === 'AMBER'
        ? 'is-amber'
        : 'is-green';

  const statusText =
    workspace.overallStatus === 'RED'
      ? `${workspace.totalRed} Blocker${workspace.totalRed === 1 ? '' : 's'}`
      : workspace.overallStatus === 'AMBER'
        ? `${workspace.totalAmber} Review${workspace.totalAmber === 1 ? '' : 's'}`
        : 'All Clear';

  const selectWorkTab = (tab: Exclude<WorkbenchTab, 'guide'>) => {
    setPreviousTab(tab);
    setActiveTab(tab);
  };

  const toggleGuide = () => {
    if (activeTab === 'guide') {
      setActiveTab(previousTab);
    } else {
      setActiveTab('guide');
    }
  };

  const applyPreset = (preset: SharedRulesetV1) => {
    setRuleset(structuredClone(preset));
    setMenuOpen(false);
  };

  const toggleDeveloperMode = () => {
    setUiPrefs((prev) => ({ ...prev, developerMode: !prev.developerMode }));
    setMenuOpen(false);
  };

  const setDismissedOrientation = (dismissed: boolean) => {
    setUiPrefs((prev) => ({ ...prev, dismissedOrientation: dismissed }));
    setMenuOpen(false);
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <span className="topbar-mark" aria-hidden="true">
            <IconLayers size={16} />
          </span>
          <span className="topbar-title">RuleShift</span>
          <span className="topbar-sep" aria-hidden="true">
            —
          </span>
          <span className="topbar-subtitle">FP Simulator Updater</span>
          {uiPrefs.developerMode && <span className="topbar-version">v1.0</span>}
          {uiPrefs.developerMode && (
            <button
              type="button"
              className="topbar-dev-pill"
              onClick={toggleDeveloperMode}
              title="Click to turn off Developer Mode"
            >
              <IconCode size={12} />
              <span>Developer Mode</span>
              <IconX size={12} />
            </button>
          )}
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className={`topbar-ghost-btn${activeTab === 'guide' ? ' is-active' : ''}`}
            aria-pressed={activeTab === 'guide'}
            onClick={toggleGuide}
          >
            <IconBookOpen size={14} />
            <span>Trainer Guide</span>
          </button>

          <div className="menu-wrap" ref={menuWrapRef}>
            <button
              type="button"
              className={`topbar-ghost-btn${menuOpen ? ' is-active' : ''}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <span>More</span>
              <IconChevronDown size={14} />
            </button>

            {menuOpen && (
              <div className="menu-popover" role="menu" aria-label="Additional options">
                <div className="menu-section-label">Data &amp; Practice</div>
                <button
                  type="button"
                  role="menuitem"
                  className={`menu-item${isBaselineActive ? ' is-selected' : ''}`}
                  onClick={() => applyPreset(BASELINE_RULESET)}
                >
                  <span>FY2026–27 Live Baseline</span>
                  {isBaselineActive && <IconCheck size={14} />}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={`menu-item${isSampleActive ? ' is-selected' : ''}`}
                  onClick={() => applyPreset(MOCK_NEXT_RULESET)}
                >
                  <span>Try FY2027–28 Sample Data</span>
                  {isSampleActive && <IconCheck size={14} />}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="menu-item"
                  onClick={() => applyPreset(BASELINE_RULESET)}
                >
                  <span>Reset All Edits</span>
                  <IconRefresh size={14} />
                </button>

                <hr className="menu-divider" />

                <div className="menu-section-label">Workspace Preferences</div>
                {uiPrefs.dismissedOrientation && (
                  <button
                    type="button"
                    role="menuitem"
                    className="menu-item"
                    onClick={() => setDismissedOrientation(false)}
                  >
                    <span>Show Quick-Start Steps</span>
                  </button>
                )}
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={uiPrefs.developerMode}
                  className={`menu-item${uiPrefs.developerMode ? ' is-selected' : ''}`}
                  onClick={toggleDeveloperMode}
                >
                  <span>Developer Mode</span>
                  <span>{uiPrefs.developerMode ? 'On' : 'Off'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="workbench">
        <aside className="sidebar" aria-label="Workbench navigation">
          <nav className="nav-list">
            <button
              type="button"
              className={`nav-item${activeTab === 'ruleset' ? ' is-active' : ''}`}
              aria-current={activeTab === 'ruleset' ? 'page' : undefined}
              onClick={() => selectWorkTab('ruleset')}
            >
              <span className="nav-item-main">
                <IconSliders size={16} />
                <span>1. Update Rates &amp; Rules</span>
              </span>
              <span className="nav-badge">{ruleset.effectiveFy.replace('FY', '')}</span>
            </button>

            <button
              type="button"
              className={`nav-item${activeTab === 'diff' ? ' is-active' : ''}`}
              aria-current={activeTab === 'diff' ? 'page' : undefined}
              onClick={() => selectWorkTab('diff')}
            >
              <span className="nav-item-main">
                <IconFileDiff size={16} />
                <span>2. Review Changes</span>
              </span>
              <span className="nav-badge">{workspace.totalChangedFields}</span>
            </button>

            <button
              type="button"
              className={`nav-item${activeTab === 'audit' ? ' is-active' : ''}`}
              aria-current={activeTab === 'audit' ? 'page' : undefined}
              onClick={() => selectWorkTab('audit')}
            >
              <span className="nav-item-main">
                <IconShieldCheck size={16} />
                <span>3. Safety Checks</span>
              </span>
              <span
                className={`nav-badge ${
                  workspace.totalRed > 0
                    ? 'is-red'
                    : workspace.totalAmber > 0
                      ? 'is-amber'
                      : 'is-pass'
                }`}
              >
                {workspace.totalRed > 0
                  ? `${workspace.totalRed} Blocker${workspace.totalRed === 1 ? '' : 's'}`
                  : workspace.totalAmber > 0
                    ? `${workspace.totalAmber} Review`
                    : 'Pass'}
              </span>
            </button>

            <button
              type="button"
              className={`nav-item${activeTab === 'export' ? ' is-active' : ''}`}
              aria-current={activeTab === 'export' ? 'page' : undefined}
              onClick={() => selectWorkTab('export')}
            >
              <span className="nav-item-main">
                <IconPackage size={16} />
                <span>4. Download for Moodle</span>
              </span>
              <span className={`nav-badge ${workspace.canExport ? 'is-pass' : 'is-red'}`}>
                {workspace.canExport ? 'Ready' : 'Locked'}
              </span>
            </button>
          </nav>

          <div className="sidebar-status">
            <div className="sidebar-status-row">
              <span>Financial Year</span>
              <strong>{ruleset.effectiveFy}</strong>
            </div>
            <div className="sidebar-status-row">
              <span>Training Files</span>
              <strong>{workspace.artifacts.length} updated</strong>
            </div>
            <div className="sidebar-status-row">
              <span>Changed Fields</span>
              <strong>{workspace.totalChangedFields}</strong>
            </div>
            <div className="sidebar-status-row">
              <span>Safety Status</span>
              <span className={`status-chip ${statusChipClass}`}>
                {workspace.overallStatus === 'RED' ? (
                  <IconXOctagon size={12} />
                ) : workspace.overallStatus === 'AMBER' ? (
                  <IconAlertTriangle size={12} />
                ) : (
                  <IconShieldCheck size={12} />
                )}
                <span>{statusText}</span>
              </span>
            </div>
            <p className="sidebar-note">
              {editionConfig.isCompanyEdition
                ? 'Your edits auto-save in this browser only. Downloaded Moodle packages keep your company branding and existing course IDs.'
                : 'Your edits auto-save in this browser only. Optional company brand colours stay temporary and are never saved.'}
            </p>
          </div>
        </aside>

        <main className="main-pane">
          {!uiPrefs.dismissedOrientation && activeTab !== 'guide' && (
            <section className="orientation-strip" aria-label="Quick-start workflow">
              <div className="orientation-head">
                <h2 className="orientation-title">How to Use RuleShift (4 Steps)</h2>
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setActiveTab('guide')}
                  >
                    <IconBookOpen size={14} />
                    <span>Open Full Guide</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setDismissedOrientation(true)}
                  >
                    <span>Hide</span>
                  </button>
                </div>
              </div>
              <div className="orientation-steps">
                <div className="orientation-step">
                  <strong>1. Update Rates &amp; Rules</strong>
                  Change ATO caps, Centrelink limits, or office rules once.
                </div>
                <div className="orientation-step">
                  <strong>2. Review Changes</strong>
                  Verify every updated date, dollar amount, and answer key.
                </div>
                <div className="orientation-step">
                  <strong>3. Safety Checks</strong>
                  Confirm 0 red blockers and review Case 02 if needed.
                </div>
                <div className="orientation-step">
                  <strong>4. Download for Moodle</strong>
                  {editionConfig.isCompanyEdition
                    ? 'Export your updated Moodle SCORM ZIP.'
                    : 'Export a Neutral or Company-Branded SCORM ZIP.'}
                </div>
              </div>
            </section>
          )}

          {isSampleActive && (
            <div className="callout is-amber" role="status">
              <div className="callout-main">
                <IconAlertTriangle size={18} />
                <div className="callout-body">
                  <strong className="callout-title">Practice Mode — FY2027–28 Sample Data Active</strong>
                  These figures are synthetic test values for previewing a rollover, not official
                  ATO or Services Australia law. Switch back before exporting for live learners.
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm no-print"
                onClick={() => applyPreset(BASELINE_RULESET)}
              >
                Return to FY2026–27
              </button>
            </div>
          )}

          <div className="view-header no-print">
            <div>
              <h1>{viewMeta[activeTab].title}</h1>
              <p className="view-subtitle">{viewMeta[activeTab].subtitle}</p>
            </div>
            {activeTab !== 'guide' && (
              <span className={`status-chip ${statusChipClass}`}>
                {workspace.overallStatus === 'RED' ? (
                  <IconXOctagon size={14} />
                ) : workspace.overallStatus === 'AMBER' ? (
                  <IconAlertTriangle size={14} />
                ) : (
                  <IconShieldCheck size={14} />
                )}
                <span>{statusText}</span>
              </span>
            )}
          </div>

          {activeTab === 'ruleset' && (
            <RulesetEditor
              ruleset={ruleset}
              developerMode={uiPrefs.developerMode}
              onChange={setRuleset}
            />
          )}

          {activeTab === 'diff' && (
            <DiffPreviewPanel
              workspace={workspace}
              effectiveFy={ruleset.effectiveFy}
              selectedId={selectedArtifactId}
              developerMode={uiPrefs.developerMode}
              editionConfig={editionConfig}
              onSelectId={setSelectedArtifactId}
            />
          )}

          {activeTab === 'audit' && (
            <SafetyAuditPanel
              workspace={workspace}
              ruleset={ruleset}
              developerMode={uiPrefs.developerMode}
            />
          )}

          {activeTab === 'export' && (
            <ScormExportPanel
              workspace={workspace}
              ruleset={ruleset}
              brandStore={brandStoreRef.current}
              developerMode={uiPrefs.developerMode}
              editionConfig={editionConfig}
            />
          )}

          {activeTab === 'guide' && (
            <TrainerGuidePanel
              editionConfig={editionConfig}
              onClose={() => setActiveTab(previousTab)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
