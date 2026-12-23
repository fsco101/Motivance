"""Records the voice-over with free models on this computer: Kokoro for English, VoxCPM2 for Tagalog.

    python scripts/generate_voice.py record en --work DIR
    python scripts/generate_voice.py record fil --work DIR --server http://127.0.0.1:8099
    python scripts/generate_voice.py publish --work DIR

`record` keeps finished takes in DIR, so it can be stopped and run again, and records only what is new. Each take is written
down by a speech recognizer and compared with its text; a poor match is recorded again. `publish` writes the clips and their
index into both apps. Setup is in docs/operations/VOICE-OVER.md. Nothing here runs in the apps or in CI.
"""
import argparse
import base64
import difflib
import hashlib
import io
import json
from pathlib import Path
import re
import sys
import unicodedata
import urllib.request

import numpy as np
import soundfile as sf

from voice_lines import ENGLISH, LANGUAGES, ROOT, TAGALOG, lines

KOKORO_VOICE = 'af_heart'
KOKORO_SPEED = 0.95
# The Tagalog voice: a clip VoxCPM2 made itself from a description. It is nobody's real voice.
REFERENCE = ROOT / 'shared/voice/tagalog-voice.mp3'
RATE = 24_000
GOOD, TRIES = 0.86, 6
WEB_CLIPS, ANDROID_CLIPS = ROOT / 'web/public/voice', ROOT / 'android/app/src/main/assets/voice'
INDEXES = (ROOT / 'web/src/features/exercise/coach/voice.json', ANDROID_CLIPS / 'voice.json')


def plain(text, language):
    """Lower-case letters only, digits as words and close spellings made one, so two ways to write the same speech match."""
    numbers = ENGLISH if language == 'en' else TAGALOG
    text = re.sub(r'\d+', lambda m: numbers[int(m[0])] if int(m[0]) < len(numbers) else m[0], text.lower())
    text = ''.join(c for c in unicodedata.normalize('NFKD', text) if c.isalnum())
    if language == 'fil':
        for a, b in (('nang', 'ng'), ('c', 'k'), ('o', 'u'), ('e', 'i')):
            text = text.replace(a, b)
    return text


