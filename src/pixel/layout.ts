export interface TierSpec {
  w: number;
  y0: number;
  h: number;
}

export interface RectBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Spot {
  x: number;
  y: number;
}

export interface Layout {
  portrait: boolean;
  vw: number;
  vh: number;
  s: number;
  u: number;
  cx: number;
  base: number;
  oy: number;
  balloonSize: number;
  bannerBottomY: number;
  spots: Spot[];
}

// Timeline constants (seconds)
export const T_TIER = [0.8, 1.5, 2.2] as const;
export const T_FROST = 3.2;
export const T_DECOR = 4.0;
export const T_CANDLE = 5.0;
export const T_LIGHT = 7.4; // candle lighting sequence
export const LIGHT_GAP = 0.6;
export const T_BOOM = 12.2; // celebration burst
export const T_BAL = 12.8;
export const BAL_GAP = 0.5;
export const T_END = 18.6; // replay button appears
export const VIDEO_DURATION = 21.0;

// Enlarged 3-tier cake geometry (cake-local units, origin at plate center, y up is negative)
export const PLATE_W = 232;
export const CAKE_TIERS: readonly TierSpec[] = [
  { w: 204, y0: -54, h: 48 }, // Bottom tier: HOA ribbon + berries
  { w: 160, y0: -120, h: 66 }, // Middle tier: framed portrait showcase
  { w: 108, y0: -150, h: 30 }, // Top tier: kawaii face + candles
] as const;

export const CANDLE_BASE_Y = -150;
export const CANDLE_HEIGHT = 18;
export const FLAME_TOP_Y = -182;

// Portrait frame on Tier 1 (cake-local units, centered horizontally inside Tier 1)
export const PHOTO_FRAME: RectBox = {
  x: -28,
  y: -110,
  w: 56,
  h: 54,
};

export const PHOTO_INNER: RectBox = {
  x: -24,
  y: -106,
  w: 48,
  h: 46,
};

export function computeLayout(W: number, H: number, balloonCount = 7): Layout {
  const sL = Math.min(W / 640, H / 360);
  const sP = Math.min(W / 360, H / 640);
  const portrait = sP > sL;
  const s = portrait ? sP : sL;
  const vw = Math.round(W / s);
  const vh = Math.round(H / s);
  const cx = Math.round(vw / 2);
  const spots: Spot[] = [];

  if (!portrait) {
    const oy = Math.round((vh - 360) / 2);
    const base = Math.min(vh - 16, oy + 342);
    // Bigger cake scale: ~1.12 at 640x360 (1920x1080) and slightly taller on taller screens
    const u = Math.min(1.2, Math.max(1.1, (vh - 34) / 320));
    const balloonSize = 72;
    const bannerBottomY = oy + 38;

    // Graceful wide arch framing the enlarged cake without overlapping banner or cake/flames
    const archX = [-268, -196, -104, 0, 104, 196, 268];
    const archY = [228, 152, 98, 84, 98, 152, 228];
    const maxHalfW = Math.max(240, vw / 2 - balloonSize / 2 - 12);
    const xScale = Math.min(1, maxHalfW / 268);

    for (let i = 0; i < balloonCount; i++) {
      const idx = Math.min(i, archX.length - 1);
      spots.push({
        x: Math.round(cx + archX[idx] * xScale),
        y: Math.round(oy + archY[idx]),
      });
    }

    return { portrait, vw, vh, s, u, cx, base, oy, balloonSize, bannerBottomY, spots };
  }

  // Portrait layout (e.g. 390x844 mobile)
  const oy = 0;
  const base = vh - 34;
  // Make the cake generously fill the portrait width
  const u = Math.min(1.48, (vw - 24) / PLATE_W);
  const balloonSize = 78;
  const bannerBottomY = 98;

  const cakeFlameTopY = base + FLAME_TOP_Y * u;
  const availTop = bannerBottomY + balloonSize / 2 + 10;
  const availBot = cakeFlameTopY - balloonSize / 2 - 16;
  const span = Math.max(120, availBot - availTop);

  const row1Y = Math.round(availTop + span * 0.06);
  const row2Y = Math.round(availTop + span * 0.5);
  const row3Y = Math.round(availTop + span * 0.94);

  const rows: [number, number[]][] = [
    [row1Y, [-110, 0, 110]],
    [row2Y, [-62, 62]],
    [row3Y, [-108, 108]],
  ];
  rows.forEach(([y, xs]) => xs.forEach((dx) => spots.push({ x: cx + dx, y })));

  return { portrait, vw, vh, s, u, cx, base, oy, balloonSize, bannerBottomY, spots };
}

export function getCakeScreenBounds(L: Layout): {
  plateWidth: number;
  bodyHeight: number;
  totalHeightWithFlames: number;
  flameTopY: number;
  photoScreenSize: number;
} {
  return {
    plateWidth: Math.round(PLATE_W * L.u),
    bodyHeight: Math.round(Math.abs(CAKE_TIERS[2].y0) * L.u),
    totalHeightWithFlames: Math.round(Math.abs(FLAME_TOP_Y) * L.u),
    flameTopY: Math.round(L.base + FLAME_TOP_Y * L.u),
    photoScreenSize: Math.round(PHOTO_INNER.w * L.u),
  };
}
