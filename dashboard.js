let data = null;
let range = '7';
const DAY = 864e5;

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const pad = (n) => String(n).padStart(2, '0');
const live = () => !!(data.session && data.session.endsAt > Date.now());
const locked = () => !!(data.settings.strict && live());
const save = (patch) => {
  data.settings = { ...data.settings, ...patch };
  return chrome.storage.local.set({ settings: data.settings });
};
const mark = (s, size = 40) => {
  const el = h('span', { class: 'cm', 'aria-hidden': 'true', style: `--h:${hueOf(s)};width:${size}px;height:${size}px;font-size:${Math.round(size * 0.4)}px` });
  fillTile(el, s);
  return el;
};

function sinceOf(r) {
  if (r === 'all') return 0;
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - (Number(r) - 1));
  return d.getTime();
}

function fmtWhen(t) {
  const d = new Date(t);
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (dayKey(t) === dayKey()) return 'Today ' + time;
  if (dayKey(t) === dayKey(y.getTime())) return 'Yesterday ' + time;
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ' + time;
}

function chart(cols, max, goal, mode) {
  const plot = h('div', { class: 'plot' });
  cols.forEach((c) =>
    plot.append(h('div', { class: 'col', title: c.tip }, h('span', { class: 'b' + (c.hot ? ' hot' : ''), style: `height:${c.v ? Math.max(2, (100 * c.v) / max) : 0}%` })))
  );
  if (goal) plot.append(h('div', { class: 'goal', style: `bottom:${(100 * goal) / max}%` }, h('span', {}, 'Goal')));
  return h('div', { class: 'chart ' + mode }, plot, h('div', { class: 'axis' }, cols.map((c) => h('span', {}, c.label || ''))));
}

function insight(ss, ev) {
  if (!ss.length && !ev.length) return 'Nothing here yet. Start a session from the toolbar icon and this page fills in.';
  const parts = [];
  if (ev.length >= 3) {
    const byH = Array(24).fill(0);
    const bySite = {};
    ev.forEach((e) => { byH[new Date(e.t).getHours()]++; bySite[e.site] = (bySite[e.site] || 0) + 1; });
    const peak = byH.indexOf(Math.max(...byH));
    const [top, n] = Object.entries(bySite).sort((a, b) => b[1] - a[1])[0];
    parts.push(`Most blocks land around ${pad(peak)}:00, and ${top} is behind ${Math.round((100 * n) / ev.length)}% of them.`);
  }
  if (ss.length >= 3) parts.push(`You finish ${Math.round((100 * ss.filter((s) => s.completed).length) / ss.length)}% of the sessions you start.`);
  return parts.join(' ') || 'A few more sessions and patterns start to show.';
}

