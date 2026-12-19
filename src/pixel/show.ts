import {
  BERRY,
  BERRY_PAL,
  FLAME_A,
  FLAME_B,
  FLAME_PAL,
  FONT,
  GLYPH_H,
  GLYPH_W,
  HEART,
  HEART_S,
  SPARK,
  STAR,
  bake,
  tint,
} from "./sprites";
import {
  BAL_GAP,
  BUBBLE_DELAY,
  CAKE_TIERS,
  CANDLE_BASE_Y,
  CANDLE_HEIGHT,
  FLAME_TOP_Y,
  IDOL_GREETINGS,
  LIGHT_GAP,
  PHOTO_FRAME,
  PHOTO_INNER,
  PLATE_W,
  T_BAL,
  T_BOOM,
  T_BREATH,
  T_CANDLE,
  T_DECOR,
  T_END,
  T_FROST,
  T_HUSH,
  T_LIGHT,
  T_PHOTO,
  T_PLATE,
  T_SPOTLIGHT,
  T_TIER,
  T_WISH_STAR,
  VIDEO_DURATION,
  computeLayout,
  type Layout,
} from "./layout";
import { SfxPlayer } from "./audio";

/* ------------------------------------------------------------------ */
/*  helpers                                                            */
/* ------------------------------------------------------------------ */
type RGB = [number, number, number];
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: RGB, b: RGB, t: number): string =>
  `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
const easeOutBack = (p: number) => {
  const c1 = 1.7;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
};
const easeOutCubic = (p: number) => 1 - Math.pow(1 - p, 3);
const easeInOutSine = (p: number) => -(Math.cos(Math.PI * p) - 1) / 2;
const bounce = (p: number) => {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (p < 1 / d1) return n1 * p * p;
  if (p < 2 / d1) return n1 * (p -= 1.5 / d1) * p + 0.75;
  if (p < 2.5 / d1) return n1 * (p -= 2.25 / d1) * p + 0.9375;
  return n1 * (p -= 2.625 / d1) * p + 0.984375;
};

// deterministic PRNG
const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const CONFETTI = ["#ff5d8f", "#ffb703", "#7ae582", "#4cc9f0", "#b388ff", "#ff9f7a", "#ffffff", "#ffd6e8"];
const RAINBOW = ["#ff5d8f", "#ffb703", "#7ae582", "#4cc9f0", "#b388ff"];
const RING = ["#ff8fb8", "#ffd166", "#7ee0c3", "#8ec5ff", "#c9a0ff", "#ff9f7a", "#ff6fae"];
const CANDLE_COL = ["#ff8fb8", "#ffd166", "#7ee0c3", "#8ec5ff", "#c9a0ff", "#ff9f7a", "#ff6fae"];
const INK = "#4b2145";

const NIGHT_TOP: RGB = [15, 9, 42];
const NIGHT_BOT: RGB = [48, 24, 84];
const DAY_TOP: RGB = [140, 205, 255];
const DAY_BOT: RGB = [255, 214, 236];

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  drag: number;
  life: number;
  max: number;
  kind: "rect" | "heart" | "star" | "spark" | "ray" | "ember";
  col: string;
  sz: number;
  rot: number;
  vr: number;
  front: boolean;
}

interface Firefly {
  x: number;
  y: number;
  ph: number;
  sp: number;
  amp: number;
}

export interface CaptureController {
  isReady: () => boolean;
  getDuration: () => number;
  reset: () => void;
  step: (dt: number) => number;
  seek: (targetTime: number, fps?: number) => number;
}

declare global {
  interface Window {
    __birthdayShow?: CaptureController;
  }
}

export class Show {
  private displayCtx: CanvasRenderingContext2D;
  private pCanvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private fCanvas: HTMLCanvasElement;
  private fCtx: CanvasRenderingContext2D;
  private sprites: HTMLCanvasElement[];
  private cakePhoto: HTMLImageElement;
  private sfx: SfxPlayer;
  private raf = 0;
  private t0 = 0;
  private last = 0;
  private prevT = -1;
  private vw = 640;
  private vh = 360;
  private displayW = 1920;
  private displayH = 1080;
  private L!: Layout;
  private parts: Particle[] = [];
  private flash = 0;
  private beat = 0;
  private wig: number[] = [];
  private nextFw = 0;
  private nextRain = 0;
  private nextEmber = 0;
  private nextPhotoHeart = 0;
  private lastTrail = 0;
  private pointer = { x: -99, y: -99, down: false };
  private balls: { x: number; y: number; r: number }[] = [];
  private stars: { x: number; y: number; ph: number; big: boolean; delay: number }[] = [];
  private fireflies: Firefly[] = [];
  private t = 0;
  private ended = false;
  private phase = "";
  private rand = rng(2026);
  private captureMode = false;
  private photoState = { visible: false, alpha: 0, reveal: 0, dy: 0 };

  constructor(
    private canvas: HTMLCanvasElement,
    portraits: HTMLImageElement[],
    cakePhoto: HTMLImageElement,
  ) {
    this.displayCtx = canvas.getContext("2d")!;
    this.pCanvas = document.createElement("canvas");
    this.ctx = this.pCanvas.getContext("2d")!;
    this.fCanvas = document.createElement("canvas");
    this.fCtx = this.fCanvas.getContext("2d")!;
    this.cakePhoto = cakePhoto;
    this.sprites = portraits.map((img, i) => this.makeBalloon(img, RING[i % RING.length]));
    this.wig = portraits.map(() => 0);

    const r = rng(7);
    for (let i = 0; i < 95; i++) {
      this.stars.push({
        x: r(),
        y: r() * 0.72,
        ph: r() * 6.28,
        big: r() > 0.84,
        delay: r() * 1.6,
      });
    }
    for (let i = 0; i < 18; i++) {
      this.fireflies.push({
        x: 0.08 + r() * 0.84,
        y: 0.25 + r() * 0.55,
        ph: r() * 6.28,
        sp: 0.4 + r() * 0.6,
        amp: 12 + r() * 18,
      });
    }

    const params = new URLSearchParams(window.location.search);
    this.captureMode = params.get("capture") === "1";
    this.sfx = new SfxPlayer(!this.captureMode);
  }

  /* ------------------------------ life-cycle ----------------------- */
  start() {
    this.resize();
    this.restart();
    window.addEventListener("resize", this.onResize);
    this.canvas.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);

    window.__birthdayShow = {
      isReady: () => true,
      getDuration: () => VIDEO_DURATION,
      reset: () => {
        this.resize();
        this.restart();
        this.draw(0);
      },
      step: (dt: number) => {
        const nextT = Math.max(0, this.t + dt);
        this.t = nextT;
        this.update(dt, nextT);
        this.draw(nextT);
        this.prevT = nextT;
        return nextT;
      },
      seek: (targetTime: number, fps = 30) => {
        this.resize();
        this.restart();
        const dt = 1 / fps;
        const steps = Math.max(0, Math.round(targetTime * fps));
        if (steps === 0) {
          this.draw(0);
          return 0;
        }
        for (let i = 1; i <= steps; i++) {
          const curT = i * dt;
          this.t = curT;
          this.update(dt, curT);
          this.prevT = curT;
        }
        this.draw(this.t);
        return this.t;
      },
    };

    if (this.captureMode) {
      this.draw(0);
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const startAt = Number(params.get("t"));
    if (!Number.isNaN(startAt) && startAt > 0) {
      window.__birthdayShow.seek(startAt, 30);
      this.t0 = performance.now() - startAt * 1000;
      this.last = performance.now();
    }

    this.raf = requestAnimationFrame(this.frame);
  }

  stop() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.onResize);
    this.canvas.removeEventListener("pointerdown", this.onDown);
    window.removeEventListener("pointermove", this.onMove);
    window.removeEventListener("pointerup", this.onUp);
    this.sfx.dispose();
    delete window.__birthdayShow;
  }

  private restart() {
    this.t0 = performance.now();
    this.last = this.t0;
    this.t = 0;
    this.prevT = -1;
    this.parts = [];
    this.flash = 0;
    this.beat = 0;
    this.wig = this.wig.map(() => 0);
    this.nextFw = T_BOOM + 0.85;
    this.nextRain = T_BOOM;
    this.nextEmber = T_LIGHT;
    this.nextPhotoHeart = T_PHOTO + 0.4;
    this.ended = false;
    this.rand = rng(2026);
    this.setPhase("intro");
  }

  private setPhase(next: string) {
    if (this.phase === next) return;
    this.phase = next;
    this.canvas.dataset.phase = next;
  }

  private onResize = () => {
    this.resize();
    if (this.captureMode) this.draw(this.t);
  };

  private resize() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const dpr = this.captureMode ? 1 : Math.min(2, window.devicePixelRatio || 1);
    this.L = computeLayout(W, H, this.sprites.length);
    this.vw = this.L.vw;
    this.vh = this.L.vh;
    this.displayW = Math.round(W * dpr);
    this.displayH = Math.round(H * dpr);

    // Offscreen virtual pixel buffers
    this.pCanvas.width = this.vw;
    this.pCanvas.height = this.vh;
    this.fCanvas.width = this.vw;
    this.fCanvas.height = this.vh;

    // Crisp full-HD / HiDPI display canvas (for razor-sharp unpixelated photo + crisp multilingual bubbles)
    this.canvas.width = this.displayW;
    this.canvas.height = this.displayH;
    this.canvas.style.width = "100vw";
    this.canvas.style.height = "100vh";
  }

  /* ------------------------------ input ----------------------------- */
  private toV(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * this.vw,
      y: ((e.clientY - r.top) / r.height) * this.vh,
    };
  }

  private onDown = (e: PointerEvent) => {
    this.sfx.unlock();
    const p = this.toV(e);
    this.pointer = { ...p, down: true };
    // replay icon
    if (this.ended && Math.hypot(p.x - (this.vw - 26), p.y - 26) < 18) {
      this.sfx.play("sparkle", 0.45);
      this.restart();
      return;
    }
    // balloons
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      if (b && Math.hypot(p.x - b.x, p.y - b.y) < b.r) {
        this.wig[i] = 1;
        this.sfx.play("bubble", 0.45, 0.95 + i * 0.04);
        this.burst(b.x, b.y, 22, true, 1);
        return;
      }
    }
    // cake portrait medallion click
    const { cx, base, u } = this.L;
    const fx0 = cx + PHOTO_FRAME.x * u;
    const fy0 = base + PHOTO_FRAME.y * u;
    const fw = PHOTO_FRAME.w * u;
    const fh = PHOTO_FRAME.h * u;
    if (p.x >= fx0 && p.x <= fx0 + fw && p.y >= fy0 && p.y <= fy0 + fh) {
      this.beat = 0.85;
      this.sfx.play("chime", 0.5);
      this.burst(fx0 + fw / 2, fy0 + fh / 2, 28, true, 0.95);
      return;
    }
    if (this.t > T_BOOM) {
      this.sfx.play("pop", 0.4);
      this.burst(p.x, p.y, 30, true, 1);
    } else {
      this.sfx.play("sparkle", 0.3);
      this.sparkle(p.x, p.y, 10);
    }
  };

  private onMove = (e: PointerEvent) => {
    const p = this.toV(e);
    this.pointer.x = p.x;
    this.pointer.y = p.y;
    if (
      this.t > T_BOOM + 0.5 &&
      this.t - this.lastTrail > 0.045 &&
      (e.pointerType === "mouse" || this.pointer.down)
    ) {
      this.lastTrail = this.t;
      this.sparkle(p.x, p.y, 2);
    }
  };

  private onUp = () => {
    this.pointer.down = false;
  };

  /* ------------------------------ particles ------------------------- */
  private add(p: Partial<Particle>) {
    if (this.parts.length > 1200) return;
    this.parts.push({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      g: 160,
      drag: 0.5,
      life: 2,
      max: 2,
      kind: "rect",
      col: "#fff",
      sz: 3,
      rot: 0,
      vr: 0,
      front: true,
      ...p,
    } as Particle);
    const q = this.parts[this.parts.length - 1];
    q.max = q.life;
  }

  private sparkle(x: number, y: number, n: number, cols = CONFETTI) {
    for (let i = 0; i < n; i++) {
      const a = this.rand() * 6.28;
      const v = 14 + this.rand() * 38;
      this.add({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 12,
        g: 26,
        life: 0.65 + this.rand() * 0.55,
        kind: "star",
        sz: 1,
        col: cols[(this.rand() * cols.length) | 0],
      });
    }
  }

  private dustPuff(x: number, y: number, halfW: number) {
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.add({
        x: x + side * (halfW * (0.4 + this.rand() * 0.6)),
        y: y - 1,
        vx: side * (16 + this.rand() * 28),
        vy: -(8 + this.rand() * 18),
        g: 42,
        drag: 1.8,
        life: 0.55 + this.rand() * 0.3,
        kind: "spark",
        sz: 1,
        col: i % 3 === 0 ? "#ffe27a" : "#fff6fb",
      });
    }
  }

  private burst(x: number, y: number, n: number, hearts: boolean, power: number) {
    const k = this.vh / 360;
    for (let i = 0; i < n; i++) {
      const a = this.rand() * 6.28;
      const v = (58 + this.rand() * 135) * power * Math.max(1, k * 0.7);
      const kind = hearts && i % 4 === 0 ? "heart" : i % 5 === 1 ? "star" : "rect";
      this.add({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 68,
        g: 165,
        drag: 1.1,
        life: 1.8 + this.rand() * 1.4,
        kind,
        sz: kind === "rect" ? 3 + ((this.rand() * 2) | 0) : 1,
        col: CONFETTI[(this.rand() * CONFETTI.length) | 0],
        rot: this.rand() * 6,
        vr: 6 + this.rand() * 10,
      });
    }
  }

  private cannons() {
    const k = Math.max(1, this.vh / 360);
    for (const side of [0, 1]) {
      for (let i = 0; i < 115; i++) {
        const a = side
          ? Math.PI * (0.64 + this.rand() * 0.2)
          : Math.PI * (0.36 - this.rand() * 0.2);
        const v = (230 + this.rand() * 260) * k;
        this.add({
          x: side ? this.vw - 6 : 6,
          y: this.vh - 4,
          vx: Math.cos(a) * v,
          vy: -Math.sin(a) * v,
          g: 185,
          drag: 0.9,
          life: 3.1 + this.rand() * 2,
          kind: i % 6 === 0 ? "heart" : i % 7 === 3 ? "star" : "rect",
          sz: 3 + ((this.rand() * 2) | 0),
          col: CONFETTI[(this.rand() * CONFETTI.length) | 0],
          rot: this.rand() * 6,
          vr: 5 + this.rand() * 12,
        });
      }
    }
  }

  private firework() {
    const { vw, vh } = this;
    const x = vw * (0.14 + this.rand() * 0.72);
    const y = this.L.oy + vh * (0.12 + this.rand() * 0.24);
    const c1 = CONFETTI[(this.rand() * 6) | 0];
    const c2 = CONFETTI[(this.rand() * 6) | 0];
    const k = Math.max(1, vh / 360);
    const n = 44;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283;
      const v = (i % 2 ? 60 : 92) * k;
      this.add({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        g: 36,
        drag: 1.3,
        life: 1.35 + this.rand() * 0.35,
        kind: "ray",
        col: i % 2 ? c1 : c2,
        sz: 2,
        front: false,
      });
    }
    this.add({ x, y, vx: 0, vy: 0, g: 0, life: 0.4, kind: "star", sz: 3, col: "#fff", front: false });
  }

  /* ------------------------------ frame ----------------------------- */
  private frame = (now: number) => {
    const dt = Math.min(0.05, this.last ? (now - this.last) / 1000 : 0.016);
    this.last = now;
    const t = (now - this.t0) / 1000;
    this.t = t;
    this.update(dt, t);
    this.draw(t);
    this.prevT = t;
    this.raf = requestAnimationFrame(this.frame);
  };

  private crossed(time: number) {
    return this.prevT < time && this.t >= time;
  }

  private candleTop() {
    return this.L.base + FLAME_TOP_Y * this.L.u;
  }

  private update(dt: number, t: number) {
    const L = this.L;

    if (t >= T_END) this.setPhase("complete");
    else if (t >= T_BOOM) this.setPhase("celebration");
    else if (t >= T_LIGHT) this.setPhase("candles");
    else if (t >= T_SPOTLIGHT) this.setPhase("portrait");
    else if (t >= T_PLATE) this.setPhase("build");
    else this.setPhase("intro");

    // Wishing star lands on floor center -> tender golden ripple + floating hearts
    if (this.crossed(T_WISH_STAR + 1.5)) {
      this.sfx.play("chime", 0.35, 1.15);
      this.sparkle(L.cx, L.base - 6, 18, ["#fff6c8", "#ffd166", "#ff8fb8", "#ffffff"]);
    }

    // Cake plate & tier bounce landings
    if (this.crossed(T_PLATE + 0.45)) {
      this.sfx.play("drop", 0.35, 0.9);
      this.dustPuff(L.cx, L.base, (PLATE_W / 2) * L.u);
    }
    for (let k = 0; k < 3; k++) {
      if (this.crossed(T_TIER[k] + 0.32)) {
        this.sfx.play("plop", 0.4, 0.92 + k * 0.12);
        const tier = CAKE_TIERS[k];
        this.dustPuff(L.cx, L.base + (tier.y0 + tier.h) * L.u, (tier.w / 2) * L.u);
      }
    }

    // Hoa portrait spotlight reveal shimmer
    if (this.crossed(T_PHOTO)) {
      this.sfx.play("chime", 0.48, 1.0);
      this.sparkle(L.cx, L.base + (PHOTO_FRAME.y + PHOTO_FRAME.h / 2) * L.u, 22, [
        "#fff6d6",
        "#ffd166",
        "#ff8fb8",
        "#ffffff",
      ]);
    }

    // Tender floating pixel hearts gently rising from Hoa's photo frame during the appreciation hold!
    if (t >= T_PHOTO + 0.3 && t < T_HUSH) {
      while (this.nextPhotoHeart < t) {
        this.nextPhotoHeart += 0.32;
        const fx = L.cx + (this.rand() - 0.5) * PHOTO_FRAME.w * L.u * 0.9;
        const fy = L.base + PHOTO_FRAME.y * L.u;
        this.add({
          x: fx,
          y: fy,
          vx: (this.rand() - 0.5) * 14,
          vy: -(22 + this.rand() * 16),
          g: -4,
          drag: 0.4,
          life: 1.8 + this.rand() * 0.8,
          kind: this.rand() > 0.35 ? "heart" : "star",
          sz: 1,
          col: this.rand() > 0.4 ? "#ff8fb8" : "#ffe27a",
        });
      }
    }

    // Candles being lit one by one with ascending chime & warm spark shower
    const scaleNotes = [1.0, 1.122, 1.26, 1.335, 1.498, 1.682, 1.888];
    for (let i = 0; i < 7; i++) {
      if (this.crossed(T_LIGHT + i * LIGHT_GAP)) {
        const cx = L.cx + (-39 + i * 13) * L.u;
        const cy = L.base + (CANDLE_BASE_Y - CANDLE_HEIGHT - 6) * L.u;
        this.sfx.play("fire", 0.22, 1.15);
        this.sfx.play("chime", 0.34, scaleNotes[i]);
        this.sparkle(cx, cy, 10, ["#ffe27a", "#ff8a3d", "#fff6d6"]);
      }
    }

    // Rising golden wishing embers during candle ritual & suspense breath
    if (t >= T_LIGHT && t < T_BOOM) {
      const emberRate = t >= T_BREATH ? 18 : 6;
      while (this.nextEmber < t) {
        this.nextEmber += 1 / emberRate;
        this.add({
          x: L.cx + (this.rand() - 0.5) * 96 * L.u,
          y: this.candleTop() + 4,
          vx: (this.rand() - 0.5) * 18,
          vy: -(24 + this.rand() * 32),
          g: -6,
          drag: 0.3,
          life: 1.5 + this.rand() * 1.1,
          kind: "ember",
          sz: this.rand() > 0.5 ? 2 : 1,
          col: this.rand() > 0.4 ? "#ffe27a" : "#fff6d6",
          front: false,
        });
      }
    }

    // GRAND CELEBRATION BOOM!
    if (this.crossed(T_BOOM)) {
      this.flash = 1;
      this.beat = 1;
      this.sfx.play("boom", 0.55);
      this.sfx.play("jingle", 0.45);
      this.cannons();
      this.burst(L.cx, this.candleTop(), 72, true, 1.35);
    }

    // Staggered idol portrait balloons + bubble pops
    for (let i = 0; i < this.sprites.length; i++) {
      const a = T_BAL + i * BAL_GAP;
      if (this.crossed(a)) {
        this.beat = 0.72;
        this.sfx.play("pop", 0.35, 0.92 + i * 0.05);
        this.burst(L.cx, this.candleTop(), 14, true, 0.7);
      }
      if (this.crossed(a + 0.9)) {
        const sp = L.spots[i];
        this.burst(sp.x, sp.y, 24, true, 0.85);
      }
      if (this.crossed(a + BUBBLE_DELAY)) {
        this.sfx.play("bubble", 0.4, 0.96 + i * 0.04);
      }
    }

    if (this.crossed(T_END)) this.ended = true;
    if (t > T_END) this.ended = true;

    // Celebration confetti rain + fireworks
    if (t > T_BOOM) {
      const rate = t < T_END ? 32 : 14;
      while (this.nextRain < t) {
        this.nextRain += 1 / rate;
        const k = this.vh / 360;
        this.add({
          x: this.rand() * this.vw,
          y: -8,
          vx: (this.rand() - 0.5) * 32,
          vy: (32 + this.rand() * 44) * k,
          g: 10,
          drag: 0.25,
          life: 6 + this.rand() * 3,
          kind: this.rand() > 0.78 ? "heart" : this.rand() > 0.88 ? "star" : "rect",
          sz: 3 + ((this.rand() * 2) | 0),
          col: CONFETTI[(this.rand() * CONFETTI.length) | 0],
          rot: this.rand() * 6,
          vr: 3 + this.rand() * 7,
        });
      }
      if (t > this.nextFw) {
        this.firework();
        this.nextFw = t + (t < T_END ? 1.15 + this.rand() * 0.85 : 2.4 + this.rand() * 1.4);
      }
    }

    // Integrate particles
    for (const p of this.parts) {
      p.vy += p.g * dt;
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d;
      p.vy *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.life -= dt;
    }
    this.parts = this.parts.filter((p) => p.life > 0 && p.y < this.vh + 24 && p.y > -40);
    this.flash = Math.max(0, this.flash - dt * 1.9);
    this.beat = Math.max(0, this.beat - dt * 2.8);
    this.wig = this.wig.map((w) => Math.max(0, w - dt * 1.6));
  }

  /* ------------------------------ pixel drawing helpers ------------- */
  private R(x: number, y: number, w: number, h: number, col: string, target = this.ctx) {
    target.fillStyle = col;
    target.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  }

  /** rect in cake-local units (origin: plate centre, y up is negative). */
  private C(x: number, y: number, w: number, h: number, col: string, dy = 0) {
    const { cx, base, u } = this.L;
    const x0 = Math.round(cx + x * u);
    const x1 = Math.round(cx + (x + w) * u);
    const y0 = Math.round(base + y * u + dy);
    const y1 = Math.round(base + (y + h) * u + dy);
    this.ctx.fillStyle = col;
    this.ctx.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
  }

  private spr(c: HTMLCanvasElement, x: number, y: number, scale: number, alpha = 1, target = this.ctx) {
    const w = c.width * scale;
    const h = c.height * scale;
    target.globalAlpha = alpha;
    target.drawImage(c, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
    target.globalAlpha = 1;
  }

  private disc(cx: number, cy: number, r: number, col: string, target = this.ctx) {
    target.fillStyle = col;
    for (let dy = -r; dy <= r; dy++) {
      const hw = Math.round(Math.sqrt(r * r - dy * dy));
      target.fillRect(cx - hw, cy + dy, hw * 2 + 1, 1);
    }
  }

  private text(str: string, cxp: number, y: number, scale: number, t: number, start: number, wave: boolean) {
    const adv = (GLYPH_W + 1) * scale;
    const total = str.length * adv - scale;
    const o = Math.max(1, Math.round(scale / 3));
    let ci = 0;
    for (let k = 0; k < str.length; k++) {
      const ch = str[k];
      if (ch === " ") continue;
      const p = clamp((t - start - ci * 0.065) / 0.55);
      ci++;
      if (p <= 0) continue;
      const rows = FONT[ch];
      if (!rows) continue;
      const lx = Math.round(cxp - total / 2 + k * adv);
      let ly = Math.round(y - (1 - bounce(p)) * 88);
      if (p >= 1 && wave) ly += Math.round(Math.sin(t * 3.2 + k * 0.6) * 2);
      const col = RAINBOW[k % RAINBOW.length];
      for (let pass = 0; pass < 2; pass++) {
        this.ctx.fillStyle = pass === 0 ? INK : col;
        for (let r = 0; r < GLYPH_H; r++)
          for (let c = 0; c < GLYPH_W; c++) {
            if (rows[r][c] !== "X") continue;
            if (pass === 0) {
              this.ctx.fillRect(lx + c * scale - o, ly + r * scale - o + 1, scale + 2 * o, scale + 2 * o);
            } else {
              this.ctx.fillRect(lx + c * scale, ly + r * scale, scale, scale);
            }
          }
      }
      this.ctx.fillStyle = "rgba(255,255,255,.55)";
      for (let c = 0; c < GLYPH_W; c++) {
        if (rows[0][c] === "X") this.ctx.fillRect(lx + c * scale, ly, scale, Math.max(1, scale >> 2));
      }
    }
  }

  /* ------------------------------ main render ----------------------- */
  private draw(t: number) {
    const { ctx, vw, vh, L } = this;
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;
    this.photoState = { visible: false, alpha: 0, reveal: 0, dy: 0 };

    // Brightness: dark starry wonder -> gentle warmth per candle -> radiant sunrise!
    let litF = 0;
    for (let i = 0; i < 7; i++) litF += clamp((t - (T_LIGHT + i * LIGHT_GAP)) / 0.6);
    let b = 0.03 + 0.28 * (litF / 7);
    // Breath anticipation golden pulse right before T_BOOM
    if (t >= T_BREATH && t < T_BOOM) {
      const bp = clamp((t - T_BREATH) / (T_BOOM - T_BREATH));
      b += 0.08 * Math.sin(bp * Math.PI);
    }
    b = lerp(b, 1, easeOutCubic(clamp((t - T_BOOM) / 2.2)));

    // Sky gradient bands
    for (let y = 0; y < vh; y += 4) {
      ctx.fillStyle = mix(
        [lerp(NIGHT_TOP[0], DAY_TOP[0], b), lerp(NIGHT_TOP[1], DAY_TOP[1], b), lerp(NIGHT_TOP[2], DAY_TOP[2], b)],
        [lerp(NIGHT_BOT[0], DAY_BOT[0], b), lerp(NIGHT_BOT[1], DAY_BOT[1], b), lerp(NIGHT_BOT[2], DAY_BOT[2], b)],
        y / vh,
      );
      ctx.fillRect(0, y, vw, 4);
    }

    // Stars gently awakening one by one
    const sa = Math.pow(1 - b, 1.3);
    if (sa > 0.02) {
      for (const st of this.stars) {
        const intro = clamp((t - st.delay) / 0.9);
        const a = sa * intro * (0.45 + 0.55 * Math.sin(t * 2.1 + st.ph));
        if (a < 0.05) continue;
        ctx.globalAlpha = a;
        if (st.big) this.spr(tint("sp", SPARK, "#fff6c8"), st.x * vw, st.y * vh, 1);
        else this.R(st.x * vw, st.y * vh, 1, 1, "#fff6c8");
      }
      ctx.globalAlpha = 1;
    }

    // Peaceful warm golden fireflies floating in the midnight sky (acts 1-4)
    if (sa > 0.05) {
      for (const ff of this.fireflies) {
        const fa = sa * clamp(t / 2.2) * (0.35 + 0.65 * Math.sin(t * 2.6 * ff.sp + ff.ph));
        if (fa < 0.08) continue;
        const fx = ff.x * vw + Math.sin(t * ff.sp + ff.ph) * ff.amp;
        const fy = ff.y * vh + Math.cos(t * ff.sp * 0.8 + ff.ph) * (ff.amp * 0.6);
        ctx.globalAlpha = fa * 0.25;
        this.disc(Math.round(fx), Math.round(fy), 4, "#ffe27a");
        ctx.globalAlpha = fa;
        this.R(fx, fy, 2, 2, "#fff6c8");
      }
      ctx.globalAlpha = 1;
    }

    // Moon (sleepy -> excited before boom) -> Spinning smiling sun
    const mx = 34;
    const my = L.oy + 34;
    if (b < 0.98) {
      ctx.globalAlpha = (1 - b) * clamp(t / 1.2);
      const bobM = Math.round(Math.sin(t * 1.4) * 1.5);
      this.disc(mx, my + bobM, 12, "#fff1b8");
      this.disc(mx + 4, my - 4 + bobM, 3, "#f3dc98");
      this.disc(mx - 5, my + 5 + bobM, 2, "#f3dc98");
      // Moon eyes open wide in anticipation during T_BREATH, otherwise gentle peaceful eyes/wink
      if (t >= T_BREATH) {
        this.R(mx - 6, my - 2 + bobM, 2, 3, INK);
        this.R(mx + 3, my - 2 + bobM, 2, 3, INK);
        this.R(mx - 2, my + 3 + bobM, 3, 2, INK);
      } else {
        this.R(mx - 6, my - 1 + bobM, 4, 1, INK);
        this.R(mx + 2, my - 1 + bobM, 4, 1, INK);
        if (t > T_PHOTO) {
          // Gentle warm smile once Hoa's portrait appears
          this.R(mx - 2, my + 3 + bobM, 4, 1, INK);
        }
      }
      this.R(mx - 8, my + 2 + bobM, 3, 2, "#ffb3c8");
      this.R(mx + 5, my + 2 + bobM, 3, 2, "#ffb3c8");
      ctx.globalAlpha = 1;
    }
    if (b > 0.3) {
      ctx.globalAlpha = clamp((b - 0.3) / 0.5);
      const spin = Math.floor(t * 2) % 2;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.283 + (spin ? 0.2 : 0);
        this.R(mx + Math.cos(a) * 17 - 1, my + Math.sin(a) * 17 - 1, 3, 3, "#ffd166");
      }
      this.disc(mx, my, 12, "#ffd166");
      this.disc(mx, my, 10, "#ffe27a");
      this.R(mx - 5, my - 3, 2, 3, INK);
      this.R(mx + 3, my - 3, 2, 3, INK);
      this.R(mx - 7, my + 2, 3, 2, "#ff9fb8");
      this.R(mx + 5, my + 2, 3, 2, "#ff9fb8");
      this.R(mx - 3, my + 3, 6, 1, INK);
      this.R(mx - 4, my + 2, 1, 1, INK);
      this.R(mx + 3, my + 2, 1, 1, INK);
      ctx.globalAlpha = 1;
    }

    // Drifting sunlit clouds
    if (b > 0.5) {
      ctx.globalAlpha = clamp((b - 0.5) * 2) * 0.95;
      const cl = [
        [0.2, 0.22, 9],
        [0.55, 0.32, 14],
        [0.85, 0.18, 7],
      ];
      cl.forEach(([fx, fy, sp], i) => {
        const x = ((fx * (vw + 160) + t * sp) % (vw + 160)) - 80;
        const y = L.oy + 44 + fy * 140 + (L.portrait ? i * 8 : 0);
        this.disc(x, y, 9, "#fff");
        this.disc(x + 12, y - 5, 12, "#fff");
        this.disc(x + 26, y, 9, "#fff");
        this.R(x - 9, y, 44, 9, "#fff");
        this.R(x - 6, y + 6, 38, 3, "#ffe3f1");
      });
      ctx.globalAlpha = 1;
    }

    // Falling pastel pixel heart rain during quiet night build-up
    const rainA = clamp((t - 0.5) / 1.8) * (1 - clamp((t - T_HUSH) / 2.5)) * 0.5;
    if (rainA > 0.02) {
      const cols = Math.ceil(vw / 18);
      const hs = bake("hs-pink", HEART_S.map((r) => r.replace(/X/g, "P")), { P: "#ff78b4" });
      const ms = bake("hs-mint", HEART_S.map((r) => r.replace(/X/g, "P")), { P: "#78ffc8" });
      const r = rng(11);
      for (let c = 0; c < cols; c++) {
        const sp = 22 + r() * 38;
        const ph = r() * (vh + 80);
        const head = ((ph + sp * t) % (vh + 80)) - 40;
        const mint = r() > 0.5;
        ctx.globalAlpha = rainA;
        this.spr(mint ? ms : hs, c * 18 + 9, head, 1);
        for (let k = 1; k < 6; k++) {
          ctx.globalAlpha = rainA * (1 - k / 6) * 0.65;
          this.R(c * 18 + 8, head - 4 - k * 5, 2, 2, mint ? "#78ffc8" : "#ff78b4");
        }
      }
      ctx.globalAlpha = 1;
    }

    // Checkered floor
    const gy = Math.round(L.base - 4);
    const c1 = mix([54, 30, 88], [255, 190, 222], b);
    const c2 = mix([42, 22, 74], [255, 226, 240], b);
    for (let x = 0; x < vw + 16; x += 16) {
      for (let y = gy, row = 0; y < vh; y += 8, row++) {
        ctx.fillStyle = (Math.floor(x / 16) + row) % 2 ? c1 : c2;
        ctx.fillRect(x - (row % 2) * 8, y, 16, 8);
      }
    }

    // Act 1: Golden wishing star arcing from the moon down to center floor (pure anticipation!)
    if (t >= T_WISH_STAR && t < T_PLATE + 0.8) {
      const wp = clamp((t - T_WISH_STAR) / 1.5);
      if (wp < 1) {
        const e = easeInOutSine(wp);
        const sx = lerp(mx + 14, L.cx, e);
        const sy = lerp(my + 8, L.base - 8, e) - Math.sin(e * Math.PI) * 48;
        // Trail
        for (let k = 1; k <= 6; k++) {
          const te = clamp(e - k * 0.045);
          const tx = lerp(mx + 14, L.cx, te);
          const ty = lerp(my + 8, L.base - 8, te) - Math.sin(te * Math.PI) * 48;
          ctx.globalAlpha = (1 - k / 7) * 0.7;
          this.R(tx - 1, ty - 1, 2, 2, "#ffe27a");
        }
        ctx.globalAlpha = 0.28;
        this.disc(Math.round(sx), Math.round(sy), 9, "#ffd166");
        ctx.globalAlpha = 1;
        this.spr(tint("st", STAR, "#fff6c8"), sx, sy, 1);
      } else {
        // Warm heartbeat ripple waiting on the floor before the plate arrives
        const rp = clamp((t - (T_WISH_STAR + 1.5)) / 1.4);
        const fade = 1 - clamp((t - T_PLATE) / 0.6);
        const rad = Math.round(8 + easeOutCubic(rp) * 52);
        ctx.globalAlpha = (1 - rp) * 0.32 * fade;
        this.disc(L.cx, L.base - 4, rad, "#ffe27a");
        ctx.globalAlpha = (0.55 + 0.4 * Math.sin(t * 7)) * fade;
        this.spr(tint("h", HEART, "#ff8fb8"), L.cx, L.base - 14 - Math.sin(t * 4) * 3, 1);
        ctx.globalAlpha = 1;
      }
    }

    // Act 3: Tender golden spotlight beam descending from the sky onto Hoa's portrait!
    if (t >= T_SPOTLIGHT && t < T_HUSH + 1.0) {
      const fadeIn = easeOutCubic(clamp((t - T_SPOTLIGHT) / 0.9));
      const fadeOut = 1 - clamp((t - T_HUSH) / 0.9);
      const spotA = fadeIn * fadeOut;
      if (spotA > 0.01) {
        const targetY = L.base + (PHOTO_FRAME.y + PHOTO_FRAME.h / 2) * L.u;
        ctx.save();
        ctx.globalAlpha = spotA * 0.16;
        ctx.fillStyle = "#fff3c4";
        ctx.beginPath();
        ctx.moveTo(L.cx - 18, 0);
        ctx.lineTo(L.cx + 18, 0);
        ctx.lineTo(L.cx + 68 * L.u, targetY + 34 * L.u);
        ctx.lineTo(L.cx - 68 * L.u, targetY + 34 * L.u);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Back-layer particles (fireworks & rising candle embers)
    this.drawParts(false, this.ctx);

    // Idol portrait balloons (drawn behind cake so strings tuck cleanly behind the tiers)
    this.drawBalloons(t);

    // Enlarged 3-tier cake
    this.drawCake(t);

    // Cozy candle-lighting vignette hush (dims corners before candles ignite, then lifts at T_BOOM!)
    if (t >= T_HUSH && t < T_BOOM + 0.5) {
      const inH = easeOutCubic(clamp((t - T_HUSH) / 0.9));
      const outH = 1 - easeOutCubic(clamp((t - T_BOOM) / 0.5));
      const hushA = inH * outH * (0.42 - 0.18 * (litF / 7));
      if (hushA > 0.01) {
        const grad = ctx.createRadialGradient(
          L.cx,
          L.base - 95 * L.u,
          48 * L.u,
          L.cx,
          L.base - 95 * L.u,
          Math.max(vw, vh) * 0.72,
        );
        grad.addColorStop(0, "rgba(10, 4, 28, 0)");
        grad.addColorStop(1, `rgba(10, 4, 28, ${hushA.toFixed(3)})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, vw, vh);
      }
    }

    // Rainbow HAPPY BIRTHDAY banner
    if (t > T_BOOM + 0.3) {
      const st = T_BOOM + 0.3;
      if (L.portrait) {
        this.text("HAPPY", L.cx, 16, 5, t, st, true);
        this.text("BIRTHDAY", L.cx, 56, 5, t, st + 0.45, true);
      } else {
        this.text("HAPPY BIRTHDAY", L.cx, L.oy + 6, 4, t, st, true);
      }
    }

    // ---- COMPOSITE TO FULL HD / HiDPI DISPLAY CANVAS ----
    const dctx = this.displayCtx;
    const scaleX = this.displayW / vw;
    const scaleY = this.displayH / vh;

    // 1. Crisp nearest-neighbor blit of the entire pixel-art world
    dctx.globalAlpha = 1;
    dctx.imageSmoothingEnabled = false;
    dctx.clearRect(0, 0, this.displayW, this.displayH);
    dctx.drawImage(this.pCanvas, 0, 0, this.displayW, this.displayH);

    // 2. Razor-sharp, UNPIXELATED HD photo of Hoa mounted cleanly inside the gold cake frame
    if (this.photoState.visible && this.photoState.alpha > 0.01) {
      this.drawHdCakePhoto(dctx, t, scaleX, scaleY);
    }

    // 3. Crisp multilingual idol speech bubbles (native 1-2 words + small Vietnamese underneath)
    this.drawSpeechBubbles(dctx, t, scaleX, scaleY);

    // 4. Front pixel-art particles (confetti, hearts, stars) & flash & replay icon on top
    this.fCtx.clearRect(0, 0, vw, vh);
    this.fCtx.imageSmoothingEnabled = false;
    this.drawParts(true, this.fCtx);
    if (this.flash > 0) {
      this.fCtx.globalAlpha = this.flash * 0.85;
      this.fCtx.fillStyle = "#fff";
      this.fCtx.fillRect(0, 0, vw, vh);
      this.fCtx.globalAlpha = 1;
    }
    if (t > T_END && !this.captureMode) {
      this.drawReplay(t, this.fCtx);
    }
    dctx.imageSmoothingEnabled = false;
    dctx.drawImage(this.fCanvas, 0, 0, this.displayW, this.displayH);
  }

  /* ------------------------------ HD Cake Photo --------------------- */
  private drawHdCakePhoto(dctx: CanvasRenderingContext2D, t: number, scaleX: number, scaleY: number) {
    const { cx, base, u } = this.L;
    const { alpha, reveal, dy } = this.photoState;

    // Map exact pixel-art inner rect to HD display coordinates
    const vx = Math.round(cx + PHOTO_INNER.x * u);
    const vy = Math.round(base + PHOTO_INNER.y * u + dy);
    const vwRect = Math.round(PHOTO_INNER.w * u);
    const vhRect = Math.round(PHOTO_INNER.h * u);

    const dx = Math.round(vx * scaleX);
    const dyPx = Math.round(vy * scaleY);
    const dw = Math.round(vwRect * scaleX);
    const dh = Math.round(vhRect * scaleY);

    // Center-square crop from original full-res photo so Hoa's face is crisp & undistorted
    const iw = this.cakePhoto.naturalWidth;
    const ih = this.cakePhoto.naturalHeight;
    const side = Math.min(iw, ih);
    const sx = Math.round((iw - side) / 2);
    const sy = Math.round((ih - side) / 2);

    dctx.save();
    dctx.globalAlpha = alpha;
    dctx.beginPath();
    dctx.rect(dx, dyPx, dw, dh);
    dctx.clip();

    // High-quality smooth scaling of the full-resolution photo (NEVER pixelated or blurry!)
    dctx.imageSmoothingEnabled = true;
    dctx.imageSmoothingQuality = "high";
    dctx.drawImage(this.cakePhoto, sx, sy, side, side, dx, dyPx, dw, dh);

    // Tender golden shimmer veil sweeping down during reveal (T_PHOTO .. T_PHOTO + 1.4)
    if (reveal < 1) {
      const revealY = dyPx + dh * easeInOutSine(reveal);
      const veilGrad = dctx.createLinearGradient(0, revealY - dh * 0.25, 0, revealY + dh * 0.1);
      veilGrad.addColorStop(0, "rgba(255, 246, 214, 0)");
      veilGrad.addColorStop(0.5, "rgba(255, 240, 180, 0.85)");
      veilGrad.addColorStop(1, "rgba(255, 232, 195, 0.96)");
      dctx.fillStyle = veilGrad;
      dctx.fillRect(dx, revealY - dh * 0.25, dw, dh - (revealY - dh * 0.25 - dyPx) + 2);
    }

    // Subtle warm spotlight sheen pulsing softly during the appreciation hold
    if (t >= T_PHOTO && t < T_HUSH) {
      const sheenP = (t - T_PHOTO) * 0.65;
      const sheenX = dx - dw + ((sheenP % 2.2) / 2.2) * dw * 3;
      const sheenGrad = dctx.createLinearGradient(sheenX, dyPx, sheenX + dw * 0.45, dyPx + dh);
      sheenGrad.addColorStop(0, "rgba(255,255,255,0)");
      sheenGrad.addColorStop(0.5, "rgba(255,252,235,0.22)");
      sheenGrad.addColorStop(1, "rgba(255,255,255,0)");
      dctx.fillStyle = sheenGrad;
      dctx.fillRect(dx, dyPx, dw, dh);
    }

    dctx.restore();

    // Crisp dark hairline inner framing border so the HD photo nestles snugly inside the gold mat
    dctx.save();
    dctx.globalAlpha = alpha * 0.35;
    dctx.strokeStyle = INK;
    dctx.lineWidth = Math.max(1, Math.round(scaleX * 0.5));
    dctx.strokeRect(dx + 0.5, dyPx + 0.5, dw - 1, dh - 1);
    dctx.restore();
  }

  /* ------------------------------ Multilingual Speech Bubbles ------- */
  private drawSpeechBubbles(dctx: CanvasRenderingContext2D, t: number, scaleX: number, scaleY: number) {
    const L = this.L;
    const scale = Math.min(scaleX, scaleY);

    for (let i = 0; i < Math.min(this.sprites.length, IDOL_GREETINGS.length); i++) {
      const start = T_BAL + i * BAL_GAP + BUBBLE_DELAY;
      const tr = t - start;
      if (tr <= 0) continue;

      const p = clamp(tr / 0.45);
      const pop = easeOutBack(p);
      const bob = Math.sin(t * 1.4 + i * 1.3) * 3.0;
      const swayX = Math.sin(t * 0.9 + i * 2) * 1.8;
      const b = L.bubbles[i];
      const greeting = IDOL_GREETINGS[i];
      const accent = RING[i % RING.length];

      const cx = (b.cx + swayX) * scaleX;
      const cy = (b.cy + bob) * scaleY;
      const bw = b.w * scaleX;
      const bh = b.h * scaleY;
      const radius = Math.max(6, Math.round(6.5 * scale));
      const borderW = Math.max(2, Math.round(1.4 * scale));

      dctx.save();
      dctx.translate(cx, cy);
      dctx.scale(pop, pop);
      dctx.globalAlpha = clamp(p * 1.6);

      const x0 = -bw / 2;
      const y0 = -bh / 2;

      // Soft plum drop shadow
      dctx.fillStyle = "rgba(75, 33, 69, 0.24)";
      roundRectPath(dctx, x0 + 2 * scale, y0 + 2.5 * scale, bw, bh, radius);
      dctx.fill();

      // Speech tail pointing toward the idol's balloon
      const balloonX = (L.spots[i].x + swayX) * scaleX - cx;
      const tailX = clamp(balloonX, -bw * 0.3, bw * 0.3);
      const tailH = 5.5 * scale;
      const tailW = 5.5 * scale;

      // Bubble body + tail outline
      dctx.fillStyle = "#fffdf9";
      dctx.strokeStyle = INK;
      dctx.lineWidth = borderW;
      dctx.lineJoin = "round";

      dctx.beginPath();
      roundRectPath(dctx, x0, y0, bw, bh, radius);
      dctx.fill();
      dctx.stroke();

      // Soft pastel inner top accent strip matching the idol's balloon ring
      dctx.save();
      roundRectPath(dctx, x0 + borderW * 0.6, y0 + borderW * 0.6, bw - borderW * 1.2, bh - borderW * 1.2, Math.max(2, radius - 2));
      dctx.clip();
      dctx.fillStyle = accent;
      dctx.globalAlpha = 0.24;
      dctx.fillRect(x0, y0, bw, 3.2 * scale);
      dctx.restore();

      // Tail triangle seamlessly attached
      dctx.beginPath();
      if (b.tailSide === "bottom") {
        const ty = y0 + bh - 1;
        dctx.moveTo(tailX - tailW, ty);
        dctx.lineTo(tailX, ty + tailH);
        dctx.lineTo(tailX + tailW, ty);
      } else {
        const ty = y0 + 1;
        dctx.moveTo(tailX - tailW, ty);
        dctx.lineTo(tailX, ty - tailH);
        dctx.lineTo(tailX + tailW, ty);
      }
      dctx.closePath();
      dctx.fillStyle = "#fffdf9";
      dctx.fill();

      // Stroke only the outer two edges of the tail
      dctx.beginPath();
      if (b.tailSide === "bottom") {
        const ty = y0 + bh - 0.5;
        dctx.moveTo(tailX - tailW, ty);
        dctx.lineTo(tailX, ty + tailH);
        dctx.lineTo(tailX + tailW, ty);
      } else {
        const ty = y0 + 0.5;
        dctx.moveTo(tailX - tailW, ty);
        dctx.lineTo(tailX, ty - tailH);
        dctx.lineTo(tailX + tailW, ty);
      }
      dctx.strokeStyle = INK;
      dctx.lineWidth = borderW;
      dctx.stroke();

      // Native-language greeting (Line 1 — bold, crisp)
      const fontStack =
        greeting.lang === "th"
          ? '"Noto Sans Thai", "Noto Sans", sans-serif'
          : greeting.lang === "ko"
            ? '"Noto Sans KR", "Noto Sans", sans-serif'
            : greeting.lang === "zh"
              ? '"Noto Sans SC", "Noto Sans", sans-serif'
              : '"Noto Sans", sans-serif';

      let nativeSize = Math.round(9.4 * scale);
      dctx.font = `700 ${nativeSize}px ${fontStack}`;
      const maxTextW = bw - 10 * scale;
      const m1 = dctx.measureText(greeting.nativeText).width;
      if (m1 > maxTextW) {
        nativeSize = Math.max(8, Math.floor((nativeSize * maxTextW) / m1));
        dctx.font = `700 ${nativeSize}px ${fontStack}`;
      }
      dctx.textAlign = "center";
      dctx.textBaseline = "middle";
      dctx.fillStyle = "#3d1538";
      dctx.fillText(greeting.nativeText, 0, -4.6 * scale);

      // Small Vietnamese translation underneath (Line 2)
      let viSize = Math.round(6.5 * scale);
      dctx.font = `600 ${viSize}px "Noto Sans", sans-serif`;
      const m2 = dctx.measureText(greeting.viText).width;
      if (m2 > maxTextW) {
        viSize = Math.max(7, Math.floor((viSize * maxTextW) / m2));
        dctx.font = `600 ${viSize}px "Noto Sans", sans-serif`;
      }
      dctx.fillStyle = "#9b4275";
      dctx.fillText(greeting.viText, 0, 5.8 * scale);

      dctx.restore();
    }
  }

  private drawParts(front: boolean, target: CanvasRenderingContext2D) {
    for (const p of this.parts) {
      if (p.front !== front) continue;
      const a = clamp(p.life / Math.min(0.6, p.max));
      target.globalAlpha = a;
      if (p.kind === "rect") {
        const w = Math.max(1, Math.round(Math.abs(Math.cos(p.rot)) * p.sz));
        const h = Math.max(1, Math.round(p.sz * 0.7 + Math.abs(Math.sin(p.rot)) * 1.5));
        this.R(p.x, p.y, w, h, p.col, target);
      } else if (p.kind === "heart") {
        this.spr(tint("h", HEART, p.col), p.x, p.y, 1, a, target);
      } else if (p.kind === "star") {
        if (p.sz >= 3) this.spr(tint("st", STAR, p.col), p.x, p.y, 1, a, target);
        else this.spr(tint("sp", SPARK, p.col), p.x, p.y, 1, a, target);
      } else if (p.kind === "spark" || p.kind === "ember") {
        this.R(p.x, p.y, p.sz, p.sz, p.col, target);
      } else {
        this.R(p.x, p.y, 2, 2, p.col, target);
        target.globalAlpha = a * 0.55;
        this.R(p.x - p.vx * 0.035, p.y - p.vy * 0.035, 2, 2, p.col, target);
        target.globalAlpha = a * 0.25;
        this.R(p.x - p.vx * 0.07, p.y - p.vy * 0.07, 1, 1, p.col, target);
      }
    }
    target.globalAlpha = 1;
  }

  private drawBalloons(t: number) {
    const L = this.L;
    const n = this.sprites.length;
    const S = L.balloonSize;
    this.balls = [];
    const order = Array.from({ length: n }, (_, i) => i);
    // Centre balloons in front
    order.sort((a, b) => Math.abs(b - 3) - Math.abs(a - 3));
    for (const i of order) {
      const tr = t - (T_BAL + i * BAL_GAP);
      if (tr <= 0) continue;
      const p = clamp(tr / 1.0);
      const e = easeOutBack(p);
      const sp = L.spots[i];
      const bob = p >= 1 ? Math.sin(t * 1.4 + i * 1.3) * 3.0 : 0;
      const swayX = p >= 1 ? Math.sin(t * 0.9 + i * 2) * 1.8 : 0;
      const w = this.wig[i];
      const sx = L.cx;
      const sy = this.candleTop();
      const x = lerp(sx, sp.x, e) + swayX + Math.sin(t * 34) * w * 3;
      const y = lerp(sy, sp.y, e) + bob - Math.sin(clamp(p) * Math.PI) * 16;
      const sc = clamp(p * 2.2) * (1 + w * 0.07 * Math.sin(t * 28));
      const size = S * sc;
      this.balls[i] = { x, y, r: size / 2 };

      // String tied into the cake in a natural bouquet fan
      const distFromCenter = Math.abs(i - 3);
      const ax = L.cx + (i - 3) * 12 * L.u;
      const ay = L.base + (CANDLE_BASE_Y + distFromCenter * 12) * L.u + 4;
      const kx = x;
      const ky = y + size / 2 + 4;
      this.ctx.fillStyle = "rgba(255,255,255,.85)";
      const steps = Math.ceil(Math.hypot(kx - ax, ky - ay) * 1.2);
      for (let k = 0; k <= steps; k++) {
        const f = k / steps;
        const px =
          lerp(kx, ax, f) +
          Math.sin(f * Math.PI) * (5 + Math.sin(t * 1.5 + i) * 2.5) * (i % 2 ? 1 : -1);
        const py = lerp(ky, ay, f);
        this.ctx.fillRect(Math.round(px), Math.round(py), 1, 1);
      }

      // Balloon portrait + knot
      const sprite = this.sprites[i];
      this.ctx.drawImage(
        sprite,
        Math.round(x - size / 2),
        Math.round(y - size / 2),
        Math.round(size),
        Math.round(size),
      );
      const kc = RING[i % RING.length];
      const kyr = Math.round(y + size / 2 - 1);
      const kxr = Math.round(x);
      this.R(kxr - 3, kyr, 7, 1, kc);
      this.R(kxr - 2, kyr + 1, 5, 1, kc);
      this.R(kxr - 1, kyr + 2, 3, 1, kc);
      this.R(kxr, kyr + 3, 1, 1, kc);
    }
  }

  private drawCake(t: number) {
    const { u, cx, base } = this.L;
    const ctx = this.ctx;
    const hop = -Math.round(Math.sin(clamp(1 - this.beat) * Math.PI) * 5 * (this.beat > 0 ? 1 : 0));

    // Cute anticipation crouch right before T_BOOM (inhale before the big birthday surprise!)
    let anticipationDy = 0;
    if (t >= T_BREATH && t < T_BOOM) {
      const bp = clamp((t - T_BREATH) / (T_BOOM - T_BREATH));
      anticipationDy = Math.round(easeInOutSine(bp) * 3.5);
    }
    const hopDy = (this.beat > 0 ? hop : 0) + anticipationDy;

    // Shadow & Plate
    const plateP = clamp((t - T_PLATE) / 0.7);
    if (plateP <= 0) return;
    ctx.globalAlpha = 0.2 * plateP;
    this.C(-(PLATE_W / 2) - 6, 0, PLATE_W + 12, 4, "#000");
    ctx.globalAlpha = 1;

    const pd = hopDy + (1 - easeOutCubic(plateP)) * 42;
    const halfPlate = PLATE_W / 2;
    this.C(-halfPlate, -9, PLATE_W, 11, INK, pd);
    this.C(-halfPlate + 2, -7, PLATE_W - 4, 7, "#fff6fb", pd);
    this.C(-halfPlate + 2, -2, PLATE_W - 4, 2, "#f1c4da", pd);
    this.C(-halfPlate + 10, -6, 38, 1, "#fff", pd);

    const dys: number[] = [];
    CAKE_TIERS.forEach((tr, k) => {
      const p = clamp((t - T_TIER[k]) / 0.9);
      if (p <= 0) {
        dys.push(NaN);
        return;
      }
      const dy = -(1 - bounce(p)) * 320 + hopDy;
      dys.push(dy);
      const { w, y0, h } = tr;
      const x0 = -w / 2;

      // Sponge body + outline + warm shading
      this.C(x0 - 2, y0 - 2, w + 4, h + 3, INK, dy);
      this.C(x0, y0, w, h, "#ffe3b3", dy);
      this.C(x0 + w - 8, y0, 8, h, "#f2c58c", dy);
      this.C(x0 + 4, y0 + 13, 3, h - 18, "#fff3d6", dy);

      // Creamy frosting top
      const frostH = k === 2 ? 9 : 10;
      this.C(x0, y0, w, frostH, "#ff8fb8", dy);
      this.C(x0 + 3, y0 + 2, w - 6, 2, "#ffc2da", dy);

      // Slow velvety frosting drips after T_FROST
      const dp = easeOutCubic(clamp((t - T_FROST - k * 0.45) / 1.15));
      const lens = [6, 12, 7, 15, 9, 5, 13, 8, 11, 6];
      let di = 0;
      for (let x = x0; x < x0 + w - 4; x += 8, di++) {
        let maxLen = lens[(di + k * 3) % lens.length];
        if (k === 1 && x > PHOTO_FRAME.x - 8 && x < PHOTO_FRAME.x + PHOTO_FRAME.w + 2) {
          maxLen = 2 + (di % 2);
        }
        if (k === 2 && x > -30 && x < 24) {
          maxLen = 3 + (di % 2);
        }
        const len = maxLen * dp;
        const dw = Math.min(6, x0 + w - 7 - x);
        if (len < 1) continue;
        this.C(x + 1, y0 + frostH, dw, len, "#ff8fb8", dy);
        this.C(x + 2, y0 + frostH + len, Math.max(1, dw - 2), 2, "#ff8fb8", dy);
        this.C(x + 2, y0 + frostH, 1, len, "#ffc2da", dy);
      }

      // Colorful sprinkles popping in gently
      if (dp > 0.85) {
        const r = rng(31 + k * 7);
        const cols = ["#fff", "#7ae582", "#4cc9f0", "#ffd166", "#b388ff"];
        for (let s = 0; s < w / 5; s++) {
          this.C(x0 + 3 + r() * (w - 8), y0 + 4 + r() * 4, 2, 1, cols[(r() * cols.length) | 0], dy);
        }
      }
    });

    const dec = (delay: number) => clamp((t - T_DECOR - delay) / 0.75);
    const d0 = dys[0];
    const d1 = dys[1];
    const d2 = dys[2];

    // Tier 0: Grand HOA Ribbon + Berries
    if (!Number.isNaN(d0)) {
      const rp = dec(0);
      if (rp > 0) {
        const slide = (1 - easeOutCubic(rp)) * 56;
        const dy = d0 + slide;
        ctx.globalAlpha = rp;
        const rw = CAKE_TIERS[0].w;
        this.C(-rw / 2, -40, rw, 30, INK, dy);
        this.C(-rw / 2, -38, rw, 26, "#6ec6ff", dy);
        this.C(-rw / 2, -38, rw, 3, "#a6dcff", dy);
        this.C(-rw / 2, -15, rw, 3, "#4aa3e6", dy);

        for (let x = -rw / 2 + 5; x < rw / 2 - 5; x += 12) {
          if (x > -38 && x < 34) continue;
          this.C(x, -30, 3, 3, "#fff", dy);
          this.C(x + 6, -22, 2, 2, "#d7efff", dy);
        }

        const ts = Math.max(3, Math.round(3.1 * u));
        const tw = 3 * (GLYPH_W + 1) * ts - ts;
        const bx = Math.round(cx - tw / 2);
        const by = Math.round(base - 36 * u + dy);
        const o = Math.max(1, Math.round(ts / 3));
        const word = ["H", "O", "A"];
        for (let pass = 0; pass < 2; pass++) {
          ctx.fillStyle = pass === 0 ? INK : "#fff";
          word.forEach((ch, wi) => {
            const rows = FONT[ch];
            for (let r = 0; r < GLYPH_H; r++)
              for (let c = 0; c < GLYPH_W; c++)
                if (rows[r][c] === "X") {
                  const px = bx + wi * (GLYPH_W + 1) * ts + c * ts;
                  const py = by + r * ts;
                  if (pass === 0) ctx.fillRect(px - o, py - o, ts + 2 * o, ts + 2 * o);
                  else ctx.fillRect(px, py, ts, ts);
                }
          });
        }

        const bump = Math.sin(t * 4.2) > 0 ? 1 : 0;
        const heartScale = Math.max(1, Math.round(u));
        this.spr(tint("h", HEART, "#ff5d8f"), cx - 58 * u, base - 25 * u + dy - bump, heartScale);
        this.spr(tint("h", HEART, "#ff5d8f"), cx + 58 * u, base - 25 * u + dy - bump, heartScale);
        ctx.globalAlpha = 1;
      }

      // Strawberries perched on bottom tier ledge
      const bp = [-90, -76, 76, 90];
      bp.forEach((bxl, i) => {
        const p = dec(0.6 + i * 0.2);
        if (p <= 0) return;
        const by = CAKE_TIERS[0].y0 - 4;
        const drop = -(1 - bounce(p)) * 60;
        this.spr(bake("berry", BERRY, BERRY_PAL), cx + bxl * u, base + by * u + d0 + drop, Math.max(1, Math.round(u)));
      });
    }

    // Tier 1: Ornate Gold Photo Frame (HD photo itself is composited crisply on the HD layer!)
    if (!Number.isNaN(d1)) {
      const frameP = clamp((t - (T_SPOTLIGHT + 0.4)) / 0.75);
      if (frameP > 0) {
        const pop = easeOutBack(frameP);
        const dy = d1 + (1 - pop) * 16;
        const alpha = clamp(frameP * 1.5);
        ctx.globalAlpha = alpha;

        const fx = PHOTO_FRAME.x;
        const fy = PHOTO_FRAME.y;
        const fw = PHOTO_FRAME.w;
        const fh = PHOTO_FRAME.h;

        // Soft drop shadow on sponge
        ctx.globalAlpha = 0.24 * alpha;
        this.C(fx + 2, fy + 3, fw, fh, INK, dy);
        ctx.globalAlpha = alpha;

        // Ornate pixel gold-and-cream photo frame
        this.C(fx - 2, fy - 2, fw + 4, fh + 4, INK, dy);
        this.C(fx, fy, fw, fh, "#ffd166", dy);
        this.C(fx, fy, fw, 2, "#fff6d6", dy);
        this.C(fx, fy, 2, fh, "#fff6d6", dy);
        this.C(fx + fw - 2, fy, 2, fh, "#e2a43b", dy);
        this.C(fx, fy + fh - 2, fw, 2, "#e2a43b", dy);

        // Crisp inner cream mat
        this.C(fx + 3, fy + 3, fw - 6, fh - 6, "#fff8fb", dy);

        // Save exact HD photo placement state for the HD pass!
        const photoReveal = clamp((t - T_PHOTO) / 1.4);
        if (t >= T_PHOTO) {
          this.photoState = { visible: true, alpha, reveal: photoReveal, dy };
        }

        // Corner piping pearls neatly inside the gold frame corners
        const pearls: [number, number][] = [
          [fx + 1, fy + 1],
          [fx + fw - 3, fy + 1],
          [fx + 1, fy + fh - 3],
          [fx + fw - 3, fy + fh - 3],
        ];
        for (const [px, py] of pearls) {
          this.C(px, py, 2, 2, "#fff6fb", dy);
        }

        // Cute pink pixel heart topper at the top-center of the portrait frame
        const heartScale = Math.max(1, Math.round(u * 0.9));
        this.spr(tint("h", HEART, "#ff5d8f"), cx, base + (fy - 1) * u + dy, heartScale);

        // Twinkling sparkle glint on the frame corner
        if (t > T_PHOTO + 0.6) {
          const glint = Math.sin(t * 4.8);
          if (glint > 0.25) {
            this.spr(
              tint("sp", SPARK, "#ffffff"),
              cx + (fx + fw - 2) * u,
              base + (fy + 2) * u + dy,
              Math.max(1, Math.round(u)),
              glint,
            );
          }
        }

        // Lush bakery icing scallops & pixel rosebuds flanking the portrait frame on Tier 1
        for (const side of [-1, 1]) {
          const sx = side * 54;
          this.C(sx - 14, -76, 28, 3, "#ffc2da", dy);
          this.C(sx - 10, -73, 20, 3, "#ff8fb8", dy);
          this.C(sx - 5, -70, 10, 2, "#ff8fb8", dy);
          this.C(sx - 12, -77, 2, 2, "#fff6fb", dy);
          this.C(sx - 1, -71, 2, 2, "#fff6fb", dy);
          this.C(sx + 10, -77, 2, 2, "#fff6fb", dy);
          this.C(sx - 5, -86, 3, 2, "#5bd06a", dy);
          this.C(sx + 2, -86, 3, 2, "#5bd06a", dy);
          this.C(sx - 3, -90, 6, 5, "#ff5d8f", dy);
          this.C(sx - 2, -89, 3, 2, "#ffc2da", dy);
        }

        const tier1Berries = [-62, 62];
        tier1Berries.forEach((bxl, i) => {
          const bp = clamp((t - (T_SPOTLIGHT + 0.65 + i * 0.18)) / 0.55);
          if (bp <= 0) return;
          const drop = -(1 - bounce(bp)) * 45;
          this.spr(
            bake("berry", BERRY, BERRY_PAL),
            cx + bxl * u,
            base + (CAKE_TIERS[1].y0 - 4) * u + d1 + drop,
            Math.max(1, Math.round(u)),
          );
        });

        ctx.globalAlpha = 1;
      }
    }

    // Tier 2: Expressive kawaii face (shy wake-up -> happy blush/wink at photo -> ^ ◡ ^ wish -> joyful celebration!)
    if (!Number.isNaN(d2)) {
      const fp = dec(1.4);
      if (fp > 0) {
        ctx.globalAlpha = fp;
        const dy = d2;
        const isHappyArcEyes =
          (t >= T_BREATH && t < T_BOOM + 1.8) || (t > T_END && Math.sin(t * 1.1) > 0.65);
        const isWink = t >= T_PHOTO + 1.6 && t < T_PHOTO + 2.15;
        const blink = t % 3.6 > 3.45;

        if (isHappyArcEyes) {
          // Adorable joyful ^  ^ eyes
          for (const ex of [-20, 16]) {
            this.C(ex, -130, 1, 2, INK, dy);
            this.C(ex + 1, -132, 2, 2, INK, dy);
            this.C(ex + 3, -130, 1, 2, INK, dy);
          }
        } else {
          const eh = blink ? 1 : 5;
          const ey = blink ? -129 : -132;
          // Left eye
          this.C(-20, ey, 4, eh, INK, dy);
          if (!blink) this.C(-20, ey, 2, 2, "#fff", dy);
          // Right eye (sweet wink right after Hoa's photo reveals!)
          if (isWink) {
            this.C(16, -130, 1, 1, INK, dy);
            this.C(17, -131, 2, 1, INK, dy);
            this.C(19, -130, 1, 1, INK, dy);
          } else {
            this.C(16, ey, 4, eh, INK, dy);
            if (!blink) this.C(16, ey, 2, 2, "#fff", dy);
          }
        }

        // Warm rosy cheeks (brighten slightly when celebrating or looking at Hoa's photo!)
        const blushCol = t >= T_PHOTO ? "#ff88ad" : "#ff9fb8";
        this.C(-32, -125, 8, 3, blushCol, dy);
        this.C(24, -125, 8, 3, blushCol, dy);

        // Cute cat-style smile
        this.C(-5, -126, 1, 1, INK, dy);
        this.C(-4, -125, 3, 1, INK, dy);
        this.C(-1, -126, 1, 1, INK, dy);
        this.C(0, -125, 3, 1, INK, dy);
        this.C(3, -126, 1, 1, INK, dy);
        ctx.globalAlpha = 1;
      }

      // 7 Striped Birthday Candles
      for (let i = 0; i < 7; i++) {
        const rise = easeOutCubic(clamp((t - T_CANDLE - i * 0.2) / 0.65));
        if (rise <= 0) continue;
        const x = -39 + i * 13 - 2;
        const h = CANDLE_HEIGHT * rise;
        const col = CANDLE_COL[i];
        this.C(x - 1, CANDLE_BASE_Y - h - 1, 7, h + 2, INK, d2);
        this.C(x, CANDLE_BASE_Y - h, 5, h, col, d2);
        for (let yy = 3; yy < h - 2; yy += 6) this.C(x, CANDLE_BASE_Y - h + yy, 5, 2, "#fff", d2);
        this.C(x + 2, CANDLE_BASE_Y - h - 4, 1, 3, INK, d2);

        // Flame with warm expanding halo (pulses taller during the suspense breath!)
        const lit = clamp((t - (T_LIGHT + i * LIGHT_GAP)) / 0.35);
        if (lit > 0 && rise >= 1) {
          const fx = cx + (x + 2.5) * u;
          const fy = base + (CANDLE_BASE_Y - h - 8) * u + d2;
          const flick = Math.sin(t * 17 + i * 2);
          const breathBoost = t >= T_BREATH && t < T_BOOM ? 1 + 0.35 * Math.sin((t - T_BREATH) * 6) : 1;
          ctx.globalAlpha = (0.12 + 0.04 * flick) * breathBoost;
          this.disc(Math.round(fx), Math.round(fy), Math.round(16 * u * lit * breathBoost), "#ffd27a");
          ctx.globalAlpha = 0.14 * breathBoost;
          this.disc(Math.round(fx), Math.round(fy), Math.round(9 * u * lit), "#fff1b0");
          ctx.globalAlpha = 1;
          const fr = Math.floor(t * 9 + i) % 2 ? FLAME_A : FLAME_B;
          this.spr(
            bake(fr === FLAME_A ? "fa" : "fb", fr, FLAME_PAL),
            fx,
            fy,
            Math.max(1, Math.round(u)) * (lit > 0.6 ? 1 : 0.6),
          );
        }
      }
    }
  }

  private drawReplay(t: number, target: CanvasRenderingContext2D) {
    const a = clamp((t - T_END) / 0.8);
    const x = this.vw - 26;
    const y = 26 + Math.round(Math.sin(t * 3) * 1.5);
    target.globalAlpha = a;
    this.disc(x, y + 2, 15, "rgba(75,33,69,.35)", target);
    this.disc(x, y, 15, INK, target);
    this.disc(x, y, 13, "#ff8fb8", target);
    this.disc(x, y - 2, 11, "#ffb3d2", target);

    target.fillStyle = "#fff";
    const r = 7;
    for (let d = -20; d < 300; d += 6) {
      const ang = (d * Math.PI) / 180;
      target.fillRect(Math.round(x + Math.cos(ang) * r) - 1, Math.round(y + Math.sin(ang) * r) - 1, 2, 2);
    }
    const ang = (300 * Math.PI) / 180;
    const hx = x + Math.cos(ang) * r;
    const hy = y + Math.sin(ang) * r;
    const tx = -Math.sin(ang);
    const ty = Math.cos(ang);
    const nx = Math.cos(ang);
    const ny = Math.sin(ang);
    const pts: [number, number][] = [
      [hx + tx * 5, hy + ty * 5],
      [hx + nx * 4, hy + ny * 4],
      [hx - nx * 4, hy - ny * 4],
    ];
    for (let py = Math.floor(hy - 7); py <= hy + 7; py++)
      for (let px = Math.floor(hx - 7); px <= hx + 7; px++) {
        if (inTri(px + 0.5, py + 0.5, pts)) target.fillRect(px, py, 1, 1);
      }
    target.globalAlpha = 1;
  }

  /* ------------------------------ balloon sprite -------------------- */
  private makeBalloon(img: HTMLImageElement, ring: string): HTMLCanvasElement {
    const G = img.naturalWidth;
    const B = 4;
    const S = G + B * 2;
    const src = document.createElement("canvas");
    src.width = S;
    src.height = S;
    const sg = src.getContext("2d")!;
    sg.imageSmoothingEnabled = false;
    sg.drawImage(img, B, B);
    const pix = sg.getImageData(0, 0, S, S).data;
    const out = document.createElement("canvas");
    out.width = S;
    out.height = S;
    const og = out.getContext("2d")!;
    const id = og.createImageData(S, S);
    const rr = parseInt(ring.slice(1, 3), 16);
    const rg = parseInt(ring.slice(3, 5), 16);
    const rb = parseInt(ring.slice(5, 7), 16);
    const R = S / 2;
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const dx = x + 0.5 - R;
        const dy = y + 0.5 - R;
        const d = Math.sqrt(dx * dx + dy * dy);
        const i = (y * S + x) * 4;
        if (d > R - 0.2) continue;
        let r: number, g: number, b: number;
        if (d > R - B) {
          const ang = Math.atan2(dy, dx);
          const outer = d > R - 1.2;
          const inner = d < R - B + 1.2;
          const shine = ang < -1.9 && ang > -2.9 && !outer && !inner;
          const shade = dx + dy > R * 0.7 && !outer;
          if (outer) [r, g, b] = [75, 33, 69];
          else if (inner) [r, g, b] = [255, 255, 255];
          else if (shine) [r, g, b] = [255, 255, 255];
          else if (shade) [r, g, b] = [rr * 0.78, rg * 0.78, rb * 0.78];
          else [r, g, b] = [rr, rg, rb];
        } else {
          r = pix[i];
          g = pix[i + 1];
          b = pix[i + 2];
        }
        id.data[i] = r;
        id.data[i + 1] = g;
        id.data[i + 2] = b;
        id.data[i + 3] = 255;
      }
    og.putImageData(id, 0, 0);
    og.fillStyle = "#fff";
    og.fillRect(Math.round(S * 0.26), Math.round(S * 0.12), 3, 1);
    og.fillRect(Math.round(S * 0.26) + 1, Math.round(S * 0.12) - 1, 1, 3);
    return out;
  }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function inTri(px: number, py: number, p: [number, number][]) {
  const s = (a: [number, number], b: [number, number], c: [number, number]) =>
    (a[0] - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (a[1] - c[1]);
  const q: [number, number] = [px, py];
  const d1 = s(q, p[0], p[1]);
  const d2 = s(q, p[1], p[2]);
  const d3 = s(q, p[2], p[0]);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}
