"""Checks Moti's guide, the in-app help chatbot. With --write, first copies the web's guide.json to Android.

Both apps carry the same guide.json, because each has to build without the other. This fails when:
- the two copies differ;
- an answer lacks English or Filipino, or the administrator has one;
- an answer opens a page the app does not have;
- an answer quotes a button name that app does not show in that language;
- no question in shared/guide/questions.json reaches an answer;
- the guide's code could reach a network or an AI service. The owner ruled both out.
"""
import json
from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / 'web/src/features/guide/guide.json'
ANDROID = ROOT / 'android/app/src/main/assets/guide/guide.json'
QUESTIONS = ROOT / 'shared/guide/questions.json'
ROLES = ('patient', 'therapist', 'scheduler')
APPS = ('web', 'android')
LANGUAGES = ('en', 'fil')
REPLIES = {'health', 'greeting', 'thanks', 'none'}
# What the guide is made of, in each app. None of it may reach out.
CODE = ['web/src/features/guide/*.ts*', 'web/src/components/MotiHead.tsx', 'android/app/src/main/java/com/motivance/feature/guide/*.kt',
        'android/app/src/main/java/com/motivance/data/local/GuideJson.kt', 'android/core/domain/src/main/kotlin/com/motivance/domain/Guide.kt']
REACHES_OUT = re.compile(r'\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|https?://|supabase|okhttp|HttpURLConnection|java\.net|localStorage|sessionStorage|SharedPreferences', re.I)
AI_PACKAGES = re.compile(r'openai|anthropic|generative-?ai|@google/genai|langchain|mistralai|cohere|ollama|huggingface|com\.google\.ai|firebase-(?:ai|vertexai)', re.I)


def flat(tree):
    for value in tree.values():
        if isinstance(value, dict):
            yield from flat(value)
        elif isinstance(value, str):
            yield value


def labels():
    """Every text each app shows, by app and language."""
    shown = {}
    for language in LANGUAGES:
        files = [f'{language}.json', f'booking.{language}.json', f'exercise.{language}.json']
        shown['web', language] = {text for name in files for text in flat(json.loads((ROOT / 'web/src/locales' / name).read_text(encoding='utf-8')))}
        folder = 'values' if language == 'en' else 'values-fil'
        strings = ET.parse(ROOT / 'android/app/src/main/res' / folder / 'strings.xml').getroot()
        shown['android', language] = {''.join(e.itertext()).replace("\\'", "'") for e in strings if e.tag == 'string'}
    return shown


def pages():
    """The web addresses under each workspace, and the Android routes."""
    routes = (ROOT / 'web/src/app/routes.tsx').read_text(encoding='utf-8')
    web = {}
    for role in ROLES:
        section = routes.split(f"path: '{role}', element: <WorkspaceFrame", 1)[1].split('<WorkspaceFrame', 1)[0]
        web[role] = {''} | set(re.findall(r"path: '([^':*]+)'", section))
    app = (ROOT / 'android/app/src/main/java/com/motivance/navigation/MotivanceApp.kt').read_text(encoding='utf-8')
    return web, set(re.findall(r'"([A-Z][A-Z_]+)" ->', app)) | {'HOME'}


