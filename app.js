// RecMeet · gestione gare di powerlifting (regolamento IPF/FIPL)
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { if (v == null) return null; const s = String(v).trim().replace(',', '.'); if (s === '') return null; const n = parseFloat(s); return isFinite(n) ? n : null; };
const fmt = w => w == null || w === '' ? '—' : Number(w).toLocaleString('it-IT', { maximumFractionDigits: 2 });
const uid = () => Math.random().toString(36).slice(2, 9);
const lsGet = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

/* ---------- regolamento ---------- */
const LN = { S: 'Squat', B: 'Panca', D: 'Stacco' };
const PROVE = ['Prime prove', 'Seconde prove', 'Terze prove', 'Quarte prove'];
const DIVS = ['Sub-Junior', 'Junior', 'Open', 'Master 1', 'Master 2', 'Master 3', 'Master 4'];
const WC = { M: [59, 66, 74, 83, 93, 105, 120], F: [47, 52, 57, 63, 69, 76, 84] };
// Coefficienti IPF GL (IPF, marzo 2020): [A, B, C]
const GLC = {
  M: { C: { PL: [1199.72839, 1025.18162, 0.00921], B: [320.98041, 281.40258, 0.01008] }, E: { PL: [1236.25115, 1449.21864, 0.01644], B: [381.22073, 733.79378, 0.02398] } },
  F: { C: { PL: [610.32796, 1045.59282, 0.03048], B: [142.40398, 442.52671, 0.04724] }, E: { PL: [758.63878, 949.31382, 0.02435], B: [221.82209, 357.00377, 0.02937] } },
};
// [kg, colore, altezza, spessore] per il disegno del bilanciere
const PLATES = [[25, '#d7262b', 176, 22], [20, '#1f5fbf', 176, 18], [15, '#f2c230', 156, 17], [10, '#2e9b4f', 127, 17], [5, '#f3f3f0', 89, 18], [2.5, '#2a2a2a', 74, 13.5], [1.25, '#c9ccd0', 63, 11], [0.5, '#c9ccd0', 52, 7], [0.25, '#c9ccd0', 44, 6]]; // altezza in scala sul diametro (450 mm = 176), spessore in scala
const LOGO = '<img src="/recmeet-logo.png" alt="RecMeet" width="113" height="24">';

const att3 = () => [0, 1, 2].map(() => ({ w: null, r: null }));
const lifter = o => Object.assign({ id: uid(), name: '', sex: 'M', eq: 'C', div: 'Open', bw: null, wc: '', awx: [], med: false, card: false, absent: false, lot: null, flight: '1-1', team: '', rackS: '', rackB: '', safB: '', S: att3(), B: att3(), D: att3() }, o);
const blank = name => ({ v: 1, meet: { name: name || 'Nuova gara', date: '', place: '', events: 'SBD' }, lifters: [], cur: { lift: 'S', flight: '1-1' }, clock: { run: false, end: 0, rem: 60000 }, show: null, pub: 'auto', brk: { on: false, label: 'Pausa', run: false, end: 0, rem: 600000 }, upd: 0 });
function sample(name) {
  const s = blank(name);
  s.meet = { name: name || 'Gara di esempio', date: '', place: '', events: 'SBD' };
  const R = [['Giulia Ferri', 'F', 'Open', 62.4, 'Barbell Torino', 120, 62.5, 140], ['Marta Colombo', 'F', 'Junior', 56.1, 'Forza Verona', 95, 50, 120], ['Sara Gentile', 'F', 'Open', 68.7, 'Powerhouse Bari', 135, 72.5, 160], ['Elena Rinaldi', 'F', 'Master 1', 74.9, 'Barbell Torino', 110, 60, 135], ['Chiara Bassi', 'F', 'Open', 51.6, 'Forza Verona', 90, 52.5, 115], ['Francesca Moretti', 'F', 'Sub-Junior', 59.8, 'Powerhouse Bari', 85, 45, 110], ['Luca Bianchi', 'M', 'Open', 82.6, 'Barbell Torino', 220, 145, 250], ['Marco De Santis', 'M', 'Open', 92.1, 'Forza Verona', 235, 155, 265], ['Andrea Galli', 'M', 'Junior', 73.4, 'Powerhouse Bari', 185, 120, 220], ['Davide Conti', 'M', 'Open', 104.3, 'Barbell Torino', 260, 170, 290], ['Matteo Riva', 'M', 'Master 1', 91.7, 'Forza Verona', 200, 140, 240], ['Simone Fabbri', 'M', 'Open', 81.9, 'Powerhouse Bari', 210, 140, 245], ['Paolo Greco', 'M', 'Open', 118.5, 'Barbell Torino', 280, 185, 300], ['Riccardo Villa', 'M', 'Sub-Junior', 65.2, 'Forza Verona', 160, 100, 195]];
  R.forEach((r, i) => { const l = lifter({ name: r[0], sex: r[1], div: r[2], bw: r[3], team: r[4], lot: (i * 5) % 14 + 1, flight: r[1] === 'F' ? '1-1' : '1-2', rackS: String(8 + i % 5), rackB: String(3 + i % 3), safB: String(2 + i % 3) }); l.wc = autoWc(l); l.S[0].w = r[5]; l.B[0].w = r[6]; l.D[0].w = r[7]; s.lifters.push(l); });
  return s;
}

// atleti finti generati a caso (per provare "Proponi orari" e le altre schermate senza dati veri)
function randLifters(n) {
  const FN = { F: ['Giulia', 'Sara', 'Martina', 'Chiara', 'Elena', 'Francesca', 'Alessia', 'Valentina', 'Federica', 'Laura', 'Anna', 'Ilaria', 'Silvia', 'Marta', 'Noemi', 'Beatrice'], M: ['Luca', 'Marco', 'Andrea', 'Matteo', 'Davide', 'Simone', 'Francesco', 'Alessandro', 'Lorenzo', 'Gabriele', 'Riccardo', 'Stefano', 'Paolo', 'Nicola', 'Antonio', 'Giuseppe'] };
  const SN = ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'De Luca', 'Mancini', 'Costa', 'Giordano', 'Rizzo', 'Lombardi', 'Moretti', 'Barbieri', 'Fontana', 'Santoro', 'Mariani', 'Rinaldi', 'Caruso', 'Ferri', 'Galli', 'Leone', 'Longo'];
  const TEAMS = ['Barbell Torino', 'Forza Verona', 'Powerhouse Bari', 'Iron Club Milano', 'Strength Lab Roma', 'Power Gym Napoli', 'Heavy Team Bologna'];
  const CL = { F: [[47, 41, 47], [52, 47, 52], [57, 52, 57], [63, 57, 63], [69, 63, 69], [76, 69, 76], [84, 76, 84], [90, 84.1, 95]], M: [[59, 53, 59], [66, 59, 66], [74, 66, 74], [83, 74, 83], [93, 83, 93], [105, 93, 105], [120, 105, 120], [130, 120.1, 140]] };
  const W = { F: [1, 2, 3, 3, 2, 2, 1, 1], M: [1, 2, 3, 4, 4, 3, 2, 1] }, R = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
  const DIV = ['Open', 'Open', 'Open', 'Open', 'Junior', 'Junior', 'Sub-Junior', 'Master 1', 'Master 2'];
  const lots = Array.from({ length: n }, (_, i) => i + 1).sort(() => Math.random() - .5), out = [];
  for (let i = 0; i < n; i++) {
    const sex = Math.random() < .35 ? 'F' : 'M', w = W[sex], tw = w.reduce((a, b) => a + b, 0); let r = Math.random() * tw, ci = 0; while (r > w[ci]) r -= w[ci++];
    const c = CL[sex][ci], bw = Math.round(R(c[1], c[2]) * 10) / 10, k = (sex === 'F' ? 3.2 : 5.6) * Math.pow(bw / (sex === 'F' ? 63 : 83), .55) * R(.7, 1.25);
    const r25 = x => Math.round(x / 2.5) * 2.5, sq = r25(bw * k * .36 * (sex === 'F' ? 1.15 : 1)), be = r25(bw * k * .24 * (sex === 'F' ? .9 : 1)), de = r25(bw * k * .42 * (sex === 'F' ? 1.15 : 1));
    const l = lifter({ name: `${pick(FN[sex])} ${pick(SN)}`, sex, div: pick(DIV), bw, team: pick(TEAMS), lot: lots[i], flight: '1-1' });
    l.wc = autoWc(l); l.S[0].w = sq; l.B[0].w = be; l.D[0].w = de; l.tot = r25((sq + be + de) * 1.08); out.push(l);
  }
  return out;
}
/* ---------- stato ---------- */
let session = null, meet = null, S = blank(), V = {}, ownerPin = null, staffPin = null, staffList = null, channel = null;
let staffF = { msg: '', busy: false };
let stat = 'Collegamento…', statOk = false, hist = [], arm = null, lastShow = false, writing = false, dirty = false;
let home = { tab: 'login', msg: '', ok: false, meets: null, busy: false, recovery: false };
let lcBusy = false, jmsg = '', loadErr = '', clkEdit = false, rf = 'all', awEdit = null, impMsg = '', lcData = null, lcRep = null;
const openDetails = new Set();
const newIds = new Map();
// riga vuota: nessun dato scritto a parte cartellino e flight assegnati in automatico
const isEmptyL = l => !String(l.name || '').trim() && !String(l.team || '').trim() && l.bw == null && !l.wc && !l.rackS && !l.rackB && !l.safB && !l.med && !l.card && !(l.awx || []).length && evs().every(L => l[L].every(a => a.w == null));
function cleanEmpty() { if (!isOwner() || !S.lifters.some(isEmptyL)) { newIds.clear(); return; } mutate(() => { S.lifters = S.lifters.filter(l => !isEmptyL(l)); }); newIds.clear(); }
let af = { q: '', st: 'all', fl: '', sx: '', dv: '', tm: '' };
const EYE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17.7 17.7 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7c1.9 0 3.6-.6 5-1.5"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

// isOwner = può lavorare in regia (organizzatore o staff); isBoss = solo l'organizzatore (elimina gara, PIN, staff)
const isBoss = () => !!(session && meet && session.user.id === meet.owner);
const isOwner = () => isBoss() || !!(session && meet && meet.staff);
const isAnon = () => !!(session && session.user.is_anonymous);
const evs = () => S.meet.events === 'B' ? ['B'] : S.meet.events === 'D' ? ['D'] : ['S', 'B', 'D'];
const findL = id => S.lifters.find(l => l.id === id);
// flight = sessione di gara + gruppo: chiave "sessione-flight" (es. "2-1"); l'ordine è sempre cronologico: sessione 1 flight 1, 2, 3, poi sessione 2…
const flParts = k => { const m = String(k || '').match(/^(\d+)-(\d+)$/); return m ? [+m[1], +m[2]] : [1, 1]; };
const flKey = (sx, f) => `${Math.max(1, Math.round(+sx || 1))}-${Math.max(1, Math.round(+f || 1))}`;
// vecchio formato ("A", "4C", "2"): numero = sessione, lettera = flight (A = 1)
const migFl = v => { const t = String(v ?? '').trim().toUpperCase(); if (/^\d+-\d+$/.test(t)) return t; const m = t.match(/^(\d*)\s*([A-Z]?)$/); if (!m) return '1-1'; return m[2] ? flKey(m[1] || 1, m[2].charCodeAt(0) - 64) : flKey(1, m[1] || 1); };
const flLabel = k => { const [a, b] = flParts(k); return `Sessione ${a} · Gruppo ${b}`; };
const flShort = k => { const [a, b] = flParts(k); return `S${a} · G${b}`; };
const flCmp = (a, b) => { const [s1, f1] = flParts(a), [s2, f2] = flParts(b); return s1 - s2 || f1 - f2; };
const flights = () => [...new Set(S.lifters.map(l => l.flight || '1-1'))].sort(flCmp);
// blocchi di gara in ordine: per ogni sessione squat di tutti i suoi flight, poi panca, poi stacco
const blocks = () => { const fs = flights(), ss = [...new Set(fs.map(f => flParts(f)[0]))]; return ss.flatMap(x => evs().flatMap(L => fs.filter(f => flParts(f)[0] === x).map(F => [L, F]))); };
// classi di peso IPF possibili per l'atleta (53 e 43 kg solo Sub-Junior e Junior)
function wcList(l) { const c = WC[l.sex].slice(); if (l.div === 'Sub-Junior' || l.div === 'Junior') c.unshift(l.sex === 'M' ? 53 : 43); return [...c.map(String), c[c.length - 1] + '+']; }
// solo per i dati di esempio e per le gare create prima della scelta manuale
function autoWc(l) { if (!l.bw) return ''; const c = wcList(l); for (const x of c) if (!x.includes('+') && l.bw <= +x) return x; return c[c.length - 1]; }
// la categoria è quella scelta dalla regia: un numero, "120+", "FC" (fuori classifica) o vuota
const wclass = l => l.wc === 'FC' ? 'FC' : (l.wc || '—');
const unranked = l => !l.wc || l.wc === 'FC';
// peso corporeo fuori dai limiti della categoria scelta
function wcWarn(l) { if (!l.bw || !l.wc || l.wc === 'FC') return ''; const c = wcList(l), k = c.indexOf(l.wc); if (k < 0) return 'Categoria non prevista per sesso e divisione scelti'; if (l.wc.includes('+')) return l.bw <= +c[k - 1] ? `BW ${fmt(l.bw)}: rientra in una categoria più leggera` : ''; return l.bw > +l.wc ? `BW ${fmt(l.bw)} oltre il limite di ${l.wc} kg: valuta FC` : ''; }
// gare create con versioni precedenti: categoria e rack nel vecchio formato
function norm(l) {
  if (!l || l._del) return l;
  if (l.wc === undefined) l.wc = autoWc(l);
  if (!/^\d+-\d+$/.test(l.flight || '')) l.flight = migFl(l.flight);
  if (l.rackS === undefined) { const r = String(l.rack || ''), mS = r.match(/S\s*([^·]+)/), mP = r.match(/P\s*([^·]+)/); l.rackS = mS ? mS[1].trim() : ''; l.rackB = mP ? mP[1].trim() : ''; l.safB = ''; }
  delete l.rack;
  return l;
}
const rackTxt = (l, L) => L === 'S' ? (l.rackS ? 'Rack ' + l.rackS : '') : L === 'B' ? [l.rackB && 'Rack ' + l.rackB, l.safB && 'Sicure ' + l.safB].filter(Boolean).join(' · ') : '';
const best = (l, L) => Math.max(0, ...l[L].filter(a => a.r === true && a.w != null).map(a => +a.w));
const total = l => evs().every(L => best(l, L) > 0) ? evs().reduce((s, L) => s + best(l, L), 0) : 0;
// gare single lift: l'alzata vale come totale. Sola panca: coefficienti GL ufficiali IPF per la panca; solo stacco: l'IPF non ne ha di propri, si usano quelli del powerlifting
function gl(l) { const t = total(l); if (!t || !l.bw) return 0; const [A, B, C] = GLC[l.sex][l.eq][S.meet.events === 'B' ? 'B' : 'PL']; return t * 100 / (A - B * Math.exp(-C * l.bw)); }
const key = (l, L, n) => `${l.id}.${L}.${n}`;
const sexW = s => s === 'F' ? 'Donne' : 'Uomini';
const cat = l => `${l.sex === 'F' ? 'F' : 'M'} ${l.wc === 'FC' ? 'fuori classifica' : l.wc ? l.wc + ' kg' : 'categoria da scegliere'} · ${l.div}${l.eq === 'E' ? ' · Equipped' : ''}`;
// categoria breve: solo il numero della categoria di peso e la divisione
// ultimo tentativo giudicato che si può far ripetere (quelli dopo non sono ancora stati fatti)
const repIdx = (l, L) => { const a = l[L]; for (let i = a.length - 1; i >= 0; i--) { if (a[i].r != null) return i; if (a[i].w != null && !a[i].auto) return -1; } return -1; };
const chgMax = (L, i) => i === 0 ? 1 : i === 2 && (L === 'D' || S.meet.events === 'B') ? 2 : 0; // IPF 6.1: terzo stacco (e terza panca nelle gare di sola panca) fino a 2 cambi
let toastT; function toast(msg, ms) { let e = $('#toast'); if (!e) { e = document.createElement('div'); e.id = 'toast'; e.setAttribute('role', 'status'); document.body.appendChild(e); } e.textContent = msg; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), ms || 7000); }
const catS = l => `${l.wc === 'FC' ? 'FC' : l.wc || '—'} · ${l.div}${l.eq === 'E' ? ' · EQ' : ''}`;
// colonne tentativi: 3, oppure 4 se qualcuno ha avuto una quarta prova
const attN = (ls, L) => Math.max(3, ...ls.map(l => l[L].length));
// posizione nell'assoluto della propria divisione (stesso sesso, Classic/Equipped), per IPF Points
function absMap() {
  const m = new Map(), g = new Map();
  for (const l of S.lifters) { if (l.absent || unranked(l) || !gl(l)) continue; const k = [l.sex, l.eq, l.div].join('|'); if (!g.has(k)) g.set(k, []); g.get(k).push(l); }
  for (const ls of g.values()) ls.sort((a, b) => gl(b) - gl(a)).forEach((l, i) => m.set(l.id, i + 1));
  return m;
}
function queue(L = S.cur.lift, F = S.cur.flight) {
  if (!evs().includes(L)) return [];
  const q = [];
  for (const l of S.lifters) { if ((l.flight || '1-1') !== F || l.absent) continue; const a = l[L]; const n = a.findIndex(x => x.r == null); if (n < 0) continue; q.push({ l, n, w: a[n].w, auto: !!a[n].auto, rep: !!a[n].rep }); }
  // ordine IPF: giro per giro, peso crescente, a parità il cartellino più basso
  // le prove da ripetere (errore di carico, assistenti, attrezzatura) vanno in fondo al giro (IPF 6.3)
  q.sort((x, y) => x.n - y.n || (x.rep - y.rep) || ((x.w ?? 1e9) - (y.w ?? 1e9)) || ((x.l.lot ?? 999) - (y.l.lot ?? 999)));
  // atleta messo in pedana a mano dalla regia: passa davanti per questo tentativo, poi l'ordine riprende normale
  const pin = L === S.cur.lift && F === S.cur.flight ? S.cur.pin : null, k = pin ? q.findIndex(x => x.l.id === pin) : -1;
  if (k > 0) q.unshift(q.splice(k, 1)[0]);
  return q;
}
function nextBlock() { return blocks().find(([L, F]) => queue(L, F).length); }
const remMs = () => Math.max(0, S.clock.run ? S.clock.end - Date.now() : S.clock.rem);
const clk = r => { const s = Math.ceil(r / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const showOn = () => !!(S.show && Date.now() - S.show.t < 9000);
// timer di pausa (tra le alzate, premiazioni…)
// testi per gli schermi durante la pausa: per il tempo di compensazione dicono cos'è e quale giro riprende
const brkTitle = b => b.comp ? 'Tempo di compensazione' : 'La gara inizierà tra';
const brkNext = b => b.comp && b.rnd ? `${b.rnd}° giro di ${LN[b.cL || S.cur.lift].toLowerCase()}` : '';
const brk = () => Object.assign({ on: false, label: 'Pausa', run: false, end: 0, rem: 600000 }, S.brk || {});
const brkMs = () => { const b = brk(); return Math.max(0, b.run ? b.end - Date.now() : b.rem); };
const clkL = r => { const s = Math.ceil(r / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
// "1:30" = 1 min 30 s; un numero da solo vale secondi (orologio tentativo) o minuti (pausa)
function parseDur(t, unit) { const m = String(t).trim().replace(/\s/g, '').match(/^(\d{1,3})(?:[:.,](\d{1,2}))?$/); if (!m) return null; return m[2] != null ? (+m[1] * 60 + +m[2]) * 1000 : +m[1] * unit; }
const DECL_MS = 60000;
const BRK_LABELS = ['Pausa', 'Riscaldamento', 'Premiazioni', 'Pausa pranzo', 'Pesata'];
// punti squadra per posizione in categoria (predefiniti IPF)
const DEF_PTS = [12, 9, 8, 7, 6, 5, 4, 3, 2];
// IPF: dopo il nono, 1 punto a ogni altro atleta che chiude il totale; contano solo i migliori 5 di ogni squadra
const teamRest = () => S.meet.teamRest == null ? 1 : +S.meet.teamRest || 0;
const teamMax = () => S.meet.teamMax == null ? 5 : Math.max(0, Math.round(+S.meet.teamMax || 0));
const teamPts = () => Array.isArray(S.meet.teamPts) && S.meet.teamPts.length ? S.meet.teamPts : DEF_PTS;

/* ---------- percorsi ---------- */
const VIEWS = ['gara', 'atleti', 'classifiche', 'schermi', 'impostazioni', 'tabellone', 'overlay', 'overlay-verde', 'overlay-classifica', 'overlay-timer', 'speaker', 'chiamata', 'risultati', 'giudice', 'controlli', 'stampe', 'staff', 'programma', 'giudici'];
const REGIA = ['gara', 'atleti', 'controlli', 'classifiche', 'schermi', 'giudici', 'stampe', 'programma', 'staff', 'impostazioni'];
function parse() {
  const p = location.pathname.split('/').filter(Boolean);
  if (p[0] !== 'g' || !p[1]) return { home: true };
  let v = p[2] || 'gara', seat = null;
  if (v === 'giudice') { seat = +p[3]; if (!(seat >= 1 && seat <= 3)) v = 'gara'; }
  if (!VIEWS.includes(v)) v = 'gara';
  return { slug: decodeURIComponent(p[1]).toLowerCase(), v, seat };
}
let R = parse();
addEventListener('popstate', () => setTimeout(() => { if (meet) jJoin(); }, 0));
const base = () => `/g/${meet.slug}`;
const href = v => v === 'gara' ? base() : `${base()}/${v}`;
const full = v => location.origin + href(v);
function nav(url) { if (url !== location.pathname) history.pushState(null, '', url); onRoute(); if (meet) jJoin(); }

/* ---------- sincronizzazione ----------
   Dati divisi in due per consumare poco:
   - meets.state: solo i dati "live" della gara (info, atleta in pedana, orologio, luci): circa 1 KB
   - lifters: un atleta per riga, così una modifica spedisce solo quell'atleta
   Ogni scrittura confronta lo stato con l'ultimo salvato e invia solo le differenze. */
const canon = o => JSON.stringify(o, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((a, x) => (a[x] = v[x], a), {}) : v);
const metaOf = st => { const { lifters, ...m } = st; return m; };
let synced = new Map(), syncedMeta = '', lastSeen = '', live = false, rTimer = 0;
// dati che vede solo l'organizzatore: stanno nella tabella lifter_private (al pubblico va solo l'età)
const PRIV = ['born', 'mem', 'card', 'doc', 'med', 'lib', 'eqOk', 'eqNote'];
let privOK = false, syncedP = new Map(), lastSeenP = '';
const pubOf = l => { if (!privOK || l._del) return l; const o = {}; for (const k in l) if (!PRIV.includes(k)) o[k] = l[k]; const a = ageOf(l); if (a !== '') o.age = a; else delete o.age; return o; };
const privOf = l => { const o = {}; PRIV.forEach(k => { if (l[k] !== undefined && l[k] !== '' && l[k] !== false && l[k] !== null) o[k] = l[k]; }); return o; };
const renderSoon = () => { if (!rTimer) rTimer = setTimeout(() => { rTimer = 0; render(); checkVotes(); }, 30); };
function setStat(t, ok) { stat = t; statOk = !!ok; const e = $('#stat'); if (e) { e.innerHTML = '<span class="stat-t">' + esc(t) + '</span>'; e.title = t; e.classList.toggle('ok', statOk); } }
async function writeDb() {
  if (writing) { dirty = true; return; }
  writing = true;
  try {
    // prima i dati privati, poi quelli pubblici: così un dato non sparisce mai da entrambe le parti
    if (privOK) {
      const curP = new Map(S.lifters.map(l => [l.id, canon(privOf(l))])), upP = [];
      for (const [id, j] of curP) if ((syncedP.get(id) || '{}') !== j) upP.push({ meet_id: meet.id, id, data: JSON.parse(j) });
      for (const [id, j] of syncedP) if (!curP.has(id) && j !== '{}') upP.push({ meet_id: meet.id, id, data: {} });
      for (let k = 0; k < upP.length; k += 100) { const { error } = await sb.from('lifter_private').upsert(upP.slice(k, k + 100), { onConflict: 'meet_id,id' }); if (error) throw error; }
      upP.forEach(x => syncedP.set(x.id, canon(x.data)));
    }
    // prima lo stato live (atleta in pedana, luci), poi gli atleti: così gli overlay ricevono la decisione prima del risultato
    const m = canon(metaOf(S));
    if (m !== syncedMeta) { const { error } = await sb.from('meets').update({ state: JSON.parse(m), updated_at: new Date().toISOString() }).eq('id', meet.id); if (error) throw error; syncedMeta = m; }
    const cur = new Map(S.lifters.map(l => [l.id, canon(pubOf(l))]));
    const up = [];
    for (const [id, j] of cur) if (synced.get(id) !== j) up.push({ meet_id: meet.id, id, data: JSON.parse(j) });
    for (const [id, j] of synced) if (!cur.has(id) && !JSON.parse(j)._del) up.push({ meet_id: meet.id, id, data: { id, _del: true } });
    if (up.length) {
      for (let k = 0; k < up.length; k += 100) { const { error } = await sb.from('lifters').upsert(up.slice(k, k + 100), { onConflict: 'meet_id,id' }); if (error) throw error; }
      up.forEach(x => synced.set(x.id, canon(x.data)));
    }
    setStat(live ? 'Online · tempo reale' : 'Online · salvato', true);
  } catch (e) { setStat('Salvataggio non riuscito: ' + (e.message || 'errore')); }
  writing = false;
  if (dirty) { dirty = false; writeDb(); }
}
function save() { if (!isOwner()) return; S.upd = Date.now(); render(); writeDb(); }
function mutate(fn) { if (!isOwner()) return; hist.push(JSON.stringify(S)); if (hist.length > 40) hist.shift(); fn(); save(); }
function applyRemote(st) {
  if (!st || typeof st !== 'object') return;
  const m = metaOf(st);
  if (m.upd !== S.upd && (!(writing || dirty) || m.upd > S.upd)) { S = Object.assign(blank(), m, { lifters: S.lifters }); syncedMeta = canon(m); renderSoon(); }
}
function applyPriv(r) {
  if (!r || !r.id || !r.data || !isOwner()) return;
  if (r.updated_at && r.updated_at > lastSeenP) lastSeenP = r.updated_at;
  const j = canon(r.data); if (syncedP.get(r.id) === j) return;
  const l = findL(r.id); if (l && canon(privOf(l)) !== (syncedP.get(r.id) || '{}')) return;
  syncedP.set(r.id, j); if (!l) return;
  PRIV.forEach(k => { delete l[k]; }); Object.assign(l, r.data); renderSoon();
}
function applyLifter(r) {
  if (!r || !r.id || !r.data) return;
  if (r.updated_at && r.updated_at > lastSeen) lastSeen = r.updated_at;
  const j = canon(r.data);
  if (synced.get(r.id) === j) return;
  const i = S.lifters.findIndex(l => l.id === r.id);
  // la regia non si fa sovrascrivere una modifica che sta ancora salvando
  if (isOwner() && i >= 0 && canon(pubOf(S.lifters[i])) !== (synced.get(r.id) || '')) return;
  synced.set(r.id, j);
  if (r.data._del) { if (i >= 0) S.lifters.splice(i, 1); }
  else { const keep = i >= 0 && privOK ? privOf(S.lifters[i]) : {}; const nl = norm(Object.assign({}, r.data, keep)); if (i >= 0) S.lifters[i] = nl; else S.lifters.push(nl); }
  renderSoon();
}
function applyVote(row) { if (!row || !(row.seat >= 1 && row.seat <= 3)) return; V[row.seat] = row; renderSoon(); }
const wantVotes = () => isOwner() || R.v === 'giudice';
// i telefoni dei giudici restano collegati solo mentre la pagina si vede
const onlyVisible = () => !isOwner() && R.v === 'giudice';
// la classifica pubblica non usa mai il tempo reale: legge la copia in cache (vedi sotto)
const publicLane = () => R.v === 'risultati' && !isOwner();

function subscribe() {
  if (channel) { sb.removeChannel(channel); channel = null; }
  live = false;
  const ch = sb.channel('meet-' + meet.id + '-' + uid())
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'meets', filter: `id=eq.${meet.id}` }, p => applyRemote(p.new && p.new.state))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'lifters', filter: `meet_id=eq.${meet.id}` }, p => applyLifter(p.new));
  if (wantVotes()) ch.on('postgres_changes', { event: '*', schema: 'public', table: 'votes', filter: `meet_id=eq.${meet.id}` }, p => applyVote(p.new));
  if (isOwner() && privOK) ch.on('postgres_changes', { event: '*', schema: 'public', table: 'lifter_private', filter: `meet_id=eq.${meet.id}` }, p => applyPriv(p.new));
  channel = ch.subscribe(st => {
    const was = live; live = st === 'SUBSCRIBED';
    if (live) { setStat('Online · tempo reale', true); if (!was) resync(); }
    else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED') setStat('Tempo reale non disponibile, aggiorno ogni 5 s');
  });
}
function unsubscribe() { if (channel) { sb.removeChannel(channel); channel = null; } live = false; }
// riallinea: stato live, atleti cambiati dall'ultimo aggiornamento visto, voti
async function resync() {
  if (!meet) return;
  const id = meet.id;
  const [m, ls, vs, ps] = await Promise.all([
    sb.from('meets').select('state').eq('id', id).maybeSingle(),
    lastSeen ? sb.from('lifters').select('id,data,updated_at').eq('meet_id', id).gt('updated_at', lastSeen) : sb.from('lifters').select('id,data,updated_at').eq('meet_id', id),
    wantVotes() ? sb.from('votes').select('*').eq('meet_id', id) : Promise.resolve({ data: [] }),
    isOwner() && privOK ? (lastSeenP ? sb.from('lifter_private').select('id,data,updated_at').eq('meet_id', id).gt('updated_at', lastSeenP) : sb.from('lifter_private').select('id,data,updated_at').eq('meet_id', id)) : Promise.resolve({ data: [] }),
  ]);
  if (!meet || meet.id !== id) return;
  if (m.data) applyRemote(m.data.state);
  (ls.data || []).forEach(applyLifter);
  (vs.data || []).forEach(applyVote);
  (ps.data || []).forEach(applyPriv);
}

async function loadMeet(slug) {
  unsubscribe(); pubStop();
  meet = null; V = {}; ownerPin = null; staffPin = null; staffList = null; hist = []; loadErr = ''; S = blank(); synced = new Map(); syncedMeta = ''; lastSeen = '';
  render();
  // pubblico senza account sulla classifica: non tocca il database, solo la copia in cache
  if (R.v === 'risultati' && !session) { pubStart(slug); return; }
  const { data, error } = await sb.from('meets').select('id,slug,owner,state').eq('slug', slug).maybeSingle();
  if (error) { loadErr = 'Non riesco a raggiungere il database: ' + error.message; render(); return; }
  if (!data) { loadErr = 'Gara non trovata. Controlla l’indirizzo.'; render(); return; }
  meet = { id: data.id, slug: data.slug, owner: data.owner, staff: false };
  // staff della gara: entrato con il PIN staff (vedi supabase/aggiornamento-2026-11-30-staff.sql)
  if (session && session.user.id !== data.owner) { const st = await sb.from('meet_staff').select('user_id').eq('meet_id', data.id).eq('user_id', session.user.id).maybeSingle(); meet.staff = !st.error && !!st.data; }
  const st = data.state || {};
  const { data: rows } = await sb.from('lifters').select('id,data,updated_at').eq('meet_id', meet.id);
  S = Object.assign(blank(), metaOf(st), { lifters: [] });
  syncedMeta = canon(st);
  let fixed = false;
  (rows || []).forEach(r => { synced.set(r.id, canon(r.data)); if (r.updated_at > lastSeen) lastSeen = r.updated_at; if (!r.data._del) { const before = canon(r.data); S.lifters.push(norm(r.data)); if (canon(r.data) !== before) fixed = true; } });
  privOK = false; syncedP = new Map(); lastSeenP = '';
  if (isOwner()) {
    const pr = await sb.from('lifter_private').select('id,data,updated_at').eq('meet_id', meet.id);
    if (pr.error) { privOK = false; if (!/lifter_private/.test(pr.error.message || '') && pr.error.code !== '42P01' && pr.error.code !== 'PGRST205') console.warn(pr.error); }
    else {
      privOK = true;
      (pr.data || []).forEach(r => { syncedP.set(r.id, canon(r.data)); if (r.updated_at > lastSeenP) lastSeenP = r.updated_at; const l = S.lifters.find(x => x.id === r.id); if (l) Object.assign(l, r.data); });
      // dati privati rimasti nella tabella pubblica (versione precedente): vanno spostati
      if ((rows || []).some(r => r.data && PRIV.some(k => k in r.data))) fixed = true;
    }
  }
  if (fixed && isOwner()) writeDb();
  // gare create con la versione precedente: gli atleti stavano dentro lo stato della gara
  if (!(rows || []).length && Array.isArray(st.lifters) && st.lifters.length) { S.lifters = st.lifters.map(norm); if (isOwner()) writeDb(); }
  else if (Array.isArray(st.lifters) && isOwner()) writeDb();
  const vs = wantVotes() ? await sb.from('votes').select('*').eq('meet_id', meet.id) : { data: [] };
  (vs.data || []).forEach(r => { V[r.seat] = r; });
  if (isOwner()) loadPin();
  jJoin();
  if (publicLane()) pubStart(slug);
  else if (!(onlyVisible() && document.hidden)) subscribe();
  render();
}
async function loadPin() {
  let r = await sb.from('meet_secrets').select('judge_pin,staff_pin').eq('meet_id', meet.id).maybeSingle();
  if (r.error) r = await sb.from('meet_secrets').select('judge_pin').eq('meet_id', meet.id).maybeSingle(); // database senza l'aggiornamento staff
  ownerPin = r.data ? r.data.judge_pin : null; staffPin = r.data && r.data.staff_pin ? r.data.staff_pin : null; render();
}
async function loadStaff() { if (!meet || !isBoss()) return; const { data, error } = await sb.from('meet_staff').select('user_id,label,t').eq('meet_id', meet.id).order('t'); staffList = error ? [] : data || []; render(); }
// lo staff controlla ogni 20 s di essere ancora nello staff: se l'organizzatore lo toglie, esce dalla regia
setInterval(async () => {
  if (!meet || !meet.staff || isBoss() || document.hidden) return;
  const { data, error } = await sb.from('meet_staff').select('user_id').eq('meet_id', meet.id).eq('user_id', session.user.id).maybeSingle();
  if (!error && !data && meet && meet.staff) { meet.staff = false; staffF.msg = 'L’organizzatore ti ha tolto dallo staff di questa gara.'; unsubscribe(); jLeave(); render(); }
}, 20000);
document.addEventListener('visibilitychange', () => {
  if (pub.on) { if (document.hidden) { clearTimeout(pub.timer); pub.timer = 0; } else if (!pub.timer && !pub.busy) pubFetch(); return; }
  if (!meet || !onlyVisible()) return;
  if (document.hidden) unsubscribe(); else { resync(); subscribe(); }
});
// riserva: se il tempo reale non è collegato, riallinea ogni 5 secondi (solo con la pagina visibile)
setInterval(() => { if (meet && !live && !pub.on && !document.hidden) resync(); }, 5000);

/* ---------- classifica pubblica: corsia separata dallo staff ----------
   Il pubblico chiede la classifica a /api/classifica, che risponde dalla cache di Vercel.
   Intervallo: Automatico (predefinito) oppure Lento 30 s / Minimo 2 min fissi, scelti dalla regia.
   In automatico decide /api/classifica: Normale 10 s mentre la gara va avanti, Lento durante
   una pausa, Minimo dopo 20 minuti senza modifiche (vedi autoMode lì e pubAuto qui sotto).
   Con la pagina nascosta (telefono in tasca, altra scheda) non parte nessuna richiesta:
   si riprende subito appena torna visibile. Se le risposte
   rallentano o falliscono, ogni spettatore allunga da solo l'intervallo (fino a 12 volte,
   massimo 2 minuti) e lo riaccorcia piano piano quando tutto torna normale. Un margine
   casuale del ±20% evita che tutti i telefoni chiedano nello stesso istante. */
const PUB = { normal: { ms: 10000, t: 'Normale', d: 'aggiornamento ogni 10 secondi' }, slow: { ms: 30000, t: 'Lento', d: 'ogni 30 secondi' }, min: { ms: 120000, t: 'Minimo', d: 'ogni 2 minuti' } };
const pubMode = () => PUB[S.pub] ? S.pub : 'normal';
// scelta della regia: Lento e Minimo fissi, tutto il resto (anche il vecchio "normal") è automatico
const PUB_SET = { auto: { t: 'Automatico', d: 'veloce mentre si alza, più lento in pausa e a gara ferma' }, slow: PUB.slow, min: PUB.min };
const pubSet = () => S.pub === 'slow' || S.pub === 'min' ? S.pub : 'auto';
// stessa regola di autoMode in api/classifica.js, per mostrare alla regia cosa vede il pubblico ora
const pubAuto = () => brk().on ? 'slow' : Date.now() - Math.max(+S.upd || 0, Date.parse(lastSeen) || 0) > 20 * 60000 ? 'min' : 'normal';
let pub = { on: false, slug: '', timer: 0, busy: false, mult: 1, at: 0, err: false };
function pubStart(slug) { pubStop(); pub = { on: true, slug, timer: 0, busy: false, mult: 1, at: 0, err: false }; pubFetch(); }
function pubStop() { clearTimeout(pub.timer); pub.on = false; pub.timer = 0; }
function pubNext() {
  clearTimeout(pub.timer); pub.timer = 0;
  if (!pub.on || document.hidden) return;
  const base = PUB[pubMode()].ms, ms = Math.min(base * pub.mult, Math.max(base, 120000));
  pub.timer = setTimeout(pubFetch, ms * (0.8 + Math.random() * 0.4));
}
async function pubFetch() {
  clearTimeout(pub.timer); pub.timer = 0;
  if (!pub.on || pub.busy) return;
  const slug = pub.slug, t0 = performance.now();
  let ok = false;
  pub.busy = true;
  try {
    const r = await fetch('/api/classifica?g=' + encodeURIComponent(slug), { cache: 'no-cache' });
    if (!pub.on || pub.slug !== slug) return;
    if (r.status === 404 || r.status === 400) { pubStop(); loadErr = 'Gara non trovata. Controlla l’indirizzo.'; render(); return; }
    if (!r.ok) throw new Error(r.status);
    applySnapshot(await r.json());
    ok = performance.now() - t0 < 2500;
    pub.err = false;
  } catch (e) { pub.err = !pub.at || Date.now() - pub.at > 30000; renderSoon(); }
  finally { pub.busy = false; }
  pub.mult = ok ? Math.max(1, pub.mult / 1.5) : Math.min(12, pub.mult * 2);
  pubNext();
}
function applySnapshot(d) {
  if (!d || !d.id) return;
  if (!meet) meet = { id: d.id, slug: d.slug, owner: null };
  if (meet.id !== d.id) return;
  S = Object.assign(blank(), d.state || {}, { lifters: Array.isArray(d.lifters) ? d.lifters.map(norm) : [] });
  pub.at = Date.now();
  renderSoon();
}

const ssGet = k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } };
const ssSet = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const jKey = seat => `lt-jd-${meet.id}-${seat}`;
const judgePin = () => isOwner() ? ownerPin : ((ssGet(jKey(R.seat)) || {}).pin || null);
/* ---------- postazioni dei giudici: un solo dispositivo per postazione ----------
   Ogni giudice collegato si annuncia sul canale "presence" della gara con postazione e ora di ingresso.
   Se due dispositivi usano la stessa postazione, resta il primo entrato; la regia vede chi è collegato e può far uscire una postazione. */
const DEV = ssGet('lt-dev') || (() => { const d = uid() + uid(); ssSet('lt-dev', d); return d; })();
let jch = null, jpres = [], jchMeet = null;
function jJoin() {
  if (!meet || (!isOwner() && R.v !== 'giudice')) { jLeave(); return; }
  if (jch && jchMeet === meet.id) { jTrack(); return; }
  jLeave(); jchMeet = meet.id;
  jch = sb.channel('judges-' + meet.id, { config: { presence: { key: DEV } } })
    .on('presence', { event: 'sync' }, () => { jpres = Object.values(jch.presenceState()).flat().filter(x => x && x.seat); renderSoon(); })
    .on('broadcast', { event: 'kick' }, ({ payload }) => { if (!isOwner() && R.v === 'giudice' && payload && +payload.seat === R.seat && (!payload.dev || payload.dev === DEV)) { ssSet(jKey(R.seat), null); jTrack(); jmsg = 'La regia ti ha fatto uscire da questa postazione. Se serve, rientra con il PIN.'; render(); } })
    .subscribe(st => { if (st === 'SUBSCRIBED') jTrack(); });
}
function jTrack() {
  if (!jch) return;
  const me = !isOwner() && R.v === 'giudice' ? ssGet(jKey(R.seat)) : null;
  if (me && me.pin) jch.track({ seat: R.seat, dev: DEV, t: me.t }); else jch.untrack();
}
function jLeave() { if (jch) { try { jch.untrack(); } catch (e) {} sb.removeChannel(jch); } jch = null; jchMeet = null; jpres = []; }
// chi occupa una postazione: il primo entrato
const seatHolder = seat => jpres.filter(x => +x.seat === +seat).sort((a, b) => a.t - b.t || (a.dev < b.dev ? -1 : 1))[0] || null;
const seatBusy = () => { const h = seatHolder(R.seat); return !!(h && h.dev !== DEV); };
function jLogout(seat) { if (!meet || isOwner()) return; const had = ssGet(jKey(seat)); ssSet(jKey(seat), null); jTrack(); if (had) sb.rpc('release_seat', { p_meet: meet.id, p_seat: seat, p_dev: DEV }).then(() => {}, () => {}); }
const rpcMissing = e => e && (e.code === 'PGRST202' || /Could not find the function|does not exist/i.test(e.message || ''));
async function sendVote(seat, rec) {
  V[seat] = Object.assign({ seat }, rec); jmsg = ''; render();
  let { data, error } = await sb.rpc('cast_vote_dev', { p_meet: meet.id, p_pin: judgePin(), p_seat: seat, p_dev: DEV, p_k: rec.k, p_v: rec.v, p_c: rec.c });
  if (error && rpcMissing(error)) ({ error } = await sb.rpc('cast_vote', { p_meet: meet.id, p_pin: judgePin(), p_seat: seat, p_k: rec.k, p_v: rec.v, p_c: rec.c }));
  else if (!error && data && data !== 'ok') error = { message: data === 'pin' ? 'PIN' : 'postazione' };
  if (error) { V[seat] = null; const m = error.message || ''; jmsg = /Troppi/.test(m) ? m : /PIN/i.test(m) ? 'PIN non valido: inseriscilo di nuovo.' : /postazione/.test(m) ? 'La postazione non è più tua: la regia l’ha liberata. Rientra con il PIN.' : 'Voto non inviato, riprova.'; if (/PIN|postazione/i.test(m)) { ssSet(jKey(seat), null); jTrack(); } render(); }
}
function checkVotes() {
  if (!isOwner() || !REGIA.includes(R.v)) return;
  const c = queue()[0]; if (!c || c.w == null) return;
  const k = key(c.l, S.cur.lift, c.n);
  const vs = [1, 2, 3].map(i => V[i] && V[i].k === k ? V[i] : null);
  if (vs.every(Boolean) && !(S.show && S.show.k === k)) { const good = vs.filter(v => v.v === 1).length >= 2; decide(good, vs.map(v => ({ v: v.v, c: v.c || null }))); }
}

/* ---------- azioni ---------- */
function compTime(c, L) {
  if (S.ret || S.meet.compOff) return;
  const F = c.l.flight || '1-1', q = queue(L, F);
  if (q.some(x => x.n === c.n) || !q.some(x => x.n === c.n + 1)) return; // il giro non è finito, o era l'ultimo
  const n = S.lifters.filter(l => !l.absent && (l.flight || '1-1') === F && l[L].some(a => a.w != null)).length;
  if (n >= 6 || n < 1) return;
  const m = n >= 5 ? 1 : n === 4 ? 2 : 3, r = m * 60000;
  S.brk = Object.assign(brk(), { on: true, run: true, end: Date.now() + r, dur: r, label: 'Tempo di compensazione', comp: true, cn: n, rnd: c.n + 2, cL: L, lab0: brk().comp ? brk().lab0 : brk().label });
  setTimeout(() => toast(`Fine del ${c.n + 1}° giro con ${n} ${n === 1 ? 'atleta' : 'atleti'}: parte il tempo di compensazione di ${m} minut${m === 1 ? 'o' : 'i'} (regolamento IPF).`), 0);
}
function decide(good, lights) {
  const c = queue()[0]; if (!c || c.w == null) return;
  const L = S.cur.lift;
  mutate(() => {
    const l = findL(c.l.id), a = l[L];
    a[c.n].r = good; a[c.n].t = Date.now(); delete a[c.n].auto; delete a[c.n].rep;
    if (c.n < 2 && a[c.n + 1].w == null) { a[c.n + 1].w = good ? +c.w + 2.5 : +c.w; a[c.n + 1].auto = true; }
    // 1 minuto per consegnare il cartellino del tentativo successivo; alla scadenza vale il peso proposto
    if (c.n < 2 && a[c.n + 1].auto) S.decl = (S.decl || []).filter(d => d.id !== l.id).concat({ id: l.id, L, n: c.n + 1, end: Date.now() + DECL_MS });
    S.show = { k: key(l, L, c.n), id: l.id, L, n: c.n, w: c.w, good, lights: lights || [0, 1, 2].map(() => ({ v: good ? 1 : 0, c: null })), t: Date.now() };
    S.clock = { run: false, end: 0, rem: 60000 };
    delete S.cur.pin;
    // tempo di compensazione IPF (6.1): se il gruppo ha meno di 6 atleti, a fine giro si aspetta
    // 1 minuto con 5 atleti, 2 con 4, 3 con 3 o meno (al massimo 3 minuti per giro)
    compTime(c, L);
    // dopo un richiamo fuori ordine si torna al gruppo di prima, a meno che un gruppo che viene prima
    // nell'ordine di gara abbia ancora prove da fare: allora si continua da quello
    if (S.ret) { const bs = blocks(), bi = (L, F) => bs.findIndex(([a, b]) => a === L && b === F), first = nextBlock(); S.cur = first && bi(first[0], first[1]) < bi(S.ret.lift, S.ret.flight) ? { lift: first[0], flight: first[1] } : S.ret; delete S.ret; }
    autoNext();
  });
}
// flight finito (nessun tentativo in attesa): si passa da soli al blocco successivo; Annulla torna indietro
function autoNext() {
  if (queue().length) return;
  const nb = nextBlock(); if (!nb) return;
  const was = `${LN[S.cur.lift]} · ${flLabel(S.cur.flight)}`;
  S.cur = { lift: nb[0], flight: nb[1] };
  setTimeout(() => toast(`${was} completato: si passa a ${LN[nb[0]]} · ${flLabel(nb[1])}`), 0);
}
const slugify = s => (s || 'gara').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'gara';
const ACT = {
  lift: v => mutate(() => { S.cur.lift = v; delete S.cur.pin; delete S.ret; }),
  good: () => decide(true), bad: () => decide(false),
  clock: () => { if (!isOwner()) return; S.clock = S.clock.run ? { run: false, end: 0, rem: remMs() } : { run: true, end: Date.now() + (remMs() || 60000), rem: 0 }; save(); },
  creset: () => { if (!isOwner()) return; S.clock = { run: false, end: 0, rem: 60000 }; save(); },
  undo: () => { const p = hist.pop(); if (p && isOwner()) { S = JSON.parse(p); save(); } },
  st: v => { const [id, L, i] = v.split('|'); mutate(() => { const a = findL(id)[L][+i]; a.r = a.r == null ? true : a.r === true ? false : null; if (a.r != null) delete a.auto; }); },
  go: v => { const [L, F] = v.split('|'); mutate(() => { S.cur = { lift: L, flight: F }; delete S.ret; }); },
  awedit: v => { awEdit = v; render(); },
  afreset: () => { af = { q: '', st: 'all', fl: '', sx: '', dv: '', tm: '' }; render(); },
  lcimp: () => {
    if (!lcData || !lcData.ls.length) { impMsg = 'Scegli prima il file CSV.'; render(); return; }
    const replace = lcRep == null ? !S.lifters.length : lcRep, ls = lcData.ls.map(l => JSON.parse(JSON.stringify(l)));
    mutate(() => { S.lifters = replace ? ls : S.lifters.concat(ls); });
    impMsg = `Importati ${ls.length} atleti${replace ? ' (sostituiti quelli di prima)' : ''}. Se serve, Annulla torna indietro.`; lcData = null; render();
  },
  awclose: () => { awEdit = null; render(); },
  pin: v => mutate(() => { S.cur.pin = v; S.clock = { run: false, end: 0, rem: 60000 }; }),
  unpin: () => mutate(() => { delete S.cur.pin; if (S.ret) { S.cur = S.ret; delete S.ret; } }),
  // richiamo fuori ordine: un atleta di un altro gruppo (anche già passato) va in pedana; dopo la decisione si torna dove si era
  callx: v => { const [id, L, F] = v.split('|'); mutate(() => { if (!S.ret) S.ret = { lift: S.cur.lift, flight: S.cur.flight }; S.cur = { lift: L, flight: F, pin: id }; S.clock = { run: false, end: 0, rem: 60000 }; }); scrollTo(0, 0); },
  // cambio chiamata: blocca i pesi su tabellone, speaker e ordine di chiamata finché il desk non ha finito
  hold: () => { if (!isOwner()) return; mutate(() => { if (S.hold) delete S.hold; else { S.hold = { t: Date.now() }; if (S.clock.run) S.clock = { run: false, end: 0, rem: remMs() }; } }); },
  retnow: () => mutate(() => { if (S.ret) { S.cur = S.ret; delete S.ret; } }),
  // esito dalla tabella: sul tentativo in pedana equivale a Valida/Nulla, altrove è una correzione
  rep: v => { const [id, L] = v.split('|'); mutate(() => { const l = findL(id); if (!l) return; const a = l[L], k = repIdx(l, L); if (k < 0) return; a[k].r = null; a[k].rep = true; delete a[k].t; const nx = a[k + 1]; if (nx && nx.auto && nx.r == null) { nx.w = null; delete nx.auto; } S.decl = (S.decl || []).filter(d => d.id !== id); }); },
  unrep: v => { const [id, L, i] = v.split('|'); mutate(() => { const x = findL(id)[L][+i]; if (x) delete x.rep; }); },
  res: v => {
    const [id, L, i, g] = v.split('|'), n = +i, good = g === '1', c = queue()[0];
    if (c && c.l.id === id && L === S.cur.lift && c.n === n && c.w != null) { decide(good); return; }
    const had = L === S.cur.lift && queue().length > 0;
    mutate(() => { const l = findL(id); if (!l) return; const a = l[L]; if (a[n].w == null) return; a[n].r = a[n].r === good ? null : good; delete a[n].auto; delete a[n].rep; if (a[n].r == null) delete a[n].t; else a[n].t = Date.now(); if (a[n].r != null && n < 2 && a[n + 1].w == null && a[n].w != null) { a[n + 1].w = a[n].r ? +a[n].w + 2.5 : +a[n].w; a[n + 1].auto = true; } if (had && a[n].r != null) autoNext(); });
  },
  add: () => { const lots = S.lifters.map(l => l.lot || 0), nl = lifter({ lot: (lots.length ? Math.max(...lots) : 0) + 1, flight: af.fl || flights().slice(-1)[0] || '1-1' }); newIds.set(nl.id, Date.now()); mutate(() => { S.lifters.unshift(nl); }); setTimeout(() => { const e = document.getElementById(`f-${nl.id}-name`); if (e) e.focus(); }, 30); },
  del: v => { if (arm !== v) { arm = v; render(); return; } arm = null; mutate(() => { S.lifters = S.lifters.filter(l => l.id !== v); }); },
  csv: () => {
    const t = $('#csv').value.trim(); if (!t) return;
    const rows = t.split(/\r?\n/).map(r => r.split(/\t|;|,(?=\S)/).map(x => x.trim()));
    if (/nome/i.test(rows[0][0])) rows.shift();
    mutate(() => { rows.forEach(r => { if (!r[0]) return; const l = lifter({ name: r[0], sex: /^f/i.test(r[1] || '') ? 'F' : 'M', div: DIVS.find(d => d.toLowerCase() === (r[2] || '').toLowerCase()) || 'Open', eq: /^e/i.test(r[3] || '') ? 'E' : 'C', bw: num(r[4]), lot: num(r[5]), flight: migFl(r[6] || 'A'), team: r[7] || '' }); const w = String(r[11] || '').trim().toUpperCase().replace(/\s*KG$/, ''); if (w === 'FC' || wcList(l).includes(w)) l.wc = w; l.S[0].w = num(r[8]); l.B[0].w = num(r[9]); l.D[0].w = num(r[10]); S.lifters.push(l); }); });
  },
  sample: () => mutate(() => { S = Object.assign(sample(S.meet.name), { upd: S.upd }); }),
  reset: () => { if (arm !== 'reset') { arm = 'reset'; render(); return; } arm = null; mutate(() => { S = blank(S.meet.name); }); },
  delmeet: async () => { if (!isBoss()) return; if (arm !== 'delmeet') { arm = 'delmeet'; render(); return; } arm = null; const { error } = await sb.from('meets').delete().eq('id', meet.id); if (!error) { meet = null; home.meets = null; nav('/'); } else setStat('Eliminazione non riuscita'); },
  exp: async (v, b) => { try { await navigator.clipboard.writeText(JSON.stringify(S)); b.textContent = 'Copiato'; } catch (e) { $('#json').value = JSON.stringify(S); b.textContent = 'Copia dal riquadro sotto'; } },
  imp: () => { try { const d = JSON.parse($('#json').value); if (!Array.isArray(d.lifters)) throw 0; mutate(() => { S = Object.assign(blank(), d); }); } catch (e) { $('#jmsg').textContent = 'Il testo non è un backup RecMeet valido.'; } },
  copy: async (v, b) => { const t0 = b.dataset.t0 || (b.dataset.t0 = b.textContent); try { await navigator.clipboard.writeText(v); b.textContent = 'Copiato'; setTimeout(() => { b.textContent = t0; }, 1500); } catch (e) { b.textContent = 'Selezionalo e copia'; } },
  newpin: async () => { if (!isBoss()) return; const p = String(Math.floor(Math.random() * 1e6)).padStart(6, '0'); const { error } = await sb.from('meet_secrets').update({ judge_pin: p }).eq('meet_id', meet.id); if (!error) { ownerPin = p; render(); } },
  vote: (v, b) => { const c = queue()[0]; if (!c || seatBusy()) return; sendVote(R.seat, { k: key(c.l, S.cur.lift, c.n), v: +v, c: b.dataset.c || null }); },
  unvote: () => sendVote(R.seat, { k: null, v: null, c: null }),
  pdoc: v => { pr.doc = v; render(); },
  cartmode: v => { pr.cart = v; render(); },
  print: () => window.print(),
  sort: v => { const [t, k] = v.split('|'), o = srt[t]; if (o.k !== k) { o.k = k; o.d = 1; } else if (o.d > 0) o.d = -1; else { o.k = ''; o.d = 1; } render(); },
  bulkaw: () => { bulkOpen = true; render(); },
  bulkclose: () => { bulkOpen = false; render(); },
  selnone: () => { selIds.clear(); bulkOpen = false; render(); },
  bulkset: v => { const [t, d, on] = v.split(':').join('|').split('|'), k = t + ':' + d; mutate(() => { for (const id of selIds) { const l = findL(id); if (!l) continue; const a = new Set(l.awx || []); if (+on) { if (!(t === 'w' && l.div === d)) a.add(k); } else a.delete(k); l.awx = [...a]; } }); },
  impopen: () => { impOpen = true; impMsg = ''; lcData = null; render(); },
  impfmt: v => { impFmt = v; lcData = null; impMsg = ''; render(); },
  impclose: () => { impOpen = null; impMsg = ''; render(); },
  // sorteggio dei cartellini: numeri da 1 al numero di atleti, mescolati a caso, uno diverso per ciascuno
  lotdraw: () => { if (arm !== 'lotdraw') { arm = 'lotdraw'; render(); return; } arm = null; const n = S.lifters.length, nums = Array.from({ length: n }, (_, i) => i + 1); for (let i = n - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [nums[i], nums[k]] = [nums[k], nums[i]]; } mutate(() => { S.lifters.forEach((l, i) => { l.lot = nums[i]; }); }); toast(`Cartellini sorteggiati: da 1 a ${n}, uno diverso per ogni atleta. Annulla li rimette come prima.`); },
  jout: () => { jLogout(R.seat); jmsg = ''; render(); },
  jkick: v => { sb.from('judge_seats').delete().eq('meet_id', meet.id).eq('seat', +v).then(() => {}, () => {}); if (!jch) return; jch.send({ type: 'broadcast', event: 'kick', payload: { seat: +v } }); toast(`Giudice ${v}: uscita forzata inviata. Il dispositivo torna alla richiesta del PIN.`); },
  cadj: v => { if (!isOwner()) return; const r = Math.max(0, remMs() + (+v) * 1000); S.clock = S.clock.run ? { run: true, end: Date.now() + r, rem: 0 } : { run: false, end: 0, rem: r }; save(); },
  clkedit: () => { clkEdit = true; render(); const i = $('#clk-in'); if (i) { i.focus(); i.select(); } },
  bstart: () => mutate(() => { const b = brk(); const r = b.rem || 600000; S.brk = Object.assign(b, { on: true, run: true, end: Date.now() + r, dur: r }); }),
  btoggle: () => mutate(() => { const b = brk(); S.brk = b.run ? Object.assign(b, { run: false, rem: brkMs(), end: 0 }) : Object.assign(b, { run: true, end: Date.now() + brkMs() }); }),
  bend: () => mutate(() => { const b = brk(); S.brk = Object.assign(b, { on: false, run: false, end: 0 }, b.comp ? { comp: false, label: b.lab0 || 'Pausa' } : {}); }),
  bpreset: v => mutate(() => { const b = brk(), r = +v * 60000; S.brk = b.on && b.run ? Object.assign(b, { end: Date.now() + r, dur: r }) : Object.assign(b, { rem: r, dur: r }); }),
  badj: v => mutate(() => { const b = brk(), r = Math.max(0, brkMs() + (+v) * 60000); S.brk = b.run ? Object.assign(b, { end: Date.now() + r, dur: Math.max(b.dur || 0, r) }) : Object.assign(b, { rem: r, dur: Math.max(b.dur || 0, r) }); }),
  tpreset: () => mutate(() => { S.meet.teamPts = DEF_PTS.slice(); S.meet.teamRest = 1; S.meet.teamMax = 5; }),
  pweye: (v, b) => { const i = b.parentElement.querySelector('input'); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.setAttribute('aria-pressed', String(show)); b.setAttribute('aria-label', show ? 'Nascondi password' : 'Mostra password'); b.innerHTML = show ? EYE_OFF : EYE; i.focus(); },
  pubmode: v => { if (PUB_SET[v]) mutate(() => { S.pub = v; }); },
  hometab: v => { home.tab = v; home.msg = ''; render(); },
  logout: async () => { await sb.auth.signOut(); },
  orgprint: () => { const t = document.title; document.title = (S.meet.name || 'Gara') + ' - Staff'; window.print(); document.title = t; },
  orgcol: async (v, b) => { const o = orgOf(), lines = []; orgRoles().forEach(([, rs]) => rs.forEach(([k, , n]) => { for (let i = 0; i < n; i++) lines.push((o.c || {})[`${k}|${i}|${v}`] || ''); })); while (lines.length && !lines[lines.length - 1]) lines.pop(); try { await navigator.clipboard.writeText(lines.join('\n')); toast('Nomi copiati: clicca la prima casella di un’altra sessione e incolla.'); } catch (e) { toast('Non riesco a copiare: il browser non lo permette.'); } },
  orghadd: v => { const [k, n] = v.split('|'); mutate(() => setRoleTimes(k, n, a => [...a, { id: 'h' + uid(), l: '', a: '', b: '' }])); },
  orghdel: v => { const [k, n, id] = v.split('|'); mutate(() => setRoleTimes(k, n, a => a.filter(x => x.id !== id))); },
  ttadd: v => mutate(() => { const o = orgOf(), tt = Object.assign({}, o.tt || {}); tt[v] = [...(tt[v] || []), { id: 't' + uid(), t: '', a: '', b: '' }]; S.org = Object.assign({}, o, { tt }); }),
  gdgo: v => { const g = gGet() || {}; const i = Math.max(0, Math.min(GUIDE.length - 1, +v)); g.step = i; g.min = false; g.end = false; if (gDone(GUIDE[i], g)) g.rev = i; else delete g.rev; if (GUIDE[i].tour) g.tour = 0; gSet(g); if (R.v !== GUIDE[i].v) nav(href(GUIDE[i].v)); else render(); },
  gdtour: v => { const g = gGet() || {}; const n = (g.tour || 0) + (+v); if (n >= GTOUR.length) { g.tour = 0; g.seen = Object.assign({}, g.seen, { gara: 1 }); if (g.rev === g.step) delete g.rev; if (g.redo) g.re = Object.assign({}, g.re, { [g.step]: 1 }); gSet(g); const t = document.getElementById('gd-tour'); if (t) t.remove(); render(); return; } g.tour = Math.max(0, n); gSet(g); render(); },
  gdmin: () => { const g = gGet() || { step: 0 }; g.min = !g.min; gSet(g); render(); },
  gdend: () => { const g = gGet() || {}; g.end = true; gSet(g); render(); toast('Guida chiusa. La riapri da Impostazioni.'); },
  gdstart: () => { gSet({ step: 0, redo: true, re: {}, touch: {} }); nav(href(GUIDE[0].v)); },
  pzopen: () => { pz = S.lifters.length ? (pz && !pz.empty ? pz : pzNew()) : { empty: true }; render(); },
  pzatleti: () => { pz = null; nav(href('atleti')); },
  pzsample: () => { const ls = randLifters(72); mutate(() => { S.lifters = ls; }); pz = pzNew(); render(); toast('Inseriti ' + ls.length + ' atleti di esempio generati a caso. Li togli da Impostazioni, Svuota gara.'); },
  pzreset: () => { pz = pzNew(); render(); },
  pzclose: () => { pz = null; render(); },
  pzapply: () => { if (!pz) return; const started = S.lifters.some(l => evs().some(L => (l[L] || []).some(a => a.r != null))); if (started && arm !== 'pz') { arm = 'pz'; render(); return; } pzApply(); },
  ttipf: v => mutate(() => { const o = orgOf(), tt = Object.assign({}, o.tt || {}); tt[v] = ttIPF(+v); S.org = Object.assign({}, o, { tt }); }),
  ttmv: v => { const [n, id, dd] = v.split('|'); mutate(() => { const o = orgOf(), tt = Object.assign({}, o.tt || {}), a = [...(tt[n] || [])], i = a.findIndex(e => e.id === id), j = i + +dd; if (i < 0 || j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; tt[n] = a; S.org = Object.assign({}, o, { tt }); }); },
  ttcopy: v => { ttClip = { from: +v, items: JSON.parse(JSON.stringify(ttOf(+v))) }; toast(`${sessTitle(+v)} copiata: premi “Incolla” nella sessione dove vuoi le stesse attività.`); render(); },
  ttpaste: v => { if (!ttClip) return; if (ttOf(+v).length && arm !== 'ttp' + v) { arm = 'ttp' + v; render(); return; } arm = null; mutate(() => { const o = orgOf(), tt = Object.assign({}, o.tt || {}); tt[v] = ttClip.items.map(e => Object.assign({}, e, { id: 't' + uid() })); S.org = Object.assign({}, o, { tt }); }); toast('Attività incollate: controlla gli orari della nuova sessione.'); },
  ttdel: v => { const [n, id] = v.split('|'); if (arm !== 'tt' + id) { arm = 'tt' + id; render(); return; } arm = null; mutate(() => { const o = orgOf(), tt = Object.assign({}, o.tt || {}); tt[n] = (tt[n] || []).filter(e => e.id !== id); S.org = Object.assign({}, o, { tt }); }); },
  orgdel: v => mutate(() => { const o = orgOf(); S.org = Object.assign({}, o, { x: (o.x || []).filter(x => x.k !== v), c: Object.fromEntries(Object.entries(o.c || {}).filter(([k]) => !k.startsWith(v + '|'))) }); }),
  glift: v => { const [f, x] = v.split('|'); gLift[f] = x; render(); },
  showabs: () => { af.st = af.st === 'absent' ? 'all' : 'absent'; render(); },
  newspin: async () => { if (!isBoss()) return; const p = String(Math.floor(Math.random() * 1e8)).padStart(8, '0'); const { error } = await sb.from('meet_secrets').update({ staff_pin: p }).eq('meet_id', meet.id); if (!error) { staffPin = p; toast('Nuovo PIN staff: chi è già dentro resta dentro, i nuovi devono usare questo.'); render(); } },
  staffdel: async v => { if (!isBoss()) return; if (arm !== 'sd' + v) { arm = 'sd' + v; render(); return; } arm = null; const { error } = await sb.from('meet_staff').delete().eq('meet_id', meet.id).eq('user_id', v); if (error) toast('Non riesco a togliere questa persona: ' + error.message); loadStaff(); },
  staffleave: async () => { if (!meet || !meet.staff) return; if (arm !== 'sleave') { arm = 'sleave'; render(); return; } arm = null; await sb.from('meet_staff').delete().eq('meet_id', meet.id).eq('user_id', session.user.id); if (isAnon()) await sb.auth.signOut(); meet.staff = false; unsubscribe(); jLeave(); nav('/g/' + meet.slug); },
  forgot: async () => {
    const em = ($('#em') || {}).value; if (!em) { home.msg = 'Scrivi prima la tua email.'; home.ok = false; render(); return; }
    const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + '/' });
    home.msg = error ? error.message : 'Ti abbiamo mandato una mail per scegliere una nuova password.'; home.ok = !error; render();
  },
};

/* ---------- componenti ---------- */
function plan(w) { let side = ((+w || 0) - 25) / 2; const out = []; if (side < 0) return out; for (const [p] of PLATES) { while (side >= p - 1e-9) { out.push(p); side -= p; } } return out; }
function platesSVG(w) {
  const ps = plan(w).map(p => PLATES.find(x => x[0] === p)); const sw = ps.reduce((s, p) => s + p[3] + 2, 0) + 18;
  const inner = 150, half = Math.max(320, inner + sw + 40), W = half * 2, H = 200, cy = 100; let g = '';
  const draw = dir => {
    let x = half + dir * inner; g += `<rect x="${dir > 0 ? x : x - 8}" y="${cy - 30}" width="8" height="60" rx="2" fill="#8d9096"/>`; x += dir * 8;
    for (const p of ps) { const [, col, h, t] = p; const rx = dir > 0 ? x : x - t; g += `<rect x="${rx}" y="${cy - h / 2}" width="${t}" height="${h}" rx="3" fill="${col}" stroke="rgba(0,0,0,.45)"/><rect x="${rx + 1}" y="${cy - h / 2 + 3}" width="2" height="${h - 6}" fill="rgba(255,255,255,.28)"/>`; x += dir * (t + 2); }
    const cx = dir > 0 ? x : x - 14; g += `<rect x="${cx}" y="${cy - 22}" width="14" height="44" rx="3" fill="#b9bcc1" stroke="rgba(0,0,0,.4)"/>`;
  };
  draw(1); draw(-1);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Carico: ${esc(fmt(w))} kg"><rect x="10" y="${cy - 5}" width="${W - 20}" height="10" rx="5" fill="#9a9da2"/><rect x="${half - inner + 8}" y="${cy - 6}" width="${(inner - 8) * 2}" height="12" rx="3" fill="#7a7d82"/>${g}</svg>`;
}
// dischi IPF in acciaio calibrato: diametro e spessore in mm (diametri standard IPF; spessori dei dischi Eleiko IPF)
const PDIM = { 25: [450, 24], 20: [450, 20], 15: [400, 19], 10: [325, 19], 5: [228, 20], 2.5: [190, 15], 1.25: [160, 12], 0.5: [134, 8], 0.25: [112, 7] };
const PCOL = { 25: ['#e5332a', '#fff'], 20: ['#1534b8', '#fff'], 15: ['#f2c230', '#111'], 10: ['#2e9b4f', '#fff'], 5: ['#f4f4f1', '#111'], 2.5: ['#141414', '#fff'], 1.25: ['#b9bcc1', '#111'], 0.5: ['#b9bcc1', '#111'], 0.25: ['#b9bcc1', '#111'] };
// bilanciere visto di lato, in scala: diametri reali (25 kg = 450 mm, bilanciere 29 mm, manicotto 50 mm);
// lo spessore dei dischi è ingrandito di TH volte, uguale per tutti, così i numeri si leggono
function plateSide(w, TH = 4) {
  if (w == null || +w < 25) return '';
  const ps = plan(w), H = 170, cy = H / 2, k = (H - 6) / 450;
  const r = (x, y, ww, hh, f, extra = '') => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${ww.toFixed(1)}" height="${hh.toFixed(1)}" fill="${f}" ${extra}/>`;
  let g = '', x = 0;
  g += r(0, cy - 29 * k / 2, 36, 29 * k, '#8d9096');                                    // asta 29 mm
  g += r(36, cy - 70 * k / 2, 10 * k * 1.6, 70 * k, '#6f7277', 'rx="1.5"');            // spalla del manicotto
  x = 36 + 10 * k * 1.6;
  const sleeveFrom = x;
  let gp = '';
  for (const p of ps) {
    const [d, t] = PDIM[p], [bg, fg] = PCOL[p], ph = d * k, pw = t * k * TH, y = cy - ph / 2, ch = String(p).replace('.', '•').split('');
    const fs = Math.min(pw * .74, (ph - 10) / ch.length * .92), lh = fs * .96, ty = cy - (ch.length - 1) * lh / 2;
    gp += r(x, y, pw, ph, bg, `rx="${Math.min(4, pw / 4).toFixed(1)}" stroke="${p === 2.5 ? '#8d9096' : 'rgba(255,255,255,.22)'}" stroke-width="1"`);
    gp += `<text text-anchor="middle" font-weight="800" font-size="${fs.toFixed(1)}" fill="${fg}" font-family="Inter,system-ui,sans-serif">${ch.map((c, n) => `<tspan x="${(x + pw / 2).toFixed(1)}" y="${(ty + n * lh + fs * .36).toFixed(1)}">${c}</tspan>`).join('')}</text>`;
    x += pw + 1.5;
  }
  // fermo IPF (circa 2,5 kg): diametro ~90 mm, lunghezza ~75 mm, poi la fine del manicotto
  const cw = 75 * k * 1.6, sw = 60 * k * 1.6;
  const collar = r(x, cy - 90 * k / 2, cw, 90 * k, '#5c5f64', 'rx="3"');
  x += cw;
  g += r(sleeveFrom, cy - 50 * k / 2, x + sw - sleeveFrom, 50 * k, '#a9acb1', 'rx="2"') + gp + collar;  // manicotto 50 mm sotto ai dischi
  x += sw;
  return `<svg class="pside" viewBox="0 0 ${x.toFixed(1)} ${H}" height="${H}" role="img" aria-label="Dischi per lato: ${esc(ps.map(fmt).join(', ') || 'nessuno')}">${g}</svg>`;
}
function loadText(w) { if (w == null) return 'Peso non dichiarato'; if (+w < 25) return 'Sotto il peso di bilanciere e fermi (25 kg)'; const p = plan(w), rest = Math.round((((+w) - 25) / 2 - p.reduce((a, b) => a + b, 0)) * 100) / 100; return `Per lato: ${p.length ? p.map(fmt).join(' · ') : 'nessun disco'} + fermo 2,5${rest ? ` (mancano ${fmt(rest)} kg per lato)` : ''}`; }
function lightsHTML(L, cls = '', recv) { const ls = L || [null, null, null]; return `<div class="lights ${cls} ${L ? 'on' : ''}">${ls.map((x, i) => `<span class="lt ${x ? (x.v ? 'w' : 'r') : recv && recv[i] ? 'in' : ''}">${x && !x.v && x.c ? `<i class="${esc(x.c)}"></i>` : ''}</span>`).join('')}</div>`; }
const chip = (x, cur) => `<span class="chip ${x.r === true ? 'g' : x.r === false ? 'n' : cur ? 'cur' : ''} ${x.auto && x.r == null ? 'auto' : ''}">${x.w == null ? '—' : esc(fmt(x.w))}</span>`;
function subject() { if (showOn()) { const l = findL(S.show.id); if (l) return { l, n: S.show.n, w: S.show.w, L: S.show.L }; } const c = queue()[0]; return c ? Object.assign(c, { L: S.cur.lift }) : null; }
function banner() { if (S.hold && !showOn()) return '<div class="banner hold">Cambio chiamata in corso · non caricare il bilanciere</div>'; if (!showOn()) return ''; const l = findL(S.show.id); return `<div class="banner ${S.show.good ? 'g' : 'n'}">${S.show.good ? 'Valida' : 'Nulla'} · ${esc(l ? l.name : '')} · ${esc(fmt(S.show.w))} kg</div>`; }
const backLink = () => '';

/* ---------- schermate ---------- */
/* ---------- guida alla preparazione della gara ----------
   Dopo "Crea gara" il direttore di gara viene accompagnato un passo alla volta, nell'ordine in cui si prepara una gara:
   dati, atleti, sessioni e orari, cartellini, staff, giudici, stampe, schermi, gara. Lo stato è salvato su questo dispositivo. */
const GKEY = () => 'rm-guide-' + (meet ? meet.slug : '');
const gGet = () => { try { return JSON.parse(localStorage.getItem(GKEY()) || 'null'); } catch { return null; } };
const gSet = g => { try { if (g) localStorage.setItem(GKEY(), JSON.stringify(g)); else localStorage.removeItem(GKEY()); } catch {} };
const gSessOk = () => { const ss = orgSess(); return ss.length > 0 && S.lifters.length > 0 && ss.every(n => { const i = sessInfo(n); return i.date && i.start; }); };
// staff: un ruolo è completo quando ha almeno un nome e un orario nella stessa sessione
const gStaffOk = () => { const c = orgOf().c || {}; return Object.entries(c).some(([key, v]) => { if (!v || !String(v).trim()) return false; const [k, , n] = key.split('|'); return roleTimes(k, n).some(t => timeTxt(t)); }); };
function gStaffHl() {
  const c = orgOf().c || {}, sn = e => +e.dataset.org.split('|')[2];
  // prima l'orario dei ruoli che hanno già un nome
  const named = [...document.querySelectorAll('.org-t tbody input[data-org]')].filter(e => (c[e.dataset.org] || '').trim()).sort((a, b) => sn(a) - sn(b));
  for (const e of named) { const [k, , n] = e.dataset.org.split('|'); if (!roleTimes(k, n).some(t => timeTxt(t))) { const td = document.querySelector(`td.org-tm[data-orgtm="${k}|${n}"]`); if (td) return { el: td, ph: roleTimes(k, n).length ? 'Scegli l’attività dalla timetable oppure scrivi l’ora di inizio e di fine' : 'Ora aggiungi l’orario di questo ruolo: premi + Aggiungi orario' }; } }
  const ins = [...document.querySelectorAll('.org-t tbody input[data-org]')].filter(e => !e.value.trim()).sort((a, b) => sn(a) - sn(b));
  return ins[0] ? { el: ins[0], ph: 'Scrivi qui nome e cognome della persona' } : null;
}
const GUIDE = [
  { v: 'impostazioni', t: 'Dati della gara', d: 'Scrivi la data e il luogo e scegli la specialità: powerlifting completo, solo panca o solo stacco. Il nome l’hai già scelto.', ok: () => !!(S.meet.date && S.meet.place), hl: [['#m-date', () => !!S.meet.date], ['#m-place', () => !!S.meet.place]] },
  { v: 'atleti', t: 'Atleti iscritti', d: 'Importa le nomination con il pulsante Importa (LiftingCast, OpenPowerlifting, foglio IPF o Excel) oppure aggiungi gli atleti uno a uno. Controlla sesso, categoria di peso e divisione.', ok: () => S.lifters.length > 0, hl: '[data-act=impopen], .imp-f' },
  { v: 'programma', t: 'Sessioni, gruppi e orari', d: 'Premi Proponi orari: RecMeet divide gli atleti in sessioni e gruppi e prepara la timetable con pesate e alzate. Sposta i gruppi o cambia gli orari se serve, poi premi Applica.', ok: gSessOk, hl: '[data-act=pzopen]' },
  { v: 'atleti', t: 'Sorteggio dei cartellini', d: 'Il numero di cartellino decide l’ordine di pesata e, a parità di peso, l’ordine di alzata (regolamento IPF). Premi Sorteggia cartellini: ogni atleta riceve un numero diverso.', ok: () => S.lifters.length > 0 && S.lifters.every(l => l.lot != null && l.lot !== ''), hl: '[data-act=lotdraw]' },
  { v: 'staff', t: 'Staff', d: 'Assegna le persone ai ruoli di ogni sessione e dai a ogni ruolo il suo orario (scegli un’attività della timetable o scrivi inizio e fine). Completa almeno un ruolo per andare avanti.', ok: gStaffOk, keep: true, doneTxt: 'Hai completato un ruolo con nome e orario. Puoi fare lo stesso adesso per tutti gli altri membri dello staff, oppure farlo più tardi e proseguire con la guida.', hl: gStaffHl },
  { v: 'giudici', t: 'Giudici', d: 'Scegli il PIN e manda ai tre arbitri il link della loro postazione: votano dal telefono e le luci arrivano subito su tabellone e regia.', hl: () => { const e = document.querySelector('.stf-b [data-act=copy]'); return e ? { el: e, ph: 'Copia i 3 link con il PIN e mandali ai giudici, per esempio su WhatsApp' } : null; }, ok: 'visit' },
  { v: 'stampe', t: 'Stampe', d: 'Stampa quello che serve il giorno della gara: nomination e gruppi, fogli di pesata, controllo attrezzatura, giuria e cartellini.', hl: () => { const e = document.querySelector('[data-act=print]'); return e ? { el: e, ph: 'Scegli il foglio qui sopra, controlla l’anteprima e premi Stampa / Salva PDF' } : null; }, ok: 'visit' },
  { v: 'schermi', t: 'Schermi e diretta', d: 'Apri il tabellone sul maxischermo e copia in OBS i link degli overlay per la diretta streaming.', hl: () => { const e = document.querySelector('a.ap-btn[href$="/tabellone"]'); return e ? { el: e, ph: 'Apri il tabellone sul computer del maxischermo. Per la diretta copia in OBS i link degli overlay qui sopra' } : null; }, ok: 'visit' },
  { v: 'gara', t: 'Pronti per la gara', d: 'Il giorno della gara inserisci peso corporeo e aperture dopo la pesata. Qui sotto ti mostro a cosa serve ogni pulsante della regia: leggi e premi OK per passare al successivo.', ok: 'visit', tour: true }
];
// riaperta da Impostazioni (redo): ogni passo conta come fatto solo dopo averlo rifatto in questo giro
const gDone = (st, g) => { const base = st.ok === 'visit' ? !!(g.seen || {})[st.v] : !!st.ok(); return base && (!g.redo || !!(g.re || {})[GUIDE.indexOf(st)]); };
function guidePanel() {
  if (!meet || !isBoss() || !REGIA.includes(R.v)) return '';
  const g = gGet(); if (!g || g.end) return '';
  const i = Math.max(0, Math.min(GUIDE.length - 1, g.step || 0)), st = GUIDE[i], here = R.v === st.v, done = gDone(st, g), last = i === GUIDE.length - 1;
  if (g.min) return `<button class="gd-pill noprint" data-act="gdmin" title="Riapri la guida">Guida · ${i + 1}/${GUIDE.length} · ${esc(st.t)}</button>`;
  const dots = GUIDE.map((x, j) => `<button class="gd-dot ${j === i ? 'on' : ''} ${gDone(x, g) ? 'ok' : ''}" data-act="gdgo" data-v="${j}" title="${j + 1}. ${esc(x.t)}${gDone(x, g) ? ' · fatto' : ''}" aria-label="Passo ${j + 1}: ${esc(x.t)}"></button>`).join('');
  return `<aside class="gd noprint" aria-label="Guida alla preparazione della gara"><div class="gd-h"><span>Passo ${i + 1} di ${GUIDE.length}</span><button class="gd-ic" data-act="gdmin" title="Riduci la guida" aria-label="Riduci la guida">–</button><button class="gd-ic" data-act="gdend" title="Chiudi la guida (la riapri da Impostazioni)" aria-label="Chiudi la guida">×</button></div>
  <h3>${esc(st.t)}</h3><p>${esc(st.d)}</p>${done ? `<div class="gd-done"><span class="gd-ck" aria-hidden="true"><svg viewBox="0 0 16 16" width="16" height="16"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span><div><b>Passo completato</b><span>${last ? 'La gara è pronta. Premi Fine per chiudere la guida.' : st.doneTxt ? st.doneTxt : 'Premi Avanti per continuare.'}</span></div></div>` : ''}
  ${here || done ? '' : `<button class="gd-go" data-act="gdgo" data-v="${i}">Vai a ${esc(({ impostazioni: 'Impostazioni', atleti: 'Atleti', programma: 'Timetable', staff: 'Staff', giudici: 'Giudici', stampe: 'Stampe', schermi: 'Schermi', gara: 'Gara' })[st.v])}</button>`}
  <div class="gd-dots">${dots}</div>${done && !last ? `<p class="gd-nx">Prossimo passo: <b>${esc(GUIDE[i + 1].t)}</b></p>` : ''}
  <div class="gd-f"><button data-act="gdgo" data-v="${i - 1}" ${i ? '' : 'disabled'}>Indietro</button>${last ? `<button class="primary" data-act="gdend">Fine</button>` : `<button class="primary ${done ? 'gd-next' : ''}" data-act="gdgo" data-v="${i + 1}">${done ? `Avanti <span class="gd-arr" aria-hidden="true">→</span>` : 'Salta'}</button>`}</div></aside>`;
}
// passo "Pronti per la gara": giro dei pulsanti della regia, uno alla volta (OK per il successivo, Indietro per rivederne uno)
const GTOUR = [
  ['.stage [data-act=lift]', 'Alzata', 'Squat, Panca, Stacco: l’alzata in corso. A fine gruppo RecMeet passa da solo a quella dopo; cliccala solo per correggere.'],
  ['#sel-flight', 'Gruppo in pedana', 'La sessione e il gruppo che stanno alzando. Anche questo avanza da solo nell’ordine giusto.'],
  ['.st-wk', 'Peso sul bilanciere', 'I kg da caricare e i dischi per lato: è quello che leggono i caricatori.'],
  ['.st-who', 'Atleta in pedana', 'Chi deve alzare adesso, con squadra, categoria e cartellino.'],
  ['.st-clk', 'Minuto', 'Il minuto che l’atleta ha per iniziare l’alzata. Clic sul tempo per correggerlo; ↺ 1:00 lo riporta a un minuto e lo ferma.'],
  ['[data-act=clock]', 'Avvia (barra spaziatrice)', 'Fa partire il minuto quando lo speaker chiama l’atleta. Ripremi per fermarlo.'],
  ['[data-act=good]', 'Valida (tasto G)', 'Alzata buona: luce bianca su tabellone e overlay, e propone il tentativo dopo a +2,5 kg. Serve se i giudici non votano dal telefono.'],
  ['[data-act=bad]', 'Nulla (tasto N)', 'Alzata nulla: luce rossa, e propone lo stesso peso per il tentativo dopo.'],
  ['[data-act=undo]', 'Annulla', 'Torna indietro di un passo se hai sbagliato, per esempio un esito segnato per errore. Si può premere più volte.'],
  ['[data-act=hold]', 'Cambio chiamata (tasto C)', 'Un atleta sta cambiando peso: schermi e speaker mostrano “non caricare” e il minuto si ferma. Ripremi quando il nuovo peso è scritto.'],
  ['.spk-mini', 'Frase per lo speaker', 'Cosa annunciare: peso caricato e chi è in pedana, chi si prepara e chi viene dopo.'],
  ['.ap-card.flt', 'Tabella del gruppo', 'Tutti gli atleti del gruppo: qui scrivi i pesi dei tentativi che consegnano al tavolo.'],
  ['.ap-card.flt [data-act=res].ok', '✓ Prova valida', 'Accanto a ogni tentativo: segna la prova come valida. Per l’atleta in pedana fa come Valida e accende le luci; sugli altri tentativi serve a correggere o registrare un esito a mano.'],
  ['.ap-card.flt [data-act=res].ko', '✕ Prova nulla', 'Segna la prova come nulla, come il pulsante Nulla. Se ti sei sbagliato, ricliccalo per togliere l’esito oppure usa Annulla.'],
  ['.ap-card.flt [data-act=pin], .ap-card.flt [data-act=callx]', 'Chiama', 'Porta subito quell’atleta in pedana, fuori dall’ordine di chiamata (per esempio per un errore); poi si torna all’ordine giusto.'],
  ['.ap-card.next', 'Ordine di chiamata', 'Chi alza dopo, nell’ordine del regolamento IPF: peso crescente, a parità il cartellino più basso.'],
  ['.ap-card.brk', 'Pausa', 'Scegli i minuti e premi Avvia: il conto alla rovescia compare su tabellone, overlay e speaker.']
];
function gTour(g, rev) {
  let t = document.getElementById('gd-tour');
  const i = Math.max(0, Math.min(GTOUR.length - 1, g.tour || 0)), [sel, ti, tx] = GTOUR[i], e = document.querySelector(sel);
  if (!e) { if (t) t.remove(); return; }
  e.classList.add('gd-hl');
  if (!t) { t = document.createElement('div'); t.id = 'gd-tour'; t.className = 'noprint'; t.setAttribute('role', 'dialog'); t.setAttribute('aria-label', 'Giro dei pulsanti'); document.body.appendChild(t); }
  t.innerHTML = `<div class="gt-n">${i + 1} di ${GTOUR.length}</div><b>${esc(ti)}</b><p>${esc(tx)}</p><div class="gt-f"><button data-act="gdtour" data-v="-1" ${i ? '' : 'disabled'}>Indietro</button><button class="primary" data-act="gdtour" data-v="1">${i === GTOUR.length - 1 ? 'Fine' : 'OK'}</button></div>`;
  t._el = e; if (t._i !== i) { t._i = i; const r = e.getBoundingClientRect(); if (r.top < 70 || r.bottom > innerHeight - 200) e.scrollIntoView({ block: 'center' }); }
  gTourPlace();
}
function gTourPlace() { const t = document.getElementById('gd-tour'); if (!t || !t._el) return; if (!t._el.isConnected) return; const r = t._el.getBoundingClientRect(), h = t.offsetHeight, w = t.offsetWidth;
  const below = r.bottom + 12 + h < innerHeight; t.style.top = (below ? r.bottom + 12 : Math.max(56, r.top - h - 12)) + 'px'; const L = Math.min(innerWidth - w - 10, Math.max(10, r.left)); t.style.left = L + 'px'; t.style.setProperty('--ax', Math.max(10, Math.min(w - 24, r.left + Math.min(r.width, 40) / 2 - L - 7)) + 'px'); t.classList.toggle('up', !below); }
addEventListener('scroll', gTourPlace, true); addEventListener('resize', gTourPlace);
// freccia in sovrimpressione sotto la scheda del passo successivo (fuori dalla barra, che la taglierebbe)
function gArrow(tab) {
  let a = document.getElementById('gd-arrow');
  if (!tab) { if (a) a.remove(); return; }
  if (!a) { a = document.createElement('div'); a.id = 'gd-arrow'; a.className = 'noprint'; a.setAttribute('aria-hidden', 'true'); a.innerHTML = '<svg viewBox="0 0 24 34" width="24" height="34"><path d="M12 3v28M3 12l9-9 9 9" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Vai qui</span>'; document.body.appendChild(a); }
  const place = () => { if (!tab.isConnected) return; const r = tab.getBoundingClientRect(); a.style.left = (r.left + r.width / 2) + 'px'; a.style.top = (r.bottom + 6) + 'px'; };
  place(); a._tab = tab;
}
addEventListener('resize', () => { const a = document.getElementById('gd-arrow'); if (a && a._tab) gArrow(a._tab); });
document.addEventListener('scroll', e => { const a = document.getElementById('gd-arrow'); if (a && a._tab && e.target && e.target.closest && e.target.closest('.tabs')) gArrow(a._tab); }, true);
// freccia che indica la casella da cui continuare (segue lo scorrimento della pagina)
let gPointEl = null;
function gPoint(el, txt) {
  let a = document.getElementById('gd-point');
  if (!el) { if (a) a.remove(); gPointEl = null; return; }
  if (!a) { a = document.createElement('div'); a.id = 'gd-point'; a.className = 'noprint'; a.setAttribute('aria-hidden', 'true'); document.body.appendChild(a); }
  a.textContent = txt; a._el = el; gPointPlace();
}
function gPointPlace() { const a = document.getElementById('gd-point'); if (!a || !a._el) return; if (!a._el.isConnected) { a.remove(); return; } const r = a._el.getBoundingClientRect(), hd = (document.querySelector('header.top') || {}).offsetHeight || 46;
  a.style.top = (r.bottom + 8) + 'px'; a.style.left = Math.max(8, r.left + 4) + 'px';
  const cs = getComputedStyle(document.documentElement), lim = a._el.closest('.org-t') ? (parseFloat(cs.getPropertyValue('--org-top')) || 120) + (parseFloat(cs.getPropertyValue('--org-th')) || 34) : hd;
  a.style.visibility = r.top < lim - 2 || r.bottom > innerHeight - 40 || (gPointEl && document.activeElement === gPointEl) ? 'hidden' : 'visible'; }
document.addEventListener('focusin', gPointPlace); document.addEventListener('focusout', () => setTimeout(gPointPlace, 0));
addEventListener('scroll', gPointPlace, true); addEventListener('resize', gPointPlace);
function guideAfter() {
  const g = gGet(); if (!g || g.end || !meet || !isBoss() || !REGIA.includes(R.v)) { gArrow(null); gPoint(null); const t = document.getElementById('gd-tour'); if (t) t.remove(); return; }
  const st = GUIDE[g.step || 0]; if (!st) { gArrow(null); return; }
  // la guida segue la schermata in cui vai: se apri una scheda di un altro passo, la guida passa a quel passo
  // (il primo ancora da finire su quella scheda, altrimenti il primo)
  if (R.v !== st.v && !g.min) { const js = GUIDE.map((x, j) => x.v === R.v ? j : -1).filter(j => j >= 0); if (js.length) { const j = js.find(j => !gDone(GUIDE[j], g)); if (j != null && j !== g.step) { g.step = j; gSet(g); setTimeout(render, 0); return; } } }
  document.querySelectorAll('.gd-hl,.gd-tab').forEach(e => e.classList.remove('gd-hl', 'gd-tab')); gPoint(null); const gt0 = document.getElementById('gd-tour'); if (gt0 && !(R.v === 'gara')) gt0.remove();
  // passo finito: una freccia indica la scheda del passo successivo (oltre al pulsante Avanti della guida)
  const nx = GUIDE[(g.step || 0) + 1];
  gArrow(null);
  if (st.tour) { const tt = document.getElementById('gd-tour'); if (g.min || R.v !== st.v || (gDone(st, g) && g.rev !== g.step)) { if (tt) tt.remove(); return; } gTour(g); return; }
  if (g.min || R.v !== st.v || !st.hl) return;
  // frecce e riquadro rosso finché il passo non è fatto; spariscono quando lo fai e tornano se ci ritorni con la guida
  // (Indietro o i trattini), così puoi ripercorrere la procedura
  const done = gDone(st, g), rev = g.rev === g.step; if (done && !rev) return;
  let e = null, ph = null;
  const idx = g.step || 0, tch = g.touch || {}; let itSel = null;
  if (typeof st.hl === 'function') { const hr = st.hl(); if (hr) { e = hr.el; ph = hr.ph; } else if (g.redo && st.ok()) { g.re = Object.assign({}, g.re, { [idx]: 1 }); gSet(g); setTimeout(render, 0); return; } }
  else if (Array.isArray(st.hl)) { const it = g.redo ? (st.hl.find(([sl, ok]) => !ok() || !tch[sl]) || null) : (st.hl.find(([, ok]) => !ok()) || (rev ? st.hl[0] : null)); itSel = it && it[0]; e = itSel && document.querySelector(itSel); }
  else e = document.querySelector(st.hl);
  if (!e) return;
  const box = e.closest('td') || e; box.classList.add('gd-hl'); if (ph) { gPoint(box, ph); gPointEl = e.tagName === 'INPUT' ? e : null; }
  // quando usi il pulsante indicato: nei passi "da vedere" il passo diventa fatto; in ripasso le frecce si nascondono
  const ev = e.tagName === 'INPUT' && g.redo ? 'blur' : e.tagName === 'SELECT' || e.tagName === 'INPUT' ? 'change' : 'click';
  e.addEventListener(ev, () => { const g2 = gGet() || {}; if (st.ok === 'visit') g2.seen = Object.assign({}, g2.seen, { [st.v]: 1 }); if (g2.rev === g2.step) delete g2.rev;
    if (g2.redo) { if (itSel) { g2.touch = Object.assign({}, g2.touch, { [itSel]: 1 }); if (st.hl.every(([sl]) => g2.touch[sl])) g2.re = Object.assign({}, g2.re, { [idx]: 1 }); } else g2.re = Object.assign({}, g2.re, { [idx]: 1 }); }
    gSet(g2); setTimeout(render, 50); }, { once: true });
}
function topbar(tabs) {
  return `<header class="top"><a class="brand" href="/" aria-label="RecMeet, pagina iniziale">${LOGO}</a>${tabs || '<span style="flex:1"></span>'}${meet ? `<span id="stat" class="stat ${statOk ? 'ok' : ''}" title="${esc(stat)}"><span class="stat-t">${esc(stat)}</span></span>` : ''}${session && !(isAnon() && !(meet && meet.staff)) ? `<span class="user"><span class="user-em" title="${esc(isAnon() ? 'Staff' : session.user.email)}">${isAnon() ? 'Staff' : esc(session.user.email) + (meet && meet.staff ? ' · staff' : '')}</span>${meet && isBoss() ? `<a class="top-back" href="/" title="Torna all’elenco delle tue gare per aprirne un’altra"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>Le mie gare</a>` : ''}<button data-act="logout">Esci</button></span>` : ''}</header>`;
}
function shell(inner) {
  const T = [['gara', 'Gara'], ['atleti', 'Atleti'], ['classifiche', 'Classifiche'], ['schermi', 'Schermi'], ['giudici', 'Giudici'], ['stampe', 'Stampe'], ['programma', 'Timetable'], ['staff', 'Staff'], ['impostazioni', 'Impostazioni']];
  return topbar(`<nav class="tabs scroll" aria-label="Sezioni">${T.map(([h, t]) => `<a href="${href(h)}" class="${R.v === h ? 'on' : ''}">${t}</a>`).join('')}</nav>`) + `<main class="wrap">${privWarn()}${inner}</main>${guidePanel()}`;
}
const privWarn = () => isOwner() && meet && !privOK ? '<div class="warnbar">Per tenere privati data di nascita, tessera, spunte e note serve l’aggiornamento del database: esegui <b>supabase/aggiornamento-2026-11-30-privacy-pin.sql</b> in Supabase → SQL Editor, poi ricarica la pagina.</div>' : '';
const emptyMeet = () => `<div class="card empty"><h2>Nessun atleta in gara</h2><p class="note">Aggiungi gli atleti o carica gli atleti di esempio per provare tutte le schermate.</p><div class="row" style="justify-content:center"><button class="primary" data-act="sample">Carica atleti di esempio</button><a href="${href('atleti')}"><button>Inserisci atleti</button></a></div></div>`;

function vHome() {
  const msg = home.msg ? `<p class="msg ${home.ok ? 'ok' : ''}">${esc(home.msg)}</p>` : '';
  const pw = (id, ac) => `<span class="pw"><input id="${id}" type="password" autocomplete="${ac}" minlength="8" required><button type="button" class="eye" data-act="pweye" aria-label="Mostra password" aria-pressed="false">${EYE}</button></span>`;
  const logo = '<picture><source srcset="/recmeet-logo.png" media="(prefers-color-scheme: dark)"><img class="auth-logo" src="/recmeet-logo-dark.png" alt="RecMeet" width="453" height="96"></picture>';
  if (home.recovery) return `<main class="auth-page">${logo}<form class="auth" id="f-newpass"><label>Nuova password${pw('np', 'new-password')}</label><button class="primary">Salva password</button>${msg}</form></main>`;
  if (!session || isAnon()) {
    const login = home.tab === 'login';
    return `<main class="auth-page">${logo}<form class="auth" id="f-auth">
    <label>Email<input id="em" type="email" autocomplete="email" required></label><label>Password${pw('pw', login ? 'current-password' : 'new-password')}</label>
    <button class="primary" ${home.busy ? 'disabled' : ''}>${login ? 'Accedi' : 'Crea account'}</button>${msg}
    <div class="alt">${login ? '<button type="button" class="link" data-act="forgot">Password dimenticata?</button><span>Non hai un account? <button type="button" class="link" data-act="hometab" data-v="signup">Registrati</button></span>' : '<span>Hai già un account? <button type="button" class="link" data-act="hometab" data-v="login">Torna all’accesso</button></span>'}</div></form></main>`;
  }
  const loadingM = home.meets == null; if (loadingM) loadMeets();
  const ms = home.meets || [];
  return topbar() + `<main class="home"><h1>Le tue gare</h1>
  <section class="card">${loadingM ? '<p class="note">Caricamento…</p>' : ms.length ? `<ul class="mlist">${ms.map(m => `<li><a href="/g/${esc(m.slug)}">${esc(m.state && m.state.meet && m.state.meet.name || m.slug)}<small>/g/${esc(m.slug)}${m.state && m.state.meet && m.state.meet.date ? ' · ' + esc(m.state.meet.date) : ''}</small></a><a href="/g/${esc(m.slug)}"><button>Apri regia</button></a></li>`).join('')}</ul>` : '<p class="note">Non hai ancora creato gare.</p>'}</section>
  <form class="card auth newmeet" id="f-new"><h3>Nuova gara</h3><p class="note">Dai un nome alla gara: data, luogo e atleti li inserisci dopo, nella regia.</p><label>Nome della gara<input id="mn" required maxlength="80" placeholder="Inserisci qui il nome della gara"></label><label class="chk"><input id="ms" type="checkbox"> Inserisci atleti di esempio <span class="info-i" tabindex="0" role="img" aria-label="Informazioni" title="Riempie la gara di atleti finti, con categorie, gruppi e aperture, per provare tutte le schermate (gara, tabellone, overlay, giudici, classifiche) senza dati veri. Per una gara vera lascialo vuoto: gli atleti finti si tolgono da Impostazioni, Svuota gara.">i</span></label><button class="primary" ${home.busy ? 'disabled' : ''}>Crea gara</button>${home.msg ? `<p class="msg ${home.ok ? 'ok' : ''}">${esc(home.msg)}</p>` : ''}</form></main>`;
}
async function loadMeets() {
  home.meets = [];
  const { data, error } = await sb.from('meets').select('slug,state,updated_at').eq('owner', session.user.id).order('updated_at', { ascending: false });
  home.meets = error ? [] : data; if (error) { home.msg = error.message; home.ok = false; }
  if (R.home) render();
}

function clockCtl() {
  const r = remMs();
  return `<div class="clockbox">${clkEdit ? `<input id="clk-in" class="clock-in" data-clkset="a" value="${clk(r)}" aria-label="Imposta l’orologio (m:ss)">` : `<button class="clock ${r <= 10000 && S.clock.run ? 'low' : ''}" data-clock data-act="clkedit" title="Clicca per scrivere un tempo diverso (m:ss)">${clk(r)}</button>`}</div>`;
}
const declCol = f => `hsl(${Math.round(120 * Math.max(0, Math.min(1, f)))} 72% 44%)`;
function declPanel() {
  const ds = (S.decl || []).map(d => ({ d, l: findL(d.id) })).filter(x => x.l && x.l[x.d.L] && x.l[x.d.L][x.d.n] && x.l[x.d.L][x.d.n].auto);
  if (!ds.length) return '';
  return `<section class="ap-card decl"><div class="decl-h">Cartellini da consegnare</div><ul>${ds.map(({ d, l }) => { const r = Math.max(0, d.end - Date.now()), f = r / DECL_MS; return `<li><span><b>${esc(l.name)}</b><small>${LN[d.L]} ${d.n + 1}</small></span><i data-decl="${d.end}" class="${r <= 15000 ? 'low' : ''}">${clk(r)}</i><div class="dbar"><span data-declbar="${d.end}" style="width:${(f * 100).toFixed(1)}%;background:${declCol(f)}"></span></div></li>`; }).join('')}</ul></section>`;
}
function brkPanel() {
  const b = brk();
  return `<section class="ap-card brk ${b.on ? 'on' : ''}"><div class="brk-row"><h3>Pausa</h3>
  <input id="brk-label" data-brk="label" value="${esc(b.label)}" list="brk-labels" aria-label="Nome della pausa"><datalist id="brk-labels">${BRK_LABELS.map(x => `<option value="${x}">`).join('')}</datalist>
  ${b.on ? `<span class="brk-time" data-brk-clock>${clkL(brkMs())}</span>` : `<input id="brk-dur" class="brk-time" data-clkset="b" value="${clkL(b.rem)}" aria-label="Durata (minuti o m:ss)">`}</div>
  <div class="brk-row2"><div class="chipsel">${(b.on ? [] : [5, 10, 15, 20, 30]).map(m => `<button data-act="bpreset" data-v="${m}">${m}′</button>`).join('')}${b.on ? '<button data-act="badj" data-v="-1">−1′</button><button data-act="badj" data-v="1">+1′</button>' : ''}</div>
  ${b.on ? `<button class="ap-btn sm" data-act="btoggle">${b.run ? 'Ferma' : 'Riprendi'}</button><button class="ap-btn sm red" data-act="bend">Termina</button>` : '<button class="ap-btn sm blue" data-act="bstart">Avvia</button>'}</div></section>`;
}
// classifica live della categoria dell'atleta in pedana, per la regia
function liveSide(s) {
  if (!s || unranked(s.l)) return '';
  const all = liveRank(catKey(s.l));
  return `<section class="ap-card live-c"><div class="ap-card-h"><h3>Classifica live</h3><span class="note">${esc(wclass(s.l))} · ${esc(s.l.div)}${s.l.eq === 'E' ? ' · EQ' : ''}</span></div><ol>${all.slice(0, 12).map(r => `<li class="${r.l.id === s.l.id ? 'me' : ''} ${r.out || !r.sub ? 'dim' : ''}"><span>${r.out ? '—' : r.sub ? all.indexOf(r) + 1 : ''}</span><span>${esc(r.l.name)}</span><b>${r.out ? '0' : r.sub ? esc(fmt(r.sub)) : r.call != null ? esc(fmt(r.call)) : '—'}</b></li>`).join('')}</ol></section>`;
}
// tabella di un gruppo per un'alzata, con i tentativi modificabili (cartellini del desk);
// "live" = è il blocco in pedana: c'è chi è in pedana e il pulsante Chiama
function fltTable(F, L, live, head) {
  const q = queue(L, F), c = live ? q[0] : null;
  const qi = new Map(q.map((x, i) => [x.l.id, i]));
  // ordine di chiamata IPF letto dal basso: in fondo chi entra per primo (carico più basso), in alto i carichi più alti; chi ha finito l'alzata sta in cima
  const rows = S.lifters.filter(l => (l.flight || '1-1') === F && !l.absent).sort((a, b) => (qi.has(b.id) ? qi.get(b.id) : 1e6 + (b.lot ?? 999)) - (qi.has(a.id) ? qi.get(a.id) : 1e6 + (a.lot ?? 999)));
  const NA = attN(rows, L), AM = absMap();
  const attCell = (l, x, i) => { if (!x) return '<td></td>'; const prev = i ? l[L][i - 1] : null; const warn = i < 3 && prev && prev.r === true && x.w != null && prev.w != null && +x.w < +prev.w + 2.5; return `<td><span class="att ${x.r === true ? 'g' : x.r === false ? 'n' : ''} ${x.auto && x.r == null ? 'a' : ''} ${warn ? 'warn' : ''} ${x.rep ? 'rep' : ''} ${x.ch && x.ch > chgMax(L, i) ? 'warn' : ''}" title="${warn ? 'Dopo un’alzata valida il peso deve crescere di almeno 2,5 kg' : x.rep ? 'Da ripetere a fine giro' : chgMax(L, i) && x.ch ? `Cambi usati: ${x.ch} di ${chgMax(L, i)}` : ''}" data-rep="${x.rep ? 1 : ''}"><input id="a-${l.id}-${L}-${i}" data-w="${l.id}|${L}|${i}" value="${esc(x.w ?? '')}" inputmode="decimal" aria-label="${esc(l.name)} ${LN[L]} ${i + 1}"><button class="ok ${x.r === true ? 'on' : ''}" data-act="res" data-v="${l.id}|${L}|${i}|1" aria-label="Valida" title="Segna ${LN[L]} ${i + 1} come valida">✓</button><button class="ko ${x.r === false ? 'on' : ''}" data-act="res" data-v="${l.id}|${L}|${i}|0" aria-label="Nulla" title="Segna ${LN[L]} ${i + 1} come nulla">✕</button></span></td>`; };
  const pedCell = l => { const cur = c && c.l.id === l.id, k = repIdx(l, L); const rb = !cur && k >= 0 ? `<button class="callb repb" data-act="rep" data-v="${l.id}|${L}" title="Rifai ${LN[L]} ${k + 1} di ${esc(l.name)} a fine giro, allo stesso peso: per un errore di carico, degli assistenti o dell’attrezzatura (regolamento IPF 6.3). L’esito di prima viene tolto.">↻</button>` : ''; return (cur ? '<span class="callb on">In pedana</span>' : !live && qi.has(l.id) ? `<button class="callb" data-act="callx" data-v="${l.id}|${L}|${esc(F)}" title="Richiama ${esc(l.name)} in pedana fuori ordine: dopo la decisione si torna al gruppo di prima" aria-label="Richiama ${esc(l.name)} in pedana">Chiama</button>` : live && qi.has(l.id) ? `<button class="callb" data-act="pin" data-v="${l.id}" title="Porta ${esc(l.name)} in pedana adesso, prima dell’ordine di chiamata" aria-label="Chiama ${esc(l.name)} in pedana">Chiama</button>` : '') + rb; };
  return `<section class="ap-card flt"><div class="ap-card-h">${head || `<h3>${esc(flLabel(F))} · ${LN[L]}</h3>`}</div><div class="scroll"><table class="ft grid" style="min-width:${46 + 108 + 140 + 96 + 56 + NA * 92 + evs().length * 66 + 62 + 80 + 72}px"><colgroup><col style="width:46px"><col style="width:108px"><col><col style="width:96px"><col style="width:56px">${Array.from({ length: NA }, () => '<col style="width:92px">').join('')}${evs().map(() => '<col style="width:66px">').join('')}<col style="width:62px"><col style="width:80px"><col style="width:72px"></colgroup><thead><tr><th class="n" title="Numero di cartellino">Cart.</th><th class="pcol">Pedana</th><th>Atleta</th><th title="Categoria di peso e divisione">Categoria</th><th class="n" title="Peso corporeo">BW</th>${Array.from({ length: NA }, (_, i) => `<th>${LN[L]} ${i + 1}</th>`).join('')}${evs().map(x => `<th class="n" title="Miglior ${LN[x].toLowerCase()} valido">Best ${LN[x].slice(0, 2).toUpperCase()}</th>`).join('')}<th class="n">Totale</th><th class="n">IPF Points</th><th class="n" title="Posizione nella classifica assoluta della sua divisione (Open, Junior, Master…), per IPF Points">Assoluto</th></tr></thead><tbody>${rows.map(l => `<tr data-id="${l.id}" class="${c && c.l.id === l.id ? 'cur' : ''} ${qi.has(l.id) ? '' : 'fin'}"><td class="n">${esc(l.lot ?? '—')}</td><td class="pcol">${pedCell(l)}</td><td class="nmc">${esc(l.name || 'Senza nome')}</td><td title="${esc(cat(l))}">${esc(catS(l))}</td><td class="n">${esc(fmt(l.bw))}</td>${Array.from({ length: NA }, (_, i) => attCell(l, l[L][i], i)).join('')}${evs().map(x => `<td class="n">${best(l, x) ? esc(fmt(best(l, x))) : '—'}</td>`).join('')}<td class="n"><b>${total(l) ? esc(fmt(total(l))) : '—'}</b></td><td class="n">${gl(l) ? gl(l).toFixed(2) : '—'}</td><td class="n">${AM.has(l.id) ? AM.get(l.id) + '°' : '—'}</td></tr>`).join('')}</tbody></table></div></section>`;
}
let gLift = {};
function vGara() {
  if (!S.lifters.length) return shell(emptyMeet());
  const L = S.cur.lift, F = S.cur.flight, q = queue(), c = q[0], b = brk();
  // le tre righe dello speaker: chi è in pedana, chi si prepara, chi viene dopo
  const spk = c && !b.on ? `<div class="spk-mini" aria-label="Annunci per lo speaker"><b>${c.w == null ? 'Peso da dichiarare' : `Bilanciere caricato a ${esc(fmt(c.w))} kg`}, in pedana ${esc(c.l.name)}</b>${q[1] ? `<span> · Si prepari ${esc(q[1].l.name)}</span>` : ''}${q[2] ? `<span> · A seguire ${esc(q[2].l.name)}</span>` : ''}</div>` : '';
  const bs = blocks(), bi = (x, y) => bs.findIndex(([a, b]) => a === x && b === y), early = nextBlock();
  const earlyH = early && bi(early[0], early[1]) < bi(L, F) ? `<div class="early"><span>${esc(LN[early[0]])} · ${esc(flLabel(early[1]))} ha ancora prove da fare</span><button data-act="go" data-v="${early[0]}|${esc(early[1])}">Vai a quel gruppo</button></div>` : '';
  const top = `${banner()}${earlyH}<div class="st-top"><div class="seg" role="group" aria-label="Alzata">${evs().map(x => `<button data-act="lift" data-v="${x}" class="${x === L ? 'on' : ''}" title="Passa allo ${LN[x].toLowerCase()}">${LN[x]}</button>`).join('')}</div><select id="sel-flight" aria-label="Gruppo">${[...new Set([...flights(), F])].map(f => `<option ${f === F ? 'selected' : ''} value="${esc(f)}">${esc(flLabel(f))}</option>`).join('')}</select>${b.on ? `<span class="pill live">${esc(b.label)} · <span data-brk-clock>${clkL(brkMs())}</span></span>` : ''}${S.ret ? `<span class="pill man">Richiamo fuori ordine · poi si torna a ${LN[S.ret.lift]} · ${esc(flLabel(S.ret.flight))} <button data-act="retnow">Torna ora</button></span>` : S.cur.pin && c && c.l.id === S.cur.pin ? '<span class="pill man">In pedana scelto a mano <button data-act="unpin">Ripristina ordine</button></span>' : ''}</div>`;
  let body;
  if (c) {
    const a = c.l[L], k = key(c.l, L, c.n), recv = [1, 2, 3].map(i => !!(V[i] && V[i].k === k));
    body = `<div class="st-grid"><div class="st-wk"><div class="st-who"><div class="nm">${esc(c.l.name || 'Senza nome')}</div><div class="meta">${esc(c.l.team)}${c.l.team ? ' · ' : ''}${esc(catS(c.l))} · Cartellino ${esc(c.l.lot ?? '—')}${rackTxt(c.l, L) ? ' · ' + esc(rackTxt(c.l, L)) : ''}${awardsOf(c.l).length > 1 ? '<br>Premiazioni: ' + esc(awardsOf(c.l).map(a => awardLabel(a, c.l)).join(' · ')) : ''}</div><div class="chips">${a.map((x, i) => chip(x, i === c.n)).join('')}</div></div>
    <div class="kg"><b>${esc(fmt(c.w))}</b><small>kg</small><span>${LN[L]} ${c.n + 1}${c.auto ? ' · da confermare' : ''}</span></div></div>
    <div class="barfig" title="${esc(loadText(c.w))}">${plateSide(c.w) || `<p class="load">${esc(loadText(c.w))}</p>`}</div>
    <div class="st-clk">${clockCtl()}<button class="clk-reset" data-act="creset" title="Riporta il timer a 1:00 e lo ferma">↺ 1:00</button></div>
    <div class="ctl"><div class="lightrow" title="Luci dei giudici. Il bordo giallo vuol dire che quel giudice ha già votato; i colori si accendono quando hanno votato tutti e tre.">${lightsHTML(showOn() ? S.show.lights : null, '', recv)}</div>
    <div class="btns"><button class="b-good" data-act="good" title="Alzata valida: accende la luce bianca su tabellone e overlay e propone il tentativo successivo a +2,5 kg. Tasto G">Valida<kbd>G</kbd></button><button class="b-bad" data-act="bad" title="Alzata nulla: accende la luce rossa e propone lo stesso peso per il tentativo successivo. Tasto N">Nulla<kbd>N</kbd></button><button class="b-clock ${S.clock.run ? 'run' : ''}" data-act="clock" title="${S.clock.run ? 'Ferma il minuto: lo riprendi da dove si è fermato. Barra spaziatrice' : 'Fa partire il minuto che l’atleta ha per iniziare l’alzata, dopo la chiamata in pedana. Barra spaziatrice'}">${S.clock.run ? 'Ferma' : 'Avvia'}<kbd>Spazio</kbd></button><button class="b-undo" data-act="undo" ${hist.length ? '' : 'disabled'} title="Torna indietro di un passo: annulla l’ultima cosa fatta in regia, per esempio un esito segnato per sbaglio. Si può premere più volte">${UNDO_IC}Annulla</button><button class="b-hold ${S.hold ? 'on' : ''}" data-act="hold" title="${S.hold ? 'Fine del cambio: tabellone, speaker e ordine di chiamata tornano a mostrare i pesi. Tasto C' : 'Un atleta sta cambiando peso: tabellone, speaker e ordine di chiamata mostrano “Cambio chiamata, non caricare” e il minuto si ferma. Ripremi quando hai inserito il nuovo peso. Tasto C'}">${S.hold ? 'Fine cambio' : 'Cambio chiamata'}<kbd>C</kbd></button></div></div>${spk}</div>`;
  } else {
    const nb = nextBlock();
    body = `<div class="done"><h2>${LN[L]} · ${esc(flLabel(F))} completato</h2>${nb ? `<button data-act="go" data-v="${nb[0]}|${esc(nb[1])}">Vai a ${LN[nb[0]]} · ${esc(flLabel(nb[1]))}</button>` : `<p>Gara conclusa. Le classifiche sono definitive.</p><a href="${href('classifiche')}"><button>Vedi classifiche</button></a>`}<button class="ghost" data-act="undo" ${hist.length ? '' : 'disabled'}>${UNDO_IC}Annulla ultima azione</button></div>`;
  }
  const order = `<section class="ap-card next"><div class="ap-card-h"><h3>Ordine di chiamata</h3><span class="note">${q.length} in attesa</span></div>${q.length ? `<ol>${q.slice(0, 8).map((x, i) => `<li><span class="onum">${i + 1}</span><span>${esc(x.l.name || 'Senza nome')}<small>${x.n + 1}° tentativo${x.rep ? ' · ripete' : ''} · cartellino ${esc(x.l.lot ?? '—')}</small></span><b class="${x.auto ? 'prop' : ''}" ${x.auto ? 'title="Peso proposto in automatico, da confermare con il cartellino"' : ''}>${esc(fmt(x.w))}</b></li>`).join('')}</ol>` : '<p class="note">Nessun tentativo in attesa in questo flight.</p>'}</section>`;
  const tbl = fltTable(F, L, true);
  // gli altri gruppi della stessa sessione: il desk riceve i cartellini anche per loro
  const sess = flParts(F)[0], BL = blocks(), cbi = BL.findIndex(([x, y]) => x === L && y === F);
  // in ordine di gara: prima i gruppi che vengono dopo quello in pedana, in fondo quelli che hanno già finito
  const nextIdx = f => { const k = BL.findIndex(([x, y]) => y === f && queue(x, f).length); return k < 0 ? 1e6 : k < cbi ? 5e5 + k : k; };
  const others = flights().filter(f => f !== F && flParts(f)[0] === sess).sort((a, b) => nextIdx(a) - nextIdx(b));
  const more = others.map(f => { const nbk = BL.find(([x, y]) => y === f && queue(x, f).length), gl = gLift[f] && evs().includes(gLift[f]) ? gLift[f] : (nbk ? nbk[0] : evs()[evs().length - 1]); const done = !nbk; return fltTable(f, gl, false, `<h3>${esc(flLabel(f))} · ${LN[gl]}</h3><span class="note">${done ? 'Ha finito la gara' : BL.indexOf(nbk) > cbi ? 'Viene dopo' : ''}</span><div class="seg sm" role="group" aria-label="Alzata del ${esc(flLabel(f))}">${evs().map(x => `<button data-act="glift" data-v="${esc(f)}|${x}" class="${x === gl ? 'on' : ''}">${LN[x]}</button>`).join('')}</div>`); }).join('');
  const moreH = more;
  return shell(`<div class="gara2"><div class="gmain"><section class="stage">${top}${body}</section>${tbl}${moreH}</div><aside class="side">${order}${brkPanel()}${declPanel()}</aside></div>`);
}
// selezione di più atleti nella tabella Atleti e assegnazione rapida delle premiazioni
const UNDO_IC = '<svg class="ic-undo" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M5.2 3.2 1.8 6.6l3.4 3.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M2.4 6.6h6.8a4.2 4.2 0 0 1 0 8.4H6.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const selIds = new Set();
let bulkOpen = false;
function selBar() {
  const n = [...selIds].filter(id => findL(id)).length; if (!n) return '';
  return `<div class="selbar" role="region" aria-label="Atleti selezionati"><button data-act="selnone" class="sb-x" title="Togli la selezione">Deseleziona</button><button class="primary" data-act="bulkaw">Assegna premiazioni</button><b>${n} ${n === 1 ? 'atleta selezionato' : 'atleti selezionati'}</b></div>`;
}
function bulkModal() {
  if (!bulkOpen) return '';
  const ls = [...selIds].map(findL).filter(Boolean); if (!ls.length) return '';
  const noWc = ls.filter(unranked).length;
  const row = k => { const [t, d] = k.split(':'), base = t === 'w' ? ls.filter(l => l.div === d).length : 0, has = ls.filter(l => (l.awx || []).includes(k) || (t === 'w' && l.div === d)).length;
    return `<div class="bko"><span><b>${t === 'w' ? `${esc(d)} · categoria di peso` : `Assoluta ${esc(d)}`}</b><small>${t === 'w' ? 'Classifica per totale nella propria categoria di peso' : 'Classifica per IPF Points, tutti i pesi'} · ce l’hanno ${has} su ${ls.length}${base ? ` (${base} come categoria di iscrizione)` : ''}</small></span><button class="ap-btn sm" data-act="bulkset" data-v="${k}|1" ${has === ls.length ? 'disabled' : ''}>Aggiungi a tutti</button><button class="ap-btn sm" data-act="bulkset" data-v="${k}|0" ${has - base === 0 ? 'disabled' : ''}>Togli a tutti</button></div>`; };
  return `<div class="modal" role="dialog" aria-modal="true" aria-label="Premiazioni per gli atleti selezionati"><div class="modal-c"><div class="modal-h"><h3>Premiazioni · ${ls.length} atleti selezionati</h3></div>
  <p class="note">La categoria di iscrizione (divisione e peso) resta sempre. Qui aggiungi o togli le premiazioni in più a tutti i selezionati insieme; Annulla le ripristina.${noWc ? ` ${noWc} ${noWc === 1 ? 'atleta non ha' : 'atleti non hanno'} ancora la categoria di peso: le premiazioni valgono da quando la sceglierai.` : ''}</p>
  <h4>Categoria di peso in un’altra divisione</h4>${DIVS.map(d => row('w:' + d)).join('')}
  <h4>Assolute</h4>${DIVS.map(d => row('a:' + d)).join('')}
  <div class="modal-f"><button class="ap-btn sm blue" data-act="bulkclose">OK</button></div></div></div>`;
}
function awModal() {
  const l = awEdit && findL(awEdit); if (!l) return '';
  const has = k => (l.awx || []).includes(k);
  const row = (k, t, d, dis) => `<label class="awo ${dis ? 'dis' : ''}"><input type="checkbox" data-aw="${l.id}|${k}" ${dis || has(k) ? 'checked' : ''} ${dis ? 'disabled' : ''}><span><b>${esc(t)}</b><small>${esc(d)}</small></span></label>`;
  const body = unranked(l) ? `<p class="note">${l.wc === 'FC' ? 'L’atleta è fuori classifica: non entra in nessuna premiazione.' : 'Scegli prima la categoria di peso dell’atleta.'}</p>` :
    `<h4>Categoria di peso ${esc(l.wc)} kg · classifica per totale</h4>${DIVS.map(d => row('w:' + d, `${d} ${l.wc}`, d === l.div ? 'Categoria di iscrizione' : 'Anche in questa divisione', d === l.div)).join('')}
    <h4>Assolute · classifica per IPF Points</h4>${DIVS.map(d => row('a:' + d, `Assoluta ${d}`, `${sexW(l.sex)} ${l.eq === 'E' ? 'Equipped' : 'Classic'}, tutti i pesi`, false)).join('')}`;
  return `<div class="modal" role="dialog" aria-modal="true" aria-label="Premiazioni di ${esc(l.name)}"><div class="modal-c ${unranked(l) ? 'sm' : ''}"><div class="modal-h"><h3>Premiazioni · ${esc(l.name || 'Senza nome')}</h3></div>${body}<div class="modal-f"><button class="ap-btn sm blue" data-act="awclose">OK</button></div></div></div>`;
}
// lettura dell'export atleti di LiftingCast
function parseCSV(t) {
  // separatore: virgola (LiftingCast), punto e virgola (Excel italiano) o tabulazione
  const first = t.split(/\r?\n/)[0].replace(/"[^"]*"/g, ''), cnt = c => first.split(c).length - 1;
  const sep = [',', ';', '\t'].sort((a, b) => cnt(b) - cnt(a))[0];
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
    else if (ch === '"') q = true;
    else if (ch === sep) { row.push(f); f = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += ch;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => String(x).trim()));
}
function lcDiv(s) {
  const t = String(s || '').toLowerCase();
  if (/sub[\s-]?junior/.test(t)) return 'Sub-Junior';
  if (/junior/.test(t)) return 'Junior';
  const m = t.match(/masters?\s*([1-4])|\bm([1-4])\b/); if (m) return 'Master ' + (m[1] || m[2]);
  if (/open|assolut|senior/.test(t)) return 'Open';
  // sigle usate nei fogli IPF e OpenPowerlifting
  const c = t.replace(/^(men|women|male|female|uomini|donne|[mf])[\s_-]+/, '').trim();
  if (/^(sj|subjr|sub)$/.test(c)) return 'Sub-Junior';
  if (/^(j|jr|jun)$/.test(c)) return 'Junior';
  const k = c.match(/^m([1-4])$|^mi{1,3}v?$/); if (k) return 'Master ' + (k[1] || ({ mi: 1, mii: 2, miii: 3, miv: 4 })[c]);
  if (/^(o|op|sr|sen)$/.test(c)) return 'Open';
  return null;
}
// "DI CESARE Michele" → "Michele Di Cesare": le parole tutte maiuscole in testa sono il cognome
function lcName(n) {
  const w = String(n || '').trim().split(/\s+/).filter(Boolean); let k = 0;
  while (k < w.length - 1 && w[k] === w[k].toUpperCase() && /[A-ZÀ-Ý]/.test(w[k])) k++;
  if (!k) return w.join(' ');
  const cap = x => x.toLowerCase().replace(/(^|[\s'’-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase());
  return [...w.slice(k), cap(w.slice(0, k).join(' '))].join(' ');
}
function decodeText(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b);
  if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(b);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('windows-1252').decode(b); }
}
function lcLoad(f) {
  lcBusy = true; impMsg = ''; render();
  f.arrayBuffer().then(buf => {
    const ls = fromLiftingCast(decodeText(buf)); if (!ls.length) throw new Error('nel file non ci sono atleti');
    lcData = { name: f.name, ls }; impMsg = '';
  }).catch(e => { lcData = null; impMsg = `Non riesco a leggere “${f.name}”: ${e.message || e}`; console.error(e); }).then(() => { lcBusy = false; openDetails.add('det-lc'); render(); });
}
document.addEventListener('dragover', e => { const z = e.target.closest && e.target.closest('#det-lc'); if (z) { e.preventDefault(); z.classList.add('drop'); } });
document.addEventListener('dragleave', e => { const z = e.target.closest && e.target.closest('#det-lc'); if (z) z.classList.remove('drop'); });
document.addEventListener('drop', e => { const z = e.target.closest && e.target.closest('#det-lc'); if (!z) return; e.preventDefault(); z.classList.remove('drop'); const f = e.dataTransfer.files[0]; if (f) lcLoad(f); });
// cognome = parole tutte maiuscole in testa ("DI CESARE Michele" → "Di Cesare")
function lcSur(n) { const w = String(n || '').trim().split(/\s+/).filter(Boolean); let k = 0; while (k < w.length - 1 && w[k] === w[k].toUpperCase() && /[A-ZÀ-Ý]/.test(w[k])) k++; return k ? lcName(n).split(' ').slice(w.length - k).join(' ') : ''; }
// lettura dei file di atleti: LiftingCast (export atleti o risultati), OpenPowerlifting (formato OPL) e foglio risultati IPF.
// Riconosce da solo la riga delle intestazioni (l'OPL ha delle righe prima) e si ferma alla parte degli arbitri del foglio IPF.
const IMP_FMT = { lc: 'LiftingCast', opl: 'OpenPowerlifting', ipf: 'IPF Standard' };
const W_ONLY = ['43', '47', '52', '57', '63', '69', '76', '84', '84+'], M_ONLY = ['53', '59', '66', '74', '83', '93', '105', '120', '120+'];
function fromLiftingCast(text) {
  const all = parseCSV(text.replace(/^﻿/, ''));
  if (!all.length) throw new Error('il file è vuoto');
  const nk = x => String(x || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
  const ALIAS = { name: ['name', 'nome', 'nomeecognome', 'atleta', 'lifter'], team: ['team', 'squadra', 'societa', 'club'], lot: ['lot', 'lotto', 'cartellino', 'lotnumber'], session: ['session', 'sessione'], flight: ['flight', 'gruppo', 'gr'], birthDate: ['birthdate', 'dob', 'datadinascita', 'nascita', 'data'], gender: ['gender', 'sex', 'sesso', 's'], rawOrEquipped: ['raworequipped', 'rawequipped', 'equipment', 'equipaggiamento'], division: ['division', 'awardsdivision', 'div', 'divisione', 'classe'], declaredAwardsWeightClass: ['declaredawardsweightclass', 'weightclass', 'weightclasskg', 'ipfwtcls', 'awardsweightclass', 'categoria', 'categoriadipeso', 'classedipeso', 'cat'], bodyWeight: ['bodyweight', 'bodyweightkg', 'bwtkg', 'bw', 'pesocorporeo', 'peso'], squatRackHeight: ['squatrackheight', 'racksquat', 'racksq'], benchRackHeight: ['benchrackheight', 'rackpanca', 'rackpa'], memberNumber: ['membernumber', 'member', 'memberid', 'tessera', 'numerotessera'],
    squat1: ['squat1', 'squat1kg', 'squat', 'primosquat'], squat2: ['squat2', 'squat2kg'], squat3: ['squat3', 'squat3kg'], bench1: ['bench1', 'bench1kg', 'bench', 'panca', 'primapanca'], bench2: ['bench2', 'bench2kg'], bench3: ['bench3', 'bench3kg'], dead1: ['dead1', 'deadlift1', 'deadlift1kg', 'deadlift', 'stacco', 'primostacco'], dead2: ['dead2', 'deadlift2', 'deadlift2kg'], dead3: ['dead3', 'deadlift3', 'deadlift3kg'], bestS: ['bestsquat', 'best3squatkg'], bestB: ['bestbench', 'best3benchkg'], bestD: ['bestdeadlift', 'best3deadliftkg'], total: ['total', 'totalkg'], place: ['place'], entryTotal: ['tot', 'totaledichiarato', 'totdichiarato', 'entrytotal', 'declaredtotal', 'totaleiscrizione', 'totaledinomination'] };
  const hi = all.slice(0, 20).findIndex(r => r.some(x => ALIAS.name.includes(nk(x))));
  if (hi < 0) throw new Error('non trovo la riga con le intestazioni (manca la colonna “Name”). Prime colonne: ' + all[0].slice(0, 6).map(x => '“' + String(x).trim() + '”').join(', '));
  const h = all[hi].map(nk), ix = k => { for (const a of ALIAS[k] || [nk(k)]) { const i = h.indexOf(a); if (i >= 0) return i; } return -1; };
  // dopo gli atleti, nel foglio IPF c'è l'elenco degli arbitri: lì mi fermo
  const end = all.findIndex((r, i) => i > hi && /^refname$/.test(nk(r[0])));
  const rows = all.slice(hi + 1, end > 0 ? end : undefined);
  // file di risultati (c'è il migliore, il totale o la posizione): i pesi positivi sono alzate valide
  // (o ci sono già il 2° e il 3° tentativo, come nel foglio risultati IPF)
  const results = ['bestS', 'bestB', 'bestD', 'total', 'place'].some(k => ix(k) >= 0) || ['squat2', 'bench2', 'dead2', 'squat3', 'bench3', 'dead3'].some(k => ix(k) >= 0 && rows.some(r => num(String(r[ix(k)] ?? '').trim())));
  const out = []; let cur = null;
  const award = (l, divTxt, wcTxt) => {
    const d = lcDiv(divTxt) || (divTxt ? null : 'Open'), w = String(wcTxt || '').trim().replace(/\s*kg$/i, '').replace(/^[-–]\s*/, '').replace(/^[mfw]\s*/i, '');
    if (!d) return;
    if (/^all$/i.test(w) || !w) { if (!l._base && !w) { l._base = true; l.div = d; return; } const k = 'a:' + d; if (!l.awx.includes(k)) l.awx.push(k); return; }
    if (!l._base || !l.wc) { l._base = true; l.div = d; l.wc = w; return; }
    if (d !== l.div) { const k = 'w:' + d; if (!l.awx.includes(k)) l.awx.push(k); }
  };
  for (const r of rows) {
    const g = k => ix(k) >= 0 ? String(r[ix(k)] ?? '').trim() : '';
    if (g('name')) {
      const sess = g('session'), fl = g('flight'), wc0 = g('declaredAwardsWeightClass').replace(/\s*kg$/i, '').replace(/^[-–]\s*/, '');
      const cg = h.indexOf('cognome'), nm = cg >= 0 && cg !== ix('name') ? g('name') + ' ' + String(r[cg] ?? '').trim() : lcName(g('name'));
      // sesso: dalla colonna, altrimenti dalla divisione o dalla categoria di peso (quelle femminili e maschili IPF sono diverse)
      const gs = g('gender') || (/(^|\b)(f|w|women|female|donne)\b/i.test(g('division')) ? 'F' : '') || (W_ONLY.includes(wc0.replace(/^[mfw]\s*/i, '')) ? 'F' : '');
      cur = lifter({ mem: g('memberNumber'), sur: cg >= 0 && cg !== ix('name') ? String(r[cg] ?? '').trim() : lcSur(g('name')), name: nm, team: g('team'), lot: num(g('lot')), flight: migFl((sess || '1') + (fl || 'A')), sex: /^(f|d|w)/i.test(gs) ? 'F' : 'M', eq: /equip|ply|multi|single/i.test(g('rawOrEquipped')) ? 'E' : 'C', bw: num(g('bodyWeight')), born: g('birthDate'), rackS: g('squatRackHeight'), rackB: g('benchRackHeight'), tot: num(g('entryTotal')) || null });
      // tentativi: il peso negativo è una nulla (-265 = 265 nullo); nei file di risultati il positivo è una valida
      const op = (L, i, v) => { const n = num(v); if (!n) return; cur[L][i].w = Math.abs(n); if (n < 0) cur[L][i].r = false; else if (results) cur[L][i].r = true; };
      [['S', 'squat'], ['B', 'bench'], ['D', 'dead']].forEach(([L, k]) => [1, 2, 3].forEach(i => op(L, i - 1, g(k + i))));
      out.push(cur);
      award(cur, g('division'), g('declaredAwardsWeightClass'));
    } else if (cur) award(cur, g('division'), g('declaredAwardsWeightClass'));
  }
  out.forEach(l => { if (!l._base) l.div = l.div || 'Open'; delete l._base; });
  return out;
}
function flSel(l, part) {
  const cur = flParts(l.flight)[part], mx = Math.max(3, cur, ...S.lifters.map(x => flParts(x.flight)[part])) + (part === 0 ? 1 : 0);
  return `<select id="f-${l.id}-fl${part}" data-fl="${l.id}|${part}" aria-label="${part ? 'Gruppo' : 'Sessione'}">${Array.from({ length: mx }, (_, i) => `<option value="${i + 1}" ${cur === i + 1 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>`;
}
const surOf = l => (l.sur || String(l.name || '').trim().split(/\s+/).slice(-1)[0] || '').toLowerCase();
const bySur = (a, b) => surOf(a).localeCompare(surOf(b), 'it') || String(a.name || '').localeCompare(String(b.name || ''), 'it');
const sessions = () => [...new Set(S.lifters.map(l => flParts(l.flight)[0]))].sort((a, b) => a - b);
// dati della sessione: nome e data si scrivono in Timetable; pesata e inizio gara si prendono da un'attività della timetable
// (scelta a mano, oppure riconosciuta: "Pesata" e la prima alzata), altrimenti restano quelli scritti a mano
const ttTxt = e => e ? [e.a, e.b].filter(Boolean).join('–') : '';
const ttFind = (n, re) => ttOf(n).find(e => re.test(e.t || ''));
const sessWeighE = n => { const o = (S.meet.sess || {})[n] || {}; return (o.weighRef && ttOf(n).find(e => e.id === o.weighRef)) || ttFind(n, /pesat/i); };
const sessStartE = n => { const o = (S.meet.sess || {})[n] || {}; return (o.startRef && ttOf(n).find(e => e.id === o.startRef)) || ttFind(n, /^(squat|panca|stacco|inizio)/i); };
const sessInfo = n => { const o = Object.assign({ name: '', date: S.meet.date || '', weigh: '', start: '' }, (S.meet.sess || {})[n] || {}), w = sessWeighE(n), st = sessStartE(n); if (w && ttTxt(w)) o.weigh = ttTxt(w); if (st && st.a) o.start = st.a; return o; };
// giorno della sessione per i titoli: "ven 30 ott · 09:00"
const sessDay = n => { const i = sessInfo(n); if (!i.date) return i.start || ''; const d = new Date(String(i.date).slice(0, 10) + 'T12:00:00'); if (isNaN(d)) return i.start || ''; return d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }) + (i.start ? ' · ' + i.start : ''); };
// titolo di colonna: "Sessione 1" e sotto "Ven 30 ott" con l'ora in un'etichetta
const sessHead = n => { const i = sessInfo(n), d = i.date ? new Date(String(i.date).slice(0, 10) + 'T12:00:00') : null, ds = d && !isNaN(d) ? d.toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/^./, c => c.toUpperCase()) : '';
  return `<span class="sh-l"><b class="sh-n">Sessione ${n}</b>${i.start ? `<i class="sh-t">${esc(i.start)}</i>` : ''}</span>`; };
const sessTitle = n => { const i = sessInfo(n); return `Sessione ${n}${i.name ? ' · ' + i.name : ''}`; };
const dIt = v => { if (!v) return ''; const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(v); };
// età alla data della gara, dalla data di nascita (gg/mm/aaaa o aaaa-mm-gg)
function ageOf(l) {
  const v = String(l.born || '').trim(); if (!v) return l.age ?? ''; let m = v.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/), d;
  if (m) d = new Date(+m[3], +m[2] - 1, +m[1]); else if ((m = v.match(/^(\d{4})-(\d{2})-(\d{2})/))) d = new Date(+m[1], +m[2] - 1, +m[3]); else return '';
  const ref = S.meet.date ? new Date(S.meet.date) : new Date(); let a = ref.getFullYear() - d.getFullYear();
  if (ref.getMonth() < d.getMonth() || (ref.getMonth() === d.getMonth() && ref.getDate() < d.getDate())) a--;
  return a >= 0 && a < 120 ? a : '';
}
let cf = { sess: '', q: '' };
/* ---------- ordinamento delle tabelle cliccando sui titoli delle colonne ---------- */
const srt = { atleti: { k: '', d: 1 }, controlli: { k: '', d: 1 } };
const dateTs = v => { const t = String(v || '').trim(); let m = t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/); if (m) return new Date(+m[3], +m[2] - 1, +m[1]).getTime(); m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : null; };
function sortVal(l, k) {
  if (k === 'name') return surOf(l) + ' ' + String(l.name || '').toLowerCase();
  if (k === 'sess') return flParts(l.flight)[0] * 100 + flParts(l.flight)[1];
  if (k === 'fl') return flParts(l.flight)[1] * 1000 + flParts(l.flight)[0];
  if (k === 'born') return dateTs(l.born);
  if (k === 'age') { const a = ageOf(l); return a === '' ? null : +a; }
  if (k === 'aw') return awardsOf(l).map(a => awardLabel(a, l)).join(' ').toLowerCase() || null;
  if (k === 'wc') return l.wc === 'FC' ? 9999 : l.wc ? parseFloat(String(l.wc).replace('+', '')) + (String(l.wc).includes('+') ? .5 : 0) : null;
  if (k.startsWith('op:')) { const x = l[k.slice(3)][0]; return x && x.w != null ? +x.w : null; }
  const v = l[k];
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v == null || v === '') return null;
  const n = num(v); return n != null && /^[\d.,+\s]+$/.test(String(v)) ? n : String(v).toLowerCase();
}
function sortBy(ls, t) {
  const { k, d } = srt[t]; if (!k) return ls;
  return ls.slice().sort((a, b) => { const x = sortVal(a, k), y = sortVal(b, k); if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1; return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'it', { numeric: true })) * d; });
}
// aggiunge a ogni titolo di colonna il pulsante per ordinare (keys: una chiave per colonna, null = non ordinabile)
function sortHead(html, t, keys) {
  let i = -1;
  return html.replace(/<th(\s[^>]*)?>([\s\S]*?)<\/th>/g, (m, attrs = '', inner) => {
    i++; const k = keys[i]; if (!k) return m;
    const on = srt[t].k === k, arrow = on ? (srt[t].d > 0 ? '▲' : '▼') : '↕';
    return `<th${attrs} data-sort="${t}|${k}" aria-sort="${on ? (srt[t].d > 0 ? 'ascending' : 'descending') : 'none'}"><span class="sth">${inner}<button class="sbtn ${on ? 'on' : ''}" data-act="sort" data-v="${t}|${k}" title="${on ? (srt[t].d > 0 ? 'Ordinato dal più basso: clicca per invertire' : 'Ordinato dal più alto: clicca per tornare all’ordine normale') : 'Ordina questa colonna'}" aria-label="Ordina">${arrow}</button></span></th>`;
  });
}
// controlli prima della gara: check-in (tessera, documento, certificato, liberatoria) e controllo attrezzatura
function vControlli() {
  if (!S.lifters.length) return shell(emptyMeet());
  const ss = sessions(), q = cf.q.trim().toLowerCase();
  const ls = sortBy(S.lifters.filter(l => (!cf.sess || flParts(l.flight)[0] === +cf.sess) && (!q || String(l.name || '').toLowerCase().includes(q) || String(l.team || '').toLowerCase().includes(q))).sort((a, b) => flParts(a.flight)[0] - flParts(b.flight)[0] || bySur(a, b)), 'controlli');
  const ck = (l, f, tip) => `<td class="ck"><input type="checkbox" id="f-${l.id}-${f}" data-f="${l.id}|${f}" ${l[f] ? 'checked' : ''} aria-label="${tip}"></td>`;
  const tx = (l, f, lab, cls = '') => `<td><input id="f-${l.id}-${f}" data-f="${l.id}|${f}" value="${esc(l[f] ?? '')}" aria-label="${lab}" class="${cls}"></td>`;
  const cnt = f => S.lifters.filter(l => !l.absent && l[f]).length, tot = S.lifters.filter(l => !l.absent).length;
  return shell(`<div class="sh-head"><h1>Controlli</h1><span class="cnt">${tot} atleti</span><span class="note">Tessera ${cnt('card')}/${tot} · Documento ${cnt('doc')}/${tot} · Certificato ${cnt('med')}/${tot} · Liberatoria ${cnt('lib')}/${tot} · Attrezzatura ${cnt('eqOk')}/${tot}</span><span style="flex:1"></span><a href="${href('stampe')}"><button>Stampa i fogli</button></a></div>
  <div class="afbar"><input id="cf-q" data-cf="q" type="search" placeholder="Cerca nome o squadra" value="${esc(cf.q)}" aria-label="Cerca"><label>Sessione<select id="cf-sess" data-cf="sess"><option value="">Tutte</option>${ss.map(n => `<option value="${n}" ${+cf.sess === n ? 'selected' : ''}>${esc(sessTitle(n))}</option>`).join('')}</select></label></div>
  <div class="scroll"><table class="at grid ctl-t"><colgroup><col style="width:17%"><col style="width:8%"><col style="width:8.5%"><col style="width:4%"><col style="width:7%"><col style="width:5%"><col style="width:5.5%"><col style="width:5.5%"><col style="width:5.5%"><col style="width:5.5%"><col style="width:6%"><col></colgroup>
  ${sortHead(`<thead><tr><th class="sl">Atleta</th><th title="Numero di tessera federale">N° tessera</th><th>Nascita</th><th class="n">Età</th><th>Gruppo</th><th class="n">Cart.</th><th class="ck tipd" title="Tesseramento della stagione in regola">Tessera</th><th class="ck tipd" title="Documento d’identità con foto controllato alla pesata (IPF 5.4)">Documento</th><th class="ck tipd" title="Certificato medico agonistico valido consegnato">Certificato</th><th class="ck tipd" title="Liberatoria / modulo di responsabilità firmato">Liberat.</th><th class="ck tipd" title="Attrezzatura personale controllata dagli arbitri (IPF 3.12)">Attrezz.</th><th>Note attrezzatura</th></tr></thead>`, 'controlli', ['name', 'mem', 'born', 'age', 'sess', 'lot', 'card', 'doc', 'med', 'lib', 'eqOk', 'eqNote'])}
  <tbody>${ls.map(l => `<tr class="${l.absent ? 'absent' : ''}"><td class="sl"><b>${esc(l.name || 'Senza nome')}</b><small class="tries">${esc(l.team || '')}</small></td>${tx(l, 'mem', 'Numero di tessera')}${tx(l, 'born', 'Data di nascita')}<td class="n">${ageOf(l)}</td><td>${esc(flShort(l.flight))}</td><td class="n">${esc(l.lot ?? '—')}</td>${ck(l, 'card', 'Tessera')}${ck(l, 'doc', 'Documento')}${ck(l, 'med', 'Certificato')}${ck(l, 'lib', 'Liberatoria')}${ck(l, 'eqOk', 'Attrezzatura controllata')}${tx(l, 'eqNote', 'Note attrezzatura')}</tr>`).join('')}</tbody></table></div>
  <p class="note">Le spunte sono le stesse della tabella Atleti (tessera e certificato) e finiscono nei fogli da stampare. Per l’IPF il controllo dell’attrezzatura si fa prima della gara, fino a 30 minuti dall’inizio della categoria, con almeno due arbitri (3.12).</p>`);
}
/* ---------- stampe (PDF dal browser) ---------- */
let pr = { doc: 'gruppi', sess: '', cart: 'blank', pages: 2 };
const PDOCS = [['gruppi', 'Gruppi e orari', 'Da appendere: atleti per sessione e gruppo, con pesata e inizio gara'], ['controlli', 'Controlli', 'Tessera, documento, certificato, liberatoria e controllo attrezzatura, con la firma dell’atleta'], ['checkin', 'Check-in', 'Tessera, documento, data di nascita ed età, liberatoria'], ['attrezzatura', 'Controllo attrezzatura', 'Con note e firma dell’atleta'], ['giuria', 'Foglio di gara', 'Per giuria e segreteria: tentativi da scrivere a penna, un foglio per gruppo'], ['cartellini', 'Cartellini tentativi', 'Bigliettini per le chiamate dei pesi, 9 per foglio A4 orizzontale, da tagliare']];
function printDoc() {
  const ss = sessions().filter(n => !pr.sess || n === +pr.sess), M = S.meet, plat = M.platform || '';
  const head = (n, t) => { const i = sessInfo(n); return `<div class="ph"><h1>${esc(M.name)}</h1><h2>${esc(sessTitle(n))} — ${t}</h2><p>${esc([dIt(i.date), M.place, plat && 'Pedana ' + plat, i.weigh && 'Pesata ' + i.weigh, i.start && 'Inizio gara ' + i.start].filter(Boolean).join(' · '))}</p></div>`; };
  const inS = n => S.lifters.filter(l => flParts(l.flight)[0] === n && !l.absent);
  const ok = v => v ? '✓' : '';
  if (pr.doc === 'cartellini') {
    // bigliettini per le chiamate: nome, alzata, cartellino, i cinque riquadri (1, 2, 3 e i due cambi del terzo stacco), categoria e firma
    const box = (l, i) => `<div class="slip"><div class="ck-n"><span>Cognome, nome</span><b>${l ? esc(l.name || '') : ''}</b></div>
      <div class="ck-m"><img src="/recmeet-logo-dark.png" alt="RecMeet"><div class="ck-l">${['Squat', 'Panca', 'Stacco'].map(x => `<span><i></i>${x}</span>`).join('')}</div><div class="ck-lot"><small>Cartellino</small><i>${l && l.lot != null ? esc(l.lot) : ''}</i></div></div>
      <div class="ck-a">${['1', '2', '3'].map(x => `<span><i></i>${x}</span>`).join('')}<em></em>${['3-1', '3-2'].map(x => `<span><i></i>${x}</span>`).join('')}</div>
      <div class="ck-f"><span>Cat. peso <b>${l && l.wc ? esc(l.wc === 'FC' ? 'FC' : l.wc + ' kg') : ''}</b></span><span>Firma <b></b></span></div></div>`;
    const list = pr.cart === 'lifters' ? ss.flatMap(n => inS(n).sort((a, b) => flCmp(a.flight, b.flight) || (a.lot ?? 999) - (b.lot ?? 999))) : Array.from({ length: Math.max(1, Math.min(50, +pr.pages || 1)) * 9 }, () => null);
    const pages = []; for (let i = 0; i < list.length; i += 9) pages.push(list.slice(i, i + 9));
    const ctl = `<div class="noprint ck-ctl"><div class="seg" role="group" aria-label="Tipo di cartellini"><button data-act="cartmode" data-v="blank" class="${pr.cart !== 'lifters' ? 'on' : ''}">Bianchi</button><button data-act="cartmode" data-v="lifters" class="${pr.cart === 'lifters' ? 'on' : ''}">Con nome e cartellino</button></div>${pr.cart === 'lifters' ? `<span class="note">Uno per atleta presente${pr.sess ? ' nella sessione scelta' : ''}: ${list.length} cartellini su ${pages.length} fogli.</span>` : `<label>Fogli <input id="pr-pages" data-pr="pages" type="number" min="1" max="50" value="${esc(pr.pages)}" style="width:70px"></label><span class="note">${pages.length * 9} cartellini.</span>`}</div>`;
    return ctl + pages.map(pg => `<section class="psec cart"><div class="ck-g">${Array.from({ length: 9 }, (_, i) => box(pg[i], i)).join('')}</div></section>`).join('');
  }
  if (pr.doc === 'gruppi') return ss.map(n => { const fs = flights().filter(f => flParts(f)[0] === n); return `<section class="psec">${head(n, 'Gruppi')}${fs.map(f => { const ls = inS(n).filter(l => l.flight === f).sort(bySur); return `<h3>Gruppo ${flParts(f)[1]} <small>${ls.length} atleti</small></h3><table class="pt big"><thead><tr><th>Atleta</th><th>Squadra</th><th>Categoria</th><th class="n">Cart.</th></tr></thead><tbody>${ls.map(l => `<tr><td><b>${esc(l.name)}</b></td><td>${esc(l.team || '')}</td><td>${esc(`${l.sex} ${catS(l)}`)}</td><td class="n">${esc(l.lot ?? '')}</td></tr>`).join('')}</tbody></table>`; }).join('')}</section>`; }).join('');
  if (pr.doc === 'controlli') return ss.map(n => `<section class="psec land">${head(n, 'Controlli e attrezzatura')}<table class="pt ctlp"><colgroup><col style="width:17%"><col style="width:8%"><col style="width:8%"><col style="width:4%"><col style="width:5%"><col style="width:5%"><col style="width:6%"><col style="width:6.5%"><col style="width:6.5%"><col style="width:6.5%"><col style="width:6.5%"><col style="width:10%"><col></colgroup><thead><tr><th>Atleta</th><th>N° tessera</th><th>Nascita</th><th class="n">Età</th><th>Gruppo</th><th class="n">Cart.</th><th class="c">Tessera</th><th class="c">Documento</th><th class="c">Certificato</th><th class="c">Liberatoria</th><th class="c">Attrezzatura</th><th>Note</th><th>Firma dell’atleta</th></tr></thead><tbody>${inS(n).sort(bySur).map(l => `<tr class="tall"><td><b>${esc(l.name)}</b>${l.team ? `<br><small>${esc(l.team)}</small>` : ''}</td><td>${esc(l.mem || '')}</td><td>${esc(dIt(l.born))}</td><td class="n">${ageOf(l)}</td><td>${flParts(l.flight)[1]}</td><td class="n">${esc(l.lot ?? '')}</td><td class="c">${ok(l.card)}</td><td class="c">${ok(l.doc)}</td><td class="c">${ok(l.med)}</td><td class="c">${ok(l.lib)}</td><td class="c">${ok(l.eqOk)}</td><td>${esc(l.eqNote || '')}</td><td></td></tr>`).join('')}</tbody></table></section>`).join('');
  if (pr.doc === 'checkin') return ss.map(n => `<section class="psec">${head(n, 'Check-in')}<table class="pt"><thead><tr><th>Atleta</th><th>N° tessera</th><th class="c">Tessera ✓</th><th class="c">Documento ✓</th><th>Data di nascita</th><th class="n">Età</th><th class="c">Liberatoria ✓</th><th>Note</th></tr></thead><tbody>${inS(n).sort(bySur).map(l => `<tr><td>${esc(l.name)}</td><td>${esc(l.mem || '')}</td><td class="c">${ok(l.card)}</td><td class="c">${ok(l.doc)}</td><td>${esc(dIt(l.born))}</td><td class="n">${ageOf(l)}</td><td class="c">${ok(l.lib)}</td><td></td></tr>`).join('')}</tbody></table></section>`).join('');
  if (pr.doc === 'attrezzatura') return ss.map(n => `<section class="psec">${head(n, 'Controllo attrezzatura')}<table class="pt"><colgroup><col style="width:24%"><col style="width:11%"><col style="width:8%"><col style="width:7%"><col style="width:25%"><col></colgroup><thead><tr><th>Atleta</th><th>N° tessera</th><th>Gruppo</th><th class="n">Cart.</th><th>Note</th><th>Firma</th></tr></thead><tbody>${inS(n).sort(bySur).map(l => `<tr class="tall"><td>${esc(l.name)}</td><td>${esc(l.mem || '')}</td><td>${flParts(l.flight)[1]}</td><td class="n">${esc(l.lot ?? '')}</td><td>${esc(l.eqNote || '')}</td><td></td></tr>`).join('')}</tbody></table></section>`).join('');
  // foglio di gara: per ogni tentativo tre caselle per le luci e il peso sotto
  const ev = evs(), AB = { S: 'SQ', B: 'PA', D: 'ST' };
  return ss.map(n => flights().filter(f => flParts(f)[0] === n).map(f => { const ls = inS(n).filter(l => l.flight === f).sort(bySur), pad = Math.max(0, Math.min(14, ls.length + 4) - ls.length);
    const cells = l => ev.map(L => [0, 1, 2].map(i => { const x = l ? l[L][i] : null; return `<td class="at3"><div class="bx"><i></i><i></i><i></i></div><div class="w">${x && x.w != null ? esc(fmt(x.w)) : ''}</div></td>`; }).join('')).join('');
    return `<section class="psec jury"><table class="pt jt"><colgroup><col style="width:15%"><col style="width:3.6%"><col style="width:4.4%"><col style="width:3.6%"><col style="width:4%"><col style="width:4.6%">${ev.map(() => '<col><col><col>').join('')}</colgroup><thead><tr><th colspan="${6 + ev.length * 3}" class="jh">${esc(M.name)} — ${esc(sessTitle(n))}${plat ? ' — Pedana ' + esc(plat) : ''} — Gruppo ${flParts(f)[1]}${sessInfo(n).start ? ' — inizio ' + esc(sessInfo(n).start) : ''}</th></tr><tr><th>Atleta</th><th class="n">Cart.</th><th class="n">BW</th><th>Cat.</th><th class="c">Rack<br>SQ</th><th class="c">Rack<br>PA</th>${ev.map(L => [1, 2, 3].map(i => `<th class="c">${AB[L]}-${i}</th>`).join('')).join('')}</tr></thead><tbody>${ls.map(l => `<tr><td>${esc(l.name)}</td><td class="n">${esc(l.lot ?? '')}</td><td class="n">${esc(fmt(l.bw)).replace('—', '')}</td><td>${esc(l.wc || '')}</td><td>${esc(l.rackS || '')}</td><td>${esc([l.rackB, l.safB].filter(Boolean).join(' / '))}</td>${cells(l)}</tr>`).join('')}${Array.from({ length: pad }, () => `<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td><td></td>${cells(null)}</tr>`).join('')}</tbody></table></section>`; }).join('')).join('');
}
function vStampe() {
  if (!S.lifters.length) return shell(emptyMeet());
  const ss = sessions(), M = S.meet, si = (n, k, lab, type = 'text', ph = '') => `<input id="ps-${n}-${k}" data-ps="${n}|${k}" type="${type}" value="${esc(sessInfo(n)[k] || '')}" aria-label="${lab} sessione ${n}" placeholder="${ph}">`;
  return shell(`<div class="noprint pr-top"><div class="sh-head"><h1>Stampe</h1></div>
  <div class="pr-bar"><label>Sessione<select id="pr-sess" data-pr="sess"><option value="">Tutte</option>${ss.map(n => `<option value="${n}" ${+pr.sess === n ? 'selected' : ''}>${esc(sessTitle(n))}</option>`).join('')}</select></label><button class="primary" data-act="print">Stampa / Salva PDF</button></div>
  <div class="seg pr-docs" role="group" aria-label="Foglio">${PDOCS.map(([k, t, d]) => `<button data-act="pdoc" data-v="${k}" class="${pr.doc === k ? 'on' : ''}" title="${esc(d)}">${t}</button>`).join('')}</div>
  <p class="note pr-note">Scegli il foglio e controlla l’anteprima; dalla finestra di stampa puoi salvarlo come PDF. Nomi, date, pesata e inizio gara delle sessioni vengono dalla <a href="${href('programma')}">Timetable</a>.</p></div>
  <div class="pdoc pdoc-${pr.doc}">${printDoc()}</div>`);
}
// importazioni: si aprono dai pulsanti in alto (con la gara vuota sono già aperte nella pagina)
let impOpen = null, impFmt = 'lc';
const IMP_TXT = {
  lc: 'Il file CSV esportato da LiftingCast: sia l’elenco atleti (Lifters → Export) sia i risultati con le premiazioni. Vengono letti nome, squadra, cartellino, sessione e gruppo, sesso, classic/equipped, divisione, categoria di peso, peso corporeo, rack, tessera, data di nascita, tentativi e premiazioni (le righe in più dello stesso atleta diventano premiazioni in più, “All” diventa l’assoluta).',
  opl: 'Il file nel formato OpenPowerlifting (OPL Format v1): le righe iniziali con i dati della gara vengono saltate. Vengono letti nome, data di nascita, sesso, equipaggiamento, divisione, peso corporeo, categoria e tentativi (negativo = nullo). Il formato non ha squadra, cartellino né gruppo: tutti entrano in sessione 1, gruppo 1.',
  ipf: 'Il foglio risultati standard IPF: nome, squadra, divisione, peso corporeo, categoria IPF, data di nascita, cartellino, tentativi e tessera. La parte con gli arbitri in fondo viene ignorata. Se manca il sesso lo ricavo dalla categoria di peso (quelle femminili e maschili sono diverse).',
};
const impLC = () => `<p class="note">${IMP_TXT[impFmt] || IMP_TXT.lc} Puoi anche trascinare il file in questa finestra.</p>
  <div class="row"><label class="ap-btn lcpick">${lcData ? 'Scegli un altro file' : 'Scegli il file CSV'}<input type="file" id="lc-file" accept=".csv,.txt,text/csv,text/plain" aria-label="File CSV di LiftingCast" class="vh"></label>${lcBusy ? '<span class="note busy"><i class="spin" aria-hidden="true"></i>Leggo il file…</span>' : lcData ? `<span class="note"><b>${esc(lcData.name)}</b>: ${lcData.ls.length} atleti trovati</span>` : ''}<label class="chk"><input type="checkbox" id="lc-rep" ${(lcRep == null ? !S.lifters.length : lcRep) ? 'checked' : ''}> Sostituisci gli atleti attuali</label><button class="primary" data-act="lcimp" ${lcData ? '' : 'disabled'}>Importa${lcData ? ' ' + lcData.ls.length + ' atleti' : ''}</button></div>${impMsg ? `<p class="msg ${impMsg.startsWith('Importati') ? 'ok' : ''}">${esc(impMsg)}</p>` : ''}`;
const impCSV = () => `<p class="note">Incolla le righe copiate da Excel o Google Fogli, in quest’ordine: nome; sesso (M/F); divisione; classic/equipped; peso corporeo; cartellino; gruppo; squadra; apertura squat; apertura panca; apertura stacco; categoria (es. 63, 120+, FC: facoltativa).</p><textarea id="csv" placeholder="Giulia Ferri;F;Open;Classic;62,4;3;A;Barbell Torino;120;62,5;140;63"></textarea><div class="row"><button data-act="csv">Importa righe</button></div>`;
function impModal() {
  if (!impOpen) return '';
  const F = [['lc', 'LiftingCast', 'Export atleti o risultati'], ['opl', 'OpenPowerlifting', 'Formato OPL'], ['ipf', 'IPF Standard', 'Foglio risultati IPF'], ['csv', 'Foglio di calcolo', 'Incolla righe da Excel']];
  return `<div class="modal" role="dialog" aria-modal="true" aria-label="Importa atleti"><div class="modal-c imp-m" ${impFmt !== 'csv' ? 'id="det-lc"' : ''}><div class="modal-h"><h3>Importa atleti</h3></div>
  <div class="imp-f" role="radiogroup" aria-label="Formato del file">${F.map(([k, t, d]) => `<button role="radio" aria-checked="${impFmt === k}" class="${impFmt === k ? 'on' : ''}" data-act="impfmt" data-v="${k}"><b>${t}</b><small>${d}</small></button>`).join('')}</div>
  ${impFmt === 'csv' ? impCSV() : impLC()}<div class="modal-f">${impMsg && impMsg.startsWith('Importati') ? '<button class="ap-btn sm blue" data-act="impclose">Chiudi</button>' : '<button class="ap-btn sm" data-act="impclose" title="Chiudi senza importare">Annulla</button>'}</div></div></div>`;
}
function vAtleti() {
  const q = af.q.trim().toLowerCase();
  const pass = l => (!q || (l.name || '').toLowerCase().includes(q) || (l.team || '').toLowerCase().includes(q) || String(l.lot ?? '') === q)
    && (!af.fl || (l.flight || '1-1') === af.fl) && (!af.sx || l.sex === af.sx) && (!af.dv || l.div === af.dv) && (!af.tm || (l.team || '').trim() === af.tm)
    && ({ all: true, present: !l.absent, absent: !!l.absent, nomed: !l.med, nocard: !l.card, fc: l.wc === 'FC', nowc: !l.wc }[af.st] ?? true);
  const ls0 = [...S.lifters].filter(pass).sort((a, b) => flCmp(a.flight, b.flight) || (a.lot ?? 999) - (b.lot ?? 999)), ls = [...ls0.filter(l => newIds.has(l.id)).sort((a, b) => newIds.get(b.id) - newIds.get(a.id)), ...sortBy(ls0.filter(l => !newIds.has(l.id)), 'atleti')];
  const nAbs = S.lifters.filter(l => l.absent).length;
  const fsel = (k, label, opts) => `<label>${label}<select id="af-${k}" data-af="${k}">${opts.map(([v, t]) => `<option value="${esc(v)}" ${af[k] === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const filters = `<div class="afbar"><button class="primary" data-act="add">+ Aggiungi atleta</button><input id="af-q" data-af="q" type="search" placeholder="Cerca nome, squadra o cartellino" value="${esc(af.q)}" aria-label="Cerca">
    ${fsel('st', 'Stato', [['all', 'Tutti'], ['present', 'Presenti'], ['absent', 'Assenti'], ['nomed', 'Senza certificato'], ['nocard', 'Tessera da sistemare'], ['nowc', 'Senza categoria'], ['fc', 'Fuori classifica']])}
    ${fsel('fl', 'Gruppo', [['', 'Tutti'], ...flights().map(f => [f, flShort(f)])])}${fsel('sx', 'Sesso', [['', 'Tutti'], ['F', 'F'], ['M', 'M']])}${fsel('dv', 'Divisione', [['', 'Tutte'], ...DIVS.map(d => [d, d])])}
    ${fsel('tm', 'Squadra', [['', 'Tutte'], ...[...new Set(S.lifters.map(l => (l.team || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)).map(t => [t, t])])}
    ${Object.entries(af).some(([k, v]) => k === 'st' ? v !== 'all' : v) ? '<button data-act="afreset">Azzera filtri</button>' : ''}<span class="af-end">${S.lifters.length ? `<button class="${arm === 'lotdraw' ? 'danger arm' : ''}" data-act="lotdraw" title="Assegna a tutti gli atleti un cartellino a caso, da 1 al numero di iscritti, senza doppioni. Sostituisce quelli attuali; si può annullare">${arm === 'lotdraw' ? 'Conferma: sorteggia per tutti' : 'Sorteggia cartellini'}</button>` : '<button data-act="sample">Carica atleti di esempio</button>'}<button data-act="undo" ${hist.length ? '' : 'disabled'} title="Annulla l’ultima modifica (anche un atleta eliminato)" class="b-undo2">${UNDO_IC}Annulla</button></span></div>`;
  const lotN = new Map(); S.lifters.forEach(l => { if (l.lot != null) lotN.set(+l.lot, (lotN.get(+l.lot) || 0) + 1); });
  const inp = (l, f, extra = '') => `<input id="f-${l.id}-${f}" data-f="${l.id}|${f}" value="${esc(l[f] ?? '')}" ${f === 'bw' || f === 'lot' ? `inputmode="decimal" class="r ${f === 'lot' && l.lot != null && lotN.get(+l.lot) > 1 ? 'dup' : ''}"` : ''} ${f === 'lot' && l.lot != null && lotN.get(+l.lot) > 1 ? 'title="Cartellino doppio: lo ha anche un altro atleta"' : ''} aria-label="${f}" ${extra}>`;
  const sel = (l, f, opts) => `<select id="f-${l.id}-${f}" data-f="${l.id}|${f}" aria-label="${f}">${opts.map(([v, t]) => `<option value="${esc(v)}" ${(l[f] ?? '') === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  const help = t => `<span class="help" tabindex="0" role="button" aria-label="Spiegazione" data-tip="${t}">?</span>`;
  const tipLot = 'Il cartellino è il numero sorteggiato per ogni atleta prima della gara. Quando due atleti chiedono lo stesso peso, alza prima chi ha il cartellino più basso. In classifica non decide: a parità di totale e peso corporeo vince chi ha chiuso il totale per primo (regolamento IPF 2026).';
  const tipCat = 'Categoria di peso scelta all’iscrizione: non cambia da sola col peso corporeo. Se alla pesata l’atleta non rientra, scegli FC: gareggia ma resta fuori classifica e non porta punti alla squadra. Il bordo giallo segnala un peso fuori dai limiti.';
  const tipAw = 'Categorie in cui l’atleta viene premiato. Quella di iscrizione (divisione e peso) c’è sempre; puoi aggiungere la stessa categoria di peso in un’altra divisione (es. un Junior anche nell’Open) o un’assoluta per IPF Points (es. Assoluta Junior). I punti squadra contano solo la categoria di iscrizione.';
  const teams = [...new Set(S.lifters.map(l => (l.team || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const ev = evs();
  const cols = ['13%', '6.5%', '3.8%', '6.8%', '5.6%', '4.3%', '5.6%', '3.4%', '3.4%', '7.5%', '9%', '4.4%', '4.4%', '4.6%', '4.6%', ...ev.map(() => (ev.length === 1 ? 8 : 4.6) + '%'), '4.3%', '4.3%', '4.3%', '5.2%'];
  return shell(`<div class="at-top"><div class="at-head"><h2>${S.lifters.length} ${S.lifters.length === 1 ? 'Atleta' : 'Atleti'}</h2><div class="at-cnt"><span><b>${S.lifters.length - nAbs}</b> presenti</span><button class="at-abs ${af.st === 'absent' ? 'on' : ''}" data-act="showabs" title="${af.st === 'absent' ? 'Togli il filtro e torna a tutti gli atleti' : 'Mostra solo gli atleti segnati come assenti'}" aria-pressed="${af.st === 'absent'}"><b>${nAbs}</b> assenti${af.st === 'absent' ? '<i class="at-x" aria-hidden="true">×</i>' : ''}</button>${ls.length !== S.lifters.length ? `<span class="at-sh">mostrati ${ls.length}</span>` : ''}${S.lifters.length ? `</div><span class="at-imp"><button data-act="impopen" title="Importa atleti da LiftingCast, OpenPowerlifting, foglio IPF o foglio di calcolo"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 11V3M4.5 6.5 8 3l3.5 3.5M2.5 13.5h11" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>Importa</button></span>` : '</div>'}</div>
  ${S.lifters.length ? filters : ''}${selBar()}</div>
  <datalist id="teams">${teams.map(t => `<option value="${esc(t)}">`).join('')}</datalist>
  ${ls.length ? `<div class="scroll at-scroll"><table class="at grid"><colgroup>${cols.map(w => `<col style="width:${w}">`).join('')}</colgroup>${sortHead(`<thead><tr><th class="sl"><span class="selw"><input type="checkbox" class="rowsel" data-selall="1" ${ls.length && ls.every(l => selIds.has(l.id)) ? 'checked' : ''} aria-label="Seleziona tutti gli atleti mostrati" title="Seleziona tutti gli atleti mostrati (con i filtri attivi)">Nome e cognome</span></th><th>Cartellino ${help(tipLot)}</th><th>Sesso</th><th>Divisione</th><th>Equip.</th><th class="n">BW</th><th>Cat. ${help(tipCat)}</th><th title="Sessione di gara (es. 1 mattina, 2 pomeriggio, 3 sera)">Sess.</th><th title="Gruppo dentro la sessione">Gruppo</th><th>Squadra</th><th>Premiazioni ${help(tipAw)}</th><th class="n" title="Altezza del rack nello squat">Rack SQ</th><th class="n" title="Altezza del rack nella panca">Rack PA</th><th class="n" title="Altezza delle sicure nella panca">Sicure PA</th><th class="n" title="Totale dichiarato nelle nomination: con questo Proponi orari divide i gruppi (i più bassi alzano prima). Se è vuoto vale la somma delle aperture.">Tot. dich.</th>${ev.map(x => `<th class="n">1° ${LN[x]}</th>`).join('')}<th class="ck tipd" title="Certificato medico: spunta quando l’atleta ha consegnato il certificato medico agonistico valido. Il filtro “Senza certificato” mostra chi manca.">Cert.</th><th class="ck tipd" title="Tesseramento: spunta quando la tessera federale dell’atleta per la stagione è in regola. Il filtro “Tessera da sistemare” mostra chi manca.">Tess.</th><th class="ck tipd" title="Assente: spunta se l’atleta non si presenta. Esce dall’ordine di chiamata, dal tabellone e dalle classifiche, ma resta nell’elenco e puoi rimetterlo in gara togliendo la spunta.">Ass.</th><th class="sr"><span class="vh">Azioni</span></th></tr></thead>`, 'atleti', ['name', 'lot', 'sex', 'div', 'eq', 'bw', 'wc', 'sess', 'fl', 'team', 'aw', 'rackS', 'rackB', 'safB', 'tot', ...ev.map(x => 'op:' + x), 'med', 'card', 'absent', null])}<tbody>${ls.map(l => { const w = wcWarn(l); return `<tr class="${l.absent ? 'absent' : ''} ${selIds.has(l.id) ? 'picked' : ''}"><td class="sl"><span class="selw"><input type="checkbox" class="rowsel" data-sel="${l.id}" ${selIds.has(l.id) ? 'checked' : ''} aria-label="Seleziona ${esc(l.name || 'atleta')}">${inp(l, 'name')}</span></td><td>${inp(l, 'lot')}</td><td>${sel(l, 'sex', [['M', 'M'], ['F', 'F']])}</td><td>${sel(l, 'div', DIVS.map(d => [d, d]))}</td><td>${sel(l, 'eq', [['C', 'Classic'], ['E', 'Equipped']])}</td><td>${inp(l, 'bw')}</td><td class="${w ? 'wcw' : ''}" title="${esc(w)}">${sel(l, 'wc', [['', '—'], ...[...new Set([...wcList(l), ...(l.wc && l.wc !== 'FC' ? [l.wc] : [])])].map(x => [x, x]), ['FC', 'FC · fuori classifica']])}</td><td>${flSel(l, 0)}</td><td>${flSel(l, 1)}</td><td>${inp(l, 'team', 'list="teams" autocomplete="off"')}</td><td class="awc"><button class="awb" data-act="awedit" data-v="${l.id}" title="${esc(awardsOf(l).map(a => awardLabel(a, l)).join(' · ') || 'Nessuna premiazione')}">${unranked(l) ? '<span class="note">—</span>' : esc(awardsOf(l).map(a => awardLabel(a, l)).join(' · '))}</button></td><td>${inp(l, 'rackS', 'class="r" inputmode="decimal"')}</td><td>${inp(l, 'rackB', 'class="r" inputmode="decimal"')}</td><td>${inp(l, 'safB', 'class="r" inputmode="decimal"')}</td><td><input id="f-${l.id}-tot" class="r" data-f="${l.id}|tot" value="${esc(l.tot ?? '')}" inputmode="decimal" aria-label="Totale dichiarato"></td>${ev.map(x => `<td><input id="o-${l.id}-${x}" class="r" data-o="${l.id}|${x}" value="${esc(l[x][0].w ?? '')}" inputmode="decimal" aria-label="Apertura ${LN[x]}" ${l[x][0].r != null ? 'disabled' : ''}></td>`).join('')}<td class="ck"><input type="checkbox" id="f-${l.id}-med" data-f="${l.id}|med" ${l.med ? 'checked' : ''} aria-label="Certificato medico consegnato"></td><td class="ck"><input type="checkbox" id="f-${l.id}-card" data-f="${l.id}|card" ${l.card ? 'checked' : ''} aria-label="Tesseramento in regola"></td><td class="ck"><input type="checkbox" class="absck" id="f-${l.id}-absent" data-f="${l.id}|absent" ${l.absent ? 'checked' : ''} aria-label="Assente"></td><td class="sr"><button class="del ${arm === l.id ? 'arm' : ''}" data-act="del" data-v="${l.id}">${arm === l.id ? 'Conferma' : 'Elimina'}</button></td></tr>`; }).join('')}</tbody></table></div>` : (S.lifters.length ? '<p class="note">Nessun atleta corrisponde ai filtri.</p>' : '<p class="note">Ancora nessun atleta. Puoi importarli qui sotto da LiftingCast, OpenPowerlifting, foglio IPF o foglio di calcolo.</p>')}
  ${awModal()}${bulkModal()}
  ${S.lifters.length ? impModal() : (() => { const o = impOpen; impOpen = true; const h = impModal().replace('<div class="modal" role="dialog" aria-modal="true" aria-label="Importa atleti">', '<div class="imp-inline">').replace(/<div class="modal-f">.*?<\/div><\/div><\/div>$/, '</div></div>'); impOpen = o; return h; })()}`);
}
// categorie: sesso · classic/equipped · divisione · peso
// categorie di premiazione: quella di iscrizione (divisione + peso) più quelle aggiunte a mano,
// cioè la stessa categoria di peso in un'altra divisione ("w:Open") o un'assoluta per IPF Points ("a:Junior")
function awardsOf(l) {
  if (unranked(l)) return [];
  const out = [{ type: 'w', div: l.div, base: true }];
  for (const x of l.awx || []) { const [t, d] = String(x).split(':'); if ((t === 'w' || t === 'a') && DIVS.includes(d) && !(t === 'w' && d === l.div) && !out.some(o => o.type === t && o.div === d)) out.push({ type: t, div: d, base: false }); }
  return out;
}
const awardLabel = (a, l) => a.type === 'w' ? `${a.div} ${l.wc}` : `Assoluta ${a.div}`;
function groups() {
  const G = new Map();
  const add = (k, g, l, base) => { if (!G.has(k)) G.set(k, Object.assign(g, { k, ls: [], base: new Set() })); G.get(k).ls.push(l); if (base) G.get(k).base.add(l.id); };
  for (const l of S.lifters) {
    if (l.absent) continue;
    const sx = l.sex === 'F' ? 0 : 1, head = `${sexW(l.sex)} · ${l.eq === 'E' ? 'Equipped' : 'Classic'}`;
    if (unranked(l)) { add([sx, l.eq, DIVS.indexOf(l.div), 9999, l.wc === 'FC' ? 8 : 9].join('|'), { un: true, t: `${head} · ${l.div} · ${l.wc === 'FC' ? 'Fuori classifica' : 'Categoria da scegliere'}` }, l, true); continue; }
    for (const a of awardsOf(l)) {
      if (a.type === 'w') add([sx, l.eq, DIVS.indexOf(a.div), parseFloat(l.wc) || 999, l.wc.includes('+') ? 1 : 0].join('|'), { un: false, abs: false, t: `${head} · ${a.div} · ${l.wc} kg` }, l, a.base);
      else add([sx, l.eq, DIVS.indexOf(a.div), 9000, 0].join('|'), { un: false, abs: true, t: `${head} · Assoluta ${a.div} (IPF Points)` }, l, false);
    }
  }
  return [...G.values()].sort((A, B) => { const x = A.k.split('|'), y = B.k.split('|'); for (let i = 0; i < 5; i++) { const d = isNaN(x[i]) ? x[i].localeCompare(y[i]) : x[i] - y[i]; if (d) return d; } return 0; });
}
// classifica: totale, poi peso corporeo più basso, poi chi ha chiuso il totale per primo (cartellino solo come riserva)
// quando l'atleta ha raggiunto il suo risultato: l'ora dell'ultima delle sue migliori alzate (IPF: a parità di totale e peso vince chi l'ha fatto per primo)
const tDone = l => { let t = 0; for (const L of evs()) { const b = best(l, L); if (!b) continue; const x = l[L].filter(a => a.r === true && +a.w === b).map(a => a.t || Infinity); t = Math.max(t, Math.min(...x)); } return t || Infinity; };
const rankLs = (ls, abs) => ls.slice().sort((a, b) => (abs ? gl(b) - gl(a) : 0) || total(b) - total(a) || (a.bw ?? 999) - (b.bw ?? 999) || (tDone(a) - tDone(b) || 0) || (a.lot ?? 999) - (b.lot ?? 999));
// classifica a squadre: ogni posizione in categoria vale i punti scelti in Impostazioni
function teamRank(sx) {
  const pts = teamPts(), rest = teamRest(), mx = teamMax(), T = new Map();
  for (const g of groups()) {
    if (g.un || g.abs) continue;
    let p = 0;
    for (const l of rankLs(g.ls)) {
      if (!total(l)) continue; p++;
      if (!g.base.has(l.id)) continue;
      if (sx && l.sex !== sx) continue;
      const name = (l.team || '').trim(); if (!name) continue;
      const e = T.get(name.toLowerCase()) || { t: name, m: [] };
      e.m.push({ p, v: p <= pts.length ? +pts[p - 1] || 0 : rest, gl: gl(l) });
      T.set(name.toLowerCase(), e);
    }
  }
  // contano solo i migliori atleti di ogni squadra (5 per l'IPF; 0 = tutti)
  const r = [...T.values()].map(e => { const m = e.m.sort((a, b) => b.v - a.v || a.p - b.p || b.gl - a.gl).slice(0, mx || undefined), pl = []; m.forEach(x => { pl[x.p] = (pl[x.p] || 0) + 1; }); return { t: e.t, pts: m.reduce((s, x) => s + x.v, 0), pl, n: m.length, gl: m.reduce((s, x) => s + x.gl, 0) }; });
  // a parità di punti conta chi ha più primi posti, poi più secondi, e così via; poi la somma degli IPF Points
  return r.sort((a, b) => { if (b.pts !== a.pts) return b.pts - a.pts; for (let i = 1; i <= 200; i++) { const d = (b.pl[i] || 0) - (a.pl[i] || 0); if (d) return d; } return (b.gl - a.gl) || a.t.localeCompare(b.t); });
}
// a parità perfetta (stessi punti e stessi piazzamenti) le squadre condividono la posizione
const teamSig = e => e.pts + '|' + Array.from({ length: 201 }, (_, i) => e.pl[i] || 0).join(',') + '|' + e.gl.toFixed(2);
const teamPos = (r, i) => { while (i > 0 && teamSig(r[i - 1]) === teamSig(r[i])) i--; return i + 1; };
function teamHTML() {
  const parts = S.meet.teamMode === 'all' ? [[null, 'Classifica a squadre']] : [['F', 'Classifica a squadre · Donne'], ['M', 'Classifica a squadre · Uomini']];
  const pts = teamPts();
  return parts.map(([sx, t]) => { const r = teamRank(sx); return `<section class="card"><h3>${t}</h3>${r.length ? `<table class="stack rt grid"><colgroup><col style="width:52px"><col><col style="width:110px"><col style="width:70px"><col style="width:70px"><col style="width:70px"><col style="width:110px"></colgroup><thead><tr><th class="n">Pos.</th><th>Squadra</th><th class="n">Punti</th><th class="n">1° posti</th><th class="n">2° posti</th><th class="n">3° posti</th><th class="n">Atleti a punti</th></tr></thead><tbody>${r.map((e, i) => `<tr><td class="n">${teamPos(r, i)}</td><td><b>${esc(e.t)}</b></td><td class="n tot">${esc(fmt(e.pts))}</td><td class="n">${e.pl[1] || 0}</td><td class="n">${e.pl[2] || 0}</td><td class="n">${e.pl[3] || 0}</td><td class="n">${e.n}</td></tr>`).join('')}</tbody></table>` : '<p class="note">Nessuna squadra a punti: servono atleti con un totale valido e la squadra compilata.</p>'}</section>`; }).join('') + `<p class="note">Punti per posizione in categoria: ${pts.map((x, i) => `${i + 1}° ${fmt(x)}`).join(' · ')}${teamRest() ? `, poi ${fmt(teamRest())} a ogni altro atleta con il totale` : ''}. ${teamMax() ? `Contano i migliori ${teamMax()} atleti di ogni squadra.` : 'Contano tutti gli atleti.'} A parità conta il numero di primi posti, poi di secondi e così via, poi la somma degli IPF Points. Contano solo le categorie di iscrizione, non le premiazioni aggiunte né le assolute. Puoi cambiare i punti in Impostazioni.</p>`;
}
function resultsHTML() {
  const ev = evs(), G = groups();
  if (!S.lifters.length) return '<div class="card empty"><h2>Nessun risultato</h2><p class="note">I risultati compaiono qui appena iniziano le alzate.</p></div>';
  if (rf.startsWith('c:') && !G.some(g => 'c:' + g.k === rf)) rf = 'all';
  const filt = `<div class="rf"><label>Mostra<select id="rf" data-rf aria-label="Scegli la classifica"><option value="all" ${rf === 'all' ? 'selected' : ''}>Tutte le classifiche</option><option value="best" ${rf === 'best' ? 'selected' : ''}>Miglior atleta (IPF Points)</option><option value="teams" ${rf === 'teams' ? 'selected' : ''}>Classifica a squadre</option><optgroup label="Categorie">${G.map(g => `<option value="c:${g.k}" ${rf === 'c:' + g.k ? 'selected' : ''}>${esc(g.t)}</option>`).join('')}</optgroup></select></label></div>`;
  const bl = ['F', 'M'].map(sx => ['C', 'E'].map(eq => { const t = S.lifters.filter(l => l.sex === sx && l.eq === eq && total(l) && !unranked(l) && !l.absent).sort((a, b) => gl(b) - gl(a)).slice(0, rf === 'best' ? 20 : 5); return t.length ? `<div class="card bl"><h3>Miglior atleta · ${sexW(sx)} ${eq === 'E' ? 'Equipped' : 'Classic'}</h3><ol>${t.map(l => `<li><span>${esc(l.name)}</span><b>${gl(l).toFixed(2)}</b></li>`).join('')}</ol></div>` : ''; }).join('')).join('');
  // classifica di categoria: per ogni alzata i tre tentativi (verde valida, rosso barrato nulla) e la migliore
  const AB2 = { S: 'SQ', B: 'PA', D: 'ST' };
  const attTd = (l, L, i) => { const a = l[L][i]; return !a || a.w == null || a.r == null ? '<td class="n att-p"></td>' : `<td class="n att-p ${a.r ? 'ok' : 'ko'}">${a.r ? esc(fmt(a.w)) : `<s>${esc(fmt(a.w))}</s>`}</td>`; };
  const cats = G.filter(g => rf === 'all' || rf === 'c:' + g.k).map(g => { let p = 0; return `<section class="card"><h3>${esc(g.t)}</h3><div class="scroll"><table class="rt grid res-t" style="min-width:${52 + 200 + 150 + 60 + ev.length * (3 * 64 + 70) + 76 + 90}px"><colgroup><col style="width:52px"><col style="width:200px"><col style="width:150px"><col style="width:60px">${ev.map(() => '<col style="width:64px"><col style="width:64px"><col style="width:64px"><col style="width:70px">').join('')}<col style="width:76px"><col style="width:90px"></colgroup><thead><tr><th class="n">Pos.</th><th>Atleta</th><th>Squadra</th><th class="n">BW</th>${ev.map(L => `<th class="n">${LN[L]} 1</th><th class="n">${LN[L]} 2</th><th class="n">${LN[L]} 3</th><th class="n res-b">Best ${AB2[L]}</th>`).join('')}<th class="n">Totale</th><th class="n">IPF Points</th></tr></thead><tbody>${rankLs(g.ls, g.abs).map(l => { const t = total(l); return `<tr><td class="n">${t && !g.un ? ++p : g.un && l.wc === 'FC' ? 'FC' : '—'}</td><td>${esc(l.name)}</td><td>${esc(l.team)}</td><td class="n">${esc(fmt(l.bw))}</td>${ev.map(L => [0, 1, 2].map(i => attTd(l, L, i)).join('') + `<td class="n res-b"><b>${best(l, L) ? esc(fmt(best(l, L))) : '—'}</b></td>`).join('')}<td class="n tot">${t ? esc(fmt(t)) : '—'}</td><td class="n">${t ? gl(l).toFixed(2) : '—'}</td></tr>`; }).join('')}</tbody></table></div></section>`; }).join('');
  const note = '<p class="note">IPF Points: formula IPF GL (coefficienti IPF 2020). Classifica per totale; a parità vince il peso corporeo più basso, poi chi ha chiuso il totale per primo (regolamento IPF 2026). Senza un’alzata valida in ogni prova il totale non è assegnato. Gli atleti fuori classifica (FC) gareggiano ma non hanno posizione, non entrano nel miglior atleta e non portano punti alla squadra.</p>';
  if (rf === 'best') return filt + (bl ? `<div class="bls">${bl}</div>` : '<p class="note">Nessun atleta ha ancora un totale valido.</p>') + note;
  if (rf === 'teams') return filt + teamHTML();
  if (rf !== 'all') return filt + cats + note;
  return filt + (bl ? `<div class="bls">${bl}</div>` : '') + cats + note + teamHTML();
}
const vClass = () => shell(resultsHTML());
const IC = {
  cast: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4" width="19" height="13" rx="2.5"/><path d="M7 20.5h10"/><path d="M6 13.5h8"/></svg>',
  list: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3.5" width="18" height="17" rx="3"/><path d="M7 8.5h10M7 12h10M7 15.5h6"/></svg>',
  key: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4" width="19" height="13" rx="2.5"/><path d="M2.5 13.5h19" stroke-dasharray="2 2"/><path d="M7 20.5h10"/></svg>',
  screen: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="3.5" width="20" height="14" rx="2.5"/><path d="M9 21h6M12 17.5V21"/></svg>',
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/></svg>',
  globe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.7 3.8 5.7 3.8 9s-1.2 6.3-3.8 9c-2.6-2.7-3.8-5.7-3.8-9S9.4 5.7 12 3z"/></svg>',
};
function vSchermi() {
  const G = [
    ['Diretta e OBS', [['overlay', 'Overlay atleta', 'Fascia in basso su sfondo trasparente · Sorgente browser 1920 × 1080', IC.cast], ['overlay-classifica', 'Overlay top 10', 'Classifica live della categoria in pedana, con la proiezione dell’atleta sul bilanciere', IC.list], ['overlay-timer', 'Overlay timer', 'Conto alla rovescia della pausa e cosa viene dopo; visibile solo durante la pausa', IC.cast], ['overlay-verde', 'Overlay su verde', 'Stessa fascia su verde, per la cattura finestra con chroma key', IC.key]]],
    ['Sala', [['tabellone', 'Tabellone', 'Pubblico, speaker e commentatori: atleta, peso, dischi, luci, orologio e pause', IC.screen], ['chiamata', 'Ordine di chiamata', 'Per il backstage e il riscaldamento: chi è in pedana, chi si prepara e tutto l’ordine di ingresso, con rack. A fine gruppo compare anche il gruppo successivo', IC.screen], ['speaker', 'Speaker', 'Da proiettare: chi è in pedana e con quanti kg, chi si prepara e chi viene dopo, con il minuto', IC.screen]]],
    ['Pubblico', [['risultati', 'Risultati live', 'Classifiche per pubblico e atleti, anche da telefono', IC.globe]]],
  ];
  return shell(`<div class="ap-page"><header class="ap-head"><h1>Schermi</h1><p>Ogni schermata ha il suo indirizzo. “Apri” la apre in una nuova finestra; “Copia” ti dà il link da incollare in OBS o da mandare.</p></header>
  ${G.map(([t, rows]) => `<h2 class="ap-sec">${t}</h2><ul class="ap-list">${rows.map(([h, ti, d, ic]) => { const js = h.startsWith('giudice/') ? +h.split('/')[1] : 0, hd = js ? seatHolder(js) : null, n = js ? jpres.filter(x => +x.seat === js).length : 0; return `<li><span class="ap-ic">${ic}</span><div class="ap-tx"><b>${ti}${js ? ` <span class="jst ${hd ? 'on' : ''}">${hd ? `collegato da ${Math.max(1, Math.round((Date.now() - hd.t) / 60000))} min${n > 1 ? ` · ${n - 1} in attesa` : ''}` : 'libero'}</span>` : ''}</b><span>${d}</span><code>${esc(full(h))}</code></div><div class="ap-act">${js && hd ? `<button class="ap-btn red" data-act="jkick" data-v="${js}" title="Fa uscire il dispositivo collegato come Giudice ${js}: dovrà reinserire il PIN">Fai uscire</button>` : ''}<button class="ap-btn" data-act="copy" data-v="${esc(full(h))}">Copia</button><a class="ap-btn blue" href="${href(h)}" target="_blank" rel="noopener">Apri ↗</a></div></li>`; }).join('')}</ul>`).join('')}
  <h2 class="ap-sec">Velocità della classifica pubblica</h2><div class="ap-list ap-pad"><div class="seg ap-seg" role="group" aria-label="Velocità della classifica pubblica">${Object.entries(PUB_SET).map(([k, p]) => `<button data-act="pubmode" data-v="${k}" class="${pubSet() === k ? 'on' : ''}">${p.t}</button>`).join('')}</div><p class="note">${pubSet() === 'auto' ? `Ora: <b>Automatico</b>, in questo momento ${PUB[pubAuto()].d.replace(/^aggiornamento /, '')}${brk().on ? ' (pausa in corso)' : pubAuto() === 'min' ? ' (nessuna modifica da 20 minuti)' : ''}. Ogni 10 secondi mentre si alza, ogni 30 durante una pausa, ogni 2 minuti dopo 20 minuti senza modifiche: appena la gara riparte torna veloce da solo.` : `Ora: <b>${PUB_SET[pubSet()].t}</b>, ${PUB_SET[pubSet()].d}, anche mentre si alza.`} I telefoni con la pagina nascosta non chiedono nulla. Il pubblico legge una copia della classifica dalla cache del sito e non usa le connessioni in tempo reale di regia, giudici e overlay; con molto traffico i telefoni rallentano anche da soli.</p></div></div>`);
}
// giudici: PIN, link di ogni postazione da copiare insieme al PIN, chi è collegato
function vGiudici() {
  const full = h => location.origin + href(h), P = ownerPin || '';
  const seats = [[1, 'Giudice 1', 'Laterale sinistro'], [2, 'Giudice 2', 'Centrale · capo arbitro'], [3, 'Giudice 3', 'Laterale destro']];
  const msg = (n, t) => `${t}: ${full('giudice/' + n)}\nPIN giudici: ${P}`;
  const all = seats.map(([n, t]) => `${t}: ${full('giudice/' + n)}`).join('\n') + `\nPIN giudici: ${P}`;
  const rows = seats.map(([n, t, d]) => { const hd = seatHolder(n), w = jpres.filter(x => +x.seat === n).length; return `<li><span class="ap-ic jd-ic">${IC.phone}</span><div class="ap-tx"><b>${t} · ${d}</b><span><span class="jst ${hd ? 'on' : ''}">${hd ? `collegato da ${Math.max(1, Math.round((Date.now() - hd.t) / 60000))} min${w > 1 ? ` · ${w - 1} in attesa` : ''}` : 'libero'}</span> dal telefono</span><code>${esc(full('giudice/' + n))}</code></div><div class="ap-act">${hd ? `<button class="ap-btn red" data-act="jkick" data-v="${n}" title="Fa uscire il dispositivo collegato come ${t}: dovrà reinserire il PIN">Fai uscire</button>` : ''}<button class="ap-btn" data-act="copy" data-v="${esc(msg(n, t))}">Copia link e PIN</button><a class="ap-btn blue" href="${href('giudice/' + n)}" target="_blank" rel="noopener">Apri ↗</a></div></li>`; }).join('');
  return shell(`<div class="ap-page st-page"><header class="ap-head"><h1>Giudici</h1><p>Manda a ogni giudice il suo link con il PIN: dal telefono apre la sua postazione e vota.</p></header>
  <h2 class="ap-sec">PIN dei giudici</h2><div class="ap-list st-box"><div class="st-in"><div class="stf"><span class="ap-k">PIN giudici</span><span class="pin">${esc(P || '······')}</span><div class="row stf-b"><button class="primary" data-act="copy" data-v="${esc(all)}">Copia i 3 link e il PIN</button>${isBoss() ? '<button data-act="newpin">Genera nuovo PIN</button>' : ''}</div><p class="note">Ogni postazione accetta un solo dispositivo; se il giudice esce dalla sua schermata deve reinserire il PIN. Con un nuovo PIN, chi è già collegato deve rientrare.</p></div></div></div>
  <h2 class="ap-sec">Postazioni</h2><ul class="ap-list st-box">${rows}</ul></div>`);
}
// staff della gara: l'organizzatore vede PIN ed elenco, lo staff può uscire
function staffCard() {
  if (!isBoss()) return meet && meet.staff ? `<p class="note" style="margin-top:0">Sei entrato in questa gara come staff con il PIN: puoi lavorare in regia come l’organizzatore, tranne eliminare la gara e gestire lo staff.</p><button class="danger ${arm === 'sleave' ? 'arm' : ''}" data-act="staffleave">${arm === 'sleave' ? 'Conferma: esci dallo staff' : 'Esci dallo staff'}</button>` : '';
  if (staffList == null) { staffList = []; loadStaff(); }
  const when = t => new Date(t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return `  ${staffPin ? `<div class="stf"><span class="ap-k">PIN staff</span><span class="pin">${esc(staffPin)}</span><code>${esc(location.origin + '/g/' + meet.slug)}</code><div class="row stf-b"><button class="primary" data-act="copy" data-v="${esc(location.origin + '/g/' + meet.slug + '\nPIN staff: ' + staffPin)}">Copia link e PIN</button><button data-act="newspin">Genera nuovo PIN</button></div><p class="note">Manda il messaggio copiato al Meet Director, al desk e allo speaker: aprono il link e scrivono il PIN. Chi entra può fare tutto in regia e vede anche i dati privati degli atleti, ma non può eliminare la gara né gestire lo staff.</p></div>` : '<p class="note">Per far entrare lo staff con un PIN serve l’aggiornamento del database: esegui <b>supabase/aggiornamento-2026-11-30-staff.sql</b> in Supabase → SQL Editor e attiva “Allow anonymous sign-ins” in Authentication, poi ricarica la pagina.</p>'}
  ${staffList.length ? `<table class="grid"><thead><tr><th>Nome e ruolo</th><th>Entrato</th><th class="sr"><span class="vh">Azioni</span></th></tr></thead><tbody>${staffList.map(x => `<tr><td>${esc(x.label || 'Senza nome')}</td><td>${esc(when(x.t))}</td><td class="sr"><button class="del ${arm === 'sd' + x.user_id ? 'arm' : ''}" data-act="staffdel" data-v="${esc(x.user_id)}">${arm === 'sd' + x.user_id ? 'Conferma' : 'Togli'}</button></td></tr>`).join('')}</tbody></table><p class="note">Chi togli esce dalla regia entro una ventina di secondi. Cambiare il PIN non fa uscire chi è già dentro: serve “Togli”.</p>` : (staffPin ? '<p class="note">Nessuno dello staff è ancora entrato.</p>' : '')}`;
}
/* ---------- organizzazione dello staff di gara ----------
   Una riga per ogni posto, una colonna per sessione (gli arbitri e gli spotter spesso cambiano).
   Numeri secondo il regolamento tecnico IPF 2026: 3 arbitri con le luci (2.8), almeno 2 arbitri al controllo
   attrezzatura (3.12) e 2-3 alla pesata (5), da 2 a 5 spotter/caricatori in pedana (4.1, 4.2, 6.2), un medico
   sempre presente (1). Si stampa o si salva in PDF da "Stampa / PDF". */
const ORG = [
  ['Gara', [['speaker', 'Speaker', 1, 'Annuncia gli atleti e i tentativi'], ['segr', 'Segreteria tecnica', 1, 'Documenti di gara, presente alla pesata'], ['desk', 'Desk gara · cartellini', 2, 'Raccoglie i cartellini dei tentativi e li passa alla regia'], ['crono', 'Cronometrista', 1, 'Il minuto dell’alzata e il minuto per il tentativo successivo'], ['score', 'Segnapunti · risultati', 1, 'Registra la gara']]],
  ['Arbitri', [['a1', 'Arbitro laterale sinistro (1)', 1, ''], ['a2', 'Capo arbitro · centrale (2)', 1, ''], ['a3', 'Arbitro laterale destro (3)', 1, ''], ['ar', 'Arbitro di riserva', 1, ''], ['tc', 'Controllore tecnico · ingresso pedana', 1, 'Controlla atleta e abbigliamento prima che salga in pedana'], ['jury', 'Giuria', 3, 'Reclami e decisioni 2–1 con errori evidenti']]],
  ['Pesata e controlli', [['peso', 'Arbitri alla pesata', 3, 'Da 2 a 3, dello stesso sesso degli atleti'], ['attr', 'Controllo attrezzatura', 2, 'Almeno 2 arbitri'], ['warm', 'Sala riscaldamento', 2, 'Gestione della sala peso e dei gruppi']]],
  ['Pedana', [['spS', 'Spotter · squat', 5, 'Da 2 a 5 in pedana; il primo è il capo spotter'], ['spB', 'Spotter · panca', 5, 'Da 2 a 5 in pedana; il primo è il capo spotter'], ['spD', 'Spotter · stacco', 5, 'Da 2 a 5 in pedana; il primo è il capo spotter']]],
  ['Servizi', [['med', 'Medico · soccorso', 1, 'Obbligatorio per tutta la gara'], ['regia', 'Regia streaming', 1, ''], ['foto', 'Foto e video', 1, '']]],
];
const orgOf = () => (S.org && typeof S.org === 'object' ? S.org : { c: {}, x: [] });
const orgSess = () => { const ss = sessions(); return ss.length ? ss : [1]; };
const orgRoles = () => { const o = orgOf(), G = ORG.map(([g, rs]) => [g, rs.map(r => r.slice())]); (o.x || []).forEach(x => { const g = G.find(z => z[0] === x.g) || G[G.length - 1]; g[1].push([x.k, x.t || 'Altro ruolo', x.n || 1, '', true, x.t || '']); }); return G; };
const slotName = (k, i, n) => /^sp[SBD]$/.test(k) ? (i === 0 ? 'Capo spotter' : `Spotter ${i + 1}`) : n > 1 ? `${i + 1}` : '';
// etichetta della riga dei nomi nella tabella Staff
const slotLabel = (k, i, n) => /^sp[SBD]$/.test(k) ? slotName(k, i, n) : n > 1 ? `Personale ${i + 1}` : 'Personale';
// orari: "HH:MM" ↔ minuti
// orario scritto a mano: "9", "930", "9.30", "9:30", "09:30" → "09:30"; vuoto → ""; non valido → null
function normTime(v) {
  v = String(v || '').trim(); if (!v) return '';
  const m = /^(\d{1,2})(?:[:.,h ]?(\d{2}))?$/.exec(v.replace(/\s+/g, '')) || /^(\d{1,2})(\d{2})$/.exec(v);
  if (!m) return null; const h = +m[1], mi = m[2] == null ? 0 : +m[2];
  return h > 23 || mi > 59 ? null : `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
}
const hm = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const mh = x => x == null ? '' : `${String(Math.floor(((x % 1440) + 1440) % 1440 / 60)).padStart(2, '0')}:${String(((x % 60) + 60) % 60).padStart(2, '0')}`;
const ttOf = n => ((orgOf().tt || {})[n] || []);
// orario di un ruolo in una sessione: collegato a una voce del programma (segue le sue modifiche) o scritto a mano
// orari di un ruolo in una sessione: più voci (es. Ritrovo, Pesata, Sala peso), ognuna collegata a un'attività
// della timetable (segue le sue modifiche) o scritta a mano
function roleTimes(k, n) {
  let h = (orgOf().h || {})[k + '|' + n];
  if (h && !Array.isArray(h)) h = [Object.assign({ id: 'h0' }, h)];   // formato di prima: un solo orario
  return (h || []).map(x => { const e = x.ref ? ttOf(n).find(z => z.id === x.ref) : null; return e ? { id: x.id, l: x.l || '', ref: x.ref, a: e.a || '', b: e.b || '', t: e.t || '' } : { id: x.id, l: x.l || '', ref: '', a: x.a || '', b: x.b || '', t: '' }; });
}
const timeTxt = t => t.a || t.b ? `${t.a || '…'}${t.b ? '–' + t.b : ''}` : '';
const setRoleTimes = (k, n, fn) => { const o = orgOf(), h = Object.assign({}, o.h || {}), cur = roleTimes(k, n).map(x => x.ref ? { id: x.id, l: x.l, ref: x.ref } : { id: x.id, l: x.l, a: x.a, b: x.b }); h[k + '|' + n] = fn(cur); S.org = Object.assign({}, o, { h }); };
// stessa persona in due caselle della stessa sessione con orari che si sovrappongono (o senza orario): conflitto
const orgNm = v => String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
function orgSpans(k, n) { const ts = roleTimes(k, n).filter(t => hm(t.a) != null); return ts.length ? ts.map(t => [hm(t.a), hm(t.b) != null && hm(t.b) > hm(t.a) ? hm(t.b) : 1e9]) : null; }
function orgConflicts() {
  const c = orgOf().c || {}, by = {}, out = {};
  Object.entries(c).forEach(([key, v]) => { const nm = orgNm(v); if (!nm) return; const [k, i, n] = key.split('|'); (by[n + '#' + nm] = by[n + '#' + nm] || []).push({ key, k, i: +i, n }); });
  Object.values(by).forEach(a => { if (a.length < 2) return; a.forEach(x => a.forEach(y => { if (x === y) return; const A = orgSpans(x.k, x.n), B = orgSpans(y.k, y.n);
    const ov = !A || !B || A.some(([a1, b1]) => B.some(([a2, b2]) => a1 < b2 && a2 < b1)); if (ov) (out[x.key] = out[x.key] || []).push(y); })); });
  return out;
}
const orgWhere = y => { const r = orgRoles().flatMap(g => g[1]).find(z => z[0] === y.k), nm = r ? r[1] : y.k, sl = r && r[2] > 1 ? ' · ' + slotLabel(y.k, y.i, r[2]) : '', tt = roleTimes(y.k, y.n).map(timeTxt).filter(Boolean).join(', ');
  return `${nm}${sl} · ${sessTitle(+y.n)}${tt ? ' (' + tt + ')' : ' (orario non indicato)'}`; };
function orgWarn(key, v) {
  const w = orgConflicts()[key]; if (!w) return;
  toast(`${v} è già assegnata negli stessi orari: ${w.map(orgWhere).join('; ')}`, 7000);
  setTimeout(() => w.forEach(y => { const e = document.getElementById(`org-${y.k}-${y.i}-${y.n}`), td = e && e.closest('td'); if (td) { td.classList.remove('org-flash'); void td.offsetWidth; td.classList.add('org-flash'); td.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); } }), 60);
}
function vStaff() {
  const o = orgOf(), ss = orgSess(), G = orgRoles();
  const cf = orgConflicts(), names = [...new Map(Object.values(o.c || {}).map(v => String(v || '').trim()).filter(Boolean).map(v => [orgNm(v), v])).values()].sort((a, b) => a.localeCompare(b, 'it'));
  const cell = (k, i, n) => { const key = k + '|' + i + '|' + n, w = cf[key]; return `<td class="${w ? 'org-cf' : ''}"><input id="org-${k}-${i}-${n}" data-org="${key}" list="org-names" autocomplete="off" value="${esc((o.c || {})[key] || '')}" placeholder="" aria-label="Nome della persona per ${esc(k)} nella sessione ${n}" ${w ? `title="${esc('Già assegnata negli stessi orari: ' + w.map(orgWhere).join('; '))}"` : ''}>${w ? '<span class="org-cfi" aria-hidden="true">!</span>' : ''}</td>`; };
  const tcell = (k, n) => { const ts = roleTimes(k, n), tt = ttOf(n); return `<td class="org-tm" data-orgtm="${k}|${n}">${ts.map(t => `<div class="org-tmw"><input class="org-tl" id="orgl-${k}-${n}-${t.id}" data-orgh="${k}|${n}|${t.id}|l" value="${esc(t.l)}" placeholder="${esc(t.t || 'Nome')}" title="Nome dell’orario, per esempio Ritrovo o Sala peso" aria-label="Nome dell’orario"><select id="orgr-${k}-${n}-${t.id}" data-orgref="${k}|${n}|${t.id}" aria-label="Orario dalla timetable"><option value="">${tt.length ? 'Timetable…' : 'A mano'}</option>${tt.map(e => `<option value="${e.id}" ${t.ref === e.id ? 'selected' : ''}>${esc(e.t || 'Attività')}${e.a ? ' · ' + e.a : ''}${e.b ? '–' + e.b : ''}</option>`).join('')}</select><span><input type="text" inputmode="numeric" maxlength="5" placeholder="inizio" autocomplete="off" class="tmi" id="orgh-${k}-${n}-${t.id}-a" data-orgh="${k}|${n}|${t.id}|a" value="${esc(t.a)}" aria-label="Inizio"><i>–</i><input type="text" inputmode="numeric" maxlength="5" placeholder="fine" autocomplete="off" class="tmi" id="orgh-${k}-${n}-${t.id}-b" data-orgh="${k}|${n}|${t.id}|b" value="${esc(t.b)}" aria-label="Fine"></span><button class="org-x" data-act="orghdel" data-v="${k}|${n}|${t.id}" title="Togli questo orario" aria-label="Togli questo orario">×</button></div>`).join('')}<button class="link org-add" data-act="orghadd" data-v="${k}|${n}">+ Aggiungi orario</button></td>`; };
  const rowsH = G.map(([g, rs]) => `<tr class="org-g"><th colspan="${ss.length + 2}">${esc(g)}</th></tr>` + rs.map(([k, t, n, d, extra, raw]) => Array.from({ length: n }, (_, i) => `<tr>${i === 0 ? `<th class="org-r" rowspan="${n + 1}">${extra ? `<input class="org-rt" id="orgt-${k}" data-orgt="${k}" value="${esc(raw)}" placeholder="Aggiungi ruolo" autocomplete="off" aria-label="Nome del ruolo">` : `<b>${esc(t)}</b>`}${d ? `<small>${esc(d)}</small>` : ''}${extra ? `<button class="org-rx" data-act="orgdel" data-v="${k}" title="Togli questo ruolo" aria-label="Togli il ruolo ${esc(t)}">×</button>` : ''}</th>` : ''}<td class="org-s">${esc(slotLabel(k, i, n))}</td>${ss.map(x => cell(k, i, x)).join('')}</tr>`).join('') + `<tr class="org-hr"><td class="org-s">Orario</td>${ss.map(x => tcell(k, x)).join('')}</tr>`).join('')).join('');
  const prH = G.map(([g, rs]) => `<tr class="org-g"><th colspan="${ss.length + 2}">${esc(g)}</th></tr>` + rs.map(([k, t, n]) => Array.from({ length: n }, (_, i) => `<tr>${i === 0 ? `<th rowspan="${n}">${esc(t)}</th>` : ''}<td class="org-s">${esc(slotName(k, i, n))}</td>${ss.map(x => `<td>${esc((o.c || {})[k + '|' + i + '|' + x] || '')}${i === 0 ? roleTimes(k, x).filter(t => timeTxt(t)).map(t => `<small class="org-ptm">${esc((t.l || t.t) ? (t.l || t.t) + ' ' : '')}${esc(timeTxt(t))}</small>`).join('') : ''}</td>`).join('')}</tr>`).join('')).join('')).join('');
  // riga dei giorni sopra le sessioni: le sessioni consecutive dello stesso giorno condividono una cella
  const dOf = x => String(sessInfo(x).date || '').slice(0, 10), days = [];
  ss.forEach(x => { const d = dOf(x), l = days[days.length - 1]; if (l && l.d === d) l.n++; else days.push({ d, n: 1 }); });
  if (!days.some(z => z.d)) days.length = 0;
  const corner = (cp, r) => cp !== false ? `<th rowspan="${r}" class="org-c1"><h2>Organizzazione staff</h2></th><th rowspan="${r}" class="org-c2" title="Persone diverse nello staff"><b>${names.length}</b> ${names.length === 1 ? 'persona' : 'persone'}</th>` : `<th rowspan="${r}">Ruolo</th><th rowspan="${r}"></th>`;
  const dayRow = cp => days.length ? `<tr class="org-days">${corner(cp, 2)}${days.map(z => { const dt = z.d ? new Date(z.d + 'T12:00:00') : null; return `<th colspan="${z.n}">${dt && !isNaN(dt) ? esc(dt.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase())) : '<span class="org-nod">Senza data</span>'}</th>`; }).join('')}</tr>` : '';
  const head = cp => `<thead>${dayRow(cp)}<tr>${days.length ? '' : corner(cp, 1)}${ss.map(x => `<th><div class="org-th"><span title="${esc(sessTitle(x))}${sessDay(x) ? ' · ' + esc(sessDay(x)) : ''}">${sessHead(x)}</span>${cp === true ? `<button class="org-cp" data-act="orgcol" data-v="${x}" title="Copia i nomi di questa sessione, poi clicca la prima casella di un’altra sessione e incolla (Ctrl/Cmd+V)" aria-label="Copia i nomi della ${esc(sessTitle(x))}"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10.5 3.2V3a1.5 1.5 0 0 0-1.5-1.5H3A1.5 1.5 0 0 0 1.5 3v6A1.5 1.5 0 0 0 3 10.5h.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>` : ''}</div></th>`).join('')}</tr></thead>`;
  return shell(`<div class="org noprint"><div class="org-top"><span class="org-sp"></span><select id="org-add" data-orgadd aria-label="Aggiungi un ruolo"><option value="">+ Aggiungi un ruolo…</option>${ORG.map(([g]) => `<option value="${esc(g)}">In ${esc(g)}</option>`).join('')}</select><button class="primary" data-act="orgprint">Stampa / PDF</button></div>
  <datalist id="org-names">${names.map(v => `<option value="${esc(v)}">`).join('')}</datalist><div class="scroll"><table class="grid org-t"><colgroup><col style="width:280px"><col style="width:110px">${ss.map(() => '<col>').join('')}</colgroup>${head(ss.length > 1 ? true : 'scr')}<tbody>${rowsH}</tbody></table></div>
  <p class="note">Copia e incolla come in un foglio di calcolo: se incolli più nomi (uno per riga) in una casella, riempiono le caselle sotto della stessa sessione. “Copia nomi” copia un’intera sessione. L’orario di ogni ruolo si sceglie dalla Timetable (e segue le sue modifiche) oppure si scrive a mano.</p></div>
  <section class="org-pr"><h1>${esc(S.meet.name)} · Organizzazione staff</h1><p>${esc([S.meet.place, S.meet.date && new Date(S.meet.date).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })].filter(Boolean).join(' · '))}</p><table><colgroup><col style="width:30%"><col style="width:13%">${ss.map(() => '<col>').join('')}</colgroup>${head(false)}<tbody>${prH}</tbody></table></section>`);
}
// programma (timetable) di ogni sessione: attività con inizio e fine; i ruoli dello staff possono collegarsi a queste voci
// programma gara per gli atleti, come quello FIPL: per giorno, sessioni con categorie, gruppi (A, B, … per giorno),
// orario della pesata e inizio gara. Niente orari delle alzate né dello staff
function progAth() {
  const ss = sessions(); if (!ss.length) return '';
  const fx = w => { const s = String(w || ''); return s.endsWith('+') ? '+' + s.slice(0, -1) : s; };
  const days = []; ss.forEach(n => { const d = String(sessInfo(n).date || '').slice(0, 10); let day = days.find(x => x.d === d); if (!day) days.push(day = { d, ss: [] }); day.ss.push(n); });
  days.sort((a, b) => (a.d || '9').localeCompare(b.d || '9'));
  const body = days.map(day => {
    const rows = day.ss.map((n, si) => { const i = sessInfo(n), fl = flights().filter(f => flParts(f)[0] === n);
      const gs = fl.map(f => { const ls = S.lifters.filter(l => l.flight === f), sx = [...new Set(ls.map(l => l.sex === 'F' ? 'W' : 'M'))].sort((a, b) => a === 'W' ? -1 : 1);
        const cats = [...new Map(ls.slice().sort((a, b) => (a.sex === 'F' ? 0 : 1) - (b.sex === 'F' ? 0 : 1) || pzWc(a.wc) - pzWc(b.wc)).filter(l => l.wc && l.wc !== 'FC').map(l => [l.wc, fx(l.wc)])).values()];
        return { sx: sx.join('/') || '—', cat: cats.join('/') || '—', g: String(flParts(f)[1]) }; });
      if (!gs.length) gs.push({ sx: '—', cat: '—', g: '—' });
      const one = gs.every(g => g.sx === gs[0].sx), R = gs.length;
      return gs.map((g, j) => { const catSpan = j && gs[j - 1].cat === g.cat ? '' : (() => { let k = j; while (k + 1 < R && gs[k + 1].cat === g.cat) k++; return `<td class="c" rowspan="${k - j + 1}">${esc(g.cat)}</td>`; })();
        return `<tr class="${j === R - 1 ? 'pga-end' : ''}">${j ? '' : `<td class="pga-s" rowspan="${R}">Sessione gara ${si + 1}${i.name ? `<small>${esc(i.name)}</small>` : ''}</td>`}${catSpan}<td class="c">${g.g}</td>${j ? '' : `<td class="c" rowspan="${R}">${esc((i.weigh || '').replace('–', '-')) || '—'}</td><td class="c" rowspan="${R}">${esc(i.start || '') || '—'}</td>`}</tr>`; }).join(''); }).join('');
    const dt = day.d ? new Date(day.d + 'T12:00:00') : null, dl = dt && !isNaN(dt) ? dt.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Senza data';
    return `<h3 class="pga-d">${esc(dl)}</h3><table class="pga-t"><colgroup><col style="width:28%"><col style="width:24%"><col style="width:12%"><col style="width:18%"><col style="width:18%"></colgroup><thead><tr><th>Sessione gara</th><th class="c">Categorie</th><th class="c">Gruppo</th><th class="c">Orario peso</th><th class="c">Orario inizio gara</th></tr></thead><tbody>${rows}</tbody></table>`; }).join('');
  const ds = days.map(d => d.d).filter(Boolean), f = d => new Date(d + 'T12:00:00'), dr = !ds.length ? '' : ds.length === 1 ? f(ds[0]).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })
    : (() => { const a = f(ds[0]), b = f(ds[ds.length - 1]); return `${a.toLocaleDateString('it-IT', a.getMonth() === b.getMonth() ? { day: 'numeric' } : { day: 'numeric', month: 'long' })} - ${b.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })}`; })();
  const ev = S.meet.events === 'B' ? 'Panca' : S.meet.events === 'D' ? 'Stacco' : 'Powerlifting';
  return `<div class="pga"><div class="pga-h1">${esc(ev)} | ${esc(S.meet.name || '')}</div><div class="pga-h2">${esc([S.meet.place, dr].filter(Boolean).join(', '))} | Programma gara</div>${body}</div>`;
}
function ttIPF(n) {
  // solo gli eventi utili agli atleti, come nel programma gara FIPL: pesata (da 2 ore a 30 minuti prima) e inizio gara
  const st = hm(sessInfo(n).start);
  const r = (t, a, b) => ({ id: 't' + uid(), t, a: mh(a), b: mh(b) });
  return [r('Pesata', st != null ? st - 120 : null, st != null ? st - 30 : null), r('Inizio gara', st, null)];
}
let ttClip = null; // attività copiate da una sessione (restano finché non si ricarica la pagina)
function vProg() {
  const ss = orgSess();
  const card = n => { const tt = ttOf(n), si = sessInfo(n), raw = (S.meet.sess || {})[n] || {};
    const pick = (k, lab, cur, tip) => `<label title="${esc(tip)}">${lab}<select id="ps-${n}-${k}" data-psref="${n}|${k}"><option value="">${tt.length ? 'Riconosci da sola' : '—'}</option>${tt.map(e => `<option value="${e.id}" ${raw[k] === e.id ? 'selected' : ''}>${esc(e.t || 'Attività')}${ttTxt(e) ? ' · ' + esc(ttTxt(e)) : ''}</option>`).join('')}</select><small>${cur ? esc(cur) : 'non impostato'}</small></label>`;
    const head = `<div class="tt-sess"><label>Nome della sessione<input id="ps-${n}-name" data-ps="${n}|name" value="${esc(raw.name || '')}" placeholder="Es. Mattina"></label><label>Data<input id="ps-${n}-date" data-ps="${n}|date" type="date" value="${esc(raw.date || '')}"></label>${tt.length ? pick('weighRef', 'Pesata', si.weigh, 'L’orario della pesata che compare nelle stampe') + pick('startRef', 'Inizio gara', si.start, 'L’ora di inizio gara che compare nelle stampe') : `<label>Ora di inizio gara<input type="text" inputmode="numeric" maxlength="5" placeholder="hh:mm" autocomplete="off" class="tmi" id="ps-${n}-start" data-ps="${n}|start" value="${esc(raw.start || '')}"><small>serve a calcolare la timetable IPF</small></label>`}</div>`;
    return `<h2 class="ap-sec">${esc(sessTitle(n))}${si.date ? ` · ${esc(new Date(si.date).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }))}` : ''}</h2><div class="ap-list st-box"><div class="st-in">${head}
    ${tt.length ? `<table class="grid tt-t"><colgroup><col style="width:96px"><col style="width:24%"><col style="width:120px"><col style="width:120px"><col style="width:96px"><col><col style="width:118px"></colgroup><thead><tr><th></th><th>Attività</th><th>Inizio</th><th>Fine</th><th class="n">Durata</th><th>Note</th><th></th></tr></thead><tbody>${tt.map((e, i) => { const d = hm(e.b) != null && hm(e.a) != null ? hm(e.b) - hm(e.a) : null; return `<tr data-ttrow="${n}|${e.id}"><td class="tt-mv"><span class="tt-h" draggable="true" data-ttdrag="${n}|${e.id}" title="Trascina per spostare">⋮⋮</span><button class="tt-ar" data-act="ttmv" data-v="${n}|${e.id}|-1" ${i ? '' : 'disabled'} title="Sposta su" aria-label="Sposta su">↑</button><button class="tt-ar" data-act="ttmv" data-v="${n}|${e.id}|1" ${i < tt.length - 1 ? '' : 'disabled'} title="Sposta giù" aria-label="Sposta giù">↓</button></td><td><input id="tt-${n}-${e.id}-t" data-tt="${n}|${e.id}|t" value="${esc(e.t || '')}" placeholder="Attività"></td><td><input type="text" inputmode="numeric" maxlength="5" placeholder="hh:mm" autocomplete="off" class="tmi" id="tt-${n}-${e.id}-a" data-tt="${n}|${e.id}|a" value="${esc(e.a || '')}"></td><td><input type="text" inputmode="numeric" maxlength="5" placeholder="hh:mm" autocomplete="off" class="tmi" id="tt-${n}-${e.id}-b" data-tt="${n}|${e.id}|b" value="${esc(e.b || '')}"></td><td class="n">${d != null && d > 0 ? (d >= 60 ? Math.floor(d / 60) + ' h ' : '') + (d % 60 ? d % 60 + ' min' : '') : ''}</td><td><input id="tt-${n}-${e.id}-x" data-tt="${n}|${e.id}|x" value="${esc(e.x || '')}" placeholder="Dove, chi, cosa portare…"></td><td class="sr"><button class="tt-del ${arm === 'tt' + e.id ? 'arm' : ''}" data-act="ttdel" data-v="${n}|${e.id}" title="${arm === 'tt' + e.id ? 'Premi di nuovo per togliere l’attività' : 'Togli questa attività'}">${arm === 'tt' + e.id ? 'Conferma' : 'Togli'}</button></td></tr>`; }).join('')}</tbody></table>` : `<p class="note" style="margin-top:0">Nessuna attività. Puoi partire dalla timetable standard IPF: pesata e controllo attrezzatura da 2 ore a 30 minuti prima dell’inizio, riunione, le alzate e le premiazioni${si.start ? '' : ' (scrivi prima qui sopra l’ora di inizio gara, così gli orari si calcolano da soli)'}.</p>`}
    <div class="row"><button data-act="ttadd" data-v="${n}">+ Aggiungi attività</button>${tt.length ? '' : `<button class="primary" data-act="ttipf" data-v="${n}">Crea timetable IPF</button>`}<span class="tt-cp">${tt.length ? `<button data-act="ttcopy" data-v="${n}" title="Copia tutte le attività di questa sessione, da incollare in un’altra">${ttClip && ttClip.from === n ? 'Copiata ✓' : 'Copia sessione'}</button>` : ''}${ttClip && ttClip.from !== n ? `<button class="${arm === 'ttp' + n ? 'danger arm' : ''}" data-act="ttpaste" data-v="${n}" title="${tt.length ? 'Sostituisce le attività di questa sessione con quelle copiate' : 'Incolla le attività copiate'}">${arm === 'ttp' + n ? 'Conferma: sostituisci' : `Incolla da ${esc(sessTitle(ttClip.from))}`}</button>` : ''}</span></div></div></div>`; };
  const pr0 = ss.map(n => `<h2>${esc(sessTitle(n))}</h2><table><thead><tr><th>Attività</th><th>Inizio</th><th>Fine</th><th>Note</th></tr></thead><tbody>${ttOf(n).map(e => `<tr><td>${esc(e.t || '')}</td><td>${esc(e.a || '')}</td><td>${esc(e.b || '')}</td><td>${esc(e.x || '')}</td></tr>`).join('')}</tbody></table>`).join('');
  return shell(`<div class="ap-page st-page noprint"><div class="at-head"><h2>Timetable</h2><div class="afbar" style="margin:0"><button data-act="pzopen" title="Divide gli atleti in sessioni e gruppi per categoria e totale dichiarato e propone gli orari, come nelle nomination IPF/FIPL">Proponi orari</button><button class="primary" data-act="orgprint" title="Stampa il programma gara per gli atleti">Stampa / PDF</button></div></div><p class="note" style="margin-top:0">Gli orari di ogni sessione. Da qui li prendono le Stampe (pesata e inizio gara) e lo Staff (l’orario di ogni ruolo).</p>${S.lifters.length ? `<h2 class="ap-sec">Programma gara per gli atleti</h2><div class="ap-list st-box"><div class="st-in">${progAth()}<p class="note">È quello che esce con Stampa / PDF: giorni, sessioni, categorie, gruppi, pesata e inizio gara.</p></div></div>` : ''}${ss.map(card).join('')}</div>
  ${pzModal()}<section class="org-pr pga-pr">${progAth()}</section>`);
}
// "Proponi orari": divide gli atleti in sessioni e gruppi e propone gli orari, con la logica delle nomination
// FIPL/IPF: per categoria di peso, totali dichiarati crescenti (i più bassi alzano prima), gruppi da al massimo
// 14 atleti (IPF: obbligatori da 15), le categorie piccole si uniscono a quella vicina, pesata da 2 ore a 30 minuti prima
// "Proponi orari": stima come potrebbe essere il programma della gara dagli atleti iscritti e dalle loro categorie
// (logica delle nomination FIPL/IPF: totali dichiarati crescenti, al massimo 14 per gruppo, 2 gruppi per sessione,
// fino a 3 sessioni al giorno, pesata da 2 ore a 30 minuti prima). La proposta si può ritoccare a mano prima di applicarla
let pz = null;
const PZ_P = { max: 14, min: 10, gps: 2, sec: 60, spd: 3, gap: 15, first: '09:00', pm: '14:00', last: '21:00', mixg: true, sep: false, order: 'FM' };
const pzTot = l => +l.tot > 0 ? +l.tot : evs().reduce((s, L) => s + (+((l[L] || [])[0] || {}).w || 0), 0);
const pzWc = w => { const s = String(w || ''); return parseFloat(s) + (s.endsWith('+') ? 0.5 : 0); };
const pzSlot = t => { const h = hm(t); return h == null ? '' : h < 720 ? 'Mattina' : h < 1080 ? 'Pomeriggio' : 'Sera'; };
function pzGroups(p) {
  const ls = S.lifters.filter(l => l.wc && l.wc !== 'FC'), skip = S.lifters.filter(l => !l.wc || l.wc === 'FC');
  const eqs = [...new Set(ls.map(l => l.eq === 'E' ? 'E' : 'C'))];
  // 1. una "unità" per categoria (attrezzatura, sesso, peso), atleti dal totale dichiarato più basso
  const um = new Map();
  ls.forEach(l => { const k = `${l.eq === 'E' ? 'E' : 'C'}|${l.sex === 'F' ? 'F' : 'M'}|${l.wc}`; if (!um.has(k)) um.set(k, []); um.get(k).push(l); });
  const sxR = s => p.order === 'MF' ? (s === 'M' ? 0 : 1) : (s === 'F' ? 0 : 1);
  const idx = (s, w) => { const a = WC[s] || [], v = pzWc(w); const i = a.findIndex(x => v <= x); return i < 0 ? a.length : i; };
  let units = [...um].map(([k, a]) => { const [eq, sx, wc] = k.split('|'); return { eq, sx, wc, ls: a.slice().sort((x, y) => pzTot(x) - pzTot(y) || (x.lot ?? 999) - (y.lot ?? 999) || bySur(x, y)) }; });
  units.sort((a, b) => (a.eq === b.eq ? 0 : a.eq === 'C' ? -1 : 1) || (p.order === 'mix' ? idx(a.sx, a.wc) - idx(b.sx, b.wc) || sxR(a.sx) - sxR(b.sx) : sxR(a.sx) - sxR(b.sx) || pzWc(a.wc) - pzWc(b.wc)));
  // 2. categorie piccole (meno di p.min atleti) unite alla vicina con la stessa attrezzatura (es. 120+ con 120); se
  // p.mixg è attivo anche donne e uomini possono finire nello stesso gruppo (es. le ultime donne con i primi uomini)
  let bl = units.map(u => [u]); const sz = b => b.reduce((s, u) => s + u.ls.length, 0), same = (a, b) => a[0].eq === b[0].eq && (p.mixg && !p.sep ? true : a[0].sx === b[0].sx);
  for (let guard = 0; guard < 200; guard++) {
    const i = bl.findIndex((b, j) => sz(b) < p.min && ((bl[j - 1] && same(bl[j - 1], b)) || (bl[j + 1] && same(bl[j + 1], b)))); if (i < 0) break;
    const pv = bl[i - 1] && same(bl[i - 1], bl[i]) ? i - 1 : -1, nx = bl[i + 1] && same(bl[i + 1], bl[i]) ? i + 1 : -1;
    const j = pv < 0 ? nx : nx < 0 ? pv : sz(bl[pv]) <= sz(bl[nx]) ? pv : nx, a = Math.min(i, j);
    bl.splice(a, 2, [...bl[a], ...bl[a + 1]]);
  }
  // 3. gruppi: dentro un blocco prima la categoria più piccola intera, poi le altre; gruppi equilibrati, i più forti alla fine
  // se tutte le categorie del blocco entrano intere nei gruppi, restano intere (es. 69 donne | 76+84+84+ con i 59 uomini)
  const whole = (b, g) => { const n = sz(b), out = []; let cur = [], cs = 0, left = n;
    for (const u of b) { const t = left / (g - out.length); if (cur.length && g - out.length > 1 && Math.abs(cs + u.ls.length - t) > Math.abs(cs - t)) { out.push(cur); left -= cs; cur = []; cs = 0; } cur.push(u); cs += u.ls.length; }
    out.push(cur); return out.length === g && out.every(x => x.reduce((a, u) => a + u.ls.length, 0) <= p.max) ? out.map(x => x.flatMap(u => u.ls)) : null; };
  const blocks = bl.map(b => { const n = sz(b), g = Math.max(1, Math.ceil(n / p.max)), w = b.length > 1 && g > 1 ? whole(b, g) : null;
    if (w) return { sx: b[0].sx, eq: b[0].eq, gs: w };
    const us = b.slice().sort((x, y) => x.ls.length - y.ls.length || pzWc(x.wc) - pzWc(y.wc)), all = us.flatMap(u => u.ls), base = Math.floor(n / g), ex = n % g, gs = []; let k = 0;
    for (let i = 0; i < g; i++) { const c = base + (i >= g - ex ? 1 : 0); gs.push(all.slice(k, k + c)); k += c; }
    return { sx: b[0].sx, eq: b[0].eq, gs }; });
  // 4. sessioni: al massimo p.gps gruppi; una categoria grande si divide su più sessioni (i totali bassi prima)
  // le sessioni si riempiono per prime; una categoria che avanza un gruppo lo mette nell'ultima sessione, dove può
  // entrare anche una categoria piccola che segue (es. l'ultimo gruppo dei 93 con i 120). Un blocco che non entra
  // nella sessione corrente va nella sessione più recente che ha posto, altrimenti in una nuova
  const ss = [];
  const open = () => { const x = { gs: [], sx: new Set() }; ss.push(x); return x; };
  const fits = (x, m, sx) => x.gs.length + m <= p.gps && !(p.sep && x.sx.size && !x.sx.has(sx));
  blocks.forEach(b => {
    const m = b.gs.length;
    if (m > p.gps) { for (let k = 0; k < m; k += p.gps) { const x = open(); b.gs.slice(k, k + p.gps).forEach(g => x.gs.push(g)); x.sx.add(b.sx); } return; }
    let x = null; for (let i = ss.length - 1; i >= 0; i--) if (fits(ss[i], m, b.sx)) { x = ss[i]; break; }
    if (!x) x = open();
    b.gs.forEach(g => x.gs.push(g)); x.sx.add(b.sx);
  });
  return { ss: ss.map(s => s.gs), skip };
}
// orari: ogni sessione parte dopo la fine stimata della precedente più 15 minuti (alla mezz'ora), al massimo 3 al giorno
// e l'ultima entro le 21:00; con 2 sessioni in un giorno la seconda alle 14:00. Giorno e ora scelti a mano hanno la precedenza
function pzTimes(p, plan) {
  const d0 = new Date((S.meet.date || new Date().toISOString().slice(0, 10)) + 'T12:00:00'), A = evs().length, q30 = x => Math.ceil(x / 30) * 30;
  const first = hm(p.first), last = hm(p.last), pm = hm(p.pm);
  let day = 0, k = 0, prevEnd = null;
  const out = plan.map((s, i) => ({ i, s, gs: s.gs.map(g => g.map(findL).filter(Boolean)).filter(g => g.length) })).filter(x => x.gs.length).map(({ i, s, gs }) => {
    const N = gs.reduce((a, g) => a + g.length, 0), per = Math.round(N * 3 * p.sec / 60), br = gs.length > 1 ? 10 : 20, dur = A * per + (A - 1) * br;
    let st;
    if (s.fd != null && s.fd !== day) { day = s.fd; k = 0; st = first; }
    else { st = k ? q30(prevEnd + p.gap) : first; if (k && (k >= p.spd || st + dur > last)) { day++; k = 0; st = first; } }
    const auto = s.fs == null; if (!auto) st = s.fs;
    const o = { pi: i, day, sl: k, start: st, auto, N, per, br, dur, gs }; k++; prevEnd = st + dur; return o; });
  out.forEach((s, j) => { const nx = out[j + 1]; if (s.auto && s.sl === 1 && !(nx && nx.day === s.day) && s.start < pm) s.start = pm; });
  out.forEach((s, j) => { s.n = j + 1; const dt = new Date(d0); dt.setDate(dt.getDate() + s.day); s.date = dt.toISOString().slice(0, 10); s.weigh = [s.start - 120, s.start - 30];
    s.lifts = evs().map((L, x) => ({ L, a: s.start + x * (s.per + s.br), b: s.start + x * (s.per + s.br) + s.per })); s.end = s.lifts[A - 1].b; });
  const warns = [];
  const byDay = {}; out.forEach(s => (byDay[s.day] = byDay[s.day] || []).push(s));
  Object.values(byDay).forEach(a => { a.slice().sort((x, y) => x.start - y.start).forEach((s, j, z) => { const nx = z[j + 1]; if (nx && s.end > nx.start) warns.push(`La sessione ${s.n} finisce verso le ${mh(s.end)}, dopo l’inizio della sessione ${nx.n} (${mh(nx.start)}).`); }); });
  out.forEach(s => s.gs.forEach((g, j) => { if (g.length < 6) warns.push(`Sessione ${s.n}, gruppo ${j + 1}: ${g.length} ${g.length === 1 ? 'atleta' : 'atleti'}, scatta il tempo di compensazione IPF.`); }));
  return { out, warns };
}
const pzNew = () => { const r = pzGroups(PZ_P); return { plan: r.ss.map(gs => ({ gs: gs.map(g => g.map(l => l.id)), fs: null, fd: null })), skip: r.skip.length }; };
const pzCats = gs => { const eqs = new Set(S.lifters.map(l => l.eq === 'E' ? 'E' : 'C')), m = new Map(); gs.forEach(l => { const k = `${eqs.size > 1 ? (l.eq === 'E' ? 'Eq. ' : 'Cl. ') : ''}${l.sex === 'F' ? 'F' : 'M'} ${l.wc}`; m.set(k, (m.get(k) || 0) + 1); }); return [...m.keys()].join(' + '); };
function pzModal() {
  if (!pz) return '';
  if (pz.empty) return `<div class="modal noprint" role="dialog" aria-modal="true" aria-label="Proponi orari"><div class="modal-c pz pz-empty"><div class="modal-h"><h3>Proponi orari</h3></div>
  <p>Non ci sono ancora atleti in questa gara: senza atleti e categorie di peso non si possono preparare sessioni, gruppi e orari.</p>
  <p class="note">Importa le nomination in Atleti, oppure prova la funzione con 72 atleti di esempio generati a caso (finti: si tolgono poi da Impostazioni, Svuota gara).</p>
  <div class="modal-f"><button class="ap-btn sm" data-act="pzclose">Chiudi</button><button class="ap-btn sm" data-act="pzsample">Genera atleti di esempio</button><button class="ap-btn sm blue" data-act="pzatleti">Vai ad Atleti</button></div></div></div>`;
  const { out, warns } = pzTimes(PZ_P, pz.plan), started = S.lifters.some(l => evs().some(L => (l[L] || []).some(a => a.r != null)));
  const days = [...new Set(out.map(s => s.day))].sort((a, b) => a - b), maxD = Math.max(0, ...days) + 1;
  const dlab = (d, long) => { const s = out.find(x => x.day === d), dt = new Date(((s && s.date) || S.meet.date || new Date().toISOString().slice(0, 10)) + 'T12:00:00'); if (!s) dt.setDate(new Date((S.meet.date || new Date().toISOString().slice(0, 10)) + 'T12:00:00').getDate() + d); return dt.toLocaleDateString('it-IT', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' }); };
  const dOpt = (cur) => Array.from({ length: maxD + 1 }, (_, d) => `<option value="${d}" ${d === cur ? 'selected' : ''}>Giorno ${d + 1}</option>`).join('');
  const card = s => `<div class="pz-s"><div class="pz-sh"><b>Sessione ${s.n}</b><span>${pzSlot(mh(s.start))}</span><label class="pz-st" title="Ora di inizio: cambiala per spostare la sessione${s.auto ? '' : ' (svuota per tornare a quella proposta)'}"><input type="text" inputmode="numeric" maxlength="5" placeholder="hh:mm" autocomplete="off" class="tmi ${s.auto ? '' : 'man'}" id="pz-st-${s.pi}" data-pzst="${s.pi}" value="${mh(s.start)}" aria-label="Ora di inizio della sessione ${s.n}"></label><select class="pz-dd" id="pz-dd-${s.pi}" data-pzday="${s.pi}" aria-label="Giorno della sessione ${s.n}">${dOpt(s.day)}</select></div>
    <div class="pz-meta">Pesata ${mh(s.weigh[0])}–${mh(s.weigh[1])} · fine verso le ${mh(s.end)} · ${s.N} atleti</div>
    ${s.gs.map((g, j) => `<div class="pz-g"><span class="pz-gn">G${j + 1}</span><span class="pz-gc">${esc(pzCats(g))}</span><span class="pz-gk">${g.length}</span><select id="pz-mv-${s.pi}-${j}" data-pzmv="${s.pi}|${j}" aria-label="Sposta il gruppo ${j + 1} della sessione ${s.n}" title="Sposta il gruppo in un’altra sessione"><option value="">Sposta…</option>${out.filter(x => x.pi !== s.pi).map(x => `<option value="${x.pi}">In sessione ${x.n}</option>`).join('')}<option value="new">In una nuova sessione</option>${j ? '<option value="up">Prima nella sessione</option>' : ''}</select></div>`).join('')}</div>`;
  const grid = days.map(d => `<div class="pz-day"><h4>${esc(dlab(d, true))}</h4>${out.filter(s => s.day === d).sort((a, b) => a.start - b.start).map(card).join('')}</div>`).join('');
  return `<div class="modal noprint" role="dialog" aria-modal="true" aria-label="Proponi orari"><div class="modal-c pz"><div class="modal-h"><h3>Proponi orari</h3></div>
  <p class="note">Una stima di come potrebbe essere il programma della gara, fatta con gli atleti iscritti e le loro categorie. Puoi spostare i gruppi e cambiare giorno e ora delle sessioni, poi applicarla.</p>
  ${S.meet.date ? '' : '<p class="note">La gara non ha ancora una data (Impostazioni): il primo giorno è oggi.</p>'}
  <div class="pz-grid">${grid || '<p class="note">Nessun atleta ha ancora la categoria di peso.</p>'}</div>
  ${warns.length ? `<div class="pz-w">${warns.map(w => `<p>${esc(w)}</p>`).join('')}</div>` : ''}${pz.skip ? `<p class="note">${pz.skip} ${pz.skip === 1 ? 'atleta senza categoria resta' : 'atleti senza categoria restano'} dove ${pz.skip === 1 ? 'è' : 'sono'}.</p>` : ''}
  <div class="modal-f pz-f"><button class="ap-btn sm" data-act="pzreset" title="Rifà la proposta e toglie le modifiche a mano">Ricomincia</button><span class="note">${started ? '<b>La gara è già iniziata.</b> ' : ''}Applica sostituisce sessioni, gruppi e timetable; Annulla li rimette.</span><button class="ap-btn sm" data-act="pzclose">Chiudi</button><button class="ap-btn sm blue ${started && arm === 'pz' ? 'arm' : ''}" data-act="pzapply" ${out.length ? '' : 'disabled'}>${started && arm === 'pz' ? 'Conferma: applica' : 'Applica'}</button></div></div></div>`;
}
// modifiche a mano: sposta un gruppo, cambia ora o giorno di una sessione
function pzEdit(kind, key, v) {
  const P = pz.plan;
  if (kind === 'mv') { const [si, gi] = key.split('|').map(Number), src = P[si]; if (!src || !src.gs[gi] || v === '') return;
    if (v === 'up') { const g = src.gs.splice(gi, 1)[0]; src.gs.splice(gi - 1, 0, g); }
    else { const g = src.gs.splice(gi, 1)[0]; if (v === 'new') { const at = si + 1; P.splice(at, 0, { gs: [g], fs: null, fd: null }); } else P[+v].gs.push(g); } }
  if (kind === 'st') { const s = P[+key]; if (!s) return; const z = normTime(v); if (z === null) { toast('Orario non valido: scrivi per esempio 9:30 o 0930'); return; } s.fs = z ? hm(z) : null; }
  if (kind === 'day') { const s = P[+key]; if (s) s.fd = +v; }
  pz.plan = P.filter(s => s.gs.some(g => g.length));
}
function pzApply() {
  const r = pzTimes(PZ_P, pz.plan);
  mutate(() => {
    const sess = {}, tt = Object.assign({}, orgOf().tt || {}), old = new Set(Object.keys(tt));
    r.out.forEach(s => {
      s.gs.forEach((g, j) => g.forEach(l => { const x = findL(l.id); if (x) x.flight = flKey(s.n, j + 1); }));
      sess[s.n] = Object.assign({}, (S.meet.sess || {})[s.n] || {}, { name: pzSlot(mh(s.start)), date: s.date, start: mh(s.start), weighRef: '', startRef: '' });
      const e = (t, a, b, x) => ({ id: 't' + uid(), t, a: mh(a), b: b == null ? '' : mh(b), x: x || '' });
      tt[s.n] = [e('Pesata', s.weigh[0], s.weigh[1]), e('Inizio gara', s.start, null)];
      old.delete(String(s.n));
    });
    const keep = new Set(S.lifters.map(l => String(flParts(l.flight)[0])));
    old.forEach(k => { if (!keep.has(k)) delete tt[k]; });
    Object.keys(S.meet.sess || {}).forEach(k => { if (!sess[k] && keep.has(k)) sess[k] = S.meet.sess[k]; });
    S.meet.sess = sess; S.org = Object.assign({}, orgOf(), { tt });
    const f = flights(); if (!f.includes(S.cur.flight)) S.cur.flight = f[0] || '1-1'; delete S.cur.pin; delete S.ret;
  });
  pz = null; arm = null; render(); toast('Sessioni, gruppi e timetable aggiornati. Annulla per tornare indietro.');
}
function vImpost() {
  const m = S.meet, f = (k, l, t = 'text') => `<label>${l}<input id="m-${k}" data-m="${k}" type="${t}" value="${esc(m[k] || '')}"></label>`;
  const sec = (t, inner, cls = '') => inner ? `<h2 class="ap-sec">${t}</h2><div class="ap-list st-box ${cls}">${inner}</div>` : '';
  const row = (t, d, ctl) => `<div class="srow"><div class="srow-t"><b>${t}</b>${d ? `<span>${d}</span>` : ''}</div><div class="srow-c">${ctl}</div></div>`;
  const evNote = m.events === 'B' ? 'Solo panca: la panca vale come totale e gli IPF Points usano i coefficienti GL ufficiali della panca.' : m.events === 'D' ? 'Solo stacco: lo stacco vale come totale; gli IPF Points usano i coefficienti del powerlifting.' : 'Regolamento IPF/FIPL: categorie IPF, minuto per alzata, decisione 2 giudici su 3, bilanciere 20 kg con fermi da 2,5 kg.';
  const gara = `<div class="st-in"><div class="grid2">${f('name', 'Nome della gara')}${f('date', 'Data', 'date')}${f('place', 'Luogo')}<label>Specialità<select id="m-events" data-m="events"><option value="SBD" ${!['B', 'D'].includes(m.events) ? 'selected' : ''}>Powerlifting (squat, panca, stacco)</option><option value="B" ${m.events === 'B' ? 'selected' : ''}>Solo panca (single lift)</option><option value="D" ${m.events === 'D' ? 'selected' : ''}>Solo stacco (single lift)</option></select></label></div><p class="note">${evNote}</p></div>`;
  const team = `<div class="st-in"><div class="grid2"><label>Classifiche<select id="m-teamMode" data-m="teamMode"><option value="sex" ${m.teamMode !== 'all' ? 'selected' : ''}>Separate: donne e uomini</option><option value="all" ${m.teamMode === 'all' ? 'selected' : ''}>Unica per tutti</option></select></label><label>Posizioni con punti propri (1–50)<input id="tp-len" data-tplen type="number" min="1" max="50" value="${teamPts().length}"></label><label>Punti a ogni altro atleta con il totale<input id="m-teamRest" data-tnum="teamRest" inputmode="decimal" value="${esc(teamRest())}"></label><label>Atleti che contano per squadra (0 = tutti)<input id="m-teamMax" data-tnum="teamMax" type="number" min="0" max="99" value="${esc(teamMax())}"></label></div>
    <div class="tpts">${teamPts().map((x, i) => `<label><span>${i + 1}°</span><input id="tp-${i}" data-tp="${i}" inputmode="decimal" value="${esc(x)}" aria-label="Punti per il ${i + 1}° posto"></label>`).join('')}</div>
    <div class="row"><button data-act="tpreset">Ripristina punteggio IPF</button><span class="note">12-9-8-7-6-5-4-3-2, poi 1 a ogni altro atleta con il totale; contano i migliori 5.</span></div></div>`;
  const staff = staffCard() ? `<div class="st-in">${staffCard()}</div>` : '';
  const guide = isBoss() ? row('Guida alla preparazione', 'Ti accompagna passo passo: dati, atleti, sessioni e orari, cartellini, staff, giudici, stampe, schermi e gara.', '<button data-act="gdstart">Apri la guida</button>') : '';
  const dev = guide + row('Suggerimenti sui pulsanti', 'Vale solo per questo computer o telefono: ognuno dello staff sceglie per sé.', `<label class="sw"><input type="checkbox" id="pref-tips" data-pref="tips" ${tipsOn() ? 'checked' : ''} aria-label="Mostra i suggerimenti quando passi sopra ai pulsanti"><i></i></label>`);
  const backup = row('Copia backup', 'Copia tutta la gara come testo, da salvare dove vuoi.', '<button data-act="exp">Copia backup</button>')
    + `<div class="srow col"><div class="srow-t"><b>Ripristina backup</b><span>Incolla un backup copiato prima e premi Ripristina: sostituisce la gara attuale.</span></div><textarea id="json" placeholder="Incolla qui il backup"></textarea><div class="row" style="margin:0"><button data-act="imp">Ripristina</button><span id="jmsg" class="note"></span></div></div>`
    + row('Atleti di esempio', 'Carica una gara finta per provare tutte le schermate.', '<button data-act="sample">Carica</button>');
  const danger = row('Svuota gara', 'Toglie tutti gli atleti e i risultati, la gara resta.', `<button class="danger ${arm === 'reset' ? 'arm' : ''}" data-act="reset">${arm === 'reset' ? 'Conferma: svuota tutto' : 'Svuota'}</button>`)
    + (isBoss() ? row('Elimina gara', 'Cancella per sempre la gara, gli atleti e i risultati. Non si può annullare.', `<button class="danger ${arm === 'delmeet' ? 'arm' : ''}" data-act="delmeet">${arm === 'delmeet' ? 'Conferma: elimina per sempre' : 'Elimina'}</button>`) : '');
  return shell(`<div class="ap-page st-page"><header class="ap-head"><h1>Impostazioni</h1><p>Dati della gara, punteggio a squadre, staff e backup.</p></header>
  ${sec('Gara', gara)}${sec('Regole automatiche', row('Tempo di compensazione', 'Regolamento IPF: nei gruppi con meno di 6 atleti, a fine giro parte da solo il conto alla rovescia (1 minuto con 5 atleti, 2 con 4, 3 con 3 o meno). Finisce da solo; puoi anche fermarlo dalla Pausa in Gara.', `<label class="sw"><input type="checkbox" id="m-comp" data-mb="compOff" data-inv="1" ${m.compOff ? '' : 'checked'} aria-label="Tempo di compensazione automatico"><i></i></label>`))}${sec('Classifica a squadre', team)}${sec('Staff', staff)}${sec('Su questo dispositivo', dev)}${sec('Dati e backup', backup)}${sec('Zona pericolosa', danger, 'danger-box')}</div>`);
}
const nextLabel = () => { const nb = queue()[0] ? [S.cur.lift, S.cur.flight] : nextBlock(); return nb ? `${LN[nb[0]]} · ${flLabel(nb[1])}` : ''; };
// dischi per lato raggruppati, con il pallino del colore: "25(3) · 10 · 2,5" per gli spotter
function plateGroups(w) {
  const ps = plan(w); if (!ps.length) return '';
  const g = []; ps.forEach(p => { const x = g.find(z => z[0] === p); if (x) x[1]++; else g.push([p, 1]); });
  return g.map(([p, n]) => `<span class="pg"><i style="background:${PCOL[p][0]}"></i>${esc(fmt(p))}${n > 1 ? `<small>(${n})</small>` : ''}</span>`).join('');
}
// tabellone (come quello di LiftingCast): atleta e peso in alto a sinistra, mezzo bilanciere a destra,
// riga del successivo con i dischi, in basso minuto e luci grandi con il cartellino sotto
function vTab() {
  const b = brk();
  if (b.on) return `${backLink()}<div class="tb tb-brk"><div class="tb-h"><span>${esc(S.meet.name)}</span><span></span></div><div class="brk-big"><span>${brkTitle(b)}</span><b data-brk-clock>${clkL(brkMs())}</b>${b.comp ? `<p>Gruppo di ${b.cn} atleti · poi ${esc(brkNext(b))}</p>` : nextLabel() ? `<p>A seguire: ${esc(nextLabel())}</p>` : ''}</div></div>`;
  const s = subject(), q = queue(), L = S.cur.lift;
  if (!s) return `${backLink()}<div class="tb"><div class="tb-done">${S.lifters.length ? 'In attesa del prossimo gruppo' : esc(S.meet.name)}</div></div>`;
  const nx = q.find(x => x.l.id !== s.l.id);
  const lts = showOn() ? S.show.lights : [null, null, null];
  const light = x => `<div class="tbx-lt"><span class="tbx-c ${x ? (x.v ? 'w' : 'r') : ''}"></span><span class="tbx-card ${x && !x.v && x.c ? esc(x.c) : ''}"></span></div>`;
  return `${backLink()}<div class="tbx">${banner()}
  <section class="tbx-top"><div class="tbx-who">
    <div class="tbx-nm" data-fit>${esc(s.l.name)}</div>
    ${s.l.team ? `<div class="tbx-team">${esc(s.l.team)}</div>` : ''}
    <div class="tbx-meta"><b>${LN[s.L]} ${s.n + 1}</b> · ${esc(cat(s.l))}</div>
    <div class="tbx-next">${nx ? `<span class="tbx-nk">Successivo</span><b>${esc(nx.l.name)}</b><span class="tbx-nw">${nx.w == null ? '—' : esc(fmt(nx.w)) + ' kg'}</span><span class="tbx-pg">${nx.w != null ? plateGroups(nx.w) : ''}</span>` : '<span class="tbx-nk">Ultimo atleta del gruppo</span>'}</div>
  </div>${S.hold ? '<div class="tbx-hold"><b>Cambio chiamata</b><span>Non caricare il bilanciere</span></div>' : `<div class="tbx-bar">${plateSide(s.w, 2.8) || `<p class="tbx-none">${esc(loadText(s.w))}</p>`}</div>
  <div class="tbx-w"><b>${esc(fmt(s.w))}<small>kg</small></b></div>`}</section>
  <section class="tbx-low"><div class="tbx-clk ${S.clock.run ? 'run' : ''}" data-clock>${clk(remMs())}</div><div class="tbx-lts">${lts.map(light).join('')}</div></section></div>`;
}
// overlay atleta (stile Sheffield): nome e categoria sopra; sotto icona, i tre tentativi dell'alzata, i migliori di S/P/St
// e a destra minuto o luci. Il riquadro "Se valida" entra da destra quando cambia l'atleta in pedana, resta 10 s ed esce
const OVIF_IN = 1000, OVIF_STAY = 10000, OVIF_ALL = OVIF_IN * 2 + OVIF_STAY;
let ovIf = { k: null, t: 0 };
const AB3 = { S: 'SQ', B: 'PA', D: 'ST' };
function rankWith(l, sub) {
  // posizione in categoria (somma delle migliori valide), con l'atleta "l" sostituito da "sub"
  const k = catKey(l), ls = S.lifters.filter(x => !x.absent && !unranked(x) && catKey(x) === k).map(x => x.id === l.id ? sub : x).filter(x => !bombed(x) && subtotal(x) > 0);
  ls.sort((a, b) => subtotal(b) - subtotal(a) || (a.bw ?? 999) - (b.bw ?? 999) || (tDone(a) - tDone(b) || 0) || (a.lot ?? 999) - (b.lot ?? 999));
  const i = ls.findIndex(x => x.id === l.id); return i < 0 ? null : i + 1;
}
function ifValidRows(s) {
  if (s.w == null || unranked(s.l)) return null;
  const l = s.l, L = s.L, c = JSON.parse(JSON.stringify(l));
  c[L][s.n] = Object.assign({}, c[L][s.n], { w: s.w, r: true, t: Date.now() });
  const pos = x => x == null ? '—' : x + '°', kg = x => x ? fmt(x) : '—';
  const rows = [['Posizione', pos(rankWith(l, l)), pos(rankWith(l, c))]];
  const full = evs().every(x => best(c, x) > 0);
  rows.push(['Totale', kg(subtotal(l)), kg(subtotal(c))]);
  if (full) rows.push(['IPF Points', gl(l) ? gl(l).toFixed(2) : '—', gl(c).toFixed(2)]);
  return rows;
}
function vOverlay() {
  const b = brk(), ic = '<div class="ova-ic"><img src="/favicon.png" alt="RecMeet"></div>';
  // in pausa l'overlay atleta sparisce: il conto alla rovescia è nell'overlay timer
  if (b.on) return backLink();
  const s = subject(); if (!s) return backLink();
  const L = s.L, a = s.l[L] || [];
  const att = (x, i) => { const cur = i === s.n && x.r == null; const cl = x.r === true ? 'ok' : x.r === false ? 'ko' : cur ? 'cur' : x.auto ? 'prop' : ''; return `<span class="ova-a ${cl}">${x.w == null ? '—' : esc(fmt(x.w))}</span>`; };
  const catTxt = [s.l.wc && s.l.wc !== 'FC' ? s.l.wc + ' kg' : '', s.l.div, s.l.eq === 'E' ? 'EQ' : ''].filter(Boolean).join(' · ');
  const sbd = evs().map(x => `<span class="${x === L ? 'on' : ''}"><i>${AB3[x]}</i>${best(s.l, x) ? `<b>${esc(fmt(best(s.l, x)))}</b>` : '<em></em>'}</span>`).join('');
  // riquadro "Se valida": solo prima della decisione, quando cambia chi è in pedana
  let ifH = '';
  if (!showOn()) {
    const k = s.l.id + '|' + L + '|' + s.n;
    if (k !== ovIf.k) ovIf = { k, t: Date.now() };
    const e = Date.now() - ovIf.t, rows = e < OVIF_ALL ? ifValidRows(s) : null;
    if (rows) ifH = `<div class="ova-if" style="animation-delay:-${e}ms"><div class="ova-if-h">Se valida</div>${rows.map(([t, x, y]) => `<div class="ova-if-r"><span>${esc(t)}</span><b>${esc(x)}<i>→</i>${esc(y)}</b></div>`).join('')}</div>`;
  }
  return `${backLink()}<div class="ova"><div class="ova-top"><div class="ova-nm">${esc(s.l.name)}</div>${catTxt ? `<div class="ova-cat">${esc(catTxt)}</div>` : ''}</div><div class="ova-bar">${ic}<div class="ova-atts"><small>${LN[L]}</small>${a.slice(0, Math.max(3, a.length)).map(att).join('<i class="ova-sep"></i>')}</div><div class="ova-sbd">${sbd}</div>${showOn() ? `<div class="ova-r">${lightsHTML(S.show.lights)}</div>` : ''}</div></div>${ifH}`;
}
// overlay top 10: classifica provvisoria della categoria dell'atleta in pedana
// categoria per la classifica live: senza categoria di peso (es. prima della pesata o gare solo con l'assoluta) si usano tutti i pesi della divisione
const catKey = l => [l.sex, l.eq, l.div, l.wc || '*'].join('|');
const subtotal = l => evs().reduce((s, L) => s + best(l, L), 0);
const bombed = l => evs().some(L => l[L].every(a => a.r === false));
const kg1 = w => Number(w).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
// classifica live della categoria: totale parziale (somma delle migliori alzate fatte);
// chi non ha ancora un'alzata valida va in fondo, con il peso chiamato
function liveRank(k) {
  const L = S.cur.lift;
  // peso che chiamerà: solo se confermato dal cartellino; quello proposto in automatico non si mostra (dopo una nulla è comunque uguale all'ultimo)
  const called = l => { const a = l[L] || [], n = a.findIndex(x => x.r == null); if (n < 0) return null; if (a[n].w != null && !a[n].auto) return a[n].w; return n > 0 ? a[n - 1].w : null; };
  // entrano chi ha già un risultato e chi è nel flight in pedana (con il peso che chiamerà); gli altri flight compaiono quando hanno alzato
  return S.lifters.filter(l => l.wc !== 'FC' && !l.absent && catKey(l) === k && ((l.flight || '1-1') === S.cur.flight || subtotal(l) > 0 || bombed(l))).map(l => ({ l, sub: bombed(l) ? 0 : subtotal(l), out: bombed(l), call: called(l) }))
    .sort((a, b) => (a.out - b.out) || b.sub - a.sub || (b.sub ? 0 : (b.call ?? 0) - (a.call ?? 0)) || (a.l.bw ?? 999) - (b.l.bw ?? 999) || (tDone(a.l) - tDone(b.l) || 0) || (a.l.lot ?? 999) - (b.l.lot ?? 999));
}
// significato dei cartellini per alzata (regolamento IPF 2.9): rosso = motivo 1, blu = motivo 2, giallo = motivo 3
const CARDS = {
  S: { r: 'Profondità insufficiente', b: 'Ginocchia non bloccate, doppio rimbalzo o discesa durante la risalita', y: 'Piedi mossi, segnali non rispettati, contatto degli assistenti o bilanciere lasciato cadere' },
  B: { r: 'Bilanciere non portato al petto o gomiti non sotto le spalle', b: 'Discesa durante la spinta o braccia non distese', y: 'Segnali non rispettati, bilanciere affondato o posizione cambiata (testa, spalle, glutei, mani)' },
  D: { r: 'Ginocchia non bloccate o spalle non indietro a fine alzata', b: 'Discesa del bilanciere o appoggio sulle cosce', y: 'Bilanciere abbassato prima del segnale, non accompagnato o piedi mossi' },
};
const CARDN = { r: 'rosso', b: 'blu', y: 'giallo' };
// pannello in basso a destra con le luci e, se nulla, il motivo secondo il colore del cartellino
function ovLights() {
  if (!showOn()) return '';
  const sh = S.show, l = findL(sh.id), age = Date.now() - sh.t, cards = [...new Set((sh.lights || []).filter(x => !x.v && x.c).map(x => x.c))];
  return `<div class="ovl ${sh.good ? 'g' : 'n'}" style="animation-delay:-${age}ms"><div class="ovl-lts">${(sh.lights || []).map((x, i) => `<span class="lt ${x.v ? 'w' : 'r'}" style="animation-delay:${Math.max(-age, i * 140 - age)}ms">${!x.v && x.c ? `<i class="${esc(x.c)}"></i>` : ''}</span>`).join('')}</div>${cards.length ? `<ul class="ovl-why">${cards.map(c => `<li><i class="${c}"></i><span><b>Cartellino ${CARDN[c]}</b>${esc((CARDS[sh.L] || {})[c] || '')}</span></li>`).join('')}</ul>` : ''}</div>`;
}
// overlay top 10, sequenza dopo la decisione: la riga si allunga a destra, compaiono le tre luci,
// spariscono, la riga rientra e solo dopo (OVK_HOLD) la classifica si aggiorna e l'atleta scorre al nuovo posto
// tempi tutti uguali: ogni passaggio dura OVK_U (1 s), le luci restano accese 2 passaggi
// 0-1 riquadro si apre · 1-2 luci e colore della prova · 2-4 luci accese · 4-5 luci si spengono · 5-6 riquadro si chiude
// 6-7 chili si chiudono · 7-8 spostamenti in classifica · 8-9 atleta successivo e i suoi chili
const OVK_U = 1000, OVK_HOLD = 7 * OVK_U, OVK_NEXT = 8 * OVK_U;
// l'overlay tiene in evidenza l'atleta appena giudicato finché non ha finito di spostarsi, poi passa al successivo
const ovkKeep = () => !!(S.show && Date.now() - S.show.t < OVK_NEXT && findL(S.show.id));
const ovkHold = () => showOn() && Date.now() - S.show.t < OVK_HOLD;
function vOvClass() {
  let undo = null;
  if (ovkHold()) { const l = findL(S.show.id), x = l && l[S.show.L] && l[S.show.L][S.show.n]; if (x && x.r != null) { undo = [x, x.r]; x.r = null; } }
  try { return vOvClass0(); } finally { if (undo) undo[0].r = undo[1]; }
}
function vOvClass0() {
  const q0 = queue()[0], s = ovkKeep() ? { l: findL(S.show.id), n: S.show.n, w: S.show.w, L: S.show.L } : q0 ? Object.assign({}, q0, { L: S.cur.lift }) : null; if (!s || s.l.wc === 'FC') return backLink();
  const k = catKey(s.l), L = s.L, all = liveRank(k);
  let rows = all.slice(0, 10);
  if (!rows.some(r => r.l.id === s.l.id)) { const me = all.find(r => r.l.id === s.l.id); if (me) rows = rows.slice(0, 9).concat(me); }
  // come nelle grafiche IPF: nella riga dell'atleta in pedana la posizione indica dove arriverebbe se il tentativo fosse valido
  let projPos = null, dir = '–';
  if (!ovkKeep() && s.w != null && !bombed(s.l)) {
    const p = subtotal(s.l) - best(s.l, L) + Math.max(best(s.l, L), +s.w);
    const ov = r => r.sub || r.call || 0; // chi non ha ancora alzato conta con il peso che chiamerà, come nella classifica provvisoria
    projPos = 1 + all.filter(r => r.l.id !== s.l.id && !r.out && (ov(r) > p || (ov(r) === p && (r.l.bw ?? 999) < (s.l.bw ?? 999)))).length;
    const now = all.findIndex(r => r.l.id === s.l.id) + 1;
    // ▲ se con la valida sale (o se non ha ancora un'alzata valida), ▼ se scende, trattino se la posizione non cambia
    dir = !subtotal(s.l) || projPos < now ? '▲' : projPos > now ? '▼' : '–';
  }
  const body = rows.map(r => {
    // l'atleta appena giudicato smette di essere evidenziato quando finisce la sua sequenza (prima degli spostamenti)
    const me = r.l.id === s.l.id && !(ovkKeep() && !ovkHold() && S.show.id === r.l.id);
    // posizione provvisoria per tutti: chi non ha ancora un risultato è messo in base al peso che chiamerà
    const pos = r.out ? '' : all.indexOf(r) + 1;
    const posHtml = me && projPos ? `<span class="ovk-p proj">${projPos}<i class="${dir === '▲' ? 'up' : dir === '▼' ? 'dn' : 'eq'}">${dir}</i></span>` : `<span class="ovk-p">${pos}</span>`;
    const val = r.out ? 'FG' : r.sub ? kg1(r.sub) : r.call != null ? kg1(r.call) : '';
    // i chili sotto l'atleta: dopo le luci si chiudono, e durante lo spostamento non ci sono più
    const judged = ovkKeep() && S.show.id === r.l.id, sAge = judged ? Date.now() - S.show.t : 0;
    const strip = me && !(judged && !ovkHold()) ? `<div class="ovk-att ${judged ? 'closing' : ''}" data-id="att-${r.l.id}" style="${judged ? `animation-delay:${6 * OVK_U - sAge}ms` : ''}">${s.l[L].map((a, n) => [a, n]).filter(([a]) => a.w != null && !(a.auto && a.r == null)).map(([a, n]) => { const now = judged && n === S.show.n && a.r == null; return `<span class="${now ? (S.show.good ? 'g turn' : 'n turn') : a.r === true ? 'g' : a.r === false ? 'n' : 'c'}" ${now ? `style="animation-delay:${OVK_U - sAge}ms"` : ''}>${esc(kg1(a.w).replace(/,0$/, ''))}</span>`; }).join('')}</div>` : '';
    const age = showOn() ? Date.now() - S.show.t : 0, lts = me && ovkHold() && S.show.id === r.l.id ? `<span class="ovk-lts" style="animation-delay:-${age}ms">${(S.show.lights || []).map((x, i) => `<i class="${x.v ? 'w' : 'r'}" style="animation-delay:${OVK_U - age}ms, ${4 * OVK_U - age}ms"></i>`).join('')}</span>` : '';
    // uscita (6-7 s): la riga si stringe, perde il colore e i chili spariscono; entrata del successivo (8-9 s): l'esatto opposto
    const nAge = S.show ? Date.now() - S.show.t - OVK_NEXT : 1e9, leave = me && judged && ovkHold(), enter = me && !ovkKeep() && nAge >= 0 && nAge < OVK_U;
    return `<li data-id="${r.l.id}" data-v="${esc(val)}" style="${leave ? `animation-delay:${6 * OVK_U - sAge}ms` : enter ? `animation-delay:-${nAge}ms` : ''}" class="${me ? 'me' : ''} ${leave ? 'leaving' : ''} ${enter ? 'entering' : ''} ${lts ? 'haslt' : ''} ${r.out || !r.sub ? 'dim' : ''}">${posHtml}<span class="ovk-n">${esc(r.l.name)}</span><span class="ovk-v ${r.out ? 'fc' : ''}" ${r.out ? 'title="Fuori gara: tre nulle in un’alzata"' : ''}>${val}</span>${lts}</li>${strip}`;
  }).join('');
  return `${backLink()}<div class="ovk"><div class="ovk-title">${s.l.wc ? `<b>${esc(s.l.wc)}</b><span>${esc(s.l.div)}</span>` : `<b>${esc(s.l.div)}</b><span>tutte le categorie</span>`}</div><div class="ovk-sub">Classifica provvisoria</div><ol>${body}</ol></div>${ovLights()}`;
}
// animazioni dell'overlay top 10: chi sale o scende scorre al nuovo posto, chi entra arriva da sinistra, i chili cambiati lampeggiano
function flipCapture() {
  if (R.v !== 'overlay-classifica' && R.v !== 'gara') return null;
  const m = new Map();
  document.querySelectorAll('.ovk [data-id], .ft tr[data-id]').forEach(e => m.set(e.dataset.id, { top: e.getBoundingClientRect().top, v: e.dataset.v }));
  return m;
}
function flipPlay(prev) {
  if (!prev || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ease = 'cubic-bezier(.22,.9,.24,1)';
  document.querySelectorAll('.ovk [data-id], .ft tr[data-id]').forEach(e => {
    const was = prev.get(e.dataset.id), top = e.getBoundingClientRect().top;
    if (e.tagName === 'TR') { if (was && Math.abs(was.top - top) > 1) e.animate([{ transform: `translateY(${was.top - top}px)` }, { transform: 'none' }], { duration: 450, easing: ease }); return; }
    if (!was) { if (e.classList.contains('ovk-att')) e.animate([{ height: '0px', opacity: 0 }, { height: '40px', opacity: 1 }], { duration: OVK_U, easing: 'cubic-bezier(.4,0,.2,1)' }); else e.animate([{ opacity: 0, transform: 'translateX(-28px)' }, { opacity: 1, transform: 'none' }], { duration: OVK_U, easing: 'cubic-bezier(.4,0,.2,1)' }); return; }
    const d = was.top - top;
    if (Math.abs(d) > 1) e.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: OVK_U, easing: 'cubic-bezier(.4,0,.2,1)' });
    if (was.v !== undefined && e.dataset.v !== undefined && was.v !== e.dataset.v) { const v = e.querySelector('.ovk-v'); if (v) v.animate([{ color: '#ff5d61', transform: 'scale(1.12)' }, { color: '', transform: 'none' }], { duration: OVK_U, easing: ease }); }
  });
}
// overlay timer: conto alla rovescia della pausa e prossimo evento; vuoto se non c'è una pausa
// schermata per lo speaker (IPF 6.2a: annuncia il peso richiesto e il nome dell'atleta), da proiettare in sala
// ordine di chiamata per il backstage: chi è in pedana, chi si prepara e l'ordine di ingresso;
// verso la fine del gruppo (ultimo giro, ultimi 5 o pausa) compare anche il gruppo successivo
const CH_SOON = 5;

function chList(q, L, live, compact) {
  if (!q.length) return '<p class="ch-empty">Nessun tentativo in attesa</p>';
  let lastN = -1;
  // liste lunghe (gruppi da 10 in su): righe compatte, così tutto il gruppo sta in uno schermo
  return `<ol class="ch-list ${compact ? 'many' : ''}">${q.map((x, i) => {
    const sep = x.n !== lastN ? `<li class="ch-sep">${PROVE[x.n] || x.n + 1 + 'ª prova'}${x.n === 0 && !live ? ' · ingressi' : ''}</li>` : ''; lastN = x.n;
    const st = live ? (i === 0 ? 'now' : i === 1 ? 'deck' : '') : '';
    const tag = { now: 'In pedana', deck: 'Successivo' }[st] || '';
    return sep + `<li class="ch-row ${st}"><span class="ch-pos">${i + 1}</span><span class="ch-nm">${tag ? `<em class="ch-tag">${tag}</em>` : ''}<b>${esc(x.l.name || 'Senza nome')}</b><small>${esc(x.l.team || '')}</small></span><span class="ch-lot"><small>Cart.</small>${esc(x.l.lot ?? '—')}</span><span class="ch-att">${LN[L]} ${x.n + 1}${x.rep ? ' · ripete' : ''}<small>${esc(rackTxt(x.l, L))}</small></span><span class="ch-w ${x.auto ? 'prop' : ''}">${x.w == null ? '—' : esc(fmt(x.w))}<small>${x.w == null ? '' : 'kg'}</small></span></li>`;
  }).join('')}</ol>${q.some(x => x.auto) ? '<p class="ch-note">In corsivo: peso proposto, ancora da confermare con il cartellino.</p>' : ''}`;
}
function vChiamata() {
  const L = S.cur.lift, F = S.cur.flight, q = queue(), c = q[0], b = brk(), nf = nextFlight();
  const soon = !!nf && (b.on || !q.length || q.length <= CH_SOON || q.every(x => x.n >= 2));
  const nq = soon ? queue(nf[0], nf[1]) : [];
  const head = `<header class="ch-h"><div><span class="ch-meet"><span class="ch-logo">${LOGO}</span>${esc(S.meet.name)}</span><b>${LN[L]} · ${esc(flLabel(F))}</b>${c ? `<span class="ch-round">${PROVE[c.n] || c.n + 1 + 'ª prova'} · ${q.length} in attesa</span>` : ''}</div>${b.on ? `<div class="ch-clk brk"><small>La gara inizierà tra</small><span data-brk-clock>${clkL(brkMs())}</span></div>` : c ? `<div class="ch-clk ${S.clock.run ? 'run' : ''}"><small>${S.clock.run ? 'Tempo in corso' : 'Minuto'}</small><span data-clock>${clk(remMs())}</span></div>` : ''}</header>`;
  const cur = `<section class="ch-col"><h2>${q.length ? 'Ordine di ingresso' : `${LN[L]} · ${esc(flLabel(F))} completato`}</h2>${q.length ? chList(q, L, true, q.length > (nq.length ? 6 : 9)) : ''}</section>`;
  const next = nq.length ? `<section class="ch-col ch-nextg"><h2>Gruppo successivo <span>${LN[nf[0]]} · ${esc(flLabel(nf[1]))}</span></h2>${chList(nq, nf[0], false, nq.length > 6)}<p class="ch-note">Ordine provvisorio: segue le aperture dichiarate e può cambiare con i cambi peso.</p></section>` : '';
  return `<div class="ch ${next ? 'two' : ''}">${banner()}${head}<div class="ch-body">${q.length ? cur : ''}${next}${!q.length && !next ? cur : ''}</div></div>`;
}
// speaker: un gobbo. Solo le frasi da leggere: chi è sul bilanciere, chi si prepara, chi viene dopo;
// a fine gruppo e in pausa, l'annuncio dell'intervallo
// righe che devono stare su una sola riga (gobbo dello speaker): si rimpicciolisce il testo finché ci sta
// si ricalcola anche quando cambia la larghezza del riquadro (caricamento dei font, immagini, finestra)
const fitRO = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(es => es.forEach(x => fitOne(x.target))) : null;
function fitOne(e) {
  e.style.fontSize = '';
  let f = parseFloat(getComputedStyle(e).fontSize), n = 0;
  while (e.scrollWidth > e.clientWidth + 1 && f > 14 && n++ < 40) { f *= 0.95; e.style.fontSize = f + 'px'; }
}
function fitLines() {
  document.querySelectorAll('[data-fit]').forEach(e => { if (fitRO && !e._ro) { e._ro = 1; fitRO.observe(e); } });
  document.querySelectorAll('[data-fit]').forEach(e => {
    e.style.fontSize = '';
    let f = parseFloat(getComputedStyle(e).fontSize), n = 0;
    while (e.scrollWidth > e.clientWidth + 1 && f > 14 && n++ < 40) { f *= 0.95; e.style.fontSize = f + 'px'; }
  });
}
addEventListener('resize', () => fitLines());
if (document.fonts) { if (document.fonts.ready) document.fonts.ready.then(() => fitLines()); document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', () => fitLines()); }
function vSpeaker() {
  const L = S.cur.lift, F = S.cur.flight, q = queue(), c = q[0], b = brk();
  const who = x => `<b>${esc(x.l.name)}</b>`;
  // rack e sicure: solo come dato, non da leggere
  const rk = x => { const t = rackTxt(x.l, L); return t ? `<span class="spk-data">${t.split(' · ').map(z => `<i>${esc(z)}</i>`).join('')}</span>` : ''; };
  const brkMin = Math.max(1, Math.round((b.on && b.dur ? b.dur : b.rem || 600000) / 60000));
  // dopo la pausa si riparte con: il blocco in corso (se non è finito) o il successivo; se non c'è più niente, le premiazioni
  const nb = c ? [L, F] : nextBlock();
  const ART = { S: 'lo squat', B: 'la panca', D: 'lo stacco' };
  const resume = nb ? ART[nb[0]] : null;
  // gruppo appena cominciato dopo la fine del precedente: si annuncia l'intervallo
  const fresh = c && !S.lifters.some(l => (l.flight || '1-1') === F && !l.absent && (l[L] || []).some(a => a.r != null)) && blocks().findIndex(([x, y]) => x === L && y === F) > 0;
  const head = `<header class="spk-h"><div><span class="spk-meet"><span class="ch-logo">${LOGO}</span>${esc(S.meet.name)}</span><b>${LN[L]}</b></div>${b.on ? `<div class="spk-clk brk"><small>${brkTitle(b)}</small><span data-brk-clock>${clkL(brkMs())}</span></div>` : c ? `<div class="spk-clk ${S.clock.run ? 'run' : ''}"><small>${S.clock.run ? 'Tempo in corso' : 'Minuto'}</small><span data-clock>${clk(remMs())}</span></div>` : ''}</header>`;
  let body;
  if (b.on || !c) {
    const msg = b.on && b.comp ? `Tempo di compensazione: il gruppo ha ${b.cn} atleti, quindi prima del ${esc(brkNext(b))} ${Math.round((b.dur || 0) / 60000) === 1 ? 'c’è 1 minuto' : `ci sono ${Math.round((b.dur || 0) / 60000)} minuti`} di attesa, come prevede il regolamento IPF.` : resume ? `Il gruppo è terminato. Ci saranno ${brkMin} minuti di intervallo, poi la gara riprenderà con ${resume}.` : 'La gara è terminata. A breve le premiazioni.';
    body = `<section class="spk-say"><p class="spk-l now">${msg}</p>${c ? `<p class="spk-l">Si prepari ${who(c)}</p>` : ''}${q[1] ? `<p class="spk-l dim">A seguire ${who(q[1])}</p>` : ''}</section>`;
  } else {
    body = `<section class="spk-say">${fresh ? `<p class="spk-l ann">Il gruppo precedente è terminato: dopo ${brkMin} minuti di intervallo la gara riprende con ${ART[L]}.</p>` : ''}
      ${S.hold ? '<p class="spk-l now">Attendere: cambio chiamata in corso</p>' : ''}<div class="spk-cur" ${S.hold ? 'hidden' : ''}><p class="spk-l now" data-fit>Bilanciere caricato a <b class="spk-kg">${c.w == null ? '—' : esc(fmt(c.w)) + ' kg'}</b> per ${who(c)}</p>${rk(c) || c.rep ? `<div class="spk-dl">${c.rep ? '<span class="spk-data"><i class="rep">Ripete la prova</i></span>' : ''}${rk(c)}</div>` : ''}</div>
      ${q[1] ? `<p class="spk-l">Si prepari ${who(q[1])}${rk(q[1])}</p>` : '<p class="spk-l dim">Ultimo atleta del gruppo</p>'}
      ${q[2] ? `<p class="spk-l dim">A seguire ${who(q[2])}</p>` : ''}</section>`;
  }
  return `<div class="spk">${banner()}${head}${body}${showOn() ? `<div class="spk-lights">${lightsHTML(S.show.lights, 'xl')}</div>` : ''}</div>`;
}
function vOvTimer() {
  const b = brk(); if (!b.on) return '';
  const nb = queue()[0] ? [S.cur.lift, S.cur.flight] : nextBlock();
  const pct = b.dur ? Math.max(0, Math.min(100, brkMs() / b.dur * 100)) : 100;
  return `<div class="ovt ${b.comp ? 'comp' : ''}">${b.comp ? '<small class="ovt-k">Tempo di compensazione</small>' : ''}<b data-brk-clock>${clkL(brkMs())}</b><i class="ovt-bar"><i data-brk-bar style="width:${pct.toFixed(1)}%"></i></i><span>${b.comp ? `A seguire: ${esc(brkNext(b))}` : `A seguire: ${nb ? esc(LN[nb[0]]) : 'Premiazioni'}`}</span></div>`;
}
function vJudge(seat) {
  const pos = ['', 'laterale sinistro', 'centrale', 'laterale destro'][seat];
  const head = `<header><b>Giudice ${seat}</b> <span class="jd-pos">${pos}</span>${!isOwner() && judgePin() ? '<button class="jd-out" data-act="jout">Esci</button>' : ''}</header>`;
  if (!isOwner() && judgePin() && seatBusy()) return `<div class="jd">${head}<div class="jd-busy"><b>Postazione già in uso</b><p>Il Giudice ${seat} è collegato da un altro dispositivo. Un solo dispositivo per postazione: chiedi alla regia di farlo uscire, poi riprova.</p><button data-act="jout">Esci</button></div></div>`;
  if (!judgePin()) {
    if (isOwner()) return `${backLink()}<div class="jd">${head}<p>Caricamento del PIN…</p></div>`;
    return `<div class="jd">${head}<form class="jpin" id="f-pin"><p>Inserisci il PIN dei giudici che ti ha dato l’organizzatore.</p><input id="pin" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required aria-label="PIN"><button>Entra</button>${jmsg ? `<p class="msg">${esc(jmsg)}</p>` : ''}</form></div>`;
  }
  const c = queue()[0], b = brk();
  let body = '<p>In attesa del prossimo atleta.</p>';
  if (b.on) body = `<div class="jd-brk"><span>${esc(b.label)}</span><b data-brk-clock>${clkL(brkMs())}</b>${nextLabel() ? `<small>A seguire: ${esc(nextLabel())}</small>` : ''}</div>`;
  else if (c && c.w != null) {
    const k = key(c.l, S.cur.lift, c.n), mine = V[seat] && V[seat].k === k ? V[seat] : null;
    body = `<div class="jd-who">${esc(c.l.name)} · ${esc(fmt(c.w))} kg<small>${LN[S.cur.lift]} · ${c.n + 1}° tentativo · cartellino ${esc(c.l.lot ?? '—')}</small></div>${mine ? `<div class="jd-sent ${mine.v ? 'g' : 'n'}">Voto inviato: ${mine.v ? 'Valida' : 'Nulla'}<button data-act="unvote">Cambia voto</button></div>` : `<button class="jd-good" data-act="vote" data-v="1">VALIDA</button><div class="jd-bad"><button data-act="vote" data-v="0" data-c="r">Nulla<span style="background:#7a0a0e"></span></button><button data-act="vote" data-v="0" data-c="b">Nulla<span style="background:#2f74e0"></span></button><button data-act="vote" data-v="0" data-c="y">Nulla<span style="background:#f2c230"></span></button></div><ul class="jd-leg" aria-label="Significato dei cartellini per ${LN[S.cur.lift].toLowerCase()}">${[['r', '#7a0a0e', 'Rosso'], ['b', '#2f74e0', 'Blu'], ['y', '#f2c230', 'Giallo']].map(([k, col, t]) => `<li><i style="background:${col}"></i><span><b>${t}</b> ${esc(CARDS[S.cur.lift][k])}</span></li>`).join('')}</ul>`}`;
  }
  const last = showOn() ? `<div style="display:flex;align-items:center;gap:14px"><span>Ultima decisione:</span>${lightsHTML(S.show.lights)}</div>` : '';
  return `${backLink()}<div class="jd">${head}${jmsg ? `<p class="msg">${esc(jmsg)}</p>` : ''}${body}${last}</div>`;
}
function pubStatus() {
  if (!pub.on) return '';
  const at = pub.at ? new Date(pub.at).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
  const busy = pub.mult > 1.01, slow = pubMode() !== 'normal' || busy;
  // in automatico il rallentamento ha un motivo preciso: pausa o gara ferma
  const why = busy || !S.auto ? ' · aggiornamenti rallentati per il molto pubblico' : pubMode() === 'slow' ? ' · pausa: aggiorno ogni 30 secondi' : pubMode() === 'min' ? ' · gara ferma: aggiorno ogni 2 minuti' : '';
  const t = pub.err ? 'Collegamento lento: riprovo tra poco' + (at ? ` · ultimo aggiornamento ${at}` : '') : (at ? `Aggiornato alle ${at}` : '') + (slow ? why : '');
  return t ? `<p class="pub-st ${pub.err || slow ? 'slow' : ''}">${esc(t)}</p>` : '';
}
// tabellone pubblico di un flight: ordine di chiamata letto dal basso, come in regia
// piazzamento attuale nella categoria, in base alle prove già fatte (somma delle migliori alzate valide);
// chi non ha ancora un'alzata valida o ha tre nulle in un'alzata non ha posizione
function catPosMap() {
  const g = new Map(), m = new Map();
  for (const l of S.lifters) { if (l.absent || unranked(l) || bombed(l) || !subtotal(l)) continue; const k = catKey(l); if (!g.has(k)) g.set(k, []); g.get(k).push(l); }
  for (const ls of g.values()) ls.sort((a, b) => subtotal(b) - subtotal(a) || (a.bw ?? 999) - (b.bw ?? 999) || (tDone(a) - tDone(b) || 0) || (a.lot ?? 999) - (b.lot ?? 999)).forEach((l, i) => m.set(l.id, i + 1));
  return m;
}
function boardHTML(L, F, title) {
  const q = queue(L, F), qi = new Map(q.map((x, i) => [x.l.id, i])), c = L === S.cur.lift && F === S.cur.flight ? q[0] : null;
  const rows = S.lifters.filter(l => (l.flight || '1-1') === F && !l.absent).sort((a, b) => (qi.has(b.id) ? qi.get(b.id) : 1e6 + (b.lot ?? 999)) - (qi.has(a.id) ? qi.get(a.id) : 1e6 + (a.lot ?? 999)));
  if (!rows.length) return '';
  const ev = evs(), NA = attN(rows, L), PM = catPosMap(), AM = absMap();
  return `<section class="card board"><h3>${title}</h3><div class="scroll"><table class="rt grid pubb"><colgroup><col style="width:46px"><col><col style="width:22%"><col style="width:60px">${Array.from({ length: NA }, () => '<col style="width:80px">').join('')}${ev.map(() => '<col style="width:64px">').join('')}<col style="width:72px"><col style="width:58px"><col style="width:80px"><col style="width:58px"></colgroup><thead><tr><th class="n">Cart.</th><th>Atleta</th><th>Categoria</th><th class="n">BW</th>${Array.from({ length: NA }, (_, i) => `<th class="n">${LN[L]} ${i + 1}</th>`).join('')}${ev.map(x => `<th class="n">Best ${LN[x].slice(0, 2).toUpperCase()}</th>`).join('')}<th class="n">Totale</th><th class="n" title="Piazzamento attuale nella categoria, in base alle prove già fatte">Pos.</th><th class="n" title="IPF Points (formula IPF GL): servono per la classifica assoluta. Si calcolano quando l’atleta ha un’alzata valida in ogni prova">IPF Points</th><th class="n" title="Posizione nella classifica assoluta della sua divisione, per IPF Points">Ass.</th></tr></thead><tbody>${rows.map(l => `<tr class="${c && c.l.id === l.id ? 'cur' : ''}"><td class="n">${esc(l.lot ?? '—')}</td><td><b>${esc(l.name)}</b><span class="tries">${esc([l.team, ageOf(l) !== '' ? ageOf(l) + ' anni' : ''].filter(Boolean).join(' · '))}</span></td><td>${esc(catS(l))}</td><td class="n">${esc(fmt(l.bw))}</td>${Array.from({ length: NA }, (_, i) => l[L][i] || { w: null }).map(x => `<td class="n att-p ${x.r === true ? 'ok' : x.r === false ? 'ko' : ''}">${x.w == null ? '' : esc(fmt(x.w))}</td>`).join('')}${ev.map(x => `<td class="n">${best(l, x) ? esc(fmt(best(l, x))) : '—'}</td>`).join('')}<td class="n tot">${total(l) ? esc(fmt(total(l))) : '—'}</td><td class="n pos">${PM.has(l.id) ? PM.get(l.id) + '°' : '—'}</td><td class="n">${gl(l) ? gl(l).toFixed(2) : '—'}</td><td class="n">${AM.has(l.id) ? AM.get(l.id) + '°' : '—'}</td></tr>`).join('')}</tbody></table></div></section>`;
}
// blocco successivo in ordine cronologico
function nextFlight() { const b = blocks(), k = b.findIndex(([L, F]) => L === S.cur.lift && F === S.cur.flight); return k >= 0 && k < b.length - 1 ? b[k + 1] : null; }
const vPub = () => { const c = queue()[0], b = brk(), nf = nextFlight(); return `<header class="pub-h"><h1>${esc(S.meet.name)}</h1><p>${esc([S.meet.place, S.meet.date && new Date(S.meet.date).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })].filter(Boolean).join(' · '))}</p>${b.on ? `<span class="live">${esc(b.label)} · si riprende tra <span data-brk-clock>${clkL(brkMs())}</span></span>` : c ? `<span class="live">● In pedana: ${esc(c.l.name)} · ${LN[S.cur.lift]} ${esc(fmt(c.w))} kg</span>` : ''}${pubStatus()}</header><main class="wrap">${S.lifters.length ? boardHTML(S.cur.lift, S.cur.flight, `In pedana · ${LN[S.cur.lift]} · ${esc(flLabel(S.cur.flight))}`) + (nf ? boardHTML(nf[0], nf[1], `A seguire · ${LN[nf[0]]} · ${esc(flLabel(nf[1]))}`) : '') : '<div class="card empty"><h2>Nessun atleta</h2></div>'}</main>`; };
const vNoAccess = () => topbar() + `<main class="home"><h1>Regia riservata</h1><p class="lead">${session && !isAnon() ? 'Questa gara appartiene a un altro account.' : 'Per gestire la gara accedi con l’account dell’organizzatore.'} Se fai parte dello staff (Meet Director, desk, speaker), entra con il PIN staff che ti ha dato l’organizzatore.</p>
  <form class="card auth" id="f-staff"><h3 style="margin:0">Entra come staff</h3><label>Il tuo nome e ruolo<input id="sf-n" required maxlength="60" autocomplete="name" value="${esc(staffF.name || '')}" placeholder="Marco · Meet Director"></label><label>PIN staff<input id="sf-p" required inputmode="numeric" autocomplete="off" maxlength="8" pattern="\\d{8}" placeholder="8 cifre"></label><button class="primary" ${staffF.busy ? 'disabled' : ''}>Entra nella regia</button>${staffF.msg ? `<p class="msg">${esc(staffF.msg)}</p>` : ''}</form>
  <div class="row">${session && !isAnon() ? '' : '<a href="/"><button>Accedi come organizzatore</button></a>'}<a href="${href('risultati')}"><button>Vedi i risultati</button></a><a href="${href('tabellone')}"><button>Tabellone</button></a></div></main>`;

// se si preme un pulsante mentre un campo appena modificato perde il fuoco, il ridisegno aspetta il rilascio:
// altrimenti il pulsante viene sostituito a metà clic e il clic va perso (es. "Togli" subito dopo aver scritto)
let ptrDown = false, renderLater = false;
addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('button,[data-act]')) ptrDown = true; }, true);
const ptrUp = () => { if (!ptrDown) return; setTimeout(() => { ptrDown = false; if (renderLater) { renderLater = false; render(); } }, 0); };
addEventListener('pointerup', ptrUp, true); addEventListener('pointercancel', ptrUp, true);
function render() {
  if (ptrDown) { renderLater = true; return; }
  if (S.cur && !/^\d+-\d+$/.test(S.cur.flight || '')) S.cur.flight = migFl(S.cur.flight);
  const a = document.activeElement, id = a && a.id && a.type !== 'file' && $('#app').contains(a) ? a.id : null, val = id ? a.value : null;
  let ss = null; try { ss = id ? a.selectionStart : null; } catch (e) {}
  let html, cls;
  if (R.home) { html = vHome(); cls = 'r-home'; }
  else if (loadErr) { html = topbar() + `<main class="home"><h1>Ops</h1><p class="lead">${esc(loadErr)}</p><a href="/"><button>Torna all’inizio</button></a></main>`; cls = 'r-home'; }
  else if (!meet) { html = `<div class="center"><p>${pub.on && pub.err ? 'La classifica non risponde in questo momento. Riprovo da solo tra poco…' : 'Caricamento della gara…'}</p></div>`; cls = 'r-' + R.v; }
  else {
    const v = R.v;
    cls = 'r-' + (v.startsWith('overlay') ? 'overlay' : v) + (v === 'overlay-verde' ? ' green' : '');
    if (REGIA.includes(v) && !isOwner()) html = vNoAccess();
    else html = { gara: vGara, atleti: vAtleti, classifiche: vClass, schermi: vSchermi, impostazioni: vImpost, tabellone: vTab, overlay: vOverlay, 'overlay-verde': vOverlay, 'overlay-classifica': vOvClass, 'overlay-timer': vOvTimer, speaker: vSpeaker, chiamata: vChiamata, controlli: () => { pr.doc = 'controlli'; return vStampe(); }, staff: vStaff, giudici: vGiudici, programma: vProg, stampe: vStampe, risultati: vPub, giudice: () => vJudge(R.seat) }[v]();
  }
  document.body.className = cls + ((R.home || loadErr || (meet && (REGIA.includes(R.v) || R.v === 'risultati'))) ? ' sheet' : '');
  const fp = flipCapture();
  // la tabella Atleti scorre dentro il suo riquadro: ne conservo la posizione quando la pagina si ridisegna
  const scO = $('.at-scroll'), scT = scO ? scO.scrollTop : 0, scL = scO ? scO.scrollLeft : 0;
  $('#app').innerHTML = html;
  const scN = $('.at-scroll'); if (scN) { scN.scrollTop = scT; scN.scrollLeft = scL; }
  // titolo, filtri e barra della selezione restano fissi in alto: la tabella prende lo spazio che resta
  guideAfter();
  const orgTop = $('.org-top'); if (orgTop) { const hd = $('header.top'), th = $('.org-t thead'); const h = (hd ? hd.offsetHeight : 46); document.documentElement.style.setProperty('--org-top', (h + orgTop.offsetHeight) + 'px'); document.documentElement.style.setProperty('--org-hd', h + 'px'); document.documentElement.style.setProperty('--org-th', (th ? th.offsetHeight : 34) + 'px'); }
  const atTop = $('.at-top'); if (atTop) { const hd = $('header.top'); document.documentElement.style.setProperty('--at-top', ((hd ? hd.offsetHeight : 46) + atTop.offsetHeight) + 'px'); }
  flipPlay(fp);
  fitLines();
  document.title = meet && !R.home ? `${S.meet.name} · RecMeet` : 'RecMeet';
  if (id) { const n = document.getElementById(id); if (n && n.tagName !== 'BUTTON') { if ((n.tagName === 'INPUT' && !['file', 'checkbox', 'radio'].includes(n.type)) || n.tagName === 'TEXTAREA') n.value = val; n.focus(); try { if (ss != null) n.setSelectionRange(ss, ss); } catch (e) {} } }
}
function onRoute() { arm = null; jmsg = ''; const was = R && R.v, wasSeat = R && R.seat; R = parse(); if (was === 'giudice' && (R.v !== 'giudice' || R.seat !== wasSeat)) jLogout(wasSeat); if (was === 'atleti' && R.v !== 'atleti' && meet) cleanEmpty(); if (R.home) { unsubscribe(); jLeave(); meet = null; render(); } else if (!meet || meet.slug !== R.slug) loadMeet(R.slug); else if (!isOwner() && (R.v === 'risultati') !== pub.on) loadMeet(R.slug); else { if (!isOwner()) { if (onlyVisible() && document.hidden) unsubscribe(); else subscribe(); } render(); checkVotes(); } scrollTo(0, 0); }

/* ---------- eventi ---------- */
document.addEventListener('click', e => {
  const th = !e.target.closest('[data-act], .help, input, select') && e.target.closest('th[data-sort]');
  if (th) { ACT.sort(th.dataset.sort); return; }
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) { const f = ACT[b.dataset.act]; if (f) f(b.dataset.v, b, e); if (arm && !['del', 'reset', 'delmeet', 'ttdel', 'ttpaste', 'staffdel', 'staffleave', 'lotdraw', 'pzapply'].includes(b.dataset.act)) { arm = null; render(); } return; }
  const a = e.target.closest('a[href^="/"]');
  if (a && !a.target && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) { e.preventDefault(); nav(a.getAttribute('href')); }
});
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (d.org) { const v = t.value.trim(), key = d.org; setTimeout(() => { mutate(() => { const o = orgOf(), c = Object.assign({}, o.c || {}); if (v) c[key] = v; else delete c[key]; S.org = Object.assign({}, o, { c }); }); if (v) orgWarn(key, v); }, 0); return; }
  if (d.tt) { const [n, id, f] = d.tt.split('|'); let v = t.value.trim(); if (f === 'a' || f === 'b') { const z = normTime(v); if (z === null) { toast('Orario non valido: scrivi per esempio 9:30 o 0930'); render(); return; } v = z; } setTimeout(() => mutate(() => { const o = orgOf(), tt = Object.assign({}, o.tt || {}); tt[n] = (tt[n] || []).map(e => e.id === id ? Object.assign({}, e, { [f]: v }) : e); S.org = Object.assign({}, o, { tt }); }), 0); return; }
  if (d.orgref !== undefined) { const [k, n, id] = d.orgref.split('|'), ref = t.value; setTimeout(() => mutate(() => setRoleTimes(k, n, a => a.map(x => x.id !== id ? x : ref ? { id, l: x.l, ref } : { id, l: x.l, a: roleTimes(k, n).find(z => z.id === id)?.a || '', b: roleTimes(k, n).find(z => z.id === id)?.b || '' }))), 0); return; }
  if (d.orgh) { const [k, n, id, f] = d.orgh.split('|'); let v = t.value.trim(); if (f !== 'l') { v = normTime(v); if (v === null) { toast('Orario non valido: scrivi per esempio 9:30 o 0930'); render(); return; } } setTimeout(() => mutate(() => setRoleTimes(k, n, a => a.map(x => { if (x.id !== id) return x; if (f === 'l') return Object.assign({}, x, { l: v }); const r = roleTimes(k, n).find(z => z.id === id) || {}; return { id, l: x.l, a: f === 'a' ? v : r.a || '', b: f === 'b' ? v : r.b || '' }; }))), 0); return; }
  if (d.orgt) { const v = t.value.trim(); setTimeout(() => mutate(() => { const o = orgOf(); S.org = Object.assign({}, o, { x: (o.x || []).map(x => x.k === d.orgt ? Object.assign({}, x, { t: v }) : x) }); }), 0); return; }
  if (d.orgadd !== undefined && t.value) { const g = t.value, nk = uid(); mutate(() => { const o = orgOf(); S.org = Object.assign({}, o, { x: [...(o.x || []), { k: 'x' + nk, g, t: '', n: 1 }] }); }); setTimeout(() => { const e = document.getElementById('orgt-x' + nk); if (e) { e.scrollIntoView({ block: 'center', behavior: 'smooth' }); e.focus(); } }, 80); return; }
  if (d.pref === 'tips') { try { localStorage.setItem('rm-tips', t.checked ? 'on' : 'off'); } catch (err) {} tipHide(); toast(t.checked ? 'Suggerimenti sui pulsanti attivi' : 'Suggerimenti sui pulsanti disattivati'); return; }
  if (d.w) {
    const [id, L, si] = d.w.split('|'), i = +si, v = num(t.value); let warn = '';
    mutate(() => {
      const l = findL(id), a = l[L], x = a[i];
      if (i === 3 && v == null && x.r == null) { a.length = 3; return; }
      // peso cancellato: il tentativo torna da fare e sparisce l'esito; se il successivo era solo proposto, si svuota anche quello
      if (v == null) { x.w = null; x.r = null; delete x.t; delete x.rep; delete x.auto; const nx = a[i + 1]; if (nx && nx.auto && nx.r == null) { nx.w = null; delete nx.auto; } S.decl = (S.decl || []).filter(z => !(z.id === id && z.L === L)); return; }
      // cambio di un tentativo già consegnato: il regolamento IPF ne permette 1 sull'apertura, 2 sul terzo stacco, nessuno sugli altri
      if (x.w != null && !x.auto && x.r == null && +x.w !== v) {
        x.ch = (x.ch || 0) + 1; const mx = chgMax(L, i), nm = `${LN[L]} ${i + 1} di ${l.name}`;
        if (x.ch > mx) warn = mx ? `Attenzione: ${nm} è al ${x.ch}° cambio, il regolamento IPF ne permette ${mx}.` : `Attenzione: per il regolamento IPF ${nm} non si può cambiare dopo la consegna del cartellino. Va bene solo se stai correggendo un errore di battitura.`;
        else if (mx === 2) warn = `${nm}: cambio ${x.ch} di 2.`;
      }
      x.w = v; delete x.auto; S.decl = (S.decl || []).filter(z => !(z.id === id && z.L === L && z.n === i));
    });
    if (warn) toast(warn);
  }
  else if (d.cf !== undefined && t.tagName === 'SELECT') { cf[d.cf] = t.value; render(); }
  else if (d.pr !== undefined) { pr[d.pr] = t.value; render(); }
  else if (pz && (d.pzmv || d.pzst || d.pzday)) { if (d.pzmv) pzEdit('mv', d.pzmv, t.value); else if (d.pzst) pzEdit('st', d.pzst, t.value); else pzEdit('day', d.pzday, t.value); render(); }
  else if (d.mb) { mutate(() => { S.meet[d.mb] = d.inv ? !t.checked : t.checked; }); }
  else if (d.psref) { const [n, k] = d.psref.split('|'); mutate(() => { const o = Object.assign({}, S.meet.sess || {}); o[n] = Object.assign({}, o[n] || {}, { [k]: t.value }); S.meet.sess = o; }); }
  else if (d.ps) { const [n, k] = d.ps.split('|'); mutate(() => { const o = Object.assign({}, S.meet.sess || {}); o[n] = Object.assign({}, o[n] || {}, { [k]: t.value }); S.meet.sess = o; }); }
  else if (d.fl) { const [id, part] = d.fl.split('|'); mutate(() => { const l = findL(id); if (!l) return; const p = flParts(l.flight); p[+part] = +t.value; l.flight = flKey(p[0], p[1]); }); }
  else if (d.f && d.f.endsWith('|lot')) {
    // il cartellino è unico: se il numero è già di un altro atleta non lo accetto
    const id = d.f.split('|')[0], v = num(t.value), other = v != null && S.lifters.find(x => x.id !== id && x.lot != null && +x.lot === +v);
    if (other) { toast(`Il cartellino ${fmt(v)} è già di ${other.name || 'un altro atleta'}: ogni atleta deve averne uno diverso.`); const l = findL(id); t.value = l && l.lot != null ? l.lot : ''; t.classList.add('dup'); return; }
    mutate(() => { const l = findL(id); if (l) l.lot = v; });
  }
  else if (d.f) { const [id, f] = d.f.split('|'); mutate(() => { const l = findL(id); if (l) l[f] = t.type === 'checkbox' ? t.checked : f === 'bw' || f === 'lot' || f === 'tot' ? num(t.value) : f === 'flight' ? (t.value.trim().toUpperCase() || 'A') : t.value; }); }
  else if (d.o) { const [id, L] = d.o.split('|'); mutate(() => { const l = findL(id); if (l && l[L][0].r == null) l[L][0].w = num(t.value); }); }
  else if (d.m) { mutate(() => { S.meet[d.m] = t.value; if (d.m === 'events') S.cur.lift = evs()[0]; }); }
  else if (t.id === 'sel-flight') mutate(() => { S.cur.flight = t.value; delete S.cur.pin; delete S.ret; });
  else if (d.af && d.af !== 'q') { af[d.af] = t.value; render(); }
  else if (d.rf !== undefined && t.id === 'rf') { rf = t.value; render(); }
  else if (d.sel) { if (t.checked) selIds.add(d.sel); else selIds.delete(d.sel); render(); }
  else if (d.selall) { const ids = [...document.querySelectorAll('.at [data-sel]')].map(e => e.dataset.sel); ids.forEach(id => t.checked ? selIds.add(id) : selIds.delete(id)); render(); }
  else if (t.id === 'lc-rep') lcRep = t.checked;
  else if (t.id === 'lc-file') {
    const f = t.files && t.files[0]; if (f) lcLoad(f);
  }
  else if (d.aw) { const [id, k] = d.aw.split('|'); mutate(() => { const l = findL(id); if (!l) return; const a = (l.awx || []).filter(x => x !== k); if (t.checked) a.push(k); l.awx = a; }); }
  else if (d.tp !== undefined) { const v = num(t.value); mutate(() => { const a = teamPts().slice(); a[+d.tp] = v == null ? 0 : v; S.meet.teamPts = a; }); }
  else if (d.tnum) { const v = num(t.value); mutate(() => { S.meet[d.tnum] = v == null ? 0 : v; }); }
  else if (d.tplen !== undefined) { const n = Math.max(1, Math.min(50, Math.round(num(t.value) || 1))); mutate(() => { const a = teamPts().slice(0, n); while (a.length < n) a.push(0); S.meet.teamPts = a; }); }
  else if (d.brk === 'label') mutate(() => { S.brk = Object.assign(brk(), { label: t.value.trim() || 'Pausa' }); });
  else if (d.clkset === 'a') { const r = parseDur(t.value, 1000); clkEdit = false; if (r != null && isOwner()) { S.clock = S.clock.run ? { run: true, end: Date.now() + r, rem: 0 } : { run: false, end: 0, rem: r }; save(); } else render(); }
  else if (d.clkset === 'b') { const r = parseDur(t.value, 60000); if (r != null) mutate(() => { const b = brk(); S.brk = b.on && b.run ? Object.assign(b, { end: Date.now() + r }) : Object.assign(b, { rem: r }); }); else render(); }
});
// timetable: trascina una riga per cambiarne l'ordine
let ttDrag = null;
document.addEventListener('dragstart', e => { const h = e.target.closest && e.target.closest('[data-ttdrag]'); if (!h) return; ttDrag = h.dataset.ttdrag; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', ttDrag); } catch (x) {} const tr = h.closest('tr'); if (tr) { tr.classList.add('tt-dragging'); try { e.dataTransfer.setDragImage(tr, 20, 16); } catch (x) {} } });
document.addEventListener('dragover', e => { if (!ttDrag) return; const tr = e.target.closest && e.target.closest('[data-ttrow]'); if (!tr || tr.dataset.ttrow.split('|')[0] !== ttDrag.split('|')[0]) return; e.preventDefault(); document.querySelectorAll('.tt-over-a,.tt-over-b').forEach(x => x.classList.remove('tt-over-a', 'tt-over-b')); const r = tr.getBoundingClientRect(); tr.classList.add(e.clientY < r.top + r.height / 2 ? 'tt-over-a' : 'tt-over-b'); });
document.addEventListener('drop', e => {
  if (!ttDrag) return; const tr = e.target.closest && e.target.closest('[data-ttrow]'); if (!tr) return; e.preventDefault();
  const [n, id] = ttDrag.split('|'), [n2, id2] = tr.dataset.ttrow.split('|'), before = tr.classList.contains('tt-over-a'); ttDrag = null;
  if (n !== n2 || id === id2) { render(); return; }
  mutate(() => { const o = orgOf(), tt = Object.assign({}, o.tt || {}), a = [...(tt[n] || [])], i = a.findIndex(x => x.id === id); if (i < 0) return; const [it] = a.splice(i, 1); let j = a.findIndex(x => x.id === id2); if (j < 0) return; if (!before) j++; a.splice(j, 0, it); tt[n] = a; S.org = Object.assign({}, o, { tt }); });
});
document.addEventListener('dragend', () => { if (ttDrag !== null) { ttDrag = null; } document.querySelectorAll('.tt-dragging,.tt-over-a,.tt-over-b').forEach(x => x.classList.remove('tt-dragging', 'tt-over-a', 'tt-over-b')); });
// incolla più nomi (uno per riga) in una casella dello staff: riempie le caselle sotto della stessa sessione
document.addEventListener('paste', e => {
  const t = e.target, d = t && t.dataset; if (!d || !d.org) return;
  const txt = (e.clipboardData || window.clipboardData).getData('text'); if (!/[\r\n\t]/.test(txt.trim())) return;
  e.preventDefault();
  const vals = txt.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map(r => r.split('\t')[0].trim());
  const n = d.org.split('|')[2], ins = [...document.querySelectorAll('[data-org]')].filter(x => x.dataset.org.split('|')[2] === n), k = ins.indexOf(t);
  mutate(() => { const o = orgOf(), c = Object.assign({}, o.c || {}); vals.forEach((v, i) => { const x = ins[k + i]; if (!x) return; if (v) c[x.dataset.org] = v; else delete c[x.dataset.org]; }); S.org = Object.assign({}, o, { c }); });
  toast(`${Math.min(vals.length, ins.length - k)} nomi incollati`);
});
document.addEventListener('toggle', e => { const t = e.target; if (t.tagName === 'DETAILS' && t.id) { if (t.open) openDetails.add(t.id); else openDetails.delete(t.id); } }, true);
// orari: si scrivono solo le cifre (0930) e i due punti compaiono da soli (09:30); con 4 cifre si passa a "Fine"
document.addEventListener('input', e => {
  const t = e.target; if (!t.classList || !t.classList.contains('tmi')) return;
  // si possono scrivere anche i due punti (o il punto): 9:30, 9.30; senza, le cifre si dividono da sole (0930 → 09:30)
  const raw = t.value.replace(/\./g, ':').replace(/[^\d:]/g, ''); let v, done;
  if (raw.includes(':')) { const k = raw.indexOf(':'), h = raw.slice(0, k).replace(/\D/g, '').slice(0, 2), m = raw.slice(k + 1).replace(/\D/g, '').slice(0, 2); v = h + ':' + m; done = h.length > 0 && m.length === 2; }
  else { const dg = raw.slice(0, 4); v = dg.length > 2 ? dg.slice(0, 2) + ':' + dg.slice(2) : dg; done = dg.length === 4; }
  if (v !== t.value) { t.value = v; try { t.setSelectionRange(v.length, v.length); } catch (x) {} }
  if (done && e.inputType && e.inputType.startsWith('insert')) {
    const d = t.dataset.tt || t.dataset.orgh, nx = d && d.endsWith('|a') ? document.querySelector(`[data-${t.dataset.tt ? 'tt' : 'orgh'}="${d.slice(0, -1)}b"]`) : null;
    if (nx) { nx.focus(); nx.select(); }
  }
}, true);
// data scelta dal calendario: salvala subito (alcuni browser mandano "change" solo quando si esce dal campo)
document.addEventListener('input', e => { const t = e.target, d = t.dataset || {}; if (t.type === 'date' && d.m && /^\d{4}-\d{2}-\d{2}$/.test(t.value) && t.value !== (S.meet[d.m] || '')) mutate(() => { S.meet[d.m] = t.value; }); });
document.addEventListener('input', e => { const d = e.target.dataset || {}; if (d.af === 'q') { af.q = e.target.value; render(); } else if (d.cf === 'q') { cf.q = e.target.value; render(); } });
document.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'f-staff') {
    const label = $('#sf-n').value.trim(), pin = $('#sf-p').value.trim(); if (!label || !pin || !meet) return;
    staffF = { msg: '', busy: true, name: label }; render();
    try {
      // senza account: accesso anonimo valido solo su questo dispositivo
      if (!session) { const a = await sb.auth.signInAnonymously(); if (a.error) throw new Error(/anonymous/i.test(a.error.message) ? 'L’accesso staff non è ancora attivo: l’organizzatore deve attivare gli accessi anonimi in Supabase.' : a.error.message); session = a.data.session; }
      const { data, error } = await sb.rpc('claim_staff', { p_meet: meet.id, p_pin: pin, p_label: label });
      if (error) throw new Error(/claim_staff/.test(error.message) ? 'L’accesso staff non è ancora attivo: manca l’aggiornamento del database.' : error.message);
      if (data === 'pin') throw new Error('PIN staff non corretto.');
      if (data !== 'ok') throw new Error('Accesso non riuscito, riprova.');
      staffF = { msg: '', busy: false, name: label }; loadMeet(meet.slug); return;
    } catch (err) { staffF = { msg: err.message || 'Accesso non riuscito', busy: false, name: label }; render(); }
  } else if (f.id === 'f-auth') {
    const email = $('#em').value.trim(), password = $('#pw').value;
    home.busy = true; home.msg = ''; render();
    const r = home.tab === 'login' ? await sb.auth.signInWithPassword({ email, password }) : await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + '/' } });
    home.busy = false;
    if (r.error) { home.msg = /invalid login/i.test(r.error.message) ? 'Email o password non corrette.' : r.error.message; home.ok = false; }
    else if (home.tab === 'signup' && !r.data.session) { home.msg = 'Account creato. Ti abbiamo mandato una mail: clicca il link per confermare, poi accedi.'; home.ok = true; home.tab = 'login'; }
    render();
  } else if (f.id === 'f-new') {
    const name = $('#mn').value.trim(), withSample = $('#ms').checked; if (!name) return;
    home.busy = true; render();
    const slug = slugify(name) + '-' + Math.random().toString(36).slice(2, 6);
    const state = withSample ? sample(name) : blank(name); state.upd = Date.now();
    const { data: row, error } = await sb.from('meets').insert({ slug, state: metaOf(state) }).select('id').single();
    let err = error;
    if (!err && state.lifters.length) err = (await sb.from('lifters').insert(state.lifters.map(l => ({ meet_id: row.id, id: l.id, data: l })))).error;
    home.busy = false;
    if (err) { home.msg = 'Non riesco a creare la gara: ' + err.message; home.ok = false; render(); return; }
    home.meets = null; home.msg = ''; try { localStorage.setItem('rm-guide-' + slug, JSON.stringify({ step: 0 })); } catch {} nav('/g/' + slug + '/impostazioni');
  } else if (f.id === 'f-pin') {
    const pin = $('#pin').value.trim();
    let res, { data, error } = await sb.rpc('claim_seat', { p_meet: meet.id, p_pin: pin, p_seat: R.seat, p_dev: DEV });
    if (error && rpcMissing(error)) { ({ data, error } = await sb.rpc('check_pin', { p_meet: meet.id, p_pin: pin })); res = !error && data === true ? (seatBusy() ? 'occupata' : 'ok') : 'pin'; }
    else res = error ? (/Troppi/.test(error.message || '') ? 'troppi' : 'errore') : data;
    if (res === 'ok') { ssSet(jKey(R.seat), { pin, t: Date.now() }); jmsg = ''; jTrack(); }
    else jmsg = { occupata: 'Questa postazione è già usata da un altro dispositivo. Chiedi alla regia di farla uscire.', pin: 'PIN non corretto.', troppi: 'Troppi tentativi sbagliati: riprova tra qualche minuto.' }[res] || 'Non riesco a collegarmi, riprova.';
    render();
  } else if (f.id === 'f-newpass') {
    const { error } = await sb.auth.updateUser({ password: $('#np').value });
    home.msg = error ? error.message : 'Password aggiornata.'; home.ok = !error; if (!error) home.recovery = false; render();
  }
});
document.addEventListener('keydown', e => {
  if (e.target.id === 'clk-in' || e.target.id === 'brk-dur') { if (e.key === 'Enter') e.target.blur(); else if (e.key === 'Escape') { clkEdit = false; render(); } return; }
  if (e.key === 'Escape' && awEdit) { awEdit = null; render(); return; }
  if (!meet || R.home) return;
  if (e.key === 'Escape' && !REGIA.includes(R.v) && isOwner()) { nav(href('gara')); return; }
  if (R.v !== 'gara' || !isOwner() || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'g') ACT.good(); else if (k === 'n') ACT.bad(); else if (k === 'c') ACT.hold(); else if (k === 'z') ACT.undo(); else if (k === ' ') { e.preventDefault(); ACT.clock(); }
});
addEventListener('popstate', onRoute);
document.addEventListener('focusout', e => { if (e.target.id === 'clk-in') setTimeout(() => { if (clkEdit) { clkEdit = false; render(); } }, 0); });
// suggerimenti al passaggio del mouse: compaiono subito, al posto del tooltip lento del browser
const tipEl = document.createElement('div'); tipEl.className = 'tip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl);
let tipFor = null;
// preferenza di questo dispositivo: suggerimenti sui pulsanti sì/no (i punti di domanda restano sempre)
const tipsOn = () => { try { return localStorage.getItem('rm-tips') !== 'off'; } catch (e) { return true; } };
function tipShow(el) {
  if (!tipsOn() && !el.classList.contains('help')) { if (el.title) { el.dataset.tip = el.title; el.removeAttribute('title'); } return; }
  if (el.title) { el.dataset.tip = el.title; el.removeAttribute('title'); }
  const t = el.dataset.tip; if (!t) return; tipFor = el; tipEl.textContent = t; tipEl.classList.add('on');
  const r = el.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  let x = Math.min(innerWidth - w - 8, Math.max(8, r.left + r.width / 2 - w / 2)), y = r.bottom + 8; if (y + h > innerHeight - 8) y = r.top - h - 8;
  tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px';
}
const tipHide = () => { tipFor = null; tipEl.classList.remove('on'); };
document.addEventListener('mouseover', e => { const el = e.target.closest && e.target.closest('[title],[data-tip]'); if (el === tipFor) return; if (el && !el.closest('svg')) tipShow(el); else tipHide(); });
document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('.help'); if (el) tipShow(el); });
document.addEventListener('focusout', tipHide); document.addEventListener('mousedown', tipHide, true); addEventListener('scroll', tipHide, true);
let lastHold = false;
let mvT; addEventListener('mousemove', () => { document.documentElement.classList.add('mv'); clearTimeout(mvT); mvT = setTimeout(() => document.documentElement.classList.remove('mv'), 2500); });
setInterval(() => {
  const r = remMs();
  document.querySelectorAll('[data-clock]').forEach(e => { e.textContent = clk(r); e.classList.toggle('low', r <= 10000 && S.clock.run); }); const br = brkMs(); document.querySelectorAll('[data-brk-clock]').forEach(e => { e.textContent = clkL(br); }); const bd = brk().dur; document.querySelectorAll('[data-brk-bar]').forEach(e => { e.style.width = (bd ? Math.max(0, Math.min(100, br / bd * 100)) : 100).toFixed(1) + '%'; });
  const v = showOn(); if (v !== lastShow) { lastShow = v; render(); }
  if (R.v === 'overlay-classifica') { const h = ovkHold() + '|' + ovkKeep() + '|' + !!(S.show && Date.now() - S.show.t - OVK_NEXT < OVK_U); if (h !== lastHold) { lastHold = h; render(); } }
  document.querySelectorAll('[data-decl]').forEach(e => { const r = Math.max(0, +e.dataset.decl - Date.now()); e.textContent = clk(r); e.classList.toggle('low', r <= 15000); });
  document.querySelectorAll('[data-declbar]').forEach(e => { const f = Math.max(0, +e.dataset.declbar - Date.now()) / DECL_MS; e.style.width = (f * 100).toFixed(1) + '%'; e.style.background = declCol(f); });
  if (tipFor && !tipFor.isConnected) tipHide();
  // il tempo di compensazione finisce da solo
  if (isOwner() && S.brk && S.brk.comp && S.brk.on && S.brk.run && S.brk.end <= Date.now()) mutate(() => { S.brk = Object.assign(brk(), { on: false, run: false, end: 0, comp: false, label: S.brk.lab0 || 'Pausa' }); });
  if (isOwner() && (S.decl || []).some(d => d.end <= Date.now())) {
    S.decl = S.decl.filter(d => { if (d.end > Date.now()) return true; const l = findL(d.id), x = l && l[d.L] && l[d.L][d.n]; if (x && x.auto && x.r == null) delete x.auto; return false; });
    save();
  }
}, 250);

sb.auth.onAuthStateChange((ev, s) => {
  const was = session && session.user.id;
  session = s;
  if (ev === 'PASSWORD_RECOVERY') { home.recovery = true; home.msg = ''; }
  if ((s && s.user.id) !== was) { home.meets = null; if (meet) meet.staff = false; } // cambio di account: lo staff va ricontrollato
  // fuori dal callback: Supabase sconsiglia chiamate al database qui dentro
  setTimeout(() => { if (meet && pub.on && s && (!meet.owner || s.user.id === meet.owner)) { loadMeet(meet.slug); return; } if (meet && isOwner() && !ownerPin) loadPin(); render(); checkVotes(); }, 0);
});
(async () => { const { data } = await sb.auth.getSession(); session = data.session; onRoute(); })();
