import { describe, expect, it } from 'vitest';

import type { RenderActivity } from '../render/render-model';

import { edgeScrollSpeed, hitTestLink, linkLineOf } from './drag-aids';

const VIEW = { pxPerDay: 10, originX: 0, originY: 0 };
const bar = (id: string, start: string, finish: string, laneIndex: number): RenderActivity => ({
  id,
  type: 'TASK',
  laneIndex,
  label: id,
  drawnStart: start,
  drawnFinish: finish,
  isCritical: false,
  isNearCritical: false,
});
const DD = '2027-01-01';
// Dig: days 0 to 4 in the first lane. Pour: days 10 to 14 in the second.
const bars = [
  bar('dig', '2027-01-01', '2027-01-05', 0),
  bar('pour', '2027-01-11', '2027-01-15', 1),
];
const picking = { kind: 'linkPicking', predecessorId: 'dig' } as const;

describe('linkLineOf', () => {
  it('runs from the end this type of link leaves to the pointer', () => {
    const point = { x: 70, y: 200 };
    expect(linkLineOf(picking, point, VIEW, bars, DD, 'FS')).toMatchObject({
      from: { x: 50, y: 30 },
      to: point,
      target: null,
    });
    expect(linkLineOf(picking, point, VIEW, bars, DD, 'SS')?.from.x).toBe(0);
  });
  it('snaps to the end it would join on the bar under the pointer', () => {
    const over = { x: 120, y: 90 };
    expect(linkLineOf(picking, over, VIEW, bars, DD, 'FS')?.to.x).toBe(100);
    expect(linkLineOf(picking, over, VIEW, bars, DD, 'FF')?.to.x).toBe(150);
  });
  it('offers no target over the bar it came from, and nothing when no pick is open', () => {
    expect(linkLineOf(picking, { x: 20, y: 30 }, VIEW, bars, DD, 'FS')?.target).toBeNull();
    expect(linkLineOf({ kind: 'idle' }, { x: 20, y: 30 }, VIEW, bars, DD, 'FS')).toBeNull();
  });
});

describe('hitTestLink', () => {
  const lines = new Map([
    [
      { id: 'near' },
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 50 },
      ],
    ],
    [
      { id: 'far' },
      [
        { x: 0, y: 8 },
        { x: 100, y: 8 },
      ],
    ],
  ]);
  it('takes the nearest line within reach, along any of its segments', () => {
    expect(hitTestLink(lines, { x: 50, y: 2 })).toBe('near');
    expect(hitTestLink(lines, { x: 50, y: 7 })).toBe('far');
    expect(hitTestLink(lines, { x: 103, y: 30 })).toBe('near');
  });
  it('misses past its reach and past its ends', () => {
    expect(hitTestLink(lines, { x: 50, y: 30 })).toBeNull();
    expect(hitTestLink(lines, { x: -20, y: 0 })).toBeNull();
  });
});

describe('edgeScrollSpeed', () => {
  it('is still away from the edges, and faster the nearer it gets', () => {
    expect(edgeScrollSpeed(500, 1000)).toBe(0);
    const near = edgeScrollSpeed(990, 1000);
    expect(near).toBeLessThan(0);
    expect(edgeScrollSpeed(999, 1000)).toBeLessThan(near);
    expect(edgeScrollSpeed(5, 1000)).toBeGreaterThan(0);
  });
  it('never scrolls a diagram too small to have a middle', () => {
    expect(edgeScrollSpeed(5, 100)).toBe(0);
  });
});
