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
// deterministic random
const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

/* ------------------------------------------------------------------ */
/*  timeline (seconds)                                                 */
/* ------------------------------------------------------------------ */
const T_TIER = [0.8, 1.5, 2.2];
const T_FROST = 3.2;
const T_DECOR = 4.0;
const T_CANDLE = 5.0;
const T_LIGHT = 7.4; // the long dark wait ends here
const LIGHT_GAP = 0.6;
const T_BOOM = 12.2; // celebration!
const T_BAL = 12.8;
const BAL_GAP = 0.5;
const T_END = 18.6; // replay icon shows up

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

interface Layout {
  portrait: boolean;
  u: number;
  cx: number;
  base: number;
  oy: number;
  spots: { x: number; y: number }[];
}

export class Show {
  private ctx: CanvasRenderingContext2D;
  private sprites: HTMLCanvasElement[];
  private raf = 0;
  private t0 = 0;
  private last = 0;
  private prevT = -1;
  private vw = 640;
  private vh = 360;
  private s = 2;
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

  constructor(private canvas: HTMLCanvasElement, portraits: HTMLImageElement[]) {
    this.ctx = canvas.getContext("2d")!;
    this.sprites = portraits.map((img, i) => this.makeBalloon(img, RING[i % RING.length]));
    this.wig = portraits.map(() => 0);
    const r = rng(7);
    for (let i = 0; i < 90; i++) this.stars.push({ x: r(), y: r() * 0.7, ph: r() * 6.28, big: r() > 0.85 });
  }

