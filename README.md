# Fixo.ch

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
| `supabase/schema.sql` | Crea il database con le regole di sicurezza |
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

Il login funziona con un link mandato per email (niente password). Supabase deve sapere a quale indirizzo rimandare le persone:

1. In Supabase vai in **Authentication → URL Configuration**.
2. In **Site URL** metti l'indirizzo del sito, es. `https://TUO-NOME-UTENTE.github.io/fixo/`.
3. In **Redirect URLs** aggiungi lo stesso indirizzo.

Ora apri il sito, premi **Pubblica annuncio**, inserisci la tua email e apri il link che ricevi: sei dentro.

---

## Provare sul computer (facoltativo)

L'app usa i moduli JavaScript, quindi non si apre con doppio clic: serve un piccolo server. Nella cartella del progetto:

```bash
python3 -m http.server 8000
```

Poi apri `http://localhost:8000` e aggiungi `http://localhost:8000` anche nei **Redirect URLs** di Supabase.

## Usare il dominio fixo.ch

1. Registra il dominio (es. su un registrar svizzero) se è libero.
2. In GitHub: **Settings → Pages → Custom domain**, scrivi `fixo.ch` e salva.
3. Dal registrar imposta i record DNS che GitHub indica nella sua guida "Managing a custom domain for your GitHub Pages site".
4. In Supabase aggiorna **Site URL** e **Redirect URLs** con `https://fixo.ch`.

## Cose da sapere prima di lanciare

- **Email di accesso**: il servizio email incluso in Supabase serve per i test e ne manda poche all'ora. Per un lancio vero collega un servizio email esterno in **Authentication → Emails → SMTP Settings** (es. Brevo, Resend, Postmark).
- **Progetto in pausa**: sul piano gratuito Supabase mette in pausa i progetti inutilizzati per una settimana. Basta riattivarlo dalla dashboard.
- **Aspetti legali**: prima di aprire al pubblico servono almeno condizioni d'uso e informativa sulla privacy (nLPD svizzera). Conviene anche chiarire con un fiduciario come comunicare a chi lavora i suoi obblighi (assicurazioni sociali, imposte) e quali lavori richiedono autorizzazioni (per esempio gli impianti elettrici).
- **Moderazione**: per ora non c'è un pannello admin. Gli annunci si possono vedere e cancellare da Supabase in **Table Editor → jobs**.

## Come è fatto il database

- `profiles`: il nome pubblico di ogni utente
- `jobs`: gli annunci (stato: aperto → assegnato → completato)
- `offers`: le offerte; le vedono solo chi le fa e il cliente
- `messages`: la chat tra cliente e chi offre, in tempo reale; la leggono solo loro due
- `reviews`: le recensioni, che può lasciare solo il cliente e solo a lavoro completato
- bucket `foto`: le immagini degli annunci (massimo 4 per annuncio, 5 MB ciascuna)
