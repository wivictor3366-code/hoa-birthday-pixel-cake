// Tiny hand-made pixel art: a 5x7 font, cute emoji-like sprites and helpers.

export const GLYPH_W = 5;
export const GLYPH_H = 7;

export const FONT: Record<string, string[]> = {
  H: ["X...X", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
  A: [".XXX.", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
  P: ["XXXX.", "X...X", "X...X", "XXXX.", "X....", "X....", "X...."],
  Y: ["X...X", "X...X", ".X.X.", "..X..", "..X..", "..X..", "..X.."],
  B: ["XXXX.", "X...X", "X...X", "XXXX.", "X...X", "X...X", "XXXX."],
  I: [".XXX.", "..X..", "..X..", "..X..", "..X..", "..X..", ".XXX."],
  R: ["XXXX.", "X...X", "X...X", "XXXX.", "X.X..", "X..X.", "X...X"],
  T: ["XXXXX", "..X..", "..X..", "..X..", "..X..", "..X..", "..X.."],
  D: ["XXXX.", "X...X", "X...X", "X...X", "X...X", "X...X", "XXXX."],
  O: [".XXX.", "X...X", "X...X", "X...X", "X...X", "X...X", ".XXX."],
  "!": ["..X..", "..X..", "..X..", "..X..", "..X..", ".....", "..X.."],
};

export type Palette = Record<string, string>;

const cache = new Map<string, HTMLCanvasElement>();

/** Bake an ASCII-art sprite into a canvas so it can be stamped quickly. */
export function bake(key: string, rows: string[], pal: Palette): HTMLCanvasElement {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = rows[0].length;
  c.height = rows.length;
  const g = c.getContext("2d")!;
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === "." || ch === " " || !pal[ch]) continue;
      g.fillStyle = pal[ch];
      g.fillRect(x, y, 1, 1);
    }
  });
  cache.set(key, c);
  return c;
}

export const HEART = ["..XX.XX..", ".XXXXXXX.", "XXXXXXXXX", "XXXXXXXXX", ".XXXXXXX.", "..XXXXX..", "...XXX...", "....X...."];
export const HEART_S = [".X.X.", "XXXXX", "XXXXX", ".XXX.", "..X.."];
export const STAR = ["...X...", "...X...", "..XXX..", "XXXXXXX", ".XXXXX.", "..XXX..", ".XX.XX.", ".X...X."];
export const SPARK = ["..X..", ".XXX.", "XXXXX", ".XXX.", "..X.."];

export const BERRY = [
  "..GGG..",
  ".KRRRK.",
  "KRRWRRK",
  "KRWRRWK",
  "KRRRWRK",
  ".KRRRK.",
  "..KKK..",
];

export const FLAME_A = ["..O..", "..O..", ".OOO.", ".OYO.", "OOYOO", "OYYYO", ".OOO."];
export const FLAME_B = ["...O.", "..OO.", ".OOO.", ".OYO.", "OOYOO", "OYYYO", ".OOO."];
export const FLAME_PAL: Palette = { O: "#ff8a3d", Y: "#ffe27a" };
export const BERRY_PAL: Palette = { G: "#5bd06a", K: "#8a1f3d", R: "#ff4f6d", W: "#ffe9ee" };

/** A single-colour sprite (X = colour). */
export function tint(key: string, rows: string[], color: string) {
  return bake(key + color, rows, { X: color });
}
