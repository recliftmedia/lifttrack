# LiftTrack

Gestione delle gare di powerlifting secondo il regolamento IPF/FIPL: regia, luci dei giudici dal telefono, tabellone, overlay per OBS e risultati in tempo reale.

## Cosa fa

| Schermata | Indirizzo | Chi la usa |
|---|---|---|
| Regia (gara, atleti, classifiche, schermi, impostazioni) | `/g/<gara>` | organizzatore, con login |
| Tabellone | `/g/<gara>/tabellone` | pubblico, commentatori |
| Overlay OBS (trasparente) | `/g/<gara>/overlay` | OBS → Sorgente browser 1920×1080 |
| Overlay su verde | `/g/<gara>/overlay-verde` | OBS con chroma key |
| Giudici | `/g/<gara>/giudice/1`, `/2`, `/3` | telefoni dei giudici, con PIN |
| Risultati live | `/g/<gara>/risultati` | pubblico, atleti |

- Ordine di chiamata IPF: giro per giro, peso crescente, a parità il lotto più basso.
- Decisione a maggioranza 2 su 3, cartellini rosso, blu e giallo.
- Categorie di peso IPF (53 kg e 43 kg solo per Sub-Junior e Junior).
- Punti IPF GL con i coefficienti IPF 2020, per classic ed equipped, powerlifting e solo panca.
- Disegno del bilanciere con i dischi da caricare (bilanciere 20 kg + fermi 2,5 kg).

## Come è fatto

Un sito statico senza passaggi di compilazione:

- `index.html`: struttura e stile
- `app.js`: tutta la logica
- `config.js`: indirizzo e chiave pubblica di Supabase
- `vendor/`: libreria `supabase-js` 2.119.0 (licenza MIT)
- `supabase/schema.sql`: tabelle, regole di accesso e funzioni del database
- `vercel.json`: fa rispondere `index.html` a tutti gli indirizzi `/g/...`

Lo stato di ogni gara è un documento JSON nella tabella `meets`: lo scrive solo l'organizzatore e lo leggono tutti. I giudici votano tramite la funzione `cast_vote`, che controlla il PIN. Il tempo reale passa da Supabase Realtime. Se il tempo reale cade, le schermate si riaggiornano da sole ogni 15 secondi.

## Messa online

1. **Database.** Su Supabase apri SQL Editor → New query, incolla tutto `supabase/schema.sql` e premi Run.
2. **Sito.** Su Vercel scegli Add New → Project, importa `recliftmedia/lifttrack` e premi Deploy, senza cambiare impostazioni. Da quel momento ogni modifica su GitHub va online da sola.
3. **Login.** Su Supabase vai in Authentication → URL Configuration e metti in **Site URL** l'indirizzo del sito Vercel, per esempio `https://lifttrack.vercel.app`. Aggiungi lo stesso indirizzo seguito da `/**` anche in **Redirect URLs**. Senza questo passaggio i link nelle mail di conferma non funzionano.

## Provarlo sul computer

```bash
npx serve -s .
```

Poi apri l'indirizzo che compare nel terminale. L'opzione `-s` serve perché gli indirizzi `/g/...` rispondano con `index.html`.
