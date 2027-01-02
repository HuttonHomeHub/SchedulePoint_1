import { useLayoutEffect, useMemo, useRef, useState } from 'react';

import {
  buildRulerTicks,
  buildWeekTicks,
  leadingMonthLabel,
  MONTH_LABEL_MIN_PITCH_PX,
  monthLabelSamples,
  WEEK_LABEL_MIN_PITCH_PX,
} from '../layout/ruler-ticks';

import { layoutSize } from '@/components/layout/workspace/workspace-scale';
import { cn } from '@/lib/utils';

/**
 * Height of the ruler band, in pixels. Fixed, so a reader's own line-height override (WCAG 1.4.12)
 * can push a label's box past the row; nothing clips it, because no ancestor hides overflow.
 */
export const RULER_HEIGHT = 40;

/**
 * What separates one label's right edge from the next label's left edge, so neighbours read as two
 * words rather than one string. The labels' common `left-1` inset cancels in a left-to-left pitch,
 * so the pitch is the measured width plus this gap alone. At the default size it is the 14 px
 * {@link MONTH_LABEL_MIN_PITCH_PX} carries over a 49.6 px label.
 */
const LABEL_GAP_PX = 14;

const MONTH_LABEL_SAMPLES = monthLabelSamples();

/**
 * The two rows of labels share a band of fixed height, so once the reader's text is much larger than
 * the default they would overprint. The months stay; the weeks keep their lines and lose their numbers.
 */
const WEEK_LABEL_MAX_MONTH_PITCH_PX = MONTH_LABEL_MIN_PITCH_PX * 1.35;

/** The month's type, on the label and on the probe that measures it. */
const MONTH_LABEL_CLASS = 'text-micro font-semibold whitespace-nowrap';

export interface GanttRulerProps {
  /** The chart's x = 0 date. */
  anchorIso: string;
  widthPx: number;
  pxPerDay: number;
  /** The data date's offset from the chart's left edge, when there is one to mark. */
  dataDateX?: number | null;
  /** Where today falls, in chart pixels, or null. */
  todayX?: number | null;
  /** The width of the table that covers the chart's left: a month's name stops there, not under it. */
  stickyLeft?: number;
}

/**
 * The time header above the bars.
 *
 * It sits inside the Gantt's single scroll container, so it scrolls **horizontally with the bars**
 * and sticks vertically — no synchronisation, the same structural trick the pinned grid column
 * uses.
 *
 * Level of detail is deliberate: at a wide zoom a tick per day is illegible noise, so day ticks
 * appear only once each has room to be read. Month lines are always present, because a bar chart
 * with no month boundaries cannot be read at all; their labels thin to every second month, quarter
 * or year as the zoom drops, so names never overprint. That decision is the shared
 * {@link buildRulerTicks}, so the printed document places months identically.
 *
 * **The label pitch is measured, not assumed** (#501): the labels are in `rem`, so at 200 % text the
 * widest is 99 px against the 64 px the default size needs. A hidden probe holds every month's label
 * in the same type; a `ResizeObserver` reads its width when the text size changes, not on every
 * render. Where there is no observer (jsdom) the default pitch stands.
 */
