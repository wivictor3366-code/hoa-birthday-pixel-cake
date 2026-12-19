import test from "node:test";
import assert from "node:assert/strict";
import {
  BAL_GAP,
  BUBBLE_DELAY,
  CAKE_TIERS,
  IDOL_GREETINGS,
  LIGHT_GAP,
  PHOTO_FRAME,
  PHOTO_INNER,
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
  getCakeScreenBounds,
} from "./layout";

function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

test("delayed-gratification timeline is strictly ordered and finishes before video duration", () => {
  assert.ok(T_WISH_STAR < T_PLATE);
  assert.ok(T_PLATE < T_TIER[0]);
  assert.ok(T_TIER[0] < T_TIER[1] && T_TIER[1] < T_TIER[2]);
  assert.ok(T_TIER[2] < T_FROST);
  assert.ok(T_FROST < T_DECOR);
  assert.ok(T_DECOR < T_SPOTLIGHT);
  assert.ok(T_SPOTLIGHT < T_PHOTO);
  assert.ok(T_PHOTO < T_CANDLE);
  assert.ok(T_CANDLE < T_HUSH);
  assert.ok(T_HUSH < T_LIGHT);
  assert.ok(T_LIGHT + 6 * LIGHT_GAP < T_BREATH);
  assert.ok(T_BREATH < T_BOOM);
  assert.ok(T_BOOM < T_BAL);
  const lastBubbleTime = T_BAL + 6 * BAL_GAP + BUBBLE_DELAY;
  assert.ok(lastBubbleTime < T_END, `last bubble (${lastBubbleTime}) should appear before T_END (${T_END})`);
  assert.ok(T_END < VIDEO_DURATION);
});

test("all 7 idols have native-language greetings and Vietnamese subtitles", () => {
  assert.equal(IDOL_GREETINGS.length, 7);
  for (const g of IDOL_GREETINGS) {
    assert.ok(g.nativeText.trim().length > 0);
    assert.ok(g.viText.trim().length > 0);
  }
  assert.equal(IDOL_GREETINGS[0].lang, "th"); // Pond
  assert.equal(IDOL_GREETINGS[1].lang, "th"); // Phuwin
  assert.equal(IDOL_GREETINGS[2].lang, "en"); // Martin
  assert.equal(IDOL_GREETINGS[3].lang, "zh"); // James
  assert.equal(IDOL_GREETINGS[4].lang, "ko"); // Juhoon
  assert.equal(IDOL_GREETINGS[5].lang, "ko"); // Seonghyeon
  assert.equal(IDOL_GREETINGS[6].lang, "ko"); // Keonho
});

test("photo frame fits cleanly inside middle cake tier (Tier 1)", () => {
  const tier1 = CAKE_TIERS[1];
  const halfW = tier1.w / 2;
  assert.ok(PHOTO_FRAME.x >= -halfW + 10);
  assert.ok(PHOTO_FRAME.x + PHOTO_FRAME.w <= halfW - 10);
  assert.ok(PHOTO_FRAME.y >= tier1.y0 + 10);
  assert.ok(PHOTO_FRAME.y + PHOTO_FRAME.h <= tier1.y0 + tier1.h - 2);
  assert.ok(PHOTO_INNER.x > PHOTO_FRAME.x);
  assert.ok(PHOTO_INNER.y > PHOTO_FRAME.y);
  assert.ok(PHOTO_INNER.x + PHOTO_INNER.w < PHOTO_FRAME.x + PHOTO_FRAME.w);
  assert.ok(PHOTO_INNER.y + PHOTO_INNER.h < PHOTO_FRAME.y + PHOTO_FRAME.h);
});

test("1920x1080 landscape keeps enlarged cake, 7 balloons, and 7 speech bubbles collision-free", () => {
  const L = computeLayout(1920, 1080);
  assert.equal(L.portrait, false);
  assert.equal(L.vw, 640);
  assert.equal(L.vh, 360);
  assert.equal(L.s, 3);

  const bounds = getCakeScreenBounds(L);
  assert.ok(bounds.plateWidth >= 250);
  assert.ok(bounds.bodyHeight >= 160);
  assert.ok(bounds.photoScreenSize >= 50);

  const r = L.balloonSize / 2;
  assert.equal(L.spots.length, 7);
  assert.equal(L.bubbles.length, 7);

  for (let i = 0; i < 7; i++) {
    const sp = L.spots[i];
    assert.ok(sp.x - r >= 6, `balloon ${i} left clip`);
    assert.ok(sp.x + r <= L.vw - 6, `balloon ${i} right clip`);
    assert.ok(sp.y - r >= L.bannerBottomY + 2, `balloon ${i} overlaps banner`);
    assert.ok(sp.y + r <= L.vh - 6, `balloon ${i} bottom clip`);

    const b = L.bubbles[i];
    assert.ok(b.cx - b.w / 2 >= 4, `bubble ${i} left clip: ${b.cx - b.w / 2}`);
    assert.ok(b.cx + b.w / 2 <= L.vw - 4, `bubble ${i} right clip: ${b.cx + b.w / 2}`);
    assert.ok(b.cy - b.h / 2 >= L.bannerBottomY, `bubble ${i} overlaps banner: ${b.cy - b.h / 2} < ${L.bannerBottomY}`);
    assert.ok(b.cy + b.h / 2 <= L.vh - 4, `bubble ${i} bottom clip: ${b.cy + b.h / 2}`);
  }

  // No two speech bubbles overlap each other
  for (let i = 0; i < 7; i++) {
    for (let j = i + 1; j < 7; j++) {
      const a = L.bubbles[i];
      const b = L.bubbles[j];
      const overlap = rectsOverlap(
        { x: a.cx - a.w / 2, y: a.cy - a.h / 2, w: a.w, h: a.h },
        { x: b.cx - b.w / 2, y: b.cy - b.h / 2, w: b.w, h: b.h },
      );
      assert.equal(overlap, false, `bubbles ${i} and ${j} overlap`);
    }
  }

  // Center balloon clears candle flames
  assert.ok(L.spots[3].y + r <= bounds.flameTopY - 8);
});

test("390x844 mobile portrait keeps cake, balloons, and bubbles in bounds", () => {
  const L = computeLayout(390, 844);
  assert.equal(L.portrait, true);
  const bounds = getCakeScreenBounds(L);
  assert.ok(bounds.plateWidth >= 300);

  const r = L.balloonSize / 2;
  for (let i = 0; i < 7; i++) {
    const sp = L.spots[i];
    const b = L.bubbles[i];
    assert.ok(sp.x - r >= 4);
    assert.ok(sp.x + r <= L.vw - 4);
    assert.ok(sp.y + r <= bounds.flameTopY - 4);
    assert.ok(b.cx - b.w / 2 >= 4);
    assert.ok(b.cx + b.w / 2 <= L.vw - 4);
    assert.ok(b.cy - b.h / 2 >= L.bannerBottomY);
  }
});
