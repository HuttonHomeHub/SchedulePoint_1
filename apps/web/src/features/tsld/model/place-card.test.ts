import { describe, expect, it } from 'vitest';

import { rectsIntersect } from '../render/render-model';

import { placeCardClearOf } from './place-card';

const card = { w: 320, h: 250 };
const area = { w: 1000, h: 560 };
const at = (x: number, y: number) => ({ x, y, w: 80, h: 6 });

describe('placeCardClearOf', () => {
  it.each([
    ['in the middle', [at(300, 100), at(450, 160)]],
    ['near the bottom', [at(300, 480), at(450, 540)]],
    ['at the left edge', [at(0, 200), at(60, 260)]],
    ['spread down the diagram', [at(100, 30), at(200, 530)]],
  ])('covers neither bar, %s', (_name, bars) => {
    const place = placeCardClearOf(bars, card, area);
    for (const bar of bars) expect(rectsIntersect({ ...place, ...card }, bar)).toBe(false);
    expect(place.x).toBeGreaterThanOrEqual(0);
    expect(place.y + card.h).toBeLessThanOrEqual(area.h);
  });
  it('still lands on the diagram when nothing it joins is in sight', () => {
    const place = placeCardClearOf([at(-500, 100)], card, area);
    expect(place).toEqual({ x: 340, y: 155 });
  });
});
