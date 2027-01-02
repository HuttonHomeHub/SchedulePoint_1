import { fireEvent, render, waitFor } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as PaintModule from '../render/paint';

import { RESOURCE_STRIP_HEIGHT, TsldCanvas, type TsldCanvasHandle } from './TsldCanvas';

import type { RenderActivity } from '@/features/tsld/render/render-model';
import type { ResourceStripSnapshot } from '@/features/tsld/render/resource-strip';

// Spy on the two painters WITHOUT changing their behaviour, so we can assert the dirty-flag gating
// (ADR-0049): a viewport move repaints BOTH scene + strip (shared `dirtyRef`); a strip-only data change
// repaints ONLY the strip (`stripDirtyRef`, scene untouched).
vi.mock('../render/paint', async (importActual) => {
  const actual = await importActual<typeof PaintModule>();
  return {
    ...actual,
    paintScene: vi.fn(actual.paintScene),
    paintResourceStrip: vi.fn(actual.paintResourceStrip),
  };
});

const { paintResourceStrip, paintScene } = PaintModule;

const ACTIVITIES: RenderActivity[] = [
  {
    id: 'a1',
    type: 'TASK',
    laneIndex: 0,
    label: 'a1',
    drawnStart: '2026-01-02',
    drawnFinish: '2026-01-05',
    isCritical: true,
    isNearCritical: false,
  },
];

const SNAPSHOT: ResourceStripSnapshot = {
  // A one-segment stack — the isolated case, which is the shape this suite has always exercised.
  segments: [{ values: [4, 10, 2], fill: '#3b6fbf' }],
  bucketTotals: [4, 10, 2],
  dayOffsets: [
    { start: 0, end: 7 },
    { start: 7, end: 14 },
    { start: 14, end: 21 },
  ],
  dataDate: '2026-01-01',
  max: 10,
};

function baseProps() {
  return {
    activities: ACTIVITIES,
    edges: [],
    dataDate: '2026-01-01',
    selectedId: null,
    onSelect: vi.fn(),
    fitSignal: 0,
  } as const;
}

beforeEach(() => {
  vi.mocked(paintScene).mockClear();
  vi.mocked(paintResourceStrip).mockClear();
});

