/**
 * The timing model behind the practice tools (Øving): what a bar of a given
 * rhythm sounds like, as plain data.
 *
 * Kept pure and apart from the audio engine (`$lib/audio/clickPlayer.svelte.ts`)
 * so the part that has to be right — where every click falls — is reached
 * directly by the unit tests, without an `AudioContext`. The engine only turns
 * these offsets into sound at the right moment.
 *
 * Offsets are fractions of the bar (0 ≤ offset < 1) rather than seconds: the
 * same list then drives both the scheduler (times `barSeconds`) and the
 * timeline on screen (times its width), and a tempo change touches neither.
 */

/** A time signature as written: `beats` per bar of the `unit` note value. */
export interface Meter {
  beats: number;
  unit: number;
}

/**
 * The time signatures offered. A short list rather than free input: it covers
 * what a brass band plays, and a link carrying anything else falls back to the
 * default instead of producing a bar nobody can read.
 */
export const METERS: readonly Meter[] = [
  { beats: 2, unit: 4 },
  { beats: 3, unit: 4 },
  { beats: 4, unit: 4 },
  { beats: 5, unit: 4 },
  { beats: 6, unit: 4 },
  { beats: 2, unit: 2 },
  { beats: 3, unit: 2 },
  { beats: 3, unit: 8 },
  { beats: 5, unit: 8 },
  { beats: 6, unit: 8 },
  { beats: 7, unit: 8 },
  { beats: 9, unit: 8 },
  { beats: 12, unit: 8 },
];

export function meterLabel(meter: Meter): string {
  return `${meter.beats}/${meter.unit}`;
}

/**
 * Notes played evenly across `spanBeats` of the bar's beats — 5 quarters over a
 * 3/4 bar is `{ notes: 5, spanBeats: 3 }`. The written note value doesn't
 * appear: 7 eighths and 7 quarters in the same span fall in the same places,
 * and only where they fall is being practised.
 *
 * A span shorter than the bar repeats across it, so a triplet over one beat of
 * 4/4 is four triplets. That is why `spanBeats` must divide the bar's beats.
 */
export interface Tuplet {
  notes: number;
  spanBeats: number;
}

export interface Rhythm {
  meter: Meter;
  /** Beats per minute, counted in the meter's `unit`. */
  tempo: number;
  /** Clicks per beat on the pulse: 1 is the beats alone. */
  subdivision: number;
  /** The tuplet laid over the pulse, or `null` for a plain metronome. */
  tuplet: Tuplet | null;
}

/**
 * The layers a bar is built from. The pulse is the beats the conductor gives;
 * the subdivision fills in between them; the tuplet is the rhythm being learnt.
 * Each has its own sound, so the ear can tell them apart where they coincide.
 */
export type ClickLayer = "pulse" | "subdivision" | "tuplet";

export interface Click {
  /** Where in the bar the click falls, as a fraction of it. */
  offset: number;
  layer: ClickLayer;
  /** Its place among its layer's clicks in the bar, from 0 — what a mute names. */
  index: number;
  /** The first beat of the bar, or the first note of a tuplet group. */
  accent: boolean;
}

/**
 * One click of the bar, by layer and place: what is muted when a single beat
 * or note is tapped. A string so a set of them compares by value.
 */
export type ClickKey = `${ClickLayer}:${number}`;

export function clickKey(layer: ClickLayer, index: number): ClickKey {
  return `${layer}:${index}`;
}

export const MIN_TEMPO = 30;
export const MAX_TEMPO = 300;
export const MAX_SUBDIVISION = 4;
export const MIN_TUPLET_NOTES = 2;
export const MAX_TUPLET_NOTES = 9;

export function clampTempo(tempo: number): number {
  return Math.min(MAX_TEMPO, Math.max(MIN_TEMPO, Math.round(tempo)));
}

/** How long one bar lasts at the rhythm's tempo. */
export function barSeconds(rhythm: Rhythm): number {
  return (rhythm.meter.beats * 60) / rhythm.tempo;
}

/**
 * Every click in one bar, in the order they sound. Clicks that coincide on
 * different layers (beat 1 and the tuplet's first note) are both kept: each
 * layer can be muted on its own, and a muted layer must not take the other's
 * click with it.
 */
