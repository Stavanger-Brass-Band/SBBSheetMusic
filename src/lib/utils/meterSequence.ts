/**
 * A passage of changing time signatures, for the Taktskifter tool: bar after
 * bar, each in its own meter — 3/8, 3/16, 2/8, … — played at one tempo.
 *
 * Pure, like `rhythm.ts`, so the unit tests reach it directly. Each bar is
 * turned into an ordinary `Rhythm` for the player (`barRhythm`), so the click
 * model and the scheduler are the ones the other tools already use.
 */

import {
  barSeconds,
  clampTempo,
  MAX_TEMPO,
  MIN_TEMPO,
  type Meter,
  type Rhythm,
} from "./rhythm";

export interface MeterSequence {
  bars: Meter[];
  /**
   * Quarter notes per minute: ♩ = 152. One reference for the whole passage, as
   * the part prints it; each bar then clicks in its own note value at that
   * speed, so a 3/16 bar is half as long as a 3/8 one, as it is on the page.
   * Always the quarter — a passage that is felt in eighths is set up by
   * beating its time signatures in eighths (`beatUnits`), not by changing
   * what the tempo counts.
   */
  tempo: number;
  /** Start over from the first bar after the last one. */
  loop: boolean;
  /** Click only beat 1 of each bar — for fast passages, where every note
      would be a buzz rather than a pulse. */
  downbeatsOnly: boolean;
  /**
   * The note value a time signature is beaten in, where it isn't its own: a
   * 3/4 among 4/8s beaten in eighths is `{ "3/4": 8 }`. Per time signature
   * rather than per bar, so every 3/4 in the passage follows, new ones too.
   */
  beatUnits: Partial<Record<string, number>>;
}

/** The note values a sequence's bars can be counted in. */
export const SEQUENCE_UNITS: readonly number[] = [2, 4, 8, 16];
export const MAX_BEATS_PER_BAR = 15;
/** A passage, not a whole piece: enough for any section worth drilling. */
export const MAX_SEQUENCE_BARS = 200;

/**
 * The time signatures offered as one-tap buttons. The ones a passage of
 * changing meters is usually made of, plus whatever the sequence already uses
 * (see `meterChoices`).
 */
const COMMON_METERS: readonly Meter[] = [
  { beats: 2, unit: 4 },
  { beats: 3, unit: 4 },
  { beats: 4, unit: 4 },
  { beats: 2, unit: 8 },
  { beats: 3, unit: 8 },
  { beats: 5, unit: 8 },
  { beats: 6, unit: 8 },
  { beats: 7, unit: 8 },
  { beats: 3, unit: 16 },
  { beats: 5, unit: 16 },
];

export const DEFAULT_SEQUENCE: MeterSequence = {
  bars: [],
  tempo: 100,
  loop: true,
  downbeatsOnly: false,
  beatUnits: {},
};

export function isSameMeter(a: Meter, b: Meter): boolean {
  return a.beats === b.beats && a.unit === b.unit;
}

/** A time signature from its written form, "3/16", or `null` if it isn't one. */
export function parseMeter(text: string): Meter | null {
  const match = /^(\d{1,2})\/(\d{1,2})$/.exec(text.trim());
  if (!match) return null;
  const beats = Number(match[1]);
  const unit = Number(match[2]);
  if (beats < 1 || beats > MAX_BEATS_PER_BAR) return null;
  if (!SEQUENCE_UNITS.includes(unit)) return null;
  return { beats, unit };
}

/** The time signature as it is written, "3/4": also its key in `beatUnits`. */
export function meterText(meter: Meter): string {
  return `${meter.beats}/${meter.unit}`;
}

/**
 * The note values a bar can be beaten in: those that divide it into a whole
 * number of beats. 3/4 can be beaten in quarters, eighths or sixteenths, but
 * not in halves (1½ of them); 3/16 only in sixteenths.
 */
export function beatUnitsFor(meter: Meter): number[] {
  return SEQUENCE_UNITS.filter((unit) =>
    Number.isInteger((meter.beats * unit) / meter.unit),
  );
}

/** The note value this sequence beats a bar of `meter` in. */
export function beatUnitOf(meter: Meter, sequence: MeterSequence): number {
  const chosen = sequence.beatUnits[meterText(meter)];
  return chosen !== undefined && beatUnitsFor(meter).includes(chosen)
    ? chosen
    : meter.unit;
}

/** The note value the passage's tempo counts: ♩. */
const TEMPO_UNIT = 4;

/**
 * One bar of the sequence as the player plays it: counted in the note value it
 * is beaten in — its own, unless the sequence says otherwise — at the tempo
 * converted from the passage's reference. At ♩ = 152 a 3/16 bar clicks
 * sixteenths at 608 a minute, the same speed as the quarters in smaller notes;
 * a 3/4 beaten in eighths clicks six even eighths, like the 4/8s around it.
 */
export function barRhythm(meter: Meter, sequence: MeterSequence): Rhythm {
  const beatUnit = beatUnitOf(meter, sequence);
  return {
    meter: { beats: (meter.beats * beatUnit) / meter.unit, unit: beatUnit },
    // Every note of the bar is a beat here, 6/8 included: a passage clicks
    // each bar in its own note value (or the one `beatUnits` names).
    notesPerBeat: 1,
    tempo: (sequence.tempo * beatUnit) / TEMPO_UNIT,
    subdivision: 1,
    tuplet: null,
  };
}

