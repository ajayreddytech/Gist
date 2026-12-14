// Gist front end: region tabs, the swipe card stack, interests, and the account panel.
import { DEFAULT_PREFS, MAX_COUNT, MAX_HOURS, MAX_SITES, MAX_PEOPLE, MAX_NAME, SITES_ID, PERSON_PREFIX, sanitizePrefs, selectCards, selectTopic, readFilter } from './select.js';
import { TOPIC_ICONS } from './icons.js';
import { isConfigured, initAccount, signInWithGoogle, signOutUser, loadCloudUser, saveCloudUser, watchCloudUser } from './account.js';

const $ = (sel) => document.querySelector(sel);
// Settings are also kept on this device, with the time they were last changed. They show at once on
// opening, and the newer of the device copy and the account copy is the one that is kept.
// Read state lives in the reader's account.
const SETTINGS_KEY = 'gist.settings';
const OLD_PREFS_KEY = 'gist.prefs';   // settings kept by earlier versions (no time stamp)
const READ_LIMIT = 1500;   // how many read stories are remembered

const state = {
  meta: null,
  stories: [],       // the ranked stories from /api/news for the chosen time frame
  date: null,
  generatedAt: null,
  summaryMode: null,
  errors: [],
  prefs: null,       // the reader's current choices
  prefsAt: 0,        // when the choices were last changed (ms), on any device
  current: null,     // region tab currently shown
  user: null,        // signed-in user, or null
  read: [],          // stories already read, kept across days: [{ id, title, d }]
  isRead: null,      // test for "already read", rebuilt when read changes
  stack: null,       // the cards to read, per category: { start, hours, tabs: { tab: [item] }, updated }
  readReady: false,  // true once the read list is known (the account's list is loaded, or the reader is signed out)
};

// ---------- small helpers ----------
function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (typeof v === 'function' && k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of [].concat(children)) if (c) node.append(c);
  return node;
}

// ---------- read stories (remembered across days) ----------
function setRead(entries) {
  state.read = entries.slice(-READ_LIMIT);
  state.isRead = readFilter(state.read);
}

function saveRead() {
  if (state.user) saveCloudUser(state.user.uid, { read: state.read }).catch((err) => console.error('[gist] read list not saved', err));
}

function isRead(item) {
  return state.isRead ? state.isRead(item) : false;
}

function markRead(item) {
  if (isRead(item)) return;
  setRead([...state.read, { id: item.id, title: item.title || '', link: item.link || '', d: state.date, at: Date.now() }]);
  saveRead();
}

// Clears the whole reading list, from every day. The time is saved with the account, so every device drops
// what it had read before that time (a device that was offline cannot bring the old list back).
function clearReadList() {
  if (!confirm('Clear your whole reading list? Every story you marked as read, from all days, will show again.')) return;
  setRead([]);
  if (state.user) {
    saveCloudUser(state.user.uid, { read: [], readReset: Date.now() }).catch((err) => console.error('[gist] reading list not cleared', err));
  }
  renderTabs();
  renderStage();
  renderStatus();
}
$('#clearRead').addEventListener('click', clearReadList);

// ---------- cycles: one time frame is one cycle. Unread cards carry over; each new cycle's cards go at the back ----------
const STACK_KEY = 'gist.stack';
const STACK_LIMIT = 300;   // cards kept per category

function readStackDevice() {
  try { return JSON.parse(localStorage.getItem(STACK_KEY) || 'null'); } catch { return null; }
}

function writeStackDevice() {
  try { localStorage.setItem(STACK_KEY, JSON.stringify(state.stack)); } catch { /* full storage: the account copy still works */ }
}

function saveStack() {
  state.stack.updated = Date.now();
  writeStackDevice();
  if (state.user) saveCloudUser(state.user.uid, { stack: state.stack }).catch((err) => console.error('[gist] cards not saved', err));
}

// The unread cards for one category, in order.
function pendingFor(tab) {
  return (state.stack?.tabs?.[tab] || []).filter((s) => !isRead(s));
}

// Starts a new cycle: unread cards from earlier cycles stay, and this cycle's cards go at the back of each category.
function startCycle() {
  const now = Date.now();
  const tabs = {};
  const taken = []; // { id, title } of every card already in the stack, in any category: the same story is never added twice
  for (const [tab, list] of Object.entries(state.stack?.tabs || {})) {
    tabs[tab] = list.filter((s) => !isRead(s));
    for (const s of tabs[tab]) taken.push({ id: s.id, title: s.title });
  }
  for (const tab of shownRegions()) {
    const fresh = [];
    for (const s of feedFor(tab).items) {
      if (isRead(s) || readFilter(taken)(s)) continue;
      fresh.push(s);
      taken.push({ id: s.id, title: s.title });
    }
    tabs[tab] = [...(tabs[tab] || []), ...fresh].slice(0, STACK_LIMIT);
  }
  state.stack = { start: now, hours: state.prefs.hours, tabs, updated: now };
  saveStack();
}

// A new cycle starts when the time frame has passed or the time frame was changed.
function ensureCycle() {
  const s = state.stack;
  if (!s || s.hours !== state.prefs.hours || Date.now() - s.start >= s.hours * 36e5) startCycle();
}

function api(path, opts) {
  return fetch(path, opts).then(async (r) => {
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || `Request failed (${r.status})`);
    return body;
  });
}

function topicLabel(id) {
  return state.meta.topics.find((t) => t.id === id)?.label;
}

const TOPIC_TAB = 'topic:';
const isTopicTab = (id) => String(id).startsWith(TOPIC_TAB);
const topicOf = (id) => String(id).slice(TOPIC_TAB.length);
const isPersonTab = (id) => String(id).startsWith(PERSON_PREFIX);
const personOf = (id) => String(id).slice(PERSON_PREFIX.length);

