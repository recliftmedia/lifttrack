// RecMeet · classifica pubblica in cache
// Il pubblico legge la classifica da qui, mai direttamente dal database.
// La risposta resta nella cache di Vercel per qualche secondo: con 10 o 10.000 spettatori
// Supabase riceve al massimo una lettura ogni pochi secondi per gara, e le connessioni
// in tempo reale restano tutte allo staff (regia, giudici, desk, speaker, overlay).
// Usa solo la chiave pubblica: legge gli stessi dati che sono già pubblici.
//
// Risparmio di traffico: la funzione tiene in memoria gli atleti già letti e, a ogni
// lettura, chiede a Supabase solo le righe cambiate da allora. Tra un'alzata e l'altra
// la risposta di Supabase è vuota (pochi byte) invece di tutti gli atleti.

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://irkaeoncfpbumftqimqr.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_KEY || 'sb_publishable_N-5dk3agVsj-rfPqSwpF_A_Mn5KdHVO';

// secondi di cache per ogni modalità scelta dalla regia
// (i telefoni chiedono ogni 10 s, 30 s o 2 min: la cache resta più corta dell'intervallo)
const CACHE = { normal: 3, slow: 25, min: 110 };

// Modalità automatica (predefinita): la velocità segue quello che succede in gara.
//  - pausa avviata dalla regia      → Lento (30 s)
//  - nessuna modifica da 20 minuti  → Minimo (2 min): prima dell'inizio, pranzo, fine giornata
//  - altrimenti                     → Normale (10 s)
// In automatico la cache resta corta (al massimo 25 s), così quando la gara riparte
// i telefoni tornano veloci entro pochi secondi dalla loro prossima richiesta.
// Le gare salvate con "normal" (il vecchio predefinito) sono trattate come automatiche.
const AUTO_IDLE_MS = 20 * 60000;
const AUTO_MAX_CACHE = 25;
function autoMode(state, since) {
  if (state.brk && state.brk.on) return 'slow';
  const last = Math.max(+state.upd || 0, Date.parse(since) || 0);
  return Date.now() - last > AUTO_IDLE_MS ? 'min' : 'normal';
}

// righe rilette per sicurezza a ogni giro: copre salvataggi arrivati quasi nello stesso istante
const OVERLAP_MS = 15000;
// ogni tanto si rilegge tutto da capo, nel caso qualcosa sia sfuggito
const FULL_EVERY_MS = 5 * 60000;

// memoria della funzione: resta finché Vercel tiene acceso lo stesso server
const MEMO = new Map(); // meet_id -> { rows: Map(id -> data), since: ISO, full: ms }

// solo i campi che servono alla classifica: meno traffico per ogni spettatore
// (t = ora dell'alzata: serve allo spareggio IPF "chi ha chiuso il totale per primo")
const att = a => ({ w: a.w, r: a.r, t: a.t });
const slim = l => ({
  id: l.id, name: l.name, sex: l.sex, eq: l.eq, div: l.div, bw: l.bw, wc: l.wc, awx: l.awx || [], absent: !!l.absent, lot: l.lot, flight: l.flight, team: l.team, age: l.age ?? null,
  S: (l.S || []).map(att), B: (l.B || []).map(att), D: (l.D || []).map(att),
});

async function readLifters(meetId, h) {
  let memo = MEMO.get(meetId);
  const now = Date.now();
  const full = !memo || now - memo.full > FULL_EVERY_MS;
  let url = `${SUPABASE_URL}/rest/v1/lifters?meet_id=eq.${meetId}&select=id,data,updated_at`;
  if (!full) url += `&updated_at=gt.${encodeURIComponent(new Date(Date.parse(memo.since) - OVERLAP_MS).toISOString())}`;
  const lr = await fetch(url, { headers: h });
  if (!lr.ok) throw new Error('lifters ' + lr.status);
  const got = await lr.json();
  if (full) memo = { rows: new Map(), since: new Date(0).toISOString(), full: now };
  for (const r of got) {
    memo.rows.set(r.id, r.data);
    if (r.updated_at && r.updated_at > memo.since) memo.since = r.updated_at;
  }
  MEMO.set(meetId, memo);
  if (MEMO.size > 20) MEMO.delete(MEMO.keys().next().value);
  return memo;
}

module.exports = async (req, res) => {
  const slug = String((req.query && req.query.g) || '').toLowerCase();
  if (!/^[a-z0-9-]{3,60}$/.test(slug)) { res.setHeader('Cache-Control', 'no-store'); res.status(400).json({ error: 'Gara non valida' }); return; }
  const h = { apikey: SUPABASE_KEY, Accept: 'application/json' };
  try {
    const mr = await fetch(`${SUPABASE_URL}/rest/v1/meets?slug=eq.${slug}&select=id,slug,state`, { headers: h });
    if (!mr.ok) throw new Error('meets ' + mr.status);
    const [m] = await mr.json();
    if (!m) { res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30'); res.status(404).json({ error: 'Gara non trovata' }); return; }
    const memo = await readLifters(m.id, h);
    const rows = memo.rows;
    const { lifters: old, ...state } = m.state || {};
    let lifters = [...rows.values()].filter(d => d && !d._del);
    // gare create con la prima versione: gli atleti stavano dentro lo stato della gara
    if (!rows.size && Array.isArray(old)) lifters = old;
    // Lento e Minimo restano fissi se scelti dalla regia; tutto il resto è automatico
    const auto = state.pub !== 'slow' && state.pub !== 'min';
    const mode = auto ? autoMode(state, memo.since) : state.pub;
    const cache = auto ? Math.min(CACHE[mode], AUTO_MAX_CACHE) : CACHE[mode];
    res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${cache}, stale-while-revalidate=30`);
    res.status(200).json({
      id: m.id, slug: m.slug, t: Date.now(), mode, auto,
      state: { meet: state.meet, cur: state.cur, pub: mode, auto, brk: state.brk, upd: state.upd },
      lifters: lifters.map(slim),
    });
  } catch (e) {
    // niente cache sugli errori: gli spettatori rallentano da soli e riprovano
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json({ error: 'Classifica momentaneamente non disponibile' });
  }
};
