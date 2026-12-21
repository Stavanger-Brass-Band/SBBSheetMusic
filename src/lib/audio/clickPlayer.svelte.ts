import { SvelteSet } from "svelte/reactivity";
import {
  barSeconds,
  clickKey,
  clicksInBar,
  hasSameClicks,
  type Click,
  type ClickKey,
  type ClickLayer,
  type Rhythm,
} from "$lib/utils/rhythm";

/**
 * Plays a `Rhythm` as clicks, in time.
 *
 * Timing is the whole job, and JavaScript timers can't do it: `setTimeout` runs
 * late by whatever the page was busy with, and in a quintuplet a 20ms wobble is
 * audible. So this uses the look-ahead pattern from Chris Wilson's "A Tale of
 * Two Clocks": a loose timer wakes every `TICK_MS` and books every click due in
 * the next `LOOKAHEAD_SECONDS` on the audio clock, which the sound card keeps
 * exactly. The timer only has to be roughly on time; the clicks are not.
 *
 * One instance per tool on screen. Create it freely — the `AudioContext` is
 * only made on the first `start()`, which has to come from a tap or click
 * because browsers refuse to make sound before one — and `dispose()` it when
 * the tool goes away.
 */

const TICK_MS = 25;
/** How far ahead clicks are booked. Must outlast the longest late tick. */
const LOOKAHEAD_SECONDS = 0.1;
/** A breath before the first click, so it isn't booked in the past. */
const START_DELAY_SECONDS = 0.08;

/**
 * Each layer's sound. Pitch and timbre both differ, so the tuplet can be picked
 * out of the pulse even where they land together on beat 1. Synthesised rather
 * than sampled: there's nothing to load, so the first tap plays at once.
 *
 * Gains are set so the loudest click peaks at full scale: a click is heard over
 * a phone speaker, across a room, under a horn being played.
 */
const VOICES: Record<
  ClickLayer,
  {
    wave: OscillatorType;
    frequency: number;
    accentFrequency: number;
    gain: number;
    accentGain: number;
    decaySeconds: number;
  }
> = {
  pulse: {
    wave: "sine",
    frequency: 1000,
    accentFrequency: 1500,
    gain: 0.65,
    accentGain: 1,
    decaySeconds: 0.05,
  },
  subdivision: {
    wave: "sine",
    frequency: 800,
    accentFrequency: 800,
    gain: 0.25,
    accentGain: 0.25,
    decaySeconds: 0.03,
  },
  tuplet: {
    wave: "triangle",
    frequency: 587,
    accentFrequency: 784,
    gain: 0.75,
    accentGain: 1,
    decaySeconds: 0.09,
  },
};

/**
 * How long a click stays at its peak before it dies away. The ear judges
 * loudness over tens of milliseconds, so a click that starts falling the moment
 * it peaks sounds far quieter than its level; a short hold carries several times
 * the energy and still reads as a click, not a beep.
 */
const HOLD_SECONDS = 0.01;

/** One bar as it was booked, kept so the screen can follow what is heard. */
interface BookedBar {
  index: number;
  startTime: number;
  seconds: number;
  isCountIn: boolean;
  /** Which bar of the sequence this is; the count-in plays bar 0's meter. */
  sequenceIndex: number;
  clicks: Click[];
}

/** Where playback is, as the listener hears it. */
export interface PlayPosition {
  /** Counted from 0, the count-in included. */
  barIndex: number;
  /** How far through the bar, 0 to 1. */
  fraction: number;
  isCountIn: boolean;
  /** Which bar of the sequence is sounding — always 0 for a single rhythm. */
  sequenceIndex: number;
}

export class ClickPlayer {
  playing = $state(false);
  /**
   * Set when playback stopped by itself because the page went into the
   * background, so the tool can say why the sound stopped.
   */
  stoppedInBackground = $state(false);
  /**
   * Layers booked but not sounded. Read as each click is booked, a tenth of a
   * second ahead, so muting takes effect at once. Change it with `setMuted`.
   */
  readonly muted: Record<ClickLayer, boolean> = $state({
    pulse: false,
    subdivision: false,
    tuplet: false,
  });
  /**
   * Single beats or notes left out of every bar — beat 2, the third note of the
   * kvintol — on top of whole layers being muted. Read as each click is
   * booked, like `muted`. Change it with `toggleClickMuted` and
   * `unmuteAllClicks`.
   */
  readonly mutedClicks = new SvelteSet<ClickKey>();
  /** Play one bar of the beats alone before the tuplet comes in. */
  countIn = $state(false);
  /**
   * Go round again after the sequence's last bar. Off, playback ends with it —
   * for running a passage once, as it will be played.
   */
  loop = $state(true);
  /** Click only beat 1 of every bar: for a passage too fast to click every
      note of. The count-in still gives every beat. */
  downbeatsOnly = $state(false);
  /**
   * Where playback is, as the listener hears it — followed once a frame while
   * playing, so the screen can draw it. `null` when stopped.
   */
  position = $state<PlayPosition | null>(null);

