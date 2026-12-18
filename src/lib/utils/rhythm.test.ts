import { describe, expect, it } from "vitest";
import {
  addTap,
  barSeconds,
  beatsInBar,
  clickKey,
  clicksInBar,
  currentClickIndex,
  DEFAULT_METRONOME,
  DEFAULT_TUPLET_TRAINER,
  MAX_TUPLET_NOTES,
  MIN_TUPLET_NOTES,
  MAX_TEMPO,
  MIN_TEMPO,
  nextRoundTempo,
  readRhythmParams,
  rhythmParams,
  hasSameClicks,
  isCompound,
  METRONOME_METERS,
  subdivisionChoices,
  mutedClicksParam,
  readMutedClicks,
  subdivisionName,
  subdivisionNotation,
  tupletNotation,
  beamCount,
  tempoFromTaps,
  tupletName,
  tupletPhrase,
  tupletSpans,
  withMeter,
  type Click,
  type ClickLayer,
  type Rhythm,
} from "./rhythm";

const threeFour = { beats: 3, unit: 4 };
const fourFour = { beats: 4, unit: 4 };

function rhythm(overrides: Partial<Rhythm>): Rhythm {
  return { ...DEFAULT_METRONOME, ...overrides };
}

/** The offsets of one layer, rounded so float noise doesn't fail an equality. */
function offsetsOf(clicks: Click[], layer: ClickLayer): number[] {
  return clicks
    .filter((click) => click.layer === layer)
    .map((click) => Math.round(click.offset * 1000) / 1000);
}

describe("clicksInBar", () => {
  it("puts the beats of 3/4 at thirds of the bar, accenting the first", () => {
    const clicks = clicksInBar(rhythm({ meter: threeFour }));

    expect(offsetsOf(clicks, "pulse")).toEqual([0, 0.333, 0.667]);
    expect(clicks.map((click) => click.accent)).toEqual([true, false, false]);
  });

  it("spreads five quarters evenly over a bar of 3/4", () => {
    const clicks = clicksInBar(
      rhythm({ meter: threeFour, tuplet: { notes: 5, spanBeats: 3 } }),
    );

    expect(offsetsOf(clicks, "tuplet")).toEqual([0, 0.2, 0.4, 0.6, 0.8]);
    expect(offsetsOf(clicks, "pulse")).toEqual([0, 0.333, 0.667]);
  });

  it("spreads seven eighths evenly over a bar of 3/4", () => {
    const clicks = clicksInBar(
      rhythm({ meter: threeFour, tuplet: { notes: 7, spanBeats: 3 } }),
    );

    expect(offsetsOf(clicks, "tuplet")).toEqual([
      0, 0.143, 0.286, 0.429, 0.571, 0.714, 0.857,
    ]);
  });

  it("repeats a tuplet shorter than the bar, accenting each group", () => {
    const clicks = clicksInBar(
      rhythm({ meter: fourFour, tuplet: { notes: 3, spanBeats: 1 } }),
    );
    const tuplet = clicks.filter((click) => click.layer === "tuplet");

    expect(tuplet).toHaveLength(12);
    expect(tuplet.filter((click) => click.accent)).toHaveLength(4);
  });

  it("fills in subdivisions between the beats, never on them", () => {
    const clicks = clicksInBar(
      rhythm({ meter: { beats: 2, unit: 4 }, subdivision: 2 }),
    );

    expect(offsetsOf(clicks, "subdivision")).toEqual([0.25, 0.75]);
    expect(offsetsOf(clicks, "pulse")).toEqual([0, 0.5]);
  });

  it("keeps the clicks in the order they sound", () => {
    const offsets = clicksInBar(
      rhythm({
        meter: threeFour,
        subdivision: 2,
        tuplet: { notes: 7, spanBeats: 3 },
      }),
    ).map((click) => click.offset);

    expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
  });
});

describe("click indexes", () => {
  it("numbers each layer's clicks from 0, in the order they sound", () => {
    const clicks = clicksInBar(
      rhythm({
        meter: { beats: 2, unit: 4 },
        subdivision: 3,
        tuplet: { notes: 3, spanBeats: 1 },
      }),
    );
    const indexesOf = (layer: ClickLayer) =>
      clicks.filter((click) => click.layer === layer).map((c) => c.index);

    expect(indexesOf("pulse")).toEqual([0, 1]);
    expect(indexesOf("subdivision")).toEqual([0, 1, 2, 3]);
    expect(indexesOf("tuplet")).toEqual([0, 1, 2, 3, 4, 5]);
  });
});

