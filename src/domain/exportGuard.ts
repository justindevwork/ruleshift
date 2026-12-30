import { zipSync } from 'fflate';
import type { SafetyReport } from './driftLinter';

export class ExportBlockedError extends Error {
  public readonly report: SafetyReport;

  constructor(report: SafetyReport) {
    const redCodes = report.findings
      .filter((f) => f.severity === 'RED')
      .map((f) => f.code)
      .join(', ');
    super(`Export blocked by RuleShift Safety Gate (${report.redCount} RED): ${redCodes}`);
    this.name = 'ExportBlockedError';
    this.report = report;
  }
}

export function exportSafetyGatedZip(
  files: Record<string, Uint8Array>,
  report: SafetyReport,
): Uint8Array {
  if (!report.canExport || report.status === 'RED') {
    throw new ExportBlockedError(report);
  }
  return zipSync(files);
}
