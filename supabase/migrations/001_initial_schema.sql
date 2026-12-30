-- Reference SQL migration for external Supabase / PostgreSQL deployments.
-- Note: The live AI Studio preview runs on Firebase Auth + Firestore with signed Express blob storage.

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  email text not null unique,
  avatar_url text default '',
  storage_quota_bytes bigint not null default 16106127360,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  parent_folder_id uuid references public.folders(id) on delete cascade,
  name text not null,
  color text not null default '#5F6368',
  is_starred boolean not null default false,
  is_trashed boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.files (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  folder_id uuid references public.folders(id) on delete set null,
  name text not null,
  file_type text not null,
  mime_type text not null,
  file_size bigint not null check (file_size >= 0),
  storage_path text not null,
  description text not null default '',
  is_starred boolean not null default false,
  is_trashed boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.file_shares (
  id uuid primary key default gen_random_uuid(),
  file_id uuid references public.files(id) on delete cascade,
  folder_id uuid references public.folders(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  shared_with_email text not null,
  shared_with_user_id uuid references public.profiles(id) on delete set null,
  permission text not null check (permission in ('viewer', 'commenter', 'editor')),
  share_token text not null unique,
  access_mode text not null default 'restricted' check (access_mode in ('restricted', 'anyone')),
  created_at timestamptz not null default now()
);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  file_id uuid references public.files(id) on delete set null,
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_files_owner on public.files(owner_id);
create index if not exists idx_files_folder on public.files(folder_id);
create index if not exists idx_folders_owner on public.folders(owner_id);
create index if not exists idx_shares_email on public.file_shares(shared_with_email);
create index if not exists idx_shares_token on public.file_shares(share_token);

alter table public.profiles enable row level security;
alter table public.folders enable row level security;
alter table public.files enable row level security;
alter table public.file_shares enable row level security;
alter table public.activities enable row level security;
alter table public.notifications enable row level security;

create policy "profiles_owner_all" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

create policy "folders_owner_all" on public.folders
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "files_owner_all" on public.files
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "shares_owner_or_recipient_read" on public.file_shares
  for select using (
    auth.uid() = owner_id
    or auth.uid() = shared_with_user_id
    or lower(auth.jwt() ->> 'email') = lower(shared_with_email)
  );

create policy "shares_owner_write" on public.file_shares
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "activities_owner_all" on public.activities
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "notifications_owner_all" on public.notifications
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