describe("subdivisionNotation", () => {
  it("writes 4/4 in eighths as pairs beamed by beat", () => {
    expect(
      subdivisionNotation(rhythm({ meter: fourFour, subdivision: 2 })),
    ).toEqual({
      denominator: 8,
      tuplet: null,
      dotted: false,
      groups: [
        [0, 1],
        [2, 3],
        [4, 5],
        [6, 7],
      ],
    });
  });

  it("writes eighth triplets in threes, marked as triplets", () => {
    const notation = subdivisionNotation(
      rhythm({ meter: threeFour, subdivision: 3 }),
    );

    expect(notation.denominator).toBe(8);
    expect(notation.tuplet).toBe(3);
    expect(notation.groups).toEqual([
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
    ]);
  });

  it("writes four to a quarter as sixteenths", () => {
    expect(
      subdivisionNotation(rhythm({ meter: fourFour, subdivision: 4 }))
        .denominator,
    ).toBe(16);
  });

  it("leaves unsplit quarters standing alone", () => {
    expect(subdivisionNotation(rhythm({ meter: threeFour })).groups).toEqual([
      [0],
      [1],
      [2],
    ]);
  });

  it("beams bars of eighths the way they are written", () => {
    const groupsOf = (beats: number) =>
      subdivisionNotation(rhythm({ meter: { beats, unit: 8 } })).groups.map(
        (group) => group.length,
      );

    expect(groupsOf(6)).toEqual([3, 3]);
    expect(groupsOf(3)).toEqual([3]);
    expect(groupsOf(5)).toEqual([2, 3]);
    expect(groupsOf(7)).toEqual([2, 2, 3]);
  });

  it("writes a single eighth as one note, not none", () => {
    expect(
      subdivisionNotation(rhythm({ meter: { beats: 1, unit: 8 } })).groups,
    ).toEqual([[0]]);
  });
});

describe("tupletNotation", () => {
  it("writes 5 over a bar of 3/4 as five quarters, bracketed 5", () => {
    const kvintol = { notes: 5, spanBeats: 3 };
    const notation = tupletNotation(
      rhythm({ meter: threeFour, tuplet: kvintol }),
      kvintol,
    );

    expect(notation).toEqual({
      denominator: 4,
      groups: [[0, 1, 2, 3, 4]],
      tuplet: 5,
      dotted: false,
    });
  });

  it("writes 7 over a bar of 3/4 as seven eighths", () => {
    const septol = { notes: 7, spanBeats: 3 };

    expect(
      tupletNotation(rhythm({ meter: threeFour, tuplet: septol }), septol)
        .denominator,
    ).toBe(8);
  });

  it("writes a triplet over each beat as eighths, one group a beat", () => {
    const triol = { notes: 3, spanBeats: 1 };
    const notation = tupletNotation(
      rhythm({ meter: fourFour, tuplet: triol }),
      triol,
    );

    expect(notation.denominator).toBe(8);
    expect(notation.groups).toHaveLength(4);
    expect(notation.groups[1]).toEqual([3, 4, 5]);
  });
});

describe("beamCount", () => {
  it("gives eighths one beam and sixteenths two", () => {
    expect(beamCount(2)).toBe(0);
    expect(beamCount(4)).toBe(0);
    expect(beamCount(8)).toBe(1);
    expect(beamCount(16)).toBe(2);
    expect(beamCount(32)).toBe(3);
  });
});

describe("hasSameClicks", () => {
  it("ignores the tempo, and nothing else", () => {
    const base = rhythm({ tuplet: { notes: 5, spanBeats: 4 } });

    expect(hasSameClicks(base, { ...base, tempo: 140 })).toBe(true);
    expect(hasSameClicks(base, { ...base, subdivision: 2 })).toBe(false);
    expect(
      hasSameClicks(base, { ...base, tuplet: { notes: 7, spanBeats: 4 } }),
    ).toBe(false);
    expect(hasSameClicks(base, { ...base, meter: threeFour })).toBe(false);
  });
});