  /* ------------------------------ life-cycle ----------------------- */
  start() {
    this.resize();
    this.restart();
    window.addEventListener("resize", this.onResize);
    this.canvas.addEventListener("pointerdown", this.onDown);
    window.addEventListener("pointermove", this.onMove);
    window.addEventListener("pointerup", this.onUp);
    this.raf = requestAnimationFrame(this.frame);
  }
  stop() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener("resize", this.onResize);
    this.canvas.removeEventListener("pointerdown", this.onDown);
    window.removeEventListener("pointermove", this.onMove);
    window.removeEventListener("pointerup", this.onUp);
  }
  private restart() {
    this.t0 = performance.now();
    this.prevT = -1;
    this.parts = [];
    this.flash = 0;
    this.beat = 0;
    this.wig = this.wig.map(() => 0);
    this.nextFw = T_BOOM + 0.9;
    this.nextRain = T_BOOM;
    this.ended = false;
  }
  private onResize = () => this.resize();

  private resize() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const sL = Math.min(W / 700, H / 360);
    const sP = Math.min(W / 360, H / 640);
    const portrait = sP > sL;
    this.s = portrait ? sP : sL;
    this.vw = Math.ceil(W / this.s);
    this.vh = Math.ceil(H / this.s);
    this.canvas.width = this.vw;
    this.canvas.height = this.vh;
    this.canvas.style.width = "100vw";
    this.canvas.style.height = "100vh";
    const { vw, vh } = this;
    const cx = Math.round(vw / 2);
    const spots: { x: number; y: number }[] = [];
    let u = 1;
    let base: number;
    let oy = 0;
    if (!portrait) {
      oy = Math.round((vh - 360) / 2);
      base = oy + 332;
      const k = Math.min(100, (vw - 120) / 6);
      for (let i = 0; i < 7; i++) {
        const a = (i - 3) / 3;
        spots.push({ x: cx + (i - 3) * k, y: oy + 104 + 64 * a * a + (i % 2 ? 16 : -16) });
      }
    } else {
      u = vh >= 730 ? 1.5 : vh >= 690 ? 1.25 : 1;
      base = vh - 46;
      const rows: [number, number[]][] = [
        [165, [-108, 0, 108]],
        [265, [-54, 54]],
        [365, [-80, 80]],
      ];
      const shift = Math.max(0, Math.round((base - 150 * u - 30 - 417) * 0.6));
      rows.forEach(([y, xs]) => xs.forEach((dx) => spots.push({ x: cx + dx, y: y + shift })));
    }
    this.L = { portrait, u, cx, base, oy, spots };
  }

  /* ------------------------------ input ----------------------------- */
  private toV(e: PointerEvent) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * this.vw, y: ((e.clientY - r.top) / r.height) * this.vh };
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
    if (this.t > T_BOOM) this.burst(p.x, p.y, 30, true, 1);
    else this.sparkle(p.x, p.y, 10);
  };
  private onMove = (e: PointerEvent) => {
    const p = this.toV(e);
    this.pointer.x = p.x;
    this.pointer.y = p.y;
    if (this.t > T_BOOM + 0.5 && this.t - this.lastTrail > 0.045 && (e.pointerType === "mouse" || this.pointer.down)) {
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
      x: 0, y: 0, vx: 0, vy: 0, g: 160, drag: 0.5, life: 2, max: 2, kind: "rect",
      col: "#fff", sz: 3, rot: 0, vr: 0, front: true, ...p,
    } as Particle);
    const q = this.parts[this.parts.length - 1];
    q.max = q.life;
  }
  private sparkle(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      const v = 15 + Math.random() * 40;
      this.add({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 10, g: 30, life: 0.6 + Math.random() * 0.5,
        kind: "star", sz: 1, col: CONFETTI[(Math.random() * CONFETTI.length) | 0],
      });
    }
  }
  private burst(x: number, y: number, n: number, hearts: boolean, power: number) {
    const k = this.vh / 360;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      const v = (60 + Math.random() * 140) * power * Math.max(1, k * 0.7);
      const kind = hearts && i % 4 === 0 ? "heart" : i % 5 === 1 ? "star" : "rect";
      this.add({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 70, g: 170, drag: 1.1, life: 1.8 + Math.random() * 1.4,
        kind, sz: kind === "rect" ? 3 + ((Math.random() * 2) | 0) : 1,
        col: CONFETTI[(Math.random() * CONFETTI.length) | 0], rot: Math.random() * 6, vr: 6 + Math.random() * 10,
      });
    }
  }
  private cannons() {
    const k = Math.max(1, this.vh / 360);
    for (const side of [0, 1]) {
      for (let i = 0; i < 110; i++) {
        const a = side ? Math.PI * (0.64 + Math.random() * 0.2) : Math.PI * (0.36 - Math.random() * 0.2);
        const v = (230 + Math.random() * 260) * k;
        this.add({
          x: side ? this.vw - 6 : 6, y: this.vh - 4, vx: Math.cos(a) * v, vy: -Math.sin(a) * v, g: 190, drag: 0.9,
          life: 3 + Math.random() * 2, kind: i % 6 === 0 ? "heart" : i % 7 === 3 ? "star" : "rect",
          sz: 3 + ((Math.random() * 2) | 0), col: CONFETTI[(Math.random() * CONFETTI.length) | 0],
          rot: Math.random() * 6, vr: 5 + Math.random() * 12,
        });
      }
    }
  }
  private firework() {
    const { vw, vh } = this;
    const x = vw * (0.12 + Math.random() * 0.76);
    const y = this.L.oy + vh * (0.1 + Math.random() * 0.3);
    const c1 = CONFETTI[(Math.random() * 6) | 0];
    const c2 = CONFETTI[(Math.random() * 6) | 0];
    const k = Math.max(1, vh / 360);
    const n = 44;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283;
      const v = (i % 2 ? 62 : 95) * k;
      this.add({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 38, drag: 1.3, life: 1.3 + Math.random() * 0.3,
        kind: "ray", col: i % 2 ? c1 : c2, sz: 2, front: false,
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
    return this.L.base - 150 * this.L.u;
  }

  private update(dt: number, t: number) {
    const L = this.L;
    // candles being lit
    for (let i = 0; i < 7; i++) {
      if (this.crossed(T_LIGHT + i * LIGHT_GAP)) {
        const cx = L.cx + (-36 + i * 12) * L.u;
        this.sparkle(cx, L.base - 142 * L.u, 6);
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
          x: Math.random() * this.vw, y: -6, vx: (Math.random() - 0.5) * 24, vy: (30 + Math.random() * 40) * k, g: 14,
          drag: 0.2, life: 9, kind: Math.random() > 0.9 ? "heart" : "rect", sz: 3 + ((Math.random() * 2) | 0),
          col: CONFETTI[(Math.random() * CONFETTI.length) | 0], rot: Math.random() * 6, vr: 3 + Math.random() * 6,
        });
      }
      if (t >= this.nextFw) {
        this.firework();
        this.nextFw = t + (t < T_END ? 0.9 + Math.random() * 0.7 : 2 + Math.random() * 2);
      }
    }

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
            if (pass === 0) this.ctx.fillRect(lx + c * scale - o, ly + r * scale - o + 1, scale + 2 * o, scale + 2 * o);
            else this.ctx.fillRect(lx + c * scale, ly + r * scale, scale, scale);
          }
      }
      // little highlight
      this.ctx.fillStyle = "rgba(255,255,255,.55)";
      for (let c = 0; c < GLYPH_W; c++) if (rows[0][c] === "X") this.ctx.fillRect(lx + c * scale, ly, scale, Math.max(1, scale >> 2));
    }
  }

  private draw(t: number) {
    const { ctx, vw, vh, L } = this;
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 1;

    // brightness: the room warms up with every candle, then explodes into day
    let litF = 0;
    for (let i = 0; i < 7; i++) litF += clamp((t - (T_LIGHT + i * LIGHT_GAP)) / 0.5);
    let b = 0.04 + 0.26 * (litF / 7);
    b = lerp(b, 1, easeOutCubic(clamp((t - T_BOOM) / 2)));

    // sky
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
    const mx = 40;
    const my = L.oy + 36;
    if (b < 0.98) {
      ctx.globalAlpha = 1 - b;
      this.disc(mx, my, 13, "#fff1b8");
      this.disc(mx + 4, my - 4, 3, "#f3dc98");
      this.disc(mx - 5, my + 6, 2, "#f3dc98");
      this.R(mx - 7, my - 1, 4, 1, INK);
      this.R(mx + 2, my - 1, 4, 1, INK);
      this.R(mx - 9, my + 2, 3, 2, "#ffb3c8");
      this.R(mx + 6, my + 2, 3, 2, "#ffb3c8");
      ctx.globalAlpha = 1;
    }
    if (b > 0.3) {
      ctx.globalAlpha = clamp((b - 0.3) / 0.5);
      const spin = Math.floor(t * 2) % 2;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.283 + (spin ? 0.2 : 0);
        this.R(mx + Math.cos(a) * 19 - 1, my + Math.sin(a) * 19 - 1, 3, 3, "#ffd166");
      }
      this.disc(mx, my, 13, "#ffd166");
      this.disc(mx, my, 11, "#ffe27a");
      this.R(mx - 6, my - 3, 2, 3, INK);
      this.R(mx + 4, my - 3, 2, 3, INK);
      this.R(mx - 8, my + 2, 3, 2, "#ff9fb8");
      this.R(mx + 6, my + 2, 3, 2, "#ff9fb8");
      this.R(mx - 3, my + 3, 6, 1, INK);
      this.R(mx - 4, my + 2, 1, 1, INK);
      this.R(mx + 3, my + 2, 1, 1, INK);
      ctx.globalAlpha = 1;
    }

    // clouds
    if (b > 0.5) {
      ctx.globalAlpha = clamp((b - 0.5) * 2) * 0.95;
      const cl = [
        [0.2, 0.2, 9],
        [0.55, 0.3, 14],
        [0.85, 0.16, 7],
      ];
      cl.forEach(([fx, fy, sp], i) => {
        const x = ((fx * (vw + 160) + t * sp) % (vw + 160)) - 80;
        const y = L.oy + 40 + fy * 150 + (L.portrait ? i * 8 : 0);
        this.disc(x, y, 9, "#fff");
        this.disc(x + 12, y - 5, 12, "#fff");
        this.disc(x + 26, y, 9, "#fff");
        this.R(x - 9, y, 44, 9, "#fff");
        this.R(x - 6, y + 6, 38, 3, "#ffe3f1");
      });
      ctx.globalAlpha = 1;
    }

    // falling heart rain (a wink to the original ascii "matrix" heart)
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

    // ground
    const gy = Math.round(L.base - 4);
    const c1 = mix([58, 34, 92], [255, 190, 222], b);
    const c2 = mix([46, 26, 78], [255, 226, 240], b);
    for (let x = 0; x < vw + 16; x += 16) {
      for (let y = gy, row = 0; y < vh; y += 8, row++) {
        ctx.fillStyle = (Math.floor(x / 16) + row) % 2 ? c1 : c2;
        ctx.fillRect(x - ((row % 2) * 8), y, 16, 8);
      }
    }

    // back-layer particles (fireworks)
    this.drawParts(false);

    // balloons (idol portraits)
    this.drawBalloons(t);

    // cake
    this.drawCake(t);

    // banner
    if (t > T_BOOM + 0.3) {
      const st = T_BOOM + 0.3;
      if (L.portrait) {
        this.text("HAPPY", L.cx, 20, 6, t, st, true);
        this.text("BIRTHDAY", L.cx, 68, 6, t, st + 0.45, true);
      } else {
        this.text("HAPPY BIRTHDAY", L.cx, L.oy + 10, 4, t, st, true);
      }
    }

    // front particles
    this.drawParts(true);

    // flash
    if (this.flash > 0) {
      ctx.globalAlpha = this.flash * 0.85;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, vw, vh);
      ctx.globalAlpha = 1;
    }

    // replay: a single tiny icon, no words
    if (t > T_END) this.drawReplay(t);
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
        // firework ray with a short tail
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
    const S = this.sprites[0]?.width ?? 104;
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
      const bob = p >= 1 ? Math.sin(t * 1.4 + i * 1.3) * 4 : 0;
      const swayX = p >= 1 ? Math.sin(t * 0.9 + i * 2) * 2.5 : 0;
      const w = this.wig[i];
      const sx = this.L.cx;
      const sy = this.candleTop();
      const x = lerp(sx, sp.x, e) + swayX + Math.sin(t * 34) * w * 3;
      const y = lerp(sy, sp.y, e) + bob - Math.sin(clamp(p) * Math.PI) * 18;
      const sc = clamp(p * 2.2) * (1 + w * 0.07 * Math.sin(t * 28));
      const size = S * sc;
      this.balls[i] = { x, y, r: size / 2 };

      // string
      const ax = L.cx + (i - 3) * 9 * L.u;
      const ay = L.base - 120 * L.u;
      const kx = x;
      const ky = y + size / 2 + 4;
      this.ctx.fillStyle = "rgba(255,255,255,.85)";
      const steps = Math.ceil(Math.hypot(kx - ax, ky - ay) * 1.2);
      for (let k = 0; k <= steps; k++) {
        const f = k / steps;
        const px = lerp(kx, ax, f) + Math.sin(f * Math.PI) * (6 + Math.sin(t * 1.5 + i) * 3) * (i % 2 ? 1 : -1);
        const py = lerp(ky, ay, f);
        this.ctx.fillRect(Math.round(px), Math.round(py), 1, 1);
      }
      // balloon (portrait) + knot
      const sprite = this.sprites[i];
      this.ctx.drawImage(sprite, Math.round(x - size / 2), Math.round(y - size / 2), Math.round(size), Math.round(size));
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
    ctx.globalAlpha = 0.18 * plateP;
    this.C(-104, 0, 208, 4, "#000");
    ctx.globalAlpha = 1;
    // plate
    const pd = hopDy + (1 - easeOutCubic(plateP)) * 40;
    this.C(-99, -9, 198, 11, INK, pd);
    this.C(-97, -7, 194, 7, "#fff6fb", pd);
    this.C(-97, -2, 194, 2, "#f1c4da", pd);
    this.C(-90, -6, 30, 1, "#fff", pd);

    const tiers = [
      { w: 176, y0: -50, h: 44 },
      { w: 128, y0: -88, h: 38 },
      { w: 84, y0: -120, h: 32 },
    ];
    const dys: number[] = [];
    tiers.forEach((tr, k) => {
      const p = clamp((t - T_TIER[k]) / 0.75);
      if (p <= 0) {
        dys.push(NaN);
        return;
      }
      const dy = -(1 - bounce(p)) * 320 + hopDy;
      dys.push(dy);
      const { w, y0, h } = tr;
      const x0 = -w / 2;
      this.C(x0 - 2, y0 - 2, w + 4, h + 3, INK, dy);
      this.C(x0, y0, w, h, "#ffe3b3", dy);
      this.C(x0 + w - 7, y0, 7, h, "#f2c58c", dy);
      this.C(x0 + 4, y0 + 13, 2, h - 18, "#fff3d6", dy);
      // frosting top
      this.C(x0, y0, w, 10, "#ff8fb8", dy);
      this.C(x0 + 3, y0 + 2, w - 6, 2, "#ffc2da", dy);
      // drips grow after T_FROST
      const dp = easeOutCubic(clamp((t - T_FROST - k * 0.25) / 0.9));
      const lens = [6, 12, 7, 15, 9, 5, 13, 8, 11, 6];
      let di = 0;
      for (let x = x0; x < x0 + w - 4; x += 8, di++) {
        const len = lens[(di + k * 3) % lens.length] * dp;
        const dw = Math.min(6, x0 + w - 7 - x);
        if (len < 1) continue;
        this.C(x + 1, y0 + 10, dw, len, "#ff8fb8", dy);
        this.C(x + 2, y0 + 10 + len, Math.max(1, dw - 2), 2, "#ff8fb8", dy);
        this.C(x + 2, y0 + 10, 1, len, "#ffc2da", dy);
      }
      // sprinkles
      if (dp > 0.9) {
        const r = rng(31 + k * 7);
        const cols = ["#fff", "#7ae582", "#4cc9f0", "#ffd166", "#b388ff"];
        for (let s = 0; s < w / 5; s++)
          this.C(x0 + 3 + r() * (w - 8), y0 + 4 + r() * 4, 2, 1, cols[(r() * cols.length) | 0], dy);
      }
    });

    // decorations pop in after T_DECOR
    const dec = (delay: number) => clamp((t - T_DECOR - delay) / 0.6);
    const d0 = dys[0];
    const d1 = dys[1];
    if (!Number.isNaN(d0)) {
      const rp = dec(0);
      if (rp > 0) {
        const slide = (1 - easeOutCubic(rp)) * 60;
        const dy = d0 + slide;
        ctx.globalAlpha = rp;
        this.C(-88, -37, 176, 28, INK, dy);
        this.C(-88, -35, 176, 24, "#6ec6ff", dy);
        this.C(-88, -35, 176, 3, "#a6dcff", dy);
        this.C(-88, -14, 176, 3, "#4aa3e6", dy);
        // polka dots
        for (let x = -84; x < 84; x += 12) {
          if (x > -34 && x < 28) continue;
          this.C(x, -27, 3, 3, "#fff", dy);
          this.C(x + 6, -20, 2, 2, "#d7efff", dy);
        }
        // HOA
        const ts = Math.max(3, Math.round(3 * u));
        const tw = 3 * (GLYPH_W + 1) * ts - ts;
        const bx = Math.round(cx - tw / 2);
        const by = Math.round(base + -34 * u + dy);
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
        const bump = Math.sin(t * 4) > 0 ? 1 : 0;
        this.spr(tint("h", HEART, "#ff5d8f"), cx - 52 * u, base + (-24 * u) + dy - bump, Math.max(1, Math.round(u)));
        this.spr(tint("h", HEART, "#ff5d8f"), cx + 52 * u, base + (-24 * u) + dy - bump, Math.max(1, Math.round(u)));
        ctx.globalAlpha = 1;
      }
      // berries on the ledge of tier 1
      const bp = [-76, -62, 62, 76];
      bp.forEach((bxl, i) => {
        const p = dec(0.2 + i * 0.12);
        if (p <= 0) return;
        const by = -50 - 9 + 0;
        const drop = -(1 - bounce(p)) * 60;
        this.spr(bake("berry", BERRY, BERRY_PAL), cx + bxl * u, base + by * u + d0 + drop, Math.max(1, Math.round(u)));
      });
    }
    if (!Number.isNaN(d1)) {
      const fp = dec(0.5);
      if (fp > 0) {
        ctx.globalAlpha = fp;
        const dy = d1;
        const blink = t % 3.4 > 3.25;
        // eyes
        const eh = blink ? 1 : 6;
        const ey = blink ? -67 : -70;
        for (const ex of [-24, 20]) {
          this.C(ex, ey, 4, eh, INK, dy);
          if (!blink) this.C(ex, ey, 2, 2, "#fff", dy);
        }
        this.C(-37, -62, 9, 4, "#ff9fb8", dy);
        this.C(28, -62, 9, 4, "#ff9fb8", dy);
        this.C(-5, -63, 1, 1, INK, dy);
        this.C(-4, -62, 3, 1, INK, dy);
        this.C(-1, -63, 1, 1, INK, dy);
        this.C(0, -62, 3, 1, INK, dy);
        this.C(3, -63, 1, 1, INK, dy);
        ctx.globalAlpha = 1;
      }
    }

    // candles
    const d2 = dys[2];
    if (!Number.isNaN(d2)) {
      for (let i = 0; i < 7; i++) {
        const rise = easeOutCubic(clamp((t - T_CANDLE - i * 0.14) / 0.5));
        if (rise <= 0) continue;
        const x = -36 + i * 12 - 2;
        const h = 20 * rise;
        const col = CANDLE_COL[i];
        this.C(x - 1, -120 - h - 1, 7, h + 2, INK, d2);
        this.C(x, -120 - h, 5, h, col, d2);
        for (let yy = 3; yy < h - 2; yy += 6) this.C(x, -120 - h + yy, 5, 2, "#fff", d2);
        this.C(x + 2, -120 - h - 4, 1, 3, INK, d2);
        // flame
        const lit = clamp((t - (T_LIGHT + i * LIGHT_GAP)) / 0.3);
        if (lit > 0 && rise >= 1) {
          const fx = cx + (x + 2.5) * u;
          const fy = base + (-120 - h - 9) * u + d2;
          const flick = Math.sin(t * 17 + i * 2);
          ctx.globalAlpha = 0.1 + 0.04 * flick;
          this.disc(Math.round(fx), Math.round(fy), Math.round(16 * u * lit), "#ffd27a");
          ctx.globalAlpha = 0.12;
          this.disc(Math.round(fx), Math.round(fy), Math.round(9 * u * lit), "#fff1b0");
          ctx.globalAlpha = 1;
          const fr = Math.floor(t * 9 + i) % 2 ? FLAME_A : FLAME_B;
          this.spr(bake(fr === FLAME_A ? "fa" : "fb", fr, FLAME_PAL), fx, fy, Math.max(1, Math.round(u)) * (lit > 0.6 ? 1 : 0.6));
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
    // arrow head at 300deg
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
          // coloured ring with a dark outer line, shine top-left, shade bottom-right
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
