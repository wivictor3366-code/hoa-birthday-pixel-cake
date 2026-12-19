"""Build the 42-second synchronized soundtrack for Happy Birthday Hoa.

Combines:
1. Verified CC0 / Public Domain sound effects in tools/audio/cc0_sfx/ synced
   to exact animation timestamps in src/pixel/layout.ts.
2. An original warm music-box lullaby (Acts 1-4, Public Domain Happy Birthday
   motif) blossoming into a joyful upbeat synth-pop celebration chorus at
   T_BOOM (28.6s).
3. Optional drop-in personal song override: place any legally owned MP3/WAV/M4A
   at tools/audio/idol_song.mp3 to crossfade into it at T_BOOM automatically.

Usage:
  python3 tools/build_soundtrack.py [output.m4a]
  python3 tools/build_soundtrack.py out.m4a --song my_song.mp3 --song-start 45
"""

import argparse
import math
import os
import struct
import subprocess
import sys
import tempfile
import wave

SR = 44100
DURATION = 42.0
TOTAL_SAMPLES = int(SR * DURATION)
SFX_DIR = os.path.join(os.path.dirname(__file__), "audio", "cc0_sfx")
IDOL_SONG_CANDIDATES = [
    os.path.join(os.path.dirname(__file__), "audio", name)
    for name in ("idol_song.mp3", "idol_song.wav", "idol_song.m4a", "idol_song.ogg")
]


def midi_to_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def add_musicbox_note(buf_l, buf_r, t_start: float, midi: float, dur: float, amp: float, pan: float = 0.0):
    freq = midi_to_hz(midi)
    i0 = int(t_start * SR)
    n = int(dur * SR)
    if i0 >= TOTAL_SAMPLES:
        return
    i1 = min(TOTAL_SAMPLES, i0 + n)
    gl = math.cos((pan + 1.0) * math.pi * 0.25)
    gr = math.sin((pan + 1.0) * math.pi * 0.25)
    two_pi_f = 2.0 * math.pi * freq
    for i in range(i0, i1):
        dt = (i - i0) / SR
        att = min(1.0, dt / 0.008)
        dec = math.exp(-dt * 2.4)
        # Warm celesta / music-box overtone blend
        s = (
            math.sin(two_pi_f * dt) * 0.72
            + math.sin(two_pi_f * 2.0 * dt) * 0.20 * math.exp(-dt * 3.5)
            + math.sin(two_pi_f * 3.0 * dt) * 0.08 * math.exp(-dt * 6.0)
        )
        v = s * att * dec * amp
        buf_l[i] += v * gl
        buf_r[i] += v * gr


def add_pad_chord(buf_l, buf_r, t_start: float, midis, dur: float, amp: float):
    i0 = int(t_start * SR)
    n = int(dur * SR)
    if i0 >= TOTAL_SAMPLES:
        return
    i1 = min(TOTAL_SAMPLES, i0 + n)
    freqs = [midi_to_hz(m) for m in midis]
    for i in range(i0, i1):
        dt = (i - i0) / SR
        env = min(1.0, dt / 0.45) * min(1.0, max(0.0, (dur - dt) / 0.6))
        val = 0.0
        for idx, f in enumerate(freqs):
            det = 1.0 + (idx - 1.5) * 0.0012
            val += math.sin(2.0 * math.pi * f * det * dt) * 0.65
            val += math.sin(4.0 * math.pi * f * dt) * 0.14
        v = (val / max(1, len(freqs))) * env * amp
        buf_l[i] += v
        buf_r[i] += v