  /**
   * The bars to play, in order. The single-rhythm tools play a sequence of
   * one, which repeats; the Taktskifter tool plays a passage of many.
   */
  #sequence: Rhythm[];
  /** When the last bar ends, once a sequence that doesn't loop has run out. */
  #endTime: number | null = null;
  #context: AudioContext | null = null;
  /**
   * Everything a run plays goes through this, so `stop()` can cut off the clicks
   * already booked for the next tenth of a second by disconnecting it.
   */
  #output: GainNode | null = null;
  /**
   * Catches the peaks where layers land together — beat 1 sounds the pulse and
   * the tuplet at full level at once — so they're held under full scale rather
   * than clipped by the sound card into a crackle. Made with the context.
   */
  #limiter: DynamicsCompressorNode | null = null;
  #timer: ReturnType<typeof setInterval> | null = null;
  #bars: BookedBar[] = [];
  #nextClick = 0;
  /**
   * Clicks handed to the audio graph, kept until they have sounded so a change
   * of rhythm can take back the ones booked ahead under the old one.
   */
  #bookedSounds: { time: number; envelope: GainNode }[] = [];
  #wakeLock: WakeLockSentinel | null = null;
  #frame: number | null = null;

  constructor(rhythm: Rhythm) {
    this.#sequence = [rhythm];
  }

  /**
   * The rhythm to play. A change while playing takes effect at once, from the
   * point the bar has reached — not by starting the bar over, which would send
   * a tempo slider being dragged back to beat 1 on every step of the drag.
   */
  setRhythm(rhythm: Rhythm): void {
    this.setSequence([rhythm]);
  }

