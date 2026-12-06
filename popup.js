// The toolbar popup: pick the one thing (idle), watch the timer (active),
// and choose what's next when a session ends (done).
const LENGTHS = [15, 25, 45, 60, 90];
const DONE_FOR = 15 * 60000; // how long the "Session done" view stays after a session ends

let data = null;
let doneSeen = 0;
let minutes = null; // the length picked in this popup, if any
const intent = $('intent');

const sendStart = (intention, mins, brk = false) =>
  chrome.runtime.sendMessage({ type: 'start', intention, minutes: mins, break: brk });
const openDash = (hash) => { chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html#' + hash) }); window.close(); };
const clock = (ms) => {
  const sec = Math.ceil(Math.max(0, ms) / 1000);
  return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
};
const timeAt = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function lengthSelect(label) {
  const opts = [...new Set([...LENGTHS, minutes])].sort((a, b) => a - b);
  const sel = makeSelect({
    label,
    options: opts.map((m) => ({ value: m, label: `${m} min` })),
    value: minutes,
    onChange: (v) => { minutes = Number(v); paintLength(); }
  });
  sel.classList.add('pill');
  return sel;
}

function paintLength() {
  $('again').textContent = `Another ${minutes} min`;
}

function paintChips() {
  const cur = intent.value.trim().toLowerCase();
  $('chips').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.textContent.toLowerCase() === cur)));
}

function renderChips() {
  const box = $('chips');
  box.replaceChildren();
  data.settings.suggestions.forEach((name) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = name;
    b.addEventListener('click', () => { intent.value = name; intent.focus(); paintChips(); });
    box.append(b);
  });
  paintChips();
}

function paintToday(ids) {
  const t = todayStats(data);
  const goal = data.settings.dailyGoal;
  $(ids[0]).textContent = goal > 0 ? `${t.minutes} / ${goal} min` : fmtMin(t.minutes);
  $(ids[1]).textContent = t.blocks;
  $(ids[2]).textContent = plural(streak(data.sessions), 'day', 'days');
}

// The last focus session, if it ended recently and hasn't been dismissed.
function recentDone() {
  const last = data.sessions[data.sessions.length - 1];
  if (!last || last.id === doneSeen || Date.now() - last.endedAt > DONE_FOR) return null;
  return last;
}

// The current tab's site, for the "Block this site" row. Null on pages that
// can't be blocked (new tab, settings, other extensions).
let tab = null;
let host = null;
async function readTab() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const u = new URL(tab.url);
    if (/^https?:$/.test(u.protocol)) host = normalizeSite(u.hostname);
  } catch (e) {}
}

// A site's icon: its logo, or a globe for a site without one.
const GLOBE = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>';
function siteTile(el, entry) {
  if (siteLogo(entry)) fillTile(el, entry);
  else { el.classList.remove('logo'); el.innerHTML = GLOBE; }
}

function paintSiteRows() {
  const entry = host && domainEntryFor(data.blocked, host);
  const s = data.session;
  const live = !!(s && s.endsAt > Date.now() && !s.break);
  const locked = live && data.settings.strict && !!entry;
  document.querySelectorAll('.site-line').forEach((row) => {
    row.hidden = !host;
    if (!host) return;
    siteTile(row.querySelector('.initial'), entry || host);
    row.querySelector('.site-host').textContent = entry || host;
    row.querySelector('.site-state').textContent = locked ? 'Blocked · locked till the session ends'
      : entry ? (live ? 'Blocked right now' : 'Blocked during sessions') : 'Not blocked';
    const sw = row.querySelector('.site-switch');
    sw.setAttribute('aria-checked', String(!!entry));
    sw.setAttribute('aria-label', `Block ${entry || host}`);
    sw.disabled = locked;
  });
}

async function toggleSite() {
  const entry = domainEntryFor(data.blocked, host);
  if (entry) { await chrome.storage.local.set({ blocked: data.blocked.filter((d) => d !== entry) }); return; }
  await chrome.storage.local.set({ blocked: [...data.blocked, host] });
  // In a session, reload the tab so the new block takes effect on it now.
  const s = data.session;
  if (s && s.endsAt > Date.now() && !s.break) setTimeout(() => chrome.tabs.reload(tab.id), 300);
}

