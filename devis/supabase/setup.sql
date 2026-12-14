-- Relance — préparation de la base Supabase pour la synchro PC ⇄ téléphone.
-- À coller dans Supabase → SQL Editor → New query, puis cliquer sur « Run ».
-- Peut être relancé sans risque.

create table if not exists public.relance_items (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  updated_at bigint      not null default 0,
  deleted    boolean     not null default false,
  data       text        not null default '',
  server_at  timestamptz not null default clock_timestamp(),
  primary key (user_id, id)
);
create index if not exists relance_items_user_server_at on public.relance_items (user_id, server_at);

-- Chacun ne voit et ne modifie que ses propres lignes.
alter table public.relance_items enable row level security;
drop policy if exists "relance lecture"      on public.relance_items;
drop policy if exists "relance ajout"        on public.relance_items;
drop policy if exists "relance modification" on public.relance_items;
drop policy if exists "relance suppression"  on public.relance_items;
create policy "relance lecture"      on public.relance_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "relance ajout"        on public.relance_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "relance modification" on public.relance_items for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "relance suppression"  on public.relance_items for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.relance_items from anon;
grant select, insert, update, delete on public.relance_items to authenticated;

-- La version la plus récente d'un devis gagne toujours, et on note l'heure du serveur à chaque écriture.
create or replace function public.relance_keep_newest() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.updated_at < old.updated_at then
    return null; -- on garde la version déjà présente, plus récente
  end if;
  new.server_at := clock_timestamp();
  return new;
end $$;

drop trigger if exists relance_keep_newest on public.relance_items;
create trigger relance_keep_newest before insert or update on public.relance_items
  for each row execute function public.relance_keep_newest();
