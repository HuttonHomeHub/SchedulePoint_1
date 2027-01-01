import type { ActivitySummary } from '@repo/types';
import { describe, expect, it } from 'vitest';

import { deleteActivityDescription, dissolveSummaryDescription } from './delete-activity-copy';

type Node = Pick<ActivitySummary, 'id' | 'parentId'>;
const node = (id: string, parentId: string | null = null): Node => ({ id, parentId });
const subject = (id: string, name: string, type: ActivitySummary['type']) => ({ id, name, type });

describe('deleteActivityDescription', () => {
  it('leaves a plain activity’s copy alone', () => {
    expect(deleteActivityDescription(subject('t1', 'Excavate', 'TASK'), [node('t1')])).toBe(
      'Delete “Excavate”? You can restore it later.',
    );
  });

  it('says how many links go with it', () => {
    const link = (from: string, to: string) => ({
      predecessor: { id: from, code: null, name: from },
      successor: { id: to, code: null, name: to },
    });
    const say = (links: ReturnType<typeof link>[]) =>
      deleteActivityDescription(subject('t1', 'Excavate', 'TASK'), [node('t1')], links);
    expect(say([link('t0', 't1'), link('t1', 't2'), link('t2', 't3')])).toBe(
      'Delete “Excavate”? Its 2 links go with it. You can restore them together later.',
    );
    expect(say([link('t0', 't1')])).toContain('Its link goes with it.');
    expect(say([link('t2', 't3')])).toBe('Delete “Excavate”? You can restore it later.');
  });

  // The defect this exists for: a summary got the identical sentence, so a planner deleting a
  // grouping was never told the work under it was going too.
  it('names the descendant count for a summary, and offers dissolve', () => {
    const copy = deleteActivityDescription(subject('s1', 'Substructure', 'WBS_SUMMARY'), [
      node('s1'),
      node('t1', 's1'),
      node('t2', 's1'),
    ]);
    expect(copy).toContain('2 activities below it');
    expect(copy).toContain('Deleting a summary deletes everything it contains');
    expect(copy).toContain('dissolve');
  });

  it('counts the WHOLE subtree, not just the direct children', () => {
    const copy = deleteActivityDescription(subject('s1', 'Outer', 'WBS_SUMMARY'), [
      node('s1'),
      node('s2', 's1'),
      node('t1', 's2'),
      node('t2', 's2'),
    ]);
    expect(copy).toContain('3 activities below it');
  });

  it('singularises one descendant', () => {
    const copy = deleteActivityDescription(subject('s1', 'Substructure', 'WBS_SUMMARY'), [
      node('s1'),
      node('t1', 's1'),
    ]);
    expect(copy).toContain('the 1 activity below it');
  });

  it('says so plainly when a summary is empty', () => {
    expect(
      deleteActivityDescription(subject('s1', 'Substructure', 'WBS_SUMMARY'), [node('s1')]),
    ).toBe(
      'Delete the summary “Substructure”? It has nothing filed under it. You can restore it later.',
    );
  });

  // The list is loaded asynchronously, so the dialog can open before it arrives. Claiming "nothing
  // filed under it" would be a confident lie; the empty-summary sentence is only reached when the
  // subject itself is present, which it cannot be if nothing has loaded.
  it('does not claim an empty summary while the plan is still loading', () => {
    const copy = deleteActivityDescription(subject('s1', 'Substructure', 'WBS_SUMMARY'), []);
    expect(copy).not.toContain('nothing filed under it');
  });

  it('ignores a sibling subtree', () => {
    const copy = deleteActivityDescription(subject('s1', 'A', 'WBS_SUMMARY'), [
      node('s1'),
      node('t1', 's1'),
      node('s2'),
      node('t2', 's2'),
      node('t3', 's2'),
    ]);
    expect(copy).toContain('the 1 activity below it');
  });

  // Render-path code: the server forbids a cycle, but this must not hang the dialog if one exists.
  it('terminates on a malformed cycle', () => {
    const copy = deleteActivityDescription(subject('s1', 'A', 'WBS_SUMMARY'), [
      node('s1', 's2'),
      node('s2', 's1'),
    ]);
    expect(copy).toContain('the 1 activity below it');
  });
});

describe('dissolveSummaryDescription', () => {
  const summary = (id: string, name: string, parentId: string | null = null) => ({
    id,
    name,
    parentId,
  });

  it('says the work is kept, and where it goes', () => {
    const copy = dissolveSummaryDescription(summary('s1', 'Substructure'), [
      summary('s1', 'Substructure'),
      { id: 'a', name: 'Excavate', parentId: 's1' },
      { id: 'b', name: 'Blind', parentId: 's1' },
    ]);
    expect(copy).toContain('keeps the work');
    expect(copy).toContain('its 2 activities move up to the top level');
  });

  it('names the grandparent when the summary is nested', () => {
    const copy = dissolveSummaryDescription(summary('s2', 'Inner', 's1'), [
      summary('s1', 'Superstructure'),
      summary('s2', 'Inner', 's1'),
      { id: 'a', name: 'Excavate', parentId: 's2' },
    ]);
    expect(copy).toContain('its 1 activity moves up to “Superstructure”');
  });

  // Regression for #434: a single child read "its 1 activity move up … put them back".
  it('uses the singular verb and pronoun for a one-child summary', () => {
    const copy = dissolveSummaryDescription(summary('s1', 'Substructure'), [
      summary('s1', 'Substructure'),
      { id: 'a', name: 'Excavate', parentId: 's1' },
    ]);
    expect(copy).toContain('its 1 activity moves up to the top level');
    expect(copy).toContain('will NOT put that activity back under it');
    expect(copy).not.toContain('put them back');
  });

  /**
   * The assumption most likely to be wrong: every other destructive action here is reversible by
   * restore, and this one is only half reversible — the summary returns, its former children do
   * not return to it.
   */
  it('states that restoring will NOT put the children back', () => {
    const copy = dissolveSummaryDescription(summary('s1', 'Substructure'), [
      summary('s1', 'Substructure'),
      { id: 'a', name: 'Excavate', parentId: 's1' },
    ]);
    expect(copy).toContain('will NOT put that activity back');
  });

  it('says "put them back" when there are several children', () => {
    const copy = dissolveSummaryDescription(summary('s1', 'Substructure'), [
      summary('s1', 'Substructure'),
      { id: 'a', name: 'Excavate', parentId: 's1' },
      { id: 'b', name: 'Blind', parentId: 's1' },
    ]);
    expect(copy).toContain('will NOT put them back under it');
  });

  it('says plainly when there is nothing to move', () => {
    const copy = dissolveSummaryDescription(summary('s1', 'Substructure'), [
      summary('s1', 'Substructure'),
    ]);
    expect(copy).toContain('nothing filed under it');
    expect(copy).not.toContain('move up');
  });

  // Dissolve moves ONE level: a grandchild stays under its own parent, which is what goes up.
  it('counts direct children only, not the whole subtree', () => {
    const copy = dissolveSummaryDescription(summary('s1', 'Outer'), [
      summary('s1', 'Outer'),
      summary('s2', 'Inner', 's1'),
      { id: 'a', name: 'Excavate', parentId: 's2' },
      { id: 'b', name: 'Blind', parentId: 's2' },
    ]);
    expect(copy).toContain('its 1 activity moves up');
  });
});
