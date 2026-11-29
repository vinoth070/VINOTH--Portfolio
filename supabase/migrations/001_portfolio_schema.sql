-- =============================================================================
-- Vinoth Portfolio -- Supabase Schema, Owner-Only RLS & Storage Policies
-- =============================================================================
-- Instructions:
-- 1. Create a single owner user in Supabase Auth (Authentication -> Users -> Add User).
-- 2. Copy that user's UUID.
-- 3. Run this entire script in the Supabase SQL Editor.
-- 4. Replace the placeholder UUID in the `portfolio_owner_config` INSERT at the
--    bottom of this file (or run an UPDATE) with your actual owner Auth User UUID.
-- =============================================================================

create extension if not exists pgcrypto;

-- 1. Single-owner configuration table (private; never readable by anon)
create table if not exists public.portfolio_owner_config (
  id int primary key default 1 check (id = 1),
  owner_user_id uuid not null,
  updated_at timestamptz not null default now()
);

alter table public.portfolio_owner_config enable row level security;

drop policy if exists "Owner can read own config" on public.portfolio_owner_config;
create policy "Owner can read own config"
  on public.portfolio_owner_config
  for select
  to authenticated
  using (auth.uid() = owner_user_id);

-- Helper function used across all RLS & Storage policies
create or replace function public.is_portfolio_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.portfolio_owner_config
    where id = 1
      and owner_user_id = auth.uid()
  );
$$;

