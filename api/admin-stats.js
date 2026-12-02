/* GET /api/admin-stats?days=30   Authorization: Bearer <Firebase ID token>
   For the admin portal only: the signed-in Google account must be listed in the
   ADMIN_EMAILS environment variable (comma separated) and have a verified email. */
const { admin } = require('./_lib');
const p2 = n => String(n).padStart(2, '0');
const dayKey = d => d.getUTCFullYear() + p2(d.getUTCMonth() + 1) + p2(d.getUTCDate());

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'GET only' });
  try {
    const tok = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!tok) return res.status(401).json({ ok: false, error: 'Sign in first' });
    let user; try { user = await admin().auth.verifyIdToken(tok); } catch (e) { return res.status(401).json({ ok: false, error: 'Sign in again' }); }
    const allow = String(process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
    if (!user.email || !user.email_verified || !allow.includes(String(user.email).toLowerCase())) return res.status(403).json({ ok: false, error: 'This account is not an admin' });

    const { db } = admin(), now = Date.now(), days = Math.max(1, Math.min(90, parseInt(req.query && req.query.days, 10) || 30));
    const keys = []; for (let i = days - 1; i >= 0; i--) keys.push(dayKey(new Date(now + 3600e3 - i * 864e5)));
    const [daily, dau, live, recent, everyone] = await Promise.all([
      db.getAll(...keys.map(k => db.collection('stats_daily').doc(k))).then(s => s.map((d, i) => Object.assign({ day: keys[i] }, d.exists ? d.data() : {}))),
      Promise.all(keys.map(k => db.collection('stats_daily').doc(k).collection('devices').count().get().then(c => c.data().count).catch(() => 0))),
      db.collection('stats_live').where('ts', '>=', now - 3 * 60e3).orderBy('ts', 'desc').limit(300).get().then(q => q.docs.map(d => Object.assign({ sid: d.id }, d.data(), { expireAt: undefined }))),
      db.collection('stats_sessions').orderBy('last', 'desc').limit(150).get().then(q => q.docs.map(d => Object.assign({ sid: d.id }, d.data(), { expireAt: undefined }))),
      db.collection('stats_devices').count().get().then(c => c.data().count).catch(() => 0)
    ]);
    daily.forEach((d, i) => { d.players = dau[i]; });
    return res.status(200).json({ ok: true, now, days: daily, live, recent, allTimePlayers: everyone, admin: user.email });
  } catch (e) {
    console.error('admin-stats', e);
    return res.status(500).json({ ok: false, error: 'Could not load the stats' });
  }
};