function regionLabel(id) {
  if (isTopicTab(id)) return topicLabel(topicOf(id)) || 'Category';
  if (isPersonTab(id)) return personOf(id);
  if (id === SITES_ID) return "My sites";
  return state.meta.regions.find((r) => r.id === id)?.label || id;
}

function fmtTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function regionIds() {
  return state.meta.regions.map((r) => r.id);
}

function topicIds() {
  return state.meta.topics.map((t) => t.id);
}

// ---------- preferences ----------

function applyPrefs(raw) {
  state.prefs = sanitizePrefs(raw, { regionIds: regionIds(), topicIds: topicIds() });
  if (!state.prefs.regions.length) state.prefs.regions = DEFAULT_PREFS.regions.filter((r) => regionIds().includes(r));
}

// The copy kept on this device: the settings and the time they were last changed.
function readDevice() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (saved?.prefs) return { prefs: saved.prefs, at: Number(saved.at) || 0 };
    const old = JSON.parse(localStorage.getItem(OLD_PREFS_KEY) || 'null');
    return old ? { prefs: old, at: 0 } : null;
  } catch {
    return null;
  }
}

function writeDevice() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ prefs: state.prefs, at: state.prefsAt }));
  } catch { /* private mode or full storage: the account copy still works */ }
}

// Saves the settings on this device at once, and to the account when signed in.
async function savePrefs(next) {
  applyPrefs(next);
  state.prefsAt = Date.now();
  writeDevice();
  if (state.user) {
    try {
      await saveCloudUser(state.user.uid, { prefs: state.prefs, prefsAt: state.prefsAt });
    } catch (err) {
      console.error('[gist] prefs not saved', err);
      alert(`Could not save your settings to your account: ${err.message}`);
    }
  }
}

// ---------- loading ----------
async function init() {
  state.meta = await api('/api/meta');
  const device = readDevice();
  applyPrefs(device?.prefs || DEFAULT_PREFS);
  state.prefsAt = device?.at || 0;
  state.stack = readStackDevice();
  await loadNews();
  if (newsIsStale()) refreshNews(); // older than an hour: fetch fresh stories in the background
  await startAccount();
}

// The news for the chosen time frame and the reader's own feeds and people. Time frames are cut from one daily pool, so this is quick.
async function loadNews({ quiet = false } = {}) {
  renderTabs();
  if (!quiet) setState('Loading today\'s news…');
  const params = new URLSearchParams({ hours: String(state.prefs.hours) });
  for (const site of state.prefs.sites.filter((s) => s.on)) params.append('site', site.url);
  for (const person of state.prefs.people.filter((p) => p.on)) params.append('person', person.name);
  // Older time frames search the web for the chosen places and categories.
  for (const tab of shownRegions()) {
    if (isTopicTab(tab)) params.append('topic', topicOf(tab));
    else if (tab !== SITES_ID && !isPersonTab(tab)) params.append('place', tab);
  }
  try {
    const feed = await api(`/api/news?${params}`);
    state.stories = feed.stories;
    state.date = feed.date;
    state.generatedAt = feed.generatedAt;
    state.summaryMode = feed.summaryMode;
    state.errors = feed.errors || [];
  } catch (err) {
    if (!quiet) setState(`Could not load the news: ${err.message}`, true);
    return;
  }
  if (state.stories.length && state.readReady) ensureCycle(); // a new cycle waits until the read list is known
  renderTabs();
  renderStage();
  renderStatus();
}

// Fetches fresh stories from the trusted feeds (only new ones are summarised), then shows them without a loading screen.
async function refreshNews() {
  try {
    await api('/api/refresh', { method: 'POST' });
    await loadNews({ quiet: true });
  } catch (err) {
    console.error('[gist] refresh failed', err);
  }
}

// True when the news is more than an hour old.
function newsIsStale() {
  return !state.generatedAt || Date.now() - Date.parse(state.generatedAt) > 60 * 60e3;
}

// Tabs in the floating bar: places, "My sites", categories and people. The reader's own order is kept
// (from the account or this device); a tab not yet placed goes at the end.
// "My sites" appears when the reader has at least one of their own websites switched on.
function shownRegions() {
  const known = new Set(state.meta.regions.map((r) => r.id));
  const list = state.prefs.regions.filter((id) => known.has(id));
  if (state.prefs.sites.some((s) => s.on)) list.push(SITES_ID);
  for (const t of state.prefs.topics) list.push(TOPIC_TAB + t); // each chosen category gets its own tab
  for (const p of state.prefs.people) if (p.on) list.push(PERSON_PREFIX + p.name); // each person gets their own tab
  const rank = new Map(state.prefs.order.map((id, i) => [id, i]));
  const at = (id) => (rank.has(id) ? rank.get(id) : Infinity);
  return list
    .map((id, i) => ({ id, i }))
    .sort((a, b) => (at(a.id) === at(b.id) ? a.i - b.i : at(a.id) < at(b.id) ? -1 : 1))
    .map((x) => x.id);
}

// Cards for one tab: its fixed set of stories, the best ones for that tab. A story is in the set of the first
// tab (in tab order) that picks it. Stories read stay in the set, so reading one takes it off the count
// without moving the others; the count goes back up when a story is brought back.
function feedFor(region) {
  const taken = [];                       // { id, title } of stories already given to an earlier tab
  for (const id of shownRegions()) {
    const isTaken = readFilter(taken);
    const pool = state.stories.filter((s) => !isTaken(s));
    const feed = isTopicTab(id)
      ? selectTopic(pool, state.prefs, topicOf(id))
      : selectCards(pool, state.prefs, id);
    if (id === region) return feed;
    for (const item of feed.items) taken.push({ id: item.id, title: item.title });
  }
  return { items: [], available: 0 };
}

// The cards still to read in one tab (read stories are left out).
function unseenItems(region) {
  return pendingFor(region);
}

