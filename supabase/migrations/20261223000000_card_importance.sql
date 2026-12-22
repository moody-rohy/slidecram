-- Remember how important each card is (1-5, from concept extraction), so that
-- combining decks can keep the most important cards of every lecture.
-- Null = made before this was stored. Safe to run twice.
alter table public.cards add column if not exists importance smallint;

-- Tell the API about the new column straight away.
notify pgrst, 'reload schema';
