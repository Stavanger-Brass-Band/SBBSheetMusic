/**
 * The Taktskifter passages a member has saved, as plain data — kept apart
 * from the store (`$lib/stores/savedSequences.svelte.ts`), which only reads
 * and writes them to `localStorage`, so the unit tests reach this directly.
 *
 * A saved passage is stored as the query its link would carry (`params`, from
 * `sequenceParams`) rather than as a structure of its own: whatever the link
 * can hold — beat units, switches — is saved too, with no second format to
 * keep in step, and a passage saved by an older build still reads through
 * `readSequenceParams`, which tolerates what it doesn't know.
 */

export interface SavedSequence {
  id: string;
  /** Unique among the saved passages, case aside: saving under a name that
      exists replaces that passage. */
  name: string;
  /** The sequence as link query pairs, `tool=` left out. */
  params: string;
  /** Milliseconds since the epoch, for the newest-first order. */
  savedAt: number;
}

export const MAX_SAVED_NAME_LENGTH = 60;

function isSavedSequence(value: unknown): value is SavedSequence {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    typeof candidate.name === "string" &&
    candidate.name.trim() !== "" &&
    typeof candidate.params === "string" &&
    typeof candidate.savedAt === "number"
  );
}

/**
 * The saved passages from what `localStorage` held, newest first. Storage can
 * hold anything — an older build's shape, a hand-edit, nothing — so this never
 * throws: entries that aren't passages are dropped, and anything unreadable
 * reads as none.
 */
export function parseSavedSequences(stored: string | null): SavedSequence[] {
  if (!stored) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(isSavedSequence).sort((a, b) => b.savedAt - a.savedAt);
}

function sameName(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase("nb") === b.trim().toLocaleLowerCase("nb");
}

/** The saved passage going by `name`, if there is one. */
export function findByName(
  saved: readonly SavedSequence[],
  name: string,
): SavedSequence | undefined {
  return saved.find((entry) => sameName(entry.name, name));
}

/**
 * The list with a passage saved under `name`: replacing the one of that name
 * if there is one — keeping its id — or added as new. Newest first.
 */
export function withSaved(
  saved: readonly SavedSequence[],
  name: string,
  params: string,
  now: number,
  newId: () => string,
): SavedSequence[] {
  const trimmed = name.trim().slice(0, MAX_SAVED_NAME_LENGTH);
  const existing = findByName(saved, trimmed);
  const entry: SavedSequence = {
    id: existing?.id ?? newId(),
    name: trimmed,
    params,
    savedAt: now,
  };
  return [entry, ...saved.filter((other) => other.id !== entry.id)];
}

/**
 * A name to offer for a passage nobody has named yet: "Parti 1", or the next
 * number no saved passage goes by, so saving it doesn't replace one.
 */
export function suggestedName(saved: readonly SavedSequence[]): string {
  for (let number = 1; ; number++) {
    const name = `Parti ${number}`;
    if (!findByName(saved, name)) return name;
  }
}
