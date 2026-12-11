-- Brigo: il metodo di pagamento non si sceglie più nell'annuncio (si concorda in chat).
-- Non cancella nulla: toglie solo l'obbligo di scegliere TWINT/Contanti.
alter table public.jobs drop constraint if exists jobs_pay_check;
alter table public.jobs alter column pay drop not null;
