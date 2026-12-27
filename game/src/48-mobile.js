/* Mobile controls use the same commands, goals, wallet and saves as desktop. */
function mobileIcon(name) {
  const paths = {
    bB: 'M4 20l10-10 2 2L6 22zM12 3l3-1 7 7-4 4-7-7zM10 6l-4 4-3-3 4-4z',
    cB: 'M14 5l3 3 4-4a6 6 0 0 1-7 8L6 21a2 2 0 0 1-3-3l9-8a6 6 0 0 1 4-8z',
    rB: 'M3 16v-5l3-6h12l3 6v5H3z M4 17v2h3v-2m10 0v2h3v-2M3 11h18M6 14h2m8 0h2',
    tB: 'M4 7h15l-4-4m5 14H5l4 4M19 7l-4 4M5 17l4-4',
    lB: 'M8 3l4 3 4-3 6 4-3 5-2-1v10H7V11l-2 1-3-5z',
    ecoB: 'M3 21V9l6-3v15M9 10l6-5v16m0-10h6v10M2 21h20M12 6V2h5v3h-5M6 12v1m0 3v1m6-6v2m0 3v1m6-2v2',
    togB: 'M3 21v-2a6 5 0 0 1 12 0v2M9 4a4 4 0 1 0 .1 0M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5v2',
    dash: 'M14 2 4 14h7l-1 8 10-13h-7z',
    chat: 'M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-9l-6 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M7 10h.2M12 10h.2M17 10h.2',
    goal: 'M5 22V3c5-3 9 4 15 0v11c-6 4-10-3-15 0',
    home: 'M2 11l10-9 10 9M5 10v11h14V10M10 21v-7h4v7',
    make: 'M3 21V10l7-4v5l6-4v4l2-9h3v19z M7 16h1m4 0h1m4 0h1',
    life: 'M12 21C-8 9 6-3 12 6 18-3 32 9 12 21Z',
    net: 'M12 3 2 8l10 5 10-5zM2 13l10 5 10-5M2 17l10 5 10-5',
    deco: 'M12 3 5 11h3l-5 6h18l-5-6h3zM12 17v5',
    lock: 'M6 10V7a6 6 0 0 1 12 0v3M4 10h16v11H4zM12 15v2',
  };
  return '<svg class="mi" aria-hidden="true" viewBox="0 0 24 24"><path d="' + paths[name] + '"/></svg>';
}
function closeMobileChat() {
  $('hud').classList.remove('chatting');
  if (document.activeElement === $('ch')) $('ch').blur();
}
// A browser can suppress the click immediately after a drag. Handle one deliberate
// tap on the placement bar and suppress its synthetic click, leaving keyboard and mouse alone.
function placementTap(button) {
  let start;
  button.addEventListener(
    'touchstart',
    event => {
      start = null;
      if (!event.cancelable) return;
      event.preventDefault();
      if (event.touches.length === 1 && !button.disabled) start = event.touches[0];
    },
    { passive: false },
  );
  button.addEventListener('touchcancel', () => {
    start = null;
  });
  button.addEventListener('touchend', event => {
    const from = start,
      to = event.changedTouches[0];
    start = null;
    if (!from || event.touches.length || to.identifier !== from.identifier || !place1 || paused) return;
    if (
      Math.hypot(to.clientX - from.clientX, to.clientY - from.clientY) < 14 &&
      document.elementFromPoint(to.clientX, to.clientY) === button
    )
      button.click();
  });
}
function setupMobile() {
  placementTap($('pbX'));
  placementTap($('pbY'));
  stick.hidden = false;
  stick.setAttribute('aria-hidden', 'true');
  $('tools').append($('togB'));
  for (const name of ['bB', 'cB', 'rB', 'tB', 'lB', 'togB', 'ecoB', 'dash']) {
    $(name).insertAdjacentHTML('afterbegin', mobileIcon(name));
  }
  $('goal').insertAdjacentHTML('beforeend', mobileIcon('goal'));
  $('ecoB').setAttribute('aria-label', 'Your city');
  $('ecoB').lastChild.textContent = 'City';
  $('mm').tabIndex = 0;
  $('togB').setAttribute('aria-describedby', 'togN');
  $('mm').onkeydown = e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.stopPropagation();
      bigMap();
    }
  };
  const chatToggle = btn('', () => {
    if ($('hud').classList.contains('chatting')) return closeMobileChat();
    clearInput();
    $('hud').classList.add('chatting');
    $('ch').focus();
  });
  chatToggle.id = 'chatToggle';
  chatToggle.setAttribute('aria-label', 'Chat');
  chatToggle.innerHTML = mobileIcon('chat');
  chatToggle.hidden = !N.room;
  $('hud').append(chatToggle);
  $('ch').setAttribute('enterkeyhint', 'send');
  const send = btn('Send', () => {
    chat($('ch').value);
    $('ch').value = '';
    closeMobileChat();
  });
  send.onpointerdown = e => e.preventDefault();
  $('talk').append(send);
  $('ch').addEventListener('keydown', e => {
    if (e.key === 'Escape' || e.key === 'Enter') closeMobileChat();
  });
  document.addEventListener(
    'pointerdown',
    e => {
      if (!e.target.closest('#talk,#chatToggle')) closeMobileChat();
    },
    true,
  );
  const cityInfo = el('div', { id: 'cityInfo' }, $('city'), $('ev'), $('poB'));
  $('safe').after(cityInfo, el('div', { id: 'displayPrefs' }));
  $('pb').prepend(el('div', { id: 'plotHelp' }, 'Tap or drag to choose a tile'));
  // Keep the text labels accessible even on narrow displays.
  for (const [key, r] of Object.entries(RES)) {
    $('r_' + key).title = r.n;
    $('r_' + key).firstElementChild.className = 'material ' + key;
  }
  $('res').setAttribute('role', 'button');
  $('res').setAttribute('aria-label', 'Show resources and city details');
  $('res').tabIndex = 0;
  $('res').onclick = () => panel();
  $('res').onkeydown = e => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.stopPropagation();
      panel();
    }
  };
  for (const id of ['pan', 'soc', 'mapP', 'led', 'ins', 'lk']) {
    const layer = $(id);
    layer.addEventListener('click', e => {
      if (e.target === layer && !SK) id === 'lk' ? $('lkX').click() : shutAll();
    });
    const panelBody = layer.querySelector('.card');
    if (id !== 'ins') {
      const head = panelBody.querySelector('h2');
      const exit = id === 'led' ? btn('Close', shutAll) : $(id.replace('mapP', 'map') + 'X');
      panelBody.prepend(el('div', { class: 'sheetHead' }, head, exit));
    }
    new window.MutationObserver(() => {
      if (!layer.hidden) panelBody.scrollTop = 0;
    }).observe(layer, { attributes: true, attributeFilter: ['hidden'] });
  }
  mobileStatus();
}
function mobileStatus() {
  $('hud').classList.toggle('many', Object.keys(RES).filter(k => !$('r_' + k).hidden).length > 3);
  $('togB').classList.toggle('connected', !!N.room);
  $('dash').classList.toggle('cooling', P.cd > 0);
  $('chatToggle').hidden = !N.room || !!place1 || RC.on;
}
function mobileCity() {
  const prefs = $('displayPrefs');
  const detail = el('p', { class: 'fine' });
  const row = el('div', { class: 'quality', role: 'group', 'aria-label': 'Graphics quality' });
  const modes = {
    auto: ['Auto', 'Adjusts detail as you play.'],
    high: ['High', 'Sharper detail and lighting. Uses more power.'],
    battery: ['Battery', 'Fewer effects and up to 30 frames per second.'],
  };
  const update = () => {
    for (const choice of row.children) choice.setAttribute('aria-pressed', String(choice.dataset.mode === graphicsMode));
    put(detail, modes[graphicsMode][1]);
  };
  for (const [mode, [label]] of Object.entries(modes)) {
    const choice = btn(label, () => {
      changeGraphics(mode);
      update();
    });
    choice.dataset.mode = mode;
    row.append(choice);
  }
  update();
  const materials = el('div', { class: 'inventory' });
  for (const [k, r] of Object.entries(RES))
    materials.append(el('div', {}, el('i', { class: 'material ' + k }), r.n, el('b', {}, Math.floor(G.res[k]).toLocaleString('en'))));
  prefs.replaceChildren(
    el('h3', {}, 'Graphics'),
    row,
    detail,
    el('p', { class: 'fine' }, 'Pinch with two fingers to zoom. Drag the stick to walk.'),
    btn('Reset zoom', () => {
      zoomU = 1;
      shutAll();
    }),
    el('h3', {}, 'Resources'),
    materials,
  );
}
function decorateCatalog(kind) {
  const strip = $('cats'),
    category = strip.querySelector('.on');
  if (category) {
    const bounds = strip.getBoundingClientRect(),
      selected = category.getBoundingClientRect();
    if (selected.left < bounds.left || selected.right > bounds.right) strip.scrollLeft += selected.left - bounds.left - 8;
  }
  const items = kind === 'build' ? Object.entries(TYPE).filter(([, q]) => q.g === bcat) : Object.entries(CRAFT);
  [...$('cards').children].forEach((card, i) => {
    const [id, q] = items[i],
      locked = card.classList.contains('lock');
    const icon = locked ? 'lock' : q.g || 'cB';
    card.insertAdjacentHTML('afterbegin', mobileIcon(icon));
    card.querySelectorAll('u i').forEach((item, index) => (item.className = 'material ' + Object.keys(q.c)[index]));
    if (locked) return;
    if (card.hasAttribute('disabled') && !G.tools[id] && !(q.one && count(id))) {
      const missing = lack(q.c);
      if (missing) card.append(el('small', { class: 'shortfall' }, 'Need ' + Math.ceil(missing[1]) + ' more ' + RES[missing[0]].n));
    }
  });
}
