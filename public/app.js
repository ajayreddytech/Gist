// Gist front end: region tabs, the swipe card stack, interests, and the account panel.
import { DEFAULT_PREFS, COUNT_CHOICES, MAX_COUNT, MUST_KNOW_ID, sanitizePrefs, selectCards } from './select.js';
import { isConfigured, initAccount, signInWithGoogle, signOutUser, loadCloudPrefs, saveCloudPrefs } from './account.js';

const $ = (sel) => document.querySelector(sel);
const SEEN_KEY = 'gist-seen-v1';
const PREFS_KEY = 'gist-prefs-v2';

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
  seen: loadSeen(),  // { date, ids: [] } of stories already swiped today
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

function loadSeen() {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY)) || { date: null, ids: [] };
  } catch {
    return { date: null, ids: [] };
  }
}

function saveSeen() {
  localStorage.setItem(SEEN_KEY, JSON.stringify(state.seen));
}

function isSeen(id) {
  return state.seen.date === state.date && state.seen.ids.includes(id);
}

function markSeen(id) {
  if (state.seen.date !== state.date) state.seen = { date: state.date, ids: [] };
  if (!state.seen.ids.includes(id)) state.seen.ids.push(id);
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
function loadLocalPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY));
  } catch {
    return null;
  }
}

function applyPrefs(raw) {
  state.prefs = sanitizePrefs(raw, { regionIds: regionIds(), topicIds: topicIds() });
  if (!state.prefs.regions.length) state.prefs.regions = DEFAULT_PREFS.regions.filter((r) => regionIds().includes(r));
  localStorage.setItem(PREFS_KEY, JSON.stringify(state.prefs));
}

async function savePrefs(next) {
  applyPrefs(next);
  if (state.user) {
    try {
      await saveCloudPrefs(state.user.uid, state.prefs);
    } catch (err) {
      alert(`Saved on this device, but could not sync to your account: ${err.message}`);
    }
  }
}

// ---------- loading ----------
async function init() {
  state.meta = await api('/api/meta');
  applyPrefs(loadLocalPrefs() || DEFAULT_PREFS);
  await loadNews();
  await startAccount();
}

async function loadNews() {
  renderTabs();
  setState('Loading today\'s news…');
  try {
    const feed = await api('/api/news');
    state.stories = feed.stories;
    state.date = feed.date;
    state.generatedAt = feed.generatedAt;
    state.summaryMode = feed.summaryMode;
    state.errors = feed.errors || [];
    if (state.seen.date !== state.date) state.seen = { date: state.date, ids: [] };
    saveSeen();
  } catch (err) {
    setState(`Could not load the news: ${err.message}`, true);
    return;
  }
  renderTabs();
  renderStage();
  renderStatus();
}

function shownRegions() {
  return state.meta.regions.map((r) => r.id).filter((id) => state.prefs.regions.includes(id));
}

function feedFor(region) {
  return selectCards(state.stories, state.prefs, region);
}

// ---------- tabs ----------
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
    return el('button', {
      class: 'tab',
      role: 'tab',
      'aria-selected': String(id === state.current),
      onclick: () => { state.current = id; renderTabs(); renderStage(); renderStatus(); },
    }, [regionLabel(id), el('span', { class: 'n', text: left ? `${left}` : '✓' })]);
  }));
}

function unseenItems(region) {
  return feedFor(region).items.filter((i) => !isSeen(i.id));
}

// ---------- card stack ----------
let busy = false;

function setState(text, isError = false) {
  $('#stage').replaceChildren(el('div', { class: 'state' }, el('p', { text, class: isError ? 'err' : '' })));
  $('#actions').hidden = true;
  $('#progress').textContent = '';
}

