// Reload into the newest deploy. GitHub Pages lets browsers cache index.html
// (and home-screen web apps keep the page alive), so after a deploy a phone can
// keep running the old bundle. When the app is opened or brought back to the
// foreground, fetch index.html fresh and reload if it points at a different bundle.

function currentBundle() {
  const s = document.querySelector('script[type="module"][src*="assets/index-"]');
  return s ? new URL(s.src, location.href).pathname : null;
}

async function check() {
  const mine = currentBundle();
  if (!mine) return; // dev server: nothing to compare
  try {
    const res = await fetch(`${location.pathname}?v=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const html = await res.text();
    const m = html.match(/src="([^"]*assets\/index-[^"]+\.js)"/);
    if (!m) return;
    const latest = new URL(m[1], location.href).pathname;
    if (latest !== mine) location.reload();
  } catch {
    // offline or blocked: keep running what we have
  }
}

export function startAutoUpdate() {
  check();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
  window.addEventListener('pageshow', (e) => { if (e.persisted) check(); });
}
