// Lightweight CC0 SFX playback for the interactive browser version.
// Gracefully stays silent until user interaction unlocks audio (and disabled during headless capture).

export type SfxName =
  | "drop"
  | "plop"
  | "sparkle"
  | "chime"
  | "fire"
  | "boom"
  | "jingle"
  | "bubble"
  | "pop";

const SFX_URLS: Record<SfxName, string> = {
  drop: "/sfx/kenney_drop_002.ogg",
  plop: "/sfx/plop_01.ogg",
  sparkle: "/sfx/kenney_confirmation_001.ogg",
  chime: "/sfx/bell_02.ogg",
  fire: "/sfx/spell_fire_01.ogg",
  boom: "/sfx/bottle_pop.wav",
  jingle: "/sfx/jingle_nes00.ogg",
  bubble: "/sfx/bubble_02.ogg",
  pop: "/sfx/kenney_pepSound3.ogg",
};

export class SfxPlayer {
  private ctx: AudioContext | null = null;
  private buffers = new Map<SfxName, AudioBuffer>();
  private loading = false;
  private enabled: boolean;

  constructor(enabled: boolean) {
    this.enabled = enabled;
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    if (!this.loading) {
      this.loading = true;
      void this.preload();
    }
  }

  private async preload() {
    if (!this.ctx) return;
    const entries = Object.entries(SFX_URLS) as [SfxName, string][];
    await Promise.all(
      entries.map(async ([name, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const ab = await res.arrayBuffer();
          const buf = await this.ctx!.decodeAudioData(ab);
          this.buffers.set(name, buf);
        } catch {
          // Ignore individual decode failures gracefully
        }
      }),
    );
  }

  play(name: SfxName, volume = 0.45, playbackRate = 1) {
    if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
    const buf = this.buffers.get(name);
    if (!buf) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = playbackRate;
      const gain = this.ctx.createGain();
      gain.gain.value = volume;
      src.connect(gain);
      gain.connect(this.ctx.destination);
      src.start();
    } catch {
      // Ignore playback errors
    }
  }

  dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
