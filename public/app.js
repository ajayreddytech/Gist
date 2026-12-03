// Gist front end: region tabs, the swipe card stack, and the interests panel.
(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const SEEN_KEY = 'gist-seen-v1';

  const state = {
    meta: null,
    prefs: null,
    regions: [],        // enabled region ids, in display order
    current: null,      // region currently shown
    feeds: {},          // region -> feed response from /api/feed
    date: null,         // day the cached feeds belong to
    seen: loadSeen(),   // { date, ids: [] } of stories already swiped today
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

  // ---------- loading ----------
  async function init() {
    const [meta, prefs] = await Promise.all([api('/api/meta'), api('/api/prefs')]);
    state.meta = meta;
    state.prefs = prefs;
    buildSettings();
    await loadAll();
  }

  function computeRegions() {
    state.regions = state.meta.regions.map((r) => r.id).filter((id) => state.prefs.regions[id]);
    if (!state.regions.includes(state.current)) state.current = state.regions[0] || null;
  }

  async function loadAll() {
    computeRegions();
    renderTabs();
    if (!state.regions.length) {
      state.feeds = {};
      renderStage();
      return;
    }
    setState('Loading today\'s news…');
    try {
      const results = await Promise.all(state.regions.map((r) => api(`/api/feed?region=${r}`).then((d) => [r, d])));
      state.feeds = Object.fromEntries(results);
      const dates = results.map(([, d]) => d.date);
      state.date = dates[0];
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

  // ---------- tabs ----------
  function renderTabs() {
    const tabs = $('#tabs');
    tabs.replaceChildren(...state.regions.map((id) => {
      const left = unseenItems(id).length;
      return el('button', {
        class: 'tab',
        role: 'tab',
        'aria-selected': String(id === state.current),
        onclick: () => { state.current = id; renderTabs(); renderStage(); renderStatus(); },
      }, [regionLabel(id), el('span', { class: 'n', text: left ? `${left}` : '✓' })]);
    }));
    if (!state.regions.length) {
      tabs.replaceChildren(el('span', { class: 'tab', text: 'Pick at least one region in My interests' }));
    }
  }

  function unseenItems(region) {
    const feed = state.feeds[region];
    return feed ? feed.items.filter((i) => !isSeen(i.id)) : [];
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
    const feed = state.feeds[state.current];
    $('#actions').hidden = true;

    if (!state.current) {
      stage.replaceChildren(emptyState('⚙', 'No regions selected', 'Open My interests and turn on at least one region.'));
      $('#progress').textContent = '';
      return;
    }
    if (!feed) {
      setState('Loading…');
      return;
    }

    const total = feed.items.length;
    const stack = unseenItems(state.current);
    const readCount = total - stack.length;
    $('#progress').textContent = total ? `${readCount} of ${total} read · ${regionLabel(state.current)}` : '';

    if (!total) {
      stage.replaceChildren(emptyState('\u{1F4ED}', 'No trusted stories yet', feed.note || 'Try refreshing in a little while.'));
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
      const card = cardEl(item, i);
      cards.unshift(card);
    });
    stage.replaceChildren(...cards);
    $('#actions').hidden = false;
    const top = stage.lastElementChild;
    attachSwipe(top);
    if (feed.note) {
      $('#progress').textContent += ` · ${feed.note}`;
    }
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
    const item = card._item;
    markSeen(item.id);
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

  // Buttons and arrow keys
  $('#gotBtn').addEventListener('click', () => { const c = topCard(); if (c) decide('read', c); });
  $('#skipBtn').addEventListener('click', () => { const c = topCard(); if (c) decide('skip', c); });
  $('#detailsBtn').addEventListener('click', () => { const c = topCard(); if (c) toggleDetails(c); });
  document.addEventListener('keydown', (e) => {
    if (!$('#settings').hidden) return;
    if (e.key === 'ArrowRight') { const c = topCard(); if (c) decide('read', c); }
    if (e.key === 'ArrowLeft') { const c = topCard(); if (c) decide('skip', c); }
    if (e.key === 'Enter' || e.key === ' ') {
      if (e.target.matches('input, textarea, select, button')) return;
      const c = topCard(); if (c) { e.preventDefault(); toggleDetails(c); }
    }
  });

  // ---------- status ----------
  function renderStatus() {
    const feed = state.feeds[state.current];
    if (!feed) { $('#status').textContent = ''; return; }
    const ai = feed.summaryMode === 'ai'
      ? 'Kid-friendly AI summaries'
      : 'Basic summaries (set GEMINI_API_KEY for kid-friendly wording)';
    const errs = feed.errors && feed.errors.length ? ` · ${feed.errors.length} outlet(s) unavailable today` : '';
    $('#status').textContent = `Updated ${fmtTime(feed.generatedAt)} · ${ai}${errs}`;
  }

  // ---------- interests panel ----------
  function buildSettings() {
    const regionBox = $('#regionChecks');
    regionBox.replaceChildren(...state.meta.regions.map((r) => el('label', {}, [
      el('input', { type: 'checkbox', name: 'region', value: r.id, checked: state.prefs.regions[r.id] }),
      r.label,
    ])));

    const chips = $('#topicChips');
    chips.replaceChildren(...state.meta.topics.map((t) => el('button', {
      type: 'button',
      class: 'chip',
      'data-topic': t.id,
      'aria-pressed': String(state.prefs.topics.includes(t.id)),
      onclick: (e) => {
        const pressed = e.currentTarget.getAttribute('aria-pressed') !== 'true';
        e.currentTarget.setAttribute('aria-pressed', String(pressed));
      },
      text: t.label,
    })));

    $('#keywords').value = state.prefs.keywords.join(', ');
    $('#strict').checked = state.prefs.strict;

    $('#countChoices').replaceChildren(...state.meta.counts.map((n) => el('label', {}, [
      el('input', { type: 'radio', name: 'count', value: n, checked: state.prefs.count === n }),
      `Top ${n}`,
    ])));

    $('#sourceList').replaceChildren(...state.meta.sources.map((s) => el('li', {}, [
      el('strong', { text: `${s.name}` }),
      el('span', { text: ` · ${regionLabel(s.region)} — ${s.trust}` }),
    ])));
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
    const regions = Object.fromEntries(state.meta.regions.map((r) => [r.id, true]));
    state.prefs = { regions, topics: [], keywords: [], strict: false, count: 5 };
    buildSettings();
  });

  $('#prefsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.currentTarget.querySelector('button.primary');
    btn.disabled = true;
    const regions = {};
    for (const box of e.currentTarget.querySelectorAll('input[name="region"]')) regions[box.value] = box.checked;
    const topics = [...e.currentTarget.querySelectorAll('.chip[aria-pressed="true"]')].map((c) => c.dataset.topic);
    const keywords = $('#keywords').value.split(',').map((k) => k.trim()).filter(Boolean);
    const count = Number(e.currentTarget.querySelector('input[name="count"]:checked')?.value) || 5;
    const strict = $('#strict').checked;
    try {
      state.prefs = await api('/api/prefs', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ regions, topics, keywords, strict, count }),
      });
      state.feeds = {};
      closeSettings();
      await loadAll();
    } catch (err) {
      alert(`Could not save: ${err.message}`);
    } finally {
      btn.disabled = false;
    }
  });

  // ---------- refresh ----------
  $('#refreshBtn').addEventListener('click', async () => {
    const btn = $('#refreshBtn');
    btn.disabled = true;
    $('#status').textContent = 'Checking trusted outlets for new stories…';
    try {
      await api('/api/refresh', { method: 'POST' });
      state.feeds = {};
      await loadAll();
    } catch (err) {
      $('#status').textContent = `Refresh failed: ${err.message}`;
    } finally {
      btn.disabled = false;
    }
  });

  init().catch((err) => setState(`Could not start Gist: ${err.message}`, true));
})();