function show(view) {
  for (const v of ['idle', 'active', 'done']) $(v).hidden = v !== view;
}

async function load() {
  data = await loadAll();
  ({ doneSeen } = await chrome.storage.local.get({ doneSeen: 0 }));
  if (minutes === null) minutes = data.settings.defaultMinutes;
  render();
  paintSiteRows();
}

function render() {
  const s = data.session;
  if (s && s.endsAt > Date.now()) renderActive(s);
  else if (recentDone()) renderDone(recentDone());
  else renderIdle();
}

function renderIdle() {
  show('idle');
  renderChips();
  $('lenSlot').replaceChildren(lengthSelect('Session length'));
  $('strictToggle').setAttribute('aria-checked', String(data.settings.strict));
  paintToday(['minutes', 'blocks', 'streak']);
  $('sites').textContent = `${plural(data.blocked.length, 'site', 'sites')} blocked`;
}

function renderActive(s) {
  show('active');
  const brk = !!s.break;
  const strict = data.settings.strict && !brk;
  $('goal').textContent = s.intention;
  $('state').textContent = `${brk ? 'Sites open' : 'On'} · ends at ${timeAt(s.endsAt)}`;
  $('of').textContent = `left of ${s.minutes} min`;
  $('sessionRows').hidden = brk;
  $('blockedList').hidden = brk;
  $('held').textContent = data.events.filter((e) => e.kind === 'block' && e.t >= s.startedAt).length;
  $('strictPill').textContent = data.settings.strict ? 'On' : 'Off';

  const items = $('blockedItems');
  items.replaceChildren(...data.blocked.slice(0, 3).map((d) => {
    const row = document.createElement('div');
    row.className = 'item site';
    const tile = document.createElement('span');
    tile.className = 'initial';
    siteTile(tile, d);
    const name = document.createElement('span');
    name.textContent = d;
    row.append(tile, name);
    return row;
  }));
  const rest = data.blocked.length - 3;
  $('more').hidden = brk || rest <= 0;
  $('more').textContent = `+${plural(rest, 'more site', 'more sites')}`;

  $('stop').textContent = brk ? 'End break' : 'End session';
  $('stop').hidden = strict;
  $('locked').hidden = !strict;
  $('lockedText').textContent = `Locked till ${timeAt(s.endsAt)}`;
  tick();
}

function renderDone(last) {
  show('done');
  $('doneText').textContent = `${fmtMin(last.actualMin)} on ${last.intention}`;
  $('nextSlot').replaceChildren(lengthSelect('Next session length'));
  paintLength();
  paintToday(['doneMinutes', 'doneBlocks', 'doneStreak']);
}

function tick() {
  const s = data && data.session;
  if (!s || $('active').hidden) return;
  const left = s.endsAt - Date.now();
  $('left').textContent = clock(left);
  $('fill').style.width = Math.min(100, 100 * (1 - left / (s.endsAt - s.startedAt))) + '%';
  if (left <= 0) setTimeout(load, 800);
}
setInterval(tick, 1000);

intent.addEventListener('input', paintChips);
intent.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('start').click(); });

$('start').addEventListener('click', () => {
  const intention = intent.value.trim();
  if (!intention) { intent.focus(); return; }
  sendStart(intention, minutes);
});
$('strictToggle').addEventListener('click', () => {
  chrome.storage.local.set({ settings: { ...data.settings, strict: !data.settings.strict } });
});
$('stop').addEventListener('click', () => chrome.runtime.sendMessage({ type: 'stop' }));

const dismissDone = () => {
  const last = recentDone();
  if (last) chrome.storage.local.set({ doneSeen: last.id });
};
$('again').addEventListener('click', () => {
  const last = recentDone();
  dismissDone();
  sendStart(last ? last.intention : 'Focus', minutes);
});
$('break').addEventListener('click', () => { dismissDone(); sendStart('Break', 5, true); });
$('newTask').addEventListener('click', () => { dismissDone(); intent.value = ''; });

$('open').addEventListener('click', () => openDash('overview'));
$('sites').addEventListener('click', () => openDash('sites'));
$('more').addEventListener('click', () => openDash('sites'));

document.querySelectorAll('.site-switch').forEach((sw) => sw.addEventListener('click', toggleSite));

setupTheme($('theme'));
chrome.storage.onChanged.addListener(load);
readTab().then(load);
