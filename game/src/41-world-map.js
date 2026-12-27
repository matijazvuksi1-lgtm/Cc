/* A harbor is the same numbered island as in the 3D game. Each sea has
   1,000 places. Coordinates never depend on arrival order or occupancy. */
const refreshAtlas = (() => {
  const panel = $('atlas'),
    canvas = $('atlasChart'),
    ctx = canvas.getContext('2d');
  const pages = $('atlasPages'),
    query = $('atlasQuery'),
    action = $('atlasGo');
  const homeLabel = 'My harbor';
  const allLabel = 'Show all';
  put($('atlasAll'), allLabel);
  query.placeholder = 'Name or #';
  query.setAttribute('aria-label', 'Username or harbor number');
  canvas.setAttribute('aria-label', 'Drag to explore. Pinch or use + and − to zoom.');
  for (const [id, label] of [
    ['Close', 'Close world map'],
    ['Search', 'Find harbor'],
    ['In', 'Zoom in'],
    ['Out', 'Zoom out'],
    ['Pages', 'Choose sea'],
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
    names = new Map(),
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
    names.clear();
    occupied.clear();
    if (linked()) {
      for (const k of window.__city.harbors()) occupied.add(k);
      for (const [k, name] of window.__city.pendingNames?.() || []) names.set(k, name);
      for (const p of N.all.values()) {
        occupied.add(p.k);
        if (N.hid.has(p.id) || G.mut.includes(p.id)) {
          names.delete(p.k);
          continue;
        }
        towns.set(p.k, p);
        names.set(p.k, p.n);
      }
    }
    towns.set(G.k, { n: G.name, b: G.b, pop: city.pop });
    names.set(G.k, G.name);
    occupied.add(G.k);
    const count = Math.max(sea + 1, 1 + seaOf(Math.max(...occupied)));
    if (pages.length !== count) {
      pages.replaceChildren(...Array.from({ length: count }, (_, i) => el('option', { value: String(i) }, 'Sea ' + (i + 1))));
    }
    pages.hidden = count === 1;
    describe();
    paintSoon();
  }
  function describe() {
    pages.value = String(sea);
    const taken = points.reduce((n, p) => n + Number(occupied.has(p.k)), 0);
    put($('atlasCount'), linked() ? taken.toLocaleString('en-US') + ' / 1,000 claimed' : '1,000 · Preview');
    const p = towns.get(selected),
      mine = selected === G.k;
    const name = names.get(selected) || (occupied.has(selected) ? 'Reserved' : linked() ? 'Unclaimed' : 'Preview');
    put($('atlasName'), '#' + selected + ' · ' + name);
    const biome = BIOME[current().biome].n;
    let info = biome;
    if (!linked()) info += ' · Sign in with a wallet to get a harbor';
    else if (p) info += ' · Buildings ' + p.b.length + ' · People ' + p.pop;
    else if (!occupied.has(selected)) info += ' · Assigned at first wallet sign-in';
    put($('atlasInfo'), info);
    action.hidden = !p;
    put(action, selected === HERE.k ? 'Continue' : mine ? 'Go home' : 'Visit');
    $('atlasAll').setAttribute('aria-pressed', String(overview));
  }
  const minZoom = () => Math.min(Math.max(1, w - (vertical ? 16 : 100)) / width, Math.max(1, h - (vertical ? 78 : 20)) / height);
  const normalZoom = () => Math.min(1.38, Math.max(0.78, Math.min(w / 375, h / 290)));
  function select(k, fit = false) {
    loadSea(seaOf(k));
    selected = k;
    hovered = 0;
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
    hovered = 0;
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
  const dots = () => overview || zoom < 0.38;
  const tags = [];
  let hovered = 0;

  // Find strips of open water where names will not obscure even the free
  // dots. Each strip can take several labels, without any collisions.
  function nameGaps(rows, pad) {
    const gaps = [];
    const across = rows.slice().sort((a, b) => a.x - b.x);
    const end = w - (vertical ? 6 : 68);
    for (let y = 16; y <= h - (vertical ? 74 : 16); y += 25) {
      let left = 6;
      for (const p of across) {
        if (Math.abs(p.y - y) > 10 + pad) continue;
        const right = Math.min(end, p.x - pad);
        if (right - left >= 24) gaps.push({ left, right, y });
        left = p.x + pad;
        if (left >= end) break;
      }
      if (end - left >= 24) gaps.push({ left, right: end, y });
    }
    return gaps;
  }
  function drawDots(rows) {
    const free = Math.min(3.1, Math.max(0.75, zoom * 22)),
      red = Math.min(5.5, Math.max(1.1, zoom * 39));
    const claimed = rows.filter((r) => r.settled);
    const named = claimed.filter((r) => names.has(r.p.k));
    const rank = ({ p }) => (p.k === hovered ? 3 : p.k === selected ? 2 : Number(p.k === G.k));
    named.sort((a, b) => rank(b) - rank(a));
    const gaps = nameGaps(rows, red + 2);
    ctx.font = '800 13px Barlow,sans-serif';
    const limit = Math.max(6, Math.min(48, Math.round((w * h) / 22000)));
    const sparse = named.length <= 6;
    for (const row of named) {
      if (tags.length >= limit || !gaps.length) break;
      const { x, y, p } = row;
      if (x < 0 || x > w || y < 0 || y > h) continue;
      const label = names.get(p.k);
      const len = Math.min(140, ctx.measureText(label).width + 16);
      let best = rank(row) || sparse ? Infinity : 85 * 85;
      let slot, xx;
      for (const gap of gaps) {
        if (gap.right - gap.left < len) continue;
        const mid = Math.max(gap.left + len / 2, Math.min(gap.right - len / 2, x));
        const u = mid - x,
          v = gap.y - y;
        let distance = u * u + v * v;
        // Early arrivals are neighbors. Spread their callouts away from
        // the cluster instead of drawing a line through someone else's dot.
        if (sparse && distance < best) {
          for (const other of named) {
            if (other === row) continue;
            const a = other.x - x,
              b = other.y - y;
            const along = (a * u + b * v) / distance;
            if (along > 0 && along < 1 && (a - along * u) ** 2 + (b - along * v) ** 2 < (red + 2.5) ** 2) {
              distance += 22000;
              break;
            }
          }
        }
        if (distance < best) {
          best = distance;
          slot = gap;
          xx = mid;
        }
      }
      if (!slot) continue;
      const left = xx - len / 2,
        right = xx + len / 2;
      tags.push({ k: p.k, label, len, x: xx, y: slot.y, fromX: x, fromY: y });
      if (slot.right - right > 28) gaps.push({ left: right + 4, right: slot.right, y: slot.y });
      slot.right = left - 4;
    }
    ctx.fillStyle = '#b7eee9';
    ctx.beginPath();
    for (const { x, y, settled } of rows) {
      if (settled) continue;
      ctx.moveTo(x + free, y);
      ctx.arc(x, y, free, 0, Math.PI * 2);
    }
    ctx.fill();
    for (const t of tags) {
      ctx.beginPath();
      ctx.moveTo(t.fromX, t.fromY);
      ctx.lineTo(t.x, t.y);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#082f4ab3';
      ctx.stroke();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = t.k === G.k ? '#ffda68' : '#ffe4df';
      ctx.stroke();
    }
    // Keep occupied dots red even when they are selected or belong to you.
    for (const { p, x, y } of rows) {
      if (p.k === selected || p.k === G.k || p.k === hovered) {
        ctx.beginPath();
        ctx.arc(x, y, red + 3, 0, Math.PI * 2);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#07334c';
        ctx.stroke();
        ctx.lineWidth = 2;
        ctx.strokeStyle = p.k === G.k ? '#ffd65e' : '#ffffff';
        ctx.stroke();
      }
    }
    ctx.beginPath();
    for (const { x, y } of claimed) {
      ctx.moveTo(x + red, y);
      ctx.arc(x, y, red, 0, Math.PI * 2);
    }
    ctx.fillStyle = '#ff3045';
    ctx.fill();
    ctx.strokeStyle = '#fff2db';
    ctx.lineWidth = Math.min(1.4, zoom * 14);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const { k, label, len, x, y } of tags) {
      const mine = k === G.k;
      ctx.fillStyle = mine ? '#ffda74' : '#072840';
      ctx.beginPath();
      ctx.roundRect(x - len / 2, y - 10, len, 20, 8);
      ctx.fill();
      ctx.strokeStyle = mine ? '#fff1be' : '#ffa6a1';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = mine ? '#112f45' : '#ffffff';
      ctx.fillText(label, x, y + 0.5, len - 12);
    }
  }
  function drawChart() {
    tags.length = 0;
    panel.classList.toggle('atlasTall', vertical);
    if (vertical) put($('atlasHint'), dots() ? 'Tap a dot or name' : touch ? 'Drag or pinch to zoom' : 'Drag to explore');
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
    panel.classList.toggle('atlasDots', dots() && linked());
    $('atlasOut').disabled = overview;
    put($('atlasAll'), overview ? 'Zoom back' : allLabel);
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
      if (!dots() && (p.k === selected || p.k === G.k || names.has(p.k) || zoom > 1.08)) labels.push({ k: p.k, x, y });
    }
    ctx.lineCap = 'round';
    if (dots() || zoom < 0.55) {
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
        [0.76, '#44e3c738'],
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
    if (dots()) return drawDots(rows);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#b2f6ff55';
    ctx.beginPath();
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
      if (active || mine || (settled && zoom < 0.52)) {
        ctx.beginPath();
        ctx.ellipse(x, y + zoom * 3, Math.max(6, zoom * 56), Math.max(6, zoom * 33), 0, 0, Math.PI * 2);
        ctx.fillStyle = active ? '#ffe07d55' : '#57efb844';
        ctx.fill();
        ctx.strokeStyle = active ? '#ffe481' : mine ? '#ffe481' : '#69ffd2';
        ctx.lineWidth = active ? 3 : 1.8;
        ctx.stroke();
      }
      const key = p.biome * 6 + p.variant * 2 + Number(settled);
      if (!icons.has(key)) icons.set(key, harborArt(p.biome, p.variant, settled));
      ctx.drawImage(icons.get(key), x - 60 * zoom, y - 54 * zoom, 120 * zoom, 100 * zoom);
    }
    const priority = (k) => (k === selected ? 3 : k === G.k ? 2 : Number(names.has(k)));
    labels.sort((a, b) => priority(b.k) - priority(a.k));
    const printed = [];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const { k, x, y } of labels) {
      const active = k === selected,
        mine = k === G.k,
        name = names.get(k);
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
    hovered = 0;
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
  function pickAt(x, y) {
    const tag = tags.find((t) => Math.abs(x - t.x) <= t.len / 2 + 1 && Math.abs(y - t.y) <= 11);
    if (tag) return points[(tag.k - 1) % size];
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
    return pick;
  }
  function tap(x, y) {
    const pick = pickAt(x, y);
    if (pick) {
      if (overview || zoom < 0.72) select(pick.k);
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
  function hover(k) {
    if (hovered === k) return;
    hovered = k;
    paintSoon();
  }
  canvas.onpointerleave = () => hover(0);
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || pointers.size >= 2) return;
    canvas.setPointerCapture(e.pointerId);
    const p = position(e);
    pointers.set(e.pointerId, p);
    tapping = pointers.size === 1 ? p : null;
  };
  canvas.onpointermove = (e) => {
    const a = pointers.get(e.pointerId);
    if (!a && e.pointerType === 'mouse' && dots()) {
      const pos = position(e);
      const k = pickAt(pos.x, pos.y)?.k;
      // Do not move an existing name out from underneath the pointer.
      if (!tags.some((t) => t.k === k)) hover(names.has(k) ? k : 0);
    }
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
    const town = [...names.entries()].find(([, name]) => name.toLowerCase() === term);
    const k = town?.[0] ?? (/^#?[0-9]{1,6}$/.test(term) ? Number(term.replace('#', '')) : 0);
    if (k > 0 && k <= pages.length * size) {
      query.blur();
      select(k);
    } else {
      put($('atlasMessage'), 'Harbor not found. Try a name or number.');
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