-- 2. Profile & Contact (single public row)
create table if not exists public.portfolio_profile (
  id int primary key default 1 check (id = 1),
  display_name text not null default 'Vinoth',
  hero_tagline text not null default 'an aspiring technology creator exploring computer science, coding and creative digital projects',
  about_heading text not null default 'About me',
  about_paragraph text not null default 'With more than five years of experience in design, i focus on branding, web design, and user experience, i truly enjoy working with businesses that aim to stand out and present their best image. Let''s build something incredible together!',
  bio_text text not null default '',
  profile_image_url text not null default '/assets/aistudio/WhatsApp_Image_2026-11-29_at_9.55.23_PM_cf01a7c4.jpeg',
  education_summary text not null default 'Integrated M.Tech, Computer Science and Engineering, VIT-AP University',
  email text not null default 'vinoth.contact@example.com',
  contact_destination text not null default 'mailto:vinoth.contact@example.com',
  location text not null default 'VIT-AP University (Editable)',
  linkedin_url text not null default '',
  github_url text not null default '',
  extra_socials jsonb not null default '[]'::jsonb,
  resume_url text not null default '',
  resume_file_name text not null default '',
  resume_uploaded_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.portfolio_profile enable row level security;

drop policy if exists "Public can read portfolio profile" on public.portfolio_profile;
create policy "Public can read portfolio profile"
  on public.portfolio_profile
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Owner can insert portfolio profile" on public.portfolio_profile;
create policy "Owner can insert portfolio profile"
  on public.portfolio_profile
  for insert
  to authenticated
  with check (public.is_portfolio_owner());

drop policy if exists "Owner can update portfolio profile" on public.portfolio_profile;
create policy "Owner can update portfolio profile"
  on public.portfolio_profile
  for update
  to authenticated
  using (public.is_portfolio_owner())
  with check (public.is_portfolio_owner());

drop policy if exists "Owner can delete portfolio profile" on public.portfolio_profile;
create policy "Owner can delete portfolio profile"
  on public.portfolio_profile
  for delete
  to authenticated
  using (public.is_portfolio_owner());

-- 3. Skills
create table if not exists public.portfolio_skills (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'General',
  level_description text not null default '',
  icon text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.portfolio_skills enable row level security;

drop policy if exists "Public can read skills" on public.portfolio_skills;
create policy "Public can read skills"
  on public.portfolio_skills
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Owner can manage skills" on public.portfolio_skills;
create policy "Owner can manage skills"
  on public.portfolio_skills
  for all
  to authenticated
  using (public.is_portfolio_owner())
  with check (public.is_portfolio_owner());

-- 4. Education
create table if not exists public.portfolio_education (
  id uuid primary key default gen_random_uuid(),
  course text not null,
  institution text not null,
  dates text not null default '',
  description text not null default '',
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.portfolio_education enable row level security;

drop policy if exists "Public can read education" on public.portfolio_education;
create policy "Public can read education"
  on public.portfolio_education
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Owner can manage education" on public.portfolio_education;
create policy "Owner can manage education"
  on public.portfolio_education
  for all
  to authenticated
  using (public.is_portfolio_owner())
  with check (public.is_portfolio_owner());

-- 5. Projects
create table if not exists public.portfolio_projects (
  id uuid primary key default gen_random_uuid(),
  number text not null default '01',
  title text not null,
  category text not null default 'Client',
  project_type text not null default 'Web / 3D',
  description text not null default '',
  github_url text not null default '',
  live_url text not null default '',
  tags text[] not null default '{}',
  images jsonb not null default '[]'::jsonb,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.portfolio_projects enable row level security;

drop policy if exists "Public can read projects" on public.portfolio_projects;
create policy "Public can read projects"
  on public.portfolio_projects
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Owner can manage projects" on public.portfolio_projects;
create policy "Owner can manage projects"
  on public.portfolio_projects
  for all
  to authenticated
  using (public.is_portfolio_owner())
  with check (public.is_portfolio_owner());

-- 6. Services
create table if not exists public.portfolio_services (
  id uuid primary key default gen_random_uuid(),
  number text not null,
  name text not null,
  description text not null,
  sort_order int not null default 0
);

alter table public.portfolio_services enable row level security;

drop policy if exists "Public can read services" on public.portfolio_services;
create policy "Public can read services"
  on public.portfolio_services
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Owner can manage services" on public.portfolio_services;
create policy "Owner can manage services"
  on public.portfolio_services
  for all
  to authenticated
  using (public.is_portfolio_owner())
  with check (public.is_portfolio_owner());

-- 7. Living Portrait Asset Versions (59-state atomic versioned sets)
create table if not exists public.portfolio_portrait_versions (
  id uuid primary key default gen_random_uuid(),
  version_label text not null,
  status text not null check (status in ('draft', 'active', 'archived')),
  reference_image_url text not null default '',
  assets jsonb not null default '{}'::jsonb,
  is_complete boolean not null default false,
  created_at timestamptz not null default now(),
  published_at timestamptz
);

alter table public.portfolio_portrait_versions enable row level security;

drop policy if exists "Public can read active portrait version only" on public.portfolio_portrait_versions;
create policy "Public can read active portrait version only"
  on public.portfolio_portrait_versions
  for select
  to anon, authenticated
  using (status = 'active' or public.is_portfolio_owner());

drop policy if exists "Owner can manage portrait versions" on public.portfolio_portrait_versions;
create policy "Owner can manage portrait versions"
  on public.portfolio_portrait_versions
  for all
  to authenticated
  using (public.is_portfolio_owner())
  with check (public.is_portfolio_owner());

-- 8. Visitor Contact Inquiries (public insert, owner-only read/delete)
create table if not exists public.contact_inquiries (
  id uuid primary key default gen_random_uuid(),
  sender_name text not null check (char_length(sender_name) between 1 and 120),
  sender_email text not null check (char_length(sender_email) between 3 and 254),
  message text not null check (char_length(message) between 1 and 4000),
  created_at timestamptz not null default now()
);

alter table public.contact_inquiries enable row level security;

drop policy if exists "Anyone can submit a valid inquiry" on public.contact_inquiries;
create policy "Anyone can submit a valid inquiry"
  on public.contact_inquiries
  for insert
  to anon, authenticated
  with check (
    char_length(trim(sender_name)) > 0
    and char_length(trim(sender_email)) > 2
    and char_length(trim(message)) > 0
  );

drop policy if exists "Owner can read and delete inquiries" on public.contact_inquiries;
create policy "Owner can read and delete inquiries"
  on public.contact_inquiries
  for select
  to authenticated
  using (public.is_portfolio_owner());

drop policy if exists "Owner can delete inquiries" on public.contact_inquiries;
create policy "Owner can delete inquiries"
  on public.contact_inquiries
  for delete
  to authenticated
  using (public.is_portfolio_owner());

-- =============================================================================
-- Storage Buckets & Owner-Only Storage Policies
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('portfolio-media', 'portfolio-media', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('portfolio-resumes', 'portfolio-resumes', true, 10485760, array['application/pdf']),
  ('portrait-assets', 'portrait-assets', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read portfolio storage" on storage.objects;
create policy "Public read portfolio storage"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id in ('portfolio-media', 'portfolio-resumes', 'portrait-assets'));

drop policy if exists "Owner upload portfolio storage" on storage.objects;
create policy "Owner upload portfolio storage"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id in ('portfolio-media', 'portfolio-resumes', 'portrait-assets')
    and public.is_portfolio_owner()
  );

drop policy if exists "Owner update portfolio storage" on storage.objects;
create policy "Owner update portfolio storage"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id in ('portfolio-media', 'portfolio-resumes', 'portrait-assets')
    and public.is_portfolio_owner()
  )
  with check (
    bucket_id in ('portfolio-media', 'portfolio-resumes', 'portrait-assets')
    and public.is_portfolio_owner()
  );

drop policy if exists "Owner delete portfolio storage" on storage.objects;
create policy "Owner delete portfolio storage"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id in ('portfolio-media', 'portfolio-resumes', 'portrait-assets')
    and public.is_portfolio_owner()
  );

-- =============================================================================
-- Initial Seed Data (Idempotent)
-- =============================================================================

insert into public.portfolio_profile (id)
values (1)
on conflict (id) do nothing;

insert into public.portfolio_skills (name, category, level_description, icon, sort_order)
select * from (values
  ('Skill 01 (Editable)', 'Core', 'Starter placeholder -- replace in /admin', '', 0),
  ('Skill 02 (Editable)', 'Design', 'Starter placeholder -- replace in /admin', '', 1),
  ('Skill 03 (Editable)', 'Engineering', 'Starter placeholder -- replace in /admin', '', 2),
  ('Skill 04 (Editable)', '3D & Motion', 'Starter placeholder -- replace in /admin', '', 3)
) as s(name, category, level_description, icon, sort_order)
where not exists (select 1 from public.portfolio_skills);

insert into public.portfolio_education (course, institution, dates, description, sort_order)
select * from (values
  (
    'Integrated M.Tech, Computer Science and Engineering',
    'VIT-AP University',
    'Current',
    'Computer science, coding, and creative digital projects.',
    0
  )
) as e(course, institution, dates, description, sort_order)
where not exists (select 1 from public.portfolio_education);

insert into public.portfolio_services (number, name, description, sort_order)
select * from (values
  ('01', '3D Modeling', 'Creation of detailed objects, characters, or environments tailored to specific client needs, ideal for games, products, and visualizations.', 0),
  ('02', 'Rendering', 'High-quality, photorealistic renders that showcase designs with custom lighting, textures, and materials to bring concepts to life.', 1),
  ('03', 'Motion Design', 'Dynamic animations and motion graphics that add energy and storytelling to brands, products, and digital experiences.', 2),
  ('04', 'Branding', 'Crafting cohesive visual identities -- from logos to full brand systems -- that communicate a clear and memorable presence.', 3),
  ('05', 'Web Design', 'Designing clean, modern, and conversion-focused websites with attention to layout, typography, and user experience.', 4)
) as v(number, name, description, sort_order)
where not exists (select 1 from public.portfolio_services);

insert into public.portfolio_projects (number, title, category, project_type, description, github_url, live_url, tags, images, sort_order)
select * from (values
  (
    '01',
    'Nextlevel Studio',
    'Client',
    'Web / 3D',
    'Creative digital studio showcase featuring bold visual hierarchy and interactive presentation.',
    '',
    '',
    array['3D', 'Web Design'],
    '[
      {"url":"https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055344_5eff02e0-87a5-41ce-b64f-eb08da8f33db.png&w=1280&q=85","alt":"Nextlevel Studio preview 1"},
      {"url":"https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055431_11d841fd-8b41-46a5-82e4-b04f2407a7d8.png&w=1280&q=85","alt":"Nextlevel Studio preview 2"},
      {"url":"https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055451_e317bf2d-28d4-48cc-86b0-6f72f25b6327.png&w=1280&q=85","alt":"Nextlevel Studio preview 3"}
    ]'::jsonb,
    0
  ),
  (
    '02',
    'Aura Brand Identity',
    'Personal',
    'Branding',
    'Visual identity exploration combining minimal typography, tactile renders, and cohesive brand language.',
    '',
    '',
    array['Branding', 'Rendering'],
    '[
      {"url":"https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055654_911201c5-36d9-4bc6-bac7-331adfce159f.png&w=1280&q=85","alt":"Aura Brand Identity preview 1"},
      {"url":"https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055723_5ceda0b8-d9c2-4665-b2e3-83ba19ba76d1.png&w=1280&q=85","alt":"Aura Brand Identity preview 2"},
      {"url":"https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055753_adc5dcbd-a8e6-49c0-b43a-9b030d835cea.png&w=1280&q=85","alt":"Aura Brand Identity preview 3"}
    ]'::jsonb,
    1
  ),
  (
    '03',
    'Solaris Digital',
    'Client',
    'Web Design',
    'Modern web experience crafted with responsive motion, high-contrast framing, and conversion focus.',
    '',
    '',
    array['Web Design', 'Motion'],
    '[
      {"url":"https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055759_963cfb0b-4bd1-4b0f-9d0a-09bd6cf95b2f.png&w=1280&q=85","alt":"Solaris Digital preview 1"},
      {"url":"https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_060108_438f781a-9846-4dcc-89ab-c4e6cb830f5b.png&w=1280&q=85","alt":"Solaris Digital preview 2"},
      {"url":"https://images.higgs.ai/?default=1&output=webp&url=https%3A%2F%2Fd8j0ntlcm91z4.cloudfront.net%2Fuser_38xzZboKViGWJOttwIXH07lWA1P%2Fhf_20260412_055818_9d062121-ad7e-46b9-999a-1a6a692ef1ee.png&w=1280&q=85","alt":"Solaris Digital preview 3"}
    ]'::jsonb,
    2
  )
) as p(number, title, category, project_type, description, github_url, live_url, tags, images, sort_order)
where not exists (select 1 from public.portfolio_projects);

-- IMPORTANT: Replace the UUID below with your single Supabase Auth Owner User UUID
-- before saving/writing from /admin:
-- insert into public.portfolio_owner_config (id, owner_user_id)
-- values (1, '00000000-0000-0000-0000-000000000000')
-- on conflict (id) do update set owner_user_id = excluded.owner_user_id, updated_at = now();
