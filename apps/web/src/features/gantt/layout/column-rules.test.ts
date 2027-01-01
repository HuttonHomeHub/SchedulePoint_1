import { describe, expect, it } from 'vitest';

import { columnRules } from './column-rules';

describe('columnRules', () => {
  it('puts a line at the right edge of each column but the last', () => {
    const rules = columnRules([80, 200, 60]);
    expect(rules.backgroundPosition).toBe('79px 0, 279px 0');
    expect(String(rules.backgroundImage).match(/linear-gradient/g)).toHaveLength(2);
  });

  it('draws nothing where there is nothing to separate', () => {
    expect(columnRules([])).toEqual({});
    expect(columnRules([80])).toEqual({});
  });
});
