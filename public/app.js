// Gist front end: region tabs, the swipe card stack, interests, and the account panel.
import { DEFAULT_PREFS, MAX_COUNT, MUST_KNOW_ID, sanitizePrefs, selectCards } from './select.js';
import { isConfigured, initAccount, signInWithGoogle, signOutUser, loadCloudUser, saveCloudUser } from './account.js';

const $ = (sel) => document.querySelector(sel);
// Nothing is kept on the device. Settings and read state live in the reader's account (Firestore).

const state = {
  meta: null,
  stories: [],       // today's ranked pool from /api/news
  date: null,
  generatedAt: null,
  summaryMode: null,
  errors: [],
  prefs: null,       // the reader's current choices
  current: null,     // region tab currently shown
  user: null,        // signed-in user, or null
  seen: { date: null, ids: [], read: [] },  // stories already swiped today (saved to the account when signed in)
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

function saveSeen() {
  if (state.user) saveCloudUser(state.user.uid, { seen: state.seen }).catch((err) => console.error('[gist] seen not saved', err));
}

function isSeen(id) {
  return state.seen.date === state.date && state.seen.ids.includes(id);
}

function isRead(id) {
  return state.seen.date === state.date && (state.seen.read || []).includes(id);
}

function markSeen(id, action) {
  if (state.seen.date !== state.date) state.seen = { date: state.date, ids: [], read: [] };
  if (!state.seen.read) state.seen.read = [];
  if (!state.seen.ids.includes(id)) state.seen.ids.push(id);
  if (action === 'read' && !state.seen.read.includes(id)) state.seen.read.push(id);
  saveSeen();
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

function regionLabel(id) {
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

async function savePrefs(next) {
  applyPrefs(next);
  if (state.user) {
    try {
      await saveCloudUser(state.user.uid, { prefs: state.prefs });
    } catch (err) {
      console.error('[gist] prefs not saved', err);
      alert(`Could not save your settings to your account: ${err.message}`);
    }
  }
}

// ---------- loading ----------
async function init() {
  state.meta = await api('/api/meta');
  applyPrefs(DEFAULT_PREFS);
  await loadNews();
  await startAccount();
}

async function loadNews() {
  renderTabs();
  setState('Loading today\'s news…');
  try {
    const feed = await api(`/api/news?hours=${state.prefs.hours}`);
    state.stories = feed.stories;
    state.date = feed.date;
    state.generatedAt = feed.generatedAt;
    state.summaryMode = feed.summaryMode;
    state.errors = feed.errors || [];
    if (state.seen.date !== state.date) state.seen = { date: state.date, ids: [], read: [] };
    saveSeen();
  } catch (err) {
    setState(`Could not load the news: ${err.message}`, true);
    return;
  }
  renderTabs();
  renderStage();
  renderStatus();
}

// Places in the order the reader arranged them in the floating bar.
function shownRegions() {
  const known = new Set(state.meta.regions.map((r) => r.id));
  return state.prefs.regions.filter((id) => known.has(id));
}

function feedFor(region) {
  return selectCards(state.stories, state.prefs, region);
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
  const p = state.prefs;
  if (order.join(',') === p.regions.join(',')) return;
  savePrefs({ regions: order, topics: p.topics, count: p.count, hours: p.hours });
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
      el('span', { class: /^[A-Z]{3}$/.test(regionIcon(id)) ? 'tab-icon code' : 'tab-icon', text: regionIcon(id) }),
      el('span', { class: 'n', text: left ? `${left}` : '✓' }),
    ]);
  }));
}

function unseenItems(region) {
  return feedFor(region).items.filter((i) => !isSeen(i.id));
}

// ---------- card stack ----------
let busy = false;

function setState(text, isError = false) {
  $('#stage').replaceChildren(el('div', { class: 'state' }, el('p', { text, class: isError ? 'err' : '' })));
  $('#progress').textContent = '';
}