describe("barSeconds", () => {
  it("lasts three beats' worth of 3/4 at the tempo", () => {
    expect(barSeconds(rhythm({ meter: threeFour, tempo: 60 }))).toBe(3);
    expect(barSeconds(rhythm({ meter: threeFour, tempo: 120 }))).toBe(1.5);
  });
});

describe("tupletSpans", () => {
  it("offers only spans that divide the bar", () => {
    expect(tupletSpans(3)).toEqual([1, 3]);
    expect(tupletSpans(4)).toEqual([1, 2, 4]);
    expect(tupletSpans(7)).toEqual([1, 7]);
  });
});

describe("tupletName", () => {
  it("names the tuplets a band meets, and numbers the rest", () => {
    expect(tupletName(5)).toBe("kvintol");
    expect(tupletName(7)).toBe("septol");
    expect(tupletName(9)).toBe("nonol");
    expect(tupletName(11)).toBe("11-ol");
  });
});

describe("tupletPhrase", () => {
  it("has exactly one syllable per note", () => {
    for (let notes = MIN_TUPLET_NOTES; notes <= MAX_TUPLET_NOTES; notes++) {
      const phrase = tupletPhrase(notes);
      if (phrase.length) expect(phrase).toHaveLength(notes);
    }
  });

  it("says the kvintol and the septol, and nothing else", () => {
    expect(tupletPhrase(5).join(" ")).toBe("Det er van- ske- lig");
    expect(tupletPhrase(7).join(" ")).toBe("Det er vel- dig van- ske- lig");
    expect(tupletPhrase(3)).toEqual([]);
    expect(tupletPhrase(9)).toEqual([]);
  });
});

describe("subdivisionName", () => {
  const inMeter = (beats: number, unit: number) =>
    readRhythmParams(
      new URLSearchParams(`meter=${beats}/${unit}`),
      DEFAULT_METRONOME,
    );

  it("names a quarter-note beat's subdivisions as notes", () => {
    const fourFourBar = inMeter(4, 4);
    expect(subdivisionName(fourFourBar, 1)).toBe("fjerdedeler");
    expect(subdivisionName(fourFourBar, 2)).toBe("åttendeler");
    expect(subdivisionName(fourFourBar, 3)).toBe("åttendelstrioler");
    expect(subdivisionName(fourFourBar, 4)).toBe("sekstendeler");
  });

  it("follows the beat's note value in other simple meters", () => {
    expect(subdivisionName(inMeter(7, 8), 2)).toBe("sekstendeler");
    expect(subdivisionName(inMeter(7, 8), 4)).toBe("trettitodeler");
    expect(subdivisionName(inMeter(2, 2), 3)).toBe("fjerdedelstrioler");
  });

  it("names a compound beat as the dotted note it is", () => {
    const sixEightBar = inMeter(6, 8);
    expect(subdivisionName(sixEightBar, 1)).toBe("punkterte fjerdedeler");
    expect(subdivisionName(sixEightBar, 3)).toBe("åttendeler");
    expect(subdivisionName(sixEightBar, 6)).toBe("sekstendeler");
  });
});

describe("the metronome's time signatures", () => {
  it("offers the even ones, and turns an uneven link back to the default", () => {
    const read = (meter: string) =>
      readRhythmParams(
        new URLSearchParams(`meter=${meter}`),
        DEFAULT_METRONOME,
        METRONOME_METERS,
      ).meter;

    expect(read("12/8")).toEqual({ beats: 12, unit: 8 });
    expect(read("1/4")).toEqual({ beats: 1, unit: 4 });
    expect(read("7/8")).toEqual(DEFAULT_METRONOME.meter);
    expect(read("5/4")).toEqual(DEFAULT_METRONOME.meter);
  });
});