describe('TsldCanvas resource strip (Stage E, ADR-0049)', () => {
  it('mounts NO strip layer when inactive — the scene is byte-for-byte today (parity gate)', async () => {
    const { container, queryByTestId } = render(<TsldCanvas {...baseProps()} />);
    // No strip canvas, and the strip painter is never invoked while inactive.
    expect(queryByTestId('tsld-resource-strip')).toBeNull();
    // Two canvases: the aria-hidden scene and the pointer-transparent interaction layer, which
    // ADR-0080 §3 mounts without the pen (selecting is a read). NOT three — the strip band is what
    // this gate is about, and it is absent. Counted rather than asserted as "one", because the
    // number moved for a reason and pinning the wrong one hides the next layer that appears.
    expect(container.querySelectorAll('canvas')).toHaveLength(2);
    await waitFor(() => expect(paintScene).toHaveBeenCalled());
    expect(paintResourceStrip).not.toHaveBeenCalled();
  });

  it('mounts an aria-hidden, pointer-transparent strip band pinned to the bottom when active', () => {
    const { getByTestId } = render(
      <TsldCanvas {...baseProps()} resourceStripActive resourceStrip={SNAPSHOT} />,
    );
    const strip = getByTestId('tsld-resource-strip');
    expect(strip.tagName).toBe('CANVAS');
    expect(strip).toHaveAttribute('aria-hidden', 'true');
    // The layer gate (`scene-parity.structural`) reads this name; the export must account for it.
    expect(strip).toHaveAttribute('data-layer', 'resource-strip');
    expect(strip.className).toContain('pointer-events-none');
    expect(strip.className).toContain('bottom-0');
    expect(strip.style.height).toBe(`${RESOURCE_STRIP_HEIGHT}px`);
  });

  it('hands the export the snapshot it is painting, and only while the strip is open (ADR-0200 D1)', () => {
    const control = createRef<TsldCanvasHandle>();
    const { rerender } = render(
      <TsldCanvas
        {...baseProps()}
        controlRef={control}
        resourceStripActive
        resourceStrip={SNAPSHOT}
      />,
    );
    expect(control.current!.getResourceStrip()).toBe(SNAPSHOT);

    // Closed: the panel unmounts and publishes `null`, and the flag drops — either alone must read
    // as "no strip", so a stale snapshot can never leak into a file exported afterwards (AC-2.2).
    rerender(<TsldCanvas {...baseProps()} controlRef={control} resourceStrip={SNAPSHOT} />);
    expect(control.current!.getResourceStrip()).toBeNull();
    rerender(
      <TsldCanvas {...baseProps()} controlRef={control} resourceStripActive resourceStrip={null} />,
    );
    expect(control.current!.getResourceStrip()).toBeNull();
  });

  it('sizes the strip backing store at the same DPR as the scene canvas', async () => {
    const original = globalThis.devicePixelRatio;
    globalThis.devicePixelRatio = 2;
    // jsdom's container is 0 x 0, which `measure()` ignores (a hidden container measures so), so
    // give it a real box for the sizing to be applied to.
    vi.spyOn(HTMLDivElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 900,
      height: 700,
      top: 0,
      left: 0,
      right: 900,
      bottom: 700,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    try {
      const { container, getByTestId } = render(
        <TsldCanvas {...baseProps()} resourceStripActive resourceStrip={SNAPSHOT} />,
      );
      const scene = container.querySelector('canvas')!;
      const strip = getByTestId('tsld-resource-strip') as HTMLCanvasElement;
      await waitFor(() => expect(strip.width).toBeGreaterThan(0));
      // Same DPR-scaled backing-store WIDTH as the scene canvas (mirrors the scene's sizing).
      expect(strip.width).toBe(scene.width);
      // Its own FIXED band height × dpr (only the width follows the container).
      expect(strip.height).toBe(Math.round(RESOURCE_STRIP_HEIGHT * 2));
    } finally {
      globalThis.devicePixelRatio = original;
      vi.restoreAllMocks();
    }
  });

  it('repaints the strip on a viewport move (shared dirtyRef repaints BOTH scene and strip)', async () => {
    const { container } = render(
      <TsldCanvas {...baseProps()} resourceStripActive resourceStrip={SNAPSHOT} />,
    );
    const scene = container.querySelector('canvas')!;
    await waitFor(() => expect(paintResourceStrip).toHaveBeenCalled());
    vi.mocked(paintScene).mockClear();
    vi.mocked(paintResourceStrip).mockClear();

    // A wheel zoom sets `dirtyRef` — the scene repaints that frame anyway, and the strip re-aligns for
    // free on the SAME frame (no extra scene cost).
    fireEvent.wheel(scene, { deltaY: -100 });
    await waitFor(() => expect(paintResourceStrip).toHaveBeenCalled());
    expect(paintScene).toHaveBeenCalled();
  });

  it('forwards the over-allocation flagged set into paintScene when the highlight is on (N7a)', async () => {
    const flaggedIds = new Set(['a1']);
    render(<TsldCanvas {...baseProps()} flaggedIds={flaggedIds} />);
    // The over-allocation highlight rides the SAME scene the painter draws — assert the flagged set
    // reaches `paintScene` (the badge is a per-bar `Set.has` in the existing pass, ADR-0049 M2).
    await waitFor(() =>
      expect(paintScene).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ flaggedIds }),
        expect.anything(),
        expect.anything(),
        expect.anything(),
        expect.anything(),
        expect.anything(),
      ),
    );
  });

  it('repaints ONLY the strip on a data change — a strip-only change does NOT repaint the scene', async () => {
    const props = baseProps();
    const { rerender } = render(
      <TsldCanvas {...props} resourceStripActive resourceStrip={SNAPSHOT} />,
    );
    await waitFor(() => expect(paintResourceStrip).toHaveBeenCalled());
    // Let every dirty mount frame flush before clearing, so the assertion below reflects ONLY the
    // data-change repaint (not a lingering mount frame). Once quiesced, idle frames paint nothing.
    await new Promise((r) => setTimeout(r, 80));
    vi.mocked(paintScene).mockClear();
    vi.mocked(paintResourceStrip).mockClear();

    // Publish a NEW snapshot (a picker/bucket switch) with the SAME scene inputs. This sets only
    // `stripDirtyRef`, never `dirtyRef`, so the strip repaints and the main scene does NOT.
    const next: ResourceStripSnapshot = {
      ...SNAPSHOT,
      segments: [{ values: [1, 2, 3], fill: '#3b6fbf' }],
      bucketTotals: [1, 2, 3],
      max: 3,
    };
    rerender(<TsldCanvas {...props} resourceStripActive resourceStrip={next} />);
    await waitFor(() => expect(paintResourceStrip).toHaveBeenCalled());
    expect(paintScene).not.toHaveBeenCalled();
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});
