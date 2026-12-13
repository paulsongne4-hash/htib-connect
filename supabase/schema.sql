-- HTIB CONNECT : schéma Supabase complet et idempotent (à exécuter dans l'éditeur SQL)

-- 1. Types énumérés (création idempotente)
do $$ begin
  create type user_role as enum ('member','moderator','admin');
exception when duplicate_object then null; end $$;

do $$ begin
  create type post_category as enum ('actualites','administratif','examens','evenements','ceremonies','activites','etudiants','entraide');
exception when duplicate_object then null; end $$;

-- 2. Tables de référence scolaire
create table if not exists departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  level text not null check (level in ('secondaire','superieur'))
);

create table if not exists classes (
  id uuid primary key default gen_random_uuid(),
  department_id uuid references departments on delete cascade,
  level_name text not null,
  series text,
  study_year text,
  unique (level_name, series, study_year)
);

-- 3. Profils utilisateurs
create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  first_name text,
  last_name text,
  username text,
  email text,
  avatar_url text,
  bio text,
  class_id uuid references classes on delete set null,
  role user_role not null default 'member',
  welcome_seen boolean not null default false,
  is_online boolean default false,
  last_seen timestamptz,
  created_at timestamptz default now()
);

alter table profiles add column if not exists username text;
alter table profiles add column if not exists email text;
alter table profiles add column if not exists avatar_url text;
alter table profiles add column if not exists bio text;
alter table profiles add column if not exists welcome_seen boolean not null default false;
alter table profiles add column if not exists created_at timestamptz default now();

create unique index if not exists profiles_username_unique_idx
  on profiles (lower(trim(username)))
  where username is not null and length(trim(username)) > 0;

-- 4. Rôles administrateurs & permissions configurables
create table if not exists role_permissions (
  role text primary key check (role in ('admin_principal','admin_surveillant','admin_censeur','admin_secretaire')),
  label text not null,
  description text,
  allowed_categories text[] not null default '{}',
  can_publish boolean not null default true,
  can_pin boolean not null default false,
  can_mark_official boolean not null default true,
  can_mark_urgent boolean not null default false,
  can_manage_groups boolean not null default false,
  can_manage_users boolean not null default false,
  can_manage_reports boolean not null default false,
  can_manage_roles boolean not null default false,
  updated_at timestamptz default now()
);

create table if not exists admin_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references profiles(id) on delete cascade,
  role text not null check (role in ('admin_principal','admin_surveillant','admin_censeur','admin_secretaire')),
  title text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists admin_allowlist (
  email text primary key,
  role text not null check (role in ('admin_principal','admin_surveillant','admin_censeur','admin_secretaire')),
  title text,
  updated_at timestamptz default now()
);

-- 5. Groupes scolaires & adhésions
create table if not exists groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  level text,
  series text,
  department text,
  description text,
  class_id uuid references classes on delete set null,
  is_system boolean not null default false,
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now()
);

alter table groups add column if not exists level text;
alter table groups add column if not exists series text;
alter table groups add column if not exists department text;
alter table groups add column if not exists description text;
alter table groups add column if not exists is_system boolean not null default false;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'groups_name_unique') then
    alter table groups add constraint groups_name_unique unique (name);
  end if;
end $$;

create table if not exists group_members (
  id uuid not null default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  joined_at timestamptz default now(),
  primary key (group_id, user_id)
);

alter table group_members add column if not exists id uuid not null default gen_random_uuid();
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'group_members_id_unique') then
    alter table group_members add constraint group_members_id_unique unique (id);
  end if;
end $$;

-- 6. Messages, fil communautaire, commentaires, réactions
create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  content text,
  attachment_url text,
  attachment_type text check (attachment_type in ('image','pdf','file')),
  attachment_name text,
  attachment_size bigint,
  reply_to uuid references messages(id) on delete set null,
  created_at timestamptz default now()
);

alter table messages add column if not exists attachment_name text;
alter table messages add column if not exists attachment_size bigint;

create table if not exists posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  category post_category not null,
  title text,
  content text not null,
  image_url text,
  is_official boolean default false,
  created_at timestamptz default now()
);

create table if not exists comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz default now()
);

