# LiftTrack

Gestione delle gare di powerlifting secondo il regolamento IPF/FIPL: regia, luci dei giudici dal telefono, tabellone, overlay per OBS e risultati in tempo reale.

## Cosa fa

| Schermata | Indirizzo | Chi la usa |
|---|---|---|
| Regia (gara, atleti, classifiche, schermi, impostazioni) | `/g/<gara>` | organizzatore, con login |
| Tabellone | `/g/<gara>/tabellone` | pubblico, commentatori |
| Overlay OBS (trasparente) | `/g/<gara>/overlay` | OBS → Sorgente browser 1920×1080 |
| Overlay su verde | `/g/<gara>/overlay-verde` | OBS con chroma key |
| Overlay top 10 | `/g/<gara>/overlay-classifica` | OBS: classifica provvisoria della categoria in pedana |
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

I dati sono divisi per consumare poco traffico:

- `meets.state`: solo i dati "live" della gara (informazioni, atleta in pedana, orologio, luci), circa 1 KB
- `lifters`: un atleta per riga; ogni modifica spedisce solo l'atleta cambiato
- `votes`: un voto per giudice, scritto tramite la funzione `cast_vote` che controlla il PIN

La regia invia solo le differenze rispetto all'ultimo salvataggio. Il tempo reale passa da Supabase Realtime: i voti arrivano solo a regia e giudici; la classifica pubblica e i telefoni dei giudici restano collegati solo mentre la pagina è visibile. Se il tempo reale non è disponibile, ogni schermata visibile si riallinea da sola ogni 5 secondi scaricando solo gli atleti cambiati.

Stima per una gara di 200 atleti in 3 giorni con circa 10 schermi di staff: circa 1 KB per schermo a ogni alzata, meno di 0,1 GB di traffico in tutto.

## Messa online

1. **Database.** Su Supabase apri SQL Editor → New query, incolla tutto `supabase/schema.sql` e premi Run. Se il database esisteva già, basta eseguire gli script in `supabase/aggiornamento-*.sql` non ancora eseguiti.
2. **Sito.** Su Vercel scegli Add New → Project, importa `recliftmedia/lifttrack` e premi Deploy, senza cambiare impostazioni. Da quel momento ogni modifica su GitHub va online da sola.
3. **Login.** Su Supabase vai in Authentication → URL Configuration e metti in **Site URL** l'indirizzo del sito Vercel, per esempio `https://lifttrack.vercel.app`. Aggiungi lo stesso indirizzo seguito da `/**` anche in **Redirect URLs**. Senza questo passaggio i link nelle mail di conferma non funzionano.

## Provarlo sul computer

```bash
npx serve -s .
```

Poi apri l'indirizzo che compare nel terminale. L'opzione `-s` serve perché gli indirizzi `/g/...` rispondano con `index.html`.
