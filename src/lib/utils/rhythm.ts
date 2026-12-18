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

/**
 * The metronome's time signatures: the ones that beat evenly — one to four
 * quarters, three eighths, and the compound eighths beaten in dotted quarters.
 * Uneven bars (5/8, 7/8) and passages that change between them are what
 * Taktskifter is for.
 */
export const METRONOME_METERS: readonly Meter[] = [
  { beats: 1, unit: 4 },
  { beats: 2, unit: 4 },
  { beats: 3, unit: 4 },
  { beats: 4, unit: 4 },
  { beats: 3, unit: 8 },
  { beats: 6, unit: 8 },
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
  /**
   * Notes of the meter's `unit` to a beat: 1, or 3 in a compound meter, which
   * is beaten in dotted notes — 6/8 in two dotted quarters, 12/8 in four.
   * Explicit rather than worked out wherever a beat is counted, so a passage
   * that clicks its 6/8 bars in eighths (Taktskifter) can say so.
   */
  notesPerBeat: number;
  /** Beats per minute: in 3/4 quarters, in 6/8 dotted quarters. */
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
/** The most clicks a beat can be split into: six sixteenths to a dotted beat. */
export const MAX_SUBDIVISION = 6;
export const MIN_TUPLET_NOTES = 2;
export const MAX_TUPLET_NOTES = 9;

export function clampTempo(tempo: number): number {
  return Math.min(MAX_TEMPO, Math.max(MIN_TEMPO, Math.round(tempo)));
}

/** How far a held − or + moves the tempo at a time. */
export const TEMPO_HOLD_STEP = 10;

/**
 * The next round tempo in a direction: from 87, 90 going up and 80 going
 * down. A held − or + lands on round tempos, as a metronome's dial does, so
 * the single steps that follow start from a number that's easy to count on.
 */
export function nextRoundTempo(tempo: number, direction: 1 | -1): number {
  const next =
    direction > 0
      ? Math.floor(tempo / TEMPO_HOLD_STEP) * TEMPO_HOLD_STEP + TEMPO_HOLD_STEP
      : Math.ceil(tempo / TEMPO_HOLD_STEP) * TEMPO_HOLD_STEP - TEMPO_HOLD_STEP;
  return clampTempo(next);
}

/**
 * Whether a meter is compound — beaten in dotted notes, three to a beat, as
 * every metronome and conductor does: 6/8, 9/8 and 12/8 (and their sixteenth
 * cousins). 3/8 stays simple: three beats, not one.
 */
export function isCompound(meter: Meter): boolean {
  return meter.unit >= 8 && meter.beats > 3 && meter.beats % 3 === 0;
}

/** The `notesPerBeat` a meter is beaten with when nothing says otherwise. */
export function notesPerBeatFor(meter: Meter): number {
  return isCompound(meter) ? 3 : 1;
}

/** Beats in a bar: its notes, or in a compound meter a third of them. */
export function beatsInBar(rhythm: Rhythm): number {
  return rhythm.meter.beats / rhythm.notesPerBeat;
}

/**
 * What a beat can be split into: a simple beat in two, three or four; a dotted
 * one in its three notes or their six halves — never two, which would be a
 * duplet, not a subdivision.
 */
export function subdivisionChoices(rhythm: Rhythm): number[] {
  return rhythm.notesPerBeat === 3 ? [1, 3, 6] : [1, 2, 3, 4];
}

/** How long one bar lasts at the rhythm's tempo. */
export function barSeconds(rhythm: Rhythm): number {
  return (beatsInBar(rhythm) * 60) / rhythm.tempo;
}

/**
 * Every click in one bar, in the order they sound. Clicks that coincide on
 * different layers (beat 1 and the tuplet's first note) are both kept: each
 * layer can be muted on its own, and a muted layer must not take the other's
 * click with it.
 */
export function clicksInBar(rhythm: Rhythm): Click[] {
  const beats = beatsInBar(rhythm);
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
 * Whether two rhythms have the same clicks in the same places, tempo aside. A
 * single muted note is named by its place, so a change that moves the places
 * has to let go of the mutes rather than silence some other note.
 */
export function hasSameClicks(a: Rhythm, b: Rhythm): boolean {
  return (
    a.meter.beats === b.meter.beats &&
    a.meter.unit === b.meter.unit &&
    a.notesPerBeat === b.notesPerBeat &&
    a.subdivision === b.subdivision &&
    a.tuplet?.notes === b.tuplet?.notes &&
    a.tuplet?.spanBeats === b.tuplet?.spanBeats
  );
}

/**
 * The spans a tuplet can be laid over in a bar of `beats`: every count of
 * beats that divides the bar, so the group repeats a whole number of times.
 */
export function tupletSpans(beats: number): number[] {
  const spans: number[] = [];
  for (let span = 1; span <= beats; span++) {
    if (beats % span === 0) spans.push(span);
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
 * How a lane writes its notes: the note value (`denominator`, 8 for eighths),
 * the `groups` they are beamed or bracketed in (indices into the lane's
 * notes), and the number to print over each group when it is a tuplet — 3 for
 * a triplet, 5 for a kvintol — or `null` when it isn't.
 */
export interface Notation {
  denominator: number;
  groups: number[][];
  tuplet: number | null;
  /** The notes are dotted: a compound beat, unsplit. */
  dotted: boolean;
}

/**
 * Notes beamed together within a bar of eighths or shorter, each eighth being
 * a beat: in threes where the bar divides into them (3/8, 6/8, 9/8, 12/8),
 * otherwise in pairs with a three at the end (2/8, 5/8 as 2+3, 7/8 as 2+2+3).
 */
function beatGrouping(beats: number): number[] {
  if (beats < 2) return [beats];
  if (beats % 3 === 0) return Array.from({ length: beats / 3 }, () => 3);
  const groups = Array.from({ length: Math.floor(beats / 2) }, () => 2);
  if (beats % 2 === 1) groups[groups.length - 1] = 3;
  return groups;
}

/**
 * The subdivided bar as it would be written. A beat split in two is the next
 * shorter value (quarters into eighths), in three a triplet of that value, in
 * four the value after it (sixteenths). Split notes are beamed beat by beat;
 * whole beats short enough to take a beam are beamed as `beatGrouping` says,
 * and longer ones stand alone.
 */
export function subdivisionNotation(rhythm: Rhythm): Notation {
  const { unit } = rhythm.meter;
  const beats = beatsInBar(rhythm);
  const split = rhythm.subdivision;

  // A compound beat is a dotted note, split into its three notes or their six
  // halves — beamed beat by beat, and no triplet about it.
  if (rhythm.notesPerBeat === 3) {
    return {
      denominator: split === 1 ? unit / 2 : split === 3 ? unit : unit * 2,
      groups: Array.from({ length: beats }, (_, beat) =>
        Array.from({ length: split }, (_, step) => beat * split + step),
      ),
      tuplet: null,
      dotted: split === 1,
    };
  }

  const denominator = split === 1 ? unit : split === 4 ? unit * 4 : unit * 2;

  let groups: number[][];
  if (split > 1) {
    groups = Array.from({ length: beats }, (_, beat) =>
      Array.from({ length: split }, (_, step) => beat * split + step),
    );
  } else if (denominator >= 8) {
    let next = 0;
    groups = beatGrouping(beats).map((size) =>
      Array.from({ length: size }, () => next++),
    );
  } else {
    groups = Array.from({ length: beats }, (_, beat) => [beat]);
  }
  return { denominator, groups, tuplet: split === 3 ? 3 : null, dotted: false };
}

/** The note values a tuplet can be written in, longest first. */
const WRITTEN_VALUES = [2, 4, 8, 16, 32];

/**
 * The tuplet as a score writes it. Its notes take the value whose count, taken
 * at face value, fills the span at least once and less than twice: 5 over a
 * bar of 3/4 are five quarters (5 for 3), 7 over 3/4 seven eighths (7 for 6),
 * 3 over one beat three eighths. Each group is one tuplet, beamed if its value
 * takes a beam and bracketed if not, with its number over it.
 */
export function tupletNotation(rhythm: Rhythm, tuplet: Tuplet): Notation {
  const span = (tuplet.spanBeats * rhythm.notesPerBeat) / rhythm.meter.unit;
  const denominator =
    WRITTEN_VALUES.find(
      (value) =>
        tuplet.notes / value >= span && tuplet.notes / value < span * 2,
    ) ?? rhythm.meter.unit * 2;
  const groupCount = beatsInBar(rhythm) / tuplet.spanBeats;
  const groups = Array.from({ length: groupCount }, (_, group) =>
    Array.from(
      { length: tuplet.notes },
      (_, note) => group * tuplet.notes + note,
    ),
  );
  return { denominator, groups, tuplet: tuplet.notes, dotted: false };
}

/** Beams on a note of this value: none for a quarter, one for an eighth, … */
export function beamCount(denominator: number): number {
  return Math.max(0, Math.log2(denominator) - 2);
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

/** The plural name of a note value: `noteValueName(8)` is "åttendeler". */
export function noteValueName(denominator: number): string {
  return NOTE_VALUE_NAMES[denominator]?.straight ?? `1/${denominator}-noter`;
}

/**
 * What the metronome's clicks are, written as notes: in 4/4, two per beat are
 * åttendeler and three are åttendelstrioler; in 6/8 the beat alone is
 * punkterte fjerdedeler, three to it åttendeler, six sekstendeler. A musician
 * reads note values, not counts.
 */
export function subdivisionName(rhythm: Rhythm, subdivision: number): string {
  const { unit } = rhythm.meter;
  if (rhythm.notesPerBeat === 3) {
    if (subdivision === 1) return `punkterte ${noteValueName(unit / 2)}`;
    return noteValueName(subdivision === 3 ? unit : unit * 2);
  }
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
  notesPerBeat: 1,
  tempo: 100,
  subdivision: 1,
  tuplet: null,
};

export const DEFAULT_TUPLET_TRAINER: Rhythm = {
  meter: { beats: 3, unit: 4 },
  notesPerBeat: 1,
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
  meters: readonly Meter[] = METERS,
): Rhythm {
  const meterParam = params.get("meter");
  const meter =
    meters.find((candidate) => meterLabel(candidate) === meterParam) ??
    defaults.meter;
  const notesPerBeat = notesPerBeatFor(meter);
  const beats = meter.beats / notesPerBeat;
  const tempo =
    parseInteger(params.get("bpm"), MIN_TEMPO, MAX_TEMPO) ?? defaults.tempo;
  // The subdivision is the metronome's alone: the trainer's pulse is the beats
  // and nothing between them, or the tuplet would have to be heard through it.
  // It has to be one this meter's beat can take — 6/8 has no two to a beat.
  const requestedSubdivision = defaults.tuplet
    ? null
    : parseInteger(params.get("sub"), 1, MAX_SUBDIVISION);
  const choices = subdivisionChoices({ ...defaults, meter, notesPerBeat });
  const subdivision =
    requestedSubdivision !== null && choices.includes(requestedSubdivision)
      ? requestedSubdivision
      : 1;

  let tuplet: Tuplet | null = null;
  if (defaults.tuplet) {
    const notes =
      parseInteger(params.get("tuplet"), MIN_TUPLET_NOTES, MAX_TUPLET_NOTES) ??
      defaults.tuplet.notes;
    const spans = tupletSpans(beats);
    const requestedSpan = parseInteger(params.get("span"), 1, beats);
    // A span that doesn't divide this meter — or a link that names no span —
    // takes the whole bar, which is what a tuplet over the bar means.
    const spanBeats =
      requestedSpan !== null && spans.includes(requestedSpan)
        ? requestedSpan
        : beats;
    tuplet = { notes, spanBeats };
  }

  return { meter, notesPerBeat, tempo, subdivision, tuplet };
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
 * A meter change that keeps the rhythm playable: beaten as the new meter is
 * beaten, a subdivision its beat can't take falls back to the beats alone,
 * and a tuplet span the new bar can't divide becomes the whole bar. The tempo
 * stays the number it was — now counting the new meter's beat, as on any
 * metronome.
 */
export function withMeter(rhythm: Rhythm, meter: Meter): Rhythm {
  const notesPerBeat = notesPerBeatFor(meter);
  const beats = meter.beats / notesPerBeat;
  const next: Rhythm = { ...rhythm, meter, notesPerBeat };
  if (!subdivisionChoices(next).includes(next.subdivision))
    next.subdivision = 1;
  if (next.tuplet && !tupletSpans(beats).includes(next.tuplet.spanBeats)) {
    next.tuplet = { ...next.tuplet, spanBeats: beats };
  }
  return next;
}
