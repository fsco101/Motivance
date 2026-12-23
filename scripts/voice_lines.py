"""The fixed lines the voice-over says, read from both apps' own text, so a changed line is noticed.

A line is spoken by joining recorded pieces: a whole phrase, or for a line with changing parts ("Good effort today: 8 of 10.")
its parts. Text the pieces do not cover exactly, such as a therapist's own exercise, is left to the device's voice.
"""
import json
from pathlib import Path
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
LANGUAGES = ('en', 'fil')
EXERCISES = ROOT / 'shared/voice/exercises.json'
# Short finishes are recorded up to this target. A longer one is left to the device's voice.
MOST = 20
SPOKEN_QUALITY = {'NO_PERSON': 'quality_no_person', 'MULTIPLE_PEOPLE': 'quality_multiple', 'LOW_CONFIDENCE': 'quality_confidence',
                  'OUT_OF_FRAME': 'quality_frame', 'DEGENERATE': 'quality_geometry', 'TRUNK_LEAN': 'quality_lean'}
ENGLISH = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split()
TAGALOG = ('sero isa dalawa tatlo apat lima anim pito walo siyam sampu labing-isa labindalawa labintatlo labing-apat labinlima '
           'labing-anim labimpito labingwalo labinsiyam dalawampu').split()


def web_words(language):
    """The phrases as the web app has them, by the name used here."""
    bundle = json.loads((ROOT / f'web/src/locales/exercise.{language}.json').read_text(encoding='utf-8'))
    cue = bundle['cue']
    return {**{key: cue[key] for key in ('missedRange', 'missedFast', 'missedSlow', 'targetReached', 'sideDone', 'go', 'complete', 'left', 'right',
                                         'finishTarget', 'finishShort', 'dayDone')},
            'counted': cue['counted'], **{key: bundle['quality'][key] for key in SPOKEN_QUALITY}}


def android_words(language):
    """The same phrases as Android has them, with its numbered places turned into the web's named ones."""
    root = ET.parse(ROOT / 'android/app/src/main/res' / ('values' if language == 'en' else 'values-fil') / 'strings.xml').getroot()
    clean = lambda element: ''.join(element.itertext()).replace("\\'", "'").replace('\\"', '"')
    text = {e.get('name'): clean(e) for e in root if e.tag == 'string'}
    praise = next(e for e in root if e.tag == 'string-array' and e.get('name') == 'cue_counted')
    names = {'missedRange': 'cue_missed_range', 'missedFast': 'cue_missed_fast', 'missedSlow': 'cue_missed_slow', 'targetReached': 'cue_target_keep_going',
             'sideDone': 'cue_side_done', 'go': 'cue_go', 'complete': 'cue_set_complete', 'left': 'left_side', 'right': 'right_side',
             'finishTarget': 'cue_finish_target', 'finishShort': 'cue_finish_short', 'dayDone': 'cue_finish_day_done', **SPOKEN_QUALITY}
    words = {key: text[name] for key, name in names.items()}
    for place, name in (('%1$s', '{{done}}'), ('%2$s', '{{next}}'), ('%3$s', '{{name}}')):
        words['sideDone'] = words['sideDone'].replace(place, name)
    for place, name in (('%1$d', '{{done}}'), ('%2$d', '{{target}}')):
        words['finishShort'] = words['finishShort'].replace(place, name)
    return {**words, 'counted': [clean(item) for item in praise]}


def sentences(text):
    return [part for part in re.split(r'(?<=[.!?])\s+', text.strip()) if part]


def exercises():
    return json.loads(EXERCISES.read_text(encoding='utf-8'))


def names(language):
    """The names said in this language. The Tagalog voice also says English names, for an app shown in English."""
    found = [exercise['name'][each] for each in (('en',) if language == 'en' else LANGUAGES) for exercise in exercises()]
    return list(dict.fromkeys(found))


def pieces(language, words):
    """Every piece to record, as text in the app -> text for the voice to say."""
    number = ENGLISH if language == 'en' else TAGALOG
    whole = [*words['counted'], *(words[key] for key in ('missedRange', 'missedFast', 'missedSlow', 'targetReached', 'go', 'complete', 'finishTarget', 'dayDone', *SPOKEN_QUALITY))]
    # "Left side done." then "Next: Right side, Elbow flexion."
    done, following = sentences(words['sideDone'])
    for side in ('left', 'right'):
        whole.append(done.replace('{{done}}', words[side]))
        whole += [following.replace('{{next}}', words[side]).replace('{{name}}', name) for name in names(language)]
    whole += [sentence for exercise in exercises() for sentence in sentences(exercise['instructions'][language])]
    found = {text: text for text in whole}
    # "Good effort today:" then "8" then "of 10."
    lead, rest = words['finishShort'].split(' {{done}} ')
    found[lead] = lead
    for n in range(MOST):
        found[str(n)] = number[n].capitalize() + '.'
    for n in range(1, MOST + 1):
        found[rest.replace('{{target}}', str(n))] = rest.replace('{{target}}', number[n])
    return found


def lines():
    """The pieces for both apps, by language."""
    return {language: {**pieces(language, web_words(language)), **pieces(language, android_words(language))} for language in LANGUAGES}


def join(text, known):
    """The recorded pieces that make up exactly this text, longest first, or None. Both apps do the same."""
    text = ' '.join(text.split())
    if not text:
        return []
    ends = [i for i, c in enumerate(text) if c == ' '] + [len(text)]
    for end in reversed(ends):
        if text[:end] in known:
            rest = join(text[end:].lstrip(' '), known)
            if rest is not None:
                return [text[:end], *rest]
    return None
