// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
  namespace App {
    // interface Error {}
    // interface Locals {}
    // interface PageData {}
    // interface PageState {}
    // interface Platform {}
  }

  interface Navigator {
    /**
     * Safari's Audio Session API (16.4+), not yet in TypeScript's DOM lib. Only
     * `type` is used: see `ClickPlayer` for why the practice tools set it.
     */
    readonly audioSession?: { type: string };
  }
}

export {};
