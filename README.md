# Happy Birthday Hoa 🎂 — pixel cake

A single, wordless pixel-art birthday animation (React + Vite + canvas). It replaces the heart from
[ascii-lab's *Heart Matrix*](https://github.com/sapozhkov/ascii-lab-public/tree/main/11-heart-matrix)
with a tiered cake: the falling-glyph rain becomes falling pixel hearts, the candles light one by one
in the dark (delayed gratification), then the whole room explodes into confetti, fireworks and
seven idol portrait "balloons".

* No buttons. Tap/click anywhere (or a balloon) for confetti & hearts. After the show a single tiny replay icon appears.
* Portraits are 96×96 pixel grids (72-colour palettes) made by `tools/pixelate.py`.

```sh
npm install && npm run dev
# re-make the portraits (needs pillow):
python3 tools/pixelate.py tools/photos src/assets
```

To add more people (e.g. new balloons), drop a photo into `tools/photos`, add a crop entry in
`tools/pixelate.py`, import the PNG in `src/App.tsx` and extend the layout spots in `src/pixel/show.ts`.

## Photo credits (Wikimedia Commons, freely licensed)

| Who | File | License |
| --- | --- | --- |
| Pond Naravit | `Naravit Lertratkosum.jpg` | CC0 |
| Phuwin Tang | `PhuwinTang IMG 0168.jpg` | CC BY-SA 4.0 |
| Martin (CORTIS) | `Cortis Martin at TikTok Awards Korea.jpg` | CC BY 4.0 |
| James (CORTIS) | `Cortis James at TikTok Awards Korea.jpg` | CC BY 4.0 |
| Keonho (CORTIS) | `Cortis Keonho at TikTok Awards Korea.jpg` | CC BY 4.0 |
| Juhoon (CORTIS) | `JUHOON of CORTIS at Cultwo Show in 20250914.png` | CC BY 3.0 |
| Seonghyeon (CORTIS) | `SEONGHYEON of CORTIS at Cultwo Show in 20250914.png` | CC BY 3.0 |

Pixel versions are derivative works under the same licenses. Fan project, not affiliated with the artists.
