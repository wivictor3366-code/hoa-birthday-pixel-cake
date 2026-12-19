#!/usr/bin/env python3
"""Auto-render the 1080p Happy Birthday Hoa video with CC0 SFX & optional personal song.

Two modes:
1) Instant audio swap (~2s, no frame re-rendering) using an existing MP4:
   python3 tools/render_video.py --remux-from hoa-birthday-pixel-cake.mp4 \\
     --song my_song.mp3 --song-start 45 --out hoa-birthday-custom.mp4

2) Full 1080p headless Chromium capture + soundtrack mix + ffmpeg encode:
   python3 tools/render_video.py --song my_song.mp3 --song-start 45 \\
     --out hoa-birthday-pixel-cake.mp4

Requirements:
- ffmpeg & ffprobe installed on PATH
- For full render mode: Node.js/npm (project dependencies installed) + Python Playwright:
    pip install playwright && playwright install chromium
"""

import argparse
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

# Allow importing build_soundtrack from the same tools/ directory
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.dirname(SCRIPT_DIR)
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from build_soundtrack import build_final_mix  # noqa: E402


def require_tool(name: str, hint: str):
    if shutil.which(name) is None:
        sys.exit(f"Missing required tool '{name}'. {hint}")


def get_video_duration(path: str) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            path,
        ],
        text=True,
    ).strip()
    if out and out != "N/A":
        return float(out)
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            path,
        ],
        text=True,
    ).strip()
    return float(out)


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def wait_for_server(url: str, timeout: float = 30.0):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as resp:
                if resp.status < 500:
                    return
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            pass
        time.sleep(0.3)
    raise TimeoutError(f"Timed out waiting for dev server at {url}")


def remux_with_audio(args):
    if not os.path.exists(args.remux_from):
        sys.exit(f"Input video not found: {args.remux_from}")
    duration = get_video_duration(args.remux_from)
    print(f"Detected video duration: {duration:.3f}s")

    with tempfile.TemporaryDirectory(prefix="hoa_remux_") as tmpdir:
        audio_path = os.path.join(tmpdir, "soundtrack.m4a")
        build_final_mix(
            out_path=audio_path,
            song_path=args.song,
            song_start=args.song_start,
            song_vol=args.song_vol,
            boom=args.boom,
            duration=duration,
        )
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                args.remux_from,
                "-i",
                audio_path,
                "-map",
                "0:v:0",
                "-map",
                "1:a:0",
                "-c:v",
                "copy",
                "-c:a",
                "copy",
                "-movflags",
                "+faststart",
                args.out,
            ],
            check=True,
        )
    print(f"Saved remuxed video: {args.out}")