// The icon on a tab: an icon for categories, the initials for people, the place code otherwise.
function tabIcon(id) {
  if (isTopicTab(id)) {
    const span = el('span', { class: 'tab-icon topic-icon' });
    span.innerHTML = TOPIC_ICONS[topicOf(id)] || '';
    return span;
  }
  if (isPersonTab(id)) {
    const initials = personOf(id).split(/\s+/).map((w) => w[0] || '').join('').slice(0, 3).toUpperCase();
    return el('span', { class: 'tab-icon code', text: initials });
  }
  const code = regionIcon(id);
  return el('span', { class: /^[A-Z]{3}$/.test(code) ? 'tab-icon code' : 'tab-icon', text: code });
}

// ---------- tabs ----------
// Icon for each place: flags for countries, a symbol for well-known places, and a
// group icon for everything else.
// Every place is shown in the floating bar as a three-letter code.
const REGION_CODES = {
  world: "WLD", canada: "CAN", usa: "USA", uk: "GBR", india: "IND", australia: "AUS",
  ontario: "ONT", quebec: "QUE", "british-columbia": "BRC", alberta: "ALB", california: "CAL",
  "new-york-state": "NYS", texas: "TEX", florida: "FLA", maharashtra: "MAH", karnataka: "KAR",
  "tamil-nadu": "TAM", kerala: "KER", telangana: "TEL",
  toronto: "TOR", ottawa: "OTT", montreal: "MTL", vancouver: "VAN", calgary: "CGY",
  "new-york-city": "NYC", "los-angeles": "LAX", chicago: "CHI", london: "LDN", sydney: "SYD",
  mumbai: "MUM", delhi: "DEL", bengaluru: "BLR", chennai: "CHE", hyderabad: "HYD",
  [SITES_ID]: "MYS",
};
function regionIcon(id) {
  return REGION_CODES[id] || id.slice(0, 3).toUpperCase();
}

// ---------- reorder the floating bar: press and hold, then drag ----------
const HOLD_MS = 280;
let holdTimer = null;
let cancelHold = null;
let drag = null; // { tab, grab } while a tab is being dragged
let suppressClick = false;

function stopHoldListeners() {
  window.removeEventListener('pointermove', cancelHold);
  window.removeEventListener('pointerup', cancelHold);
  window.removeEventListener('pointercancel', cancelHold);
}

function startPress(e) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const tab = e.currentTarget;
  const startX = e.clientX;
  const startY = e.clientY;
  const grab = e.clientX - tab.getBoundingClientRect().left;
  clearTimeout(holdTimer);
  stopHoldListeners();
  cancelHold = (ev) => {
    // Moving before the hold finishes means a tap or scroll, not a reorder.
    if (ev.type !== 'pointermove' || Math.hypot(ev.clientX - startX, ev.clientY - startY) > 8) {
      clearTimeout(holdTimer);
      stopHoldListeners();
    }
  };
  window.addEventListener('pointermove', cancelHold);
  window.addEventListener('pointerup', cancelHold);
  window.addEventListener('pointercancel', cancelHold);
  holdTimer = setTimeout(() => {
    stopHoldListeners();
    beginDrag(tab, grab);
  }, HOLD_MS);
}

function beginDrag(tab, grab) {
  drag = { tab, grab };
  suppressClick = true;
  tab.classList.add('dragging');
  if (navigator.vibrate) navigator.vibrate(12);
  window.addEventListener('pointermove', moveDrag);
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);
}

function moveDrag(ev) {
  if (!drag) return;
  const { tab } = drag;
  tab.style.transform = '';
  const tabs = [...$('#tabs').querySelectorAll('.tab[data-id]')];
  const from = tabs.indexOf(tab);
  // Where the dragged tab's centre is decides its new slot.
  const centre = ev.clientX - drag.grab + tab.getBoundingClientRect().width / 2;
  const target = tabs.findIndex((t) => {
    const r = t.getBoundingClientRect();
    return centre >= r.left && centre < r.right;
  });
  if (target >= 0 && target !== from) {
    if (target > from) tabs[target].after(tab);
    else tabs[target].before(tab);
  }
  // Keep the tab under the pointer, wherever it now sits in the row.
  const left = tab.getBoundingClientRect().left;
  tab.style.transform = `translate3d(${ev.clientX - drag.grab - left}px, 0, 0) scale(1.06)`;
}

function endDrag() {
  if (!drag) return;
  const { tab } = drag;
  drag = null;
  window.removeEventListener('pointermove', moveDrag);
  window.removeEventListener('pointerup', endDrag);
  window.removeEventListener('pointercancel', endDrag);
  tab.classList.remove('dragging');
  tab.style.transform = '';
  setTimeout(() => { suppressClick = false; }, 60);
  const order = [...$('#tabs').querySelectorAll('.tab[data-id]')].map((t) => t.dataset.id);
  if (order.join(',') === shownRegions().join(',')) return;
  const known = new Set(state.meta.regions.map((r) => r.id));
  // The whole bar order is kept (places, My sites, categories and people). Places also keep their own order.
  savePrefs({ ...state.prefs, regions: order.filter((id) => known.has(id)), order });
  renderTabs();
}

function renderTabs() {
  const regions = shownRegions();
  if (!regions.includes(state.current)) state.current = regions[0] || null;
  const tabs = $('#tabs');
  if (!regions.length) {
    tabs.replaceChildren(el('span', { class: 'tab', text: 'Pick at least one region in My interests' }));
    return;
  }
  tabs.replaceChildren(...regions.map((id) => {
    const left = unseenItems(id).length;
    const selected = id === state.current;
    return el('button', {
      class: 'tab' + (selected ? ' is-open' : ''),
      role: 'tab',
      'data-id': id,
      onpointerdown: startPress,
      oncontextmenu: (e) => e.preventDefault(),
      title: regionLabel(id),
      'aria-label': regionLabel(id),
      'aria-selected': String(selected),
      onclick: () => {
        if (suppressClick) return; // the tap came at the end of a drag
        state.current = id; renderTabs(); renderStage(); renderStatus();
      },
    }, [
      tabIcon(id),
      el('span', { class: 'n', text: left ? `${left}` : '✓' }),
    ]);
  }));
}

