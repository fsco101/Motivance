#!/usr/bin/env python3
"""Proves the guide check catches each kind of mistake, by breaking a copy of the real guide."""
import copy
import json

import check_guide as check

GUIDE = json.loads(check.WEB.read_text(encoding='utf-8'))
QUESTIONS = json.loads(check.QUESTIONS.read_text(encoding='utf-8'))
FACTS = (check.labels(), *check.pages())


def broken(change, questions=QUESTIONS):
    guide = copy.deepcopy(GUIDE)
    change(guide)
    return check.problems(guide, questions, *FACTS)


def caught(text, found):
    assert any(text in line for line in found), (text, found)


assert broken(lambda g: None) == []
first = GUIDE['topics'][0]['id']
caught('missing fil text', broken(lambda g: g['topics'][0]['title'].update(fil=' ')))
caught('different numbers of steps', broken(lambda g: g['topics'][0]['steps']['fil'].pop()))
caught('shows no "Launch rocket" in en', broken(lambda g: g['topics'][0]['steps']['en'].append('Choose “Launch rocket”.')))
caught('roles must be among', broken(lambda g: g['topics'][0].update(roles=['admin'])))
caught('places must be for', broken(lambda g: g['places'].update(admin=[])))
caught('the web has no page "nowhere"', broken(lambda g: g['places']['patient'][1].update(web='nowhere')))
caught('Android has no route "NOWHERE"', broken(lambda g: g['places']['patient'][1].update(android='NOWHERE')))
caught('patient has no page "requests"', broken(lambda g: g['topics'][0].update(place='requests')))
caught('already has this id', broken(lambda g: g['topics'].append(copy.deepcopy(g['topics'][0]))))
caught('starter gone is not a topic', broken(lambda g: g['starters']['patient'].append('gone')))
caught(f'no question reaches {first}', broken(lambda g: None, [row for row in QUESTIONS if row['expect'] != first]))
for line in ("fetch('/ask')", 'https://api.example.com', 'import { supabase } from', 'OkHttpClient()', 'localStorage.setItem(question)'):
    assert check.code_problems({'guide.ts': line}), line
assert check.code_problems({'guide.ts': 'const reply = ask(role, text)'}) == []
for line in ('"openai": "6.0.0"', '"@anthropic-ai/sdk": "1"', 'com.google.ai.client.generativeai'):
    assert check.package_problems({'package.json': line}), line
print('The guide check catches every kind of mistake.')
