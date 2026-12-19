# Happy Birthday Hoa 🎂 — pixel cake

A wordless birthday celebration animation (React + Vite + hybrid HD/pixel canvas) with delayed-gratification pacing, an unpixelated full-resolution cake portrait, multilingual idol birthday speech bubbles (with Vietnamese subtitles), and CC0 sound effects.

* **Hybrid HD + Pixel Canvas**: Crisp pixel-art cake, moon, fireworks, confetti, and idol balloons paired with a full-resolution unpixelated portrait of Hoa on the cake and crisp multilingual speech bubbles (Thai, English, Chinese, and Korean with small Vietnamese text underneath).
* **Interactive**: Tap/click anywhere (or a balloon) for confetti, hearts, and CC0 sound effects. After the show a single tiny replay icon appears.
* **Custom Soundtrack & CC0 SFX**: `tools/build_soundtrack.py` mixes 22 verified CC0/Public Domain sound effects with a music-box-to-pop birthday soundtrack.

```sh
npm install && npm run dev

# Run layout unit tests:
npx tsx --test src/pixel/layout.test.ts

# Re-make the idol pixel portraits (needs pillow):
python3 tools/pixelate.py tools/photos src/assets

# Rebuild the audio soundtrack (needs ffmpeg):
python3 tools/build_soundtrack.py
```

### Optional: Using your own idol song locally
Commercial songs by Pond, Phuwin, and CORTIS are copyrighted and not redistributed in this repository. To mix your own personal audio file into the celebration drop (`T_BOOM = 28.6s`), place it at `tools/audio/idol_song.mp3` (`.wav`, `.m4a`, or `.ogg` also supported) and re-run `python3 tools/build_soundtrack.py`.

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

## Audio SFX credits (CC0 / Public Domain)

* **Kenney** — *Interface Sounds* & *Digital Audio* packs (CC0 1.0 Public Domain)
* **CC0-Public-Domain-Sounds** (`lavenderdotpet`) — bells, bubbles, plops, bottle pop, fire whoosh, and chiptune jingles (CC0 1.0 Public Domain)
* **Wikimedia Commons** — *Fireworks & Applause* and *Fireworks Pop* (Public Domain)

Pixel versions are derivative works under the same licenses. Fan project, not affiliated with the artists.
