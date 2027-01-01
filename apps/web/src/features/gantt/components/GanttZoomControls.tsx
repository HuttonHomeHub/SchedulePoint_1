import { Fullscreen, Minus, Plus } from 'lucide-react';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { useTooltip } from '@/components/ui/tooltip';

export interface GanttZoom {
  stepZoom: (factor: number) => void;
  fit: () => void;
  /** The whole plan is on screen, so there is no further out to go. */
  fitted: boolean;
}

/**
 * Zoom out, Zoom in and Fit to plan, in the chart's own corner: the place and the order the diagram
 * keeps its own, so switching view does not move them. `View` carries the same three commands.
 */
export function GanttZoomControls({ stepZoom, fit, fitted }: GanttZoom): React.ReactElement {
  return (
    <div
      role="group"
      aria-label="Gantt zoom"
      className="border-border bg-canvas absolute right-6 bottom-6 z-30 flex gap-1 rounded-md border p-1 shadow-sm"
    >
      <ZoomButton
        label="Zoom out"
        shaded={fitted ? 'The whole plan is already showing' : undefined}
        onPress={() => stepZoom(0.5)}
      >
        <Minus aria-hidden="true" className="size-4" />
      </ZoomButton>
      <ZoomButton label="Zoom in" onPress={() => stepZoom(2)}>
        <Plus aria-hidden="true" className="size-4" />
      </ZoomButton>
      <ZoomButton label="Fit to plan" onPress={fit}>
        <Fullscreen aria-hidden="true" className="size-4" />
      </ZoomButton>
    </div>
  );
}

function ZoomButton({
  label,
  shaded,
  onPress,
  children,
}: {
  label: string;
  /** Why the button does nothing now. It keeps its focus and its reason (ADR-0082). */
  shaded?: string | undefined;
  onPress: () => void;
  children: React.ReactNode;
}): React.ReactElement {
  const { triggerProps, tooltip } = useTooltip(
    shaded === undefined
      ? { content: label, purpose: 'name-echo' }
      : { content: shaded, purpose: 'reason-echo' },
  );
  const reasonId = useId();
  return (
    <>
      <Button
        {...triggerProps}
        type="button"
        variant="ghost"
        size="sm"
        className="w-(--control-h-sm) shrink-0 px-0"
        aria-label={label}
        aria-disabled={shaded !== undefined || undefined}
        aria-describedby={shaded === undefined ? undefined : reasonId}
        onClick={() => {
          if (shaded === undefined) onPress();
        }}
      >
        {children}
      </Button>
      {shaded === undefined ? null : (
        <span id={reasonId} className="sr-only">
          {shaded}
        </span>
      )}
      {tooltip}
    </>
  );
}