function overview() {
  const since = sinceOf(range);
  const ss = data.sessions.filter((s) => s.endedAt >= since);
  const ev = data.events.filter((e) => e.kind === 'block' && e.t >= since);
  const total = ss.reduce((a, s) => a + s.actualMin, 0);
  const done = ss.filter((s) => s.completed).length;
  const goal = data.settings.dailyGoal;
  const today = todayStats(data).minutes;

  const tabs = makeSelect({
    label: 'Range', value: range,
    options: [{ value: '7', label: 'Last 7 days' }, { value: '30', label: 'Last 30 days' }, { value: 'all', label: 'All time' }],
    onChange: (v) => { range = v; route(); }
  });

  const stat = (label, value) => h('div', {}, h('dt', { class: 'sub' }, label), h('dd', { class: 'num' }, value));
  const stats = h('dl', { class: 'stats' },
    stat('Focused', fmtMin(total)),
    stat('Sessions', ss.length),
    stat('Completed', ss.length ? Math.round((100 * done) / ss.length) + '%' : '–'),
    stat('Blocks held', ev.length),
    stat('Average session', ss.length ? fmtMin(Math.round(total / ss.length)) : '–'),
    stat('Day streak', streak(data.sessions)));

  const first = Math.min(Date.now(), ...data.sessions.map((s) => s.startedAt), ...data.events.map((e) => e.t));
  const n = range === 'all' ? Math.min(90, Math.max(7, Math.ceil((Date.now() - first) / DAY) + 1)) : Number(range);
  const every = n <= 7 ? 1 : n <= 31 ? 5 : 15;
  const byDay = {};
  data.sessions.forEach((s) => { const k = dayKey(s.endedAt); byDay[k] = (byDay[k] || 0) + s.actualMin; });
  const days = Array.from({ length: n }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (n - 1 - i)); return d; });
  const dayCols = days.map((d, i) => {
    const v = byDay[dayKey(d.getTime())] || 0;
    const label = (n - 1 - i) % every === 0
      ? (n <= 7 ? d.toLocaleDateString([], { weekday: 'short' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' }))
      : '';
    return { v, label, tip: `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}: ${fmtMin(v)}` };
  });
  const dayMax = Math.max(1, goal, ...dayCols.map((c) => c.v));

  const byH = Array(24).fill(0);
  ev.forEach((e) => byH[new Date(e.t).getHours()]++);
  const hMax = Math.max(1, ...byH);
  const hourCols = byH.map((v, i) => ({ v, hot: v > 0 && v === hMax, label: i % 6 === 0 ? pad(i) : '', tip: `${pad(i)}:00 – ${v} ${v === 1 ? 'block' : 'blocks'}` }));

  const byName = {};
  ss.forEach((x) => { const k = x.intention.trim().toLowerCase(); (byName[k] ||= { name: x.intention.trim(), min: 0 }).min += x.actualMin; });
  const names = Object.values(byName).sort((a, b) => b.min - a.min).slice(0, 6);
  const nameMax = names.length ? names[0].min : 1;

  const bySite = {};
  ev.forEach((e) => { bySite[e.site] = (bySite[e.site] || 0) + 1; });
  const top = Object.entries(bySite).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const topMax = top.length ? top[0][1] : 1;

  return [
    h('div', { class: 'head' }, h('div', {}, h('h1', {}, 'Overview'), goal > 0 && h('p', { class: 'sub num' }, `Today: ${today} of ${goal} min`)), tabs),
    h('p', { class: 'lead' }, insight(ss, ev)),
    stats,
    h('section', {}, h('h2', {}, 'Focused time'), chart(dayCols, dayMax, goal, 'solid')),
    names.length > 0 && h('section', {}, h('h2', {}, 'Where the time goes'),
      h('ul', { class: 'list' }, names.map((n) => h('li', { class: 'row' }, mark(n.name),
        h('div', { class: 'row-main' },
          h('div', { class: 'row-top' }, h('span', { class: 'name truncate' }, n.name), h('span', { class: 'sub num' }, fmtMin(n.min))),
          h('div', { class: 'share' }, h('span', { style: `width:${(100 * n.min) / nameMax}%` }))))))),
    h('section', {}, h('h2', {}, 'When you get pulled away'), chart(hourCols, hMax, 0, 'tint')),
    h('section', {}, h('h2', {}, 'Top distractions'),
      top.length
        ? h('ul', { class: 'list' }, top.map(([site, c]) => h('li', { class: 'row' }, mark(site),
            h('div', { class: 'row-main' },
              h('div', { class: 'row-top' }, h('span', { class: 'name truncate' }, site), h('span', { class: 'sub num' }, `${c} ${c === 1 ? 'block' : 'blocks'}`)),
              h('div', { class: 'share' }, h('span', { style: `width:${(100 * c) / topMax}%` }))))))
        : h('p', { class: 'sub' }, 'No blocks in this range.'))
  ];
}

function sessions() {
  const list = data.sessions.slice().reverse().slice(0, 100);
  return [
    h('div', { class: 'head' }, h('h1', {}, 'Sessions'), h('span', { class: 'sub num' }, `${data.sessions.length} total`)),
    list.length
      ? h('ul', { class: 'list' }, list.map((s) => h('li', { class: 'row' }, mark(s.intention),
          h('div', { class: 'row-main' },
            h('div', { class: 'row-top' }, h('span', { class: 'name truncate' }, s.intention), h('span', { class: 'sub num', style: 'font-size:12px;flex-shrink:0' }, fmtWhen(s.endedAt))),
            h('div', { class: 'meta' }, h('span', { class: 'ink' }, s.completed ? 'Completed' : 'Ended early'), h('span', {}, `${s.actualMin} of ${s.plannedMin} min`))),
          h('button', { class: 'btn btn-ghost act', type: 'button', 'aria-label': 'Delete session', onclick: () => chrome.storage.local.set({ sessions: data.sessions.filter((x) => x.id !== s.id) }) }, 'Delete'))))
      : h('p', { class: 'sub' }, 'No sessions yet. Sessions under a minute are not saved.')
  ];
}

function sites() {
  const since = Date.now() - 30 * DAY;
  const counts = {};
  data.events.filter((e) => e.kind === 'block' && e.t >= since).forEach((e) => { counts[e.site] = (counts[e.site] || 0) + 1; });

  // One add form per list. Entries can be a domain or a domain and path.
  const addForm = (key, id, label, placeholder, disabled) => {
    const input = h('input', { id, class: 'input', placeholder, 'aria-label': label, autocomplete: 'off', disabled });
    return h('form', { class: 'add', onsubmit: (e) => {
      e.preventDefault();
      const entry = normalizeSite(input.value);
      if (!entry || data[key].includes(entry)) { input.select(); return; }
      input.value = '';
      chrome.storage.local.set({ [key]: [...data[key], entry] });
    } }, input, h('button', { class: 'btn btn-soft', type: 'submit', disabled }, 'Add'));
  };
  const remove = (key, entry) => chrome.storage.local.set({ [key]: data[key].filter((x) => x !== entry) });
  const pathNote = (d) => (/[/?]/.test(d) ? 'Only this part of the site' : 'The whole site');

  return [
    h('div', { class: 'head' }, h('h1', {}, 'Sites'), h('span', { class: 'sub num' }, `${data.blocked.length} blocked`)),
    h('section', {},
      h('h2', {}, 'Blocked during a session'),
      h('p', { class: 'sub' }, 'Add a site, or just part of one, like reddit.com/r/all.'),
      addForm('blocked', 'site', 'Site to block', 'example.com or example.com/path', false),
      locked() && h('p', { class: 'sub' }, 'Strict mode is on. Sites stay locked until the session ends.'),
      data.blocked.length
        ? h('ul', { class: 'list' }, data.blocked.map((d) => h('li', { class: 'row' }, mark(d),
            h('div', { class: 'row-main' }, h('span', { class: 'name truncate' }, d),
              h('span', { class: 'meta' }, `${pathNote(d)} · ${counts[d] || 0} ${(counts[d] || 0) === 1 ? 'block' : 'blocks'} in the last 30 days`)),
            h('button', { class: 'btn btn-ghost act', type: 'button', disabled: locked(), onclick: () => remove('blocked', d) }, 'Remove'))))
        : h('p', { class: 'sub' }, 'Nothing is blocked. Add a site above.')),
    h('section', {},
      h('h2', {}, 'Always allowed'),
      h('p', { class: 'sub' }, 'Pages that stay open even when their site is blocked, like a playlist you work to.'),
      addForm('allowed', 'allow', 'Page to allow', 'youtube.com/playlist?list=…', locked()),
      locked() && h('p', { class: 'sub' }, 'You can add pages here once the session ends.'),
      data.allowed.length
        ? h('ul', { class: 'list' }, data.allowed.map((d) => h('li', { class: 'row' }, mark(d),
            h('div', { class: 'row-main' }, h('span', { class: 'name truncate' }, d), h('span', { class: 'meta' }, pathNote(d))),
            h('button', { class: 'btn btn-ghost act', type: 'button', onclick: () => remove('allowed', d) }, 'Remove'))))
        : h('p', { class: 'sub' }, 'Nothing is allowed yet.'))
  ];
}

// The page people see when they open a blocked site, with a live preview.
// Changes save as you go; the preview updates itself from storage.
function blockpage() {
  const s = data.settings;
  const row = (label, help, control) => h('div', { class: 'setting' }, h('div', {}, h('p', { class: 'lbl' }, label), h('p', { class: 'sub' }, help)), control);
  // Typing saves after a short pause, not on every key.
  const timers = {};
  const saveSoon = (patch) => {
    const key = Object.keys(patch)[0];
    clearTimeout(timers[key]);
    timers[key] = setTimeout(() => save(patch), 300);
  };
  const toggle = (key, label) => h('button', {
    class: 'switch', type: 'button', role: 'switch', 'aria-label': label, 'aria-checked': String(s[key]),
    onclick: (e) => { const v = !data.settings[key]; e.currentTarget.setAttribute('aria-checked', String(v)); save({ [key]: v }); }
  });

  const mine = h('textarea', {
    class: 'input area', rows: 5, 'aria-label': 'Your reminders',
    placeholder: 'One per line, like:\nFinish the draft first.\nFuture you will thank you.',
    oninput: (e) => saveSoon({ bpMine: e.target.value.split('\n').map((x) => x.trim().slice(0, 160)).filter(Boolean).slice(0, 50) })
  });
  mine.value = s.bpMine.join('\n');
  const mineWrap = h('div', { class: 'mine' }, mine);
  mineWrap.hidden = s.bpReminders !== 'mine';

  const kinds = [['builtin', 'Built-in'], ['mine', 'Mine'], ['off', 'Off']];
  const tabs = h('div', { class: 'tabs', role: 'radiogroup', 'aria-label': 'Reminder' },
    kinds.map(([v, label]) => h('button', {
      class: 'tab', type: 'button', role: 'radio', 'aria-checked': String(s.bpReminders === v),
      onclick: () => {
        tabs.querySelectorAll('.tab').forEach((t, i) => t.setAttribute('aria-checked', String(kinds[i][0] === v)));
        mineWrap.hidden = v !== 'mine';
        save({ bpReminders: v });
        if (v === 'mine') mine.focus();
      }
    }, label)));

  const frame = h('iframe', { class: 'bp-frame', src: 'blocked.html?preview', title: 'Preview of the blocked page', tabindex: '-1' });

  return [
    h('div', { class: 'head' }, h('h1', {}, 'Block page'),
      h('button', { class: 'btn btn-soft', type: 'button', onclick: () => chrome.tabs.create({ url: chrome.runtime.getURL('blocked.html?preview') }) }, 'Open full preview')),
    h('div', { class: 'bp' },
      h('div', { class: 'bp-form' },
        h('section', {}, h('h2', {}, 'Message'),
          row('Headline', 'The big line at the top.',
            h('input', { class: 'input', style: 'width:240px', maxlength: 60, 'aria-label': 'Headline', placeholder: DEFAULT_HEADLINE, value: s.bpHeadline,
              oninput: (e) => saveSoon({ bpHeadline: e.target.value.trim() }) })),
          row('Reminder', 'A short line under the headline, picked at random each time.', tabs),
          mineWrap),
        h('section', {}, h('h2', {}, 'Details'),
          row('Your goal', 'What you said you\'d work on.', toggle('bpGoal', 'Show your goal')),
          row('Time left', 'The session countdown.', toggle('bpTime', 'Show time left')),
          row('Blocks held today', 'How many times Focus stopped you today.', toggle('bpHeld', 'Show blocks held today')))),
      h('div', { class: 'bp-preview' }, h('p', { class: 'sub' }, 'Preview'), h('div', { class: 'bp-screen' }, frame)))
  ];
}

function download(name, type, text) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a);
  a.click();
  a.remove();
}