// ---------- last read: the icon brings the most recently read story back as a card ----------
function bringBack(id) {
  setRead(state.read.filter((e) => e.id !== id));
  saveRead();
  renderTabs();
  renderStage();
}

$('#readBtn').addEventListener('click', () => {
  const last = state.read[state.read.length - 1];
  if (!last) return;
  if (!state.stories.some((s) => s.id === last.id)) {
    alert('That story is not in the news for your time frame right now.');
    return;
  }
  bringBack(last.id);
});

// ---------- card stack ----------
let busy = false;

function setState(text, isError = false) {
  $('#stage').replaceChildren(el('div', { class: 'state' }, el('p', { text, class: isError ? 'err' : '' })));
  $('#progress').textContent = '';
}

function renderStage() {
  const stage = $('#stage');

  // Cards wait until the read list is known, so cards already read are not shown first and then removed.
  if (!state.readReady) {
    stage.replaceChildren(el('div', { class: 'state' }, el('p', { text: 'Loading your news…' })));
    $('#progress').textContent = '';
    return;
  }

  if (!state.current) {
    stage.replaceChildren(emptyState('⚙', 'No regions selected', 'Open My interests and choose at least one region.'));
    $('#progress').textContent = '';
    return;
  }

  const stack = pendingFor(state.current);
  const total = (state.stack?.tabs?.[state.current] || []).length;
  $('#progress').textContent = total ? `${stack.length} to read · ${regionLabel(state.current)}` : '';

  if (!total) {
    const msg = isTopicTab(state.current)
      ? 'No must-know headlines in this category for your time frame yet.'
      : state.prefs.mustKnow
        ? 'No must-know headlines for this place in your time frame yet. Try a longer time frame, or turn Must-know off.'
        : 'No news for this place in your time frame yet.';
    stage.replaceChildren(emptyState('\u{1F4ED}', 'No News To Show', msg));
    return;
  }
  if (!stack.length) {
    stage.replaceChildren(emptyState('✅', 'You\'re all caught up!', 'You have read all the news for this place today. More news comes in every day.', true));
    return;
  }
  const cards = [];
  stack.slice(0, 2).forEach((item, i) => {
    cards.unshift(cardEl(item, i));
  });
  stage.replaceChildren(...cards);
  fitStage();
  attachSwipe(stage.lastElementChild);
  updateAsk();
}

// Size the stage to the top card, so short stories stay small and long ones get room.
// The card is as tall as its story needs, within the space on screen. Short stories get a short card, long ones a tall card.
function fitStage() {
  const stage = $("#stage");
  const card = stage.lastElementChild;
  if (!card || !card.classList.contains("card")) return;
  // The card is as tall as its content needs (never a scroll inside it); the text keeps its standard size.
  const natural = measureCard(card);
  stage.style.height = Math.round(Math.max(natural, 260)) + "px";
}

// The height the card wants: its content, measured while laid out in normal flow.
function measureCard(card) {
  card.style.position = "relative";
  card.style.inset = "auto";
  const h = card.offsetHeight;
  card.style.position = "";
  card.style.inset = "";
  return h;
}

window.addEventListener("resize", fitStage);

function hasFilters() {
  return state.prefs.topics.length > 0;
}

function emptyState(icon, title, text, restart = false) {
  const children = [
    el('div', { class: 'big', text: icon }),
    el('h2', { text: title }),
    el('p', { text }),
  ];
  if (restart) {
    children.push(el('button', { class: 'ghost', onclick: restartToday, text: 'Show today\'s cards again' }));
  }
  return el('div', { class: 'state' }, children);
}

// Brings back today's stories that were read today. Stories read on earlier days stay hidden.
function restartToday() {
  setRead(state.read.filter((e) => e.d !== state.date));
  saveRead();
  renderTabs();
  renderStage();
}

// One accent colour per place, so cards and chips look distinct from each other.
const PALETTE = ["#5b7ba6", "#6b7f99", "#7a8fa8", "#56698a", "#6c8aa0", "#7d7fa6", "#5f8a8a", "#6a7a92"];
function accentFor(key) {
  let h = 0;
  for (const ch of String(key)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

// Icon-only link to the full story: an arrow leaving a box.
const READ_ORIGINAL_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="7" y1="8" x2="17" y2="8"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="7" y1="16" x2="13" y2="16"/></svg>';
function readOriginalLink(item) {
  const link = el("a", { class: "card-link", href: item.link, target: "_blank", rel: "noopener noreferrer", "aria-label": "Read original", title: "Read original" });
  link.innerHTML = READ_ORIGINAL_ICON;
  return link;
}

function cardEl(item, depth) {
  const s = item.summary || {};
  const card = el("article", {
    class: "card" + (depth === 1 ? " behind" : depth === 2 ? " behind2" : ""),
    "data-id": item.id,
  }, [
    el("span", { class: "stamp read", text: "GOT IT" }),
    el("h2", { class: "headline", text: s.headline || item.title }),
    el("div", { class: "body" }, [
      el("p", { text: s.whatHappened || "Open the original to read the full story." }),
      s.whyItMatters ? el("p", { class: "why", text: s.whyItMatters }) : null,
    ]),
    readOriginalLink(item),
  ]);
  card.style.setProperty("--accent", accentFor(item.regions?.[0] || item.id || ""));
  card._item = item;
  return card;
}

// ---------- swiping ----------
function attachSwipe(card) {
  let startX = 0;
  let startT = 0;
  let startY = 0;
  let dy = 0;
  let dx = 0;
  let dragging = false;
  let moved = false;
  const THRESHOLD = 50;   // a short drag is enough
  const FLICK_SPEED = 0.35; // or a quick flick (px per millisecond)

  const stampRead = card.querySelector('.stamp.read');

  card.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a')) return;
    dragging = true;
    moved = false;
    startX = e.clientX;
    startT = Date.now();
    startY = e.clientY;
    dy = 0;
    dx = 0;
    card.setPointerCapture(e.pointerId);
    card.classList.add('dragging');
    card.parentElement?.classList.add('swiping');
  });

  card.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    dx = e.clientX - startX;
    dy = e.clientY - startY;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
    card.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
    const strength = Math.min(1, Math.abs(dx) / THRESHOLD);
    stampRead.style.opacity = strength;
  });

  const finish = (e) => {
    if (!dragging) return;
    dragging = false;
    card.classList.remove('dragging');
    card.parentElement?.classList.remove('swiping');
    const speed = Math.abs(dx) / Math.max(1, Date.now() - startT);
    if (moved && (Math.abs(dx) > THRESHOLD || (Math.abs(dx) > 20 && speed > FLICK_SPEED))) {
      decide('read', card, dx > 0 ? 'right' : 'left');
      return;
    }
    card.style.transform = '';
    stampRead.style.opacity = 0;
    // A tap (no drag): the left half of the card skips it to the left, the right half to the right.
    if (!moved) {
      const box = card.getBoundingClientRect();
      decide('read', card, e.clientX < box.left + box.width / 2 ? 'left' : 'right');
    }
  };
  card.addEventListener('pointerup', finish);
  card.addEventListener('pointercancel', (e) => { dragging = false; card.classList.remove('dragging'); card.style.transform = ''; stampRead.style.opacity = 0; });
}