def full_render(args):
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        sys.exit(
            "Python Playwright is required for full video rendering.\n"
            "Install it with:\n"
            "  pip install playwright && playwright install chromium\n"
            "Or swap audio onto an existing MP4 in ~2 seconds with --remux-from."
        )

    dev_proc = None
    target_url = args.url

    try:
        if not target_url:
            port = find_free_port()
            npx_bin = "npx.cmd" if os.name == "nt" else "npx"
            require_tool(npx_bin, "Install Node.js to run the local Vite dev server.")
            print(f"Starting Vite dev server on http://127.0.0.1:{port} ...")
            dev_proc = subprocess.Popen(
                [npx_bin, "vite", "--port", str(port), "--host", "127.0.0.1", "--strictPort"],
                cwd=REPO_ROOT,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            target_url = f"http://127.0.0.1:{port}"
            wait_for_server(target_url, timeout=30.0)

        sep = "&" if "?" in target_url else "?"
        capture_url = f"{target_url}{sep}capture=1"

        with tempfile.TemporaryDirectory(prefix="hoa_render_") as tmpdir:
            frames_dir = os.path.join(tmpdir, "frames")
            os.makedirs(frames_dir, exist_ok=True)
            audio_path = os.path.join(tmpdir, "soundtrack.m4a")

            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                context = browser.new_context(
                    viewport={"width": args.width, "height": args.height},
                    device_scale_factor=1,
                )
                page = context.new_page()
                page.goto(capture_url, wait_until="networkidle")
                page.wait_for_function("() => window.__birthdayShow && window.__birthdayShow.isReady()", timeout=30000)
                page.evaluate("() => (document.fonts ? document.fonts.ready : Promise.resolve())")

                duration = args.duration
                if duration is None:
                    duration = float(page.evaluate("() => window.__birthdayShow.getDuration()"))

                fps = int(args.fps)
                total_frames = max(1, int(round(duration * fps)))
                dt = 1.0 / fps
                print(f"Rendering {total_frames} frames at {args.width}x{args.height} ({fps} fps, {duration:.2f}s)...")

                page.evaluate("() => window.__birthdayShow.reset()")
                for idx in range(total_frames):
                    if idx > 0:
                        page.evaluate(f"() => window.__birthdayShow.step({dt!r})")
                    frame_path = os.path.join(frames_dir, f"frame_{idx:05d}.jpg")
                    page.screenshot(path=frame_path, type="jpeg", quality=args.quality)
                    if (idx + 1) % 60 == 0 or idx + 1 == total_frames:
                        print(f"  Captured {idx + 1}/{total_frames} frames")

                browser.close()

            exact_duration = total_frames / fps
            build_final_mix(
                out_path=audio_path,
                song_path=args.song,
                song_start=args.song_start,
                song_vol=args.song_vol,
                boom=args.boom,
                duration=exact_duration,
            )

            print("Encoding H.264 MP4 with ffmpeg ...")
            subprocess.run(
                [
                    "ffmpeg",
                    "-y",
                    "-framerate",
                    str(fps),
                    "-i",
                    os.path.join(frames_dir, "frame_%05d.jpg"),
                    "-i",
                    audio_path,
                    "-map",
                    "0:v:0",
                    "-map",
                    "1:a:0",
                    "-c:v",
                    "libx264",
                    "-preset",
                    "medium",
                    "-crf",
                    str(args.crf),
                    "-pix_fmt",
                    "yuv420p",
                    "-c:a",
                    "copy",
                    "-shortest",
                    "-movflags",
                    "+faststart",
                    args.out,
                ],
                check=True,
            )
        print(f"Done! Saved video: {args.out}")
    finally:
        if dev_proc is not None:
            dev_proc.terminate()
            try:
                dev_proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                dev_proc.kill()


def parse_args():
    parser = argparse.ArgumentParser(
        description="Auto-render the 1080p Happy Birthday Hoa video or swap in your own song quickly."
    )
    parser.add_argument("--out", default="hoa-birthday-pixel-cake.mp4", help="Output MP4 file path")
    parser.add_argument("--song", default=None, help="Path to your own audio file (.mp3, .wav, .m4a, .ogg)")
    parser.add_argument(
        "--song-start",
        type=float,
        default=0.0,
        help="Start offset in seconds inside --song (e.g. 45 to start at the chorus)",
    )
    parser.add_argument("--song-vol", type=float, default=0.78, help="Song volume multiplier (default: 0.78)")
    parser.add_argument("--boom", type=float, default=28.6, help="Drop timestamp in seconds (default: 28.6)")
    parser.add_argument(
        "--remux-from",
        default=None,
        help="Swap audio onto an existing MP4 in ~2s without re-rendering frames",
    )
    parser.add_argument("--url", default=None, help="Use an already-running app URL instead of starting Vite")
    parser.add_argument("--width", type=int, default=1920, help="Video width (default: 1920)")
    parser.add_argument("--height", type=int, default=1080, help="Video height (default: 1080)")
    parser.add_argument("--fps", type=int, default=30, help="Frames per second (default: 30)")
    parser.add_argument("--duration", type=float, default=None, help="Override video duration in seconds")
    parser.add_argument("--crf", type=int, default=17, help="x264 quality (lower = sharper, default: 17)")
    parser.add_argument("--quality", type=int, default=96, help="Frame JPEG capture quality (default: 96)")
    return parser.parse_args()


def main():
    require_tool("ffmpeg", "Install FFmpeg (brew install ffmpeg / apt install ffmpeg / winget install Gyan.FFmpeg).")
    require_tool("ffprobe", "Install FFmpeg (includes ffprobe).")
    args = parse_args()
    if args.remux_from:
        remux_with_audio(args)
    else:
        full_render(args)


if __name__ == "__main__":
    main()
