import { fetch as undiciFetch, ProxyAgent } from 'undici';

// The stream hosts the RapidAPI video points to (ebaclofen.org, losartang.org, football-live-stream.
// online, streamhub.media…) change often and refuse our server's own address (datacentre / region).
// With STREAM_PROXY_URL set, the fetches this fetch handles (the video proxy, the stream relay and
// the API's stream routes) go through that HTTP(S) proxy; the streaming API's own host stays direct,
// so the list call is not spent on the proxy. Without a URL this is the plain fetch.

const matches = (hosts, target) => {
  let host;
  try { host = new URL(target).hostname.toLowerCase(); } catch { return false; }
  return hosts.some((d) => host === d || host.endsWith(`.${d}`));
};

/**
 * A fetch that sends the stream hosts through the proxy and the API's own host direct. An explicit
 * `hosts` list restricts the proxy to those hosts; without it, every host goes through the proxy
 * except the ones in `direct`. Falls back to the plain fetch when there is no URL or the URL is not a
 * valid proxy address.
 */
export function createStreamFetch({ url = '', hosts = [], direct = [] } = {}) {
  const list = (Array.isArray(hosts) ? hosts : []).map((h) => String(h).trim().toLowerCase()).filter(Boolean);
  const skip = (Array.isArray(direct) ? direct : []).map((h) => String(h).trim().toLowerCase()).filter(Boolean);
  if (!url) return globalThis.fetch;
  let dispatcher;
  try { dispatcher = new ProxyAgent(url); } catch { return globalThis.fetch; }
  const through = list.length ? (target) => matches(list, target) : (target) => !matches(skip, target);
  return (target, init) => (through(target) ? undiciFetch(target, { ...init, dispatcher }) : globalThis.fetch(target, init));
}