function renderStage() {
  const stage = $('#stage');
  $('#actions').hidden = true;

  if (!state.current) {
    stage.replaceChildren(emptyState('⚙', 'No regions selected', 'Open My interests and choose at least one region.'));
    $('#progress').textContent = '';
    return;
  }

  const feed = feedFor(state.current);
  const total = feed.items.length;
  const stack = unseenItems(state.current);
  const readCount = total - stack.length;
  const note = feed.available < state.prefs.count && feed.available > 0 && hasFilters()
    ? ` · only ${feed.available} matched today`
    : '';
  $('#progress').textContent = total ? `${readCount} of ${total} read · ${regionLabel(state.current)}${note}` : '';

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
  stack.slice(0, 3).forEach((item, i) => {
    cards.unshift(cardEl(item, i));
  });
  stage.replaceChildren(...cards);
  $('#actions').hidden = false;
  attachSwipe(stage.lastElementChild);
}

function hasFilters() {
  return state.prefs.topics.length > 0 || state.prefs.keywords.length > 0;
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
  state.seen = { date: state.date, ids: [] };
  saveSeen();
  renderTabs();
  renderStage();
}

function cardEl(item, depth) {
  const s = item.summary || {};
  const topics = (item.topics || []).slice(0, 2).map(topicLabel).filter(Boolean);
  const outlets = item.outlets || [];
  const confirmed = item.confirmedBy >= 2;

  const badges = el('div', { class: 'badges' }, [
    el('span', { class: 'badge', text: regionLabel(state.current) }),
    confirmed ? el('span', { class: 'badge must', text: 'Must-know' }) : null,
    ...topics.map((t) => el('span', { class: 'badge topic', text: t })),
    confirmed
      ? el('span', { class: 'badge confirm', text: `✓ Confirmed by ${item.confirmedBy} outlets` })
      : null,
    s.mode === 'basic' ? el('span', { class: 'badge basic', text: 'Basic summary' }) : null,
  ]);

  const body = el('div', { class: 'body' }, [
    el('div', { class: 'section-label', text: 'What happened' }),
    el('p', { text: s.whatHappened || 'Tap "Read original" to see the full story.' }),
    s.whyItMatters
      ? el('div', { class: 'why' }, [
        el('div', { class: 'section-label', text: 'Why it matters' }),
        el('p', { text: s.whyItMatters }),
      ])
      : null,
  ]);

  const details = el('div', { class: 'details', hidden: true }, [
    el('div', { class: 'section-label', text: 'Original headline' }),
    el('p', { text: `"${item.title}"` }),
    el('div', { class: 'section-label', style: 'margin-top:10px', text: 'Reported by' }),
    el('ul', {}, (item.links || []).map((l) => el('li', {}, [
      el('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer', text: l.outlet }),
    ]))),
    el('p', { style: 'margin:10px 0 0', text: `Published ${fmtTime(item.published)}. Summaries are written from the outlet's own report.` }),
  ]);

  const foot = el('div', { class: 'card-foot' }, [
    el('span', { text: outlets.join(' · ') }),
    el('a', { href: item.link, target: '_blank', rel: 'noopener noreferrer', text: 'Read original →' }),
  ]);

  const card = el('article', {
    class: 'card' + (depth === 1 ? ' behind' : depth === 2 ? ' behind2' : ''),
    'data-id': item.id,
  }, [
    el('span', { class: 'stamp read', text: 'GOT IT' }),
    el('span', { class: 'stamp skip', text: 'SKIP' }),
    badges,
    el('h2', { class: 'headline', text: s.headline || item.title }),
    body,
    details,
    foot,
  ]);
  card._details = details;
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
  const stampSkip = card.querySelector('.stamp.skip');

  card.addEventListener('pointerdown', (e) => {
    if (e.target.closest('a')) return;
    dragging = true;
    moved = false;
    startX = e.clientX;
    dx = 0;
    card.setPointerCapture(e.pointerId);
    card.classList.add('dragging');
  });

  card.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    dx = e.clientX - startX;
    if (Math.abs(dx) > 6) moved = true;
    card.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
    const strength = Math.min(1, Math.abs(dx) / THRESHOLD);
    stampRead.style.opacity = dx > 0 ? strength : 0;
    stampSkip.style.opacity = dx < 0 ? strength : 0;
  });

  const end = () => {
    if (!dragging) return;
    dragging = false;
    card.classList.remove('dragging');
    if (Math.abs(dx) > THRESHOLD) {
      decide(dx > 0 ? 'read' : 'skip', card);
    } else {
      card.style.transform = '';
      stampRead.style.opacity = 0;
      stampSkip.style.opacity = 0;
      if (!moved) toggleDetails(card);
    }
  };
  card.addEventListener('pointerup', end);
  card.addEventListener('pointercancel', end);
}

