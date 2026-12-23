"""Tests scripts/check_voice.py and the lines it reads."""
import hashlib
import unittest

from check_voice import clip_problems, spoken, unrecorded
from voice_lines import LANGUAGES, android_words, join, lines, web_words


class Voice(unittest.TestCase):
    def test_pieces_cover_every_line_of_both_apps(self):
        for language in LANGUAGES:
            for words in (web_words(language), android_words(language)):
                self.assertEqual(unrecorded(lines()[language], spoken(words, language)), [])

    def test_a_changed_line_is_noticed(self):
        words = {**web_words('en'), 'missedFast': 'Try again, much slower.'}
        self.assertEqual(unrecorded(lines()['en'], spoken(words, 'en')), ['Try again, much slower.'])

    def test_a_line_is_covered_exactly_or_not_at_all(self):
        known = lines()['en']
        self.assertEqual(join('Good effort today: 8 of 10.', known), ['Good effort today:', '8', 'of 10.'])
        self.assertIsNone(join('Good effort today: 8 of 21.', known))
        self.assertIsNone(join('Left side done. Next: Right side, My own exercise.', known))

    def test_missing_damaged_and_left_over_clips_are_found(self):
        good = b'clip'
        name = f'en-{hashlib.sha256(good).hexdigest()[:12]}.mp3'
        index = {'en': {'Great!': name}, 'fil': {}}
        self.assertEqual(clip_problems(index, {name: good}, {name: good}), [])
        self.assertEqual(clip_problems(index, {}, {name: b'other', 'en-old.mp3': good}),
                         [f'web has no clip {name}', 'Android has a clip nothing uses: en-old.mp3', f'Android clip {name} is not what was recorded'])


if __name__ == '__main__':
    unittest.main()
