"""Checks the recorded voice-over. Run it after changing a spoken line, an exercise's instructions or a recording.

Both apps carry the same clips and index, because each has to build without the other. This fails when:
- a fixed line has no recording, so patients would hear the device's voice in the middle of a session;
- a clip is missing, damaged, left over, or differs between the apps;
- shared/voice/exercises.json no longer matches the built-in exercises in the migrations.

To record what is missing, see docs/operations/VOICE-OVER.md.
"""
import hashlib
import json
from pathlib import Path
import sys

from voice_lines import LANGUAGES, MOST, ROOT, android_words, exercises, join, lines, web_words

WEB_CLIPS = ROOT / 'web/public/voice'
ANDROID_CLIPS = ROOT / 'android/app/src/main/assets/voice'
WEB_INDEX = ROOT / 'web/src/features/exercise/coach/voice.json'
ANDROID_INDEX = ANDROID_CLIPS / 'voice.json'
# Both copies together stay small enough to download with the apps.
BUDGET = 4 * 1024 * 1024


def spoken(words, language):
    """Whole lines as the apps build them, with every built-in exercise."""
    yield from words['counted']
    yield from (text for key, text in words.items() if isinstance(text, str) and '{{' not in text and key not in ('left', 'right'))
    yield from map(str, range(1, 6))
    for exercise in exercises():
        yield exercise['instructions'][language]
        for name in {exercise['name'][each] for each in (('en',) if language == 'en' else LANGUAGES)}:
            for done, following in (('left', 'right'), ('right', 'left')):
                yield words['sideDone'].replace('{{done}}', words[done]).replace('{{next}}', words[following]).replace('{{name}}', name)
    for target in range(1, MOST + 1):
        for done in range(target):
            short = words['finishShort'].replace('{{done}}', str(done)).replace('{{target}}', str(target))
            yield from (short, f"{short} {words['dayDone']}")
    yield f"{words['finishTarget']} {words['dayDone']}"


def unrecorded(index, texts):
    return [text for text in texts if join(text, index) is None]


def clip_problems(index, web, android):
    """`web` and `android` hold each app's clips by file name."""
    found = []
    named = {file for pieces in index.values() for file in pieces.values()}
    for app, clips in (('web', web), ('Android', android)):
        found += [f'{app} has no clip {file}' for file in sorted(named - set(clips))]
        found += [f'{app} has a clip nothing uses: {file}' for file in sorted(set(clips) - named)]
        # Each name holds the start of the clip's own hash.
        found += [f'{app} clip {file} is not what was recorded' for file, data in sorted(clips.items())
                  if file in named and hashlib.sha256(data).hexdigest()[:12] != Path(file).stem.split('-')[-1]]
        size = sum(map(len, clips.values()))
        if size > BUDGET:
            found.append(f'{app} clips are {size / 1024:.0f} KB, over the {BUDGET / 1024:.0f} KB budget')
    return found


def main():
    found = []
    index = json.loads(WEB_INDEX.read_text(encoding='utf-8'))
    if index != json.loads(ANDROID_INDEX.read_text(encoding='utf-8')):
        found.append('The two copies of voice.json differ')
    for language in LANGUAGES:
        for app, words in (('web', web_words(language)), ('Android', android_words(language))):
            found += [f'{app}, {language}: no recording for "{text}"' for text in unrecorded(index[language], spoken(words, language))]
        found += [f'{language}: a recording nothing says: "{text}"' for text in index[language] if text not in lines()[language]]
    migrations = '\n'.join(path.read_text(encoding='utf-8') for path in sorted((ROOT / 'supabase/migrations').glob('*.sql'))).replace("''", "'")
    found += [f'No migration has the instructions "{text[:50]}..."' for exercise in exercises() for text in exercise['instructions'].values() if text not in migrations]
    clips = [{path.name: path.read_bytes() for path in folder.glob('*.mp3')} for folder in (WEB_CLIPS, ANDROID_CLIPS)]
    found += clip_problems(index, *clips)
    if found:
        sys.exit('\n'.join(found))
    print(f'{len(clips[0])} clips, {sum(map(len, clips[0].values())) / 1024:.0f} KB in each app; every fixed line is recorded in both languages.')


if __name__ == '__main__':
    main()
