-- Songs and Chords Sion — Hardened Multi-Tenant Supabase PostgreSQL Schema
-- All tables require authenticated users and enforce workspace membership via RLS.
-- Never expose service_role key to the browser; only use anon/publishable key on the client.

create extension if not exists "pgcrypto";

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  kind text not null default 'personal' check (kind in ('personal', 'group')),
  invite_code text unique default encode(extensions.gen_random_bytes(6), 'hex'),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table if not exists public.songs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 200),
  artist text default '' check (char_length(artist) <= 150),
  original_key text not null default 'C',
  target_key text not null default 'C',
  source_url text check (source_url is null or char_length(source_url) <= 1000),
  source_type text not null default 'manual' check (source_type in ('manual', 'web-link', 'telegram', 'pdf')),
  language text default 'ru',
  raw_content text not null check (char_length(raw_content) <= 50000),
  structure_note text default '',
  tags text[] not null default '{}',
  is_temporary boolean not null default false,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.setlists (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 150),
  event_date date default current_date,
  print_mode text not null default 'both' check (print_mode in ('both', 'chords', 'lyrics')),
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

create index if not exists idx_workspace_members_user on public.workspace_members (user_id);
create index if not exists idx_songs_workspace on public.songs (workspace_id);
create index if not exists idx_songs_title on public.songs (title);
create index if not exists idx_songs_target_key on public.songs (target_key);
create index if not exists idx_songs_created_at on public.songs (created_at desc);
create index if not exists idx_songs_tags on public.songs using gin (tags);
create index if not exists idx_setlists_workspace on public.setlists (workspace_id);
create index if not exists idx_setlist_items_setlist_id on public.setlist_items (setlist_id, position);

-- Explicitly revoke anonymous access and grant only to authenticated role
revoke all on public.workspaces, public.workspace_members, public.songs, public.setlists, public.setlist_items from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.workspaces, public.workspace_members, public.songs, public.setlists, public.setlist_items to authenticated;

-- Enable Row Level Security on every exposed table
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.songs enable row level security;
alter table public.setlists enable row level security;
alter table public.setlist_items enable row level security;

-- Drop legacy open policies if upgrading from v0.1
drop policy if exists "songs_team_read" on public.songs;
drop policy if exists "songs_team_insert" on public.songs;
drop policy if exists "songs_team_update" on public.songs;
drop policy if exists "songs_team_delete" on public.songs;
drop policy if exists "setlists_team_read" on public.setlists;
drop policy if exists "setlists_team_insert" on public.setlists;
drop policy if exists "setlists_team_update" on public.setlists;
drop policy if exists "setlists_team_delete" on public.setlists;
drop policy if exists "setlist_items_team_all" on public.setlist_items;

-- Workspaces: visible only to members; only creator can create; only owners/admins can update/delete
create policy "workspaces_member_select" on public.workspaces
  for select to authenticated
  using (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = workspaces.id and wm.user_id = (select auth.uid())
    )
  );

create policy "workspaces_auth_insert" on public.workspaces
  for insert to authenticated
  with check (created_by = (select auth.uid()));

create policy "workspaces_admin_update" on public.workspaces
  for update to authenticated
  using (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = workspaces.id
        and wm.user_id = (select auth.uid())
        and wm.role in ('owner', 'admin')
    )
  )
  with check (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = workspaces.id
        and wm.user_id = (select auth.uid())
        and wm.role in ('owner', 'admin')
    )
  );

create policy "workspaces_owner_delete" on public.workspaces
  for delete to authenticated
  using (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = workspaces.id
        and wm.user_id = (select auth.uid())
        and wm.role = 'owner'
    )
  );

-- Workspace members: users see memberships in their workspaces; creators/owners manage roles
create policy "workspace_members_self_select" on public.workspace_members
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = workspace_members.workspace_id
        and wm.user_id = (select auth.uid())
    )
  );

create policy "workspace_members_creator_insert" on public.workspace_members
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.workspaces w
      where w.id = workspace_members.workspace_id
        and w.created_by = (select auth.uid())
    )
  );

create policy "workspace_members_owner_delete" on public.workspace_members
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = workspace_members.workspace_id
        and wm.user_id = (select auth.uid())
        and wm.role = 'owner'
    )
  );

-- Songs: strictly scoped to workspaces where the user is a member
create policy "songs_member_select" on public.songs
  for select to authenticated
  using (
    (expires_at is null or expires_at > now())
    and exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = songs.workspace_id and wm.user_id = (select auth.uid())
    )
  );

create policy "songs_member_insert" on public.songs
  for insert to authenticated
  with check (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = songs.workspace_id and wm.user_id = (select auth.uid())
    )
  );

create policy "songs_member_update" on public.songs
  for update to authenticated
  using (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = songs.workspace_id and wm.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = songs.workspace_id and wm.user_id = (select auth.uid())
    )
  );

create policy "songs_member_delete" on public.songs
  for delete to authenticated
  using (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = songs.workspace_id and wm.user_id = (select auth.uid())
    )
  );

-- Setlists: strictly scoped to workspaces where the user is a member
create policy "setlists_member_select" on public.setlists
  for select to authenticated
  using (
    (expires_at is null or expires_at > now())
    and exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = setlists.workspace_id and wm.user_id = (select auth.uid())
    )
  );

create policy "setlists_member_insert" on public.setlists
  for insert to authenticated
  with check (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = setlists.workspace_id and wm.user_id = (select auth.uid())
    )
  );

create policy "setlists_member_update" on public.setlists
  for update to authenticated
  using (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = setlists.workspace_id and wm.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = setlists.workspace_id and wm.user_id = (select auth.uid())
    )
  );

create policy "setlists_member_delete" on public.setlists
  for delete to authenticated
  using (
    exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = setlists.workspace_id and wm.user_id = (select auth.uid())
    )
  );

-- Setlist items: access allowed only if the parent setlist belongs to the user's workspace
create policy "setlist_items_member_select" on public.setlist_items
  for select to authenticated
  using (
    exists (
      select 1 from public.setlists sl
      join public.workspace_members wm on wm.workspace_id = sl.workspace_id
      where sl.id = setlist_items.setlist_id and wm.user_id = (select auth.uid())
    )
  );

create policy "setlist_items_member_insert" on public.setlist_items
  for insert to authenticated
  with check (
    exists (
      select 1 from public.setlists sl
      join public.workspace_members wm on wm.workspace_id = sl.workspace_id
      where sl.id = setlist_items.setlist_id and wm.user_id = (select auth.uid())
    )
  );

create policy "setlist_items_member_update" on public.setlist_items
  for update to authenticated
  using (
    exists (
      select 1 from public.setlists sl
      join public.workspace_members wm on wm.workspace_id = sl.workspace_id
      where sl.id = setlist_items.setlist_id and wm.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.setlists sl
      join public.workspace_members wm on wm.workspace_id = sl.workspace_id
      where sl.id = setlist_items.setlist_id and wm.user_id = (select auth.uid())
    )
  );

create policy "setlist_items_member_delete" on public.setlist_items
  for delete to authenticated
  using (
    exists (
      select 1 from public.setlists sl
      join public.workspace_members wm on wm.workspace_id = sl.workspace_id
      where sl.id = setlist_items.setlist_id and wm.user_id = (select auth.uid())
    )
  );