function settings() {
  const s = data.settings;
  const select = (key, opts, fmt) => makeSelect({
    label: key, value: s[key], options: opts.map((o) => ({ value: o, label: fmt(o) })),
    onChange: (v) => save({ [key]: Number(v) })
  });
  const row = (label, help, control) => h('div', { class: 'setting' }, h('div', {}, h('p', { class: 'lbl' }, label), h('p', { class: 'sub' }, help)), control);

  const csvCell = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  const exportCsv = () => download('focus-sessions.csv', 'text/csv',
    ['started,ended,intention,planned_min,actual_min,completed',
      ...data.sessions.map((x) => [new Date(x.startedAt).toISOString(), new Date(x.endedAt).toISOString(), csvCell(x.intention), x.plannedMin, x.actualMin, x.completed].join(','))].join('\n'));
  const exportJson = () => download('focus-data.json', 'application/json', JSON.stringify({ sessions: data.sessions, events: data.events, blocked: data.blocked, settings: data.settings }, null, 2));

  let armed = false;
  const clear = h('button', { class: 'btn btn-soft', type: 'button', onclick: async () => {
    if (!armed) {
      armed = true;
      clear.textContent = 'Click again to clear';
      setTimeout(() => { armed = false; clear.textContent = 'Clear history'; }, 4000);
      return;
    }
    await chrome.storage.local.set({ sessions: [], events: [] });
  } }, 'Clear history');

  return [
    h('div', { class: 'head' }, h('h1', {}, 'Settings')),
    h('section', {},
      row('Default session length', 'What the popup starts with.', select('defaultMinutes', [15, 25, 50, 90, 120], (o) => `${o} min`)),
      row('Quick names', 'Suggestions under the session name. Separate with commas.',
        h('input', { class: 'input', style: 'width:240px', 'aria-label': 'Quick names', value: s.suggestions.join(', '),
          onchange: (e) => save({ suggestions: [...new Set(e.target.value.split(',').map((x) => x.trim().slice(0, 24)).filter(Boolean))].slice(0, 8) }) })),
      row('Daily goal', 'Focused minutes per day. Set 0 to hide the goal.',
        h('input', { class: 'input sel', type: 'number', min: 0, max: 600, step: 15, value: s.dailyGoal, onchange: (e) => save({ dailyGoal: Math.max(0, Math.min(600, Number(e.target.value) || 0)) }) })),
      row('Unblock delay', 'How long the unblock button stays disabled on the block page.', select('snoozeWait', [0, 15, 30, 60], (o) => (o ? `${o} sec` : 'None'))),
      row('Unblock length', 'How long a site opens up once you unblock it.', select('snoozeMin', [1, 5, 10, 15], (o) => `${o} min`)),
      row('Strict mode', locked() ? 'Locked until the current session ends.' : 'No unblocking and no ending a session early.',
        h('button', { class: 'switch', type: 'button', role: 'switch', 'aria-label': 'Strict mode', 'aria-checked': String(s.strict), disabled: locked(), onclick: () => save({ strict: !s.strict }) }))),
    h('section', {}, h('h2', {}, 'Appearance'),
      row('Theme', 'System follows your computer.',
        h('div', { class: 'tabs', role: 'radiogroup', 'aria-label': 'Theme' },
          [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']].map(([v, label]) =>
            h('button', { class: 'tab', type: 'button', role: 'radio', 'aria-checked': String(themeSetting() === v), onclick: () => { setTheme(v); route(); } }, label)))),
      row('Accent colour', 'Buttons, progress and highlights.',
        h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Accent colour' },
          ACCENTS.map((c) => h('button', {
            class: 'swatch', type: 'button', role: 'radio', title: c.name, 'aria-label': c.name,
            'aria-checked': String((localStorage.getItem('accent') || 'blue') === c.key),
            style: `--sw-l:${c.light};--sw-d:${c.dark}`,
            onclick: () => { setAccent(c.key); save({ accent: c.key }); route(); }
          }))))),
    h('section', {},
      row('Support Focus', 'Free, with no ads and no account. A coffee helps keep it that way.', kofiButton())),
    h('section', {}, h('h2', {}, 'Data'),
      h('p', { class: 'sub' }, `${data.sessions.length} sessions and ${data.events.length} block events, stored only in this browser.`),
      h('div', { class: 'btns' },
        h('button', { class: 'btn btn-soft', type: 'button', onclick: exportCsv }, 'Export sessions (CSV)'),
        h('button', { class: 'btn btn-soft', type: 'button', onclick: exportJson }, 'Export everything (JSON)'),
        clear))
  ];
}

