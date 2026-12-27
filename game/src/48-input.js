/* ================= Input ================= */
const MAP = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', KeyA: 'l', KeyD: 'r', KeyW: 'u', KeyS: 'd' };
addEventListener('keydown', e => {
  if (!play || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (SK) {
    if (e.code === 'Space' || k === 'e' || k === 'enter') {
      e.preventDefault();
      if (!e.repeat) skHit();
    }
    return;
  }
  if (!$('art').hidden) return;
  if (e.code === 'Escape') {
    place1 ? endPlace() : shutAll();
    return;
  }
  if (!e.repeat) {
    if (k === 'b') return menu('build');
    if (k === 'c' && has('workshop')) return menu('craft');
    if (k === 't' && has('amm')) return menu('trade');
    if (k === 'm') return bigMap();
    if (k === 'g') return social();
    if (k === 'l') return dress();
    if (k === 'enter' && !place1 && !paused) {
      e.preventDefault();
      if (touch) {
        if (!$('chatToggle').hidden) $('chatToggle').click();
      } else $('ch').focus();
      return;
    }
  }
  if (paused) return;
  const m = MAP[e.code];
  if (m) {
    keys[m] = 1;
    e.preventDefault();
  } else if (e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat) place1 ? doPlace() : dash();
  } else if (!e.repeat) {
    if (k === 'r') ride();
    else if (k === 'e' || k === 'enter') place1 ? doPlace() : act();
  }
});
addEventListener('keyup', e => {
  const k = MAP[e.code];
  if (k) keys[k] = 0;
});
// Keep stick movement and camera gestures independent of UI buttons such as Dash.
const cv = $('c'),
  fingers = new Map(),
  stick = $('stick');
let pt = null,
  pinch = null;
const clampZoom = z => Math.min(1.55, Math.max(0.6, z));
function releaseStick() {
  pt = null;
  mv.x = mv.y = 0;
  stick.classList.remove('moving');
  stick.firstElementChild.style.transform = '';
}
function clearInput() {
  for (const k in keys) keys[k] = 0;
  fingers.clear();
  pinch = null;
  releaseStick();
}
addEventListener('blur', clearInput);
addEventListener('resize', clearInput);
addEventListener('visibilitychange', () => {
  if (document.hidden) clearInput();
});
addEventListener('city-disconnected', clearInput);
function spread() {
  const [a, b] = fingers.values();
  return Math.max(12, Math.hypot(a.x - b.x, a.y - b.y));
}
function move(e) {
  if (!play || paused) return;
  const x = e.clientX,
    y = e.clientY;
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x, y });
  if (pinch) {
    if (fingers.size === 2 && !IN) zoomU = clampZoom((pinch.zoom * pinch.gap) / spread());
    return;
  }
  if (place1 && e.pointerType === 'mouse') {
    const q = tileAt(x, y);
    if (pt && TYPE[place1.id].g === 'deco' && q && (!place1.t || q[0] !== place1.t[0] || q[1] !== place1.t[1])) {
      place1.t = q;
      if (!canAt(place1.id, ...q)) doPlace();
    } else place1.t = q;
    return;
  }
  if (!pt || pt.id !== e.pointerId) return;
  pt.far = Math.max(pt.far, Math.hypot(x - pt.x, y - pt.y));
  if (pt.tile && place1) {
    place1.t = tileAt(x, y);
    return;
  }
  let ox = pt.ox,
    oy = pt.oy;
  if (pt.mouse) {
    pj.copy(P.p)
      .setY(P.p.y + 1)
      .project(cam);
    ox = (pj.x * 0.5 + 0.5) * W;
    oy = (-pj.y * 0.5 + 0.5) * H;
  }
  const dx = x - ox,
    dy = y - oy,
    dist = Math.hypot(dx, dy);
  const k = dist < 7 ? 0 : Math.min(1, (dist - 7) / (pt.radius - 7)) / dist;
  mv.x = dx * k;
  mv.y = -dy * k;
  if (!pt.mouse) {
    if (place1 && k) place1.t = null;
    stick.classList.toggle('moving', !!k);
    stick.firstElementChild.style.transform = 'translate(' + mv.x * pt.radius * 0.74 + 'px,' + -mv.y * pt.radius * 0.74 + 'px)';
  }
}
cv.addEventListener('pointerdown', e => {
  if (!play || paused || interrupted || leaving) return;
  const x = e.clientX,
    y = e.clientY,
    mouse = e.pointerType === 'mouse';
  cv.setPointerCapture(e.pointerId);
  if (!mouse) {
    fingers.set(e.pointerId, { x, y });
    if (fingers.size > 1 || pinch) {
      releaseStick();
      if (fingers.size === 2) pinch = { gap: spread(), zoom: zoomU };
      return;
    }
  }
  const rect = stick.getBoundingClientRect(),
    cx = rect.left + rect.width / 2,
    cy = rect.top + rect.height / 2;
  const onPad = !mouse && rect.width && Math.hypot(x - cx, y - cy) < rect.width * 0.61;
  pt = {
    id: e.pointerId,
    x,
    y,
    mouse,
    onPad,
    tile: place1 && !mouse && !onPad,
    ox: onPad ? cx : x,
    oy: onPad ? cy : y,
    radius: mouse ? 70 : rect.width * 0.4 || 44,
    far: 0,
    t: performance.now(),
  };
  if (place1 && mouse) {
    place1.t = tileAt(x, y);
    doPlace();
    if (!place1 || TYPE[place1.id].g !== 'deco') pt = null;
    return;
  }
  move(e);
});
cv.addEventListener('pointermove', move);
function finishInput(e) {
  fingers.delete(e.pointerId);
  if (pinch) {
    if (!fingers.size) pinch = null;
    return;
  }
  if (pt?.id !== e.pointerId) return;
  const tap =
    e.type === 'pointerup' &&
    !paused &&
    !pt.onPad &&
    pt.far < 10 &&
    performance.now() - pt.t < 320 &&
    Math.hypot(e.clientX - pt.x, e.clientY - pt.y) < 10;
  if (pt.tile && place1 && e.type === 'pointerup') place1.t = tileAt(e.clientX, e.clientY);
  const building = tap && !place1 && pickB(e.clientX, e.clientY);
  releaseStick();
  if (building)
    setTimeout(() => {
      if (!paused && !place1) inspect(building);
    });
}
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(name, finishInput);
cv.addEventListener(
  'wheel',
  e => {
    if (play && !paused) zoomU = clampZoom(zoomU * (1 + e.deltaY * 0.001));
  },
  { passive: true },
);
$('act').onclick = () => {
  act();
  document.activeElement?.blur();
};
$('skB').onpointerdown = e => {
  e.preventDefault();
  skHit();
};
$('skB').onclick = e => {
  if (e.detail === 0) skHit();
};
$('dash').onpointerdown = e => {
  e.preventDefault();
  dash();
};
$('dash').onclick = e => {
  if (e.detail === 0) dash();
};
