-- =====================================================================
-- Brigo.ch — PULIZIA + ANNUNCI DI ESEMPIO
-- 1) Cancella TUTTI gli account e tutto quello che hanno creato
--    (profili, annunci, offerte, chat, recensioni, notifiche, preferiti).
-- 2) Crea 6 utenti di esempio e una dozzina di annunci, segnati "Esempio".
-- Da eseguire nello SQL Editor di Supabase, dopo aggiornamento-2.sql.
-- Le immagini degli esempi stanno nella cartella demo/ del sito su GitHub.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. PULIZIA COMPLETA
-- ---------------------------------------------------------------------
delete from public.reports;
delete from auth.users;

-- ---------------------------------------------------------------------
-- 2. SEGNO "ESEMPIO" (gli utenti non possono impostarlo)
-- ---------------------------------------------------------------------
alter table public.jobs add column if not exists demo boolean not null default false;
alter table public.profiles add column if not exists demo boolean not null default false;

-- Sugli annunci di esempio non si possono fare offerte
drop policy if exists "fai un'offerta" on public.offers;
create policy "fai un'offerta" on public.offers for insert to authenticated
  with check (
    by_user = auth.uid()
    and exists (select 1 from public.jobs j where j.id = job_id and j.status = 'aperto'
                and j.expires_at > now() and j.owner <> auth.uid() and not j.demo)
  );