describe("compound meters", () => {
  const twelveEight = readRhythmParams(
    new URLSearchParams("meter=12/8&bpm=100"),
    DEFAULT_METRONOME,
  );

  it("beats 12/8 in four dotted quarters, the tempo counting them", () => {
    expect(twelveEight.notesPerBeat).toBe(3);
    expect(beatsInBar(twelveEight)).toBe(4);
    expect(barSeconds(twelveEight)).toBeCloseTo(2.4);
    expect(
      clicksInBar(twelveEight).filter((click) => click.layer === "pulse"),
    ).toHaveLength(4);
  });

  it("splits a dotted beat into its three eighths", () => {
    const clicks = clicksInBar({ ...twelveEight, subdivision: 3 });

    expect(clicks).toHaveLength(12);
    expect(offsetsOf(clicks, "pulse")).toEqual([0, 0.25, 0.5, 0.75]);
  });

  it("knows which meters are compound", () => {
    expect(isCompound({ beats: 6, unit: 8 })).toBe(true);
    expect(isCompound({ beats: 9, unit: 8 })).toBe(true);
    expect(isCompound({ beats: 3, unit: 8 })).toBe(false);
    expect(isCompound({ beats: 7, unit: 8 })).toBe(false);
    expect(isCompound({ beats: 3, unit: 4 })).toBe(false);
  });

  it("offers a dotted beat three or six, never two", () => {
    expect(subdivisionChoices(twelveEight)).toEqual([1, 3, 6]);
    expect(subdivisionChoices(DEFAULT_METRONOME)).toEqual([1, 2, 3, 4]);
  });

  it("drops a subdivision a link asks for that the beat can't take", () => {
    const params = new URLSearchParams("meter=6/8&sub=2");

    expect(readRhythmParams(params, DEFAULT_METRONOME).subdivision).toBe(1);
  });

  it("writes a compound beat as a dotted note, split as plain notes", () => {
    expect(subdivisionNotation(twelveEight)).toMatchObject({
      denominator: 4,
      dotted: true,
      tuplet: null,
    });
    expect(
      subdivisionNotation({ ...twelveEight, subdivision: 3 }),
    ).toMatchObject({ denominator: 8, dotted: false, tuplet: null });
  });

  it("re-beats a rhythm when the meter changes", () => {
    const eighths = { ...DEFAULT_METRONOME, subdivision: 2 };
    const changed = withMeter(eighths, { beats: 12, unit: 8 });

    expect(changed.notesPerBeat).toBe(3);
    expect(changed.subdivision).toBe(1);
    expect(withMeter(changed, fourFour).notesPerBeat).toBe(1);
  });
});

describe("currentClickIndex", () => {
  const clicks = clicksInBar(
    rhythm({ meter: threeFour, tuplet: { notes: 5, spanBeats: 3 } }),
  );

  it("names the last click of the layer at or before the position", () => {
    expect(currentClickIndex(clicks, "tuplet", 0)).toBe(0);
    expect(currentClickIndex(clicks, "tuplet", 0.39)).toBe(1);
    expect(currentClickIndex(clicks, "tuplet", 0.4)).toBe(2);
    expect(currentClickIndex(clicks, "pulse", 0.99)).toBe(2);
  });

  it("answers -1 for a layer with no clicks", () => {
    expect(currentClickIndex(clicks, "subdivision", 0.5)).toBe(-1);
  });
});

describe("tap tempo", () => {
  it("needs two taps before it has a tempo", () => {
    expect(tempoFromTaps(addTap([], 1000))).toBeNull();
  });

  it("reads half-second taps as 120", () => {
    let taps: number[] = [];
    for (const time of [0, 500, 1000, 1500]) taps = addTap(taps, time);

    expect(tempoFromTaps(taps)).toBe(120);
  });

  it("starts a new count after a long pause", () => {
    const taps = addTap(addTap([0, 500], 1000), 5000);

    expect(taps).toEqual([5000]);
  });

  it("averages only the latest taps, so it follows a change", () => {
    let taps: number[] = [];
    for (const time of [0, 1000, 2000, 2500, 3000, 3500, 4000]) {
      taps = addTap(taps, time);
    }

    expect(tempoFromTaps(taps)).toBe(120);
  });
});

