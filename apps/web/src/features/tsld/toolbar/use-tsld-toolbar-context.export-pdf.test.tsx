import type { ActivitySummary } from '@repo/types';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EXPORT_STRIP_CAPTION_ROW } from '../export/export-image';

import { NO_SWIMLANE_SCENE } from './test-helpers';
import type { TsldCanvasUiState } from './use-tsld-canvas-ui-state';
import { useTsldToolbarContext } from './use-tsld-toolbar-context';

import type {
  LoadedPlan,
  PlanWorkspaceModel,
} from '@/components/layout/workspace/use-plan-workspace-model';
import { RESOURCE_STRIP_HEIGHT } from '@/features/tsld/components/TsldCanvas';
import { DEFAULT_VIEW_TOGGLES, type TsldScene } from '@/features/tsld/render/paint';

/**
 * The `useTsldToolbarContext` Diagram-PDF wiring (spec `docs/specs/export-print/` §Milestone 3): the
 * real builder produces the off-screen PNG (M2), embeds it via the lazy `exportDiagramToPdf`, tracks the
 * `pdfExporting` loading flag, guards a double-click, and surfaces a user-safe error when the PDF export
 * fails — leaving CSV/PNG unaffected. The lazy jsPDF shim + the off-screen renderer + the announcer are
 * mocked so this proves the wiring (which seam is called, the loading transitions, the failure copy)
 * without a real 2D context or the real library.
 */
const announce = vi.fn();
vi.mock('@/components/ui/announcer', () => ({ useAnnounce: () => announce }));

// Mock the off-screen renderer + the render-model projection so the wiring runs without a real canvas.
vi.mock('../export/render-export-image', () => ({
  renderExportImage: vi.fn(() => Promise.resolve(new Blob(['png'], { type: 'image/png' }))),
}));
vi.mock('../render/to-render-model', () => ({
  // **`'visual'`, because that is what the real function now returns for every plan** (M-F-T1).
  // Left at `'early'` this mock would describe a world no shipped bundle can produce — the shape
  // ADR-0088 records the base journey's editing specs having been in for months. The value is
  // still mocked rather than real because these suites are about the host, not the resolver;
  // `lib/bar-dates.test.ts` covers the rule itself, which until M-F nothing did.
  barDateSourceFor: () => 'visual',
  toRenderActivities: () => [{ earlyStart: '2026-01-01', earlyFinish: '2026-01-10', laneIndex: 0 }],
  toRenderEdges: () => [],
}));

// The lazy PDF shim — toggled between resolve / reject per test. Hoisted so the `vi.mock` factory
// (itself hoisted above the imports) can reference it without a TDZ error.
const exportDiagramToPdf = vi.hoisted(() => vi.fn((): Promise<void> => Promise.resolve()));
vi.mock('../export/pdf', () => ({ exportDiagramToPdf }));

vi.mock('@/features/plans', () => ({
  PLAN_STATUS_LABELS: new Proxy({}, { get: () => 'Active' }),
}));
vi.mock('@/features/schedule/api/use-schedule', () => ({
  useRecalculateCommand: () => ({ isPending: false, run: vi.fn() }),
  useScheduleSummary: () => ({ isPending: true, data: undefined }),
}));
vi.mock('./plan-summary-panel', () => ({ PlanSummaryPanel: () => null }));

const ACTIVITY = {
  id: 'a1',
  version: 1,
  name: 'Excavate',
  earlyStart: '2026-01-01',
} as unknown as ActivitySummary;

function makeModel(): PlanWorkspaceModel {
  return {
    orgSlug: 'acme',
    planId: 'p1',
    activities: { data: [ACTIVITY] },
    dependencies: { data: [] },
    canRecalc: true,
    canEditSchedule: true,
    canWrite: true,
    setEditing: vi.fn(),
    todayIso: '2026-07-20',
    selectedActivityId: null,
    selectedActivity: undefined,
    canProgress: true,
    canWriteNotes: true,
    revealActivityNotes: vi.fn(),
    setProgressActivityId: vi.fn(),
    clearVisualPlacement: vi.fn(),
    undoRedo: {
      canUndo: false,
      canRedo: false,
      undoLabel: null,
      redoLabel: null,
      undo: vi.fn(),
      redo: vi.fn(),
    },
    autoRecalc: {
      isPending: false,
      flush: vi.fn(),
      notify: vi.fn(),
      pendingEdits: 0,
      failed: false,
    },
    variance: { data: undefined, isPending: false, isError: false },
  } as unknown as PlanWorkspaceModel;
}

