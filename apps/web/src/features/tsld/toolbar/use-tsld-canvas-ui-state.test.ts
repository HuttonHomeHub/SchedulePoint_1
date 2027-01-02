import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { DEFAULT_VIEW_TOGGLES } from '../render/view-toggles';

import { swimlanesShown, useTsldCanvasUiState } from './use-tsld-canvas-ui-state';

/**
 * The canvas UI state feeds the `<Toolbar>`'s resolve → partition → measure → ResizeObserver cycle,
 * so its object identity must be **stable across unrelated re-renders** — otherwise every parent
 * re-render (an activity-panel drag, the 15s pen poll) needlessly churns the toolbar (perf review,
 * ADR-0031). These guard that: same values → same reference; a real change → a new reference.
 */
describe('useTsldCanvasUiState', () => {
  it('returns a stable reference when nothing changed', () => {
    const { result, rerender } = renderHook(() => useTsldCanvasUiState());
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });

  it('returns a new reference only when a value actually changes', () => {
    const { result } = renderHook(() => useTsldCanvasUiState());
    const before = result.current;
    act(() => result.current.toggleView('labels'));
    expect(result.current).not.toBe(before);
    // Stable again once the value settles.
    const after = result.current;
    renderHook(() => useTsldCanvasUiState()); // unrelated render elsewhere
    expect(result.current).toBe(after);
  });

  it('drives the lens view state (filter query / attrs / colour mode / baseline overlay)', () => {
    const { result } = renderHook(() => useTsldCanvasUiState());
    // Every lens is inert at its default EXCEPT `compareOverlay`, which went default-on 2026-09-08
    // (ADR-0127 D8b) once the paint cost was measured at zero. It still draws nothing until a
    // revision pair is chosen, so the exception costs a planner who never compares nothing at all.
    expect(result.current.lensState).toEqual({
      searchCursorId: null,
      compareOverlay: true,
      filterQuery: '',
      filterAttrs: new Set(),
      colourMode: 'criticality',
      baselineOverlay: false,
      // Default OFF, unlike its `compareOverlay` neighbour. That one draws nothing until a pair is
      // chosen, so its default is nearly free; this one draws the moment it is switched on for any
      // levelled plan, so it is a real choice about the resting picture (M-E-T4).
      levelledOverlay: false,
      swimlanesOverride: null,
    });

    act(() => result.current.setFilterQuery('concrete'));
    expect(result.current.lensState.filterQuery).toBe('concrete');

    act(() => result.current.toggleFilterAttr('critical'));
    expect(result.current.lensState.filterAttrs.has('critical')).toBe(true);
    act(() => result.current.toggleFilterAttr('critical'));
    expect(result.current.lensState.filterAttrs.has('critical')).toBe(false);

    act(() => result.current.setColourMode('totalFloat'));
    expect(result.current.lensState.colourMode).toBe('totalFloat');

    act(() => result.current.toggleBaselineOverlay());
    expect(result.current.lensState.baselineOverlay).toBe(true);
  });

  it('drives the canvas nav view state (isolate / conflict cursor / snap / select signal)', () => {
    const { result } = renderHook(() => useTsldCanvasUiState());
    // Defaults are the "no nav active" identity.
    expect(result.current.navState).toEqual({
      isolateActive: false,
      isolateMode: 'full',
      conflictCursorId: null,
      selectSignal: null,
    });

    // Toggling isolate flips only `isolateActive`.
    act(() => result.current.toggleIsolate());
    expect(result.current.navState.isolateActive).toBe(true);
    act(() => result.current.toggleIsolate());
    expect(result.current.navState.isolateActive).toBe(false);

    // Picking a mode ARMS isolate on (a pick always means "isolate now"), mirroring setCreateType.
    act(() => result.current.setIsolateMode('driving'));
    expect(result.current.navState.isolateMode).toBe('driving');
    expect(result.current.navState.isolateActive).toBe(true);

    // The conflict cursor is remembered verbatim.
    act(() => result.current.setConflictCursorId('a1'));
    expect(result.current.navState.conflictCursorId).toBe('a1');

    // Each select request bumps a monotonic nonce so a repeat jump to the same id still fires.
    // `focusListbox` defaults true — the Next-conflict cycle's behaviour, and every pre-existing
    // caller's, so the search cycle has to ask for false rather than the other way round.
    act(() => result.current.requestSelectActivity('a2'));
    const first = result.current.navState.selectSignal;
    expect(first).toEqual({ id: 'a2', nonce: 1, focusListbox: true });
    act(() => result.current.requestSelectActivity('a2'));
    expect(result.current.navState.selectSignal).toEqual({
      id: 'a2',
      nonce: 2,
      focusListbox: true,
    });
    // The search cycle opts out: the planner is still typing, so focus must not leave the field.
    act(() => result.current.requestSelectActivity('a3', { focusListbox: false }));
    expect(result.current.navState.selectSignal).toEqual({
      id: 'a3',
      nonce: 3,
      focusListbox: false,
    });
  });

  it('editing the query or an attribute resets the find cursor', () => {
    // A cursor into a match set the planner has just changed is not a position: the next Enter would
    // land somewhere neither of them chose. Both setters clear it, unconditionally.
    const { result } = renderHook(() => useTsldCanvasUiState());
    expect(result.current.lensState.searchCursorId).toBeNull();

    act(() => result.current.setSearchCursorId('a1'));
    expect(result.current.lensState.searchCursorId).toBe('a1');
    act(() => result.current.setFilterQuery('pil'));
    expect(result.current.lensState.searchCursorId).toBeNull();

    act(() => result.current.setSearchCursorId('a2'));
    act(() => result.current.toggleFilterAttr('critical'));
    expect(result.current.lensState.searchCursorId).toBeNull();
  });

  it('the edit mode is single-valued, so the LOE / Link / Add tools are mutually exclusive', () => {
    // A single `mode` enum backs all four tools (Stage D): arming one always leaves any other, so the
    // toolbar-context's `isLoeSpanning` / `isLinking` / `isAddingActivity` (all `mode === …`) can never
    // be true together — the mutual-exclusion invariant the Add-menu + endpoint-pick rely on.
    const { result } = renderHook(() => useTsldCanvasUiState());
    expect(result.current.mode).toBe('select'); // default

    act(() => result.current.setMode('link'));
    expect(result.current.mode).toBe('link');

    act(() => result.current.setMode('loe'));
    expect(result.current.mode).toBe('loe'); // arming LOE left link mode

    act(() => result.current.setMode('add-activity'));
    expect(result.current.mode).toBe('add-activity'); // arming Add left LOE mode

    act(() => result.current.setMode('select'));
    expect(result.current.mode).toBe('select');
  });

  // `docs/TECH_DEBT.md` #422: a cached-plan switch keeps the workspace (and this hook) mounted, so a
  // view toggle set in plan A used to be silently still set in plan B. View toggles are per plan.
  it('resets the view toggles when the plan changes', () => {
    const { result, rerender } = renderHook(({ planId }) => useTsldCanvasUiState(planId), {
      initialProps: { planId: 'plan-a' },
    });
    const defaults = result.current.viewToggles;
    act(() => result.current.toggleView('labels'));
    expect(result.current.viewToggles.labels).toBe(!defaults.labels);

    rerender({ planId: 'plan-b' });
    expect(result.current.viewToggles).toEqual(defaults);
  });

  it('keeps the view toggles across a re-render of the same plan', () => {
    const { result, rerender } = renderHook(({ planId }) => useTsldCanvasUiState(planId), {
      initialProps: { planId: 'plan-a' },
    });
    const defaults = result.current.viewToggles;
    act(() => result.current.toggleView('labels'));
    rerender({ planId: 'plan-a' });
    expect(result.current.viewToggles.labels).toBe(!defaults.labels);
  });

  // `docs/TECH_DEBT.md` #424: the rest of the hook's state is split by the product owner's decision
  // of 2026-09-30 — plan-specific state resets on a plan change, personal preferences are kept.
  beforeEach(() => localStorage.clear());
  const renderOnPlanA = () =>
    renderHook(({ planId }) => useTsldCanvasUiState(planId), {
      initialProps: { planId: 'plan-a' },
    });

  /** Put every plan-specific and every preference field off its default, in plan A. */
  const dirty = (result: ReturnType<typeof renderOnPlanA>['result']): void => {
    act(() => {
      result.current.toggleBaselineOverlay();
      result.current.toggleLevelledOverlay();
      result.current.toggleIsolate();
      result.current.setConflictCursorId('act-2');
      result.current.requestSelectActivity('act-3');
      result.current.setLoeStartId('act-4');
      result.current.setMode('link');
      result.current.setFilterQuery('crane');
      result.current.toggleFilterAttr('critical');
      result.current.setColourMode('totalFloat');
      result.current.toggleCompareOverlay();
    });
    // After the filter setters, which clear the find cursor.
    act(() => result.current.setSearchCursorId('act-1'));
  };

  it('resets the plan-specific state when the plan changes', () => {
    const { result, rerender } = renderOnPlanA();
    dirty(result);
    expect(result.current.lensState.baselineOverlay).toBe(true);

    rerender({ planId: 'plan-b' });

    const { lensState, navState } = result.current;
    expect(lensState.baselineOverlay).toBe(false);
    expect(lensState.levelledOverlay).toBe(false);
    expect(lensState.searchCursorId).toBeNull();
    expect(navState.isolateActive).toBe(false);
    expect(navState.conflictCursorId).toBeNull();
    expect(navState.selectSignal).toBeNull();
    expect(result.current.loeStartId).toBeNull();
    expect(result.current.mode).toBe('select');
  });

  it('keeps the personal preferences when the plan changes', () => {
    const { result, rerender } = renderOnPlanA();
    dirty(result);

    rerender({ planId: 'plan-b' });

    const { lensState } = result.current;
    expect(lensState.filterQuery).toBe('crane');
    expect(lensState.filterAttrs).toEqual(new Set(['critical']));
    expect(lensState.colourMode).toBe('totalFloat');
    expect(lensState.compareOverlay).toBe(false);
  });

  it('resets nothing on a re-render of the same plan', () => {
    const { result, rerender } = renderOnPlanA();
    dirty(result);
    const before = result.current;

    rerender({ planId: 'plan-a' });

    expect(result.current).toBe(before);
    expect(result.current.mode).toBe('link');
    expect(result.current.loeStartId).toBe('act-4');
    expect(result.current.lensState.baselineOverlay).toBe(true);
    expect(result.current.navState.isolateActive).toBe(true);
  });
});

