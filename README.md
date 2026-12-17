# Brigo.ch

Lavoretti in Ticino: chi ha bisogno pubblica un annuncio con il prezzo che offre, chi sa fare il lavoro manda un'offerta. Il cliente sceglie un'offerta, le due persone si scrivono in chat e si accordano sul pagamento (TWINT o contanti). A lavoro finito il cliente lascia una recensione.

- **Sito**: file statici (HTML, CSS, JavaScript), pubblicabili gratis con GitHub Pages.
- **Database, login e foto**: [Supabase](https://supabase.com), gratuito per partire.

## Cosa c'è nella cartella

| File | A cosa serve |
|---|---|
| `index.html` | La pagina dell'app |
| `styles.css` | Colori, caratteri e impaginazione |
| `app.js` | Tutto il funzionamento: annunci, offerte, chat, foto, recensioni, login |
| `config.js` | **L'unico file da modificare**: l'indirizzo e la chiave di Supabase |
| `supabase/schema.sql` | Crea il database completo con le regole di sicurezza (per un'installazione da zero) |
| `supabase/notifiche.sql`, `supabase/aggiornamento-2.sql`, `supabase/categorie-2.sql` | Aggiornamenti da eseguire, in quest'ordine, su un database creato prima |
| `supabase/email-notifiche.sql` | Email (via Resend) quando arriva un'offerta o un messaggio; ognuno le può spegnere in Impostazioni |
| `favicon.svg`, `icon-192.png`, `icon-512.png`, `manifest.webmanifest` | Logo e icona per aggiungere l'app alla schermata Home del telefono |

---

## Passo 1: crea il database su Supabase (circa 10 minuti)

1. Vai su [supabase.com](https://supabase.com), crea un account e premi **New project**.
2. Dai un nome (es. `fixo`), scegli una password per il database e salvala. Come regione scegline una in Europa.
3. Quando il progetto è pronto, apri **SQL Editor** → **New query**.
4. Apri il file `supabase/schema.sql`, copia tutto il contenuto, incollalo e premi **Run**. Deve comparire "Success".
5. Vai in **Project Settings → API** (o **API Keys**) e copia:
   - il **Project URL** (tipo `https://abcd1234.supabase.co`)
   - la chiave **anon public** (o **publishable**)
6. Apri `config.js` e incolla i due valori al posto di quelli di esempio.

> La chiave *anon/publishable* può stare in un sito pubblico: i dati sono protetti dalle regole nel database. **Non usare mai** la chiave *service_role* o *secret*.

## Passo 2: metti il sito su GitHub

1. Crea un account su [github.com](https://github.com) se non ce l'hai.
2. Premi **New repository**, chiamalo `fixo`, lascialo **Public** e crealo.
3. Premi **uploading an existing file** e trascina dentro **tutti i file e la cartella `supabase`**. Poi **Commit changes**.
4. Vai in **Settings → Pages**. In "Build and deployment" scegli **Deploy from a branch**, branch **main**, cartella **/ (root)**, poi **Save**.
5. Dopo uno o due minuti il sito è online su `https://TUO-NOME-UTENTE.github.io/fixo/`.

## Passo 3: collega il login al sito

Si entra con email e password, senza email di conferma (il servizio email gratuito di Supabase non serve).

1. In Supabase vai in **Authentication → Sign In / Providers → Email**, spegni **Confirm email** e salva.
2. Se in passato hai usato l'accesso "solo nome" (Allow anonymous sign-ins), lascialo acceso finché quegli account non hanno aggiunto email e password dalla pagina "I miei"; poi puoi spegnerlo.

Poi indica a Supabase l'indirizzo del sito (servirà quando aggiungerai l'accesso con email):

1. In Supabase vai in **Authentication → URL Configuration**.
2. In **Site URL** metti l'indirizzo del sito, es. `https://TUO-NOME-UTENTE.github.io/fixo/`.
3. In **Redirect URLs** aggiungi lo stesso indirizzo.

Ora apri il sito, premi **Pubblica annuncio**, crea un account con nome, email e password: sei dentro.

---

## Provare sul computer (facoltativo)

L'app usa i moduli JavaScript, quindi non si apre con doppio clic: serve un piccolo server. Nella cartella del progetto:

```bash
python3 -m http.server 8000
```

Poi apri `http://localhost:8000` e aggiungi `http://localhost:8000` anche nei **Redirect URLs** di Supabase.

## Usare il dominio brigo.ch

1. Registra il dominio (es. su un registrar svizzero) se è libero.
2. In GitHub: **Settings → Pages → Custom domain**, scrivi `brigo.ch` e salva.
3. Dal registrar imposta i record DNS che GitHub indica nella sua guida "Managing a custom domain for your GitHub Pages site".
4. In Supabase aggiorna **Site URL** e **Redirect URLs** con `https://brigo.ch`.

## Cose da sapere prima di lanciare

- **Password dimenticata**: senza un servizio email esterno non si può reimpostare la password da soli. Va fatto da Supabase (Authentication → Users) oppure collegando un servizio SMTP.
- **Email di accesso**: il servizio email incluso in Supabase serve solo per i test: manda poche email all'ora e solo agli indirizzi del tuo team Supabase. Per un lancio vero collega un servizio email esterno in **Authentication → Emails → SMTP Settings** (es. Brevo, Resend, Postmark).
- **Progetto in pausa**: sul piano gratuito Supabase mette in pausa i progetti inutilizzati per una settimana. Basta riattivarlo dalla dashboard.
- **Aspetti legali**: prima di aprire al pubblico servono almeno condizioni d'uso e informativa sulla privacy (nLPD svizzera). Conviene anche chiarire con un fiduciario come comunicare a chi lavora i suoi obblighi (assicurazioni sociali, imposte) e quali lavori richiedono autorizzazioni (per esempio gli impianti elettrici).
- **Moderazione**: per ora non c'è un pannello admin. Gli annunci si possono vedere e cancellare da Supabase in **Table Editor → jobs**.

## Cosa sa fare

Annunci "Cerco" e "Offro" con foto, zona, scadenza ("entro quando"), urgente, prezzo totale o all'ora · filtri per tipo, zona, categoria e ordinamento · preferiti · avvisi sulle ricerche salvate · offerte, controproposte e chat · notifiche con campanella · modifica, chiudi, riapri e rinnova (gli annunci scadono dopo 30 giorni) · profilo pubblico con foto, descrizione, statistiche e recensioni · segnalazioni.

## Come è fatto il database

- `profiles`: il nome pubblico di ogni utente
- `jobs`: gli annunci (stato: aperto → assegnato → completato)
- `offers`: le offerte; le vedono solo chi le fa e il cliente
- `messages`: la chat tra cliente e chi offre, in tempo reale; la leggono solo loro due
- `reviews`: le recensioni, che può lasciare solo il cliente e solo a lavoro completato
- `notifications`: le notifiche della campanella, create dal database stesso
- `favorites`, `saved_searches`: preferiti e avvisi, ognuno vede solo i suoi
- `reports`: le segnalazioni, che legge solo l'amministratore da Supabase
- bucket `foto`: le immagini degli annunci (massimo 4 per annuncio, 5 MB ciascuna)
