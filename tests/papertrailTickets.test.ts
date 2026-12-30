import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import rulesetFy2627Raw from '../src/data/ruleset.fy2026-27.json';
import rulesetFy2728MockRaw from '../fixtures/ruleset.fy2027-28.mock.json';
import type { CartridgeBundleV1 } from '../src/domain/cartridgeBundle';
import type { SharedRulesetV1 } from '../src/domain/ruleset.schema';
import { parseScormManifest, patchScormPackage } from '../src/domain/scormPatcher';
import {
  buildBaseShellZipForTarget,
  SCORM_EXPORT_TARGETS,
} from '../src/domain/scormShellBuilder';
import { compileWorkspace } from '../src/domain/workspaceCompiler';

const rulesetFy2627 = rulesetFy2627Raw as SharedRulesetV1;
const rulesetFy2728Mock = rulesetFy2728MockRaw as SharedRulesetV1;

describe('Full PaperTrail (Tickets 01–07) & PlanCheck (Cases 01–02) Integration', () => {
  it('compiles all 7 FP Admin tickets 1:1 against FY2026–27 baselines with 0 diffs and 0 RED/AMBER findings', () => {
    const snapshot = compileWorkspace(rulesetFy2627);
    const ticketIds = [
      'papertrail-ticket-01',
      'papertrail-ticket-02',
      'papertrail-ticket-03',
      'papertrail-ticket-04',
      'papertrail-ticket-05',
      'papertrail-ticket-06',
      'papertrail-ticket-07',
    ] as const;

    for (const id of ticketIds) {
      const art = snapshot.artifactMap[id];
      expect(art.compiled, `${id} baseline round-trip`).toEqual(art.baseline);
      expect(art.diffs, `${id} baseline diffs`).toHaveLength(0);
      expect(art.report.redCount, `${id} RED findings`).toBe(0);
      expect(art.report.amberCount, `${id} AMBER findings`).toBe(0);
      expect(art.report.status, `${id} status`).toBe('GREEN');
      expect(art.suspendDataChars, `${id} suspend_data <= 700`).toBeLessThanOrEqual(700);
    }
  });

  it('rolls over all 7 FP Admin tickets cleanly under FY2027–28 while preserving historical dates and immutable SCO IDs', () => {
    const snapshot = compileWorkspace(rulesetFy2728Mock);

    const t1 = snapshot.artifactMap['papertrail-ticket-01'].compiled as Record<string, unknown>;
    const t3 = snapshot.artifactMap['papertrail-ticket-03'].compiled as Record<string, unknown>;
    const t4 = snapshot.artifactMap['papertrail-ticket-04'].compiled as Record<string, unknown>;
    const t5 = snapshot.artifactMap['papertrail-ticket-05'].compiled as Record<string, unknown>;
    const t6 = snapshot.artifactMap['papertrail-ticket-06'].compiled as Record<string, unknown>;
    const t7 = snapshot.artifactMap['papertrail-ticket-07'].compiled as Record<string, unknown>;

    // Immutable SCO IDs preserved across v1 and v2
    expect(t1.scormScoId).toBe('AU_FP_ADMIN_WB_V1_TICKET_01');
    expect(t3.scormScoId).toBe('AU_FP_ADMIN_WB_V1_TICKET_03');
    expect(t4.scormScoId).toBe('AU_FP_ADMIN_WB_V2_TICKET_04');
    expect(t5.scormScoId).toBe('AU_FP_ADMIN_WB_V2_TICKET_05');
    expect(t6.scormScoId).toBe('AU_FP_ADMIN_WB_V2_TICKET_06');
    expect(t7.scormScoId).toBe('AU_FP_ADMIN_WB_V2_TICKET_07');

    // Dates, work orders & FYs rolled forward cleanly
    expect(JSON.stringify(t1)).toContain('OPS-2027-1041');
    expect(JSON.stringify(t1)).toContain('14 Oct 2027');
    expect(JSON.stringify(t1)).toContain('FY2027–28');
    expect(JSON.stringify(t1)).toContain('FY2026–27'); // prevFy

    expect(JSON.stringify(t3)).toContain('OPS-2027-1219');
    expect(JSON.stringify(t3)).toContain('09 Nov 2027');
    expect(JSON.stringify(t3)).toContain('10 Jan 2025'); // Historical DBFO law date preserved

    expect(JSON.stringify(t4)).toContain('WO-2708-404');
    expect(JSON.stringify(t4)).toContain('10 Aug 2027');
    expect(JSON.stringify(t4)).toContain('Hannah_Super_2026.pdf');
    expect(JSON.stringify(t4)).toContain('19/04/1978'); // Historical DOB preserved

    expect(JSON.stringify(t5)).toContain('WO-2708-505');
    expect(JSON.stringify(t5)).toContain('01 Jul 2027');
    expect(JSON.stringify(t5)).toContain('14 Jan 2027');
    expect(JSON.stringify(t5)).toContain('FY2024–25'); // prev3Fy shifted from FY2023–24
    expect(JSON.stringify(t5)).toContain('FY24–25');

    expect(JSON.stringify(t6)).toContain('WO-2708-606');
    expect(JSON.stringify(t6)).toContain('01 Jul 2027');
    expect(JSON.stringify(t6)).toContain('01 Jul 2026');
    expect(JSON.stringify(t6)).toContain('superseded 2026 PDS');

    expect(JSON.stringify(t7)).toContain('WO-2708-707');
    expect(JSON.stringify(t7)).toContain('14 Aug 2027 – 13 Aug 2028');
    expect(JSON.stringify(t7)).toContain('2019'); // Historical CBA parcel year preserved

    // Zero RED or AMBER drift findings on all 7 tickets under FY2027–28
    for (const id of [
      'papertrail-ticket-01',
      'papertrail-ticket-03',
      'papertrail-ticket-04',
      'papertrail-ticket-05',
      'papertrail-ticket-06',
      'papertrail-ticket-07',
    ] as const) {
      expect(snapshot.artifactMap[id].report.redCount, `${id} FY27-28 RED`).toBe(0);
      expect(snapshot.artifactMap[id].report.amberCount, `${id} FY27-28 AMBER`).toBe(0);
    }
  });

  it('cascades Ticket 07 Investment Bond multiplier changes and blocks invalid <= 0 multiplier', () => {
    const custom = structuredClone(rulesetFy2627);
    custom.atoStatutory.investmentBond125PctRuleCapMultiplier = 1.3;
    const snap = compileWorkspace(custom);
    const t7Json = JSON.stringify(snap.artifactMap['papertrail-ticket-07'].compiled);
    expect(t7Json).toContain('130%');
    expect(t7Json).toContain('$26,000');
    expect(t7Json).not.toContain('125%');
    expect(t7Json).not.toContain('$25,000');
    expect(snap.artifactMap['papertrail-ticket-07'].report.redCount).toBe(0);

    const invalid = structuredClone(rulesetFy2627);
    invalid.atoStatutory.investmentBond125PctRuleCapMultiplier = 0;
    const invalidSnap = compileWorkspace(invalid);
    expect(invalidSnap.artifactMap['papertrail-ticket-07'].report.redCount).toBeGreaterThan(0);
    expect(invalidSnap.artifactMap['papertrail-ticket-07'].report.canExport).toBe(false);
  });

  it('patches clean Moodle 4.5 SCORM 1.2 ZIPs for all 9 targets (7 FP Admin + 2 PlanCheck) with frozen IDs', () => {
    const snapshot = compileWorkspace(rulesetFy2728Mock);
    expect(SCORM_EXPORT_TARGETS).toHaveLength(9);

    for (const target of SCORM_EXPORT_TARGETS) {
      const art = snapshot.artifactMap[target.id];
      const bundle: CartridgeBundleV1 = {
        bundleVersion: 1,
        appId: target.appId,
        rulesetId: rulesetFy2728Mock.rulesetId,
        effectiveFy: rulesetFy2728Mock.effectiveFy,
        generatedAtIso: '2027-10-22T00:00:00.000Z',
        ruleset: rulesetFy2728Mock,
        manifest:
          target.appId === 'papertrail'
            ? snapshot.artifactMap['papertrail-manifest'].compiled
            : snapshot.artifactMap['plancheck-manifest'].compiled,
        scenarios: { [target.scenarioKey]: art.compiled },
      };

      const patched = patchScormPackage({
        appId: target.appId,
        baseZipBytes: buildBaseShellZipForTarget(target.id),
        bundle,
        safetyReport: art.report,
        expectedIds: {
          manifestId: target.manifestId,
          organizationId: target.orgId,
          itemId: target.itemId,
        },
      });

      expect(patched.report.canExport, `${target.id} canExport`).toBe(true);
      expect(patched.report.redCount, `${target.id} redCount`).toBe(0);

      const entries = unzipSync(patched.zipBytes);
      const parsed = parseScormManifest(strFromU8(entries['imsmanifest.xml']));
      expect(parsed.manifestId).toBe(target.manifestId);
      expect(parsed.organizationId).toBe(target.orgId);
      expect(parsed.itemIds).toEqual([target.itemId]);
      expect(parsed.hasLowercaseScormType).toBe(true);
      expect(parsed.hasMasteryScore).toBe(false);
    }
  });
});