def add_synth_lead(buf_l, buf_r, t_start: float, midi: float, dur: float, amp: float, pan: float = 0.0):
    freq = midi_to_hz(midi)
    i0 = int(t_start * SR)
    n = int(dur * SR)
    if i0 >= TOTAL_SAMPLES:
        return
    i1 = min(TOTAL_SAMPLES, i0 + n)
    gl = math.cos((pan + 1.0) * math.pi * 0.25)
    gr = math.sin((pan + 1.0) * math.pi * 0.25)
    for i in range(i0, i1):
        dt = (i - i0) / SR
        att = min(1.0, dt / 0.012)
        rel = min(1.0, max(0.0, (dur - dt) / 0.08))
        dec = 0.65 + 0.35 * math.exp(-dt * 4.0)
        # Bright glossy K-pop/T-pop square-bell hybrid
        p1 = math.sin(2.0 * math.pi * freq * dt)
        p2 = math.sin(4.0 * math.pi * freq * dt) * 0.30
        p3 = math.sin(6.0 * math.pi * freq * dt) * 0.12 * math.exp(-dt * 5.0)
        v = (p1 + p2 + p3) * 0.68 * att * rel * dec * amp
        buf_l[i] += v * gl
        buf_r[i] += v * gr


def add_bass_note(buf_l, buf_r, t_start: float, midi: float, dur: float, amp: float):
    freq = midi_to_hz(midi)
    i0 = int(t_start * SR)
    n = int(dur * SR)
    if i0 >= TOTAL_SAMPLES:
        return
    i1 = min(TOTAL_SAMPLES, i0 + n)
    for i in range(i0, i1):
        dt = (i - i0) / SR
        att = min(1.0, dt / 0.008)
        env = att * math.exp(-dt * 3.8) * min(1.0, max(0.0, (dur - dt) / 0.03))
        s = math.sin(2.0 * math.pi * freq * dt) * 0.78 + math.sin(4.0 * math.pi * freq * dt) * 0.22
        v = s * env * amp
        buf_l[i] += v
        buf_r[i] += v


def add_pop_drum(buf_l, buf_r, t_start: float, kind: str, amp: float):
    i0 = int(t_start * SR)
    if i0 >= TOTAL_SAMPLES:
        return
    if kind == "kick":
        n = int(0.16 * SR)
        for i in range(i0, min(TOTAL_SAMPLES, i0 + n)):
            dt = (i - i0) / SR
            f = 52.0 + 110.0 * math.exp(-dt * 32.0)
            v = math.sin(2.0 * math.pi * f * dt) * math.exp(-dt * 18.0) * amp
            buf_l[i] += v
            buf_r[i] += v
    elif kind == "clap":
        n = int(0.11 * SR)
        seed = (i0 * 1103515245 + 12345) & 0xFFFFFFFF
        for i in range(i0, min(TOTAL_SAMPLES, i0 + n)):
            dt = (i - i0) / SR
            seed = (seed * 1664525 + 1013904223) & 0xFFFFFFFF
            noise = (seed / 2147483648.0) - 1.0
            burst = 1.0 if dt < 0.015 else 0.75
            v = noise * math.exp(-dt * 28.0) * burst * amp
            buf_l[i] += v * 0.9
            buf_r[i] += v * 1.0
    elif kind == "hat":
        n = int(0.045 * SR)
        seed = (i0 * 1664525 + 1013904223) & 0xFFFFFFFF
        for i in range(i0, min(TOTAL_SAMPLES, i0 + n)):
            dt = (i - i0) / SR
            seed = (seed * 1664525 + 1013904223) & 0xFFFFFFFF
            noise = (seed / 2147483648.0) - 1.0
            v = noise * math.exp(-dt * 65.0) * amp
            buf_l[i] += v
            buf_r[i] += v * 0.9


