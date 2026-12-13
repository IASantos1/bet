import { fetch as undiciFetch, ProxyAgent } from 'undici';

// Some stream hosts (the ones the RapidAPI video points to — e.g. ebaclofen.org,
// football-live-stream.online) refuse our server's own address (datacentre / region). With
// STREAM_PROXY_URL set, only the fetches to the hosts listed in STREAM_PROXY_HOSTS go through that
// HTTP(S) proxy: the video proxy, the stream relay and the API's stream routes. Every other fetch
// (the API's list itself, images) keeps going direct. Without a URL this is the plain fetch.

const matches = (hosts, target) => {
  let host;
  try { host = new URL(target).hostname.toLowerCase(); } catch { return false; }
  return hosts.some((d) => host === d || host.endsWith(`.${d}`));
};

/**
 * A fetch that sends the configured hosts through the proxy and everything else direct. Falls back to
 * the plain fetch when there is no URL, no host or the URL is not a valid proxy address.
 */
export function createStreamFetch({ url = '', hosts = [] } = {}) {
  const list = (Array.isArray(hosts) ? hosts : []).map((h) => String(h).trim().toLowerCase()).filter(Boolean);
  if (!url || !list.length) return globalThis.fetch;
  let dispatcher;
  try { dispatcher = new ProxyAgent(url); } catch { return globalThis.fetch; }
  return (target, init) => (matches(list, target) ? undiciFetch(target, { ...init, dispatcher }) : globalThis.fetch(target, init));
}