describe('a plan comes back as it was left (app review area 4)', () => {
  beforeEach(() => localStorage.clear());

  const open = (planId: string) => renderHook(() => useTsldCanvasUiState(planId)).result;

  it('keeps the colours, the switches and the overlays of each plan', () => {
    const first = open('plan-a');
    act(() => {
      first.current.toggleView('wbsBand');
      first.current.setColourMode('totalFloat');
      first.current.toggleBaselineOverlay();
      first.current.setSwimlanesOverride(false);
    });
    const again = open('plan-a').current;
    expect(again.viewToggles.wbsBand).toBe(true);
    expect(again.lensState.colourMode).toBe('totalFloat');
    expect(again.lensState.baselineOverlay).toBe(true);
    expect(again.lensState.swimlanesOverride).toBe(false);
    // And only that plan's.
    expect(open('plan-b').current.lensState.colourMode).toBe('criticality');
  });

  it('never opens a plan with the late-start overlay on, which pauses editing', () => {
    const first = open('plan-a');
    act(() => first.current.toggleView('lateOverlay'));
    expect(open('plan-a').current.viewToggles.lateOverlay).toBe(false);
  });

  it('keeps the place, and drops it once the data date has moved', () => {
    const view = { pxPerDay: 12, originX: -340, originY: -600 };
    open('plan-a').current.viewMemory?.remember(view, '2026-01-01');
    const memory = open('plan-a').current.viewMemory;
    expect(memory?.restore('2026-01-01')).toMatchObject(view);
    expect(memory?.restore('2026-02-01')).toBeNull();
  });

  it('opens at the defaults when what is stored is not a view', () => {
    localStorage.setItem(
      'schedulepoint-tsld-plan-views',
      JSON.stringify({
        'plan-a': { toggles: { labels: 'yes' }, colourMode: 'plaid', viewport: { pxPerDay: 0 } },
      }),
    );
    const { viewToggles, lensState, viewMemory } = open('plan-a').current;
    expect(viewToggles).toEqual(DEFAULT_VIEW_TOGGLES);
    expect(lensState.colourMode).toBe('criticality');
    expect(viewMemory?.restore('2026-01-01')).toBeNull();
    localStorage.setItem('schedulepoint-tsld-plan-views', 'not json');
    expect(open('plan-a').current.viewToggles).toEqual(DEFAULT_VIEW_TOGGLES);
  });
});