function renderStage() {
  const stage = $('#stage');

  if (!state.current) {
    stage.replaceChildren(emptyState('⚙', 'No regions selected', 'Open My interests and choose at least one region.'));
    $('#progress').textContent = '';
    return;
  }

  const feed = feedFor(state.current);
  const total = feed.items.length;
  const stack = unseenItems(state.current);
  const readCount = feed.items.filter((i) => isRead(i.id)).length;
  const note = feed.available < state.prefs.count && feed.available > 0 && hasFilters()
    ? ` · only ${feed.available} matched today`
    : '';
  $('#progress').textContent = total ? `${readCount} read · ${regionLabel(state.current)}${note}` : '';

  if (!total) {
    const msg = hasFilters()
      ? 'No stories match your chosen categories in this region today. Try more categories or another region.'
      : 'No trusted stories for this region today. Try refreshing in a little while.';
    stage.replaceChildren(emptyState('\u{1F4ED}', 'No stories to show', msg));
    $('#hint').hidden = true;
    return;
  }
  if (!stack.length) {
    stage.replaceChildren(emptyState('✅', 'You\'re all caught up!', 'You have read every card for this region today. New stories arrive every day.', true));
    $('#hint').hidden = true;
    return;
  }

  $('#hint').hidden = false;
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
function fitStage() {
  const stage = $("#stage");
  const top = stage.lastElementChild;
  const max = Math.round(window.innerHeight * 0.72);
  const want = top && top.classList.contains("card") ? top.scrollHeight + 2 : 0;
  stage.style.height = want ? Math.min(want, max) + "px" : "";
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

function restartToday() {
  state.seen = { date: state.date, ids: [], read: [] };
  saveSeen();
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

function cardEl(item, depth) {
  const s = item.summary || {};
  const card = el("article", {
    class: "card" + (depth === 1 ? " behind" : depth === 2 ? " behind2" : ""),
    "data-id": item.id,
  }, [
    el("span", { class: "stamp read", text: "GOT IT" }),
    el("h2", { class: "headline", text: s.headline || item.title }),
    el("div", { class: "body" }, [
      el("p", { text: s.whatHappened || "Tap \"Read original\" to see the full story." }),
      s.whyItMatters ? el("p", { class: "why", text: s.whyItMatters }) : null,
    ]),
    el("div", { class: "card-foot" }, [
      el("a", { href: item.link, target: "_blank", rel: "noopener noreferrer", text: "Read original →" }),
    ]),
  ]);
  card.style.setProperty("--accent", accentFor(item.regions?.[0] || item.id || ""));
  card._item = item;
  return card;
}

// ---------- swiping ----------
function attachSwipe(card) {
  let startX = 0;
  let dx = 0;
  let dragging = false;
  let moved = false;
  const THRESHOLD = 110;

  const stampRead = card.querySelector('.stamp.read');

  card.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a')) return;
    dragging = true;
    moved = false;
    startX = e.clientX;
    dx = 0;
    card.setPointerCapture(e.pointerId);
    card.classList.add('dragging');
    card.parentElement?.classList.add('swiping');
  });

  card.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    dx = e.clientX - startX;
    if (Math.abs(dx) > 6) moved = true;
    card.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
    const strength = Math.min(1, Math.abs(dx) / THRESHOLD);
    stampRead.style.opacity = strength;
  });

  const end = () => {
    if (!dragging) return;
    dragging = false;
    card.classList.remove('dragging');
    card.parentElement?.classList.remove('swiping');
    if (Math.abs(dx) > THRESHOLD) {
      decide('read', card, dx > 0 ? 'right' : 'left');
    } else {
      card.style.transform = '';
      stampRead.style.opacity = 0;
    }
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);
}


function decide(action, card, direction = 'right') {
  if (busy) return;
  busy = true;
  markSeen(card._item.id, action);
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
    class: 'chip' + (t.id === MUST_KNOW_ID ? ' chip-must' : ''),
    'data-topic': t.id,
    'aria-pressed': String(draft.topics.includes(t.id)),
    onclick: (e) => { toggleChip(e.currentTarget); updateTopicNote(); },
    text: t.label,
    });
    btn.style.setProperty("--accent", accentFor(t.id));
    return btn;
  });
  $('#topicChips').replaceChildren(...topicButtons);


  buildWheels();

  $('#sourceList').replaceChildren(...state.meta.sources.map((s) => el('li', {}, [
    el('strong', { text: s.name }),
    el('span', { text: ` — ${s.trust}` }),
  ])));
}

function toggleChip(btn) {
  const pressed = btn.getAttribute('aria-pressed') !== 'true';
  btn.setAttribute('aria-pressed', String(pressed));
}

