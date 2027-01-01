import type { InterchangeReport, ReportFinding } from '@repo/interchange';

/**
 * The most bytes the report may take in the `X-Interchange-Report` response header.
 *
 * nginx reads a response's headers into one buffer of 4 KB by default and answers 502 when they do not
 * fit, so a plan with a long report could not be exported at all: every 500-activity plan with
 * resources failed this way. The rest of that buffer is for the other headers.
 */
export const REPORT_HEADER_MAX_BYTES = 2_000;

export interface ReportHeader {
  /** Compact ASCII JSON, at most {@link REPORT_HEADER_MAX_BYTES} long. */
  readonly value: string;
  /** How many findings the whole report has. More than `value` holds means the rest must be asked for. */
  readonly findings: number;
}

/** A header may hold only Latin-1, and Node throws on anything else, so a name such as “Crane” is escaped. */
function asciiJson(value: unknown): string {
  return JSON.stringify(value).replace(
    /[\u007f-\uffff]/g,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

/**
 * The report as a header value that always fits. A short report travels whole. A long one keeps its
 * counts and as many findings as fit, in order; the full report has its own route.
 */
export function reportHeader(report: InterchangeReport): ReportHeader {
  const findings = report.approximations.length + report.repairs.length + report.drops.length;
  const keeping = (count: number): string => {
    let left = count;
    // The routine findings always stay: there are two or three at most, and a reader that subtracts
    // them from the stated count must have all of them to get the number of real changes right.
    const take = (list: readonly ReportFinding[]): ReportFinding[] =>
      list.filter((finding) => {
        if (finding.routine === true) return true;
        left -= 1;
        return left >= 0;
      });
    return asciiJson({
      ...report,
      approximations: take(report.approximations),
      repairs: take(report.repairs),
      drops: take(report.drops),
    });
  };

  const whole = keeping(findings);
  if (whole.length <= REPORT_HEADER_MAX_BYTES) return { value: whole, findings };
  let low = 0;
  let high = findings;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (keeping(middle).length <= REPORT_HEADER_MAX_BYTES) low = middle;
    else high = middle - 1;
  }
  return { value: keeping(low), findings };
}
