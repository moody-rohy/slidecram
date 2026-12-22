-- Decks now live 90 days and are extended while in use (POST /api/decks/[id]/touch).
-- The app sets expires_at itself, so it works before and after this runs.

alter table public.decks alter column expires_at set default (now() + interval '90 days');

-- Give decks made under the old 30-day rule the same 90 days.
-- Never shortens a deck, revives an expired one, or touches "never expires" (null).
update public.decks
set expires_at = created_at + interval '90 days'
where expires_at > now()
  and expires_at < created_at + interval '90 days';
