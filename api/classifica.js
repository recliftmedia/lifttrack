// RecMeet · classifica pubblica in cache
// Il pubblico legge la classifica da qui, mai direttamente dal database.
// La risposta resta nella cache di Vercel per qualche secondo: con 10 o 10.000 spettatori
// Supabase riceve al massimo una lettura ogni pochi secondi per gara, e le connessioni
// in tempo reale restano tutte allo staff (regia, giudici, desk, speaker, overlay).
// Usa solo la chiave pubblica: legge gli stessi dati che sono già pubblici.

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://irkaeoncfpbumftqimqr.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_KEY || 'sb_publishable_N-5dk3agVsj-rfPqSwpF_A_Mn5KdHVO';

// secondi di cache per ogni modalità scelta dalla regia
const CACHE = { normal: 4, slow: 25, min: 110 };

// solo i campi che servono alla classifica: meno traffico per ogni spettatore
const slim = l => ({
  id: l.id, name: l.name, sex: l.sex, eq: l.eq, div: l.div, bw: l.bw, wc: l.wc, awx: l.awx || [], absent: !!l.absent, lot: l.lot, flight: l.flight, team: l.team, age: l.age ?? null,
  S: (l.S || []).map(a => ({ w: a.w, r: a.r })), B: (l.B || []).map(a => ({ w: a.w, r: a.r })), D: (l.D || []).map(a => ({ w: a.w, r: a.r })),
});

module.exports = async (req, res) => {
  const slug = String((req.query && req.query.g) || '').toLowerCase();
  if (!/^[a-z0-9-]{3,60}$/.test(slug)) { res.setHeader('Cache-Control', 'no-store'); res.status(400).json({ error: 'Gara non valida' }); return; }
  const h = { apikey: SUPABASE_KEY, Accept: 'application/json' };
  try {
    const mr = await fetch(`${SUPABASE_URL}/rest/v1/meets?slug=eq.${slug}&select=id,slug,state`, { headers: h });
    if (!mr.ok) throw new Error('meets ' + mr.status);
    const [m] = await mr.json();
    if (!m) { res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30'); res.status(404).json({ error: 'Gara non trovata' }); return; }
    const lr = await fetch(`${SUPABASE_URL}/rest/v1/lifters?meet_id=eq.${m.id}&select=data`, { headers: h });
    if (!lr.ok) throw new Error('lifters ' + lr.status);
    const rows = await lr.json();
    const { lifters: old, ...state } = m.state || {};
    let lifters = rows.map(r => r.data).filter(d => d && !d._del);
    // gare create con la prima versione: gli atleti stavano dentro lo stato della gara
    if (!rows.length && Array.isArray(old)) lifters = old;
    const mode = CACHE[state.pub] ? state.pub : 'normal';
    res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${CACHE[mode]}, stale-while-revalidate=60`);
    res.status(200).json({
      id: m.id, slug: m.slug, t: Date.now(), mode,
      state: { meet: state.meet, cur: state.cur, pub: mode, brk: state.brk, upd: state.upd },
      lifters: lifters.map(slim),
    });
  } catch (e) {
    // niente cache sugli errori: gli spettatori rallentano da soli e riprovano
    res.setHeader('Cache-Control', 'no-store');
    res.status(503).json({ error: 'Classifica momentaneamente non disponibile' });
  }
};