function decide(action, card, direction = 'right') {
  if (busy) return;
  busy = true;
  if (action === 'read') markRead(card._item);
  card.classList.add(direction === 'right' ? 'gone-right' : 'gone-left');
  setTimeout(() => {
    busy = false;
    renderTabs();
    renderStage();
  }, 320);
}

// Question box under the card. It is about whichever card is on top.
function updateAskClear() {
  $('#askClear').hidden = !$('#askInput').value && $('#askAnswer').hidden;
}

$('#askInput').addEventListener('input', updateAskClear);

// The X clears the typed question and the last answer, so a fresh question starts clean.
$('#askClear').addEventListener('click', () => {
  $('#askInput').value = '';
  $('#askAnswer').hidden = true;
  $('#askAnswer').replaceChildren();
  updateAskClear();
  $('#askInput').focus();
});

function updateAsk() {
  const card = topCard();
  const id = card?._item?.id || null;
  $('#askForm').hidden = !card;
  if (state.askFor !== id) {
    state.askFor = id;
    $('#askAnswer').hidden = true;
    $('#askAnswer').textContent = '';
    $('#askInput').value = '';
    updateAskClear();
  }
}

$('#askForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const card = topCard();
  const question = $('#askInput').value.trim();
  if (!card || !question) return;
  $('#askInput').value = ''; // ready for the next question; the last answer stays on screen
  updateAskClear();
  const item = card._item;
  const out = $('#askAnswer');
  const btn = e.currentTarget.querySelector('button');
  out.hidden = false;
  out.textContent = 'Thinking…';
  btn.disabled = true;
  try {
    const res = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        question,
        story: { id: item.id, title: item.title, description: item.description, outlets: item.outlets, link: item.link, summary: item.summary },
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Could not answer');
    out.replaceChildren();
    out.textContent = data.answer;
    if (data.sources?.length) {
      const list = el('ul', { class: 'ask-sources' }, data.sources.map((s) => el('li', {}, [el('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer', text: s.title })])));
      out.append(list);
    }
  } catch (err) {
    out.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

function topCard() {
  const cards = $('#stage').querySelectorAll('.card:not(.behind):not(.behind2)');
  return cards[0] || null;
}

document.addEventListener("keydown", (e) => {
  if (!$("#settings").hidden) return;
  if (e.key === "ArrowRight") { const c = topCard(); if (c) decide("read", c, "right"); }
  if (e.key === "ArrowLeft") { const c = topCard(); if (c) decide("read", c, "left"); }
});

// ---------- status ----------
function renderStatus() {
  if (!state.date) { $('#status').textContent = ''; return; }
  const ai = state.summaryMode === 'ai'
    ? 'AI summaries'
    : 'Basic summaries (set GEMINI_API_KEY for AI summaries)';
  const errs = state.errors.length ? ` · ${state.errors.length} outlet(s) unavailable today` : '';
  $('#status').textContent = `Updated ${fmtTime(state.generatedAt)} · ${ai}${errs}`;
}


// ---------- region search ----------
function renderRegionPicker(query) {
  const chosen = $("#regionChosen");
  chosen.replaceChildren(...draft.regions.map((id) => el("span", { class: "chip chosen" }, [
    regionLabel(id),
    el("button", {
      type: "button",
      class: "x",
      "aria-label": "Remove " + regionLabel(id),
      onclick: () => {
        draft.regions = draft.regions.filter((r) => r !== id);
        renderRegionPicker($("#regionSearch").value);
      },
      text: "×",
    }),
  ])));

  const list = $("#regionOptions");
  const q = query.trim().toLowerCase();
  if (!q) {
    list.hidden = true;
    list.replaceChildren();
    return;
  }
  const matches = state.meta.regions
    .filter((r) => !draft.regions.includes(r.id) && (r.label.toLowerCase().includes(q) || r.group.toLowerCase().includes(q)))
    .slice(0, 12);
  list.hidden = false;
  list.replaceChildren(...(matches.length
    ? matches.map((r) => el("li", {
      class: "opt",
      role: "option",
      onclick: () => {
        draft.regions.push(r.id);
        $("#regionSearch").value = "";
        renderRegionPicker("");
      },
      text: r.label + " · " + r.group,
    }))
    : [el("li", { class: "opt none", text: "No match. Try another name." })]));
}

$("#regionSearch").addEventListener("input", (e) => renderRegionPicker(e.currentTarget.value));
$("#regionSearch").addEventListener("keydown", (e) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  const first = $("#regionOptions .opt:not(.none)");
  if (first) first.click();
});

