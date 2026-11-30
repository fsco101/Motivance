-- #179: whether the animated demonstration shows a male or a female model. Kept on the account, so the phone and the web show the
-- same one. Null until the patient chooses; the apps then show the original drawing, the male model. Only the look of the model
-- changes: what it demonstrates, and what is measured, are the same for both. The profile's own update policy limits it to the
-- account itself.
alter table public.profiles add column guide_figure text check(guide_figure in ('male','female'));
grant update(guide_figure) on public.profiles to authenticated;