export function clicksInBar(rhythm: Rhythm): Click[] {
  const { beats } = rhythm.meter;
  const clicks: Click[] = [];

  let subdivisionIndex = 0;
  for (let beat = 0; beat < beats; beat++) {
    clicks.push({
      offset: beat / beats,
      layer: "pulse",
      index: beat,
      accent: beat === 0,
    });
    for (let step = 1; step < rhythm.subdivision; step++) {
      clicks.push({
        offset: (beat + step / rhythm.subdivision) / beats,
        layer: "subdivision",
        index: subdivisionIndex++,
        accent: false,
      });
    }
  }

  if (rhythm.tuplet) {
    const { notes, spanBeats } = rhythm.tuplet;
    let tupletIndex = 0;
    for (let groupStart = 0; groupStart < beats; groupStart += spanBeats) {
      for (let note = 0; note < notes; note++) {
        clicks.push({
          offset: (groupStart + (note * spanBeats) / notes) / beats,
          layer: "tuplet",
          index: tupletIndex++,
          accent: note === 0,
        });
      }
    }
  }

  // Stable, so coinciding clicks keep the pulse-first order they were built in.
  return clicks.sort((a, b) => a.offset - b.offset);
}

/**
 * Every note of the subdivided bar, the ones on the beat included, as offsets —
 * what the metronome's underdeling lane draws. Unlike the clicks, which leave
 * the on-beat notes to the pulse, this is the whole written rhythm: four
 * åttendeler in 2/4 are four notes, not two clicks between two beats.
 */
export function subdivisionOffsets(rhythm: Rhythm): number[] {
  const count = rhythm.meter.beats * rhythm.subdivision;
  return Array.from({ length: count }, (_, note) => note / count);
}

/**
 * The click that sounds a note of the underdeling lane. A note on the beat is
 * the beat's own click, so muting it there mutes that beat — the same sound,
 * whichever lane it was tapped in.
 */
export function subdivisionNoteKey(
  note: number,
  subdivision: number,
): ClickKey {
  const beat = Math.floor(note / subdivision);
  const step = note % subdivision;
  return step === 0
    ? clickKey("pulse", beat)
    : clickKey("subdivision", beat * (subdivision - 1) + step - 1);
}

/**
 * Whether two rhythms have the same clicks in the same places, tempo aside. A
 * single muted note is named by its place, so a change that moves the places
 * has to let go of the mutes rather than silence some other note.
 */
export function hasSameClicks(a: Rhythm, b: Rhythm): boolean {
  return (
    a.meter.beats === b.meter.beats &&
    a.meter.unit === b.meter.unit &&
    a.subdivision === b.subdivision &&
    a.tuplet?.notes === b.tuplet?.notes &&
    a.tuplet?.spanBeats === b.tuplet?.spanBeats
  );
}

/**
 * The spans a tuplet can be laid over in this meter: every count of beats that
 * divides the bar, so the group repeats a whole number of times.
 */
export function tupletSpans(meter: Meter): number[] {
  const spans: number[] = [];
  for (let span = 1; span <= meter.beats; span++) {
    if (meter.beats % span === 0) spans.push(span);
  }
  return spans;
}

const TUPLET_NAMES: Record<number, string> = {
  2: "duol",
  3: "triol",
  4: "kvartol",
  5: "kvintol",
  6: "sekstol",
  7: "septol",
  8: "oktol",
  9: "nonol",
};

/** The Norwegian name for a tuplet of this many notes, where it has one. */
export function tupletName(notes: number): string {
  return TUPLET_NAMES[notes] ?? `${notes}-ol`;
}

/**
 * The click of `layer` that is sounding at `fraction` of the bar — the last one
 * at or before it — as an index into that layer's clicks, or -1 before the
 * first. What the timeline lights up.
 */
export function currentClickIndex(
  clicks: readonly Click[],
  layer: ClickLayer,
  fraction: number,
): number {
  let current = -1;
  let index = 0;
  for (const click of clicks) {
    if (click.layer !== layer) continue;
    if (click.offset > fraction) break;
    current = index;
    index++;
  }
  return current;
}

/**
 * A phrase with one syllable per note of a tuplet, to say along with it: a
 * kvintol is "Det er van-ske-lig", spoken evenly across the beats. Saying it is
 * how a tuplet is usually learnt — the syllables come out evenly without being
 * counted — so the timeline writes each syllable under its note.
 *
 * Each syllable is written as it should appear under its note: a trailing
 * hyphen marks one that runs on into the next within a word. Only kvintoler
 * and septoler have one; the shorter tuplets are easy to feel without.
 */