describe("practice links", () => {
  it("reads the bar 88 exercise from a link", () => {
    const params = new URLSearchParams("meter=3/4&bpm=104&tuplet=5&span=3");

    expect(readRhythmParams(params, DEFAULT_TUPLET_TRAINER)).toEqual({
      meter: threeFour,
      notesPerBeat: 1,
      tempo: 104,
      subdivision: 1,
      tuplet: { notes: 5, spanBeats: 3 },
    });
  });

  it("round-trips through the URL", () => {
    const original: Rhythm = {
      meter: { beats: 7, unit: 8 },
      notesPerBeat: 1,
      tempo: 152,
      subdivision: 1,
      tuplet: { notes: 3, spanBeats: 7 },
    };
    const params = new URLSearchParams(rhythmParams(original).join("&"));

    expect(readRhythmParams(params, DEFAULT_TUPLET_TRAINER)).toEqual(original);
  });

  it("falls back field by field on a bad link", () => {
    const params = new URLSearchParams("meter=11/4&bpm=999&tuplet=5");

    expect(readRhythmParams(params, DEFAULT_TUPLET_TRAINER)).toEqual({
      ...DEFAULT_TUPLET_TRAINER,
      tuplet: { notes: 5, spanBeats: 3 },
    });
  });

  it("takes the whole bar when the span doesn't divide it", () => {
    const params = new URLSearchParams("meter=4/4&tuplet=5&span=3");

    expect(readRhythmParams(params, DEFAULT_TUPLET_TRAINER).tuplet).toEqual({
      notes: 5,
      spanBeats: 4,
    });
  });

  it("never gives the metronome a tuplet, nor the trainer a subdivision", () => {
    const params = new URLSearchParams("tuplet=5&span=3&sub=3");

    expect(readRhythmParams(params, DEFAULT_METRONOME).tuplet).toBeNull();
    expect(readRhythmParams(params, DEFAULT_METRONOME).subdivision).toBe(3);
    expect(readRhythmParams(params, DEFAULT_TUPLET_TRAINER).subdivision).toBe(
      1,
    );
  });
});

describe("muted clicks in a link", () => {
  const kvintol = rhythm({
    meter: threeFour,
    tuplet: { notes: 5, spanBeats: 3 },
  });

  it("writes beat 2 and the third note as p2,t3, in a fixed order", () => {
    expect(
      mutedClicksParam([clickKey("tuplet", 2), clickKey("pulse", 1)]),
    ).toBe("mute=p2,t3");
  });

  it("writes nothing when nothing is muted", () => {
    expect(mutedClicksParam([])).toBeNull();
  });

  it("round-trips through the URL", () => {
    const keys = [clickKey("pulse", 1), clickKey("tuplet", 2)];
    const params = new URLSearchParams(mutedClicksParam(keys)!);

    expect(readMutedClicks(params, kvintol)).toEqual(keys);
  });

  it("drops what the rhythm doesn't have, and what isn't a mute at all", () => {
    const params = new URLSearchParams("mute=p2,t9,s1,x4,p0,t2,,p2");

    expect(readMutedClicks(params, kvintol)).toEqual([
      clickKey("pulse", 1),
      clickKey("tuplet", 1),
    ]);
  });
});

describe("withMeter", () => {
  it("keeps a span the new bar can still divide", () => {
    const changed = withMeter(
      rhythm({ meter: fourFour, tuplet: { notes: 3, spanBeats: 2 } }),
      { beats: 6, unit: 8 },
    );

    expect(changed.tuplet).toEqual({ notes: 3, spanBeats: 2 });
  });

  it("widens a span the new bar can't divide to the whole bar", () => {
    const changed = withMeter(
      rhythm({ meter: fourFour, tuplet: { notes: 5, spanBeats: 2 } }),
      threeFour,
    );

    expect(changed.tuplet).toEqual({ notes: 5, spanBeats: 3 });
  });
});

describe("nextRoundTempo", () => {
  it("goes to the next round tempo, not ten past the current one", () => {
    expect(nextRoundTempo(87, 1)).toBe(90);
    expect(nextRoundTempo(87, -1)).toBe(80);
  });

  it("moves a whole step from a tempo that is already round", () => {
    expect(nextRoundTempo(90, 1)).toBe(100);
    expect(nextRoundTempo(90, -1)).toBe(80);
  });

  it("stops at the tempo range's ends", () => {
    expect(nextRoundTempo(MAX_TEMPO - 3, 1)).toBe(MAX_TEMPO);
    expect(nextRoundTempo(MAX_TEMPO, 1)).toBe(MAX_TEMPO);
    expect(nextRoundTempo(MIN_TEMPO + 3, -1)).toBe(MIN_TEMPO);
    expect(nextRoundTempo(MIN_TEMPO, -1)).toBe(MIN_TEMPO);
  });
});
