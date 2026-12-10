import { describe, expect, it } from "vitest";
import {
  barLengthInSixteenths,
  barRhythm,
  barsParam,
  beatUnitsFor,
  DEFAULT_SEQUENCE,
  MAX_SEQUENCE_BARS,
  meterChoices,
  parseMeter,
  readBarsParam,
  readSequenceParams,
  sequenceParams,
  sequenceSeconds,
  type MeterSequence,
} from "./meterSequence";
import { barSeconds } from "./rhythm";

const threeEight = { beats: 3, unit: 8 };
const threeSixteen = { beats: 3, unit: 16 };
const twoEight = { beats: 2, unit: 8 };

const sequence = (overrides: Partial<MeterSequence>): MeterSequence => ({
  ...DEFAULT_SEQUENCE,
  ...overrides,
});

describe("parseMeter", () => {
  it("reads a written time signature", () => {
    expect(parseMeter("3/16")).toEqual(threeSixteen);
    expect(parseMeter(" 12/8 ")).toEqual({ beats: 12, unit: 8 });
  });

  it("refuses what isn't one", () => {
    expect(parseMeter("3/5")).toBeNull();
    expect(parseMeter("0/4")).toBeNull();
    expect(parseMeter("16/4")).toBeNull();
    expect(parseMeter("3-8")).toBeNull();
  });
});

describe("barRhythm", () => {
  const at152 = sequence({ tempo: 152 });

  it("counts each bar in its own note value at the passage's speed", () => {
    expect(barRhythm(threeEight, at152).tempo).toBe(304);
    expect(barRhythm(threeSixteen, at152).tempo).toBe(608);
  });

  it("makes a 3/16 bar half as long as a 3/8 bar", () => {
    expect(barSeconds(barRhythm(threeSixteen, at152))).toBeCloseTo(
      barSeconds(barRhythm(threeEight, at152)) / 2,
    );
  });
});

describe("sequenceSeconds", () => {
  it("adds up the bars at the passage's tempo", () => {
    // ♩ = 60: an eighth is half a second, a sixteenth a quarter of one.
    const passage = sequence({
      bars: [threeEight, threeSixteen, twoEight],
      tempo: 60,
    });

    expect(sequenceSeconds(passage)).toBeCloseTo(1.5 + 0.75 + 1);
  });

  it("takes no time with no bars", () => {
    expect(sequenceSeconds(DEFAULT_SEQUENCE)).toBe(0);
  });
});

describe("beating a bar in another note value", () => {
  const threeFour = { beats: 3, unit: 4 };
  const fourEight = { beats: 4, unit: 8 };
  const inEighths = sequence({
    tempo: 120,
    beatUnits: { "3/4": 8 },
  });

  it("offers only the note values that divide the bar evenly", () => {
    expect(beatUnitsFor(threeFour)).toEqual([4, 8, 16]);
    expect(beatUnitsFor(fourEight)).toEqual([2, 4, 8, 16]);
    expect(beatUnitsFor(threeSixteen)).toEqual([16]);
  });

  it("beats a 3/4 in six even eighths, like the 4/8s around it", () => {
    const rhythm = barRhythm(threeFour, inEighths);

    expect(rhythm.meter).toEqual({ beats: 6, unit: 8 });
    expect(rhythm.tempo).toBe(barRhythm(fourEight, inEighths).tempo);
  });

  it("doesn't change how long the bar is", () => {
    expect(barSeconds(barRhythm(threeFour, inEighths))).toBeCloseTo(
      barSeconds(barRhythm(threeFour, sequence({ tempo: 120 }))),
    );
  });

  it("leaves other time signatures in their own note value", () => {
    expect(barRhythm(fourEight, inEighths).meter).toEqual(fourEight);
  });

  it("ignores a note value that doesn't divide the bar", () => {
    const halves = sequence({ beatUnits: { "3/4": 2 } });

    expect(barRhythm(threeFour, halves).meter).toEqual(threeFour);
  });

  it("travels in the link, for the time signatures the passage uses", () => {
    const original = sequence({
      bars: [threeFour, fourEight, threeFour],
      beatUnits: { "3/4": 8, "6/8": 4 },
    });
    const params = new URLSearchParams(sequenceParams(original).join("&"));

    expect(params.get("beat")).toBe("3/4:8");
    expect(readSequenceParams(params).beatUnits).toEqual({ "3/4": 8 });
  });

  it("drops a beat unit in a link that doesn't divide the bar", () => {
    const params = new URLSearchParams("bars=3/4&beat=3/4:2,3/16:8,4/8:4");

    expect(readSequenceParams(params).beatUnits).toEqual({ "4/8": 4 });
  });
});

describe("barLengthInSixteenths", () => {
  it("measures bars of any note value on one scale", () => {
    expect(barLengthInSixteenths(threeEight)).toBe(6);
    expect(barLengthInSixteenths(threeSixteen)).toBe(3);
    expect(barLengthInSixteenths({ beats: 4, unit: 4 })).toBe(16);
  });
});

describe("meterChoices", () => {
  it("adds the sequence's own meters to the common ones, in score order", () => {
    const choices = meterChoices([{ beats: 11, unit: 16 }]).map(
      (meter) => `${meter.beats}/${meter.unit}`,
    );

    expect(choices).toContain("11/16");
    expect(choices.indexOf("2/4")).toBeLessThan(choices.indexOf("2/8"));
    expect(choices.indexOf("5/16")).toBeLessThan(choices.indexOf("11/16"));
  });

  it("doesn't offer a meter twice", () => {
    const choices = meterChoices([threeEight, threeEight]);

    expect(
      choices.filter((meter) => meter.beats === 3 && meter.unit === 8),
    ).toHaveLength(1);
  });
});

describe("bars in a link", () => {
  it("folds runs of the same meter", () => {
    expect(
      barsParam([threeEight, threeEight, threeEight, threeSixteen, twoEight]),
    ).toBe("3/8*3,3/16,2/8");
  });

  it("round-trips", () => {
    const bars = [threeEight, threeSixteen, threeSixteen, twoEight, threeEight];

    expect(readBarsParam(barsParam(bars))).toEqual(bars);
  });

  it("skips entries that aren't bars, and keeps the rest", () => {
    expect(readBarsParam("3/8,nonsense,3/5,2/8*0,3/16*2")).toEqual([
      threeEight,
      threeSixteen,
      threeSixteen,
    ]);
  });

  it("caps a passage at the most bars a sequence holds", () => {
    expect(readBarsParam("3/8*5000")).toHaveLength(MAX_SEQUENCE_BARS);
  });

  it("reads nothing as no bars", () => {
    expect(readBarsParam(null)).toEqual([]);
  });
});

describe("sequence links", () => {
  it("round-trips a whole sequence", () => {
    const original = sequence({
      bars: [threeEight, threeSixteen, twoEight],
      tempo: 152,
      loop: false,
      downbeatsOnly: true,
    });
    const params = new URLSearchParams(sequenceParams(original).join("&"));

    expect(readSequenceParams(params)).toEqual(original);
  });

  it("leaves settings at their default out of the link", () => {
    expect(sequenceParams(DEFAULT_SEQUENCE)).toEqual(["bpm=100"]);
  });

  it("falls back field by field on a bad link", () => {
    const params = new URLSearchParams("bars=3/8&bpm=9000&loop=yes");

    expect(readSequenceParams(params)).toEqual(
      sequence({ bars: [threeEight] }),
    );
  });
});
