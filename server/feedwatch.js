// Jarvis's watch over the sports data providers (BETBY and WinHouse) and what the site does with their data.
// Every couple of minutes it runs a few plain checks — is the provider answering, is the import running, are the
// live games moving, are there games to bet on, are finished games being settled — and when one fails twice in a
// row it opens an incident: the administrators get a push notification, the operations panel shows it, and (with
// an OpenAI key) a short diagnosis is written from the check's figures. When the check passes twice it closes the
// incident and says so. Read only: it never changes the feed, the games or the bets.

const MIN = 60_000;
const ago = (iso, t) => (iso ? t - Date.parse(iso) : Infinity);
const mins = (ms) => (Number.isFinite(ms) ? `${Math.round(ms / MIN)} min` : 'nunca');

/** The checks, from what the providers report and the site's own tables. Each: { key, title, ok, detail, severity }. */
export function feedChecks({ db, now = Date.now(), primary = 'winhouse', betby = null, betbyFeed = null, winhouseFeed = null }) {
  const out = [];
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const iso = (ms) => new Date(ms).toISOString();

  // WinHouse: its own health monitor (3 failed reads in a row = down).
  if (winhouseFeed?.enabled) {
    const h = winhouseFeed.status?.()?.health || null;
    const down = h?.state === 'em_baixo';
    out.push({ key: 'winhouse', title: 'WinHouse não responde', severity: primary === 'winhouse' ? 'alta' : 'media', ok: !down,
      detail: down ? `Sem resposta desde ${h.since || '?'}${h.lastError ? ` · erro: ${String(h.lastError).slice(0, 160)}` : ''}` : `estado: ${h?.state || 'sem dados'}` });
  }
  // BETBY: the collector (reads the feed) and the importer (puts the games on the site).
  const bs = betby?.status?.() || null;
  if (bs?.on) {
    const age = ago(bs.lastOkAt, now);
    out.push({ key: 'betby', title: 'BETBY sem dados novos', severity: primary === 'betby' ? 'alta' : 'media', ok: age < 6 * MIN,
      detail: `última leitura com sucesso há ${mins(age)} · jogos no feed: ${bs.prematch} pré-jogo, ${bs.live} ao vivo${bs.lastError ? ` · erro: ${String(bs.lastError).slice(0, 160)}` : ''}` });
  }
  const fs = betbyFeed?.status?.() || null;
  if (fs?.on && primary === 'betby') {
    const age = ago(fs.lastSyncAt, now);
    out.push({ key: 'betby-import', title: 'Importação BETBY parada', severity: 'alta', ok: age < 12 * MIN && !fs.error,
      detail: `última importação há ${mins(age)}${fs.error ? ` · erro: ${String(fs.error).slice(0, 160)}` : ''}` });
  }
  // The site's own games from the main provider.
  const upcoming = one("SELECT COUNT(*) AS n FROM events WHERE source = ? AND status = 'scheduled' AND start_time > ? AND start_time < ?", primary, iso(now), iso(now + 24 * 60 * MIN)).n;
  out.push({ key: 'sem-jogos', title: 'Site sem jogos para as próximas 24 h', severity: 'alta', ok: upcoming > 0,
    detail: `${upcoming} jogos (${primary === 'betby' ? 'BETBY' : 'WinHouse'}) a começar nas próximas 24 h` });
  // Games the provider stopped sending are already hidden from the site (the stuck-games fix closes them): not counted here.
  const live = one("SELECT COUNT(*) AS n, SUM(CASE WHEN updated_at < ? THEN 1 ELSE 0 END) AS stale FROM events WHERE source = ? AND status = 'live' AND wh_missing_since IS NULL", iso(now - 15 * MIN), primary);
  const stale = live.stale || 0;
  out.push({ key: 'ao-vivo-parado', title: 'Jogos ao vivo sem atualizações', severity: 'media', ok: !(stale >= 3 || (live.n > 0 && stale === live.n)),
    detail: `${stale} de ${live.n} jogos ao vivo sem atualização há mais de 15 min` });
  const stuck = one("SELECT COUNT(*) AS n FROM events WHERE source = ? AND status = 'live' AND start_time < ?", primary, iso(now - 5 * 60 * MIN)).n;
  out.push({ key: 'ao-vivo-preso', title: 'Jogos presos “ao vivo”', severity: 'media', ok: stuck === 0,
    detail: `${stuck} jogos começaram há mais de 5 h e ainda aparecem ao vivo (o Jarvis pode fechar os que não têm apostas)` });
  const backlog = one(`SELECT COUNT(DISTINCT l.event_id) AS n FROM bet_legs l JOIN events e ON e.id = l.event_id
    WHERE l.status = 'open' AND e.status IN ('finished', 'cancelled') AND e.updated_at < ?`, iso(now - 60 * MIN)).n;
  out.push({ key: 'por-liquidar', title: 'Apostas por liquidar', severity: 'media', ok: backlog === 0,
    detail: `${backlog} jogos acabados há mais de 1 h ainda com apostas em aberto` });
  return out;
}

