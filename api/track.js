/* POST /api/track   body (text/plain JSON): { sid, did, uid, a, ar, ev: [...] }
   Play stats from the game. Location comes from Vercel's edge (country, region, city of the
   connection). The IP address itself is never stored.

   Firestore (server-only collections):
     stats_daily/{YYYYMMDD}                 counters for the day (Lagos time)
     stats_daily/{YYYYMMDD}/devices/{did}   one doc per device seen that day (for "players today")
     stats_devices/{did}                    first time a device was seen (for "new players")
     stats_sessions/{sid}                   one doc per visit: where, device, what was played, how long
     stats_live/{sid}                       last heartbeat of each visit (for "playing now")          */
const { admin } = require('./_lib');

const ID = /^[a-z0-9-]{6,40}$/i;
const KEY = s => String(s || 'unknown').toLowerCase().replace(/[^a-z0-9_-]+/g, '_').slice(0, 40) || 'unknown';
const p2 = n => String(n).padStart(2, '0');
const lagos = () => new Date(Date.now() + 3600e3);
const dayKey = d => d.getUTCFullYear() + p2(d.getUTCMonth() + 1) + p2(d.getUTCDate());

function where(req) {
  const h = req.headers, c = String(h['x-vercel-ip-country'] || 'XX').toUpperCase().slice(0, 2);
  const r = String(h['x-vercel-ip-country-region'] || '').toUpperCase().slice(0, 3);
  let city = ''; try { city = decodeURIComponent(String(h['x-vercel-ip-city'] || '')).slice(0, 40); } catch (e) {}
  return { c, r: r ? c + '-' + r : c + '-?', city };
}
function okOrigin(req) {
  const o = req.headers.origin; if (!o) return true;
  try { const host = new URL(o).hostname, allow = String(process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    return host === String(req.headers.host || '').split(':')[0] || allow.includes(host) || /(^|\.)palava-naija\.vercel\.app$/.test(host); } catch (e) { return false; }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  if (!okOrigin(req)) return res.status(403).end();
  let b; try { b = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}); } catch (e) { return res.status(400).end(); }
  const sid = String(b.sid || ''), did = String(b.did || '');
  if (!ID.test(sid) || !ID.test(did)) return res.status(400).end();
  const ev = Array.isArray(b.ev) ? b.ev.slice(0, 40) : [];
  const a = Math.max(0, Math.min(900, Number(b.a) || 0)), ar = Math.max(0, Math.min(a || 900, Number(b.ar) || 0));
  try {
    const { db, FieldValue } = admin(), inc = FieldValue.increment, now = Date.now(), L = lagos(), day = dayKey(L), loc = where(req);
    const D = {}, S = { last: now, did, c: loc.c, r: loc.r, city: loc.city, expireAt: new Date(now + 45 * 864e5) }, Lv = { ts: now, c: loc.c, r: loc.r, city: loc.city, expireAt: new Date(now + 864e5) };
    const add = (path, n = 1) => { const ks = path.split('.'); let o = D; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]] = o[ks[i]] || {}; const k = ks[ks.length - 1]; o[k] = (o[k] || 0) + n; };
    if (typeof b.uid === 'string' && /^[A-Za-z0-9]{6,40}$/.test(b.uid)) S.uid = b.uid;
    if (a) { add('activeSec', a); add('regionSec.' + KEY(loc.r), a); S.activeSec = inc(a); }
    if (ar) { add('runSec', ar); S.runSec = inc(ar); }
    const played = [], modes = [], runners = [];
    let opened = null, runs = 0, dist = 0;
    for (const e of ev) {
      if (!e || typeof e !== 'object') continue;
      if (e.e === 'open') {
        opened = e; add('sessions'); add('country.' + KEY(loc.c)); add('region.' + KEY(loc.r)); if (loc.city) add('city.' + KEY(loc.r + '_' + loc.city));
        add('pf.' + KEY(e.pf)); add('br.' + KEY(e.br)); add('ref.' + KEY(e.ref)); add('ed.' + KEY(e.ed));
        Object.assign(S, { start: now, pf: KEY(e.pf), br: KEY(e.br), ref: KEY(e.ref), ed: KEY(e.ed), lang: KEY(e.lang) });
      } else if (e.e === 'rs') {
        add('starts'); add('startMode.' + KEY(e.v || e.m)); Lv.inRun = true; Lv.st = KEY(e.st); Lv.m = KEY(e.v || e.m);
      } else if (e.e === 're') {
        const t = Math.max(0, Math.min(3600, Number(e.t) || 0)), d = Math.max(0, Math.min(200000, Number(e.d) || 0)), m = KEY(e.v || e.m), st = KEY(e.st), rn = KEY(e.r);
        runs++; dist += d; add('runs'); add('dist', d); add('mode.' + m); add('modeSec.' + m, t); add('played.' + st); add('playedSec.' + st, t); add('runner.' + rn); add('why.' + KEY(e.why || 'end'));
        add('hour.' + p2(L.getUTCHours())); add('dow.' + L.getUTCDay());
        played.push(st); modes.push(m); runners.push(rn); Lv.inRun = false; Lv.st = st; Lv.m = m;
      }
    }
    if (runs) { S.runs = inc(runs); S.dist = inc(dist); S.played = FieldValue.arrayUnion(...played); S.modes = FieldValue.arrayUnion(...modes); S.runners = FieldValue.arrayUnion(...runners); S.lastState = played[played.length - 1]; S.lastMode = modes[modes.length - 1]; }
    if (opened) {                                                               // a new device ever? a new device today?
      try { await db.collection('stats_devices').doc(did).create({ first: now, c: loc.c, r: loc.r }); add('newDevices'); } catch (e) { /* seen before */ }
    }
    // turn the counter tree into increments
    const toInc = o => { const out = {}; for (const k in o) out[k] = typeof o[k] === 'object' ? toInc(o[k]) : inc(o[k]); return out; };
    const batch = db.batch();
    if (Object.keys(D).length) batch.set(db.collection('stats_daily').doc(day), Object.assign(toInc(D), { updated: now }), { merge: true });
    batch.set(db.collection('stats_daily').doc(day).collection('devices').doc(did), { last: now, c: loc.c, r: loc.r }, { merge: true });
    batch.set(db.collection('stats_sessions').doc(sid), S, { merge: true });
    batch.set(db.collection('stats_live').doc(sid), Lv, { merge: true });
    await batch.commit();
    return res.status(204).end();
  } catch (e) {
    console.error('track', e);
    return res.status(204).end();                                               // never bother the player about stats
  }
};
