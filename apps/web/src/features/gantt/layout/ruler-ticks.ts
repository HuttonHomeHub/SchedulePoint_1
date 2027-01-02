import { addCalendarDays, daysBetween } from '@/features/tsld/render/render-model';

/** Below this many pixels per day a per-day tick is unreadable, so only months are labelled. */
export const DAY_TICK_MIN_PX = 14;

export interface RulerTick {
  /** Offset from the chart's left edge, in pixels. */
  x: number;
  /** Month label; empty for a day tick and for a month line the zoom leaves unlabelled. */
  label: string;
  /** A month boundary — a full-height line, labelled only when there is room. Otherwise a short day tick. */
  major: boolean;
}

/**
 * The least pixel distance between two month labels' left edges at the default text size, and the
 * pitch the printed document always uses (paper does not scale with the reader's text setting). The
 * widest label is "Sept 2027" (en-GB spells September with four letters): measured at 49.6 px at
 * the `text-micro` size (10 px), plus a gap of about 14 px so neighbours read as two words rather
 * than one string (the labels' common `left-1` inset cancels in a left-to-left pitch). The chosen step is judged on
 * an average month, and a 59-day pair is 3% shorter than that, which the gap absorbs.
 *
 * **This is only right at 16 px text.** `text-micro` is in `rem`, so at 200 % text the same label
 * is 99.1 px wide, and a 65.5 px pitch overprinted three of four neighbours at 1024 x 600
 * (`docs/specs/pre-1-0-batch-2/m5-measurement.md`, #501). The on-screen ruler therefore measures
 * its widest label and passes the result as `minLabelPitchPx`; this constant is that argument's
 * default.
 */
export const MONTH_LABEL_MIN_PITCH_PX = 64;

/** Average days in a Gregorian month and year — the labelling step is a zoom decision, not a date. */
const AVG_MONTH_DAYS = 30.44;
const AVG_YEAR_DAYS = 365.25;

/** Candidate label steps, smallest first: every N months, then every k-th January. */
const MONTH_STEPS = [1, 2, 3, 6, 12] as const;
const YEAR_STEPS = [1, 2, 5, 10] as const;

const MONTH_FORMAT = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

/**
 * Which month starts earn a label at this zoom: every `months`-th calendar month, or, past a year,
 * every `years`-th January. Aligned to the calendar (Jan/Apr/Jul/Oct for a quarter) rather than
 * counted from the first visible month, so labels stay put while the chart scrolls.
 */
function labelStep(pxPerDay: number, minLabelPitchPx: number): { months: number; years: number } {
  for (const months of MONTH_STEPS) {
    if (months * AVG_MONTH_DAYS * pxPerDay >= minLabelPitchPx) {
      return { months, years: 1 };
    }
  }
  // Even a yearly label collides: thin the Januaries, and accept the last step if nothing fits.
  const years =
    YEAR_STEPS.find((k) => k * AVG_YEAR_DAYS * pxPerDay >= minLabelPitchPx) ??
    YEAR_STEPS[YEAR_STEPS.length - 1]!;
  return { months: 12, years };
}

/**
 * Where the ticks go on a Gantt time axis: a line at every month boundary, a label on as many of
 * them as fit (see {@link MONTH_LABEL_MIN_PITCH_PX}), and day boundaries once they are far enough
 * apart to read. Labelling every month at any zoom overprinted the names into one string once a
 * plan of a year or more was fitted to the window.
 *
 * Pure, and shared by the on-screen ruler and the print document — the two surfaces style ticks
 * differently (paper is forced light, the screen is theme-aware) but they must agree on *where a
 * month starts*. Two implementations of that is how two views end up disagreeing about a date.
 *
 * Iteration is bounded by the rendered width, not by the plan's duration, so a ten-year programme
 * costs the same as a ten-week one — the horizontal extent is what is drawn.
 *
 * `minLabelPitchPx` is the least distance between two labels' left edges. The on-screen ruler
 * passes its measured widest label plus a gap so text scaling thins labels; the print document
 * passes nothing, because its type does not scale.
 */
