import { selectionActionItems, type SelectionBarContext } from './selection-actions';

import { Menu, MenuItem } from '@/components/ui/menu';

/**
 * **An activity's actions as a menu**: the docked bar's own roster, derived and never restated, for a
 * right-click on the diagram and for a Gantt row (`GanttRowMenu`, whose notes on shading, pen gating and
 * items with no activation path are the rules followed here).
 *
 * `children` come after the shared actions, for what only the host can do.
 */
export function ActivityActionsMenu({
  context,
  anchor,
  activityName,
  onClose,
  openerRef,
  restoreFocusRef,
  children,
}: {
  /** The bar's context for this activity; null draws nothing open. */
  context: SelectionBarContext | null;
  /** The viewport point to open at, or null when closed. */
  anchor: { x: number; y: number } | null;
  activityName: string;
  onClose: () => void;
  openerRef: React.RefObject<HTMLElement | null>;
  restoreFocusRef: React.RefObject<HTMLElement | null>;
  children?: React.ReactNode;
}): React.ReactElement {
  const items =
    context === null
      ? []
      : selectionActionItems
          .filter((item) => (item.isVisible ? item.isVisible(context) : true))
          .filter((item) => item.onActivate !== undefined)
          .sort((a, b) => menuRank(a) - menuRank(b));
  return (
    <Menu
      open={anchor !== null && context !== null}
      onClose={onClose}
      anchor={anchor ?? { x: 0, y: 0 }}
      label={`Actions for ${activityName}`}
      openerRef={openerRef}
      restoreFocusRef={restoreFocusRef}
    >
      {items.map((item) => {
        if (context === null) return null;
        // The registry states pen-gating as a flag the toolbar resolves centrally; read only
        // `isEnabled` and every editing item is live for a planner who does not hold the pen.
        const penShut = item.penGated === true && !context.canEditSchedule;
        const enabled = (item.isEnabled ? item.isEnabled(context) : true) && !penShut;
        const reason = item.disabledReason?.(context) ?? null;
        return (
          <MenuItem
            key={item.id}
            disabled={!enabled}
            {...(reason === null ? {} : { disabledReason: reason })}
            // A toggle says whether it is on: Float paths is a standing panel, not a one-shot command.
            {...(item.isActive ? { checked: item.isActive(context) } : {})}
            onSelect={() => {
              onClose();
              item.onActivate?.(context);
            }}
          >
            {item.label}
          </MenuItem>
        );
      })}
      {children}
    </Menu>
  );
}

/**
 * Where an item sits in the menu: the ways in (remedy, Logic, Notes, Progress, Resources), then
 * the looking tools (Float paths, Zoom to selection) so they come before the edits they are not,
 * then the edits, and **Delete last** — a destructive item beside the one a hand reaches for
 * second-to-last is how a slip becomes a delete. The registry's array order is not this order (it
 * is declaration order, and Float paths was declared last), and a stable sort keeps ties in the
 * registry's own sequence. `order` is not consulted across groups: it ranks within one group.
 */
function menuRank(item: { id: string; group: string; order?: number }): number {
  if (item.id === 'delete') return 3;
  if (item.group === 'find') return 1;
  return (item.order ?? 0) < 3 ? 0 : 2;
}
