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

export interface IdolGreeting {
  id: string;
  nativeText: string;
  viText: string;
  lang: "th" | "en" | "zh" | "ko";
}

export interface BubblePlacement {
  cx: number;
  cy: number;
  w: number;
  h: number;
  tailSide: "bottom" | "top";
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
  bubbles: BubblePlacement[];
}

// Release order matches PORTRAITS = [pond, phuwin, martin, james, juhoon, seonghyeon, keonho]
export const IDOL_GREETINGS: readonly IdolGreeting[] = [
  { id: "pond", nativeText: "สุขสันต์วันเกิด!", viText: "Chúc mừng sinh nhật!", lang: "th" },
  { id: "phuwin", nativeText: "มีความสุขนะ!", viText: "Luôn vui vẻ nhé!", lang: "th" },
  { id: "martin", nativeText: "Happy B-day!", viText: "Sinh nhật vui nhé!", lang: "en" },
  { id: "james", nativeText: "生日快乐!", viText: "Chúc mừng sinh nhật!", lang: "zh" },
  { id: "juhoon", nativeText: "생일 축하해!", viText: "Chúc mừng sinh nhật!", lang: "ko" },
  { id: "seonghyeon", nativeText: "행복해 호아!", viText: "Hạnh phúc nhé Hoa!", lang: "ko" },
  { id: "keonho", nativeText: "축하해 화!", viText: "Chúc mừng Hoa nha!", lang: "ko" },
] as const;

// Timeline constants (seconds) — deeply paced for warm, heartfelt delayed gratification
export const T_WISH_STAR = 1.8; // golden star arcs down in the quiet starry night
export const T_PLATE = 4.2; // porcelain plate glides in
export const T_TIER = [5.6, 7.2, 8.8] as const; // weighty, unhurried cake tier drops
export const T_FROST = 10.2; // pink frosting drips ooze slowly + sprinkles rain
export const T_DECOR = 12.2; // HOA ribbon unfurls, strawberries & cute face wake up
export const T_SPOTLIGHT = 14.8; // warm golden spotlight beam descends on Tier 1
export const T_PHOTO = 15.6; // Hoa's crisp unpixelated HD photo shimmers into view
export const T_CANDLE = 18.8; // 7 striped candles rise slowly
export const T_HUSH = 20.6; // room dims tenderly before candle lighting
export const T_LIGHT = 21.6; // candles ignite one by one (musical buildup!)
export const LIGHT_GAP = 0.85; // 7th candle lights at 26.7s
export const T_BREATH = 27.5; // warm anticipation pulse & cute wish crouch
export const T_BOOM = 28.6; // sunrise, confetti cannons, fireworks & banner!
export const T_BAL = 29.5; // idol portrait balloons launch one by one
export const BAL_GAP = 0.82; // 7th balloon launches at 34.42s
export const BUBBLE_DELAY = 1.25; // speech bubble pops softly right after each balloon settles
export const T_END = 38.2; // replay button appears
export const VIDEO_DURATION = 42.0; // full 42-second HD celebration video

// Enlarged 3-tier cake geometry (cake-local units, origin at plate center, y up is negative)
export const PLATE_W = 232;
export const CAKE_TIERS: readonly TierSpec[] = [
  { w: 204, y0: -54, h: 48 }, // Bottom tier: HOA ribbon + berries
  { w: 160, y0: -120, h: 66 }, // Middle tier: unpixelated HD portrait showcase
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
  const bubbles: BubblePlacement[] = [];

  if (!portrait) {
    const oy = Math.round((vh - 360) / 2);
    const base = Math.min(vh - 14, oy + 344);
    // Grand, commanding cake scale
    const u = Math.min(1.18, Math.max(1.08, (vh - 34) / 326));
    const balloonSize = 62;
    const bannerBottomY = oy + 34;

    // 7-balloon arch designed with generous dedicated slots for multilingual speech bubbles
    const archX = [-260, -200, -114, 0, 114, 200, 260];
    const archY = [254, 178, 116, 100, 116, 178, 254];
    const maxHalfW = Math.max(240, vw / 2 - balloonSize / 2 - 14);
    const xScale = Math.min(1, maxHalfW / 260);

    const bubbleW = 104;
    const bubbleH = 25;

    for (let i = 0; i < balloonCount; i++) {
      const idx = Math.min(i, archX.length - 1);
      const bx = Math.round(cx + archX[idx] * xScale);
      const by = Math.round(oy + archY[idx]);
      spots.push({ x: bx, y: by });

      // Outer balloons (0 & 6) place bubbles neatly below them so they never touch balloons 1 & 5
      if (idx === 0 || idx === 6) {
        const clampedX = Math.max(bubbleW / 2 + 8, Math.min(vw - bubbleW / 2 - 8, bx + (idx === 0 ? 8 : -8)));
        bubbles.push({
          cx: Math.round(clampedX),
          cy: Math.round(by + balloonSize / 2 + bubbleH / 2 + 8),
          w: bubbleW,
          h: bubbleH,
          tailSide: "top",
        });
      } else {
        const shiftX = idx === 1 ? -10 : idx === 5 ? 10 : 0;
        const clampedX = Math.max(bubbleW / 2 + 8, Math.min(vw - bubbleW / 2 - 8, bx + shiftX));
        bubbles.push({
          cx: Math.round(clampedX),
          cy: Math.round(by - balloonSize / 2 - bubbleH / 2 - 5),
          w: bubbleW,
          h: bubbleH,
          tailSide: "bottom",
        });
      }
    }

    return { portrait, vw, vh, s, u, cx, base, oy, balloonSize, bannerBottomY, spots, bubbles };
  }

  // Portrait layout (e.g. 390x844 mobile)
  const oy = 0;
  const base = vh - 32;
  const u = Math.min(1.44, (vw - 24) / PLATE_W);
  const balloonSize = 66;
  const bannerBottomY = 96;
  const bubbleW = 102;
  const bubbleH = 25;

  const cakeFlameTopY = base + FLAME_TOP_Y * u;
  const availTop = bannerBottomY + bubbleH + balloonSize / 2 + 12;
  const availBot = cakeFlameTopY - balloonSize / 2 - 14;
  const span = Math.max(150, availBot - availTop);

  const row1Y = Math.round(availTop + span * 0.04);
  const row2Y = Math.round(availTop + span * 0.52);
  const row3Y = Math.round(availTop + span * 0.96);

  const rows: [number, number[]][] = [
    [row1Y, [-114, 0, 114]],
    [row2Y, [-70, 70]],
    [row3Y, [-108, 108]],
  ];
  rows.forEach(([y, xs]) =>
    xs.forEach((dx) => {
      const bx = cx + dx;
      spots.push({ x: bx, y });
      const clampedX = Math.max(bubbleW / 2 + 6, Math.min(vw - bubbleW / 2 - 6, bx));
      bubbles.push({
        cx: Math.round(clampedX),
        cy: Math.round(y - balloonSize / 2 - bubbleH / 2 - 5),
        w: bubbleW,
        h: bubbleH,
        tailSide: "bottom",
      });
    }),
  );

  return { portrait, vw, vh, s, u, cx, base, oy, balloonSize, bannerBottomY, spots, bubbles };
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
