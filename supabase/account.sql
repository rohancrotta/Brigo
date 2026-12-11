-- =====================================================================
-- Brigo.ch — ELIMINA ACCOUNT
-- Permette a ogni utente di cancellare il proprio account dalla pagina
-- "Il mio account > Impostazioni". Non cancella nessun dato esistente.
-- =====================================================================

-- Ognuno può vedere l'elenco delle proprie foto (serve per cancellarle)
drop policy if exists "vedi le tue foto" on storage.objects;
create policy "vedi le tue foto" on storage.objects for select to authenticated
  using (bucket_id = 'foto' and (storage.foldername(name))[1] = auth.uid()::text);

-- Cancella l'account di chi la chiama (e, a catena, profilo, annunci,
-- offerte, messaggi, preferiti, avvisi, notifiche)
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then
    raise exception 'Devi aver fatto l''accesso';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