// ---------- interests panel ----------
let draft = null;

function updateTopicNote() {
  const n = $('#topicChips').querySelectorAll('[aria-pressed="true"]').length;
  $('#topicNote').textContent = n ? n + ' chosen' : 'All';
}

function buildSettings() {
  draft = structuredClone(state.prefs);

  renderRegionPicker('');

  updateTopicNote();
  const topicButtons = state.meta.topics.map((t) => {
    const btn = el('button', {
    type: 'button',
    class: 'chip',
    'data-topic': t.id,
    'aria-pressed': String(draft.topics.includes(t.id)),
    onclick: (e) => { toggleChip(e.currentTarget); updateTopicNote(); },
    text: t.label,
    });
    btn.style.setProperty("--accent", accentFor(t.id));
    const icon = el('span', { class: 'chip-icon' });
    icon.innerHTML = TOPIC_ICONS[t.id] || ''; // the same icon as this category's tab
    btn.prepend(icon);
    return btn;
  });
  $('#topicChips').replaceChildren(...topicButtons);
  $('#mustKnow').setAttribute('aria-pressed', String(draft.mustKnow));


  buildWheels();

  renderSites();
  renderPeople();

  $('#sourceList').replaceChildren(...state.meta.sources.map((s) => el('li', {}, [
    el('strong', { text: s.name }),
    el('span', { text: ` — ${s.trust}` }),
  ])));
}

// ---------- my websites: the reader adds RSS/Atom feeds and switches each one on or off ----------
function siteTitle(site) {
  return site.name || site.url;
}

function renderSites() {
  const list = $('#siteList');
  list.hidden = !draft.sites.length;
  list.replaceChildren(...draft.sites.map((site, i) => {
    const box = el('input', { type: 'checkbox', checked: site.on, title: 'Show this website in the news' });
    box.addEventListener('change', () => { draft.sites[i].on = box.checked; });
    return el('li', { class: 'site' }, [
      el('label', { class: 'site-on' }, [box, el('span', { text: siteTitle(site) })]),
      el('button', {
        type: 'button',
        class: 'x',
        'aria-label': 'Remove ' + siteTitle(site),
        onclick: () => { draft.sites.splice(i, 1); renderSites(); },
        text: '×',
      }),
    ]);
  }));
}

// One box for both: a web address is added as a website, anything else as a person's name.
function looksLikeLink(raw) {
  return /^https?:\/\//i.test(raw) || (!/\s/.test(raw) && /^[^/\s]+\.[a-z]{2,}(\/\S*)?$/i.test(raw));
}

function addSite() {
  const input = $('#siteUrl');
  const msg = $('#siteMsg');
  const raw = input.value.trim();
  if (!raw) { msg.textContent = 'Paste a link, or type a person\'s name.'; return; }
  if (!looksLikeLink(raw)) { addPerson(raw); return; }
  let url = null;
  try {
    const u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
    if (u.hostname.includes('.')) url = u.href;
  } catch { /* not an address */ }
  if (!url) { msg.textContent = 'Paste a web address, for example https://example.com'; return; }
  if (draft.sites.some((x) => x.url === url)) { msg.textContent = 'You already added that one.'; return; }
  if (draft.sites.length >= MAX_SITES) { msg.textContent = `You can add up to ${MAX_SITES} websites.`; return; }
  draft.sites.push({ url, name: new URL(url).hostname.replace(/^www\./, ''), on: true });
  input.value = '';
  msg.textContent = 'Added. Tap Save to see its news.';
  renderSites();
}

$('#siteAdd').addEventListener('click', addSite);
$('#siteUrl').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addSite(); } });

// ---------- people: the reader types a name, and gets news about that person in their own tab ----------
function renderPeople() {
  const list = $('#personList');
  list.hidden = !draft.people.length;
  list.replaceChildren(...draft.people.map((person, i) => {
    const box = el('input', { type: 'checkbox', checked: person.on, title: 'Show news about this person' });
    box.addEventListener('change', () => { draft.people[i].on = box.checked; });
    return el('li', { class: 'site' }, [
      el('label', { class: 'site-on' }, [box, el('span', { text: person.name })]),
      el('button', {
        type: 'button',
        class: 'x',
        'aria-label': 'Remove ' + person.name,
        onclick: () => { draft.people.splice(i, 1); renderPeople(); },
        text: '×',
      }),
    ]);
  }));
}

function addPerson(raw) {
  const input = $('#siteUrl');
  const msg = $('#siteMsg');
  const name = raw.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
  if (name.length < 2) { msg.textContent = 'Type a name, for example Jane Doe.'; return; }
  if (draft.people.some((p) => p.name.toLowerCase() === name.toLowerCase())) { msg.textContent = 'You already added that person.'; return; }
  if (draft.people.length >= MAX_PEOPLE) { msg.textContent = `You can add up to ${MAX_PEOPLE} people.`; return; }
  draft.people.push({ name, on: true });
  input.value = '';
  msg.textContent = 'Added. Tap Save to see their news.';
  renderPeople();
}

function toggleChip(btn) {
  const pressed = btn.getAttribute('aria-pressed') !== 'true';
  btn.setAttribute('aria-pressed', String(pressed));
}

// ---------- scroll wheels (time frame and card count) ----------
const WHEEL_ITEM = 34;
// Each unit has a wheel range; together they reach up to 100 years.
const UNITS = [
  { id: 'hour', label: 'Hours', hours: 1, max: 999 },
  { id: 'day', label: 'Days', hours: 24, max: 3650 },
  { id: 'week', label: 'Weeks', hours: 168, max: 520 },
  { id: 'month', label: 'Months', hours: 720, max: 1200 },  // a month is taken as 30 days
  { id: 'year', label: 'Years', hours: 8760, max: 100 },    // a year is taken as 365 days
];
let timeUnit = null, timeNumber = null, countWheel = null;

