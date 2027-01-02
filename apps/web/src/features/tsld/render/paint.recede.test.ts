import { describe, expect, it, vi } from 'vitest';

import { paintScene, type TsldPalette, type TsldScene } from './paint';
import type { RenderActivity, RenderEdge, Viewport } from './render-model';
import { mockCtx } from './test-support/recording-ctx';

/**
 * **What does not match goes back whole** (app review area 4, finding 1): its bar, its nodes, its words and
 * every link that does not join two matches. And **a name is read whole** where a link passes behind it
 * (finding 6).
 */
const PALETTE = new Proxy({}, { get: (_, key) => `#${String(key)}` }) as TsldPalette;
const SIZE = { width: 900, height: 400 };
const VIEW: Viewport = { pxPerDay: 20, originX: 40, originY: 20 };

const bar = (id: string, laneIndex: number, start: string, finish: string): RenderActivity => ({
  id,
  type: 'TASK',
  laneIndex,
  label: `Name of ${id}`,
  drawnStart: start,
  drawnFinish: finish,
  isCritical: false,
  isNearCritical: false,
});
const edge = (predecessorId: string, successorId: string): RenderEdge => ({
  id: `${predecessorId}-${successorId}`,
  predecessorId,
  successorId,
  type: 'FS',
  isDriving: true,
});

const SCENE: TsldScene = {
  activities: [
    bar('a', 0, '2026-01-02', '2026-01-09'),
    bar('b', 1, '2026-01-12', '2026-01-19'),
    bar('c', 2, '2026-01-22', '2026-01-29'),
  ],
  edges: [edge('a', 'b'), edge('b', 'c')],
  dataDate: '2026-01-01',
};

/** The strength each name and each stroked path was drawn at. */
function paintedAt(scene: TsldScene): { words: Map<string, number>; strokes: number[] } {
  const ctx = mockCtx();
  const words = new Map<string, number>();
  const strokes: number[] = [];
  ctx.fillText.mockImplementation((text: string) => words.set(text, ctx.globalAlpha));
  ctx.stroke.mockImplementation(() => strokes.push(ctx.globalAlpha));
  paintScene(ctx, scene, VIEW, SIZE, PALETTE);
  return { words, strokes };
}

describe('what does not match', () => {
  it('takes its words back with it, and leaves a match at full strength', () => {
    const { words } = paintedAt({ ...SCENE, dimmedIds: new Set(['c']) });
    expect(words.get('Name of a')).toBe(1);
    expect(words.get('Name of b')).toBe(1);
    expect(words.get('Name of c')).toBeLessThan(0.5);
  });

  it('keeps a link only where both of its ends match', () => {
    const faint = (dimmed: string[]): number =>
      paintedAt({ ...SCENE, dimmedIds: new Set(dimmed) }).strokes.filter((a) => a < 0.2).length;
    // One bucket of faint links, whether one of them or both have gone.
    expect(faint(['c'])).toBe(1);
    expect(paintedAt(SCENE).strokes.every((a) => a === 1)).toBe(true);
  });

  it('never drops a link that the selection lights', () => {
    const { strokes } = paintedAt({
      ...SCENE,
      edges: [edge('b', 'c')],
      selectedId: 'b',
      dimmedIds: new Set(['a', 'c']),
    });
    expect(strokes.filter((a) => a < 0.2)).toHaveLength(0);
  });
});

describe('a name a link passes behind', () => {
  /** `across` sits in the middle row with its name as wide as itself, over the link that runs from `a` down to `c`. */
  const crossed: TsldScene = {
    ...SCENE,
    activities: [
      bar('a', 0, '2026-01-02', '2026-01-09'),
      bar('across', 1, '2026-01-08', '2026-01-11'),
      bar('c', 2, '2026-01-10', '2026-01-17'),
    ],
    edges: [edge('a', 'c')],
  };
  const edged = (scene: TsldScene): string[] => {
    const strokeText = vi.fn();
    paintScene({ ...mockCtx(), strokeText }, scene, VIEW, SIZE, PALETTE);
    return strokeText.mock.calls.map(([text]) => text as string);
  };

  it('is edged in the ground, so the line stops either side of it', () => {
    expect(edged(crossed)).toContain('Name of across');
  });

  it('is left alone where nothing passes', () => {
    expect(edged({ ...crossed, edges: [] })).toEqual([]);
  });

  it('gives way once it has receded, so it cannot cut the link being followed', () => {
    expect(edged({ ...crossed, dimmedIds: new Set(['across']) })).not.toContain('Name of across');
  });
});
