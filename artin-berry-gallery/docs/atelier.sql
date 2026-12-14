-- Installation initiale de l'atelier dans un projet Supabase dédié.
-- Exécuter avec le rôle administrateur, une seule fois.
begin;

create schema atelier_private;
revoke all on schema atelier_private from public;
grant usage on schema atelier_private to authenticated;

-- Les images sont dérivées des identifiants. Aucune URL ou clé de stockage
-- fournie par le client n'est réinjectée dans les pages publiques.
create function atelier_private.valid_works(works jsonb, published boolean)
returns boolean language plpgsql immutable strict security invoker
set search_path = ''
as $$
declare
  item jsonb;
  ids text[] := '{}';
  slots int[] := '{}';
  slot_no int;
begin
  if jsonb_typeof(works) <> 'array' or jsonb_array_length(works) > 60
     or (published and jsonb_array_length(works) = 0) then return false; end if;
  for item in select jsonb_array_elements(works) loop
    if jsonb_typeof(item) <> 'object'
       or not item ?& array['id','slot','active','title','artist','year','dimensions','description','aspect','frame']
       or item - array['id','slot','active','title','artist','year','dimensions','description','aspect','frame','cents'] <> '{}'
       or jsonb_typeof(item->'id') <> 'string'
       or item->>'id' !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
       or item->>'id' = any(ids)
       or jsonb_typeof(item->'slot') <> 'number' or item->>'slot' !~ '^([0-9]|1[0-9])$'
       or jsonb_typeof(item->'active') <> 'boolean'
       or jsonb_typeof(item->'title') <> 'string' or length(btrim(item->>'title')) = 0 or length(item->>'title') > 120
       or jsonb_typeof(item->'artist') <> 'string' or length(item->>'artist') > 100
       or jsonb_typeof(item->'year') <> 'string' or length(item->>'year') > 30
       or jsonb_typeof(item->'dimensions') <> 'string' or length(item->>'dimensions') > 70
       or jsonb_typeof(item->'description') <> 'string' or length(item->>'description') > 1800
       or jsonb_typeof(item->'aspect') <> 'number' or (item->>'aspect')::numeric not between 0.2 and 5
       or jsonb_typeof(item->'frame') <> 'string' or item->>'frame' not in ('oak','black','champagne','white')
       or (item ? 'cents' and (jsonb_typeof(item->'cents') <> 'number' or item->>'cents' !~ '^[0-9]{1,9}$'))
    then return false; end if;
    ids := ids || (item->>'id');
    if (item->>'active')::boolean then
      slot_no := (item->>'slot')::int;
      if slot_no = any(slots) then return false; end if;
      slots := slots || slot_no;
    elsif published then return false;
    end if;
  end loop;
  return true;
end;
$$;
revoke all on function atelier_private.valid_works(jsonb,boolean) from public;
grant execute on function atelier_private.valid_works(jsonb,boolean) to authenticated;

create table public.atelier_drafts (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  gallery_id uuid not null default gen_random_uuid() unique,
  revision uuid not null default gen_random_uuid(),
  title text not null default 'Ma galerie' check (length(btrim(title)) > 0 and length(title) <= 120),
  works jsonb not null default '[]' check (atelier_private.valid_works(works, false))
);
alter table public.atelier_drafts enable row level security;
revoke all on public.atelier_drafts from public, anon, authenticated;
grant select, update(title, works, revision) on public.atelier_drafts to authenticated;
create policy "Atelier privé en lecture" on public.atelier_drafts for select to authenticated
  using (owner_id = (select auth.uid()));
create policy "Atelier privé en écriture" on public.atelier_drafts for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Une publication est une copie des seules œuvres exposées. Le lien public
-- ne permet pas de déduire le compte Auth associé.
create table public.atelier_publications (
  gallery_id uuid primary key references public.atelier_drafts(gallery_id) on delete cascade,
  title text not null check (length(btrim(title)) > 0 and length(title) <= 120),
  works jsonb not null check (atelier_private.valid_works(works, true))
);
alter table public.atelier_publications enable row level security;
revoke all on public.atelier_publications from public, anon, authenticated;
grant select on public.atelier_publications to anon, authenticated;
grant insert, update, delete on public.atelier_publications to authenticated;
create policy "Expositions publiques" on public.atelier_publications for select to anon, authenticated using (true);
create policy "Publier sa galerie" on public.atelier_publications for insert to authenticated
  with check (gallery_id in (select gallery_id from public.atelier_drafts where owner_id = (select auth.uid())));
create policy "Actualiser sa galerie" on public.atelier_publications for update to authenticated
  using (gallery_id in (select gallery_id from public.atelier_drafts where owner_id = (select auth.uid())))
  with check (gallery_id in (select gallery_id from public.atelier_drafts where owner_id = (select auth.uid())));
create policy "Retirer sa galerie" on public.atelier_publications for delete to authenticated
  using (gallery_id in (select gallery_id from public.atelier_drafts where owner_id = (select auth.uid())));

-- Les fichiers sont immuables. Chaque remplacement crée une nouvelle paire.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('atelier', 'atelier', false, 1000000, array['image/jpeg']);

create policy "Déposer ses JPEG" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'atelier'
    and name ~ '^[0-9a-f-]{36}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}(-preview)?[.]jpg$'
    and split_part(name, '/', 1) in (select gallery_id::text from public.atelier_drafts where owner_id = (select auth.uid()))
  );
create policy "Lire ses JPEG" on storage.objects for select to authenticated
  using (
    bucket_id = 'atelier'
    and split_part(name, '/', 1) in (select gallery_id::text from public.atelier_drafts where owner_id = (select auth.uid()))
  );
create policy "Lire les JPEG publiés" on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'atelier' and exists (
      select 1 from public.atelier_publications p
      where p.gallery_id::text = split_part(storage.objects.name, '/', 1)
        and p.works @> jsonb_build_array(jsonb_build_object('id', substr(split_part(storage.objects.name, '/', 2), 1, 36)))
    )
  );

commit;
-- Après création d'un utilisateur dans Auth, l'administrateur lui réserve son atelier :
-- insert into public.atelier_drafts (owner_id) values ('UUID_DU_COMPTE');
