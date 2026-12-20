-- Brigo.ch — accettazione di Regole e Privacy (20.12.2026)
-- Ogni accettazione viene salvata con la versione (data dei testi) e il momento.
-- Già applicato al database con la migrazione "accettazione_regole".
create table if not exists public.terms_acceptances (
  user_id uuid not null references public.profiles(id) on delete cascade,
  version text not null check (char_length(version) between 1 and 20),
  accepted_at timestamptz not null default now(),
  primary key (user_id, version)
);
alter table public.terms_acceptances enable row level security;
revoke all on public.terms_acceptances from anon, authenticated;
grant select on public.terms_acceptances to authenticated;
drop policy if exists "vedi le tue accettazioni" on public.terms_acceptances;
create policy "vedi le tue accettazioni" on public.terms_acceptances for select to authenticated using (user_id = auth.uid());

create or replace function public.accept_terms(v text) returns void
language sql security definer set search_path = public as $$
  insert into terms_acceptances (user_id, version)
  select auth.uid(), v where auth.uid() is not null and exists (select 1 from profiles where id = auth.uid())
  on conflict do nothing;
$$;
revoke execute on function public.accept_terms(text) from public, anon;
grant execute on function public.accept_terms(text) to authenticated;
