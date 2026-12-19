-- Songs and Chords Sion — Supabase PostgreSQL Schema
create extension if not exists "pgcrypto";

create table if not exists public.songs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  artist text default '',
  original_key text not null default 'C',
  target_key text not null default 'C',
  source_url text,
  source_type text not null default 'manual', -- 'manual' | 'web-link' | 'telegram' | 'pdf'
  language text default 'ru',
  raw_content text not null, -- ChordPro / chord-over-lyrics text with section labels
  structure_note text default '',
  tags text[] not null default '{}',
  is_temporary boolean not null default false,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.setlists (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  event_date date default current_date,
  print_mode text not null default 'both', -- 'both' | 'chords' | 'lyrics'
  columns integer not null default 2 check (columns in (1, 2)),
  share_token text unique default encode(extensions.gen_random_bytes(8), 'hex'),
  is_temporary boolean not null default false,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.setlist_items (
  id uuid primary key default gen_random_uuid(),
  setlist_id uuid not null references public.setlists(id) on delete cascade,
  song_id uuid not null references public.songs(id) on delete cascade,
  position integer not null default 0,
  override_key text,
  created_at timestamptz not null default now(),
  unique (setlist_id, song_id)
);

create index if not exists idx_songs_title on public.songs (title);
create index if not exists idx_songs_target_key on public.songs (target_key);
create index if not exists idx_songs_created_at on public.songs (created_at desc);
create index if not exists idx_songs_tags on public.songs using gin (tags);
create index if not exists idx_setlist_items_setlist_id on public.setlist_items (setlist_id, position);

-- Permissions for Data API
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.songs, public.setlists, public.setlist_items to anon, authenticated;

-- Enable RLS
alter table public.songs enable row level security;
alter table public.setlists enable row level security;
alter table public.setlist_items enable row level security;

-- Team workspace policies (single-team open read/write; tighten with auth.uid() when multi-tenant auth is added)
create policy "songs_team_read" on public.songs
  for select to anon, authenticated
  using (expires_at is null or expires_at > now());

create policy "songs_team_insert" on public.songs
  for insert to anon, authenticated
  with check (true);

create policy "songs_team_update" on public.songs
  for update to anon, authenticated
  using (true)
  with check (true);

create policy "songs_team_delete" on public.songs
  for delete to anon, authenticated
  using (true);

create policy "setlists_team_read" on public.setlists
  for select to anon, authenticated
  using (expires_at is null or expires_at > now());

create policy "setlists_team_insert" on public.setlists
  for insert to anon, authenticated
  with check (true);

create policy "setlists_team_update" on public.setlists
  for update to anon, authenticated
  using (true)
  with check (true);

create policy "setlists_team_delete" on public.setlists
  for delete to anon, authenticated
  using (true);

create policy "setlist_items_team_all" on public.setlist_items
  for all to anon, authenticated
  using (true)
  with check (true);
