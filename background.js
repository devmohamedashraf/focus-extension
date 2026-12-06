const DEFAULT_SITES = ['youtube.com', 'x.com', 'twitter.com', 'instagram.com', 'facebook.com', 'reddit.com', 'tiktok.com', 'netflix.com'];
const DEFAULT_SETTINGS = { defaultMinutes: 25, dailyGoal: 120, snoozeWait: 15, snoozeMin: 5, strict: false, suggestions: [] };
// Badge colour for each accent (the light-mode shade; see ACCENTS in lib.js).
const BADGE = { blue: '#2f4bd0', violet: '#6d3fd6', pink: '#c2307a', red: '#c8372d', orange: '#b45309', green: '#1d7f45', teal: '#0b7a85' };
const day = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA');

async function read() {
  const d = await chrome.storage.local.get({ session: null, snoozeUntil: 0, blocked: DEFAULT_SITES, allowed: [], sessions: [], events: [], settings: {} });
  d.settings = { ...DEFAULT_SETTINGS, ...d.settings };
  return d;
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A site entry is a domain ("reddit.com") or a domain plus a path ("reddit.com/r/all").
// The filter matches pages on that domain or any subdomain, under that path if there
// is one, and captures the full URL for the blocked page.
const siteFilter = (entry) => {
  const i = entry.search(/[/?]/);
  if (i < 0) return `^(https?://(?:[^/@]*\\.)?${esc(entry)}(?:[:/?#].*)?)$`;
  return `^(https?://(?:[^/@]*\\.)?${esc(entry.slice(0, i))}(?::\\d+)?${esc(entry.slice(i))}(?:[/?#&].*)?)$`;
};

async function sync() {
  const { session, snoozeUntil, blocked, allowed, settings } = await read();
  const now = Date.now();
  if (session && session.endsAt <= now) { await finish(true, false); return; }
  const live = !!session;
  const blocking = live && !session.break && snoozeUntil <= now;

  const old = await chrome.declarativeNetRequest.getDynamicRules();
  const addRules = blocking
    ? blocked.map((d, i) => ({
        id: i + 1,
        priority: 1,
        action: { type: 'redirect', redirect: { regexSubstitution: `chrome-extension://${chrome.runtime.id}/blocked.html?url=\\1` } },
        condition: { regexFilter: siteFilter(d), resourceTypes: ['main_frame'] }
      })).concat(allowed.map((d, i) => ({
        // Allowed pages win over blocked sites because of the higher priority.
        id: 1000 + i,
        priority: 2,
        action: { type: 'allow' },
        condition: { regexFilter: siteFilter(d), resourceTypes: ['main_frame'] }
      })))
    : [];
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: old.map((r) => r.id), addRules });

  chrome.action.setBadgeText({ text: live ? (session.break ? 'brk' : 'on') : '' });
  chrome.action.setBadgeBackgroundColor({ color: BADGE[settings.accent] || BADGE.blue });

  if (live) chrome.alarms.create('end', { when: session.endsAt });
  else chrome.alarms.clear('end');
  if (live && snoozeUntil > now) chrome.alarms.create('snooze', { when: snoozeUntil });
}

async function finish(completed, notify) {
  const { session, sessions } = await read();
  if (!session) return;
  const end = Math.min(Date.now(), session.endsAt);
  const actual = Math.round((end - session.startedAt) / 60000);
  const patch = { session: null, snoozeUntil: 0 };
  // Breaks aren't focus time, so they're not saved as sessions.
  if (actual >= 1 && !session.break) {
    sessions.push({
      id: session.startedAt, intention: session.intention, startedAt: session.startedAt,
      endedAt: end, plannedMin: session.minutes, actualMin: actual, completed
    });
    patch.sessions = sessions.slice(-2000);
  }
  await chrome.storage.local.set(patch);
  if (notify) {
    chrome.notifications.create({
      type: 'basic', iconUrl: 'icons/128.png',
      title: session.break ? 'Break over' : 'Session done',
      message: session.break ? 'Ready for the next one?' : `${actual} minutes on: ${session.intention}`
    });
  }
}

async function addEvent(kind, url) {
  const { events, blocked } = await read();
  let site = 'unknown';
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    // Credit the entry that blocked it; a path entry wins over its whole domain.
    const hits = blocked.filter((d) => new RegExp(siteFilter(d)).test(url));
    site = hits.sort((x, y) => y.length - x.length)[0] || host;
  } catch (e) {}
  events.push({ t: Date.now(), site, kind });
  await chrome.storage.local.set({ events: events.slice(-20000) });
}

chrome.runtime.onMessage.addListener((m, _sender, reply) => {
  (async () => {
    let ok = true;
    const { session, settings } = await read();
    const live = session && session.endsAt > Date.now();
    if (m.type === 'start') {
      const now = Date.now();
      await chrome.storage.local.set({
        session: { intention: m.intention, startedAt: now, endsAt: now + m.minutes * 60000, minutes: m.minutes, break: !!m.break },
        snoozeUntil: 0
      });
    } else if (m.type === 'stop') {
      if (live && settings.strict && !session.break) ok = false;
      else await finish(false, false);
    } else if (m.type === 'snooze') {
      if (settings.strict) ok = false;
      else {
        await addEvent('snooze', m.url);
        await chrome.storage.local.set({ snoozeUntil: Date.now() + settings.snoozeMin * 60000 });
      }
    } else if (m.type === 'held') {
      await addEvent('block', m.url);
    }
    reply({ ok });
  })();
  return true;
});

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'end') finish(true, true);
  if (a.name === 'snooze') sync();
});

chrome.storage.onChanged.addListener((c) => {
  if (c.session || c.snoozeUntil || c.blocked || c.allowed || c.settings) sync();
});

chrome.runtime.onInstalled.addListener(async () => {
  const { blocked } = await chrome.storage.local.get({ blocked: null });
  if (!blocked) await chrome.storage.local.set({ blocked: DEFAULT_SITES });
  sync();
});
chrome.runtime.onStartup.addListener(sync);
