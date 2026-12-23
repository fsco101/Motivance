# Recorded voice-over

The voice-over's fixed lines are recorded ahead of time with free models on a developer's computer, and shipped as MP3 clips in both apps. Nothing is generated on a patient's device, no text leaves it, and there is no cost per use.

| | English | Tagalog |
|---|---|---|
| Model | [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0) | [VoxCPM2](https://huggingface.co/openbmb/VoxCPM2) (Apache-2.0), 8-bit, through [llama.cpp](https://github.com/ggml-org/llama.cpp) (MIT) |
| Voice | `af_heart` | `shared/voice/tagalog-voice.mp3`, which VoxCPM2 made from the description "A warm, calm young Filipina woman, clear and friendly, speaking at a gentle pace". It is not a real person's voice |

Kokoro has no Tagalog. VoxCPM2's makers ask that generated speech is labelled, so the voice-over settings in both apps say the voice is AI-generated.

## What is recorded

`scripts/voice_lines.py` reads the lines from both apps' own text: praise, corrections, positioning guidance, the countdown, side changes, finish lines, and the names and instructions of the four built-in exercises (`shared/voice/exercises.json`). Lines with changing parts are joined from pieces, such as "Good effort today:", "8", "of 10.".

The device's own voice, as before, says anything the clips do not cover exactly: a therapist's own exercise, instructions an administrator has changed, a short finish with a target above 20, or a clip that cannot be loaded. A changed text therefore never plays an outdated recording. Without a Tagalog device voice, those lines are said in English, and the settings say so.

## Record again

Needed after changing a spoken line, adding a built-in exercise or choosing another voice. `python scripts/check_voice.py` names every line without a recording, and runs in CI.

1. Install in a virtual environment outside the repository, with Python 3.10 to 3.12: `pip install "kokoro>=0.9.4" soundfile faster-whisper`.
2. Download a llama.cpp release (b13642 was used) and, from `ggml-org/VoxCPM2-GGUF`, `VoxCPM2-Q8_0.gguf` and `mmproj-VoxCPM2-BF16.gguf`. They need about 3.8 GB of graphics memory.
3. Start the Tagalog server: `llama-server -m VoxCPM2-Q8_0.gguf -mm mmproj-VoxCPM2-BF16.gguf --host 127.0.0.1 --port 8099 -np 1`.
4. Record, with a work folder outside the repository. Finished takes are kept there, so only new lines are recorded:

   ```
   python scripts/generate_voice.py record en --work DIR
   python scripts/generate_voice.py record fil --work DIR
   python scripts/generate_voice.py publish --work DIR
   ```

5. Listen to the new clips. To replace one that sounds wrong, `record fil --again "sa 4." --work DIR` tries twelve new takes and keeps the clearest; then publish again. Finally run `python scripts/check_voice.py`.

Each take is transcribed by Whisper and compared with its text, and recorded again when they differ. That catches wrong, missing or added words. It does not judge pronunciation or tone, so a person still has to listen.

To change a voice, edit `KOKORO_VOICE` in `scripts/generate_voice.py` or replace `shared/voice/tagalog-voice.mp3`, use a new work folder, and record everything again.
