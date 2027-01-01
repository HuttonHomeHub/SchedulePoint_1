import type { ActivitySummary, DependencySummary } from '@repo/types';

/**
 * The confirmation copy for deleting an activity — the ONE definition, because the same dialog is
 * raised from two places (the plan workspace's `activity-crud-dialogs` and `ActivitiesTable`) and a
 * warning that appears on only one of them is worse than none.
 *
 * Deleting a `WBS_SUMMARY` cascades to its **whole subtree** (ADR-0038), which the previous copy —
 * `Delete “X”? You can restore it later.`, identical for every activity type — did not say. A
 * planner deleting a grouping was told the reassuring half of the truth: the restore is real, but
 * it comes back with everything, and in the meantime an unknown amount of work has vanished from
 * the plan.
 *
 * The count is derived client-side from the already-loaded plan activities, so it is advisory: the
 * server is authoritative and the delete is a cascade regardless of what this said. That is why it
 * is phrased as a warning ("and the N activities below it") rather than as a promise, and why an
 * empty or still-loading list degrades to the plain sentence instead of claiming zero descendants.
 */
export function deleteActivityDescription(
  activity: Pick<ActivitySummary, 'id' | 'name' | 'type'>,
  planActivities: readonly Pick<ActivitySummary, 'id' | 'parentId'>[],
  links: readonly Pick<DependencySummary, 'predecessor' | 'successor'>[] = [],
): string {
  const name = `“${activity.name}”`;
  if (activity.type !== 'WBS_SUMMARY') {
    // Its links go with it, and a chain it stood in the middle of is left in two.
    const count = links.filter(
      (link) => link.predecessor.id === activity.id || link.successor.id === activity.id,
    ).length;
    if (count === 0) return `Delete ${name}? You can restore it later.`;
    return `Delete ${name}? Its ${count === 1 ? 'link goes' : `${String(count)} links go`} with it. You can restore them together later.`;
  }

  // The subject's own absence means the list has not arrived (or is stale) — NOT that the summary
  // is empty. Saying "it has nothing filed under it" from a list we have not got would be a
  // confident lie in the one direction that matters, so warn about the cascade without a number.
  if (!planActivities.some((a) => a.id === activity.id)) {
    return (
      `Delete the summary ${name}? Deleting a summary deletes everything filed under it. ` +
      `You can restore them together later.`
    );
  }

  const count = countDescendants(activity.id, planActivities);
  if (count === 0) {
    return `Delete the summary ${name}? It has nothing filed under it. You can restore it later.`;
  }
  const activities = count === 1 ? '1 activity' : `${count} activities`;
  return (
    `Delete the summary ${name} and the ${activities} below it? ` +
    `Deleting a summary deletes everything it contains. You can restore them together later, ` +
    `or dissolve the summary instead to remove the grouping and keep the work.`
  );
}

/**
 * The confirmation copy for **dissolving** a WBS summary — removing the grouping and keeping the
 * work.
 *
 * Written against the risk that dissolve reads as a synonym for delete. Three things have to land:
 * the work is **kept**, where it goes (the grandparent, or the top level — a planner needs to know
 * which before agreeing), and that this is **not undone by restoring**. That last point is the one
 * a user is most likely to assume wrongly, because every other destructive action in this app is
 * reversible by restore, and here only half of it is: the summary comes back, its former children
 * do not come back to it.
 *
 * Counts only DIRECT children, unlike the delete warning: dissolve moves one level, and a
 * grandchild does not move at all — it stays under its own parent, which is what goes up.
 */
export function dissolveSummaryDescription(
  summary: Pick<ActivitySummary, 'id' | 'name' | 'parentId'>,
  planActivities: readonly Pick<ActivitySummary, 'id' | 'name' | 'parentId'>[],
): string {
  const name = `“${summary.name}”`;
  const children = planActivities.filter((a) => a.parentId === summary.id);
  const parentName =
    summary.parentId === null
      ? null
      : (planActivities.find((a) => a.id === summary.parentId)?.name ?? null);
  const destination = parentName === null ? 'the top level' : `“${parentName}”`;

  if (children.length === 0) {
    return (
      `Dissolve ${name}? It has nothing filed under it, so this just removes the empty summary. ` +
      `Restoring it later brings back the summary only.`
    );
  }

  // Verb and pronoun follow the count, as the resource-group dissolve copy does: "its 1 activity
  // moves up … put that activity back", never "its 1 activity move up … put them back". Not
  // "put it back under it": two pronouns there would name two different things.
  const single = children.length === 1;
  const moved = single ? 'its 1 activity moves' : `its ${String(children.length)} activities move`;
  return (
    `Dissolve ${name}? This removes the grouping and keeps the work — ${moved} up to ` +
    `${destination}. Restoring the summary later will NOT put ${single ? 'that activity' : 'them'} back under it.`
  );
}

/**
 * Every active descendant of `rootId`, transitively. Breadth-first over the loaded rows rather than
 * a recursive walk per node, so a deep tree costs one pass; `seen` also stops a malformed cycle
 * from hanging the dialog (the server forbids one, but this is render-path code and must not
 * depend on that being true).
 */
function countDescendants(
  rootId: string,
  planActivities: readonly Pick<ActivitySummary, 'id' | 'parentId'>[],
): number {
  const childrenOf = new Map<string, string[]>();
  for (const a of planActivities) {
    if (a.parentId === null) continue;
    const siblings = childrenOf.get(a.parentId);
    if (siblings) siblings.push(a.id);
    else childrenOf.set(a.parentId, [a.id]);
  }

  const seen = new Set<string>([rootId]);
  const queue = [rootId];
  let count = 0;
  while (queue.length > 0) {
    const next = queue.pop();
    if (next === undefined) break;
    for (const child of childrenOf.get(next) ?? []) {
      if (seen.has(child)) continue;
      seen.add(child);
      count += 1;
      queue.push(child);
    }
  }
  return count;
}
