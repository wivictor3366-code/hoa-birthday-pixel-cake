import test from "node:test";
import assert from "node:assert/strict";
import {
  CAKE_TIERS,
  PHOTO_FRAME,
  PHOTO_INNER,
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
  getCakeScreenBounds,
} from "./layout";

test("timeline events are strictly ordered and complete before video duration", () => {
  assert.ok(T_TIER[0] < T_TIER[1] && T_TIER[1] < T_TIER[2]);
  assert.ok(T_TIER[2] < T_FROST);
  assert.ok(T_FROST < T_DECOR);
  assert.ok(T_DECOR < T_CANDLE);
  assert.ok(T_CANDLE < T_LIGHT);
  assert.ok(T_LIGHT < T_BOOM);
  assert.ok(T_BOOM < T_BAL);
  assert.ok(T_BAL < T_END);
  assert.ok(T_END < VIDEO_DURATION);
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

test("1920x1080 landscape uses exact 640x360 virtual grid and enlarged cake", () => {
  const L = computeLayout(1920, 1080);
  assert.equal(L.portrait, false);
  assert.equal(L.vw, 640);
  assert.equal(L.vh, 360);
  assert.equal(L.s, 3);

  const bounds = getCakeScreenBounds(L);
  // Significantly bigger than original 198px plate / 120px cake body
  assert.ok(bounds.plateWidth >= 250, `expected plateWidth >= 250, got ${bounds.plateWidth}`);
  assert.ok(bounds.bodyHeight >= 165, `expected bodyHeight >= 165, got ${bounds.bodyHeight}`);
  assert.ok(bounds.photoScreenSize >= 48, `expected photo >= 48px, got ${bounds.photoScreenSize}`);

  // All 7 balloons stay within viewport bounds and below banner
  const r = L.balloonSize / 2;
  assert.equal(L.spots.length, 7);
  for (const sp of L.spots) {
    assert.ok(sp.x - r >= 8, `balloon left out of bounds: ${sp.x - r}`);
    assert.ok(sp.x + r <= L.vw - 8, `balloon right out of bounds: ${sp.x + r}`);
    assert.ok(sp.y - r >= L.bannerBottomY + 2, `balloon overlaps banner: ${sp.y - r} < ${L.bannerBottomY}`);
    assert.ok(sp.y + r <= L.vh - 8, `balloon bottom out of bounds: ${sp.y + r}`);
  }

  // Center balloon stays clear above candle flames
  const centerBalloon = L.spots[3];
  assert.ok(
    centerBalloon.y + r <= bounds.flameTopY - 8,
    `center balloon overlaps flames: ${centerBalloon.y + r} vs ${bounds.flameTopY}`,
  );
});

test("1440x900 desktop landscape keeps all balloons clear of edges and cake", () => {
  const L = computeLayout(1440, 900);
  assert.equal(L.portrait, false);
  const bounds = getCakeScreenBounds(L);
  const r = L.balloonSize / 2;
  for (const sp of L.spots) {
    assert.ok(sp.x - r >= 6);
    assert.ok(sp.x + r <= L.vw - 6);
    assert.ok(sp.y - r >= L.bannerBottomY);
  }
  assert.ok(L.spots[3].y + r <= bounds.flameTopY - 6);
});

test("390x844 mobile portrait keeps enlarged cake and 7 balloons non-overlapping", () => {
  const L = computeLayout(390, 844);
  assert.equal(L.portrait, true);
  const bounds = getCakeScreenBounds(L);
  assert.ok(bounds.plateWidth >= 300, `expected wide portrait plate, got ${bounds.plateWidth}`);

  const r = L.balloonSize / 2;
  for (const sp of L.spots) {
    assert.ok(sp.x - r >= 4, `portrait balloon left clip: ${sp.x - r}`);
    assert.ok(sp.x + r <= L.vw - 4, `portrait balloon right clip: ${sp.x + r}`);
    assert.ok(sp.y - r >= L.bannerBottomY + 2, `portrait balloon overlaps banner`);
    assert.ok(sp.y + r <= bounds.flameTopY - 6, `portrait balloon overlaps cake flames`);
  }
});