def trimmed(wave, rate):
    """Cuts the silence at both ends, evens out the loudness and resamples to RATE."""
    if rate != RATE:
        # Smooth first, so nothing above the new limit folds back as noise.
        taps = np.sinc(np.arange(-64, 65) * RATE / rate) * np.hamming(129)
        wave = np.convolve(wave, taps / taps.sum(), 'same')
        wave = np.interp(np.arange(0, len(wave), rate / RATE), np.arange(len(wave)), wave)
    window = RATE // 100
    level = np.sqrt(np.convolve(wave ** 2, np.ones(window) / window, 'same'))
    loud = np.flatnonzero(level > max(level.max() * 0.03, 1e-4))
    wave = wave[max(0, loud[0] - RATE // 40): loud[-1] + RATE // 12]
    active = level[level > level.max() * 0.1]
    wave = wave * (0.11 / np.sqrt(np.mean(active ** 2)))
    wave = wave * min(1, 0.95 / np.abs(wave).max())
    fade = np.linspace(0, 1, RATE // 200)
    wave[:len(fade)] *= fade
    wave[-len(fade):] *= fade[::-1]
    return wave.astype(np.float32)


def english():
    from kokoro import KPipeline
    pipeline = KPipeline(lang_code=KOKORO_VOICE[0], repo_id='hexgrad/Kokoro-82M')
    # The same words always sound the same, so another try is a slightly different speed.
    return lambda text, take: (np.concatenate([r.audio.numpy() for r in pipeline(text, voice=KOKORO_VOICE, speed=KOKORO_SPEED - take * 0.03)]), RATE)


def tagalog(server):
    reference = base64.b64encode(REFERENCE.read_bytes()).decode()

    def say(text, take):
        body = json.dumps({'input': text, 'speaker_ref_b64': reference, 'seed': 100 + take}).encode()
        request = urllib.request.Request(f'{server}/tts', body, {'Content-Type': 'application/json'})
        with urllib.request.urlopen(request, timeout=180) as answer:
            wave, rate = sf.read(io.BytesIO(answer.read()), dtype='float32')
        return wave, rate
    return say


def name_of(text, spoken):
    return hashlib.sha256(f'{text}|{spoken}'.encode()).hexdigest()[:16]


def record(language, work, server, model, again=()):
    from faster_whisper import WhisperModel
    folder = work / language
    folder.mkdir(parents=True, exist_ok=True)
    say = english() if language == 'en' else tagalog(server)
    hears = WhisperModel(model, device='cpu', compute_type='int8', cpu_threads=4)
    silence = np.zeros(RATE // 2, dtype=np.float32)
    for text, spoken in lines()[language].items():
        path = folder / name_of(text, spoken)
        note = path.with_suffix('.json')
        if text not in again and note.exists() and json.loads(note.read_text(encoding='utf-8'))['match'] >= GOOD:
            continue
        best = None
        # Asked for again, every take is new and the clearest is kept, the shorter of two alike: an odd pause makes a take long.
        for take in range(TRIES, TRIES * 3) if text in again else range(TRIES):
            wave = trimmed(*say(spoken, take))
            padded = np.interp(np.arange(0, len(wave) + RATE, 1.5), np.arange(len(wave) + RATE), np.concatenate([silence, wave, silence]))
            heard = ' '.join(s.text.strip() for s in hears.transcribe(padded.astype(np.float32), language='en' if language == 'en' else 'tl', beam_size=5, condition_on_previous_text=False)[0])
            match = difflib.SequenceMatcher(None, plain(spoken, language), plain(heard, language), autojunk=False).ratio()
            if best is None or (round(match, 2), -len(wave)) > (round(best[0], 2), -len(best[2])):
                best = (match, heard, wave, take)
            if match >= GOOD and text not in again:
                break
        match, heard, wave, take = best
        sf.write(path.with_suffix('.wav'), wave, RATE)
        note.write_text(json.dumps({'text': text, 'spoken': spoken, 'heard': heard, 'match': round(match, 3), 'take': take, 'seconds': round(len(wave) / RATE, 2)}, ensure_ascii=False), encoding='utf-8')
        print(f'{"ok " if match >= GOOD else "LOW"} {match:.2f} take {take} {len(wave) / RATE:5.2f}s  {spoken}  <-  {heard}', flush=True)


def publish(work):
    index, clips = {}, {}
    for language in LANGUAGES:
        index[language] = {}
        for text, spoken in lines()[language].items():
            wave, _ = sf.read(work / language / f'{name_of(text, spoken)}.wav', dtype='float32')
            # A breath after a sentence, so the apps can play pieces straight after each other. "8" and "of 10." stay together.
            if text[-1] in '.!?':
                wave = np.concatenate([wave, np.zeros(RATE // 4, dtype=np.float32)])
            out = io.BytesIO()
            sf.write(out, wave, RATE, format='MP3', bitrate_mode='CONSTANT', compression_level=0.75)
            data = out.getvalue()
            # Named by what is in it, so a browser may keep a clip for good and a new recording is a new file.
            index[language][text] = f'{language}-{hashlib.sha256(data).hexdigest()[:12]}.mp3'
            clips[index[language][text]] = data
    for folder in (WEB_CLIPS, ANDROID_CLIPS):
        if folder.exists():
            for old in folder.glob('*.mp3'):
                old.unlink()
        folder.mkdir(parents=True, exist_ok=True)
        for name, data in clips.items():
            (folder / name).write_bytes(data)
    for path in INDEXES:
        path.write_text(json.dumps(index, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    print(f'{len(clips)} clips, {sum(map(len, clips.values())) / 1024:.0f} KB in each app')


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('step', choices=['record', 'publish'])
    parser.add_argument('language', nargs='?', choices=LANGUAGES)
    parser.add_argument('--work', type=Path, required=True)
    parser.add_argument('--server', default='http://127.0.0.1:8099')
    parser.add_argument('--recognizer', default='small', help='the faster-whisper model that checks each take')
    parser.add_argument('--again', nargs='+', default=[], metavar='TEXT', help='pieces to record again although they match, as written in voice.json')
    args = parser.parse_args()
    if args.step == 'publish':
        publish(args.work)
    elif args.language:
        record(args.language, args.work, args.server, args.recognizer, args.again)
    else:
        sys.exit('Say which language to record: en or fil.')


if __name__ == '__main__':
    main()
