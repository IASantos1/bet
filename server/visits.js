// Site visits for the admin dashboard: who is on the site now and how many people saw it. Only the public
// site counts (the admin panel is another app and sends nothing; administrators are left out too).
//
// Each browser keeps an anonymous random id (no IP, no fingerprint): a page shown counts a view, and the
// open page sends a heartbeat every minute, so "online now" is who was seen in the last few minutes.
// Kept per day (Lisbon time): views and unique visitors, signed in or not.

const ONLINE_MS = 3 * 60_000;
const VISITOR = /^[a-z0-9]{8,40}$/;
const PAGE = /^[a-z0-9-]{1,30}$/;
/** The day in Lisbon ('2026-12-09'). */
const dayOf = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' });

export function createVisits(db, { now = () => Date.now() } = {}) {
  db.exec(`CREATE TABLE IF NOT EXISTS site_visits (
    day        TEXT    NOT NULL,
    visitor    TEXT    NOT NULL,
    user_id    INTEGER,
    views      INTEGER NOT NULL DEFAULT 0,
    first_at   TEXT    NOT NULL,
    last_at    TEXT    NOT NULL,
    PRIMARY KEY (day, visitor)
  )`);
  const upsert = db.prepare(`INSERT INTO site_visits (day, visitor, user_id, views, first_at, last_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(day, visitor) DO UPDATE SET views = views + excluded.views, user_id = COALESCE(excluded.user_id, site_visits.user_id), last_at = excluded.last_at`);
  const online = new Map(); // visitor → { at, userId, page }
  const lastView = new Map(); // visitor → when its last view was counted (a reload storm counts once)

  /** A page shown (view) or the heartbeat of an open page. Returns false when ignored. */
  function hit({ visitor, page, view = false, userId = null }) {
    const v = String(visitor || '').toLowerCase();
    if (!VISITOR.test(v)) return false;
    const p = PAGE.test(String(page || '')) ? String(page) : 'inicio';
    const t = now();
    online.set(v, { at: t, userId: userId || null, page: p });
    let views = 0;
    if (view && t - (lastView.get(v) || 0) >= 2_000) { views = 1; lastView.set(v, t); }
    const iso = new Date(t).toISOString();
    upsert.run(dayOf(t), v, userId || null, views, iso, iso);
    if (online.size > 50_000) prune(t);
    return true;
  }

  function prune(t = now()) {
    for (const [v, x] of online) if (t - x.at > ONLINE_MS) online.delete(v);
    for (const [v, at] of lastView) if (t - at > 60_000) lastView.delete(v);
  }

  /** The dashboard's numbers. */
  function report() {
    const t = now();
    prune(t);
    const live = [...online.values()];
    const pages = {};
    for (const x of live) pages[x.page] = (pages[x.page] || 0) + 1;
    const day = (offset) => dayOf(t - offset * 86_400_000);
    const sum = (d) => db.prepare('SELECT COUNT(*) AS visitors, COALESCE(SUM(views), 0) AS views, COUNT(user_id) AS signed FROM site_visits WHERE day = ?').get(d);
    const days = [];
    for (let i = 6; i >= 0; i--) { const d = day(i); days.push({ day: d, ...sum(d) }); }
    const since = (n) => db.prepare('SELECT COUNT(DISTINCT visitor) AS visitors, COALESCE(SUM(views), 0) AS views FROM site_visits WHERE day >= ?').get(day(n - 1));
    return {
      online: { now: live.length, signed: live.filter((x) => x.userId).length, pages: Object.entries(pages).sort((a, b) => b[1] - a[1]).slice(0, 8) },
      today: days[6], yesterday: days[5], days,
      week: since(7), month: since(30),
    };
  }

  return { hit, report };
}