create table if not exists reactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  post_id uuid references posts(id) on delete cascade,
  message_id uuid references messages(id) on delete cascade,
  emoji text not null default '👍',
  check ((post_id is null) <> (message_id is null)),
  unique (user_id, post_id, message_id, emoji)
);

-- 7. Annonces officielles & actualités d'accueil
create table if not exists announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  summary text,
  content text not null,
  category text not null default 'Communiqués officiels',
  priority text not null default 'normale' check (priority in ('normale','importante','urgente')),
  author_id uuid references profiles(id) on delete set null,
  author_name text,
  author_role text,
  is_pinned boolean not null default false,
  is_official boolean not null default true,
  published boolean not null default true,
  image_url text,
  media_urls text[] not null default '{}',
  video_url text,
  media_paths text[] not null default '{}',
  created_by uuid references profiles(id) on delete set null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table announcements add column if not exists summary text;
alter table announcements add column if not exists category text not null default 'Communiqués officiels';
alter table announcements add column if not exists priority text not null default 'normale';
alter table announcements add column if not exists author_id uuid references profiles(id) on delete set null;
alter table announcements add column if not exists author_name text;
alter table announcements add column if not exists author_role text;
alter table announcements add column if not exists is_pinned boolean not null default false;
alter table announcements add column if not exists is_official boolean not null default true;
alter table announcements add column if not exists published boolean not null default true;
alter table announcements add column if not exists image_url text;
alter table announcements add column if not exists media_urls text[] not null default '{}';
alter table announcements add column if not exists video_url text;
alter table announcements add column if not exists media_paths text[] not null default '{}';
alter table announcements add column if not exists created_by uuid references profiles(id) on delete set null;
alter table announcements add column if not exists updated_at timestamptz default now();

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'announcements_priority_check') then
    alter table announcements add constraint announcements_priority_check check (priority in ('normale','importante','urgente'));
  end if;
end $$;

-- 8. Notifications & signalements
create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  announcement_id uuid references announcements(id) on delete cascade,
  type text default 'info',
  priority text default 'normale',
  title text,
  body text,
  link text,
  read boolean default false,
  created_at timestamptz default now()
);

alter table notifications add column if not exists announcement_id uuid references announcements(id) on delete cascade;
alter table notifications add column if not exists priority text default 'normale';
alter table notifications add column if not exists title text;

create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references profiles(id) on delete cascade,
  post_id uuid references posts(id) on delete cascade,
  message_id uuid references messages(id) on delete cascade,
  reason text not null,
  status text default 'open',
  handled_by uuid references profiles(id) on delete set null,
  resolution_note text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table reports add column if not exists handled_by uuid references profiles(id) on delete set null;
alter table reports add column if not exists resolution_note text;
alter table reports add column if not exists updated_at timestamptz default now();

-- 9. Création automatique du profil à l'inscription (sans classe obligatoire)
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_class_id uuid;
  v_allow_role text;
  v_allow_title text;
begin
  begin
    v_class_id := nullif(new.raw_user_meta_data->>'class_id', '')::uuid;
  exception when others then
    v_class_id := null;
  end;

  select role, title into v_allow_role, v_allow_title
  from admin_allowlist
  where lower(email) = lower(trim(coalesce(new.email, '')))
  limit 1;

  insert into profiles (id, first_name, last_name, email, class_id, role, welcome_seen)
  values (
    new.id,
    nullif(trim(coalesce(new.raw_user_meta_data->>'first_name', '')), ''),
    nullif(trim(coalesce(new.raw_user_meta_data->>'last_name', '')), ''),
    new.email,
    v_class_id,
    case when v_allow_role is not null then 'admin'::user_role else 'member'::user_role end,
    case when v_allow_role is not null then true else false end
  )
  on conflict (id) do update set
    email = excluded.email,
    first_name = coalesce(profiles.first_name, excluded.first_name),
    last_name = coalesce(profiles.last_name, excluded.last_name);

  if v_allow_role is not null then
    insert into admin_roles (user_id, role, title, updated_at)
    values (new.id, v_allow_role, coalesce(v_allow_title, v_allow_role), now())
    on conflict (user_id) do update set
      role = excluded.role,
      title = excluded.title,
      updated_at = now();
  end if;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- 10. Fonctions de vérification des rôles & permissions (côté serveur uniquement)
create or replace function current_admin_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from admin_roles where user_id = auth.uid() limit 1
$$;

