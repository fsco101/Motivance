# Recorded voice-over (Kokoro and VoxCPM2)

**Why.** The owner wants a much better voice-over than the device's own, on the web and Android, and it must be free.

**What was asked.** "Use kokoro for much better voice-over" for the guide in web and mobile; for Tagalog, "use different voice generator" that is fluent; "i just want to use free voice-over"; "implement in both web app and mobile".

**Approaches**
- *Clips recorded ahead of time, shipped in both apps* (chosen): instant, offline on Android, the same on every device, no load beside the camera.
- *The models running on each device*: a large download, and not reliably faster than speech on phones.
- *A server that generates speech*: running costs, delay and a connection needed.

For Tagalog, VoxCPM2 was chosen because it is free, allows commercial use and runs on the owner's computer. Azure and ElevenLabs need an account or a paid plan; Meta MMS and OmniVoice weights are non-commercial.

**Design**
- An index from exact text to clip. A line plays from clips only when they cover all of it; otherwise the device's voice says it.
- Existing behaviour stays: the voice switch, the language setting, interrupting and queueing, silence until a press on the web, tones on a phone with no voice.
- One queue for clips and the device's voice, so lines never overlap: `ClipSpeaker` (web), `VoiceQueue` (Android).
- `scripts/check_voice.py` fails when a fixed line has no recording or the two apps' copies differ.
- The settings say the voice is AI-generated, and what a missing Tagalog device voice still means.

**Calls made for the owner**
- The voices: Kokoro's Heart, and the warm woman of the four Tagalog samples.
- Moti's help chat stays text only.

**Not included.** Recordings of therapists' own exercises.