  /**
   * The bars to play in turn, each its own rhythm. Changed while playing, it
   * takes effect at once like `setRhythm`, from the bar and the point in it
   * playback has reached. An empty sequence plays nothing; don't start one.
   */
  setSequence(sequence: Rhythm[]): void {
    // A mute names a place in the bar; once the places move it would silence
    // some other note, so it goes. A tempo change moves nothing and keeps them.
    const keepsMutes =
      sequence.length === 1 &&
      this.#sequence.length === 1 &&
      hasSameClicks(this.#sequence[0], sequence[0]);
    if (!keepsMutes) this.mutedClicks.clear();
    this.#sequence = sequence;
    if (this.playing) this.#rebookFromNow();
  }

  setMuted(layer: ClickLayer, muted: boolean): void {
    this.muted[layer] = muted;
  }

  /** Silences one beat or note of every bar, or brings it back. */
  toggleClickMuted(key: ClickKey): void {
    if (!this.mutedClicks.delete(key)) this.mutedClicks.add(key);
  }

  /** Brings back every single beat and note that was left out. */
  unmuteAllClicks(): void {
    this.mutedClicks.clear();
  }

  /**
   * Starts playing. Call it from the user's tap: see the class comment. Rejects
   * when the browser won't make sound, and is stopped again by then.
   */
  async start(): Promise<void> {
    if (this.playing || this.#sequence.length === 0) return;

    // iOS mutes web audio when the ring/silent switch is on, as if it were a
    // notification sound. Declaring the page a playback app makes it play
    // through, the way a music app does — at the price that it pauses other
    // audio on the device while it runs.
    if (navigator.audioSession) navigator.audioSession.type = "playback";

    // Made and resumed before anything is awaited: Safari only lets audio start
    // inside the gesture that asked for it.
    this.#context ??= new AudioContext({ latencyHint: "interactive" });
    const resumed = this.#context.resume();

    const context = this.#context;
    this.#limiter ??= createLimiter(context);
    this.#output = context.createGain();
    this.#output.connect(this.#limiter);
    this.#bars = [];
    this.#endTime = null;
    this.#bookBar(0, context.currentTime + START_DELAY_SECONDS);
    this.#timer = setInterval(() => this.#schedule(), TICK_MS);
    this.#frame = requestAnimationFrame(this.#follow);
    this.playing = true;
    this.stoppedInBackground = false;
    document.addEventListener("visibilitychange", this.#onVisibilityChange);

    try {
      await resumed;
    } catch (error) {
      // Back out rather than leave a "playing" state with no sound behind it;
      // the caller says that it couldn't start.
      this.stop();
      throw error;
    }
    this.#schedule();
    await this.#keepScreenOn();
  }

  stop(): void {
    if (this.#timer !== null) clearInterval(this.#timer);
    this.#timer = null;
    if (this.#frame !== null) cancelAnimationFrame(this.#frame);
    this.#frame = null;
    this.position = null;
    this.#output?.disconnect();
    this.#output = null;
    this.#bookedSounds = [];
    this.#bars = [];
    this.#endTime = null;
    this.playing = false;
    document.removeEventListener("visibilitychange", this.#onVisibilityChange);
    void this.#wakeLock?.release();
    this.#wakeLock = null;
  }

  dispose(): void {
    this.stop();
    void this.#context?.close();
    this.#context = null;
    this.#limiter = null;
  }

  #follow = () => {
    // A sequence that doesn't loop stops itself once its last bar has sounded.
    if (
      this.#endTime !== null &&
      this.#context &&
      this.#context.currentTime >= this.#endTime
    ) {
      this.stop();
      return;
    }
    this.position = this.#heardPosition();
    this.#frame = requestAnimationFrame(this.#follow);
  };

  /** Where playback is right now, or `null` when stopped or not yet begun. */
  #heardPosition(): PlayPosition | null {
    const context = this.#context;
    if (!this.playing || !context) return null;

    // `currentTime` is the clock audio is being *made* at, which runs ahead of
    // the speaker by the output latency — tens of milliseconds over Bluetooth.
    // The output timestamp is what is being heard, so the screen follows that.
    const heard = context.getOutputTimestamp?.().contextTime;
    const now = heard ?? context.currentTime;

    for (let index = this.#bars.length - 1; index >= 0; index--) {
      const bar = this.#bars[index];
      if (bar.startTime <= now) {
        return {
          barIndex: bar.index,
          fraction: Math.min(1, (now - bar.startTime) / bar.seconds),
          isCountIn: bar.isCountIn,
          sequenceIndex: bar.sequenceIndex,
        };
      }
    }
    return null;
  }

  /**
   * Which bar of the sequence the `index`th bar played is, or `null` once a
   * sequence that doesn't loop has run out. A count-in comes first and plays
   * the opening bar's meter, so the sequence proper starts one bar later.
   */
  #sequenceIndexFor(index: number): number | null {
    const length = this.#sequence.length;
    if (length === 0) return null;
    const played = this.countIn ? index - 1 : index;
    if (played < 0) return 0;
    if (!this.loop && played >= length) return null;
    return played % length;
  }

  /** Books the `index`th bar from `startTime`; `false` when there is none. */
  #bookBar(index: number, startTime: number): boolean {
    const sequenceIndex = this.#sequenceIndexFor(index);
    if (sequenceIndex === null) return false;
    const rhythm = this.#sequence[sequenceIndex];
    const isCountIn = this.countIn && index === 0;
    const clicks = clicksInBar(rhythm);
    this.#bars.push({
      index,
      startTime,
      seconds: barSeconds(rhythm),
      isCountIn,
      sequenceIndex,
      clicks: isCountIn
        ? clicks.filter((click) => click.layer === "pulse")
        : clicks,
    });
    // Only the bar being heard and the one booked after it are ever looked up.
    if (this.#bars.length > 3) this.#bars.shift();
    this.#nextClick = 0;
    return true;
  }

  /**
   * Rebuilds the bar being played under the current rhythm, keeping how far
   * through it playback is: at the same fraction of the new bar, so a faster
   * tempo carries on from beat 2½ rather than jumping. Clicks already booked
   * ahead under the old rhythm are taken back and booked again under the new.
   */
  #rebookFromNow(): void {
    const context = this.#context;
    if (!context || !this.#output) return;

    const now = context.currentTime;
    // The bar under way — or, in the breath before the first one, that one.
    const bar =
      this.#bars.findLast((candidate) => candidate.startTime <= now) ??
      this.#bars[0];
    if (!bar) return;

    for (const sound of this.#bookedSounds) {
      if (sound.time >= now) sound.envelope.disconnect();
    }
    this.#bookedSounds = this.#bookedSounds.filter((sound) => sound.time < now);

    const sequenceIndex = this.#sequenceIndexFor(bar.index);
    // The sequence was cut short of the bar being played: nothing left to play.
    if (sequenceIndex === null) {
      this.stop();
      return;
    }
    const elapsed = Math.max(0, now - bar.startTime);
    const fraction = Math.min(1, elapsed / bar.seconds);
    const seconds = barSeconds(this.#sequence[sequenceIndex]);
    const startTime = elapsed > 0 ? now - fraction * seconds : bar.startTime;

    this.#bars = this.#bars.filter((candidate) => candidate.index < bar.index);
    this.#endTime = null;
    this.#bookBar(bar.index, startTime);
    const rebooked = this.#bars.at(-1)!;
    // Skip what has already sounded in this bar; the rest is booked afresh.
    this.#nextClick = rebooked.clicks.findIndex(
      (click) => startTime + click.offset * seconds >= now,
    );
    if (this.#nextClick < 0) this.#nextClick = rebooked.clicks.length;
    this.#schedule();
  }

  #schedule(): void {
    const context = this.#context;
    const output = this.#output;
    if (!context || !output) return;

    // Forget clicks long since played; only ones still ahead can be taken back.
    this.#bookedSounds = this.#bookedSounds.filter(
      (sound) => sound.time >= context.currentTime - 1,
    );

    const horizon = context.currentTime + LOOKAHEAD_SECONDS;
    while (this.#endTime === null) {
      const bar = this.#bars.at(-1)!;
      if (this.#nextClick >= bar.clicks.length) {
        const nextStart = bar.startTime + bar.seconds;
        // Past the last bar of a sequence that doesn't loop: let what's booked
        // play out, and stop when it has (`#follow`).
        if (!this.#bookBar(bar.index + 1, nextStart)) this.#endTime = nextStart;
        continue;
      }
      const click = bar.clicks[this.#nextClick];
      const time = bar.startTime + click.offset * bar.seconds;
      if (time > horizon) break;
      // The count-in is there to give the pulse, so it sounds in full even
      // when the pulse, or some of its beats, are muted for the bars after it.
      const isOffTheDownbeat = !(click.layer === "pulse" && click.index === 0);
      const isMuted =
        this.muted[click.layer] ||
        this.mutedClicks.has(clickKey(click.layer, click.index)) ||
        (this.downbeatsOnly && isOffTheDownbeat);
      if (bar.isCountIn || !isMuted) {
        this.#sound(context, output, click, time);
      }
      this.#nextClick++;
    }
  }

  #sound(
    context: AudioContext,
    output: AudioNode,
    click: Click,
    time: number,
  ): void {
    const voice = VOICES[click.layer];
    const oscillator = context.createOscillator();
    oscillator.type = voice.wave;
    oscillator.frequency.value = click.accent
      ? voice.accentFrequency
      : voice.frequency;

    // A 2ms rise rather than an instant start, which the speaker renders as a
    // pop; a hold at the peak (see `HOLD_SECONDS`); then an exponential fall,
    // which the ear hears as a click dying away.
    const envelope = context.createGain();
    const peak = click.accent ? voice.accentGain : voice.gain;
    const end = time + HOLD_SECONDS + voice.decaySeconds;
    envelope.gain.setValueAtTime(0.0001, time);
    envelope.gain.exponentialRampToValueAtTime(peak, time + 0.002);
    envelope.gain.setValueAtTime(peak, time + HOLD_SECONDS);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);

    oscillator.connect(envelope).connect(output);
    oscillator.start(time);
    oscillator.stop(end + 0.01);
    this.#bookedSounds.push({ time, envelope });
  }

