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
  CAKE_TIERS,
  CANDLE_BASE_Y,
  CANDLE_HEIGHT,
  FLAME_TOP_Y,
  LIGHT_GAP,
  PHOTO_FRAME,
  PHOTO_INNER,
  PLATE_W,
  T_BAL,
  T_BOOM,
  T_CANDLE,
  T_DECOR,
  T_END,
  T_FROST,
  T_LIGHT,
  T_TIER,
  VIDEO_DURATION,
  computeLayout,
  type Layout,
} from "./layout";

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

const NIGHT_TOP: RGB = [17, 10, 46];
const NIGHT_BOT: RGB = [52, 26, 88];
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
  kind: "rect" | "heart" | "star" | "spark" | "ray";
  col: string;
  sz: number;
  rot: number;
  vr: number;
  front: boolean;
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
  private ctx: CanvasRenderingContext2D;
  private sprites: HTMLCanvasElement[];
  private cakePhoto: HTMLImageElement;
  private raf = 0;
  private t0 = 0;
  private last = 0;
  private prevT = -1;
  private vw = 640;
  private vh = 360;
  private L!: Layout;
  private parts: Particle[] = [];
  private flash = 0;
  private beat = 0;
  private wig: number[] = [];
  private nextFw = 0;
  private nextRain = 0;
  private lastTrail = 0;
  private pointer = { x: -99, y: -99, down: false };
  private balls: { x: number; y: number; r: number }[] = [];
  private stars: { x: number; y: number; ph: number; big: boolean }[] = [];
  private t = 0;
  private ended = false;
  private phase = "";
  private rand = rng(2026);
  private captureMode = false;

  constructor(
    private canvas: HTMLCanvasElement,
    portraits: HTMLImageElement[],
    cakePhoto: HTMLImageElement,
  ) {
    this.ctx = canvas.getContext("2d")!;
    this.cakePhoto = cakePhoto;
    this.sprites = portraits.map((img, i) => this.makeBalloon(img, RING[i % RING.length]));
    this.wig = portraits.map(() => 0);
    const r = rng(7);
    for (let i = 0; i < 90; i++) {
      this.stars.push({ x: r(), y: r() * 0.7, ph: r() * 6.28, big: r() > 0.85 });
    }
    const params = new URLSearchParams(window.location.search);
    this.captureMode = params.get("capture") === "1";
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
    this.nextFw = T_BOOM + 0.9;
    this.nextRain = T_BOOM;
    this.ended = false;
    this.rand = rng(2026);
    this.setPhase("build");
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
    this.L = computeLayout(W, H, this.sprites.length);
    this.vw = this.L.vw;
    this.vh = this.L.vh;
    this.canvas.width = this.vw;
    this.canvas.height = this.vh;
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
    const p = this.toV(e);
    this.pointer = { ...p, down: true };
    // replay icon
    if (this.ended && Math.hypot(p.x - (this.vw - 26), p.y - 26) < 18) {
      this.restart();
      return;
    }
    // balloons
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      if (b && Math.hypot(p.x - b.x, p.y - b.y) < b.r) {
        this.wig[i] = 1;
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
      this.burst(fx0 + fw / 2, fy0 + fh / 2, 26, true, 0.95);
      return;
    }
    if (this.t > T_BOOM) this.burst(p.x, p.y, 30, true, 1);
    else this.sparkle(p.x, p.y, 10);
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
    if (this.parts.length > 1100) return;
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

  private sparkle(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = this.rand() * 6.28;
      const v = 15 + this.rand() * 40;
      this.add({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 10,
        g: 30,
        life: 0.6 + this.rand() * 0.5,
        kind: "star",
        sz: 1,
        col: CONFETTI[(this.rand() * CONFETTI.length) | 0],
      });
    }
  }

  private burst(x: number, y: number, n: number, hearts: boolean, power: number) {
    const k = this.vh / 360;
    for (let i = 0; i < n; i++) {
      const a = this.rand() * 6.28;
      const v = (60 + this.rand() * 140) * power * Math.max(1, k * 0.7);
      const kind = hearts && i % 4 === 0 ? "heart" : i % 5 === 1 ? "star" : "rect";
      this.add({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 70,
        g: 170,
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
      for (let i = 0; i < 110; i++) {
        const a = side
          ? Math.PI * (0.64 + this.rand() * 0.2)
          : Math.PI * (0.36 - this.rand() * 0.2);
        const v = (230 + this.rand() * 260) * k;
        this.add({
          x: side ? this.vw - 6 : 6,
          y: this.vh - 4,
          vx: Math.cos(a) * v,
          vy: -Math.sin(a) * v,
          g: 190,
          drag: 0.9,
          life: 3 + this.rand() * 2,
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
    const x = vw * (0.12 + this.rand() * 0.76);
    const y = this.L.oy + vh * (0.1 + this.rand() * 0.26);
    const c1 = CONFETTI[(this.rand() * 6) | 0];
    const c2 = CONFETTI[(this.rand() * 6) | 0];
    const k = Math.max(1, vh / 360);
    const n = 44;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283;
      const v = (i % 2 ? 62 : 95) * k;
      this.add({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        g: 38,
        drag: 1.3,
        life: 1.3 + this.rand() * 0.3,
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
    else this.setPhase("build");

    // candles being lit
    for (let i = 0; i < 7; i++) {
      if (this.crossed(T_LIGHT + i * LIGHT_GAP)) {
        const cx = L.cx + (-39 + i * 13) * L.u;
        this.sparkle(cx, L.base + (CANDLE_BASE_Y - CANDLE_HEIGHT - 4) * L.u, 6);
      }
    }
    if (this.crossed(T_BOOM)) {
      this.flash = 1;
      this.beat = 1;
      this.cannons();
      this.burst(L.cx, this.candleTop(), 60, true, 1.3);
    }
    for (let i = 0; i < this.sprites.length; i++) {
      const a = T_BAL + i * BAL_GAP;
      if (this.crossed(a)) {
        this.beat = 0.7;
        this.burst(L.cx, this.candleTop(), 14, true, 0.7);
      }
      if (this.crossed(a + 0.9)) {
        const sp = L.spots[i];
        this.burst(sp.x, sp.y, 26, true, 0.9);
      }
    }
    if (this.crossed(T_END)) this.ended = true;
    if (t > T_END) this.ended = true;

    // celebration: confetti rain + fireworks
    if (t > T_BOOM) {
      const rate = t < T_END ? 34 : 14;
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
          kind: this.rand() > 0.8 ? "heart" : this.rand() > 0.88 ? "star" : "rect",
          sz: 3 + ((this.rand() * 2) | 0),
          col: CONFETTI[(this.rand() * CONFETTI.length) | 0],
          rot: this.rand() * 6,
          vr: 3 + this.rand() * 7,
        });
      }
      if (t > this.nextFw) {
        this.firework();
        this.nextFw = t + (t < T_END ? 1.0 + this.rand() * 0.9 : 2.6 + this.rand() * 1.8);
      }
    }

    // integrate particles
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
    this.parts = this.parts.filter((p) => p.life > 0 && p.y < this.vh + 20);
    this.flash = Math.max(0, this.flash - dt * 2);
    this.beat = Math.max(0, this.beat - dt * 3);
    this.wig = this.wig.map((w) => Math.max(0, w - dt * 1.6));
  }

  /* ------------------------------ drawing --------------------------- */
  private R(x: number, y: number, w: number, h: number, col: string) {
    this.ctx.fillStyle = col;
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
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

  private spr(c: HTMLCanvasElement, x: number, y: number, scale: number, alpha = 1) {
    const w = c.width * scale;
    const h = c.height * scale;
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(c, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
    this.ctx.globalAlpha = 1;
  }

  private disc(cx: number, cy: number, r: number, col: string) {
    this.ctx.fillStyle = col;
    for (let dy = -r; dy <= r; dy++) {
      const hw = Math.round(Math.sqrt(r * r - dy * dy));
      this.ctx.fillRect(cx - hw, cy + dy, hw * 2 + 1, 1);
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
      const p = clamp((t - start - ci * 0.07) / 0.55);
      ci++;
      if (p <= 0) continue;
      const rows = FONT[ch];
      if (!rows) continue;
      const lx = Math.round(cxp - total / 2 + k * adv);
      let ly = Math.round(y - (1 - bounce(p)) * 90);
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
      // top highlight
      this.ctx.fillStyle = "rgba(255,255,255,.55)";
      for (let c = 0; c < GLYPH_W; c++) {
        if (rows[0][c] === "X") this.ctx.fillRect(lx + c * scale, ly, scale, Math.max(1, scale >> 2));
      }
    }
  }

  private draw(t: number) {
    const { ctx, vw, vh, L } = this;
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;

    // brightness: warms up with each lit candle, then bursts into daytime
    let litF = 0;
    for (let i = 0; i < 7; i++) litF += clamp((t - (T_LIGHT + i * LIGHT_GAP)) / 0.5);
    let b = 0.04 + 0.26 * (litF / 7);
    b = lerp(b, 1, easeOutCubic(clamp((t - T_BOOM) / 2)));

    // sky gradient bands
    for (let y = 0; y < vh; y += 4) {
      ctx.fillStyle = mix(
        [lerp(NIGHT_TOP[0], DAY_TOP[0], b), lerp(NIGHT_TOP[1], DAY_TOP[1], b), lerp(NIGHT_TOP[2], DAY_TOP[2], b)],
        [lerp(NIGHT_BOT[0], DAY_BOT[0], b), lerp(NIGHT_BOT[1], DAY_BOT[1], b), lerp(NIGHT_BOT[2], DAY_BOT[2], b)],
        y / vh,
      );
      ctx.fillRect(0, y, vw, 4);
    }

    // stars
    const sa = Math.pow(1 - b, 1.3);
    if (sa > 0.02) {
      for (const st of this.stars) {
        const a = sa * (0.45 + 0.55 * Math.sin(t * 2.2 + st.ph));
        if (a < 0.05) continue;
        ctx.globalAlpha = a;
        if (st.big) this.spr(tint("sp", SPARK, "#fff6c8"), st.x * vw, st.y * vh, 1);
        else this.R(st.x * vw, st.y * vh, 1, 1, "#fff6c8");
      }
      ctx.globalAlpha = 1;
    }

    // moon -> sun
    const mx = 34;
    const my = L.oy + 34;
    if (b < 0.98) {
      ctx.globalAlpha = 1 - b;
      this.disc(mx, my, 12, "#fff1b8");
      this.disc(mx + 4, my - 4, 3, "#f3dc98");
      this.disc(mx - 5, my + 5, 2, "#f3dc98");
      this.R(mx - 6, my - 1, 4, 1, INK);
      this.R(mx + 2, my - 1, 4, 1, INK);
      this.R(mx - 8, my + 2, 3, 2, "#ffb3c8");
      this.R(mx + 5, my + 2, 3, 2, "#ffb3c8");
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

    // clouds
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

    // falling pixel heart rain
    const rainA = clamp(t / 1.2) * (1 - clamp((t - T_LIGHT) / 4)) * 0.55;
    if (rainA > 0.02) {
      const cols = Math.ceil(vw / 16);
      const hs = bake("hs-pink", HEART_S.map((r) => r.replace(/X/g, "P")), { P: "#ff78b4" });
      const ms = bake("hs-mint", HEART_S.map((r) => r.replace(/X/g, "P")), { P: "#78ffc8" });
      const r = rng(11);
      for (let c = 0; c < cols; c++) {
        const sp = 26 + r() * 46;
        const ph = r() * (vh + 80);
        const head = ((ph + sp * t) % (vh + 80)) - 40;
        const mint = r() > 0.5;
        ctx.globalAlpha = rainA;
        this.spr(mint ? ms : hs, c * 16 + 8, head, 1);
        for (let k = 1; k < 7; k++) {
          ctx.globalAlpha = rainA * (1 - k / 7) * 0.7;
          this.R(c * 16 + 7, head - 4 - k * 5, 2, 2, mint ? "#78ffc8" : "#ff78b4");
        }
      }
      ctx.globalAlpha = 1;
    }

    // checkered floor
    const gy = Math.round(L.base - 4);
    const c1 = mix([58, 34, 92], [255, 190, 222], b);
    const c2 = mix([46, 26, 78], [255, 226, 240], b);
    for (let x = 0; x < vw + 16; x += 16) {
      for (let y = gy, row = 0; y < vh; y += 8, row++) {
        ctx.fillStyle = (Math.floor(x / 16) + row) % 2 ? c1 : c2;
        ctx.fillRect(x - (row % 2) * 8, y, 16, 8);
      }
    }

    // back-layer particles (fireworks)
    this.drawParts(false);

    // balloons (idol portraits)
    this.drawBalloons(t);

    // enlarged cake with portrait medallion
    this.drawCake(t);

    // banner
    if (t > T_BOOM + 0.3) {
      const st = T_BOOM + 0.3;
      if (L.portrait) {
        this.text("HAPPY", L.cx, 18, 5, t, st, true);
        this.text("BIRTHDAY", L.cx, 60, 5, t, st + 0.45, true);
      } else {
        this.text("HAPPY BIRTHDAY", L.cx, L.oy + 8, 4, t, st, true);
      }
    }

    // front particles
    this.drawParts(true);

    // celebration flash
    if (this.flash > 0) {
      ctx.globalAlpha = this.flash * 0.85;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, vw, vh);
      ctx.globalAlpha = 1;
    }

    // replay icon (only outside capture mode after T_END)
    if (t > T_END && !this.captureMode) this.drawReplay(t);
  }

  private drawParts(front: boolean) {
    const ctx = this.ctx;
    for (const p of this.parts) {
      if (p.front !== front) continue;
      const a = clamp(p.life / Math.min(0.6, p.max));
      ctx.globalAlpha = a;
      if (p.kind === "rect") {
        const w = Math.max(1, Math.round(Math.abs(Math.cos(p.rot)) * p.sz));
        const h = Math.max(1, Math.round(p.sz * 0.7 + Math.abs(Math.sin(p.rot)) * 1.5));
        this.R(p.x, p.y, w, h, p.col);
      } else if (p.kind === "heart") {
        this.spr(tint("h", HEART, p.col), p.x, p.y, 1);
      } else if (p.kind === "star") {
        if (p.sz >= 3) this.spr(tint("st", STAR, p.col), p.x, p.y, 1);
        else this.spr(tint("sp", SPARK, p.col), p.x, p.y, 1);
      } else {
        this.R(p.x, p.y, 2, 2, p.col);
        ctx.globalAlpha = a * 0.55;
        this.R(p.x - p.vx * 0.035, p.y - p.vy * 0.035, 2, 2, p.col);
        ctx.globalAlpha = a * 0.25;
        this.R(p.x - p.vx * 0.07, p.y - p.vy * 0.07, 1, 1, p.col);
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawBalloons(t: number) {
    const L = this.L;
    const n = this.sprites.length;
    const S = L.balloonSize;
    this.balls = [];
    const order = Array.from({ length: n }, (_, i) => i);
    // centre balloons in front
    order.sort((a, b) => Math.abs(b - 3) - Math.abs(a - 3));
    for (const i of order) {
      const tr = t - (T_BAL + i * BAL_GAP);
      if (tr <= 0) continue;
      const p = clamp(tr / 1.0);
      const e = easeOutBack(p);
      const sp = L.spots[i];
      const bob = p >= 1 ? Math.sin(t * 1.4 + i * 1.3) * 3.5 : 0;
      const swayX = p >= 1 ? Math.sin(t * 0.9 + i * 2) * 2.0 : 0;
      const w = this.wig[i];
      const sx = L.cx;
      const sy = this.candleTop();
      const x = lerp(sx, sp.x, e) + swayX + Math.sin(t * 34) * w * 3;
      const y = lerp(sy, sp.y, e) + bob - Math.sin(clamp(p) * Math.PI) * 16;
      const sc = clamp(p * 2.2) * (1 + w * 0.07 * Math.sin(t * 28));
      const size = S * sc;
      this.balls[i] = { x, y, r: size / 2 };

      // string tied into the cake in a natural bouquet fan
      const distFromCenter = Math.abs(i - 3);
      const ax = L.cx + (i - 3) * 12 * L.u;
      const ay = L.base + (CANDLE_BASE_Y + distFromCenter * 10) * L.u + 4;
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

      // balloon (portrait) + knot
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
    const hop = -Math.round(Math.sin(clamp(1 - this.beat) * Math.PI) * 4 * (this.beat > 0 ? 1 : 0));
    const hopDy = this.beat > 0 ? hop : 0;

    // shadow
    const plateP = clamp((t - 0.3) / 0.5);
    if (plateP <= 0) return;
    ctx.globalAlpha = 0.2 * plateP;
    this.C(-(PLATE_W / 2) - 6, 0, PLATE_W + 12, 4, "#000");
    ctx.globalAlpha = 1;

    // plate
    const pd = hopDy + (1 - easeOutCubic(plateP)) * 40;
    const halfPlate = PLATE_W / 2;
    this.C(-halfPlate, -9, PLATE_W, 11, INK, pd);
    this.C(-halfPlate + 2, -7, PLATE_W - 4, 7, "#fff6fb", pd);
    this.C(-halfPlate + 2, -2, PLATE_W - 4, 2, "#f1c4da", pd);
    this.C(-halfPlate + 10, -6, 38, 1, "#fff", pd);

    const dys: number[] = [];
    CAKE_TIERS.forEach((tr, k) => {
      const p = clamp((t - T_TIER[k]) / 0.75);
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

      // Drips grow after T_FROST
      const dp = easeOutCubic(clamp((t - T_FROST - k * 0.25) / 0.9));
      const lens = [6, 12, 7, 15, 9, 5, 13, 8, 11, 6];
      let di = 0;
      for (let x = x0; x < x0 + w - 4; x += 8, di++) {
        let maxLen = lens[(di + k * 3) % lens.length];
        // Keep central frosting drips delicate on Tier 1 so they frame (not cover) the portrait medallion
        if (k === 1 && x > PHOTO_FRAME.x - 8 && x < PHOTO_FRAME.x + PHOTO_FRAME.w + 2) {
          maxLen = 2 + (di % 2);
        }
        // Keep top-tier central drips clear of the kawaii eyes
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

      // Colorful sprinkles
      if (dp > 0.9) {
        const r = rng(31 + k * 7);
        const cols = ["#fff", "#7ae582", "#4cc9f0", "#ffd166", "#b388ff"];
        for (let s = 0; s < w / 5; s++) {
          this.C(x0 + 3 + r() * (w - 8), y0 + 4 + r() * 4, 2, 1, cols[(r() * cols.length) | 0], dy);
        }
      }
    });

    // Decorations pop in after T_DECOR
    const dec = (delay: number) => clamp((t - T_DECOR - delay) / 0.6);
    const d0 = dys[0];
    const d1 = dys[1];
    const d2 = dys[2];

    // Tier 0: Grand HOA Ribbon + Berries
    if (!Number.isNaN(d0)) {
      const rp = dec(0);
      if (rp > 0) {
        const slide = (1 - easeOutCubic(rp)) * 60;
        const dy = d0 + slide;
        ctx.globalAlpha = rp;
        const rw = CAKE_TIERS[0].w;
        this.C(-rw / 2, -40, rw, 30, INK, dy);
        this.C(-rw / 2, -38, rw, 26, "#6ec6ff", dy);
        this.C(-rw / 2, -38, rw, 3, "#a6dcff", dy);
        this.C(-rw / 2, -15, rw, 3, "#4aa3e6", dy);

        // Polka dots
        for (let x = -rw / 2 + 5; x < rw / 2 - 5; x += 12) {
          if (x > -38 && x < 34) continue;
          this.C(x, -30, 3, 3, "#fff", dy);
          this.C(x + 6, -22, 2, 2, "#d7efff", dy);
        }

        // Bold HOA lettering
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

        // Bouncing flanking hearts
        const bump = Math.sin(t * 4) > 0 ? 1 : 0;
        const heartScale = Math.max(1, Math.round(u));
        this.spr(tint("h", HEART, "#ff5d8f"), cx - 58 * u, base - 25 * u + dy - bump, heartScale);
        this.spr(tint("h", HEART, "#ff5d8f"), cx + 58 * u, base - 25 * u + dy - bump, heartScale);
        ctx.globalAlpha = 1;
      }

      // Strawberries perched on the bottom tier ledge
      const bp = [-90, -76, 76, 90];
      bp.forEach((bxl, i) => {
        const p = dec(0.2 + i * 0.1);
        if (p <= 0) return;
        const by = CAKE_TIERS[0].y0 - 4;
        const drop = -(1 - bounce(p)) * 60;
        this.spr(bake("berry", BERRY, BERRY_PAL), cx + bxl * u, base + by * u + d0 + drop, Math.max(1, Math.round(u)));
      });
    }

    // Tier 1: Grand Framed Portrait Image on the enlarged cake
    if (!Number.isNaN(d1)) {
      const pp = dec(0.18);
      if (pp > 0) {
        const pop = easeOutBack(pp);
        const dy = d1 + (1 - pop) * 18;
        ctx.globalAlpha = clamp(pp * 1.4);

        const fx = PHOTO_FRAME.x;
        const fy = PHOTO_FRAME.y;
        const fw = PHOTO_FRAME.w;
        const fh = PHOTO_FRAME.h;

        // Soft drop shadow on sponge
        ctx.globalAlpha = 0.24 * clamp(pp * 1.4);
        this.C(fx + 2, fy + 3, fw, fh, INK, dy);
        ctx.globalAlpha = clamp(pp * 1.4);

        // Ornate pixel gold-and-cream photo frame
        this.C(fx - 2, fy - 2, fw + 4, fh + 4, INK, dy);
        this.C(fx, fy, fw, fh, "#ffd166", dy);
        this.C(fx, fy, fw, 2, "#fff6d6", dy);
        this.C(fx, fy, 2, fh, "#fff6d6", dy);
        this.C(fx + fw - 2, fy, 2, fh, "#e2a43b", dy);
        this.C(fx, fy + fh - 2, fw, 2, "#e2a43b", dy);

        // Crisp inner white mat
        this.C(fx + 3, fy + 3, fw - 6, fh - 6, "#fff8fb", dy);

        // Draw the pixelated portrait crisp inside the frame
        const px0 = Math.round(cx + PHOTO_INNER.x * u);
        const py0 = Math.round(base + PHOTO_INNER.y * u + dy);
        const pw = Math.round(PHOTO_INNER.w * u);
        const ph = Math.round(PHOTO_INNER.h * u);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.cakePhoto, px0, py0, pw, ph);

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

        // Twinkling sparkle glint on the frame corner after celebration starts
        if (t > T_BOOM) {
          const glint = Math.sin(t * 5.2);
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
          // Delicate pink frosting swag
          this.C(sx - 14, -76, 28, 3, "#ffc2da", dy);
          this.C(sx - 10, -73, 20, 3, "#ff8fb8", dy);
          this.C(sx - 5, -70, 10, 2, "#ff8fb8", dy);
          // Cream icing pearls along the swag
          this.C(sx - 12, -77, 2, 2, "#fff6fb", dy);
          this.C(sx - 1, -71, 2, 2, "#fff6fb", dy);
          this.C(sx + 10, -77, 2, 2, "#fff6fb", dy);
          // Tiny pixel rosebud with mint leaves above swag
          this.C(sx - 5, -86, 3, 2, "#5bd06a", dy);
          this.C(sx + 2, -86, 3, 2, "#5bd06a", dy);
          this.C(sx - 3, -90, 6, 5, "#ff5d8f", dy);
          this.C(sx - 2, -89, 3, 2, "#ffc2da", dy);
        }
        const tier1Berries = [-62, 62];
        tier1Berries.forEach((bxl, i) => {
          const bp = dec(0.45 + i * 0.14);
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

    // Tier 2: Cute blinking kawaii face on the top tier
    if (!Number.isNaN(d2)) {
      const fp = dec(0.5);
      if (fp > 0) {
        ctx.globalAlpha = fp;
        const dy = d2;
        const blink = t % 3.4 > 3.25;
        const eh = blink ? 1 : 5;
        const ey = blink ? -129 : -132;
        for (const ex of [-20, 16]) {
          this.C(ex, ey, 4, eh, INK, dy);
          if (!blink) this.C(ex, ey, 2, 2, "#fff", dy);
        }
        this.C(-32, -125, 8, 3, "#ff9fb8", dy);
        this.C(24, -125, 8, 3, "#ff9fb8", dy);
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
        const rise = easeOutCubic(clamp((t - T_CANDLE - i * 0.14) / 0.5));
        if (rise <= 0) continue;
        const x = -39 + i * 13 - 2;
        const h = CANDLE_HEIGHT * rise;
        const col = CANDLE_COL[i];
        this.C(x - 1, CANDLE_BASE_Y - h - 1, 7, h + 2, INK, d2);
        this.C(x, CANDLE_BASE_Y - h, 5, h, col, d2);
        for (let yy = 3; yy < h - 2; yy += 6) this.C(x, CANDLE_BASE_Y - h + yy, 5, 2, "#fff", d2);
        this.C(x + 2, CANDLE_BASE_Y - h - 4, 1, 3, INK, d2);

        // Flame
        const lit = clamp((t - (T_LIGHT + i * LIGHT_GAP)) / 0.3);
        if (lit > 0 && rise >= 1) {
          const fx = cx + (x + 2.5) * u;
          const fy = base + (CANDLE_BASE_Y - h - 8) * u + d2;
          const flick = Math.sin(t * 17 + i * 2);
          ctx.globalAlpha = 0.1 + 0.04 * flick;
          this.disc(Math.round(fx), Math.round(fy), Math.round(15 * u * lit), "#ffd27a");
          ctx.globalAlpha = 0.12;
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

  private drawReplay(t: number) {
    const ctx = this.ctx;
    const a = clamp((t - T_END) / 0.8);
    const x = this.vw - 26;
    const y = 26 + Math.round(Math.sin(t * 3) * 1.5);
    ctx.globalAlpha = a;
    this.disc(x, y + 2, 15, "rgba(75,33,69,.35)");
    this.disc(x, y, 15, INK);
    this.disc(x, y, 13, "#ff8fb8");
    this.disc(x, y - 2, 11, "#ffb3d2");

    // circular arrow
    ctx.fillStyle = "#fff";
    const r = 7;
    for (let d = -20; d < 300; d += 6) {
      const ang = (d * Math.PI) / 180;
      ctx.fillRect(Math.round(x + Math.cos(ang) * r) - 1, Math.round(y + Math.sin(ang) * r) - 1, 2, 2);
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
        if (inTri(px + 0.5, py + 0.5, pts)) ctx.fillRect(px, py, 1, 1);
      }
    ctx.globalAlpha = 1;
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
    // tiny sparkle on the balloon
    og.fillStyle = "#fff";
    og.fillRect(Math.round(S * 0.26), Math.round(S * 0.12), 3, 1);
    og.fillRect(Math.round(S * 0.26) + 1, Math.round(S * 0.12) - 1, 1, 3);
    return out;
  }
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
