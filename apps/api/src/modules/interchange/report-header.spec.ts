import type { InterchangeReport, ReportFinding } from '@repo/interchange';
import { describe, expect, it } from 'vitest';

import { REPORT_HEADER_MAX_BYTES, reportHeader } from './report-header';
import { withPlannerLabels } from './report-labels';

const finding = (n: number, extra: Partial<ReportFinding> = {}): ReportFinding => ({
  kind: 'approximation',
  entity: 'assignment',
  sourceRef: `id-${String(n)}`,
  detail: 'the output per hour was not written',
  ...extra,
});

const report = (over: Partial<InterchangeReport> = {}): InterchangeReport => ({
  detectedFormat: 'MSPDI',
  sourceVersion: '14.0',
  sourceFilename: null,
  mapped: { activities: 506, relationships: 540, calendars: 2 },
  approximations: [],
  repairs: [],
  drops: [],
  ...over,
});

describe('reportHeader', () => {
  it('carries a short report whole', () => {
    const header = reportHeader(report({ drops: [finding(1)] }));
    expect(JSON.parse(header.value)).toEqual(report({ drops: [finding(1)] }));
    expect(header.findings).toBe(1);
  });

  it('never outgrows its budget, keeps the counts and states the true total', () => {
    const many = Array.from({ length: 2_000 }, (_unused, n) => finding(n));
    const header = reportHeader(report({ approximations: many }));
    expect(Buffer.byteLength(header.value)).toBeLessThanOrEqual(REPORT_HEADER_MAX_BYTES);
    const sent = JSON.parse(header.value) as InterchangeReport;
    expect(sent.mapped.activities).toBe(506);
    expect(sent.approximations.length).toBeGreaterThan(0);
    expect(sent.approximations).toEqual(many.slice(0, sent.approximations.length));
    expect(header.findings).toBe(2_000);
  });

  it('keeps every routine finding when it cuts, so the real changes can be counted', () => {
    const many = Array.from({ length: 500 }, (_unused, n) => finding(n));
    const header = reportHeader(
      report({ approximations: many, drops: [finding(1, { kind: 'drop', routine: true })] }),
    );
    expect((JSON.parse(header.value) as InterchangeReport).drops).toHaveLength(1);
  });

  it('is plain ASCII: a header may not hold “Crane – 50t”', () => {
    const header = reportHeader(report({ drops: [finding(1, { detail: '“Crane – 50t” 桥' })] }));
    expect(header.value).toMatch(/^[\x20-\x7e]*$/);
    expect((JSON.parse(header.value) as InterchangeReport).drops[0]?.detail).toBe(
      '“Crane – 50t” 桥',
    );
  });
});

describe('withPlannerLabels', () => {
  const graph = {
    activities: [
      { key: '5', code: 'A1000', name: 'Excavate' },
      { key: '6', code: 'A1010', name: 'Erect steel' },
    ],
    calendars: [{ key: '5', name: 'Five day' }],
    resources: [{ key: '5', name: 'Crane' }],
    assignments: [{ key: '5', activityKey: '6', resourceKey: '5' }],
  };

  it('names a row by its kind, because P6 counts activities and calendars separately', () => {
    const labelled = withPlannerLabels(
      report({
        approximations: [
          finding(0, { entity: 'activity', sourceRef: '5' }),
          finding(0, { entity: 'calendar', sourceRef: '5' }),
          finding(0, { entity: 'resource', sourceRef: '5' }),
          finding(0, { entity: 'assignment', sourceRef: '5' }),
          finding(0, { entity: 'calendar', sourceRef: null }),
        ],
      }),
      graph,
    );
    expect(labelled.approximations.map((f) => f.sourceRef)).toEqual([
      'A1000 Excavate',
      'Five day',
      'Crane',
      'A1010 Erect steel, Crane',
      null,
    ]);
  });

  it('writes a link by its activity codes, and leaves one it does not know', () => {
    const labelled = withPlannerLabels(
      report({
        repairs: [
          finding(0, { entity: 'relationship', detail: 'link 5→6 (FS) dropped: gone' }),
          finding(0, { entity: 'relationship', detail: 'link 5→99 (FS) dropped: gone' }),
          finding(0, { entity: 'assignment', detail: 'assignment 6↦5 dropped' }),
        ],
      }),
      graph,
    );
    expect(labelled.repairs.map((f) => f.detail)).toEqual([
      'link A1000→A1010 (FS) dropped: gone',
      'link A1000→99 (FS) dropped: gone',
      'assignment A1010↦Crane dropped',
    ]);
  });
});