  /**
   * A hidden page has its timers slowed to once a second, which would leave the
   * look-ahead with nothing booked and the clicks stumbling. Stopping cleanly —
   * and saying so — is better than playing out of time.
   */
  #onVisibilityChange = () => {
    if (document.visibilityState !== "hidden" || !this.playing) return;
    this.stop();
    this.stoppedInBackground = true;
  };

  /**
   * Keeps the phone from dimming and locking mid-practice, which would stop the
   * sound (see `#onVisibilityChange`). Best effort: older browsers have no wake
   * lock, and one can be refused on low battery — either way the metronome
   * still plays, it just can't hold the screen.
   */
  async #keepScreenOn(): Promise<void> {
    if (!("wakeLock" in navigator)) return;
    try {
      const lock = await navigator.wakeLock.request("screen");
      // Stopped while the request was out: let go of the lock it came back with.
      if (this.playing) this.#wakeLock = lock;
      else void lock.release();
    } catch {
      this.#wakeLock = null;
    }
  }
}

/**
 * A compressor set up as a limiter: it leaves everything below 1dB under full
 * scale alone and flattens what goes over, fast enough to catch a click's
 * onset. Its built-in make-up gain is a fraction of a decibel at this threshold.
 */
function createLimiter(context: AudioContext): DynamicsCompressorNode {
  const limiter = new DynamicsCompressorNode(context, {
    threshold: -1,
    knee: 0,
    ratio: 20,
    attack: 0.001,
    release: 0.05,
  });
  limiter.connect(context.destination);
  return limiter;
}