// A simple rolling picker: scroll to pick a value; the centre item is the one selected.
function makeWheel(container, values, current, format, onChange) {
  const list = el('div', { class: 'wheel-list' }, values.map((v) => el('div', { class: 'wheel-item', text: format(v) })));
  container.replaceChildren(el('div', { class: 'wheel' }, list));
  let ignoreUntil = 0; // scroll events just after we line the wheel up are not the reader's moves
  const api = {
    value: current,
    sync() {
      const i = Math.max(0, values.indexOf(api.value));
      ignoreUntil = Date.now() + 600;
      list.scrollTop = i * WHEEL_ITEM;
      mark();
    },
  };
  // Paints the drum effect: items tilt back and shrink as they move away from the centre.
  const mark = () => {
    const pos = list.scrollTop / WHEEL_ITEM;
    [...list.children].forEach((node, j) => {
      const d = j - pos;
      const dist = Math.min(Math.abs(d), 3);
      node.style.transform = `rotateX(${(-d * 26).toFixed(2)}deg) scale(${(1 - dist * 0.12).toFixed(3)})`;
      node.style.opacity = (1 - dist * 0.42).toFixed(2);
      node.classList.toggle('on', Math.abs(d) < 0.5);
    });
  };
  list.addEventListener('scroll', () => {
    const i = Math.min(values.length - 1, Math.max(0, Math.round(list.scrollTop / WHEEL_ITEM)));
    mark();
    if (Date.now() < ignoreUntil) return;
    if (values[i] !== api.value) {
      api.value = values[i];
      if (onChange) onChange(values[i]);
    }
  });
  return api;
}

// The largest unit that divides the saved hours evenly: 13 months shows as 13 Months, 100 weeks as 100 Weeks.
function unitFor(hours) {
  return [...UNITS].reverse().find((u) => hours % u.hours === 0) || UNITS[0];
}

function numberWheel(unit, current) {
  const values = Array.from({ length: unit.max }, (_, i) => i + 1);
  return makeWheel($('#timeNumber'), values, Math.min(Math.max(1, current), unit.max), String, null);
}

function buildWheels() {
  const unit = unitFor(draft.hours);
  timeNumber = numberWheel(unit, Math.round(draft.hours / unit.hours));
  timeUnit = makeWheel($('#timeUnit'), UNITS.map((u) => u.id), unit.id,
    (id) => UNITS.find((u) => u.id === id).label,
    (id) => {
      const u = UNITS.find((x) => x.id === id);
      timeNumber = numberWheel(u, timeNumber.value);
      timeNumber.sync();
    });
  countWheel = makeWheel($('#countWheel'), Array.from({ length: MAX_COUNT }, (_, i) => i + 1), draft.count, String, null);
}

// Total hours from the chosen number and unit.
function timeHours() {
  const u = UNITS.find((x) => x.id === timeUnit.value);
  return timeNumber.value * u.hours;
}

function syncWheels() {
  timeUnit?.sync();
  timeNumber?.sync();
  countWheel?.sync();
}

// Lines the wheels up with the saved values. On a phone the panel can take a moment to lay out, and a wheel
// that is not laid out cannot be moved (it would show the first value), so keep trying until all three are laid out.
function alignWheels(tries = 60) {
  syncWheels();
  const lists = ['#timeUnit', '#timeNumber', '#countWheel'].map((s) => document.querySelector(`${s} .wheel-list`));
  if (tries > 0 && lists.some((l) => !l || l.clientHeight === 0)) requestAnimationFrame(() => alignWheels(tries - 1));
  else setTimeout(syncWheels, 350); // one more pass once the panel has settled
}

function openSettings() {
  document.body.classList.add("settings-open");
  renderAccount();
  buildSettings();
  $('#settings').hidden = false;
  alignWheels();
}

function closeSettings() {
  document.body.classList.remove("settings-open");
  $('#settings').hidden = true;
}

$('#settingsBtn').addEventListener('click', openSettings);
$('#closeSettings').addEventListener('click', closeSettings);
$('#settings').addEventListener('click', (e) => { if (e.target.id === 'settings') closeSettings(); });

$('#resetPrefs').addEventListener('click', () => {
  state.prefs = sanitizePrefs(DEFAULT_PREFS, { regionIds: regionIds(), topicIds: topicIds() });
  buildSettings();
});


$('#prefsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.currentTarget.querySelector('button.primary');
  btn.disabled = true;
  const regions = [...draft.regions];
  const topics = [...e.currentTarget.querySelectorAll('[data-topic][aria-pressed="true"]')].map((c) => c.dataset.topic);
  const count = countWheel.value;
  if (!regions.length) {
    alert('Pick at least one region.');
    btn.disabled = false;
    return;
  }
  try {
    const hours = timeHours();
    if (!hours) {
      alert('Enter a number of 1 or more for the time frame.');
      return;
    }
    if (hours > MAX_HOURS) {
      alert('The time frame can go back up to 100 years.');
      return;
    }
    await savePrefs({ regions, mustKnow: draft.mustKnow, topics, count, hours, sites: draft.sites, people: draft.people, order: state.prefs.order });
    closeSettings(); // go back to the cards straight away
    renderTabs();
    loadNews().then(refreshNews); // show the cards for the new settings, then fetch fresh stories
  } finally {
    btn.disabled = false;
  }
});

// ---------- account ----------
function renderAccount() {
  const box = $('#accountBody');
  if (!isConfigured) {
    box.replaceChildren(
      el('p', { text: 'Sign-in is not set up yet. Add your Firebase settings to public/firebase-config.js to turn it on.' }),
    );
    return;
  }
  if (!state.user) {
    box.replaceChildren(
      el('p', { text: 'Sign in with Google to keep your interests synced across your devices.' }),
      el('button', { class: 'primary wide', onclick: onSignIn, text: 'Sign in with Google' }),
    );
    return;
  }
  box.replaceChildren(
    el('p', { class: 'who' }, [el('strong', { text: state.user.name }), el('br'), el('span', { text: state.user.email })]),
    el('p', { text: 'Your interests sync to your account.' }),
    el('button', { class: 'ghost wide', onclick: onSignOut, text: 'Sign out' }),
  );
}