function makeCanvasUi(handle: Record<string, unknown> = {}): TsldCanvasUiState {
  return {
    zoomPreset: 'week',
    ganttScale: { base: 'fit', factor: 1 },
    setGanttScale: vi.fn(),
    // A live viewport the export reads (never mutates) via the control handle.
    canvasControlRef: {
      current: {
        getViewport: () => ({
          view: { pxPerDay: 20, originX: 0, originY: 0 },
          size: { width: 800, height: 600 },
        }),
        // The five LENS keys the export composes from the live scene (#167). A distinctive
        // value, asserted below: the composer's optional-call tolerance means a fixture WITHOUT
        // this method still passes every other case, so without a positive pin "lenses flow"
        // and "lenses silently dropped" would be the same green (the ADR-0093 shape).
        getSceneLenses: () => ({ dimmedIds: new Set(['dim-1']), flaggedIds: new Set(['flag-1']) }),
        ...handle,
      },
    } as unknown as TsldCanvasUiState['canvasControlRef'],
    requestFit: vi.fn(),
    viewToggles: DEFAULT_VIEW_TOGGLES,
    toggleView: vi.fn(),
    mode: 'select',
    setMode: vi.fn(),
    requestAutoArrange: vi.fn(),
    setShowHelp: vi.fn(),
    createType: 'TASK',
    setCreateType: vi.fn(),
    linkType: 'FS',
    setLinkType: vi.fn(),
    lensState: {
      filterQuery: '',
      filterAttrs: new Set(),
      colourMode: 'criticality',
      baselineOverlay: false,
    },
    setFilterQuery: vi.fn(),
    toggleFilterAttr: vi.fn(),
    setColourMode: vi.fn(),
    toggleBaselineOverlay: vi.fn(),
    navState: {
      isolateActive: false,
      isolateMode: 'full',
      conflictCursorId: null,
      selectSignal: null,
    },
    toggleIsolate: vi.fn(),
    setIsolateMode: vi.fn(),
    setConflictCursorId: vi.fn(),
    requestSelectActivity: vi.fn(),
  } as unknown as TsldCanvasUiState;
}

const PLAN = {
  name: 'North Tower',
  status: 'ACTIVE',
  plannedStart: '2026-01-01',
  version: 1,
} as unknown as LoadedPlan;

function build(handle: Record<string, unknown> = {}) {
  return renderHook(() =>
    useTsldToolbarContext({
      model: makeModel(),
      plan: PLAN,
      swimlaneScene: NO_SWIMLANE_SCENE,
      swimlanesShown: false,
      canvasUi: makeCanvasUi(handle),
      openDialog: vi.fn(),
      legend: { open: false, toggle: vi.fn() },
      minimap: { open: false, toggle: vi.fn() },
      revealComments: vi.fn(),
    }),
  );
}