/** The Swimlanes lens state (swimlanes ui-architecture C11). */
describe('swimlanes shown', () => {
  it('follows the plan until the planner chooses: override ?? (source !== NONE)', () => {
    expect(swimlanesShown(null, 'NONE')).toBe(false);
    expect(swimlanesShown(null, 'MANUAL')).toBe(true);
    // A WBS plan is divided from the moment it is set up, like a hand-made one (M3).
    expect(swimlanesShown(null, 'WBS')).toBe(true);
    expect(swimlanesShown(false, 'WBS')).toBe(false);
    expect(swimlanesShown(false, 'MANUAL')).toBe(false);
    expect(swimlanesShown(true, 'NONE')).toBe(true);
  });

  it('keeps the planner’s choice across a re-render, and drops it on a plan switch', () => {
    const { result, rerender } = renderHook(({ planId }) => useTsldCanvasUiState(planId), {
      initialProps: { planId: 'plan-a' },
    });
    expect(result.current.lensState.swimlanesOverride).toBeNull();
    act(() => result.current.setSwimlanesOverride(false));
    expect(result.current.lensState.swimlanesOverride).toBe(false);

    rerender({ planId: 'plan-a' });
    expect(result.current.lensState.swimlanesOverride).toBe(false);

    rerender({ planId: 'plan-b' });
    expect(result.current.lensState.swimlanesOverride).toBeNull();
  });
});
