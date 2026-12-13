-- Migration 002 : ajout du résumé d'actualité (summary) et vérification RLS lecture publique des publications publiées
alter table announcements add column if not exists summary text;

drop policy if exists ann_read on announcements;
create policy ann_read on announcements for select using (published = true or is_any_admin());

drop policy if exists prof_insert on profiles;
create policy prof_insert on profiles for insert to authenticated
  with check (id = auth.uid() and role = 'member');