function toggleDetails(card) {
  card._details.hidden = !card._details.hidden;
}

function decide(action, card) {
  if (busy) return;
  busy = true;
  markSeen(card._item.id);
  card.classList.add(action === 'read' ? 'gone-right' : 'gone-left');
  setTimeout(() => {
    busy = false;
    renderTabs();
    renderStage();
  }, 320);
}

function topCard() {
  const cards = $('#stage').querySelectorAll('.card:not(.behind):not(.behind2)');
  return cards[0] || null;
}

$('#gotBtn').addEventListener('click', () => { const c = topCard(); if (c) decide('read', c); });
$('#skipBtn').addEventListener('click', () => { const c = topCard(); if (c) decide('skip', c); });
$('#detailsBtn').addEventListener('click', () => { const c = topCard(); if (c) toggleDetails(c); });
document.addEventListener('keydown', (e) => {
  if (!$('#settings').hidden || !$('#account').hidden) return;
  if (e.key === 'ArrowRight') { const c = topCard(); if (c) decide('read', c); }
  if (e.key === 'ArrowLeft') { const c = topCard(); if (c) decide('skip', c); }
  if (e.key === 'Enter' || e.key === ' ') {
    if (e.target.matches('input, textarea, select, button')) return;
    const c = topCard(); if (c) { e.preventDefault(); toggleDetails(c); }
  }
});

// ---------- status ----------
function renderStatus() {
  if (!state.date) { $('#status').textContent = ''; return; }
  const ai = state.summaryMode === 'ai'
    ? 'Kid-friendly AI summaries'
    : 'Basic summaries (set GEMINI_API_KEY for kid-friendly wording)';
  const errs = state.errors.length ? ` · ${state.errors.length} outlet(s) unavailable today` : '';
  $('#status').textContent = `Updated ${fmtTime(state.generatedAt)} · ${ai}${errs}`;
}

// ---------- interests panel ----------
let draft = null;

function buildSettings() {
  draft = structuredClone(state.prefs);

  $('#regionGroups').replaceChildren(...state.meta.regionGroups.map((group) => {
    const regs = state.meta.regions.filter((r) => r.group === group);
    return el('fieldset', {}, [
      el('legend', {}, [group]),
      el('div', { class: 'chips' }, regs.map((r) => el('button', {
        type: 'button',
        class: 'chip',
        'data-region': r.id,
        'aria-pressed': String(draft.regions.includes(r.id)),
        onclick: (e) => toggleChip(e.currentTarget),
        text: r.label,
      }))),
    ]);
  }));

  $('#topicChips').replaceChildren(...state.meta.topics.map((t) => el('button', {
    type: 'button',
    class: 'chip' + (t.id === MUST_KNOW_ID ? ' chip-must' : ''),
    'data-topic': t.id,
    'aria-pressed': String(draft.topics.includes(t.id)),
    onclick: (e) => toggleChip(e.currentTarget),
    text: t.label,
  })));

  $('#keywords').value = draft.keywords.join(', ');

  const isCustom = !COUNT_CHOICES.includes(draft.count);
  $('#countChoices').replaceChildren(
    ...COUNT_CHOICES.map((n) => el('label', {}, [
      el('input', { type: 'radio', name: 'count', value: n, checked: draft.count === n }),
      `Top ${n}`,
    ])),
    el('label', {}, [
      el('input', { type: 'radio', name: 'count', value: 'custom', checked: isCustom }),
      'Custom',
    ]),
  );
  $('#customCount').value = isCustom ? draft.count : '';
  $('#customCount').max = MAX_COUNT;

  $('#sourceList').replaceChildren(...state.meta.sources.map((s) => el('li', {}, [
    el('strong', { text: s.name }),
    el('span', { text: ` — ${s.trust}` }),
  ])));
}

