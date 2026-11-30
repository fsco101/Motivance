-- #177: the language the voice-over speaks, English ('en') or Tagalog ('fil'), whatever language the app is shown in. Kept on the
-- account, so the phone and the web speak the same one. Null until the patient chooses; the voice then follows the app's language,
-- as it did before. The profile's own update policy limits it to the account itself.
alter table public.profiles add column voice_language text check(voice_language in ('en','fil'));
grant update(voice_language) on public.profiles to authenticated;
