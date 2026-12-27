/* A harbor is the same numbered island as in the 3D game. Each sea has
   1,000 places. Coordinates never depend on arrival order or occupancy. */
const refreshAtlas = (() => {
  const panel = $('atlas'),
    canvas = $('atlasChart'),
    ctx = canvas.getContext('2d');
  const pages = $('atlasPages'),
    query = $('atlasQuery'),
    action = $('atlasGo');
  const hr = /^(hr|bs|sr-Latn)(-|$)/i.test(navigator.language);
  const local = (en, croatian) => (hr ? croatian : en);
  const title = local('World', 'Svijet');
  const homeLabel = local('My harbor', 'Moja luka');
  const allLabel = local('Show all', 'Prikaži sve');
  put($('worldB').querySelector('span'), title);
  put($('atlasTitle'), title);
  put($('atlasHome').querySelector('span'), homeLabel);
  put($('atlasAll'), allLabel);
  query.placeholder = local('Name or #', 'Ime ili #');
  query.setAttribute('aria-label', local('Username or harbor number', 'Ime igrača ili broj luke'));
  canvas.setAttribute(
    'aria-label',
    local('Drag to explore. Pinch or use + and − to zoom.', 'Povuci kartu. Zumiraj s dva prsta ili tipkama + i −.'),
  );
  for (const [id, label] of [
    ['Close', local('Close world map', 'Zatvori kartu')],
    ['Search', local('Find harbor', 'Nađi luku')],
    ['In', local('Zoom in', 'Povećaj')],
    ['Out', local('Zoom out', 'Smanji')],
    ['Pages', local('Choose sea', 'Odaberi more')],
  ]) {
    $('atlas' + id).setAttribute('aria-label', label);
    $('atlas' + id).title = label;
  }

  const size = 1000,
    cols = 51,
    rows = 34,
    dx = 139,
    dy = 126;
  const length = cols * dx,
    breadth = rows * dy;
  let vertical = false,
    width = length,
    height = breadth;
  const seaOf = (k) => Math.floor((k - 1) / size);
  // Place the earliest harbors near the middle so a new world has neighbors.
  const layout = Array.from({ length: cols * rows }, (_, i) => {
    const row = Math.floor(i / cols),
      col = i % cols;
    const x = (col + 0.36 + (row % 2) * 0.28 + 0.19 * Math.sin(row * 0.7)) * dx;
    const y = (row + 0.5 + 0.19 * Math.cos(col * 0.65)) * dy;
    const d = Math.hypot(x - length / 2, y - breadth / 2);
    // Leave channels between island groups, with a denser central bay.
    const coast =
      noise(col * 0.21 + 19, row * 0.22 + 11) +
      0.34 * noise(col * 0.48, row * 0.49) -
      0.33 * Math.pow(d / 3600, 3) +
      Math.max(0, 1 - d / 550);
    return { x, y, d, coast };
  })
    .sort((a, b) => b.coast - a.coast)
    .slice(0, size)
    .sort((a, b) => a.d - b.d);
  const icons = new Map(),
    towns = new Map(),
    occupied = new Set(),
    pointers = new Map();
  let points = [],
    sea = -1,
    selected = 1,
    cx = 0,
    cy = 0,
    zoom = 1;
  let w = 0,
    h = 0,
    ratio = 1,
    pending = false,
    overview = false,
    toast,
    tapping;
  const linked = () => !!(window.__server && N.uid);
  const current = () => points[(selected - 1) % size];
  function loadSea(n) {
    if (sea === n) return;
    sea = n;
    points = layout.map(({ x, y }, i) => {
      const k = n * size + i + 1;
      const r = seed(k * 102119 + 91);
      const u = x + (r() - 0.5) * 28,
        v = y + (r() - 0.5) * 21;
      return { k, x: vertical ? breadth - v : u, y: vertical ? u : v, variant: Math.floor(r() * 3), biome: biomeOf(k) };
    });
  }
  function refresh() {
    if (!panel.open) return;
    towns.clear();
    occupied.clear();
    if (linked()) {
      for (const k of window.__city.harbors()) occupied.add(k);
      for (const p of N.all.values()) {
        occupied.add(p.k);
        if (!N.hid.has(p.id) && !G.mut.includes(p.id)) towns.set(p.k, p);
      }
    }
    towns.set(G.k, { n: G.name, b: G.b, pop: city.pop });
    occupied.add(G.k);
    const count = Math.max(sea + 1, 1 + seaOf(Math.max(...occupied)));
    if (pages.length !== count) {
      pages.replaceChildren(
        ...Array.from({ length: count }, (_, i) => el('option', { value: String(i) }, local('Sea ', 'More ') + (i + 1))),
      );
    }
    pages.hidden = count === 1;
    describe();
    paintSoon();
  }
  function describe() {
    pages.value = String(sea);
    const taken = points.reduce((n, p) => n + Number(occupied.has(p.k)), 0);
    put(
      $('atlasCount'),
      linked()
        ? taken.toLocaleString(hr ? 'hr' : 'en') + local(' / 1,000 claimed', ' / 1.000 zauzeto')
        : local('1,000 · Preview', '1.000 · Pregled'),
    );
    const p = towns.get(selected),
      mine = selected === G.k;
    const name = p
      ? p.n
      : occupied.has(selected)
        ? local('Reserved', 'Zauzeto')
        : linked()
          ? local('Unclaimed', 'Slobodna luka')
          : local('Preview', 'Pregled');
    put($('atlasName'), '#' + selected + ' · ' + name);
    const biome = hr ? ['Livada', 'Jesen', 'Snijeg', 'Pustinja', 'Proljeće', 'Pepeo'][current().biome] : BIOME[current().biome].n;
    let info = biome;
    if (!linked()) info += local(' · Sign in with a wallet to get a harbor', ' · Prijavi se walletom za svoju luku');
    else if (p) info += local(' · Buildings ', ' · Građevine ') + p.b.length + local(' · People ', ' · Ljudi ') + p.pop;
    else if (!occupied.has(selected))
      info += local(' · Assigned at first wallet sign-in', ' · Dodjela pri prvoj prijavi walletom');
    put($('atlasInfo'), info);
    action.hidden = !p;
    put(
      action,
      selected === HERE.k ? local('Continue', 'Nastavi') : mine ? local('Go home', 'Vrati se') : local('Visit', 'Posjeti'),
    );
    $('atlasAll').setAttribute('aria-pressed', String(overview));
  }
  const minZoom = () => Math.min(Math.max(1, w - (vertical ? 16 : 100)) / width, Math.max(1, h - (vertical ? 78 : 20)) / height);
  const normalZoom = () => Math.min(1.38, Math.max(0.78, Math.min(w / 375, h / 290)));
  function select(k, fit = false) {
    loadSea(seaOf(k));
    selected = k;
    overview = fit;
    zoom = fit ? minZoom() : normalZoom();
    cx = current().x;
    cy = current().y;
    $('atlasMessage').hidden = true;
    describe();
    paintSoon();
  }
  function measure() {
    if (!panel.open) return;
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    // Rotate the nautical chart around the current position to fit the long axis.
    if (vertical !== h > w) {
      vertical = h > w;
      [width, height] = [height, width];
      [cx, cy] = vertical ? [breadth - cy, cx] : [cy, breadth - cx];
      for (const p of points) [p.x, p.y] = vertical ? [breadth - p.y, p.x] : [p.y, breadth - p.x];
    }
    ratio = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    pointers.clear();
    tapping = null;
    paintSoon();
  }
  function paintSoon() {
    if (pending || !panel.open) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      if (panel.open && w && h) drawChart();
    });
  }
  // The zoom buttons take up space to the right of the overview.
  const focusX = () => w / 2 - (overview && !vertical ? 28 : 0);
  const focusY = () => h / 2 - (overview && vertical ? 30 : 0);
  function drawChart() {
    panel.classList.toggle('atlasTall', vertical);
    if (vertical)
      put(
        $('atlasHint'),
        overview
          ? local('Tap an island', 'Dodirni otok')
          : touch
            ? local('Drag or pinch to zoom', 'Povuci ili zumiraj')
            : local('Drag to explore', 'Povuci kartu'),
      );
    if (overview) {
      zoom = minZoom();
      cx = width / 2;
      cy = height / 2;
    } else {
      zoom = Math.max(zoom, minZoom());
      cx = Math.max(0, Math.min(width, cx));
      cy = Math.max(0, Math.min(height, cy));
    }
    $('atlasIn').disabled = zoom >= 2.6;
    $('atlasOut').disabled = overview;
    put($('atlasAll'), overview ? local('Zoom back', 'Približi') : allLabel);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const rows = [],
      labels = [];
    // Only draw the islands in view. Tiny markers keep all 1,000 readable when zoomed out.
    for (const p of points) {
      const x = focusX() + (p.x - cx) * zoom,
        y = focusY() + (p.y - cy) * zoom;
      if (x < -80 * zoom || x > w + 80 * zoom || y < -76 * zoom || y > h + 80 * zoom) continue;
      const settled = occupied.has(p.k);
      rows.push({ p, x, y, settled });
      if (p.k === selected || p.k === G.k || (towns.has(p.k) && zoom > 0.54) || zoom > 1.08) labels.push({ k: p.k, x, y });
    }
    ctx.lineCap = 'round';
    if (zoom < 0.55) {
      const unit = Math.max(8, zoom * 118);
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#c9ffff17';
      ctx.beginPath();
      const grid = unit * 6;
      for (let x = (focusX() - cx * zoom) % grid; x < w; x += grid) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = (focusY() - cy * zoom) % grid; y < h; y += grid) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
      for (const [radius, shade] of [
        [1.55, '#0438634d'],
        [1.37, '#27b3be70'],
        [0.76, '#44e3c763'],
      ]) {
        ctx.fillStyle = shade;
        ctx.beginPath();
        for (const { x, y } of rows) {
          ctx.moveTo(x + radius * unit, y);
          ctx.arc(x, y, radius * unit, 0, Math.PI * 2);
        }
        ctx.fill();
      }
    }
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#b2f6ff55';
    ctx.beginPath();
    if (zoom > 0.24)
      for (const { p, x, y } of rows) {
        for (let j = 0; j < 4; j++) {
          const a = x + (((j * 31 + p.k * 57) % 118) - 62) * zoom,
            b = y + (((j * 47 + p.k * 23) % 98) - 49) * zoom;
          ctx.moveTo(a, b);
          ctx.lineTo(a + (3 + j) * zoom, b);
          ctx.moveTo(a - 4 * zoom, b + 3 * zoom);
          ctx.lineTo(a - 2 * zoom, b + 3 * zoom);
        }
      }
    ctx.stroke();
    for (const { p, x, y, settled } of rows) {
      const active = p.k === selected,
        mine = p.k === G.k;
      if (active || mine || (settled && zoom >= 0.16 && zoom < 0.52)) {
        ctx.beginPath();
        ctx.ellipse(x, y + zoom * 3, Math.max(6, zoom * 56), Math.max(6, zoom * 33), 0, 0, Math.PI * 2);
        ctx.fillStyle = active ? '#ffe07d55' : '#57efb844';
        ctx.fill();
        ctx.strokeStyle = active ? '#ffe481' : mine ? '#ffe481' : '#69ffd2';
        ctx.lineWidth = active ? 3 : 1.8;
        ctx.stroke();
      }
      if (zoom < 0.16) {
        const radius = Math.max(1.7, zoom * 46);
        ctx.beginPath();
        ctx.ellipse(x, y, radius, radius * 0.65, 0, 0, Math.PI * 2);
        ctx.strokeStyle = settled ? '#103d52' : '#ffebad';
        ctx.lineWidth = settled ? 1.4 : 0.8;
        ctx.stroke();
        ctx.fillStyle = mine ? '#ffd54c' : settled ? '#4ff5b1' : BIOME[p.biome].c;
        ctx.fill();
        if (settled || radius > 4) {
          ctx.fillStyle = settled ? '#fffbe3' : BIOME[p.biome].f;
          ctx.beginPath();
          ctx.moveTo(x - radius * 0.5, y);
          ctx.lineTo(x, y - radius * 1.1);
          ctx.lineTo(x + radius * 0.5, y);
          ctx.fill();
        }
        continue;
      }
      const key = p.biome * 6 + p.variant * 2 + Number(settled);
      if (!icons.has(key)) icons.set(key, harborArt(p.biome, p.variant, settled));
      ctx.drawImage(icons.get(key), x - 60 * zoom, y - 54 * zoom, 120 * zoom, 100 * zoom);
    }
    if (zoom < 0.35) {
      const marker = rows.find((row) => row.p.k === selected);
      if (marker) {
        const { x, y } = marker;
        ctx.beginPath();
        ctx.arc(x, y, 9, 0, Math.PI * 2);
        ctx.strokeStyle = '#0a2945';
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.strokeStyle = '#ffdb69';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }
    const priority = (k) => (k === selected ? 3 : k === G.k ? 2 : Number(towns.has(k)));
    labels.sort((a, b) => priority(b.k) - priority(a.k));
    const printed = [];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const { k, x, y } of labels) {
      const active = k === selected,
        mine = k === G.k,
        name = towns.get(k)?.n;
      if ((zoom < 0.52 && !active) || zoom < 0.22) continue;
      const label = mine ? homeLabel : name || '#' + k;
      const strong = active || mine || !!name;
      const yy = y + Math.max(17, zoom * 37);
      ctx.font = (strong ? '800 14px' : '600 12px') + ' Barlow,sans-serif';
      const max = Math.min(150, Math.max(82, 105 * zoom));
      const len = Math.min(max, ctx.measureText(label).width + 18);
      const xx = Math.max(len / 2 + 3, Math.min(w - len / 2 - 3, x));
      const cyLabel = active && yy > h - 12 ? y - Math.max(18, zoom * 50) : yy;
      if (Math.abs(xx - x) > len / 2 || cyLabel < 11 || cyLabel > h - 11 || y < 0 || y > h) continue;
      if (printed.some((q) => Math.abs(q.x - xx) < (q.len + len) / 2 + 4 && Math.abs(q.y - cyLabel) < 24)) continue;
      printed.push({ x: xx, y: cyLabel, len });
      ctx.fillStyle = active ? '#ffda74' : mine ? '#ffefaf' : strong ? '#102e49' : '#04365cba';
      ctx.beginPath();
      ctx.roundRect(xx - len / 2, cyLabel - (strong ? 11 : 9), len, strong ? 22 : 18, 9);
      ctx.fill();
      ctx.fillStyle = active || mine ? '#10283a' : strong ? '#aaffe0' : '#def3ff';
      ctx.fillText(label, xx, cyLabel + 0.5, len - 12);
    }
  }

  function transform(factor, x = w / 2, y = h / 2, toX = x, toY = y) {
    const u = cx + (x - focusX()) / zoom,
      v = cy + (y - focusY()) / zoom;
    const scale = Math.min(2.6, zoom * factor);
    if (scale <= minZoom()) {
      if (!overview) select(selected, true);
      return;
    }
    overview = false;
    zoom = scale;
    cx = u - (toX - focusX()) / zoom;
    cy = v - (toY - h / 2) / zoom;
    $('atlasAll').setAttribute('aria-pressed', 'false');
    paintSoon();
  }
  function tap(x, y) {
    let pick,
      best = Math.max(10, 55 * zoom);
    for (const p of points) {
      const px = focusX() + (p.x - cx) * zoom,
        py = focusY() + (p.y - cy) * zoom;
      const d = Math.hypot(x - px, y - py);
      if (d < best) {
        best = d;
        pick = p;
      }
    }
    if (pick) {
      if (zoom < 0.72) select(pick.k);
      else {
        selected = pick.k;
        $('atlasMessage').hidden = true;
        describe();
        paintSoon();
      }
    }
  }
  function position(e) {
    const bounds = canvas.getBoundingClientRect();
    return { x: e.clientX - bounds.left, y: e.clientY - bounds.top };
  }
  const between = (a, b) => [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(14, Math.hypot(a.x - b.x, a.y - b.y))];
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || pointers.size >= 2) return;
    canvas.setPointerCapture(e.pointerId);
    const p = position(e);
    pointers.set(e.pointerId, p);
    tapping = pointers.size === 1 ? p : null;
  };
  canvas.onpointermove = (e) => {
    const a = pointers.get(e.pointerId);
    if (!a) return;
    const p = position(e);
    if (tapping && Math.hypot(p.x - tapping.x, p.y - tapping.y) < 6) return;
    tapping = null;
    const before = pointers.size === 2 && between(...pointers.values());
    pointers.set(e.pointerId, p);
    if (before) {
      const [x, y, gap] = between(...pointers.values());
      transform(gap / before[2], before[0], before[1], x, y);
    } else if (!overview) transform(1, a.x, a.y, p.x, p.y);
  };
  canvas.onpointerup = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    if (tapping) {
      const p = position(e);
      if (Math.hypot(p.x - tapping.x, p.y - tapping.y) < 6) tap(tapping.x, tapping.y);
    }
    tapping = null;
  };
  canvas.onpointercancel = canvas.onlostpointercapture = (e) => {
    if (pointers.delete(e.pointerId)) tapping = null;
  };
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const p = position(e);
      transform(Math.exp(-Math.max(-200, Math.min(200, e.deltaY)) * 0.0025), p.x, p.y);
    },
    { passive: false },
  );
  panel.onkeydown = (e) => {
    e.stopPropagation();
    if (e.target === query || e.target === pages) return;
    if (e.key === '+' || e.key === '=') transform(1.5);
    else if (e.key === '-') transform(1 / 1.5);
    else if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const x = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      const y = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      const from = current();
      let best = Infinity,
        pick;
      for (const p of points) {
        const a = p.x - from.x,
          b = p.y - from.y,
          distance = Math.hypot(a, b);
        const score = distance + Math.abs(a * y - b * x);
        if (a * x + b * y > distance * 0.6 && score < best) {
          best = score;
          pick = p;
        }
      }
      if (pick) select(pick.k);
    }
  };
  $('atlasIn').onclick = () => transform(1.6);
  $('atlasOut').onclick = () => transform(1 / 1.6);
  $('atlasHome').onclick = () => {
    query.value = '';
    select(G.k);
  };
  $('atlasAll').onclick = () => select(selected, !overview);
  pages.onchange = () => select(Number(pages.value) * size + 1, true);
  $('atlasFind').onsubmit = (e) => {
    e.preventDefault();
    const term = query.value.trim().normalize('NFC').toLowerCase();
    const town = [...towns.entries()].find(([, p]) => p.n.toLowerCase() === term);
    const k = town?.[0] ?? (/^#?[0-9]{1,6}$/.test(term) ? Number(term.replace('#', '')) : 0);
    if (k > 0 && k <= pages.length * size) {
      query.blur();
      select(k);
    } else {
      put(
        $('atlasMessage'),
        local('Harbor not found. Try a name or number.', 'Luka nije pronađena. Pokušaj s imenom ili brojem.'),
      );
      $('atlasMessage').hidden = false;
      clearTimeout(toast);
      toast = setTimeout(() => ($('atlasMessage').hidden = true), 3200);
    }
  };
  action.onclick = () => {
    if (!towns.has(selected) || going) return;
    if (selected === HERE.k) shutAll();
    else go(selected);
  };
  panel.oncancel = (e) => {
    e.preventDefault();
    shutAll();
  };
  $('atlasClose').onclick = shutAll;
  $('worldB').onclick = () => {
    if (!play || going || place1 || RC.on || interrupted) return;
    shutAll();
    halt();
    query.value = '';
    loadSea(seaOf(G.k));
    selected = G.k;
    panel.showModal();
    refresh();
    measure();
    select(G.k);
  };
  panel.onclose = () => {
    pointers.clear();
    tapping = null;
    clearTimeout(toast);
    // Release the backing store while the 3D game is active.
    if (!panel.open) canvas.width = canvas.height = 1;
  };
  new window.ResizeObserver(measure).observe(canvas);
  addEventListener('harbor-reserved', refresh);
  return refresh;
})();