const TUPLET_PHRASES: Record<number, string[]> = {
  5: ["Det", "er", "van-", "ske-", "lig"],
  7: ["Det", "er", "vel-", "dig", "van-", "ske-", "lig"],
};

/** The phrase for a tuplet of this many notes, or none. */
export function tupletPhrase(notes: number): string[] {
  return TUPLET_PHRASES[notes] ?? [];
}

/**
 * The plural Norwegian name of each note value, by its denominator, straight
 * and as triplets.
 */
const NOTE_VALUE_NAMES: Record<number, { straight: string; triplet: string }> =
  {
    2: { straight: "halvnoter", triplet: "halvnotetrioler" },
    4: { straight: "fjerdedeler", triplet: "fjerdedelstrioler" },
    8: { straight: "åttendeler", triplet: "åttendelstrioler" },
    16: { straight: "sekstendeler", triplet: "sekstendelstrioler" },
    32: { straight: "trettitodeler", triplet: "trettitodelstrioler" },
  };

/**
 * What the metronome's clicks are, written as notes: in 4/4, two per beat are
 * åttendeler and three are åttendelstrioler; in 6/8 the same counts are
 * sekstendeler and sekstendelstrioler. A musician reads note values, not counts.
 */
export function subdivisionName(unit: number, subdivision: number): string {
  // Three to a beat is a triplet on the value two to a beat would be.
  const denominator = unit * (subdivision === 3 ? 2 : subdivision);
  const names = NOTE_VALUE_NAMES[denominator];
  if (!names) return `${subdivision} per slag`;
  return subdivision === 3 ? names.triplet : names.straight;
}

/** A pause this long between taps starts a new count. */
const TAP_RESET_MS = 2000;
/** Intervals averaged: enough to smooth a shaky tap, few enough to follow a change. */
const TAPS_AVERAGED = 4;

/**
 * The taps that still count after one at `now` (milliseconds): the run since the
 * last long pause, capped to what `tempoFromTaps` averages.
 */
export function addTap(taps: readonly number[], now: number): number[] {
  const last = taps.at(-1);
  const run = last !== undefined && now - last < TAP_RESET_MS ? [...taps] : [];
  run.push(now);
  return run.slice(-(TAPS_AVERAGED + 1));
}

/** The tempo a run of taps describes, or `null` until there are two. */
export function tempoFromTaps(taps: readonly number[]): number | null {
  if (taps.length < 2) return null;
  const averageInterval = (taps.at(-1)! - taps[0]) / (taps.length - 1);
  return clampTempo(60_000 / averageInterval);
}

/** The settings a tool starts from when its link names none. */
export const DEFAULT_METRONOME: Rhythm = {
  meter: { beats: 4, unit: 4 },
  tempo: 100,
  subdivision: 1,
  tuplet: null,
};

export const DEFAULT_TUPLET_TRAINER: Rhythm = {
  meter: { beats: 3, unit: 4 },
  tempo: 80,
  subdivision: 1,
  tuplet: { notes: 5, spanBeats: 3 },
};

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
 * The rhythm a practice link describes, field by field over `defaults`. A link
 * is something a conductor writes by hand or pastes into a message, so every
 * field is checked on its own and a bad one falls back alone rather than
 * throwing the rest away.
 *
 * Whether there is a tuplet at all comes from `defaults`, not the link: it is
 * the tool's choice (the metronome has none), so a metronome link with `tuplet`
 * in it is simply not read for it.
 */
