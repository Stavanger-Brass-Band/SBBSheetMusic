import { describe, expect, it } from "vitest";
import {
  findByName,
  MAX_SAVED_NAME_LENGTH,
  parseSavedSequences,
  suggestedName,
  withSaved,
  type SavedSequence,
} from "./savedSequences";

const entry = (overrides: Partial<SavedSequence>): SavedSequence => ({
  id: "a",
  name: "Takt 79–104",
  params: "bpm=152&bars=3/8,3/16",
  savedAt: 1,
  ...overrides,
});

describe("parseSavedSequences", () => {
  it("reads what was stored, newest first", () => {
    const stored = JSON.stringify([
      entry({ id: "old", savedAt: 1 }),
      entry({ id: "new", name: "Sats 2", savedAt: 5 }),
    ]);

    expect(parseSavedSequences(stored).map((saved) => saved.id)).toEqual([
      "new",
      "old",
    ]);
  });

  it("reads nothing, broken JSON or the wrong shape as none", () => {
    expect(parseSavedSequences(null)).toEqual([]);
    expect(parseSavedSequences("{not json")).toEqual([]);
    expect(parseSavedSequences('{"id":"a"}')).toEqual([]);
  });

  it("drops entries that aren't saved passages and keeps the rest", () => {
    const stored = JSON.stringify([
      entry({ id: "good" }),
      { id: "no-params", name: "x", savedAt: 1 },
      entry({ id: "blank-name", name: "  " }),
      "a string",
    ]);

    expect(parseSavedSequences(stored).map((saved) => saved.id)).toEqual([
      "good",
    ]);
  });
});

describe("withSaved", () => {
  const ids = () => "fresh";

  it("adds a passage under a new name, first in the list", () => {
    const saved = withSaved([entry({})], "Sats 2", "bpm=80", 9, ids);

    expect(saved.map((item) => item.name)).toEqual(["Sats 2", "Takt 79–104"]);
    expect(saved[0]).toEqual({
      id: "fresh",
      name: "Sats 2",
      params: "bpm=80",
      savedAt: 9,
    });
  });

  it("replaces the passage of the same name, case and spaces aside", () => {
    const saved = withSaved([entry({})], "  takt 79–104 ", "bpm=60", 9, ids);

    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ id: "a", params: "bpm=60", savedAt: 9 });
  });

  it("keeps a name to a sensible length", () => {
    const saved = withSaved([], "x".repeat(200), "bpm=60", 1, ids);

    expect(saved[0].name).toHaveLength(MAX_SAVED_NAME_LENGTH);
  });
});

describe("findByName", () => {
  it("finds a passage whatever the case", () => {
    expect(findByName([entry({})], "TAKT 79–104")?.id).toBe("a");
    expect(findByName([entry({})], "Sats 3")).toBeUndefined();
  });
});

describe("suggestedName", () => {
  it("offers the first free number, so saving doesn't replace a passage", () => {
    expect(suggestedName([])).toBe("Parti 1");
    expect(
      suggestedName([
        entry({ id: "a", name: "Parti 1" }),
        entry({ id: "b", name: "parti 2" }),
      ]),
    ).toBe("Parti 3");
  });
});
