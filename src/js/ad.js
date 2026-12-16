// Ad-network bridge. One build runs everywhere:
//   MRAID 2/3 (AppLovin, Unity, ironSource, Mintegral, Vungle, ...): waits
//     for ready, pauses when not viewable, opens the store via mraid.open.
//   Meta: FbPlayableAd.onCTAClick().
//   Google Ads: ExitApi.exit().
//   Plain browser (preview): window.open.
// Tracking events go to every listener we know of, plus a postMessage so a
// wrapper page or an ad tag can pick them up.

import { LINKS } from './brand.js';

const listeners = [];
let started = false;

function mraid() {
  return typeof window.mraid !== 'undefined' ? window.mraid : null;
}

// Inside an ad network's container (rather than a plain browser page).
// Anything that would touch the network stays off here.
export function inAdContainer() {
  return !!(mraid() || window.FbPlayableAd || window.ExitApi);
}

export const platform = (() => {
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'android';
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  return 'web';
})();

export function storeUrl() {
  return platform === 'ios' ? LINKS.ios : platform === 'android' ? LINKS.android : LINKS.site;
}

// Calls back once the container is ready to show the ad (immediately in a browser).
export function whenReady(cb) {
  const m = mraid();
  if (!m) { cb(); return; }
  const go = () => {
    if (m.isViewable?.() === false) {
      const onView = (v) => { if (v) { m.removeEventListener('viewableChange', onView); cb(); } };
      m.addEventListener('viewableChange', onView);
    } else cb();
  };
  if (m.getState?.() === 'loading') m.addEventListener('ready', go);
  else go();
}

// onChange(visible): pause the game and audio while the ad isn't on screen.
export function onVisibility(onChange) {
  document.addEventListener('visibilitychange', () => onChange(!document.hidden));
  const m = mraid();
  if (m) {
    m.addEventListener?.('viewableChange', (v) => onChange(!!v));
    // MRAID 3 exposure: treat anything under 1% as hidden.
    m.addEventListener?.('exposureChange', (pct) => onChange(pct > 1));
  }
}

// Some MRAID 3 containers report the device volume; mute when it's zero.
export function onDeviceMute(cb) {
  const m = mraid();
  if (m?.addEventListener) {
    try {
      m.addEventListener('audioVolumeChange', (pct) => cb(pct === 0 || pct === null));
    } catch { /* not supported */ }
  }
}

export function track(event, data = {}) {
  if (event === 'start') {
    if (started) return;
    started = true;
  }
  const payload = { event, t: Math.round(performance.now()), ...data };
  for (const l of listeners) {
    try { l(payload); } catch { /* listeners never break the ad */ }
  }
  // Hook for whoever wraps the ad: window.cofeeAdTrack = (e) => { ... }
  try { window.cofeeAdTrack?.(payload); } catch { /* ignore */ }
  try { window.parent?.postMessage({ source: 'cofee-playable', ...payload }, '*'); } catch { /* ignore */ }
  if (location.search.includes('debug')) console.debug('[cofee-ad]', payload);
}

export function onTrack(fn) {
  listeners.push(fn);
}

// The one exit. `target` is 'store', 'demo' or 'site'.
export function openCta(target = 'store') {
  const url = target === 'demo' ? LINKS.demo : target === 'site' ? LINKS.site : storeUrl();
  track('cta_click', { target, url });
  try {
    if (window.FbPlayableAd?.onCTAClick) { window.FbPlayableAd.onCTAClick(); return; }
    if (window.ExitApi?.exit) { window.ExitApi.exit(); return; }
    const m = mraid();
    if (m?.open) { m.open(url); return; }
  } catch { /* fall through to the browser */ }
  // Sandboxed preview frames (e.g. a hosted demo page) often block
  // window.open but still follow a real link.
  let w = null;
  try { w = window.open(url, '_blank', 'noopener'); } catch { /* blocked */ }
  if (!w) {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
}
