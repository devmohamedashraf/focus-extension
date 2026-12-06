// Built-in reminders. One is picked per visit so the timer never interrupts it.
const reminders = [
  "Tomorrow never comes until it's too late",
  "What you give your attention to becomes the substance of your days.",
  "Tomorrow arrives as another now. Practice meeting this one.",
  "A life postponed is still a life being spent.",
  "You cannot keep an hour. You can only choose what it holds.",
  "The future inherits the small decisions you make when no one is watching.",
  "There is no moment outside your life in which to begin living it.",
  "Waiting to feel ready can become a way of never finding out.",
  "Every distraction asks for a little of the only life you have.",
  "An unfinished beginning can teach you what a perfect intention cannot.",
  "Your attention is finite, even when the feed is not.",
  "Some doors open only after you have spent a while doing the work.",
  "The task may be difficult. Imagining it all day can be difficult too.",
  "You do not need certainty to take an honest first step.",
  "The person you hope to become has only your present hands to work with.",
  "What would this hour look like if you treated it as part of your life?",
  "To choose one thing is to let other things wait. That is the price of caring.",
  "Notice how often “later” means asking a future self to carry today.",
  "There is a quiet freedom in doing what you decided mattered.",
  "A day need not be remarkable to contain something worth doing.",
  "Let the work be imperfect enough to exist.",
  "The present rarely feels like the moment you will one day wish you had back.",
  "You can begin while doubt is still in the room.",
  "An intention needs a place in your day, or it remains a wish.",
  "Rest can be chosen freely. Notice when distraction chooses for you.",
  "How much of this waiting is patience, and how much is fear?",
  "You are allowed to return without first punishing yourself for leaving.",
  "A meaningful life also contains ordinary minutes of paying attention.",
  "The next few minutes do not have to repeat the last few.",
  "Not every impulse deserves the authority of a decision.",
  "What matters to you deserves some of the time you actually have."
];
const pick = Math.random();

// ?preview shows the page as set up in the dashboard, without counting a block.
const preview = new URLSearchParams(location.search).has('preview');

// Applies the "Block page" settings from the dashboard.
function customize(settings) {
  $('headline').textContent = settings.bpHeadline || DEFAULT_HEADLINE;
  const list = settings.bpReminders === 'mine' ? settings.bpMine : settings.bpReminders === 'off' ? [] : reminders;
  $('quote').hidden = !list.length;
  $('quote').textContent = list.length ? list[Math.floor(pick * list.length)] : '';
  $('goalBlock').hidden = !settings.bpGoal;
  $('timeStat').hidden = !settings.bpTime;
  $('heldStat').hidden = !settings.bpHeld;
  $('stats').hidden = !settings.bpTime && !settings.bpHeld;
  $('stats').classList.toggle('one', settings.bpTime !== settings.bpHeld);
}

const qi = location.search.indexOf('url=');
const rawTarget = qi >= 0 ? location.search.slice(qi + 4) : '';
const target = /^https?:\/\//.test(rawTarget) ? rawTarget : '';
let session = null;

function tick() {
  if (!session) return;
  const sec = Math.max(0, Math.ceil((session.endsAt - Date.now()) / 1000));
  $('left').textContent = String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
}

function setupSnooze(settings) {
  const btn = $('snooze');
  if (settings.strict) {
    btn.hidden = true;
    $('note').hidden = false;
    $('note').textContent = 'Strict mode is on. This opens again when the session ends.';
    return;
  }
  const label = `Unblock for ${settings.snoozeMin} min`;
  let wait = settings.snoozeWait;
  if (wait <= 0) { btn.textContent = label; btn.disabled = false; return; }
  btn.textContent = `${label} (${wait}s)`;
  const timer = setInterval(() => {
    wait -= 1;
    if (wait > 0) { btn.textContent = `${label} (${wait}s)`; return; }
    clearInterval(timer);
    btn.textContent = label;
    btn.disabled = false;
  }, 1000);
}

(async function init() {
  if (!preview) await chrome.runtime.sendMessage({ type: 'held', url: target });
  const data = await loadAll();
  customize(data.settings);
  session = data.session;
  if (!session || session.endsAt <= Date.now()) {
    if (preview) {
      $('goal').textContent = 'Finish the invoice PDF';
      session = { endsAt: Date.now() + 18 * 60000 + 42000 };
    } else if (target) { location.replace(target); return; }
  } else {
    $('goal').textContent = session.intention;
  }
  $('held').textContent = todayStats(data).blocks;
  tick();
  setupSnooze(data.settings);
})();

if (preview) {
  chrome.storage.onChanged.addListener(async (c) => { if (c.settings) customize((await loadAll()).settings); });
}

setInterval(tick, 1000);

$('back').addEventListener('click', () => {
  chrome.tabs.getCurrent((t) => (t ? chrome.tabs.remove(t.id) : window.close()));
});

$('snooze').addEventListener('click', async () => {
  const r = await chrome.runtime.sendMessage({ type: 'snooze', url: target });
  if (!r || !r.ok) return;
  if (target) location.replace(target); else window.close();
});
