# RecMeet

Un prodotto Reclift Media.

Gestione delle gare di powerlifting secondo il regolamento IPF/FIPL: regia, luci dei giudici dal telefono, tabellone, overlay per OBS e risultati in tempo reale.

## Cosa fa

| Schermata | Indirizzo | Chi la usa |
|---|---|---|
| Regia (gara, atleti, classifiche, schermi, impostazioni) | `/g/<gara>` | organizzatore, con login |
| Tabellone | `/g/<gara>/tabellone` | pubblico, commentatori |
| Overlay OBS (trasparente) | `/g/<gara>/overlay` | OBS → Sorgente browser 1920×1080 |
| Overlay su verde | `/g/<gara>/overlay-verde` | OBS con chroma key |
| Overlay top 10 | `/g/<gara>/overlay-classifica` | OBS: classifica live della categoria in pedana, con proiezione del tentativo |
| Overlay timer | `/g/<gara>/overlay-timer` | OBS: conto alla rovescia della pausa e prossimo evento (vuoto fuori dalle pause) |
| Giudici | `/g/<gara>/giudice/1`, `/2`, `/3` | telefoni dei giudici, con PIN |
| Ordine di chiamata | `/g/<gara>/chiamata` | backstage e riscaldamento: in pedana, si prepara, ordine di ingresso con rack; a fine gruppo anche il gruppo successivo |
| Risultati live | `/g/<gara>/risultati` | pubblico, atleti (dalla cache, senza tempo reale) |

- Ordine di chiamata IPF: giro per giro, peso crescente, a parità il lotto più basso.
- Decisione a maggioranza 2 su 3, cartellini rosso, blu e giallo.
- Categorie di peso IPF (53 kg e 43 kg solo per Sub-Junior e Junior).
- Punti IPF GL con i coefficienti IPF 2020, per classic ed equipped, powerlifting e solo panca.
- Disegno del bilanciere con i dischi da caricare (bilanciere 20 kg + fermi 2,5 kg).

## Funzioni della regia

- Orologio del tentativo regolabile: clic sul tempo per scriverlo (es. `1:30`), oppure −10 s / +10 s.
- Timer di pausa con nome (Pausa, Riscaldamento, Premiazioni…): tabellone, overlay, giudici e risultati mostrano il conto alla rovescia e cosa viene dopo.
- Classifiche filtrabili: tutte, una sola categoria, miglior atleta (IPF Points) o squadre.
- Premiazioni multiple: oltre alla categoria di iscrizione, un atleta può essere premiato nella stessa categoria di peso di un'altra divisione o in un'assoluta per IPF Points.
- Atleta in pedana scelto a mano (▶) quando l'ordine va corretto; ✓ e ✕ in ogni tentativo.
- Timer del cartellino: dopo ogni decisione 1 minuto per consegnare il peso del tentativo successivo; alla scadenza vale +2,5 kg se valido, lo stesso peso se nullo.
- Atleti: assenti, filtri rapidi e import del CSV atleti esportato da LiftingCast.
- Risultati live: tabellone del flight in pedana e di quello successivo.
- Classifica a squadre: punti per posizione in categoria configurabili fino a 50 posizioni (predefiniti IPF 12-9-8-7-6-5-4-3-2-1), separata per sesso o unica.

## Come è fatto

Un sito statico senza passaggi di compilazione:

- `index.html`: struttura e stile
- `app.js`: tutta la logica
- `config.js`: indirizzo e chiave pubblica di Supabase
- `api/classifica.js`: classifica pubblica servita dalla cache di Vercel
- `recmeet-logo.png`, `favicon.png`, `apple-touch-icon.png`: marchio RecMeet
- `vendor/`: libreria `supabase-js` 2.119.0 (licenza MIT)
- `supabase/schema.sql`: tabelle, regole di accesso e funzioni del database
- `vercel.json`: fa rispondere `index.html` a tutti gli indirizzi `/g/...`

I dati sono divisi per consumare poco traffico:

- `meets.state`: solo i dati "live" della gara (informazioni, atleta in pedana, orologio, luci), circa 1 KB
- `lifters`: un atleta per riga; ogni modifica spedisce solo l'atleta cambiato
- `votes`: un voto per giudice, scritto tramite la funzione `cast_vote` che controlla il PIN