async function onSignIn() {
  try {
    await signInWithGoogle();
  } catch (err) {
    alert(`Sign-in did not complete: ${err.message}`);
  }
}

async function onSignOut() {
  await signOutUser();
}

// Combines two read lists, keeping one entry per story.
function mergeRead(a, b) {
  const byId = new Map();
  for (const e of [...a, ...b]) if (e && e.id && !byId.has(e.id)) byId.set(e.id, e);
  return [...byId.values()].slice(-READ_LIMIT);
}

let stopWatching = null; // stops the live listener for the previous account

// The settings that change which news is loaded.
const newsKey = (p) => JSON.stringify([p.hours, p.sites, p.people]);

// Applies what the account holds (settings and read list). Runs at sign-in and whenever it changes on any device.
// Settings: whichever copy was changed last is kept (the account or this device), and the other one is updated to match.
async function applyCloud(cloud, { first = false } = {}) {
  let changed = first;
  const cloudAt = Number(cloud.prefsAt) || 0;
  if (cloud.prefs && cloudAt >= state.prefsAt) {
    // The account has the latest choices: show them.
    const before = newsKey(state.prefs);
    const incoming = JSON.stringify(sanitizePrefs(cloud.prefs, { regionIds: regionIds(), topicIds: topicIds() }));
    if (incoming !== JSON.stringify(state.prefs)) {
      changed = true;
      applyPrefs(cloud.prefs);
      if (newsKey(state.prefs) !== before) await loadNews(); // time frame, websites or people changed
    }
    state.prefsAt = cloudAt;
    writeDevice();
  } else if (first || cloudAt < state.prefsAt) {
    // This device has the latest choices (changed while signed out, or before sign-in finished): keep them in the account.
    saveCloudUser(state.user.uid, { prefs: state.prefs, prefsAt: state.prefsAt }).catch((err) => console.error('[gist] settings not saved', err));
  }
  // Read stories first: keep everything read on any device (the account list and this device's list, merged).
  // Compared with this device's list: on a fresh open this device's list is empty, so the account's list must be taken in.
  const cloudRead = cloud.read || [];
  // Stories read before the reading list was last cleared are dropped here too.
  const resetAt = Number(cloud.readReset) || 0;
  const deviceRead = resetAt ? state.read.filter((e) => (e.at || 0) > resetAt) : state.read;
  const merged = mergeRead(cloudRead, deviceRead);
  if (merged.length !== state.read.length || merged.some((e, i) => e.id !== state.read[i]?.id)) {
    changed = true;
    setRead(merged);
    if (merged.length !== cloudRead.length) saveRead();
  }
  state.readReady = true;
  // Cards to read (the cycle stack): whichever copy was changed last is kept, and the account is updated to match.
  const cloudStack = cloud.stack;
  if (cloudStack?.tabs && (cloudStack.updated || 0) > (state.stack?.updated || 0)) {
    state.stack = cloudStack;
    writeStackDevice();
    changed = true;
  } else if (state.stack && (!cloudStack || (cloudStack.updated || 0) < state.stack.updated)) {
    saveCloudUser(state.user.uid, { stack: state.stack }).catch((err) => console.error('[gist] cards not saved', err));
  }
  if (state.stories.length) ensureCycle();
  if (!changed) return; // nothing new: leave the cards alone (a swipe in progress is not interrupted)
  renderTabs();
  renderStage();
  renderStatus();
}

async function onAuthChange(user) {
  state.user = user;
  renderAccount();
  if (stopWatching) { stopWatching(); stopWatching = null; }
  if (!user) {                                // signed out: the settings and cards stay on this device
    finishReadLoad();
    return;
  }
  try {
    await applyCloud(await loadCloudUser(user.uid) || {}, { first: true });
    // Live: changes made on another device show up here straight away.
    stopWatching = watchCloudUser(user.uid, (cloud) => { if (state.user?.uid === user.uid) applyCloud(cloud).catch((err) => console.error(err)); });
  } catch (err) {
    alert(`Signed in, but could not load your saved interests: ${err.message}`);
    finishReadLoad(); // show the cards anyway, rather than waiting forever
  }
}

// The read list is known now: the cards can be shown, and a new cycle may start.
function finishReadLoad() {
  state.readReady = true;
  if (state.stories.length) ensureCycle();
  renderTabs();
  renderStage();
  renderStatus();
}

async function startAccount() {
  renderAccount();
  try {
    const on = await initAccount(onAuthChange);
    if (!on) finishReadLoad(); // sign-in is not set up: nothing to load from the account
  } catch (err) {
    console.error('[gist] sign-in unavailable:', err);
    finishReadLoad();
  }
}


// ---------- refresh: pull down from the top of the page ----------
let refreshing = false;
let pullStart = null;

async function refreshByPull() {
  if (refreshing) return;
  refreshing = true;
  $('#status').textContent = 'Checking for new stories…';
  try {
    await refreshNews();
  } finally {
    refreshing = false;
    renderStatus();
  }
}

document.addEventListener('pointerdown', (e) => {
  const atTop = (document.scrollingElement?.scrollTop ?? 0) === 0;
  pullStart = atTop && !e.target.closest('a, button, input, #settings') ? { x: e.clientX, y: e.clientY } : null;
});

document.addEventListener('pointerup', (e) => {
  if (!pullStart) return;
  const dy = e.clientY - pullStart.y;
  const dx = Math.abs(e.clientX - pullStart.x);
  pullStart = null;
  if (dy > 120 && dx < 60) refreshByPull();
});

init().catch((err) => setState(`Could not start Gist: ${err.message}`, true));