// ---------- scroll wheels (time frame and card count) ----------
const WHEEL_ITEM = 34;
const UNITS = [
  { id: 'day', label: 'Day', hours: 24, max: 365 },
  { id: 'week', label: 'Week', hours: 168, max: 52 },
  { id: 'month', label: 'Month', hours: 720, max: 12 },
  { id: 'year', label: 'Year', hours: 8760, max: 1 },
];
let timeNumber = null, timeUnit = null, countWheel = null;

// A simple rolling picker: scroll to pick a value; the centre item is the one selected.
function makeWheel(container, values, current, format, onChange) {
  const list = el('div', { class: 'wheel-list' }, values.map((v) => el('div', { class: 'wheel-item', text: format(v) })));
  container.replaceChildren(el('div', { class: 'wheel' }, list));
  const api = {
    value: current,
    sync() {
      const i = Math.max(0, values.indexOf(api.value));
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
    if (values[i] !== api.value) {
      api.value = values[i];
      if (onChange) onChange(values[i]);
    }
  });
  return api;
}

function numberWheel(max, current) {
  const values = Array.from({ length: max }, (_, i) => i + 1);
  return makeWheel($('#timeNumber'), values, Math.min(current, max), String, null);
}

function unitFor(hours) {
  return UNITS.find((u) => hours % u.hours === 0 && hours / u.hours <= u.max) || UNITS[0];
}

function buildWheels() {
  const unit = unitFor(draft.hours);
  const n = Math.max(1, Math.round(draft.hours / unit.hours));
  timeUnit = makeWheel($('#timeUnit'), UNITS.map((u) => u.id), unit.id,
    (id) => UNITS.find((u) => u.id === id).label,
    (id) => {
      const u = UNITS.find((x) => x.id === id);
      timeNumber = numberWheel(u.max, Math.round((timeNumber?.value || 1)));
      timeNumber.value = Math.min(timeNumber.value, u.max);
      timeNumber.sync();
    });
  timeNumber = numberWheel(unit.max, n);
  countWheel = makeWheel($('#countWheel'), Array.from({ length: MAX_COUNT }, (_, i) => i + 1), draft.count, String, null);
}

function timeHours() {
  const u = UNITS.find((x) => x.id === timeUnit.value);
  return timeNumber.value * u.hours;
}

function syncWheels() {
  timeUnit?.sync();
  timeNumber?.sync();
  countWheel?.sync();
}

function openSettings() {
  document.body.classList.add("settings-open");
  renderAccount();
  buildSettings();
  $('#settings').hidden = false;
  requestAnimationFrame(syncWheels);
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
    await savePrefs({ regions, topics, count, hours });
    closeSettings(); // go back to the cards straight away
    renderTabs();
    loadNews(); // fetch the cards for the new settings in the background (shows a loading message)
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

async function onAuthChange(user) {
  state.user = user;
  renderAccount();
  if (!user) return;
  try {
    const cloud = (await loadCloudUser(user.uid)) || {};
    const hoursBefore = state.prefs.hours;
    if (cloud.prefs) {
      applyPrefs(cloud.prefs);
    } else {
      await saveCloudUser(user.uid, { prefs: state.prefs }); // first sign-in: keep the current choices
    }
    if (cloud.seen && cloud.seen.date === state.date) state.seen = cloud.seen;
    if (state.prefs.hours !== hoursBefore) await loadNews(); // the saved time frame differs from the one on screen
    renderTabs();
    renderStage();
    renderStatus();
  } catch (err) {
    alert(`Signed in, but could not load your saved interests: ${err.message}`);
  }
}

async function startAccount() {
  renderAccount();
  try {
    await initAccount(onAuthChange);
  } catch (err) {
    console.error('[gist] sign-in unavailable:', err);
  }
}


// ---------- refresh ----------
$('#refreshBtn').addEventListener('click', async () => {
  const btn = $('#refreshBtn');
  btn.disabled = true;
  $('#status').textContent = 'Checking trusted outlets for new stories…';
  try {
    await api(`/api/refresh?hours=${state.prefs.hours}`, { method: 'POST' });
    await loadNews();
  } catch (err) {
    $('#status').textContent = `Refresh failed: ${err.message}`;
  } finally {
    btn.disabled = false;
  }
});

init().catch((err) => setState(`Could not start Gist: ${err.message}`, true));