describe('useTsldToolbarContext — Diagram-PDF export (M3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    exportDiagramToPdf.mockImplementation(() => Promise.resolve());
  });

  it('produces the PNG then embeds it via the lazy PDF shim, and announces the download', async () => {
    const { result } = build();
    await act(async () => {
      result.current.exportDiagramPdf('whole');
      await Promise.resolve();
    });
    expect(exportDiagramToPdf).toHaveBeenCalledTimes(1);
    const [, meta] = exportDiagramToPdf.mock.calls[0] as unknown as [Blob, { filename: string }];
    // The extent (whole / view) is threaded into the filename so the two exports don't collide (B1).
    expect(meta.filename).toBe('north-tower-diagram-whole-2026-07-20.pdf');
    expect(announce).toHaveBeenCalledWith('Downloaded north-tower-diagram-whole-2026-07-20.pdf.');
    expect(result.current.pdfExporting).toBe(false);
    // **The planner's lenses reach the export scene** (#167): the fixture handle returns
    // distinctive dim/flag sets, and the scene handed to `renderExportImage` must carry them.
    // Verified red against the pre-#167 composer, which composed neither key.
    const { renderExportImage } = await import('../export/render-export-image');
    const exportScene = (vi.mocked(renderExportImage).mock.calls[0]![0] as { scene: TsldScene })
      .scene;
    expect(exportScene.dimmedIds).toEqual(new Set(['dim-1']));
    expect(exportScene.flaggedIds).toEqual(new Set(['flag-1']));
  });

  it('composes the resource strip when the canvas has it open, and not otherwise (ADR-0200)', async () => {
    const { renderExportImage } = await import('../export/render-export-image');
    const snapshot = {
      segments: [{ values: [1], fill: '#aa0000' }],
      bucketTotals: [1],
      dayOffsets: [{ start: 0, end: 7 }],
      dataDate: '2026-01-01',
      max: 1,
    };
    type Input = {
      size: { height: number };
      resourceStrip?: { snapshot: unknown; height: number };
    };
    const exportOnce = async (handle: Record<string, unknown>): Promise<Input> => {
      vi.mocked(renderExportImage).mockClear();
      const { result } = build(handle);
      await act(async () => {
        result.current.exportDiagramPdf('whole');
        await Promise.resolve();
      });
      return vi.mocked(renderExportImage).mock.calls[0]![0];
    };

    const closed = await exportOnce({ getResourceStrip: () => null });
    const open = await exportOnce({ getResourceStrip: () => snapshot });
    // A handle that predates the method degrades to today's picture rather than throwing.
    const legacy = await exportOnce({});

    expect(closed.resourceStrip).toBeUndefined();
    expect(legacy.resourceStrip).toBeUndefined();
    expect(open.resourceStrip).toMatchObject({ snapshot, height: RESOURCE_STRIP_HEIGHT });
    // The surface grew by exactly the caption row and the band, below the diagram.
    expect(open.size.height).toBe(
      closed.size.height + EXPORT_STRIP_CAPTION_ROW + RESOURCE_STRIP_HEIGHT,
    );
  });

  it('names the "view" extent distinctly from the "whole" extent (B1 — no collision)', async () => {
    const { result } = build();
    await act(async () => {
      result.current.exportDiagramPdf('view');
      await Promise.resolve();
    });
    const [, meta] = exportDiagramToPdf.mock.calls[0] as unknown as [Blob, { filename: string }];
    expect(meta.filename).toBe('north-tower-diagram-view-2026-07-20.pdf');
  });

  it('announces "Preparing…" synchronously on pick, before the export completes (B3)', () => {
    // A PDF shim that never resolves ⇒ the "Downloaded…" announce can't have fired yet.
    exportDiagramToPdf.mockImplementation(() => new Promise<void>(() => {}));
    const { result } = build();
    act(() => {
      result.current.exportDiagramPdf('whole');
    });
    expect(announce).toHaveBeenCalledWith('Preparing the PDF export…');
    expect(announce).not.toHaveBeenCalledWith(
      'Downloaded north-tower-diagram-whole-2026-07-20.pdf.',
    );
  });

  it('surfaces a user-safe error (no throw) when the PDF export fails, and resets pdfExporting', async () => {
    exportDiagramToPdf.mockImplementation(() => Promise.reject(new Error('offline')));
    const { result } = build();
    await act(async () => {
      result.current.exportDiagramPdf('view');
      await Promise.resolve();
    });
    expect(announce).toHaveBeenCalledWith('Couldn’t load the PDF exporter — try PNG.');
    // The failure ALSO sets the VISIBLE error surface, not only the sr-only announce (B2).
    expect(result.current.exportError).toBe('Couldn’t load the PDF exporter — try PNG.');
    expect(result.current.pdfExporting).toBe(false);
  });

  it('clears the visible export error via dismissExportError (B2)', async () => {
    exportDiagramToPdf.mockImplementation(() => Promise.reject(new Error('offline')));
    const { result } = build();
    await act(async () => {
      result.current.exportDiagramPdf('view');
      await Promise.resolve();
    });
    expect(result.current.exportError).not.toBeNull();
    act(() => {
      result.current.dismissExportError();
    });
    expect(result.current.exportError).toBeNull();
  });

  it('sets pdfExporting while in flight and guards a concurrent/double export', async () => {
    // A PDF shim that never resolves ⇒ the export stays "in flight" for the assertions.
    let resolvePending: (() => void) | undefined;
    exportDiagramToPdf.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolvePending = resolve;
        }),
    );
    const { result } = build();
    act(() => {
      result.current.exportDiagramPdf('whole');
    });
    // Let the off-screen PNG promise settle so the flow reaches the (pending) PDF shim.
    await act(async () => {
      await Promise.resolve();
    });
    expect(result.current.pdfExporting).toBe(true);
    expect(exportDiagramToPdf).toHaveBeenCalledTimes(1);
    // A second pick while in flight is a no-op (the double-click guard).
    act(() => {
      result.current.exportDiagramPdf('view');
    });
    expect(exportDiagramToPdf).toHaveBeenCalledTimes(1);
    // Release the in-flight export and confirm the flag clears.
    await act(async () => {
      resolvePending?.();
      await Promise.resolve();
    });
    expect(result.current.pdfExporting).toBe(false);
  });
});