create or replace function is_admin_principal()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from admin_roles where user_id = auth.uid() and role = 'admin_principal'
  )
$$;

create or replace function is_any_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from admin_roles where user_id = auth.uid()
  )
$$;

create or replace function is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select is_admin_principal()
$$;

create or replace function is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select is_any_admin()
$$;

create or replace function is_member(g uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from group_members where group_id = g and user_id = auth.uid())
$$;

create or replace function has_admin_permission(perm text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    is_admin_principal()
    or exists (
      select 1
      from admin_roles ar
      join role_permissions rp on rp.role = ar.role
      where ar.user_id = auth.uid()
        and case perm
          when 'can_publish' then rp.can_publish
          when 'can_pin' then rp.can_pin
          when 'can_mark_official' then rp.can_mark_official
          when 'can_mark_urgent' then rp.can_mark_urgent
          when 'can_manage_groups' then rp.can_manage_groups
          when 'can_manage_users' then rp.can_manage_users
          when 'can_manage_reports' then rp.can_manage_reports
          when 'can_manage_roles' then rp.can_manage_roles
          else false
        end
    )
$$;

create or replace function can_publish_announcement(cat text, req_pin boolean, req_official boolean, req_prio text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    is_admin_principal()
    or exists (
      select 1
      from admin_roles ar
      join role_permissions rp on rp.role = ar.role
      where ar.user_id = auth.uid()
        and rp.can_publish
        and (cardinality(rp.allowed_categories) = 0 or cat = any(rp.allowed_categories))
        and (not coalesce(req_pin, false) or rp.can_pin)
        and (not coalesce(req_official, false) or rp.can_mark_official)
        and (coalesce(req_prio, 'normale') <> 'urgente' or rp.can_mark_urgent)
    )
$$;

-- 11. Triggers annonces -> métadonnées auteur & notifications temps réel
create or replace function handle_announcement_before_write()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
  v_role text;
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    if auth.uid() is not null then
      new.author_id := coalesce(new.author_id, auth.uid());
      new.created_by := coalesce(new.created_by, auth.uid());
    end if;
  end if;

  if new.author_id is not null then
    select nullif(trim(concat_ws(' ', p.first_name, p.last_name)), '')
      into v_name
      from profiles p where p.id = new.author_id;

    select coalesce(ar.title, rp.label)
      into v_role
      from admin_roles ar
      left join role_permissions rp on rp.role = ar.role
      where ar.user_id = new.author_id
      limit 1;

    new.author_name := coalesce(nullif(new.author_name, ''), v_name, 'Administration HTIB');
    new.author_role := coalesce(nullif(new.author_role, ''), v_role, 'Responsable HTIB');
  end if;

  return new;
end $$;

drop trigger if exists trg_announcement_before_write on announcements;
create trigger trg_announcement_before_write
  before insert or update on announcements
  for each row execute function handle_announcement_before_write();

create or replace function handle_announcement_notifications()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.published = true and new.priority in ('importante', 'urgente') then
    insert into notifications (user_id, announcement_id, type, priority, title, body, link, read)
    select
      p.id,
      new.id,
      'announcement',
      new.priority,
      new.title,
      left(new.content, 180),
      '/#actualites',
      false
    from profiles p
    where not exists (
      select 1 from notifications n
      where n.user_id = p.id and n.announcement_id = new.id
    );
  end if;
  return new;
end $$;

drop trigger if exists trg_announcement_notifications on announcements;
create trigger trg_announcement_notifications
  after insert or update on announcements
  for each row execute function handle_announcement_notifications();

-- 12. RPC sécurisées pour l'Administrateur Principal
create or replace function assign_admin_role(target_email text, target_role text, target_title text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_label text;
begin
  if not is_admin_principal() then
    raise exception 'Action réservée à l''administrateur principal.';
  end if;

  if target_role not in ('admin_principal','admin_surveillant','admin_censeur','admin_secretaire') then
    raise exception 'Rôle administrateur invalide.';
  end if;

  select id into v_user_id from profiles where lower(email) = lower(trim(target_email)) limit 1;
  if v_user_id is null then
    raise exception 'Aucun compte utilisateur trouvé avec cet e-mail.';
  end if;

  select label into v_label from role_permissions where role = target_role;

  insert into admin_roles (user_id, role, title, updated_at)
  values (v_user_id, target_role, coalesce(nullif(trim(target_title), ''), v_label, target_role), now())
  on conflict (user_id) do update set
    role = excluded.role,
    title = excluded.title,
    updated_at = now();

  update profiles set role = 'admin' where id = v_user_id;
  return v_user_id;
end $$;

create or replace function remove_admin_role(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not is_admin_principal() then
    raise exception 'Action réservée à l''administrateur principal.';
  end if;

  if target_user_id = auth.uid() then
    raise exception 'Vous ne pouvez pas retirer votre propre rôle d''administrateur principal.';
  end if;

  delete from admin_roles where user_id = target_user_id;
  update profiles set role = 'member' where id = target_user_id;
end $$;

-- 13. Fonction idempotente de création automatique des groupes et permissions
create or replace function seed_default_htib_data()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dep_sec uuid;
  v_dep_sup uuid;
begin
  insert into role_permissions (
    role, label, description, allowed_categories,
    can_publish, can_pin, can_mark_official, can_mark_urgent,
    can_manage_groups, can_manage_users, can_manage_reports, can_manage_roles
  ) values
    (
      'admin_principal',
      'Administrateur Principal',
      'Propriétaire de HTIB CONNECT : gestion complète, comptes admins, droits, groupes, modération et publications.',
      array['Informations administratives','Informations du surveillant','Informations du censeur','Informations du secrétariat','Examens et compositions','Communiqués officiels','Événements','Annonces importantes'],
      true, true, true, true, true, true, true, true
    ),
    (
      'admin_surveillant',
      'Admin Surveillant',
      'Responsable de la surveillance, de la vie scolaire, de l''information aux élèves et du traitement des signalements.',
      array['Informations du surveillant','Communiqués officiels','Événements','Annonces importantes'],
      true, false, true, true, false, false, true, false
    ),
    (
      'admin_censeur',
      'Admin Censeur',
      'Responsable des informations pédagogiques, des examens, des compositions et de l''organisation des classes.',
      array['Informations du censeur','Examens et compositions','Communiqués officiels','Événements','Annonces importantes'],
      true, false, true, true, true, false, false, false
    ),
    (
      'admin_secretaire',
      'Admin Secrétaire',
      'Responsable des communiqués administratifs, du secrétariat, des inscriptions, dossiers et documents.',
      array['Informations administratives','Informations du secrétariat','Communiqués officiels','Annonces importantes'],
      true, false, true, true, false, false, false, false
    )
  on conflict (role) do nothing;

  insert into departments (name, level) values
    ('Enseignement secondaire', 'secondaire'),
    ('Enseignement supérieur', 'superieur')
  on conflict (name) do nothing;

  select id into v_dep_sec from departments where name = 'Enseignement secondaire';
  select id into v_dep_sup from departments where name = 'Enseignement supérieur';

  -- Classes secondaires
  insert into classes (department_id, level_name, series, study_year)
  select v_dep_sec, l, s, null
  from (values ('Seconde'),('Première'),('Terminale')) a(l),
       (values ('F2'),('F3'),('F4'),('G1'),('G2'),('G3')) b(s)
  on conflict (level_name, series, study_year) do nothing;

  -- Classes supérieures
  insert into classes (department_id, level_name, series, study_year) values
    (v_dep_sup, 'BTS', null, '1re année'),
    (v_dep_sup, 'BTS', null, '2e année'),
    (v_dep_sup, 'Licence', null, '1re année'),
    (v_dep_sup, 'Licence', null, '2e année'),
    (v_dep_sup, 'Licence', null, '3e année'),
    (v_dep_sup, 'Master', null, '1'),
    (v_dep_sup, 'Master', null, '2')
  on conflict (level_name, series, study_year) do nothing;

  -- Groupes secondaires (18 combinaisons)
  insert into groups (name, level, series, department, description, class_id, is_system)
  select
    l || ' ' || s,
    l,
    s,
    'Enseignement secondaire',
    'Groupe officiel de la classe ' || l || ' ' || s || ' — Enseignement secondaire HTIB ATLANTIS.',
    c.id,
    true
  from (values ('Seconde'),('Première'),('Terminale')) a(l)
  cross join (values ('F2'),('F3'),('F4'),('G1'),('G2'),('G3')) b(s)
  left join classes c on c.level_name = l and c.series = s and c.study_year is null
  on conflict (name) do update set
    level = coalesce(groups.level, excluded.level),
    series = coalesce(groups.series, excluded.series),
    department = coalesce(groups.department, excluded.department),
    description = coalesce(groups.description, excluded.description),
    is_system = true;

  -- Groupes enseignement supérieur (7 promotions, spécialités configurables)
  insert into groups (name, level, series, department, description, class_id, is_system)
  select
    g.name,
    g.level,
    g.series,
    'Enseignement supérieur',
    g.description,
    c.id,
    true
  from (values
    ('BTS 1re année', 'BTS 1re année', 'Filière / spécialité configurable', 'Promotion BTS 1re année — Espace d''échange de l''enseignement supérieur HTIB ATLANTIS.', 'BTS', '1re année'),
    ('BTS 2e année', 'BTS 2e année', 'Filière / spécialité configurable', 'Promotion BTS 2e année — Espace d''échange de l''enseignement supérieur HTIB ATLANTIS.', 'BTS', '2e année'),
    ('Licence 1re année', 'Licence 1re année', 'Filière / spécialité configurable', 'Promotion Licence 1re année — Espace d''échange de l''enseignement supérieur HTIB ATLANTIS.', 'Licence', '1re année'),
    ('Licence 2e année', 'Licence 2e année', 'Filière / spécialité configurable', 'Promotion Licence 2e année — Espace d''échange de l''enseignement supérieur HTIB ATLANTIS.', 'Licence', '2e année'),
    ('Licence 3e année', 'Licence 3e année', 'Filière / spécialité configurable', 'Promotion Licence 3e année — Espace d''échange de l''enseignement supérieur HTIB ATLANTIS.', 'Licence', '3e année'),
    ('Master 1', 'Master 1', 'Filière / spécialité configurable', 'Promotion Master 1 — Espace d''échange de l''enseignement supérieur HTIB ATLANTIS.', 'Master', '1'),
    ('Master 2', 'Master 2', 'Filière / spécialité configurable', 'Promotion Master 2 — Espace d''échange de l''enseignement supérieur HTIB ATLANTIS.', 'Master', '2')
  ) as g(name, level, series, description, cls_lvl, cls_yr)
  left join classes c on c.level_name = g.cls_lvl and c.study_year = g.cls_yr and c.series is null
  on conflict (name) do update set
    level = coalesce(groups.level, excluded.level),
    series = coalesce(groups.series, excluded.series),
    department = coalesce(groups.department, excluded.department),
    description = coalesce(groups.description, excluded.description),
    is_system = true;
end $$;

-- 14. Activation RLS sur toutes les tables
alter table departments enable row level security;
alter table classes enable row level security;
alter table profiles enable row level security;
alter table role_permissions enable row level security;
alter table admin_roles enable row level security;
alter table admin_allowlist enable row level security;
alter table groups enable row level security;
alter table group_members enable row level security;
alter table messages enable row level security;
alter table posts enable row level security;
alter table comments enable row level security;
alter table reactions enable row level security;
alter table notifications enable row level security;
alter table announcements enable row level security;
alter table reports enable row level security;

-- 15. Politiques RLS
-- Référentiels
drop policy if exists dep_read on departments;
create policy dep_read on departments for select using (true);
drop policy if exists dep_admin on departments;
create policy dep_admin on departments for all using (is_admin_principal()) with check (is_admin_principal());

drop policy if exists cls_read on classes;
create policy cls_read on classes for select using (true);
drop policy if exists cls_admin on classes;
create policy cls_admin on classes for all using (is_admin_principal()) with check (is_admin_principal());

-- Profils (un membre ne peut jamais modifier son propre rôle)
drop policy if exists prof_read on profiles;
create policy prof_read on profiles for select to authenticated using (true);
drop policy if exists prof_insert on profiles;
create policy prof_insert on profiles for insert to authenticated
  with check (id = auth.uid() and role = 'member');
drop policy if exists prof_update on profiles;
create policy prof_update on profiles for update
  using (id = auth.uid() or is_admin_principal())
  with check (
    is_admin_principal()
    or (
      id = auth.uid()
      and role = (select p.role from profiles p where p.id = auth.uid())
    )
  );

-- Permissions & rôles administrateurs
drop policy if exists rp_read on role_permissions;
create policy rp_read on role_permissions for select to authenticated using (true);
drop policy if exists rp_admin on role_permissions;
create policy rp_admin on role_permissions for all
  using (is_admin_principal())
  with check (is_admin_principal());

drop policy if exists ar_read on admin_roles;
create policy ar_read on admin_roles for select to authenticated using (true);
drop policy if exists ar_admin on admin_roles;
create policy ar_admin on admin_roles for all
  using (is_admin_principal())
  with check (is_admin_principal());

-- Groupes & adhésions
drop policy if exists grp_read on groups;
create policy grp_read on groups for select using (true);
drop policy if exists grp_admin on groups;
create policy grp_admin on groups for all
  using (has_admin_permission('can_manage_groups'))
  with check (has_admin_permission('can_manage_groups'));

drop policy if exists gm_read on group_members;
create policy gm_read on group_members for select to authenticated using (true);
drop policy if exists gm_join on group_members;
create policy gm_join on group_members for insert to authenticated with check (user_id = auth.uid());
drop policy if exists gm_leave on group_members;
create policy gm_leave on group_members for delete using (user_id = auth.uid() or is_admin_principal());

-- Messages privés aux membres du groupe (et modération staff)
drop policy if exists msg_read on messages;
create policy msg_read on messages for select using (is_member(group_id) or is_staff());
drop policy if exists msg_insert on messages;
create policy msg_insert on messages for insert with check (user_id = auth.uid() and is_member(group_id));
drop policy if exists msg_delete on messages;
create policy msg_delete on messages for delete using (user_id = auth.uid() or is_admin_principal() or has_admin_permission('can_manage_reports'));

-- Fil communautaire
drop policy if exists post_read on posts;
create policy post_read on posts for select to authenticated using (true);
drop policy if exists post_insert on posts;
create policy post_insert on posts for insert with check (user_id = auth.uid() and (not is_official or is_any_admin()));
drop policy if exists post_update on posts;
create policy post_update on posts for update using (user_id = auth.uid() or is_any_admin());
drop policy if exists post_delete on posts;
create policy post_delete on posts for delete using (user_id = auth.uid() or is_admin_principal() or has_admin_permission('can_manage_reports'));

drop policy if exists com_read on comments;
create policy com_read on comments for select to authenticated using (true);
drop policy if exists com_insert on comments;
create policy com_insert on comments for insert with check (user_id = auth.uid());
drop policy if exists com_delete on comments;
create policy com_delete on comments for delete using (user_id = auth.uid() or is_any_admin());

drop policy if exists rea_read on reactions;
create policy rea_read on reactions for select to authenticated using (true);
drop policy if exists rea_insert on reactions;
create policy rea_insert on reactions for insert with check (user_id = auth.uid());
drop policy if exists rea_delete on reactions;
create policy rea_delete on reactions for delete using (user_id = auth.uid());

-- Notifications personnelles
drop policy if exists notif_own on notifications;
create policy notif_own on notifications for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Annonces officielles : lecture publique des publiées, brouillons visibles par admins, écriture réservée aux 4 admins selon permissions
drop policy if exists ann_read on announcements;
create policy ann_read on announcements for select using (published = true or is_any_admin());

drop policy if exists ann_insert on announcements;
create policy ann_insert on announcements for insert to authenticated
  with check (
    coalesce(author_id, auth.uid()) = auth.uid()
    and can_publish_announcement(category, is_pinned, is_official, priority)
  );

drop policy if exists ann_update on announcements;
create policy ann_update on announcements for update to authenticated
  using (is_admin_principal() or (is_any_admin() and author_id = auth.uid()))
  with check (can_publish_announcement(category, is_pinned, is_official, priority));

drop policy if exists ann_delete on announcements;
create policy ann_delete on announcements for delete to authenticated
  using (is_admin_principal() or (is_any_admin() and author_id = auth.uid()));

-- Signalements
drop policy if exists rep_insert on reports;
create policy rep_insert on reports for insert to authenticated with check (reporter_id = auth.uid());
drop policy if exists rep_staff on reports;
create policy rep_staff on reports for select to authenticated using (has_admin_permission('can_manage_reports') or reporter_id = auth.uid());
drop policy if exists rep_update on reports;
create policy rep_update on reports for update to authenticated using (has_admin_permission('can_manage_reports'));

-- 16. Temps réel Supabase (idempotent)
do $$
declare
  t text;
begin
  foreach t in array array['messages','posts','comments','reactions','notifications','profiles','announcements','groups','group_members','admin_roles','role_permissions','reports']
  loop
    begin
      execute format('alter publication supabase_realtime add table %I', t);
    exception when duplicate_object then null;
    end;
  end loop;
end $$;

-- 17. Stockage Supabase (avatars, news-media, chat-files, post-images, site-assets)
insert into storage.buckets (id, name, public)
values
  ('avatars','avatars',true),
  ('news-media','news-media',true),
  ('chat-files','chat-files',false),
  ('post-images','post-images',true),
  ('site-assets','site-assets',true)
on conflict (id) do update set public = excluded.public;

drop policy if exists st_read_public on storage.objects;
create policy st_read_public on storage.objects for select using (bucket_id in ('avatars','post-images','site-assets'));
drop policy if exists st_read_chat on storage.objects;
create policy st_read_chat on storage.objects for select to authenticated using (bucket_id = 'chat-files');

drop policy if exists st_avatars_insert on storage.objects;
create policy st_avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists st_avatars_update on storage.objects;
create policy st_avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists st_avatars_delete on storage.objects;
create policy st_avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists st_news_media_read on storage.objects;
create policy st_news_media_read on storage.objects for select using (
  bucket_id = 'news-media'
  and (
    is_any_admin()
    or exists (
      select 1 from announcements a
      where a.published = true
        and (
          a.image_url like '%' || storage.objects.name || '%'
          or a.video_url like '%' || storage.objects.name || '%'
          or exists (select 1 from unnest(coalesce(a.media_urls, '{}')) u where u like '%' || storage.objects.name || '%')
          or storage.objects.name = any(coalesce(a.media_paths, '{}'))
        )
    )
  )
);
drop policy if exists st_news_media_insert on storage.objects;
create policy st_news_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'news-media' and is_any_admin());
drop policy if exists st_news_media_update on storage.objects;
create policy st_news_media_update on storage.objects for update to authenticated
  using (bucket_id = 'news-media' and is_any_admin())
  with check (bucket_id = 'news-media' and is_any_admin());
drop policy if exists st_news_media_delete on storage.objects;
create policy st_news_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'news-media' and is_any_admin());

drop policy if exists st_upload on storage.objects;
create policy st_upload on storage.objects for insert to authenticated
  with check (bucket_id in ('chat-files','post-images') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists st_chat_delete on storage.objects;
create policy st_chat_delete on storage.objects for delete to authenticated
  using (bucket_id = 'chat-files' and ((storage.foldername(name))[1] = auth.uid()::text or is_admin_principal() or has_admin_permission('can_manage_reports')));
drop policy if exists st_admin_assets on storage.objects;
create policy st_admin_assets on storage.objects for all
  using (bucket_id = 'site-assets' and is_admin_principal())
  with check (bucket_id = 'site-assets' and is_admin_principal());

-- 17b. Journalisation, nettoyage automatique 7 jours et statistiques ressources HTIB
create table if not exists cleanup_logs (
  id uuid primary key default gen_random_uuid(),
  executed_at timestamptz not null default now(),
  deleted_messages integer not null default 0,
  orphaned_attachments text[] not null default '{}',
  storage_cleaned boolean not null default false,
  details text
);

alter table cleanup_logs enable row level security;
drop policy if exists cl_admin_read on cleanup_logs;
create policy cl_admin_read on cleanup_logs for select to authenticated using (is_any_admin());

create or replace function cleanup_old_group_messages(retention_days integer default 7)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted integer := 0;
  v_attachments text[] := '{}';
  v_now timestamptz := now();
begin
  if auth.uid() is not null and not is_admin_principal() then
    raise exception 'Action réservée à l''administrateur principal.';
  end if;

  with target as (
    select id, attachment_url from messages
    where created_at < (v_now - make_interval(days => greatest(retention_days, 1)))
  ),
  att as (
    select coalesce(array_agg(distinct attachment_url) filter (where attachment_url is not null and attachment_url <> ''), '{}') as urls
    from target
  ),
  del as (
    delete from messages m using target t where m.id = t.id returning m.id
  )
  select (select count(*)::integer from del), (select urls from att)
  into v_deleted, v_attachments;

  insert into cleanup_logs (executed_at, deleted_messages, orphaned_attachments, storage_cleaned, details)
  values (v_now, v_deleted, v_attachments, false, format('Nettoyage rétention %s jours : %s message(s) supprimé(s).', retention_days, v_deleted));

  return jsonb_build_object('executed_at', v_now, 'deleted_messages', v_deleted, 'orphaned_attachments', v_attachments);
end $$;

create or replace function get_htib_resource_stats()
returns jsonb
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  v_db_bytes bigint := 0;
  v_users_count bigint := 0;
  v_news_count bigint := 0;
  v_groups_count bigint := 0;
  v_messages_total bigint := 0;
  v_messages_expired bigint := 0;
  v_storage_bytes bigint := 0;
  v_storage_files bigint := 0;
  v_buckets jsonb := '[]'::jsonb;
  v_logs jsonb := '[]'::jsonb;
  v_cron_available boolean := false;
  v_cron_scheduled boolean := false;
begin
  if not is_any_admin() then
    raise exception 'Accès réservé aux administrateurs.';
  end if;

  select pg_database_size(current_database()) into v_db_bytes;
  select count(*) into v_users_count from public.profiles;
  select count(*) into v_news_count from public.announcements;
  select count(*) into v_groups_count from public.groups;
  select count(*) into v_messages_total from public.messages;
  select count(*) into v_messages_expired from public.messages where created_at < (now() - interval '7 days');

  select coalesce(sum(coalesce((metadata->>'size')::bigint, 0)), 0), count(*)
  into v_storage_bytes, v_storage_files
  from storage.objects;

  select coalesce(jsonb_agg(row_to_json(b)), '[]'::jsonb) into v_buckets
  from (
    select sb.id as bucket, sb.public as is_public, count(so.id) as file_count,
      coalesce(sum(coalesce((so.metadata->>'size')::bigint, 0)), 0) as total_bytes
    from storage.buckets sb
    left join storage.objects so on so.bucket_id = sb.id
    group by sb.id, sb.public order by sb.id
  ) b;

  select coalesce(jsonb_agg(row_to_json(l)), '[]'::jsonb) into v_logs
  from (
    select id, executed_at, deleted_messages, cardinality(orphaned_attachments) as attachment_count, storage_cleaned, details
    from public.cleanup_logs order by executed_at desc limit 10
  ) l;

  select exists (select 1 from pg_extension where extname = 'pg_cron') into v_cron_available;
  if v_cron_available then
    begin
      execute 'select exists (select 1 from cron.job where jobname = ''htib_weekly_messages_cleanup'')' into v_cron_scheduled;
    exception when others then
      v_cron_scheduled := false;
    end;
  end if;

  return jsonb_build_object(
    'db_bytes', v_db_bytes, 'users_count', v_users_count, 'news_count', v_news_count,
    'groups_count', v_groups_count, 'messages_total', v_messages_total, 'messages_expired', v_messages_expired,
    'storage_bytes', v_storage_bytes, 'storage_files', v_storage_files, 'buckets', v_buckets,
    'cleanup_logs', v_logs, 'cron_available', v_cron_available, 'cron_scheduled', v_cron_scheduled
  );
end $$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension if not exists pg_cron;
      if not exists (select 1 from cron.job where jobname = 'htib_weekly_messages_cleanup') then
        perform cron.schedule('htib_weekly_messages_cleanup', '0 3 * * 0', 'select public.cleanup_old_group_messages(7);');
      end if;
    exception when others then null;
    end;
  end if;
end $$;

-- 18. Initialisation automatique des permissions, des 25 groupes scolaires et des profils existants
insert into profiles (id, email, first_name, last_name, role, welcome_seen)
select
  u.id,
  u.email,
  nullif(trim(coalesce(u.raw_user_meta_data->>'first_name', '')), ''),
  nullif(trim(coalesce(u.raw_user_meta_data->>'last_name', '')), ''),
  'member',
  false
from auth.users u
on conflict (id) do nothing;

select seed_default_htib_data();
