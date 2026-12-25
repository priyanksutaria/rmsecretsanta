// Render's free plan puts a site to sleep after 15 quiet minutes. Visiting our own public
// address every 10 minutes prevents that. It stops after the event, because free hours
// are shared by every free service in the Render account.
export function keepAwake({ url, until, everyMs = 10 * 60_000 }) {
  if (!url) return null; // on your own computer there is nothing to keep awake
  const end = until ? Date.parse(until) : Infinity;
  if (Number.isNaN(end)) throw new Error('KEEPALIVE_UNTIL is not a valid date');
  const target = `${url.replace(/\/+$/, '')}/api/health`;
  const timer = setInterval(async () => {
    if (Date.now() >= end) return clearInterval(timer);
    try {
      const r = await fetch(target, { signal: AbortSignal.timeout(20_000) });
      if (!r.ok) console.warn(`Keep-awake visit got ${r.status}`);
    } catch (e) {
      console.warn('Keep-awake visit failed:', e.message);
    }
  }, everyMs);
  return timer;
}
