-- ONE7 AI — Sprint 2: Projects, Project Files, Storage Bucket, and User-Controlled Memory
-- Idempotent migration script. Run in the Supabase SQL Editor.

create extension if not exists "pgcrypto";

-- =============================================================================
-- 1. Projects
-- =============================================================================

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade not null,
  name text not null,
  description text default '',
  instructions text default '',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists projects_user_id_idx
  on public.projects (user_id, updated_at desc);

alter table public.projects enable row level security;

drop policy if exists "projects_select_own" on public.projects;
create policy "projects_select_own"
  on public.projects for select
  using (auth.uid() = user_id);

drop policy if exists "projects_insert_own" on public.projects;
create policy "projects_insert_own"
  on public.projects for insert
  with check (auth.uid() = user_id);

drop policy if exists "projects_update_own" on public.projects;
create policy "projects_update_own"
  on public.projects for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "projects_delete_own" on public.projects;
create policy "projects_delete_own"
  on public.projects for delete
  using (auth.uid() = user_id);

-- =============================================================================
-- 2. Project Files
-- =============================================================================

create table if not exists public.project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects (id) on delete cascade not null,
  user_id uuid references auth.users (id) on delete cascade not null,
  name text not null,
  storage_path text,
  mime_type text,
  size_bytes bigint,
  extracted_text text default '',
  created_at timestamptz default now()
);

create index if not exists project_files_user_id_idx
  on public.project_files (user_id);

create index if not exists project_files_project_id_idx
  on public.project_files (project_id, created_at desc);

alter table public.project_files enable row level security;

drop policy if exists "project_files_select_own" on public.project_files;
create policy "project_files_select_own"
  on public.project_files for select
  using (auth.uid() = user_id);

drop policy if exists "project_files_insert_own" on public.project_files;
create policy "project_files_insert_own"
  on public.project_files for insert
  with check (auth.uid() = user_id);

drop policy if exists "project_files_update_own" on public.project_files;
create policy "project_files_update_own"
  on public.project_files for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "project_files_delete_own" on public.project_files;
create policy "project_files_delete_own"
  on public.project_files for delete
  using (auth.uid() = user_id);

-- =============================================================================
-- 3. User-Controlled Memories
-- =============================================================================

create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade not null,
  content text not null,
  category text default 'general',
  enabled boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists memories_user_id_idx
  on public.memories (user_id, updated_at desc);

alter table public.memories enable row level security;

drop policy if exists "memories_select_own" on public.memories;
create policy "memories_select_own"
  on public.memories for select
  using (auth.uid() = user_id);

drop policy if exists "memories_insert_own" on public.memories;
create policy "memories_insert_own"
  on public.memories for insert
  with check (auth.uid() = user_id);

drop policy if exists "memories_update_own" on public.memories;
create policy "memories_update_own"
  on public.memories for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "memories_delete_own" on public.memories;
create policy "memories_delete_own"
  on public.memories for delete
  using (auth.uid() = user_id);

-- =============================================================================
-- 4. Private Storage Bucket: project-files
-- =============================================================================

insert into storage.buckets (id, name, public)
values ('project-files', 'project-files', false)
on conflict (id) do update
set public = false;

drop policy if exists "project_files_storage_select_own" on storage.objects;
create policy "project_files_storage_select_own"
  on storage.objects for select
  using (
    bucket_id = 'project-files'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "project_files_storage_insert_own" on storage.objects;
create policy "project_files_storage_insert_own"
  on storage.objects for insert
  with check (
    bucket_id = 'project-files'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "project_files_storage_update_own" on storage.objects;
create policy "project_files_storage_update_own"
  on storage.objects for update
  using (
    bucket_id = 'project-files'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'project-files'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "project_files_storage_delete_own" on storage.objects;
create policy "project_files_storage_delete_own"
  on storage.objects for delete
  using (
    bucket_id = 'project-files'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
