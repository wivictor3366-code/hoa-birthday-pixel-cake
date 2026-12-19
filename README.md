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
```

## Auto-render video & swap in your own song

Commercial songs by Pond, Phuwin, and CORTIS are copyrighted and not redistributed in this repository. Once you have a song file locally (`.mp3`, `.wav`, `.m4a`, or `.ogg`), you can mix it right into the 28.6s celebration drop:

### Fast audio-only swap (~2 seconds, no re-render needed)
Download `hoa-birthday-pixel-cake.mp4` from the latest release, then run:

```sh
python3 tools/render_video.py \
  --remux-from hoa-birthday-pixel-cake.mp4 \
  --song /path/to/your-song.mp3 \
  --song-start 45 \
  --out hoa-birthday-custom.mp4
```

### Full 1080p auto-render from scratch
Requires `ffmpeg`/`ffprobe`, Node.js, and Python Playwright (`pip install playwright && playwright install chromium`):

```sh
python3 tools/render_video.py \
  --song /path/to/your-song.mp3 \
  --song-start 45 \
  --out hoa-birthday-pixel-cake.mp4
```

Useful options:
* `--song-start 45` — start playback inside your song at 0:45 (e.g. jump straight to the chorus)
* `--song-vol 0.85` — adjust song volume relative to the CC0 SFX
* `--boom 28.6` — change the celebration drop timestamp
* Or drop a file at `tools/audio/idol_song.mp3` and omit `--song` to pick it up automatically.

### Official music stores (CORTIS, Pond Naravit & Phuwin)
* **CORTIS — *COLOR OUTSIDE THE LINES - EP*** (*GO!*, *What You Want*, *FaSHioN*, *JoyRide*, *Lullaby*): [Qobuz (Hi-Res download)](https://www.qobuz.com/us-en/interpreter/cortis/2286455) · [Apple Music / iTunes](https://music.apple.com/us/album/color-outside-the-lines-ep/1832031331)
* **Pond Naravit & Phuwin — *Truth in the Eyes (แค่ในวันนั้น)*** (*We Are* OST): [Apple Music / iTunes](https://music.apple.com/us/album/%E0%B9%81%E0%B8%84-%E0%B9%83%E0%B8%99%E0%B8%A7-%E0%B8%99%E0%B8%99-%E0%B8%99-truth-in-the-eyes-%E0%B9%80%E0%B8%9E%E0%B8%A5%E0%B8%87%E0%B8%9B%E0%B8%A3%E0%B8%B0%E0%B8%81%E0%B8%AD%E0%B8%9A%E0%B8%8B-%E0%B8%A3-%E0%B8%AA-we-are/1793460304)
* **Artist profiles**: [Phuwin on Apple Music](https://music.apple.com/us/artist/phuwin/1681533646) · [Pond Naravit on Apple Music](https://music.apple.com/es/artist/pond-naravit/1669144744)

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