export function GanttRuler({
  anchorIso,
  widthPx,
  pxPerDay,
  dataDateX = null,
  todayX = null,
  stickyLeft = 0,
}: GanttRulerProps): React.ReactElement {
  const probeRef = useRef<HTMLDivElement>(null);
  const [labelPitchPx, setLabelPitchPx] = useState(MONTH_LABEL_MIN_PITCH_PX);

  useLayoutEffect(() => {
    const probe = probeRef.current;
    if (!probe || typeof ResizeObserver === 'undefined') return;
    const measure = (): void => {
      // Read before first paint (layout effect), so a 200 % correction never flashes the overprinted
      // labels. Never below the default: the constant already covers the default size, and a zero read
      // from a not-yet-laid-out probe must not lift the floor off the labels.
      setLabelPitchPx(
        Math.max(MONTH_LABEL_MIN_PITCH_PX, Math.ceil(layoutSize(probe).width) + LABEL_GAP_PX),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(probe);
    return () => observer.disconnect();
  }, []);

  const ticks = useMemo(
    () => buildRulerTicks(anchorIso, widthPx, pxPerDay, labelPitchPx),
    [anchorIso, widthPx, pxPerDay, labelPitchPx],
  );
  // A name that would run past the chart's end is left off: it would be cut, and it would make a chart
  // that fits scroll. Unless it is the only one, when a cut name is better than a bare ruler.
  const labelWidthPx = labelPitchPx - LABEL_GAP_PX;
  const labelled = ticks.filter((tick) => tick.label !== '');
  const fits = (x: number): boolean => labelled.length < 2 || x + labelWidthPx <= widthPx;
  // Each name has the whole of its stretch to sit in, and stays in view while any of it is: zoomed in,
  // the month's first day is off the left and the days below had no month at all.
  const leading = pxPerDay > 0 ? leadingMonthLabel(anchorIso, widthPx, ticks, labelPitchPx) : null;
  const names = [
    ...(leading === null ? [] : [{ x: 0, label: leading }]),
    ...labelled.filter((tick) => fits(tick.x)),
  ].map((name, i, all) => ({ ...name, width: (all[i + 1]?.x ?? widthPx) - name.x }));
  // The week labels thin with the reader's text size by the same measurement the months use.
  const weeks = useMemo(
    () =>
      buildWeekTicks(
        anchorIso,
        widthPx,
        pxPerDay,
        (WEEK_LABEL_MIN_PITCH_PX * labelPitchPx) / MONTH_LABEL_MIN_PITCH_PX,
      ),
    [anchorIso, widthPx, pxPerDay, labelPitchPx],
  );

  return (
    <>
      <div className="relative h-full overflow-x-clip" aria-hidden="true" data-testid="gantt-ruler">
        {ticks.map((tick) => (
          <div
            key={`${tick.major ? 'm' : 'd'}-${tick.x}`}
            {...(tick.major ? { 'data-gantt-month': '' } : {})}
            className={
              tick.major
                ? // A month the zoom leaves unnamed gets a short line, or it would run through the
                  // name of the month beside it.
                  tick.label === ''
                  ? 'border-border absolute bottom-0 h-4 border-l'
                  : 'border-input absolute inset-y-0 border-l'
                : 'border-border/50 absolute bottom-0 h-2 border-l'
            }
            style={{ left: tick.x }}
          />
        ))}
        {names.map((name) => (
          <div
            key={`n-${String(name.x)}`}
            data-gantt-month-name
            className="pointer-events-none absolute top-1.5"
            style={{ left: name.x, width: name.width }}
          >
            <span
              data-gantt-month-label
              className={cn(
                'text-foreground sticky block w-fit pl-1 leading-none',
                MONTH_LABEL_CLASS,
              )}
              style={{ left: stickyLeft }}
            >
              {name.label}
            </span>
          </div>
        ))}
        {weeks.map((week) => (
          <div
            key={`w-${String(week.x)}`}
            data-gantt-week
            className="border-border absolute bottom-0 h-4 border-l"
            style={{ left: week.x }}
          >
            {week.label === '' || labelPitchPx > WEEK_LABEL_MAX_MONTH_PITCH_PX ? null : (
              <span className="text-muted-foreground text-micro pointer-events-none absolute bottom-1 left-1 leading-none">
                {week.label}
              </span>
            )}
          </div>
        ))}
        {todayX === null ? null : (
          <span
            data-gantt-today
            className="bg-destructive absolute bottom-0 h-2 w-0.5 -translate-x-1/2"
            style={{ left: todayX }}
          />
        )}
        {dataDateX === null ? null : (
          <span
            data-gantt-data-date
            className="bg-primary absolute bottom-0 size-2 -translate-x-1/2 rotate-45"
            style={{ left: dataDateX }}
          />
        )}
      </div>
      <div
        ref={probeRef}
        aria-hidden="true"
        // Absolute, so it anchors to the nearest positioned ancestor and takes no layout of its own.
        // One grid cell holds every label, so the box is as wide as the widest and one line high:
        // a stacked list would add its height to the scroll container.
        className={cn(
          'pointer-events-none invisible absolute top-0 left-0 grid [&>span]:col-start-1 [&>span]:row-start-1',
          MONTH_LABEL_CLASS,
        )}
      >
        {MONTH_LABEL_SAMPLES.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
    </>
  );
}