export function readRhythmParams(
  params: URLSearchParams,
  defaults: Rhythm,
): Rhythm {
  const meterParam = params.get("meter");
  const meter =
    METERS.find((candidate) => meterLabel(candidate) === meterParam) ??
    defaults.meter;
  const tempo =
    parseInteger(params.get("bpm"), MIN_TEMPO, MAX_TEMPO) ?? defaults.tempo;
  // The subdivision is the metronome's alone: the trainer's pulse is the beats
  // and nothing between them, or the tuplet would have to be heard through it.
  const subdivision = defaults.tuplet
    ? defaults.subdivision
    : (parseInteger(params.get("sub"), 1, MAX_SUBDIVISION) ??
      defaults.subdivision);

  let tuplet: Tuplet | null = null;
  if (defaults.tuplet) {
    const notes =
      parseInteger(params.get("tuplet"), MIN_TUPLET_NOTES, MAX_TUPLET_NOTES) ??
      defaults.tuplet.notes;
    const spans = tupletSpans(meter);
    const requestedSpan = parseInteger(params.get("span"), 1, meter.beats);
    // A span that doesn't divide this meter — or a link that names no span —
    // takes the whole bar, which is what a tuplet over the bar means.
    const spanBeats =
      requestedSpan !== null && spans.includes(requestedSpan)
        ? requestedSpan
        : meter.beats;
    tuplet = { notes, spanBeats };
  }

  return { meter, tempo, subdivision, tuplet };
}

/**
 * The URL query pairs for a rhythm, the inverse of `readRhythmParams`. Each
 * value is already safe in a query string (digits and one `/`, which needs no
 * escaping there), so they are joined as they are.
 */
export function rhythmParams(rhythm: Rhythm): string[] {
  const params = [`meter=${meterLabel(rhythm.meter)}`, `bpm=${rhythm.tempo}`];
  if (rhythm.subdivision > 1) params.push(`sub=${rhythm.subdivision}`);
  if (rhythm.tuplet) {
    params.push(
      `tuplet=${rhythm.tuplet.notes}`,
      `span=${rhythm.tuplet.spanBeats}`,
    );
  }
  return params;
}

/**
 * The letter each lane goes by in a link's `mute` parameter. Short because the
 * link is pasted into messages: `mute=p2,t3` is beat 2 and the tuplet's third
 * note.
 */
const MUTE_LETTERS: Record<ClickLayer, string> = {
  pulse: "p",
  subdivision: "s",
  tuplet: "t",
};
const LAYER_ORDER: readonly ClickLayer[] = ["pulse", "subdivision", "tuplet"];

/** A click key back into its lane and place. */
function parseClickKey(key: ClickKey): { layer: ClickLayer; index: number } {
  const layer = LAYER_ORDER.find((candidate) =>
    key.startsWith(`${candidate}:`),
  )!;
  return { layer, index: Number(key.slice(layer.length + 1)) };
}

/**
 * The `mute=` query pair for a set of muted clicks, numbered from 1 as the
 * screen numbers them, or `null` when nothing is muted. Sorted, so the same
 * mutes always make the same link.
 */
export function mutedClicksParam(keys: Iterable<ClickKey>): string | null {
  const tokens = [...keys]
    .map(parseClickKey)
    .sort(
      (a, b) =>
        LAYER_ORDER.indexOf(a.layer) - LAYER_ORDER.indexOf(b.layer) ||
        a.index - b.index,
    )
    .map(({ layer, index }) => `${MUTE_LETTERS[layer]}${index + 1}`);
  return tokens.length ? `mute=${tokens.join(",")}` : null;
}

/**
 * The muted clicks a link names, the inverse of `mutedClicksParam`. Only clicks
 * the link's own rhythm has are kept: a mute is a place in the bar, and a
 * hand-edited `t9` on a kvintol names no note.
 */
export function readMutedClicks(
  params: URLSearchParams,
  rhythm: Rhythm,
): ClickKey[] {
  const existing = new Set(
    clicksInBar(rhythm).map((click) => clickKey(click.layer, click.index)),
  );
  const muted = new Set<ClickKey>();
  for (const token of (params.get("mute") ?? "").split(",")) {
    const match = /^([pst])(\d+)$/.exec(token.trim());
    const layer = LAYER_ORDER.find(
      (candidate) => MUTE_LETTERS[candidate] === match?.[1],
    );
    if (!match || !layer) continue;
    const key = clickKey(layer, Number(match[2]) - 1);
    if (existing.has(key)) muted.add(key);
  }
  return [...muted];
}

/**
 * A meter change that keeps the tuplet playable: a span the new bar can't divide
 * becomes the whole bar.
 */
export function withMeter(rhythm: Rhythm, meter: Meter): Rhythm {
  if (!rhythm.tuplet || tupletSpans(meter).includes(rhythm.tuplet.spanBeats)) {
    return { ...rhythm, meter };
  }
  return {
    ...rhythm,
    meter,
    tuplet: { ...rhythm.tuplet, spanBeats: meter.beats },
  };
}