La regia invia solo le differenze rispetto all'ultimo salvataggio. Il tempo reale passa da Supabase Realtime: i voti arrivano solo a regia e giudici; i telefoni dei giudici restano collegati solo mentre la pagina è visibile. Se il tempo reale non è disponibile, ogni schermata visibile si riallinea da sola ogni 5 secondi scaricando solo gli atleti cambiati.

### Due corsie: staff e pubblico

- **Staff** (regia, giudici, desk, speaker, tabellone, overlay OBS): Supabase Realtime, aggiornamenti istantanei. Sono una decina di connessioni.
- **Pubblico** (`/risultati` senza account): non si collega mai al database. Legge `/api/classifica`, che Vercel tiene in cache per qualche secondo. Con qualsiasi numero di spettatori Supabase riceve al massimo una lettura ogni pochi secondi per gara, quindi il pubblico non può rallentare la gara né consumare le connessioni in tempo reale dello staff.

Rallentamento automatico:

La funzione ricorda gli atleti già letti e a ogni giro chiede a Supabase solo le righe cambiate (più un margine di 15 secondi, e una rilettura completa ogni 5 minuti): tra un'alzata e l'altra il traffico verso Supabase è quasi zero.

1. La regia sceglie la velocità in **Schermi → Classifica pubblica**: Normale (10 s), Lento (30 s), Minimo (2 min). La stessa scelta allunga anche la cache su Vercel.
2. Se una risposta è lenta o fallisce, ogni spettatore raddoppia da solo l'intervallo (fino a 12 volte, massimo 2 minuti) e lo riaccorcia gradualmente quando tutto torna normale.
3. Un margine casuale del ±20% evita che tutti i telefoni chiedano nello stesso istante; con la pagina nascosta non chiede nulla.

Chi apre `/risultati` con l'account dell'organizzatore vede invece la versione in tempo reale.

Stima per una gara di 200 atleti in 3 giorni con circa 10 schermi di staff: circa 1 KB per schermo a ogni alzata, meno di 0,1 GB di traffico in tutto.

### Staff (Meet Director, desk, speaker)

Lo staff non usa l'account dell'organizzatore. In **Impostazioni → Staff** c'è il PIN staff (8 cifre): lo staff apre il link della regia (`/g/<gara>`), scrive nome e ruolo e il PIN, e RecMeet crea un accesso anonimo valido solo su quel dispositivo. Lo staff può fare tutto in regia e vede i dati privati degli atleti; eliminare la gara, cambiare i PIN e gestire lo staff restano all'organizzatore, che può togliere una persona in qualsiasi momento (esce dalla regia entro circa 20 secondi). Dopo 8 PIN sbagliati in 10 minuti l'indirizzo viene bloccato per 10 minuti, come per i giudici.

Per attivarlo: esegui `supabase/aggiornamento-2026-11-30-staff.sql` e in Supabase → Authentication → Sign In / Providers attiva **Allow anonymous sign-ins**.

## Messa online

1. **Database.** Su Supabase apri SQL Editor → New query, incolla tutto `supabase/schema.sql` e premi Run. Se il database esisteva già, basta eseguire gli script in `supabase/aggiornamento-*.sql` non ancora eseguiti.
2. **Sito.** Su Vercel scegli Add New → Project, importa `recliftmedia/lifttrack` e premi Deploy, senza cambiare impostazioni. Da quel momento ogni modifica su GitHub va online da sola.
3. **Login.** Su Supabase vai in Authentication → URL Configuration e metti in **Site URL** l'indirizzo del sito Vercel, per esempio `https://recmeet-app.vercel.app`. Aggiungi lo stesso indirizzo seguito da `/**` anche in **Redirect URLs**. Senza questo passaggio i link nelle mail di conferma non funzionano.

## Provarlo sul computer

```bash
npx serve -s .
```

Poi apri l'indirizzo che compare nel terminale. L'opzione `-s` serve perché gli indirizzi `/g/...` rispondano con `index.html`.