// A settings-row button with Ko-fi's coral cup, so it reads as Ko-fi at a glance.
function kofiButton() {
  const cup = h('span', { class: 'cup' });
  cup.innerHTML = document.querySelector('.kofi-chip .cup').innerHTML;
  return h('a', { class: 'btn btn-soft kofi', href: 'https://ko-fi.com/devmohamedashraf', target: '_blank', rel: 'noreferrer' }, cup, 'Buy me a coffee');
}

const pages = { overview, sessions, sites, blockpage, settings };

function route() {
  const r = pages[location.hash.slice(1)] ? location.hash.slice(1) : 'overview';
  document.querySelectorAll('#nav a').forEach((a) => {
    if (a.getAttribute('href') === '#' + r) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  $('page').replaceChildren(...pages[r]().filter(Boolean));
}

async function refresh() { data = await loadAll(); route(); }

window.addEventListener('hashchange', route);
chrome.storage.onChanged.addListener(() => {
  const a = document.activeElement;
  if (a && (a.id === 'site' || a.id === 'allow') && a.value) return;
  // The Block page view keeps its own state, and re-rendering would reload the preview.
  if (location.hash === '#blockpage') { loadAll().then((d) => { data = d; }); return; }
  refresh();
});
setupTheme($('theme'));
$('theme').addEventListener('click', () => { if (location.hash === '#settings') route(); });
refresh();