/** How long one run through the passage takes, in seconds. */
export function sequenceSeconds(sequence: MeterSequence): number {
  return sequence.bars.reduce(
    (total, meter) => total + barSeconds(barRhythm(meter, sequence)),
    0,
  );
}

/** A bar's length in sixteenths: what its tile's width is drawn from. */
export function barLengthInSixteenths(meter: Meter): number {
  return (meter.beats * 16) / meter.unit;
}

/**
 * The time signatures to offer as buttons: the common ones and any the
 * sequence already uses, in score order — by note value, then by beats.
 */
export function meterChoices(bars: readonly Meter[]): Meter[] {
  const choices: Meter[] = [...COMMON_METERS];
  for (const meter of bars) {
    if (!choices.some((choice) => isSameMeter(choice, meter))) {
      choices.push(meter);
    }
  }
  return choices.sort((a, b) => a.unit - b.unit || a.beats - b.beats);
}

/**
 * The bars as a link writes them: comma-separated, with a run of the same
 * meter folded to `3/8*4` so a long passage stays a link someone will paste.
 */
export function barsParam(bars: readonly Meter[]): string {
  const runs: { meter: Meter; count: number }[] = [];
  for (const meter of bars) {
    const last = runs.at(-1);
    if (last && isSameMeter(last.meter, meter)) last.count++;
    else runs.push({ meter, count: 1 });
  }
  return runs
    .map(({ meter, count }) =>
      count > 1 ? `${meterText(meter)}*${count}` : meterText(meter),
    )
    .join(",");
}

/**
 * The bars a link names, the inverse of `barsParam`. Written by hand as often
 * as copied, so an entry that isn't a bar is skipped rather than throwing the
 * rest away, and the whole is capped at `MAX_SEQUENCE_BARS`.
 */
export function readBarsParam(value: string | null): Meter[] {
  const bars: Meter[] = [];
  for (const entry of (value ?? "").split(",")) {
    const [meterPart, countPart] = entry.split("*");
    const meter = parseMeter(meterPart ?? "");
    if (!meter) continue;
    const count = countPart === undefined ? 1 : Number(countPart);
    if (!Number.isInteger(count) || count < 1) continue;
    for (let i = 0; i < count && bars.length < MAX_SEQUENCE_BARS; i++) {
      bars.push(meter);
    }
  }
  return bars;
}

function parseInteger(
  value: string | null,
  minimum: number,
  maximum: number,
): number | null {
  if (value === null || !/^\d+$/.test(value)) return null;
  const number = Number(value);
  return number >= minimum && number <= maximum ? number : null;
}

/**
 * The beat units a link names — `3/4:8,6/8:4` — keeping only pairs where the
 * note value divides that time signature evenly.
 */
function readBeatUnitsParam(value: string | null): Record<string, number> {
  const beatUnits: Record<string, number> = {};
  for (const entry of (value ?? "").split(",")) {
    const [meterPart, unitPart] = entry.split(":");
    const meter = parseMeter(meterPart ?? "");
    const unit = Number(unitPart);
    if (meter && beatUnitsFor(meter).includes(unit) && unit !== meter.unit) {
      beatUnits[meterText(meter)] = unit;
    }
  }
  return beatUnits;
}

/**
 * The `beat=` value for a sequence: only the time signatures it has bars of
 * and beats in another note value than their own, so a setting for a meter
 * since taken out doesn't travel in the link.
 */
function beatUnitsParam(sequence: MeterSequence): string {
  const used = new Map(sequence.bars.map((meter) => [meterText(meter), meter]));
  return [...used.values()]
    .filter((meter) => beatUnitOf(meter, sequence) !== meter.unit)
    .map((meter) => `${meterText(meter)}:${beatUnitOf(meter, sequence)}`)
    .join(",");
}

/**
 * The sequence a practice link describes, field by field over the defaults —
 * a bad field falls back alone, as with the other tools' links.
 */
export function readSequenceParams(params: URLSearchParams): MeterSequence {
  return {
    bars: readBarsParam(params.get("bars")),
    tempo:
      parseInteger(params.get("bpm"), MIN_TEMPO, MAX_TEMPO) ??
      DEFAULT_SEQUENCE.tempo,
    loop: params.get("loop") !== "0",
    downbeatsOnly: params.get("ones") === "1",
    beatUnits: readBeatUnitsParam(params.get("beat")),
  };
}

/**
 * The URL query pairs for a sequence, the inverse of `readSequenceParams`.
 * Settings left at their default are left out, so the link carries the
 * passage and little else.
 */
export function sequenceParams(sequence: MeterSequence): string[] {
  const params = [`bpm=${clampTempo(sequence.tempo)}`];
  if (sequence.bars.length) params.push(`bars=${barsParam(sequence.bars)}`);
  if (!sequence.loop) params.push("loop=0");
  if (sequence.downbeatsOnly) params.push("ones=1");
  const beat = beatUnitsParam(sequence);
  if (beat) params.push(`beat=${beat}`);
  return params;
}