export function buildRulerTicks(
  anchorIso: string,
  widthPx: number,
  pxPerDay: number,
  minLabelPitchPx: number = MONTH_LABEL_MIN_PITCH_PX,
): RulerTick[] {
  if (widthPx <= 0 || pxPerDay <= 0) return [];

  const totalDays = Math.ceil(widthPx / pxPerDay);
  const showDays = pxPerDay >= DAY_TICK_MIN_PX;
  const step = labelStep(pxPerDay, minLabelPitchPx);
  const ticks: RulerTick[] = [];
  let firstMonthIso: string | null = null;
  let firstMonthTick: RulerTick | null = null;
  let anyLabel = false;

  for (let day = 0; day <= totalDays; day += 1) {
    const iso = addCalendarDays(anchorIso, day);
    const isMonthStart = iso.endsWith('-01');
    if (isMonthStart) {
      const year = Number(iso.slice(0, 4));
      const monthIndex = Number(iso.slice(5, 7)) - 1;
      const labelled = monthIndex % step.months === 0 && year % step.years === 0;
      const tick: RulerTick = {
        x: daysBetween(anchorIso, iso) * pxPerDay,
        label: labelled ? MONTH_FORMAT.format(new Date(`${iso}T00:00:00Z`)) : '',
        major: true,
      };
      if (labelled) anyLabel = true;
      if (firstMonthTick === null) {
        firstMonthTick = tick;
        firstMonthIso = iso;
      }
      ticks.push(tick);
    } else if (showDays) {
      ticks.push({ x: day * pxPerDay, label: '', major: false });
    }
  }

  // A coarse step can land on no labelled month in view (a year-long range at a half-year step with
  // no January or July in it), leaving a ruler of bare lines. One label cannot overprint anything,
  // so the first month start in view carries it.
  if (!anyLabel && firstMonthTick !== null && firstMonthIso !== null) {
    firstMonthTick.label = MONTH_FORMAT.format(new Date(`${firstMonthIso}T00:00:00Z`));
  }

  return ticks;
}

/**
 * The name of the month the chart opens part-way through, where there is room for it before the first
 * month line: a plan that starts on the 4th had its first month named nowhere. `null` when there is not.
 */
export function leadingMonthLabel(
  anchorIso: string,
  widthPx: number,
  ticks: readonly RulerTick[],
  minLabelPitchPx: number = MONTH_LABEL_MIN_PITCH_PX,
): string | null {
  const firstName = ticks.find((tick) => tick.label !== '');
  if (anchorIso.endsWith('-01') || (firstName?.x ?? widthPx) < minLabelPitchPx) return null;
  return MONTH_FORMAT.format(new Date(`${anchorIso}T00:00:00Z`));
}

/**
 * One label per month of a year, so a caller can measure the widest the locale produces rather
 * than assuming English's "Sept". The year's digits are the same width in every month.
 */
export function monthLabelSamples(): string[] {
  return Array.from({ length: 12 }, (_, month) =>
    MONTH_FORMAT.format(new Date(Date.UTC(2027, month, 1))),
  );
}

/** The least pixel distance between two week labels ("28") at the default text size. */
export const WEEK_LABEL_MIN_PITCH_PX = 24;

/** Below this many pixels a week, its line is closer to its neighbours than the bars are tall. */
export const WEEK_LINE_MIN_PX = 14;

export interface WeekTick {
  /** Offset of the Monday from the chart's left edge, in pixels. */
  x: number;
  /** Day of the month, zero-padded; empty where only the line is drawn. */
  label: string;
}

/**
 * Where the weeks go: a line on every Monday, with its day of the month on every one, or on every
 * second one when they are closer together. Nothing at all once a week is under
 * {@link WEEK_LINE_MIN_PX}: at that zoom the months are the scale.
 *
 * Alternate labels are counted from a fixed Monday rather than from the first one in view, so they
 * do not swap over when the plan's first date moves.
 */
export function buildWeekTicks(
  anchorIso: string,
  widthPx: number,
  pxPerDay: number,
  minLabelPitchPx: number = WEEK_LABEL_MIN_PITCH_PX,
): WeekTick[] {
  const weekPx = pxPerDay * 7;
  if (widthPx <= 0 || pxPerDay <= 0 || weekPx < WEEK_LINE_MIN_PX) return [];
  const step = weekPx >= minLabelPitchPx ? 1 : weekPx * 2 >= minLabelPitchPx ? 2 : 0;
  // 1970-01-05 was a Monday.
  const sinceMonday = daysBetween('1970-01-05', anchorIso);
  const firstOffset = ((-sinceMonday % 7) + 7) % 7;
  const ticks: WeekTick[] = [];
  for (let day = firstOffset; day * pxPerDay <= widthPx; day += 7) {
    const week = Math.round((sinceMonday + day) / 7);
    ticks.push({
      x: day * pxPerDay,
      label: step !== 0 && week % step === 0 ? addCalendarDays(anchorIso, day).slice(8, 10) : '',
    });
  }
  return ticks;
}