def synth_music_bed(out_wav: str):
    buf_l = [0.0] * TOTAL_SAMPLES
    buf_r = [0.0] * TOTAL_SAMPLES

    # ---- ACTS 1-4 (0.0s - 28.5s): Tender Music-Box Lullaby (Public Domain Happy Birthday in F major) ----
    # Gentle dreamy chords under the starry night & cake build
    lullaby_chords = [
        (0.4, [53, 57, 60, 64], 4.2, 0.065),   # Fmaj7
        (4.6, [55, 58, 62, 65], 4.0, 0.070),   # Gm7
        (8.6, [52, 55, 58, 64], 4.0, 0.072),   # C9/E
        (12.6, [53, 57, 60, 65], 4.2, 0.080),  # Fmaj7 (HOA ribbon + Hoa photo!)
        (16.8, [50, 57, 62, 65], 4.2, 0.082),  # Dm7 (Spotlight tenderness)
        (21.0, [46, 53, 58, 62], 3.4, 0.085),  # Bbmaj7 (Candles 1-4)
        (24.4, [48, 55, 58, 64], 4.1, 0.095),  # C7sus/C9 swell into T_BREATH!
    ]
    for ts, ch, dur, amp in lullaby_chords:
        add_pad_chord(buf_l, buf_r, ts, ch, dur, amp)

    # Slow, heartfelt rubato Happy Birthday music-box phrases (F major: C5=72, D5=74, F5=77, E5=76, G5=79, A5=81, Bb5=82, C6=84)
    lullaby_notes = [
        # Soft starry arpeggio intro (0.8 - 4.0s)
        (0.8, 72, 1.4, 0.11, -0.3), (1.5, 77, 1.5, 0.11, 0.2),
        (2.2, 81, 1.6, 0.12, -0.1), (3.0, 84, 2.0, 0.13, 0.3),
        # Phrase 1: "Happy Birthday to You" (4.8 - 9.2s)
        (4.8, 72, 0.65, 0.14, -0.15), (5.35, 72, 0.5, 0.13, -0.1),
        (5.85, 74, 1.1, 0.15, 0.1), (6.8, 72, 1.1, 0.15, -0.1),
        (7.75, 77, 1.1, 0.16, 0.15), (8.7, 76, 1.8, 0.16, 0.0),
        # Phrase 2: "Happy Birthday to You" (10.5 - 14.8s)
        (10.5, 72, 0.65, 0.14, -0.15), (11.05, 72, 0.5, 0.13, -0.1),
        (11.55, 74, 1.1, 0.15, 0.1), (12.5, 72, 1.1, 0.16, -0.1),
        (13.45, 79, 1.1, 0.17, 0.2), (14.4, 77, 1.9, 0.18, 0.0),
        # Phrase 3 (Spotlight on Hoa's HD Photo!): "Happy Birthday Dear Hoa~" (15.7 - 20.6s)
        (15.7, 72, 0.6, 0.15, -0.2), (16.2, 72, 0.5, 0.15, 0.2),
        (16.7, 84, 1.25, 0.20, 0.0), (17.7, 81, 1.1, 0.18, -0.15),
        (18.6, 77, 1.1, 0.17, 0.15), (19.5, 76, 1.0, 0.16, -0.1), (20.3, 74, 1.6, 0.16, 0.0),
        # Phrase 4 (Ascending with the 7 candles!): "Happy Birthday to You..." (21.6 - 27.6s)
        (21.6, 82, 0.8, 0.16, -0.25), (22.45, 82, 0.8, 0.17, 0.25),
        (23.3, 81, 1.1, 0.18, -0.15), (24.15, 77, 1.1, 0.19, 0.15),
        (25.0, 79, 1.2, 0.20, -0.1), (25.85, 77, 1.3, 0.21, 0.1),
        (26.7, 84, 1.8, 0.23, 0.0),  # 7th candle golden high C shimmer!
    ]
    for ts, m, dur, amp, pan in lullaby_notes:
        add_musicbox_note(buf_l, buf_r, ts, m, dur, amp, pan)

    # ---- ACT 5 (28.6s - 42.0s): Bright Upbeat T-Pop / K-Pop Synth Celebration Chorus! ----
    bpm = 124.0
    beat = 60.0 / bpm  # ~0.48387s
    t_boom = 28.6
    # Uplifting IV - V - iii - vi - ii - V - I progression in F major
    pop_chords = [
        ([58, 62, 65, 69], 46),  # Bbmaj7
        ([60, 64, 67, 70], 48),  # C7
        ([57, 60, 64, 67], 45),  # Am7
        ([50, 57, 60, 65], 50),  # Dm7
        ([55, 58, 62, 65], 43),  # Gm7
        ([60, 64, 67, 70], 48),  # C7
        ([53, 57, 60, 64], 41),  # Fmaj7
    ]
    for bar in range(7):
        bt = t_boom + bar * 4 * beat
        if bt >= DURATION - 0.5:
            break
        ch, bass_m = pop_chords[bar % len(pop_chords)]
        add_pad_chord(buf_l, buf_r, bt, ch, 4 * beat, 0.115)
        # Bouncy pop groove: kick on 1 & 3, clap on 2 & 4, offbeat hi-hats, syncopated bass
        for step in range(8):
            st = bt + step * (beat * 0.5)
            if st >= DURATION - 0.4:
                break
            if step in (0, 4):
                add_pop_drum(buf_l, buf_r, st, "kick", 0.22)
            if step in (2, 6):
                add_pop_drum(buf_l, buf_r, st, "clap", 0.11)
            if step % 2 == 1:
                add_pop_drum(buf_l, buf_r, st, "hat", 0.045)
            if step in (0, 3, 4, 6):
                bm = bass_m + (12 if step == 6 else 0)
                add_bass_note(buf_l, buf_r, st, bm, beat * 0.48, 0.16)

    # Joyful sparkling synth-bell celebration hook (upbeat Happy Birthday + sparkling pop riff!)
    hook = [
        (0.0, 72, 0.45), (0.5, 72, 0.45), (1.0, 74, 0.9), (2.0, 72, 0.9), (3.0, 77, 0.9),
        (4.0, 76, 1.5), (6.0, 72, 0.45), (6.5, 72, 0.45), (7.0, 74, 0.9),
        (8.0, 72, 0.9), (9.0, 79, 0.9), (10.0, 77, 1.5), (12.0, 72, 0.45), (12.5, 72, 0.45),
        (13.0, 84, 0.95), (14.0, 81, 0.95), (15.0, 77, 0.95), (16.0, 76, 0.9), (17.0, 74, 1.4),
        (19.0, 82, 0.45), (19.5, 82, 0.45), (20.0, 81, 0.95), (21.0, 77, 0.95), (22.0, 79, 0.95),
        (23.0, 77, 2.4), (25.5, 81, 0.5), (26.0, 84, 1.8),
    ]
    for b_off, m, b_dur in hook:
        nt = t_boom + b_off * beat
        if nt < DURATION - 0.5:
            add_synth_lead(buf_l, buf_r, nt, m, b_dur * beat, 0.18, pan=0.15 if (int(b_off) % 2) else -0.15)
            add_musicbox_note(buf_l, buf_r, nt, m + 12, b_dur * beat * 1.1, 0.075, pan=-0.2)

    # Gentle fade-out on final 1.6 seconds
    fade_start = int((DURATION - 1.6) * SR)
    for i in range(fade_start, TOTAL_SAMPLES):
        g = max(0.0, (TOTAL_SAMPLES - i) / (TOTAL_SAMPLES - fade_start))
        buf_l[i] *= g
        buf_r[i] *= g

    # Write 16-bit stereo WAV
    with wave.open(out_wav, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        raw = bytearray(TOTAL_SAMPLES * 4)
        for i in range(TOTAL_SAMPLES):
            l = max(-0.95, min(0.95, buf_l[i]))
            r = max(-0.95, min(0.95, buf_r[i]))
            struct.pack_into("<hh", raw, i * 4, int(l * 32767), int(r * 32767))
        wf.writeframes(raw)


def build_final_mix(
    out_path: str,
    song_path: str | None = None,
    song_start: float = 0.0,
    song_vol: float = 0.78,
    boom: float = 28.6,
    duration: float = DURATION,
):
    if song_path:
        if not os.path.exists(song_path):
            raise FileNotFoundError(f"Song file not found: {song_path}")
        idol_song = song_path
    else:
        idol_song = next((p for p in IDOL_SONG_CANDIDATES if os.path.exists(p)), None)

    duration = max(1.0, float(duration))
    boom = max(0.0, min(duration - 0.5, float(boom)))
    song_start = max(0.0, float(song_start))

    with tempfile.TemporaryDirectory(prefix="hoa_audio_") as tmpdir:
        bed_wav = os.path.join(tmpdir, "hoa_music_bed.wav")
        synth_music_bed(bed_wav)

        # Collect timed CC0 SFX events: (filepath, time_sec, volume, pitch_ratio, trim_dur_or_None)
        sfx_events = [
            # Act 1: Wishing star chime
            ("bell_02.ogg", 1.85, 0.35, 1.12, None),
            ("kenney_confirmation_001.ogg", 3.30, 0.32, 1.05, None),
            # Act 2: Plate & 3 tiers bouncing
            ("kenney_drop_002.ogg", 4.65, 0.42, 0.90, None),
            ("plop_01.ogg", 5.92, 0.48, 0.92, None),
            ("plop_02.ogg", 7.52, 0.48, 1.02, None),
            ("plop_01.ogg", 9.12, 0.48, 1.15, None),
            # Frosting + HOA ribbon + strawberries
            ("kenney_confirmation_001.ogg", 10.40, 0.30, 1.18, None),
            ("kenney_confirmation_002.ogg", 12.20, 0.40, 1.00, None),
            ("kenney_drop_003.ogg", 12.80, 0.30, 1.10, None),
            ("kenney_drop_003.ogg", 13.00, 0.30, 1.16, None),
            ("kenney_drop_003.ogg", 13.20, 0.30, 1.22, None),
            ("kenney_drop_003.ogg", 13.40, 0.30, 1.28, None),
            # Act 3: Hoa HD Portrait spotlight reveal!
            ("bell_01.ogg", 15.55, 0.48, 1.00, None),
            ("kenney_powerUp7.ogg", 15.70, 0.28, 1.05, None),
            # Act 4: Candles rising + 7 musical ignitions (21.6s, gap 0.85s)
            ("kenney_drop_002.ogg", 18.85, 0.24, 1.25, None),
            ("kenney_drop_002.ogg", 19.45, 0.24, 1.32, None),
        ]
        candle_pitches = [1.0, 1.122, 1.26, 1.335, 1.498, 1.682, 1.888]
        for i, pitch in enumerate(candle_pitches):
            t_c = 21.6 + i * 0.85
            sfx_events.append(("spell_fire_01.ogg", t_c, 0.20, 1.20, 0.45))
            sfx_events.append(("bell_02.ogg", t_c + 0.03, 0.36, pitch, None))

        # Act 5: GRAND BOOM (28.6s) — Confetti cannon pop, 8-bit jingle, real PD fireworks & warm applause!
        sfx_events.extend([
            ("bottle_pop.wav", boom - 0.02, 0.72, 1.00, None),
            ("jingle_nes00.ogg", boom + 0.05, 0.32 if not idol_song else 0.16, 1.00, None),
            ("fireworks_pop.ogg", boom + 0.15, 0.38 if not idol_song else 0.26, 1.00, max(1.0, duration - boom)),
            ("fireworks_applause.ogg", boom + 0.50, 0.24 if not idol_song else 0.16, 1.00, max(1.0, duration - boom - 0.4)),
        ])

        # Staggered 7 idol balloon pops + 7 multilingual speech bubble pops!
        for i in range(7):
            t_bal = (boom + 0.9) + i * 0.82
            t_bub = t_bal + 1.25
            sfx_events.append(("kenney_pepSound3.ogg", t_bal, 0.30, 0.94 + i * 0.05, None))
            sfx_events.append(("bubble_02.ogg" if i % 2 == 0 else "bubble_01.ogg", t_bub, 0.46, 0.98 + i * 0.03, None))

        # Build ffmpeg filter_complex
        cmd = ["ffmpeg", "-y", "-i", bed_wav]
        filters = []
        mix_labels = ["[bed]"]

        if idol_song:
            # Crossfade music-box bed out at boom and user's personal song in from song_start
            song_dur = max(0.5, duration - boom)
            fade_in = min(0.45, song_dur * 0.2)
            fade_out = min(1.6, song_dur * 0.35)
            bed_fade_start = max(0.0, boom - 0.45)
            delay_ms = int(round(boom * 1000))
            cmd.extend(["-i", idol_song])
            filters.append(f"[0:a]afade=t=out:st={bed_fade_start:.3f}:d=0.60,volume=0.95[bed]")
            filters.append(
                f"[1:a]aformat=sample_fmts=fltp:sample_rates={SR}:channel_layouts=stereo,"
                f"atrim=start={song_start:.3f}:duration={song_dur:.3f},asetpts=PTS-STARTPTS,"
                f"afade=t=in:st=0:d={fade_in:.3f},"
                f"afade=t=out:st={max(0.0, song_dur - fade_out):.3f}:d={fade_out:.3f},"
                f"adelay={delay_ms}|{delay_ms},volume={song_vol:.3f}[idol]"
            )
            mix_labels.append("[idol]")
            input_idx = 2
            print(f"Using personal song: {idol_song} (start={song_start:.2f}s, drop={boom:.2f}s, vol={song_vol:.2f})")
        else:
            filters.append("[0:a]volume=0.95[bed]")
            input_idx = 1

        for fname, t_sec, vol, pitch, trim_dur in sfx_events:
            if t_sec >= duration - 0.05 or t_sec < 0:
                continue
            fpath = os.path.join(SFX_DIR, fname)
            if not os.path.exists(fpath):
                continue
            cmd.extend(["-i", fpath])
            delay_ms = int(round(t_sec * 1000))
            chain = [f"aformat=sample_fmts=fltp:sample_rates={SR}:channel_layouts=stereo"]
            if trim_dur is not None:
                chain.append(f"atrim=0:{trim_dur:.2f}")
                chain.append(f"afade=t=out:st={max(0.1, trim_dur - 1.2):.2f}:d=1.2")
            if abs(pitch - 1.0) > 0.005:
                chain.append(f"asetrate={int(SR * pitch)}")
                chain.append(f"aresample={SR}")
            chain.append(f"volume={vol:.3f}")
            chain.append(f"adelay={delay_ms}|{delay_ms}")
            label = f"s{input_idx}"
            filters.append(f"[{input_idx}:a]{','.join(chain)}[{label}]")
            mix_labels.append(f"[{label}]")
            input_idx += 1

        n_mix = len(mix_labels)
        out_fade = min(1.4, duration * 0.2)
        filters.append(
            f"{''.join(mix_labels)}amix=inputs={n_mix}:duration=first:dropout_transition=0:normalize=0,"
            f"alimiter=limit=0.92,atrim=0:{duration:.3f},afade=t=out:st={max(0.0, duration - out_fade):.3f}:d={out_fade:.3f}[aout]"
        )

        ext = os.path.splitext(out_path)[1].lower()
        codec_args = ["-c:a", "pcm_s16le"] if ext == ".wav" else ["-c:a", "aac", "-b:a", "192k"]
        cmd.extend([
            "-filter_complex", ";".join(filters),
            "-map", "[aout]",
            "-ar", str(SR),
            "-ac", "2",
            *codec_args,
            out_path,
        ])
        subprocess.run(cmd, check=True)
        print(f"Built soundtrack: {out_path} ({duration:.2f}s, {n_mix} tracks mixed)")


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="Build synchronized soundtrack + CC0 SFX for Happy Birthday Hoa.")
    parser.add_argument("output", nargs="?", default="/tmp/hoa_soundtrack.m4a", help="Output audio path (.m4a or .wav)")
    parser.add_argument("--song", default=None, help="Optional personal song file (.mp3, .wav, .m4a, .ogg) to play from the drop")
    parser.add_argument("--song-start", type=float, default=0.0, help="Start offset in seconds inside --song (e.g. jump to the chorus)")
    parser.add_argument("--song-vol", type=float, default=0.78, help="Volume multiplier for --song (default: 0.78)")
    parser.add_argument("--boom", type=float, default=28.6, help="Timestamp in seconds for the celebration drop (default: 28.6)")
    parser.add_argument("--duration", type=float, default=DURATION, help=f"Total soundtrack duration in seconds (default: {DURATION})")
    return parser.parse_args(argv)


if __name__ == "__main__":
    args = parse_args()
    build_final_mix(
        out_path=args.output,
        song_path=args.song,
        song_start=args.song_start,
        song_vol=args.song_vol,
        boom=args.boom,
        duration=args.duration,
    )
