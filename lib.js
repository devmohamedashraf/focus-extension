const DEFAULT_SETTINGS = {
  defaultMinutes: 25, dailyGoal: 120, snoozeWait: 15, snoozeMin: 5, strict: false,
  suggestions: ['Coding', 'Reading', 'Learning', 'Writing', 'Working'],
  // Blocked page: headline ('' = default), reminders ('builtin', 'mine' or 'off'),
  // your own reminders, and which details to show.
  bpHeadline: '', bpReminders: 'builtin', bpMine: [], bpGoal: true, bpTime: true, bpHeld: true
};
const DEFAULT_HEADLINE = 'This can wait.';
const $ = (id) => document.getElementById(id);
const dayKey = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA');
const fmtMin = (m) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} min`);
const hueOf = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

async function loadAll() {
  const d = await chrome.storage.local.get({ session: null, snoozeUntil: 0, blocked: [], allowed: [], sessions: [], events: [], settings: {} });
  d.settings = { ...DEFAULT_SETTINGS, ...d.settings };
  return d;
}

// Turns what someone typed or a page URL into a site entry: a domain
// ("reddit.com") or a domain and path ("reddit.com/r/all"). Returns null if
// there's no valid domain in it.
function normalizeSite(input) {
  const s = String(input).trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/#.*$/, '');
  const i = s.search(/[/?]/);
  const host = (i < 0 ? s : s.slice(0, i)).toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '');
  let path = i < 0 ? '' : s.slice(i);
  if (path.startsWith('?')) path = '/' + path;
  path = path.replace(/\/+$/, '');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return null;
  return host + path;
}

// Logos for popular sites, from svgl.app (see icons/sites). Keys are files in
// icons/sites; the ones in DARK_LOGOS also have a "-dark" file for dark mode.
const SITE_LOGOS = {
  'youtube.com': 'youtube', 'youtu.be': 'youtube', 'x.com': 'x', 'twitter.com': 'twitter',
  'instagram.com': 'instagram', 'facebook.com': 'facebook', 'fb.com': 'facebook', 'reddit.com': 'reddit',
  'tiktok.com': 'tiktok', 'netflix.com': 'netflix', 'twitch.tv': 'twitch', 'discord.com': 'discord',
  'pinterest.com': 'pinterest', 'linkedin.com': 'linkedin', 'snapchat.com': 'snapchat',
  'threads.net': 'threads', 'threads.com': 'threads', 'bsky.app': 'bluesky', 'spotify.com': 'spotify',
  'telegram.org': 'telegram', 't.me': 'telegram', 'whatsapp.com': 'whatsapp', 'primevideo.com': 'primevideo',
  'disneyplus.com': 'disneyplus', 'hulu.com': 'hulu', 'kick.com': 'kick', 'roblox.com': 'roblox',
  'steampowered.com': 'steam', 'steamcommunity.com': 'steam', 'messenger.com': 'messenger',
  'mastodon.social': 'mastodon', 'vk.com': 'vk'
};
const DARK_LOGOS = new Set(['x', 'tiktok', 'threads', 'hulu', 'kick', 'roblox']);

// The logo key for a site entry ("m.youtube.com/shorts" → "youtube"), or null.
function siteLogo(entry) {
  const host = String(entry).split(/[/?]/)[0].toLowerCase();
  for (const d in SITE_LOGOS) if (host === d || host.endsWith('.' + d)) return SITE_LOGOS[d];
  return null;
}

// Fills a tile with the site's logo, or its first letter when there's no logo.
function fillTile(el, entry) {
  const key = siteLogo(entry);
  el.classList.toggle('logo', !!key);
  if (!key) { el.textContent = (String(entry)[0] || '?').toUpperCase(); return; }
  const img = (file, cls) => {
    const i = document.createElement('img');
    i.src = `icons/sites/${file}.svg`;
    i.alt = '';
    if (cls) i.className = cls;
    return i;
  };
  el.replaceChildren(...(DARK_LOGOS.has(key) ? [img(key, 'logo-l'), img(key + '-dark', 'logo-d')] : [img(key)]));
}

// The whole-domain entry in a list that covers this host, if any.
const domainEntryFor = (list, host) => list.find((d) => !/[/?]/.test(d) && (host === d || host.endsWith('.' + d)));

function todayStats(d) {
  const k = dayKey();
  return {
    minutes: d.sessions.filter((s) => dayKey(s.endedAt) === k).reduce((a, s) => a + s.actualMin, 0),
    blocks: d.events.filter((e) => e.kind === 'block' && dayKey(e.t) === k).length
  };
}

function streak(sessions) {
  const days = new Set(sessions.map((s) => dayKey(s.endedAt)));
  const d = new Date();
  if (!days.has(dayKey(d.getTime()))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(d.getTime()))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

function setupTheme(btn) {
  const dark = () => {
    const t = document.documentElement.dataset.theme;
    return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  };
  const sun = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const moon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>';
  // Icon buttons show the mode you'd switch to; text buttons say it.
  const paint = () => {
    const label = dark() ? 'Light mode' : 'Dark mode';
    if (btn.classList.contains('icon-btn')) {
      btn.innerHTML = dark() ? sun : moon;
      btn.setAttribute('aria-label', `Switch to ${label.toLowerCase()}`);
    } else btn.textContent = label;
  };
  btn.addEventListener('click', () => { setTheme(dark() ? 'light' : 'dark'); paint(); });
  window.addEventListener('storage', paint);
  window.addEventListener('themechange', paint);
  paint();
}

// Accent colours offered in Settings. The CSS for each lives in theme.css.
const ACCENTS = [
  { key: 'blue', name: 'Blue', light: '#2f4bd0', dark: '#7d92ff' },
  { key: 'violet', name: 'Violet', light: '#6d3fd6', dark: '#a98bff' },
  { key: 'pink', name: 'Pink', light: '#c2307a', dark: '#ff86bf' },
  { key: 'red', name: 'Red', light: '#c8372d', dark: '#ff8278' },
  { key: 'orange', name: 'Orange', light: '#b45309', dark: '#ffa04d' },
  { key: 'green', name: 'Green', light: '#1d7f45', dark: '#4fd38a' },
  { key: 'teal', name: 'Teal', light: '#0b7a85', dark: '#3fd0dc' }
];

// Theme is 'system', 'light' or 'dark'. Saved in localStorage so theme.js can
// apply it before the page paints.
function themeSetting() {
  const t = localStorage.getItem('theme');
  return t === 'light' || t === 'dark' ? t : 'system';
}
function setTheme(mode) {
  const root = document.documentElement;
  if (mode === 'light' || mode === 'dark') { localStorage.setItem('theme', mode); root.dataset.theme = mode; }
  else { localStorage.removeItem('theme'); delete root.dataset.theme; }
  window.dispatchEvent(new Event('themechange'));
}
function setAccent(key) {
  const root = document.documentElement;
  localStorage.setItem('accent', key);
  if (key === 'blue') delete root.dataset.accent; else root.dataset.accent = key;
}

// Customizable select (appearance: base-select). Falls back to a classic select where unsupported.
function makeSelect({ label, options, value, onChange, alignItemWithTrigger = true }) {
  const sel = document.createElement('select');
  sel.className = 'select';
  if (label) sel.setAttribute('aria-label', label);
  const btn = document.createElement('button');
  btn.append(document.createElement('selectedcontent'));
  sel.append(btn);
  options.forEach((o) => {
    const op = document.createElement('option');
    op.value = String(o.value);
    op.textContent = o.label;
    sel.append(op);
  });
  sel.value = String(value);
  if (alignItemWithTrigger && CSS.supports('appearance', 'base-select')) {
    const positionPicker = (pointerType) => {
      delete sel.dataset.alignItem;
      if (pointerType === 'touch' || sel.selectedIndex < 0) return;
      const rect = sel.getBoundingClientRect();
      const style = getComputedStyle(sel);
      const rowHeight = parseFloat(style.getPropertyValue('--select-row-height'));
      const padding = parseFloat(style.getPropertyValue('--select-menu-padding'));
      if (!Number.isFinite(rowHeight) || !Number.isFinite(padding)) return;
      const height = sel.options.length * rowHeight + padding * 2;
      const offset = padding + (sel.selectedIndex + 0.5) * rowHeight - rect.height / 2;
      const top = rect.top - offset;
      // Keep the normal anchored dropdown when the full aligned menu won't fit.
      if (top < 20 || top + height > innerHeight - 20 || height > Math.min(320, innerHeight * 0.6)) return;
      // The picker is in the top layer: use viewport coordinates directly.
      // An unresolved implicit CSS anchor can otherwise place it at (0, 0).
      sel.style.setProperty('--select-picker-top', `${top}px`);
      sel.style.setProperty('--select-picker-left', `${rect.left}px`);
      sel.style.setProperty('--select-picker-width', `${rect.width}px`);
      sel.dataset.alignItem = 'true';
    };
    sel.addEventListener('pointerdown', (event) => {
      if (!sel.matches(':open')) positionPicker(event.pointerType);
    });
    sel.addEventListener('keydown', () => {
      if (!sel.matches(':open')) positionPicker('keyboard');
    });
  }
  if (onChange) sel.addEventListener('change', () => onChange(sel.value));
  return sel;
}

// Return to native anchoring if the page moves while an aligned picker is open.
// One shared listener avoids accumulating handlers as dashboard views re-render.
function resetSelectAlignment(event) {
  if (event.type === 'scroll' && event.target instanceof Element && event.target.closest('.select')) return;
  document.querySelectorAll('.select[data-align-item]').forEach((select) => {
    delete select.dataset.alignItem;
  });
}
document.addEventListener('scroll', resetSelectAlignment, true);
window.addEventListener('resize', resetSelectAlignment);
