// Admin-only inspector for the nexray "court" live feed (the Betradar-style LMT behind betkeydemo).
// It is a DIAGNOSTIC: connect to the Socket.IO /court namespace, subscribe to one EventID, capture a few
// seconds of frames, and report whether the ball-position field (XY) is populated and in what format — so
// the operator can decide, per sport, whether our own mini-field is possible. Nothing here is shown to
// players; it never runs on its own, only when an admin asks.
//
// IMPORTANT: this feed is licensed third-party data. Inspecting it to evaluate is one thing; serving it to
// players on a live site needs a proper licence. This module only inspects.

const NS = '42/court,';

/** Connect, subscribe, listen for `ms`, and return the raw + parsed frames (highlighting the XY field). */
export function inspectCourt(eventId, { url = 'wss://lc.nexray.app/socket.io/?EIO=4&transport=websocket', ms = 15000 } = {}) {
  const WS = globalThis.WebSocket;
  const id = String(eventId || '').trim();
  if (typeof WS !== 'function') return Promise.resolve({ error: 'Este servidor não tem WebSocket (precisa de Node 22+).' });
  if (!/^[A-Za-z0-9._-]{4,48}$/.test(id)) return Promise.resolve({ error: 'EventID inválido.' });
  // Only nexray's own secure WebSocket hosts (an admin-supplied URL must not point the server elsewhere).
  try { const u = new URL(url); if (u.protocol !== 'wss:' || !/(^|\.)nexray\.app$/i.test(u.hostname)) return Promise.resolve({ error: 'URL não permitido (só wss://…nexray.app).' }); }
  catch { return Promise.resolve({ error: 'URL inválido.' }); }

  return new Promise((resolve) => {
    const out = { url, eventId: id, open: null, nsConnected: false, subscribed: false, raw: [], frames: [], xyValues: new Set(), error: null };
    let ws, timer, done = false;
    const finish = (err) => {
      if (done) return; done = true;
      if (err && !out.error) out.error = String((err && err.message) || err);
      clearTimeout(timer);
      try { ws.send(`${NS}["Unsubscribe_",{"EventID":"${id}"}]`); } catch { /* closing */ }
      try { ws.close(); } catch { /* already closed */ }
      const xyFrames = out.frames.filter((f) => f.XY != null && f.XY !== '').length;
      resolve({
        url: out.url, eventId: out.eventId, open: out.open, nsConnected: out.nsConnected, subscribed: out.subscribed,
        xySeen: out.xyValues.size > 0, xyValues: [...out.xyValues].slice(0, 25),
        frameCount: out.frames.length, xyFrames, xyDistinct: out.xyValues.size,
        frames: out.frames.slice(0, 80), raw: out.raw, error: out.error,
      });
    };

    try { ws = new WS(url); } catch (e) { return resolve({ ...out, xyValues: [], error: String(e.message || e) }); }
    timer = setTimeout(() => finish(null), Math.max(2000, Math.min(20000, Number(ms) || 8000)));
    ws.onerror = () => finish(new Error('erro de ligação (host bloqueado, offline ou recusado)'));
    ws.onclose = () => finish(null);
    ws.onopen = () => { /* wait for the EIO open frame */ };
    ws.onmessage = (ev) => {
      const msg = typeof ev.data === 'string' ? ev.data : '[binário]';
      if (out.raw.length < 16) out.raw.push(msg.slice(0, 600));
      if (msg === '2') { try { ws.send('3'); } catch { /* ignore */ } return; } // EIO ping → pong
      if (msg[0] === '0') { try { out.open = JSON.parse(msg.slice(1)); } catch { /* ignore */ } try { ws.send('40/court,'); } catch { /* ignore */ } return; }
      if (msg.startsWith('40/court,')) { out.nsConnected = true; try { ws.send(`${NS}["Subscribe_",{"EventID":"${id}"}]`); } catch { /* ignore */ } return; }
      if (msg.startsWith(NS)) {
        let arr; try { arr = JSON.parse(msg.slice(NS.length)); } catch { return; }
        const kind = arr[0]; const payload = arr[1] || {};
        if (kind === 'Subscribe_') out.subscribed = true;
        const list = payload.DATA == null ? [] : Array.isArray(payload.DATA) ? payload.DATA : [payload.DATA];
        for (const s of list) {
          let d; try { d = typeof s === 'string' ? JSON.parse(s) : s; } catch { continue; }
          const xy = d.XY ?? '';
          if (xy !== '' && xy != null) out.xyValues.add(String(xy).slice(0, 80));
          out.frames.push({ kind, L: d.L ?? null, XY: xy, PLNA: d.PLNA ?? null, sport: d.I?.EV_SP_EN ?? null, score: d.S?.SC ?? null });
        }
        return;
      }
    };
  });
}
