import { browser } from "$app/environment";
import {
  parseSavedSequences,
  withSaved,
  type SavedSequence,
} from "$lib/utils/savedSequences";

const STORAGE_KEY = "practice.savedSequences.v1";

/**
 * The Taktskifter passages saved on this device, in `localStorage` — no API
 * yet, so a passage saved on the phone isn't on the laptop. The screen says
 * so. The shape and the rules live in `$lib/utils/savedSequences`; this only
 * reads them in once and writes them back on every change.
 */
class SavedSequencesState {
  items = $state<SavedSequence[]>(
    browser ? parseSavedSequences(localStorage.getItem(STORAGE_KEY)) : [],
  );
  /**
   * Set when the browser refused the write — storage full, or switched off in
   * a private window — so the screen can say the passage wasn't saved rather
   * than show it as if it were. The list in memory is left as it was.
   */
  writeFailed = $state(false);

  /** Saves `params` under `name`, replacing a passage of that name. */
  save(name: string, params: string): SavedSequence | null {
    const next = withSaved(this.items, name, params, Date.now(), () =>
      crypto.randomUUID(),
    );
    if (!this.#write(next)) return null;
    this.items = next;
    return next[0];
  }

  remove(id: string): void {
    const next = this.items.filter((item) => item.id !== id);
    if (this.#write(next)) this.items = next;
  }

  #write(items: SavedSequence[]): boolean {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
      this.writeFailed = false;
      return true;
    } catch {
      this.writeFailed = true;
      return false;
    }
  }
}

export const savedSequences = new SavedSequencesState();
