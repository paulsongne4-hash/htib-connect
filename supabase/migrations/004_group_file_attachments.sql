-- Migration 004 : prise en charge complète des images, fichiers et archives (dossiers) dans les messages de groupe

alter table messages add column if not exists attachment_name text;
alter table messages add column if not exists attachment_size bigint;

-- Mettre à jour la contrainte attachment_type pour accepter image, pdf et file
do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.messages'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%attachment_type%'
  loop
    execute format('alter table public.messages drop constraint %I', c.conname);
  end loop;
end $$;

alter table messages
  add constraint messages_attachment_type_check
  check (attachment_type is null or attachment_type in ('image', 'pdf', 'file'));
