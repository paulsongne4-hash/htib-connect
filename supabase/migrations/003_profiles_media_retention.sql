-- Migration 003 : Profils (pseudonyme unique + avatars CRUD), médias actualités (news-media),
-- suppression messages + pièces jointes, nettoyage hebdomadaire 7 jours et statistiques réelles.

-- 1. Pseudonyme unique sur profiles
alter table profiles add column if not exists username text;

create unique index if not exists profiles_username_unique_idx
  on profiles (lower(trim(username)))
  where username is not null and length(trim(username)) > 0;

-- 2. Colonnes multimédia sur announcements (couverture, galerie images, vidéo, chemins Storage)
alter table announcements add column if not exists summary text;
alter table announcements add column if not exists media_urls text[] not null default '{}';
alter table announcements add column if not exists video_url text;
alter table announcements add column if not exists media_paths text[] not null default '{}';

-- 3. Buckets Storage (avatars + news-media + existants)
insert into storage.buckets (id, name, public)
values
  ('avatars', 'avatars', true),
  ('news-media', 'news-media', true),
  ('post-images', 'post-images', true),
  ('chat-files', 'chat-files', false),
  ('site-assets', 'site-assets', true)
on conflict (id) do update set public = excluded.public;

-- Nettoyage / mise à jour des politiques Storage
drop policy if exists st_read_public on storage.objects;
create policy st_read_public on storage.objects
  for select using (bucket_id in ('avatars', 'post-images', 'site-assets'));

drop policy if exists st_avatars_insert on storage.objects;
create policy st_avatars_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists st_avatars_update on storage.objects;
create policy st_avatars_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists st_avatars_delete on storage.objects;
create policy st_avatars_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists st_news_media_read on storage.objects;
create policy st_news_media_read on storage.objects
  for select using (
    bucket_id = 'news-media'
    and (
      is_any_admin()
      or exists (
        select 1 from announcements a
        where a.published = true
          and (
            a.image_url like '%' || storage.objects.name || '%'
            or a.video_url like '%' || storage.objects.name || '%'
            or exists (
              select 1 from unnest(coalesce(a.media_urls, '{}')) u
              where u like '%' || storage.objects.name || '%'
            )
            or storage.objects.name = any(coalesce(a.media_paths, '{}'))
          )
      )
    )
  );

drop policy if exists st_news_media_insert on storage.objects;
create policy st_news_media_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'news-media' and is_any_admin());

drop policy if exists st_news_media_update on storage.objects;
create policy st_news_media_update on storage.objects
  for update to authenticated
  using (bucket_id = 'news-media' and is_any_admin())
  with check (bucket_id = 'news-media' and is_any_admin());

drop policy if exists st_news_media_delete on storage.objects;
create policy st_news_media_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'news-media' and is_any_admin());

drop policy if exists st_upload on storage.objects;
create policy st_upload on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('chat-files', 'post-images')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists st_chat_delete on storage.objects;
create policy st_chat_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'chat-files'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or is_admin_principal()
      or has_admin_permission('can_manage_reports')
    )
  );

-- 4. Journalisation & nettoyage automatique des messages (> 7 jours)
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
create policy cl_admin_read on cleanup_logs
  for select to authenticated
  using (is_any_admin());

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
  -- Autorisé uniquement côté serveur (service_role / cron : auth.uid() is null) ou par l'admin principal
  if auth.uid() is not null and not is_admin_principal() then
    raise exception 'Action réservée à l''administrateur principal.';
  end if;

  with target as (
    select id, attachment_url
    from messages
    where created_at < (v_now - make_interval(days => greatest(retention_days, 1)))
  ),
  att as (
    select coalesce(array_agg(distinct attachment_url) filter (where attachment_url is not null and attachment_url <> ''), '{}') as urls
    from target
  ),
  del as (
    delete from messages m
    using target t
    where m.id = t.id
    returning m.id
  )
  select
    (select count(*)::integer from del),
    (select urls from att)
  into v_deleted, v_attachments;

  insert into cleanup_logs (executed_at, deleted_messages, orphaned_attachments, storage_cleaned, details)
  values (
    v_now,
    v_deleted,
    v_attachments,
    false,
    format('Nettoyage rétention %s jours : %s message(s) supprimé(s).', retention_days, v_deleted)
  );

  return jsonb_build_object(
    'executed_at', v_now,
    'deleted_messages', v_deleted,
    'orphaned_attachments', v_attachments
  );
end $$;

-- 5. Statistiques réelles des ressources HTIB (Base de données, Stockage, Messages, Cron)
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

  select
    coalesce(sum(coalesce((metadata->>'size')::bigint, 0)), 0),
    count(*)
  into v_storage_bytes, v_storage_files
  from storage.objects;

  select coalesce(jsonb_agg(row_to_json(b)), '[]'::jsonb)
  into v_buckets
  from (
    select
      sb.id as bucket,
      sb.public as is_public,
      count(so.id) as file_count,
      coalesce(sum(coalesce((so.metadata->>'size')::bigint, 0)), 0) as total_bytes
    from storage.buckets sb
    left join storage.objects so on so.bucket_id = sb.id
    group by sb.id, sb.public
    order by sb.id
  ) b;

  select coalesce(jsonb_agg(row_to_json(l)), '[]'::jsonb)
  into v_logs
  from (
    select id, executed_at, deleted_messages, cardinality(orphaned_attachments) as attachment_count, storage_cleaned, details
    from public.cleanup_logs
    order by executed_at desc
    limit 10
  ) l;

  select exists (select 1 from pg_extension where extname = 'pg_cron') into v_cron_available;
  if v_cron_available then
    begin
      execute 'select exists (select 1 from cron.job where jobname = ''htib_weekly_messages_cleanup'')'
      into v_cron_scheduled;
    exception when others then
      v_cron_scheduled := false;
    end;
  end if;

  return jsonb_build_object(
    'db_bytes', v_db_bytes,
    'users_count', v_users_count,
    'news_count', v_news_count,
    'groups_count', v_groups_count,
    'messages_total', v_messages_total,
    'messages_expired', v_messages_expired,
    'storage_bytes', v_storage_bytes,
    'storage_files', v_storage_files,
    'buckets', v_buckets,
    'cleanup_logs', v_logs,
    'cron_available', v_cron_available,
    'cron_scheduled', v_cron_scheduled
  );
end $$;

-- 6. Planification hebdomadaire pg_cron si disponible sur l'instance Supabase
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension if not exists pg_cron;
      if not exists (select 1 from cron.job where jobname = 'htib_weekly_messages_cleanup') then
        perform cron.schedule(
          'htib_weekly_messages_cleanup',
          '0 3 * * 0',
          'select public.cleanup_old_group_messages(7);'
        );
      end if;
    exception when others then
      -- pg_cron peut être indisponible ou restreint sur le plan gratuit
      null;
    end;
  end if;
end $$;