-- ---------------------------------------------------------------------
-- 3. UTENTI DI ESEMPIO (email finte del dominio riservato example.com)
--    Password di tutti: Esempio2026!
-- ---------------------------------------------------------------------
create or replace function pg_temp.utente(uid uuid, mail text, nome text, zona text, descr text, giorni int)
returns void language plpgsql as $$
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change, email_change_token_new,
                          email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail,
          extensions.crypt('Esempio2026!', extensions.gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}', '{}', now() - make_interval(days => giorni), now(),
          '', '', '', '', '', '', '', '');
  insert into auth.identities (user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (uid, uid::text, jsonb_build_object('sub', uid::text, 'email', mail, 'email_verified', true),
          'email', now(), now(), now());
  insert into public.profiles (id, name, zone, bio, demo, created_at)
  values (uid, nome, zona, descr, true, now() - make_interval(days => giorni));
end $$;

select pg_temp.utente('d0000000-0000-4000-8000-000000000001', 'giulia.esempio@example.com', 'Giulia B.', 'luganese',
  'Mamma di due bimbi, abito a Massagno. Cerco spesso una mano per i lavori di casa.', 60);
select pg_temp.utente('d0000000-0000-4000-8000-000000000002', 'marco.esempio@example.com', 'Marco F.', 'bellinzonese',
  'Giardiniere da 12 anni. Taglio prati, siepi e potature, anche il sabato. Attrezzatura mia.', 90);
select pg_temp.utente('d0000000-0000-4000-8000-000000000003', 'elena.esempio@example.com', 'Elena R.', 'locarnese',
  'Studentessa universitaria di matematica. Do ripetizioni a ragazzi di medie e liceo.', 45);
select pg_temp.utente('d0000000-0000-4000-8000-000000000004', 'davide.esempio@example.com', 'Davide P.', 'mendrisiotto',
  'Tuttofare in pensione: montaggio mobili, piccole riparazioni, aiuto nei traslochi.', 120);
select pg_temp.utente('d0000000-0000-4000-8000-000000000005', 'sara.esempio@example.com', 'Sara M.', 'trevalli',
  null, 30);
select pg_temp.utente('d0000000-0000-4000-8000-000000000006', 'luca.esempio@example.com', 'Luca T.', 'bellinzonese',
  'Informatico. Sistemo PC lenti, stampanti e Wi-Fi di casa, con pazienza.', 75);

-- ---------------------------------------------------------------------
-- 4. ANNUNCI DI ESEMPIO
-- ---------------------------------------------------------------------
create or replace function pg_temp.annuncio(jid uuid, uid uuid, k text, t text, c text, z text, luogo text,
  descr text, prezzo int, unita text, foto text, urgente boolean, entro int, ore int)
returns void language plpgsql as $$
begin
  insert into public.jobs (id, owner, kind, title, cat, zone, place, description, budget, price_unit, pay,
                           photos, urgent, due_date, created_at, expires_at, demo)
  values (jid, uid, k, t, c, z, luogo, descr, prezzo, unita, 'TWINT o contanti',
          case when foto is null then '{}' else array[foto] end, urgente,
          case when entro is null then null else current_date + entro end,
          now() - make_interval(hours => ore), now() - make_interval(hours => ore) + interval '30 days', true);
end $$;

select pg_temp.annuncio('e0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000005', 'cerco',
  'Tagliare siepe di lauro (15 m)', 'giardino', 'bellinzonese', 'Giubiasco',
  E'Siepe alta circa 2 metri lungo il confine, 15 metri in tutto.\nIl verde tagliato va portato all''ecocentro. Ho la scala, non il tagliasiepi.',
  180, 'totale', 'demo/siepe.jpg', false, 12, 5);
select pg_temp.annuncio('e0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000001', 'cerco',
  'Sostituire vetro finestra del bagno', 'casa', 'luganese', 'Massagno',
  E'Il vetro della finestra del bagno si è crepato (circa 50×70 cm, vetro satinato).\nServe qualcuno che prenda le misure, ordini il vetro e lo monti.',
  120, 'totale', 'demo/finestra.jpg', true, 5, 26);
select pg_temp.annuncio('e0000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000005', 'cerco',
  'Il portatile è lentissimo', 'informatica', 'trevalli', 'Biasca',
  E'Portatile Windows di 5 anni: ci mette 5 minuti ad avviarsi.\nVorrei una pulizia generale ed eventualmente un disco nuovo (lo compro io).',
  80, 'totale', 'demo/computer.jpg', false, null, 30);
select pg_temp.annuncio('e0000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000001', 'cerco',
  'Aiuto per trasloco di un bilocale', 'traslochi', 'luganese', 'Lugano',
  E'Da Lugano a Paradiso, 3° piano con ascensore.\nCerco due persone con un furgone per un sabato mattina, circa 4 ore.',
  250, 'totale', 'demo/trasloco.jpg', false, 9, 50);
select pg_temp.annuncio('e0000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000004', 'cerco',
  'Tinteggiare una camera (14 m²)', 'casa', 'mendrisiotto', 'Chiasso',
  E'Pareti e soffitto, colore bianco. Pittura e rulli ci sono già.\nMobili da spostare al centro della stanza.',
  350, 'totale', 'demo/pittura.jpg', false, 20, 70);
select pg_temp.annuncio('e0000000-0000-4000-8000-000000000006', 'd0000000-0000-4000-8000-000000000005', 'cerco',
  'Pulizia appartamento dopo il trasloco', 'pulizie', 'bellinzonese', 'Bellinzona',
  E'Appartamento di 3,5 locali vuoto, da pulire per la riconsegna.\nPrevedo 5–6 ore. Prodotti forniti.',
  35, 'ora', 'demo/pulizie.jpg', true, 4, 8);
select pg_temp.annuncio('e0000000-0000-4000-8000-000000000007', 'd0000000-0000-4000-8000-000000000003', 'offro',
  'Ripetizioni di matematica, medie e liceo', 'lezioni', 'locarnese', 'Locarno',
  E'Aiuto con compiti, verifiche e preparazione agli esami.\nA casa vostra, in biblioteca o online. Pomeriggi e sabato mattina.',
  30, 'ora', 'demo/ripetizioni.jpg', false, null, 96);
select pg_temp.annuncio('e0000000-0000-4000-8000-000000000008', 'd0000000-0000-4000-8000-000000000002', 'offro',
  'Taglio prati e siepi, anche il sabato', 'giardino', 'bellinzonese', 'Sementina',
  E'Taglio erba, siepi, potature leggere e pulizia del giardino.\nAttrezzatura mia, porto via io il verde.',
  35, 'ora', 'demo/prato.jpg', false, null, 140);
select pg_temp.annuncio('e0000000-0000-4000-8000-000000000009', 'd0000000-0000-4000-8000-000000000006', 'offro',
  'Sistemo PC, stampanti e Wi-Fi di casa', 'informatica', 'bellinzonese', 'Bellinzona',
  E'PC lento, virus, stampante che non stampa, Wi-Fi che non arriva in camera.\nVengo a casa vostra e vi spiego tutto con calma.',
  40, 'ora', null, false, null, 200);
select pg_temp.annuncio('e0000000-0000-4000-8000-000000000010', 'd0000000-0000-4000-8000-000000000005', 'cerco',
  'Cambio gomme invernali (ho già i cerchi)', 'auto', 'trevalli', 'Biasca',
  E'Quattro ruote invernali già montate sui cerchi, sono in cantina.\nServe qualcuno con cric e chiave dinamometrica.',
  60, 'totale', 'demo/auto.jpg', true, 3, 2);
select pg_temp.annuncio('e0000000-0000-4000-8000-000000000011', 'd0000000-0000-4000-8000-000000000004', 'cerco',
  'Sistemare un muretto in giardino', 'edilizia', 'mendrisiotto', 'Mendrisio',
  E'Muretto di mattoni lungo 4 metri, alcuni mattoni si sono staccati.\nVorrei rimetterli a posto e chiudere le crepe.',
  400, 'totale', 'demo/muro.jpg', false, 30, 120);
-- lavori già fatti (servono per le recensioni)
select pg_temp.annuncio('e0000000-0000-4000-8000-000000000012', 'd0000000-0000-4000-8000-000000000001', 'cerco',
  'Potatura di due alberi da frutto', 'giardino', 'luganese', 'Massagno',
  'Un melo e un pero, potatura invernale.', 150, 'totale', null, false, null, 400);
select pg_temp.annuncio('e0000000-0000-4000-8000-000000000013', 'd0000000-0000-4000-8000-000000000005', 'cerco',
  'Configurare il Wi-Fi nuovo', 'informatica', 'trevalli', 'Biasca',
  'Router nuovo da installare e collegare a stampante e TV.', 60, 'totale', null, false, null, 300);
select pg_temp.annuncio('e0000000-0000-4000-8000-000000000014', 'd0000000-0000-4000-8000-000000000004', 'cerco',
  'Ripetizioni di matematica per mio nipote', 'lezioni', 'mendrisiotto', 'Mendrisio',
  'Quattro lezioni prima della verifica di algebra.', 120, 'totale', null, false, null, 500);

-- ---------------------------------------------------------------------
-- 5. OFFERTE, CHAT E RECENSIONI DI ESEMPIO
-- ---------------------------------------------------------------------
insert into public.offers (id, job_id, by_user, price, message, created_at) values
  ('f0000000-0000-4000-8000-000000000001', 'e0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', 170,
   'Ciao! Posso venire giovedì pomeriggio con il tagliasiepi. Il verde lo porto via io.', now() - interval '3 hours'),
  ('f0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000003', 'd0000000-0000-4000-8000-000000000006', 70,
   'Con un disco nuovo torna come nuovo. Ci vogliono circa due ore.', now() - interval '20 hours'),
  ('f0000000-0000-4000-8000-000000000003', 'e0000000-0000-4000-8000-000000000002', 'd0000000-0000-4000-8000-000000000004', 110,
   'Ho già sostituito diversi vetri, passo a prendere le misure domani.', now() - interval '22 hours'),
  ('f0000000-0000-4000-8000-000000000004', 'e0000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000004', 230,
   'Ho un furgone, porto anche un amico. Sabato va bene.', now() - interval '40 hours'),
  ('f0000000-0000-4000-8000-000000000005', 'e0000000-0000-4000-8000-000000000012', 'd0000000-0000-4000-8000-000000000002', 150,
   'Lo faccio volentieri.', now() - interval '390 hours'),
  ('f0000000-0000-4000-8000-000000000006', 'e0000000-0000-4000-8000-000000000013', 'd0000000-0000-4000-8000-000000000006', 60,
   'Posso venire venerdì sera.', now() - interval '290 hours'),
  ('f0000000-0000-4000-8000-000000000007', 'e0000000-0000-4000-8000-000000000014', 'd0000000-0000-4000-8000-000000000003', 120,
   'Va bene, facciamo due lezioni a settimana.', now() - interval '490 hours');

insert into public.messages (offer_id, sender, body, created_at) values
  ('f0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000005', 'Ciao Marco, la siepe è sul lato della strada. Giovedì alle 14 va bene?', now() - interval '2 hours'),
  ('f0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', 'Perfetto, ci vediamo giovedì alle 14.', now() - interval '90 minutes');

update public.jobs set status = 'assegnato', accepted_offer = 'f0000000-0000-4000-8000-000000000005' where id = 'e0000000-0000-4000-8000-000000000012';
update public.jobs set status = 'completato' where id = 'e0000000-0000-4000-8000-000000000012';
update public.jobs set status = 'assegnato', accepted_offer = 'f0000000-0000-4000-8000-000000000006' where id = 'e0000000-0000-4000-8000-000000000013';
update public.jobs set status = 'completato' where id = 'e0000000-0000-4000-8000-000000000013';
update public.jobs set status = 'assegnato', accepted_offer = 'f0000000-0000-4000-8000-000000000007' where id = 'e0000000-0000-4000-8000-000000000014';
update public.jobs set status = 'completato' where id = 'e0000000-0000-4000-8000-000000000014';

insert into public.reviews (job_id, from_user, to_user, stars, body, created_at) values
  ('e0000000-0000-4000-8000-000000000012', 'd0000000-0000-4000-8000-000000000001', 'd0000000-0000-4000-8000-000000000002', 5,
   'Puntuale e preciso, ha lasciato tutto pulito. Lo richiamerò in primavera.', now() - interval '370 hours'),
  ('e0000000-0000-4000-8000-000000000013', 'd0000000-0000-4000-8000-000000000005', 'd0000000-0000-4000-8000-000000000006', 5,
   'Gentilissimo, mi ha spiegato tutto con pazienza.', now() - interval '280 hours'),
  ('e0000000-0000-4000-8000-000000000014', 'd0000000-0000-4000-8000-000000000004', 'd0000000-0000-4000-8000-000000000003', 4,
   'Brava e chiara, mio nipote ha preso un bel voto.', now() - interval '460 hours');

-- Le notifiche nate dagli esempi non servono a nessuno
delete from public.notifications where user_id in (select id from public.profiles where demo);

-- ---------------------------------------------------------------------
-- Per TOGLIERE gli esempi più avanti, basta eseguire questa riga:
--   delete from auth.users where id in (select id from public.profiles where demo);
-- ---------------------------------------------------------------------