export function createFeedWatch(db, { sources = () => ({}), push = null, openai = null, model = () => '', now = () => Date.now(), log = () => {}, skipPush = [] } = {}) {
  db.exec(`CREATE TABLE IF NOT EXISTS feed_incidents (
    id INTEGER PRIMARY KEY, key TEXT NOT NULL, title TEXT NOT NULL, detail TEXT, severity TEXT, started_at TEXT NOT NULL,
    ended_at TEXT, diagnosis TEXT)`);
  const streak = new Map(); // key → +n failed runs in a row / -n good runs in a row
  let last = { at: null, checks: [] };
  let timer = null;

  const admins = () => db.prepare("SELECT id FROM users WHERE role = 'admin'").all().map((a) => a.id);
  async function tell(msg, key) {
    if (!push || skipPush.includes(key)) return;
    for (const id of admins()) { try { await push.sendTo(id, msg); } catch { /* a phone may be gone */ } }
  }
  async function diagnose(id, c, all) {
    if (!openai?.enabled) return;
    try {
      const r = await openai.json({ feature: 'vigia',
        model: model() || undefined,
        system: 'És o Jarvis, assistente técnico da BET62 (apostas desportivas, Portugal). Os dados dos jogos vêm de fornecedores (BETBY, WinHouse). '
          + 'Com base APENAS nas verificações dadas, explica em português de Portugal, curto e claro, o que provavelmente se passa e o que a equipa deve verificar primeiro '
          + '(ex.: painel técnico → Dados ao vivo, chaves no Railway, contactar o fornecedor). Não inventes números nem causas que os dados não sugerem.',
        user: JSON.stringify({ problema: c, todas_as_verificacoes: all.map(({ key, title, ok, detail }) => ({ key, title, ok, detail })) }),
        schema: { type: 'object', additionalProperties: false, required: ['resumo', 'o_que_verificar'], properties: { resumo: { type: 'string' }, o_que_verificar: { type: 'array', items: { type: 'string' } } } },
        name: 'diagnostico',
      });
      const d = r.data;
      db.prepare('UPDATE feed_incidents SET diagnosis = ? WHERE id = ?').run(`${d.resumo}\n${(d.o_que_verificar || []).map((x) => `• ${x}`).join('\n')}`.slice(0, 1500), id);
    } catch (err) { log(`diagnóstico: ${err.message}`); }
  }

  async function tick() {
    const t = now();
    let checks;
    try { checks = feedChecks({ db, now: t, ...sources() }); } catch (err) { log(`verificação falhou: ${err.message}`); return last; }
    const openOf = (key) => db.prepare('SELECT * FROM feed_incidents WHERE key = ? AND ended_at IS NULL ORDER BY id DESC LIMIT 1').get(key);
    for (const c of checks) {
      const s = streak.get(c.key) || 0;
      const n = c.ok ? (s < 0 ? s - 1 : -1) : (s > 0 ? s + 1 : 1);
      streak.set(c.key, n);
      const open = openOf(c.key);
      if (!c.ok && n >= 2 && !open) {
        const id = Number(db.prepare('INSERT INTO feed_incidents (key, title, detail, severity, started_at) VALUES (?, ?, ?, ?, ?)')
          .run(c.key, c.title, c.detail, c.severity, new Date(t).toISOString()).lastInsertRowid);
        log(`incidente aberto: ${c.title} — ${c.detail}`);
        await tell({ kind: 'admin', title: `⚠️ ${c.title}`, body: c.detail.slice(0, 140), url: '/operacao', tag: `feed-${c.key}` }, c.key);
        diagnose(id, c, checks);
      } else if (open && !c.ok) {
        db.prepare('UPDATE feed_incidents SET detail = ? WHERE id = ?').run(c.detail, open.id);
      } else if (open && c.ok && n <= -2) {
        db.prepare('UPDATE feed_incidents SET ended_at = ? WHERE id = ?').run(new Date(t).toISOString(), open.id);
        log(`incidente resolvido: ${c.title}`);
        await tell({ kind: 'admin', title: `✅ Resolvido: ${c.title}`, body: c.detail.slice(0, 140), url: '/operacao', tag: `feed-${c.key}` }, c.key);
      }
    }
    last = { at: new Date(t).toISOString(), checks };
    return last;
  }

  const pub = (r) => ({ id: r.id, key: r.key, title: r.title, detail: r.detail, severity: r.severity, startedAt: r.started_at, endedAt: r.ended_at, diagnosis: r.diagnosis });
  function report() {
    return {
      checkedAt: last.at,
      checks: last.checks,
      open: db.prepare('SELECT * FROM feed_incidents WHERE ended_at IS NULL ORDER BY id DESC').all().map(pub),
      recent: db.prepare('SELECT * FROM feed_incidents WHERE ended_at IS NOT NULL ORDER BY id DESC LIMIT 10').all().map(pub),
    };
  }
  const openCount = () => db.prepare('SELECT COUNT(*) AS n FROM feed_incidents WHERE ended_at IS NULL').get().n;

  function start(everyMs = 2 * MIN) {
    if (timer) return;
    setTimeout(() => tick().catch(() => {}), 60_000).unref?.(); // let the feeds start first
    timer = setInterval(() => tick().catch((err) => log(err.message)), everyMs);
    timer.unref?.();
  }
  return Object.freeze({ tick, report, openCount, start });
}