function toggleChip(btn) {
  const pressed = btn.getAttribute('aria-pressed') !== 'true';
  btn.setAttribute('aria-pressed', String(pressed));
}

function openSettings() {
  buildSettings();
  $('#settings').hidden = false;
}

function closeSettings() {
  $('#settings').hidden = true;
}

$('#settingsBtn').addEventListener('click', openSettings);
$('#closeSettings').addEventListener('click', closeSettings);
$('#settings').addEventListener('click', (e) => { if (e.target.id === 'settings') closeSettings(); });

$('#resetPrefs').addEventListener('click', () => {
  state.prefs = sanitizePrefs(DEFAULT_PREFS, { regionIds: regionIds(), topicIds: topicIds() });
  buildSettings();
});

$('#customCount').addEventListener('focus', () => {
  const custom = document.querySelector('input[name="count"][value="custom"]');
  if (custom) custom.checked = true;
});

$('#prefsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.currentTarget.querySelector('button.primary');
  btn.disabled = true;
  const regions = [...e.currentTarget.querySelectorAll('[data-region][aria-pressed="true"]')].map((c) => c.dataset.region);
  const topics = [...e.currentTarget.querySelectorAll('[data-topic][aria-pressed="true"]')].map((c) => c.dataset.topic);
  const keywords = $('#keywords').value.split(',').map((k) => k.trim()).filter(Boolean);
  const choice = e.currentTarget.querySelector('input[name="count"]:checked')?.value;
  const count = choice === 'custom' ? Number($('#customCount').value) : Number(choice);
  if (!regions.length) {
    alert('Pick at least one region.');
    btn.disabled = false;
    return;
  }
  if (choice === 'custom' && !(count >= 1 && count <= MAX_COUNT)) {
    alert(`Enter a number from 1 to ${MAX_COUNT} for your custom count.`);
    btn.disabled = false;
    return;
  }
  try {
    await savePrefs({ regions, topics, keywords, count });
    closeSettings();
    renderTabs();
    renderStage();
    renderStatus();
  } finally {
    btn.disabled = false;
  }
});

// ---------- account ----------
function renderAccount() {
  const box = $('#accountBody');
  const avatar = $('#accountBtn');
  if (!isConfigured) {
    avatar.textContent = '?';
    box.replaceChildren(
      el('p', { text: 'Sign-in is not set up yet. Add your Firebase settings to public/firebase-config.js to turn it on.' }),
    );
    return;
  }
  if (!state.user) {
    avatar.textContent = '↗';
    avatar.title = 'Sign in';
    box.replaceChildren(
      el('p', { text: 'Sign in with Google to keep your interests synced across your devices.' }),
      el('button', { class: 'primary wide', onclick: onSignIn, text: 'Sign in with Google' }),
    );
    return;
  }
  avatar.textContent = (state.user.name || '?').trim().charAt(0).toUpperCase();
  avatar.title = state.user.name;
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
    const cloud = await loadCloudPrefs(user.uid);
    if (cloud) {
      applyPrefs(cloud);
    } else {
      await saveCloudPrefs(user.uid, state.prefs);
    }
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

$('#accountBtn').addEventListener('click', () => {
  renderAccount();
  $('#account').hidden = false;
});
$('#closeAccount').addEventListener('click', () => { $('#account').hidden = true; });
$('#account').addEventListener('click', (e) => { if (e.target.id === 'account') $('#account').hidden = true; });

// ---------- refresh ----------
$('#refreshBtn').addEventListener('click', async () => {
  const btn = $('#refreshBtn');
  btn.disabled = true;
  $('#status').textContent = 'Checking trusted outlets for new stories…';
  try {
    await api('/api/refresh', { method: 'POST' });
    await loadNews();
  } catch (err) {
    $('#status').textContent = `Refresh failed: ${err.message}`;
  } finally {
    btn.disabled = false;
  }
});

init().catch((err) => setState(`Could not start Gist: ${err.message}`, true));
