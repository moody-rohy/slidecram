-- SlideCram schema: decks, cards, RAG chunks (pgvector), rate limits.
-- All access goes through the Next.js server with the service-role key, so
-- RLS is enabled with no public policies (the anon key can read nothing).

create extension if not exists vector with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------- decks
create table if not exists public.decks (
  id               uuid primary key default extensions.gen_random_uuid(),
  title            text not null,
  page_count       int  not null default 0,
  is_example       boolean not null default false,
  edit_token_hash  text,                       -- sha256 of the owner's edit token
  prompt_versions  jsonb not null default '{}'::jsonb,
  model            text,
  regen_count      int  not null default 0,
  created_at       timestamptz not null default now(),
  expires_at       timestamptz default (now() + interval '30 days')  -- null = never (example deck)
);
create index if not exists decks_expires_at_idx on public.decks (expires_at);

-- ---------------------------------------------------------------- cards
create table if not exists public.cards (
  id           uuid primary key default extensions.gen_random_uuid(),
  deck_id      uuid not null references public.decks(id) on delete cascade,
  front        text not null,
  back         text not null,
  topic        text not null default 'General',
  kind         text not null default 'definition',
  source_page  int  not null,
  position     int  not null,
  updated_at   timestamptz not null default now()
);
create index if not exists cards_deck_idx on public.cards (deck_id, position);

-- ---------------------------------------------------------------- chunks (RAG)
create table if not exists public.chunks (
  id         bigint generated always as identity primary key,
  deck_id    uuid not null references public.decks(id) on delete cascade,
  page       int  not null,
  content    text not null,
  embedding  extensions.vector(768) not null
);
create index if not exists chunks_deck_idx on public.chunks (deck_id);
-- HNSW index with cosine distance (works well at any table size, no training step).
create index if not exists chunks_embedding_hnsw
  on public.chunks using hnsw (embedding extensions.vector_cosine_ops);

-- Top-k most similar chunks *within one deck*.
create or replace function public.match_chunks(
  query_embedding extensions.vector(768),
  p_deck_id uuid,
  match_count int default 4
)
returns table (id bigint, page int, content text, similarity float)
language sql stable
set search_path = public, extensions
as $$
  select c.id, c.page, c.content, 1 - (c.embedding <=> query_embedding) as similarity
  from public.chunks c
  where c.deck_id = p_deck_id
  order by c.embedding <=> query_embedding
  limit match_count;
$$;

-- ---------------------------------------------------------------- rate limits
create table if not exists public.rate_limits (
  ip_hash  text not null,
  day      date not null default current_date,
  count    int  not null default 0,
  primary key (ip_hash, day)
);

-- Atomically consume one unit; returns true if still within the limit.
create or replace function public.consume_rate_limit(p_ip_hash text, p_limit int)
returns boolean
language plpgsql
set search_path = public
as $$
declare new_count int;
begin
  insert into public.rate_limits (ip_hash, day, count)
  values (p_ip_hash, current_date, 1)
  on conflict (ip_hash, day) do update set count = public.rate_limits.count + 1
  returning count into new_count;
  return new_count <= p_limit;
end;
$$;

-- Give back a unit when generation fails, so errors don't eat a student's quota.
create or replace function public.refund_rate_limit(p_ip_hash text)
returns void
language sql
set search_path = public
as $$
  update public.rate_limits set count = greatest(count - 1, 0)
  where ip_hash = p_ip_hash and day = current_date;
$$;

-- ---------------------------------------------------------------- cleanup
create or replace function public.delete_expired()
returns void
language sql
set search_path = public
as $$
  delete from public.decks where expires_at is not null and expires_at < now();
  delete from public.rate_limits where day < current_date - 2;
$$;

-- ---------------------------------------------------------------- security
-- Newer Supabase projects don't auto-grant table access to API roles, so the
-- server role is granted explicitly; anon/authenticated get nothing.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.decks, public.cards, public.chunks, public.rate_limits to service_role;
revoke all on public.decks, public.cards, public.chunks, public.rate_limits from anon, authenticated;

alter table public.decks       enable row level security;
alter table public.cards       enable row level security;
alter table public.chunks      enable row level security;
alter table public.rate_limits enable row level security;

revoke execute on function public.match_chunks(extensions.vector, uuid, int) from public, anon, authenticated;
revoke execute on function public.consume_rate_limit(text, int) from public, anon, authenticated;
revoke execute on function public.refund_rate_limit(text) from public, anon, authenticated;
revoke execute on function public.delete_expired() from public, anon, authenticated;
grant execute on function public.match_chunks(extensions.vector, uuid, int) to service_role;
grant execute on function public.consume_rate_limit(text, int) to service_role;
grant execute on function public.refund_rate_limit(text) to service_role;
grant execute on function public.delete_expired() to service_role;
