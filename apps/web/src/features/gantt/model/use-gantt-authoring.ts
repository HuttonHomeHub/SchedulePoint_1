import type { ActivitySummary, ActivityType, DependencyType } from '@repo/types';
import { useEffect, useState } from 'react';

import type { GanttCellTarget } from './cell-edit';

/** What a new row is called until the planner types over it. */
const NEW_ROW_NAME: Partial<Record<ActivityType, string>> = {
  START_MILESTONE: 'New milestone',
  FINISH_MILESTONE: 'New milestone',
};

const NOTHING_ADDED: ReadonlyMap<string, string> = new Map();

export interface GanttAuthoring {
  /** Add a row below `from` (inside it, when it is a stage), or at the top level, and open its name. */
  add: (type: ActivityType, from: ActivitySummary | undefined) => void;
  /** Rows added since the last sort, each under the row it was added from. */
  addedBelow: ReadonlyMap<string, string>;
  /** The Link tool as the table uses it, while it is armed. */
  linking: { pickedId: string | null; onPick: (activity: ActivitySummary) => void } | undefined;
  /** What the Link tool is waiting for, or why the last link was refused. Null when it is not armed. */
  linkNote: { text: string; refused: boolean } | null;
}

/**
 * **Adding and linking in the Gantt's own table** (app review area 5, findings 3 and 15).
 *
 * Both tools were the diagram's: armed from the Gantt they lit up, told the planner to click the diagram,
 * and waited for a canvas that was not there. Here Add puts in a row straight away with its name open, and
 * Link joins the two rows pressed.
 */
export function useGanttAuthoring({
  activities,
  sortKey,
  addRow,
  beginName,
  onAdded,
  link,
  linkArmed,
  linkType,
  stopLinking,
  announce,
}: {
  activities: readonly ActivitySummary[];
  /** The sort on screen: a new one puts the added rows where it says. */
  sortKey: string;
  addRow: (input: {
    type: ActivityType;
    parentId: string | null;
    name: string;
  }) => Promise<ActivitySummary>;
  beginName: (target: GanttCellTarget, seed: string) => void;
  /** Select the new row and bring it into view. */
  onAdded: (created: ActivitySummary) => void;
  link: (input: {
    predecessorId: string;
    successorId: string;
    type: DependencyType;
  }) => Promise<{ applied: boolean; conflict: string | null }>;
  linkArmed: boolean;
  linkType: DependencyType;
  stopLinking: () => void;
  announce: (message: string) => void;
}): GanttAuthoring {
  const [added, setAdded] = useState({ sortKey, below: NOTHING_ADDED });
  const [naming, setNaming] = useState<ActivitySummary | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);

  const add: GanttAuthoring['add'] = (type, from) => {
    const inside = from?.type === 'WBS_SUMMARY';
    const name = NEW_ROW_NAME[type] ?? 'New activity';
    void addRow({ type, parentId: inside ? from.id : (from?.parentId ?? null), name }).then(
      (created) => {
        if (from !== undefined && !inside) {
          setAdded((was) => ({
            sortKey,
            below: new Map(was.sortKey === sortKey ? was.below : []).set(created.id, from.id),
          }));
        }
        setNaming(created);
        onAdded(created);
      },
      (error: unknown) =>
        announce(
          `The activity could not be added. ${error instanceof Error ? error.message : ''}`.trim(),
        ),
    );
  };

  // The row is in the plan before it is in the list the table draws, and a name can be opened only on a row
  // that is there. The name is opened once: a later refetch must not open it again.
  const [named, setNamed] = useState<string | null>(null);
  const arrived = naming !== null && activities.some((a) => a.id === naming.id);
  useEffect(() => {
    if (!arrived || naming === null || named === naming.id) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follows the list, which is outside React's control
    setNamed(naming.id);
    beginName({ activityId: naming.id, key: 'name' }, naming.name);
  }, [arrived, naming, named, beginName]);

  // A tool put down forgets what it had picked up.
  const [wasArmed, setWasArmed] = useState(linkArmed);
  if (wasArmed !== linkArmed) {
    setWasArmed(linkArmed);
    setPickedId(null);
    setRefusal(null);
  }

  useEffect(() => {
    if (!linkArmed) return undefined;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // Escape in a field, a menu or a dialog is that thing's own.
      const target = event.target as HTMLElement | null;
      if (target?.closest?.('input,textarea,select,[role="menu"],[role="dialog"]')) return;
      if (pickedId === null) stopLinking();
      else setPickedId(null);
      setRefusal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [linkArmed, pickedId, stopLinking]);

  const nameOf = (id: string): string => activities.find((a) => a.id === id)?.name ?? 'It';
  const onPick = (activity: ActivitySummary): void => {
    setRefusal(null);
    if (pickedId === null) {
      setPickedId(activity.id);
      announce(`${activity.name} comes first. Now pick the one that follows.`);
      return;
    }
    setPickedId(null);
    if (pickedId === activity.id) return;
    const first = nameOf(pickedId);
    void link({ predecessorId: pickedId, successorId: activity.id, type: linkType }).then(
      (result) => {
        if (result.conflict !== null) setRefusal(result.conflict);
        announce(result.conflict ?? `${first} linked to ${activity.name}.`);
      },
      () => {
        setRefusal('That link could not be added.');
        announce('That link could not be added.');
      },
    );
  };

  return {
    add,
    addedBelow: added.sortKey === sortKey ? added.below : NOTHING_ADDED,
    linking: linkArmed ? { pickedId, onPick } : undefined,
    linkNote: !linkArmed
      ? null
      : refusal !== null
        ? { text: refusal, refused: true }
        : {
            text:
              pickedId === null
                ? 'Click the activity that comes first.'
                : `“${nameOf(pickedId)}” comes first. Click the one that follows.`,
            refused: false,
          },
  };
}