def problems(guide, questions, shown, web_pages, android_pages):
    found = []
    seen = set()
    places = {role: {place['id']: place for place in guide['places'].get(role, [])} for role in ROLES}
    if set(guide['places']) != set(ROLES):
        found.append(f'places must be for {", ".join(ROLES)} only')
    for role in ROLES:
        for place in places[role].values():
            if place['web'] is not None and place['web'] not in web_pages[role]:
                found.append(f'{role} place {place["id"]}: the web has no page "{place["web"]}"')
            if place['android'] is not None and place['android'] not in android_pages:
                found.append(f'{role} place {place["id"]}: Android has no route "{place["android"]}"')
            if not all(place.get(language, '').strip() for language in LANGUAGES):
                found.append(f'{role} place {place["id"]} needs a name in both languages')
    for topic in guide['topics']:
        name = f'{topic["id"]} ({topic["app"]})'
        apps = APPS if topic['app'] == 'both' else (topic['app'],)
        if not topic['roles'] or not set(topic['roles']) <= set(ROLES):
            found.append(f'{name}: roles must be among {", ".join(ROLES)}')
            continue
        for app in apps:
            for role in topic['roles']:
                if (topic['id'], app, role) in seen:
                    found.append(f'{name}: {role} already has this id on {app}')
                seen.add((topic['id'], app, role))
                if topic['place'] is not None and places[role].get(topic['place'], {}).get(app) is None:
                    found.append(f'{name}: {role} has no page "{topic["place"]}" on {app}')
        if len(topic['steps']['en']) != len(topic['steps']['fil']):
            found.append(f'{name}: English and Filipino have different numbers of steps')
        for language in LANGUAGES:
            texts = [topic['title'].get(language, ''), *topic['steps'].get(language, [])]
            if len(texts) < 2 or not all(text.strip() for text in texts):
                found.append(f'{name}: missing {language} text')
            for quoted in re.findall('“([^”]+)”', ' '.join(texts)):
                for app in apps:
                    if quoted not in shown[app, language]:
                        found.append(f'{name}: {app} shows no "{quoted}" in {language}')
    ids = {topic['id'] for topic in guide['topics']}
    for role in ROLES:
        for starter in guide['starters'].get(role, []):
            if starter not in ids:
                found.append(f'{role} starter {starter} is not a topic')
    asked = set()
    for row in questions:
        if row['role'] not in ROLES or row['app'] not in (*APPS, 'both') or (row['expect'] not in REPLIES and row['expect'] not in ids):
            found.append(f'question "{row["ask"]}" names an unknown role, app or answer')
        for app in APPS if row['app'] == 'both' else (row['app'],):
            asked.add((row['expect'], app))
    for topic_id, app, _ in sorted(seen):
        if (topic_id, app) not in asked:
            found.append(f'no question reaches {topic_id} on {app}')
            asked.add((topic_id, app))
    return found


def code_problems(sources):
    return [f'{name}: "{match.group(0)}" could leave the device or keep what was typed' for name, text in sources.items() for match in REACHES_OUT.finditer(text)]


def package_problems(sources):
    return [f'{name}: "{match.group(0)}" is an AI service package' for name, text in sources.items() for match in AI_PACKAGES.finditer(text)]


def read(paths):
    return {str(path.relative_to(ROOT)).replace('\\', '/'): path.read_text(encoding='utf-8') for path in paths}


def main():
    if '--write' in sys.argv[1:]:
        ANDROID.parent.mkdir(parents=True, exist_ok=True)
        ANDROID.write_text(WEB.read_text(encoding='utf-8'), encoding='utf-8', newline='\n')
    guide = json.loads(WEB.read_text(encoding='utf-8'))
    questions = json.loads(QUESTIONS.read_text(encoding='utf-8'))
    found = problems(guide, questions, labels(), *pages())
    if WEB.read_text(encoding='utf-8') != ANDROID.read_text(encoding='utf-8'):
        found.append('The web and Android copies of guide.json differ. Edit the web copy, then run: python scripts/check_guide.py --write')
    found += code_problems(read(path for pattern in CODE for path in ROOT.glob(pattern) if '.test.' not in path.name))
    found += package_problems(read([ROOT / 'web/package.json', ROOT / 'android/app/build.gradle.kts', ROOT / 'android/gradle/libs.versions.toml']))
    if found:
        sys.exit('\n'.join(found))
    print(f'{len(guide["topics"])} answers in English and Filipino, {len(questions)} questions. Every page and button name exists, and nothing reaches a network.')


if __name__ == '__main__':
    main()
