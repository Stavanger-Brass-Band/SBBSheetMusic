import { describe, expect, it } from "vitest";
import {
  addTap,
  barSeconds,
  clickKey,
  clicksInBar,
  currentClickIndex,
  DEFAULT_METRONOME,
  DEFAULT_TUPLET_TRAINER,
  MAX_TUPLET_NOTES,
  MIN_TUPLET_NOTES,
  readRhythmParams,
  rhythmParams,
  hasSameClicks,
  mutedClicksParam,
  readMutedClicks,
  subdivisionName,
  subdivisionNoteKey,
  subdivisionOffsets,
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

describe("subdivisionOffsets", () => {
  it("draws every note of the subdivided bar, the beats included", () => {
    expect(
      subdivisionOffsets(
        rhythm({ meter: { beats: 2, unit: 4 }, subdivision: 2 }),
      ),
    ).toEqual([0, 0.25, 0.5, 0.75]);
  });

  it("is the beats alone when the bar isn't subdivided", () => {
    expect(subdivisionOffsets(rhythm({ meter: fourFour }))).toEqual([
      0, 0.25, 0.5, 0.75,
    ]);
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

describe("subdivisionNoteKey", () => {
  it("gives a note on the beat to the beat's own click", () => {
    expect(subdivisionNoteKey(0, 2)).toBe(clickKey("pulse", 0));
    expect(subdivisionNoteKey(4, 2)).toBe(clickKey("pulse", 2));
  });

  it("numbers the notes between the beats as the subdivision clicks", () => {
    // Åttendelstrioler: two clicks between each pair of beats.
    expect(subdivisionNoteKey(1, 3)).toBe(clickKey("subdivision", 0));
    expect(subdivisionNoteKey(2, 3)).toBe(clickKey("subdivision", 1));
    expect(subdivisionNoteKey(4, 3)).toBe(clickKey("subdivision", 2));
  });

  it("matches the clicks the bar is built from", () => {
    const sixEight: Rhythm = rhythm({
      meter: { beats: 6, unit: 8 },
      subdivision: 4,
    });
    const keys = new Set(
      clicksInBar(sixEight).map((click) => clickKey(click.layer, click.index)),
    );
    for (let note = 0; note < 24; note++) {
      expect(keys.has(subdivisionNoteKey(note, 4))).toBe(true);
    }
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
    expect(tupletSpans(threeFour)).toEqual([1, 3]);
    expect(tupletSpans(fourFour)).toEqual([1, 2, 4]);
    expect(tupletSpans({ beats: 7, unit: 8 })).toEqual([1, 7]);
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
  it("names a quarter-note beat's subdivisions as notes", () => {
    expect(subdivisionName(4, 1)).toBe("fjerdedeler");
    expect(subdivisionName(4, 2)).toBe("åttendeler");
    expect(subdivisionName(4, 3)).toBe("åttendelstrioler");
    expect(subdivisionName(4, 4)).toBe("sekstendeler");
  });

  it("follows the beat's note value in other meters", () => {
    expect(subdivisionName(8, 2)).toBe("sekstendeler");
    expect(subdivisionName(8, 4)).toBe("trettitodeler");
    expect(subdivisionName(2, 3)).toBe("fjerdedelstrioler");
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
      tempo: 104,
      subdivision: 1,
      tuplet: { notes: 5, spanBeats: 3 },
    });
  });

  it("round-trips through the URL", () => {
    const original: Rhythm = {
      meter: { beats: 7, unit: 8 },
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
