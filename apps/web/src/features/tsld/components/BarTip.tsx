/** What pointing at a bar says: its whole name, then what a planner would open it to find out. */
export interface BarTipContent {
  name: string;
  lines: readonly string[];
}

const TIP_WIDTH_PX = 288;

/**
 * The label beside a bar the pointer rests on (app review area 4, finding 4): names are cut to a letter or
 * two at the zoom a large plan opens at, and the only way to read one was to click it. Above the bar where
 * there is room, and never in the pointer's way. Hidden from assistive technology, whose route is the list
 * beside the diagram: each row there already says all of this and more.
 */
export function BarTip({
  content,
  x,
  top,
  bottom,
}: {
  content: BarTipContent;
  x: number;
  top: number;
  bottom: number;
}): React.ReactElement {
  const above = top > 150;
  return (
    <div
      aria-hidden="true"
      data-testid="tsld-bar-tip"
      className="border-border bg-popover text-popover-foreground pointer-events-none absolute z-20 max-w-72 rounded-md border px-3 py-2 text-sm shadow-md"
      style={{
        left: `clamp(8px, ${String(Math.round(x - TIP_WIDTH_PX / 2))}px, max(8px, calc(100% - ${String(TIP_WIDTH_PX + 8)}px)))`,
        ...(above
          ? { bottom: `calc(100% - ${String(Math.round(top - 8))}px)` }
          : { top: Math.round(bottom + 24) }),
      }}
    >
      <p className="break-words">{content.name}</p>
      {content.lines.map((line) => (
        <p key={line} className="text-muted-foreground">
          {line}
        </p>
      ))}
    </div>
  );
}
