const rail = document.querySelector('.cards');
const cards = [...rail.children];
const prev = document.querySelector('#prev');
const next = document.querySelector('#next');
const output = document.querySelector('output');
const menu = document.querySelector('.menu');
const links = [...menu.querySelectorAll('a')];
const sections = links.map(link => document.querySelector(link.hash));

function setCurrentSection() {
  const marker = menu.getBoundingClientRect().bottom + 45;
  let active = sections[1];
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= marker && section.offsetTop >= active.offsetTop) active = section;
  }
  links.forEach((link, index) => {
    if (sections[index] === active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}

const stage = rail.closest('.stage');
const photo = rail.querySelector('img');
const controls = stage.querySelector('.controls');
const steps = document.querySelector('.steps');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let step = 0, visible = 0, end = 0, index = 0;
let animation = 0, drag = null;
let edge = 0, timer = 0;
let segment = -1;

const clamp = i => Math.max(0, Math.min(end, i));
const current = () => clamp(Math.round(rail.scrollLeft / step));
const range = i => (visible > 1 ? (i + 1) + '–' + (i + visible) : String(i + 1)) + ' из ' + cards.length;

function show(i) {
  index = i;
  prev.disabled = i === 0;
  next.disabled = i === end;
  if (output.textContent !== range(i)) output.textContent = range(i);
  Array.from(steps.children).forEach((button, pos) => {
    if (pos === i) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  });
}

function clearHover() {
  segment = -1;
  clearTimeout(timer);
  prev.classList.remove('waiting');
  next.classList.remove('waiting');
  edge = 0;
}

function stopMotion() {
  cancelAnimationFrame(animation);
  animation = 0;
  rail.classList.remove('moving');
}

// Manual movement turns native snapping off briefly. Touch and trackpad keep native scrolling.
function go(i, instant = false) {
  const target = clamp(i);
  cancelAnimationFrame(animation);
  const from = rail.scrollLeft;
  const to = Math.min(target * step, rail.scrollWidth - rail.clientWidth);
  const distance = to - from;
  show(target);
  rail.classList.add('moving');
  if (instant || reduced.matches || Math.abs(distance) < 1) {
    rail.scrollLeft = to;
    stopMotion();
    return;
  }
  const start = performance.now();
  const duration = Math.min(420, 160 + Math.abs(distance) / step * 150);
  function frame(now) {
    const t = Math.min(1, Math.max(0, (now - start) / duration));
    rail.scrollLeft = from + distance * (1 - (1 - t) ** 3);
    if (t < 1) animation = requestAnimationFrame(frame);
    else stopMotion();
  }
  animation = requestAnimationFrame(frame);
}

function layout() {
  clearHover();
  if (drag) releaseDrag(true);
  const first = cards[0].getBoundingClientRect();
  step = cards.length > 1 ? cards[1].getBoundingClientRect().left - first.left : first.width;
  visible = Math.min(cards.length, Math.max(1, Math.round(rail.clientWidth / step)));
  end = cards.length - visible;
  stage.style.setProperty('--photo-middle', photo.offsetHeight / 2 + 'px');
  controls.hidden = steps.parentElement.hidden = !end;
  rail.classList.toggle('draggable', end > 0);
  if (steps.childElementCount !== end + 1) {
    steps.replaceChildren();
    for (let i = 0; i <= end; i++) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', 'Показать мероприятия ' + range(i));
      button.setAttribute('aria-controls', rail.id);
      button.addEventListener('click', () => { clearHover(); go(i); });
      steps.append(button);
    }
  }
  go(index, true);
}

function moveBy(amount) {
  clearHover();
  go(index + amount);
}
prev.addEventListener('click', () => moveBy(-1));
next.addEventListener('click', () => moveBy(1));
rail.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || drag) return;
  const keys = { ArrowLeft: -1, ArrowRight: 1, Home: -end, End: end };
  if (!Object.hasOwn(keys, event.key)) return;
  event.preventDefault();
  moveBy(keys[event.key]);
});

rail.addEventListener('scroll', () => {
  if (!drag && !animation && current() !== index) show(current());
}, {passive: true});

function interrupt() {
  clearHover();
  if (animation) {
    stopMotion();
    show(current());
  }
}
rail.addEventListener('wheel', interrupt, {passive: true});

// Only the outer edges of the illustrations respond to hovering. One step per entry.
// The rest of the card stays still, including the text and the two click targets.
function hoverEdge(event) {
  if (event.pointerType !== 'mouse' || event.buttons || reduced.matches || !end) return clearHover();
  const rect = rail.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  const zone = Math.min(132, rect.width * .115);
  const margin = Math.min(x, rect.width - x);
  if (y < 0 || y > photo.offsetHeight || margin > zone + (edge ? 12 : 0)) return clearHover();
  const dir = x < rect.width / 2 ? -1 : 1;
  if (edge === dir || margin > zone) return;
  clearHover();
  edge = dir;
  const arrow = dir < 0 ? prev : next;
  if (arrow.disabled || animation) return;
  const delay = Math.round(460 + 300 * margin / zone);
  arrow.style.setProperty('--delay', delay + 'ms');
  arrow.classList.add('waiting');
  timer = setTimeout(() => {
    arrow.classList.remove('waiting');
    if (!document.hidden && !drag && !reduced.matches && !arrow.disabled) go(index + dir);
  }, delay);
}

// The scale maps the horizontal coordinate to one complete viewport of cards.
// Debouncing prevents intermediate jumps when the pointer crosses several segments.
steps.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse' || event.buttons || reduced.matches || drag) return clearHover();
  const box = steps.getBoundingClientRect();
  const region = clamp(Math.floor((event.clientX - box.left) / box.width * (end + 1)));
  if (segment === region) return;
  clearHover();
  segment = region;
  if (region !== index) timer = setTimeout(() => go(region), 180);
});
steps.addEventListener('pointerleave', clearHover);
steps.addEventListener('pointerdown', clearHover);
rail.addEventListener('pointerleave', clearHover);
rail.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse') { interrupt(); return; }
  if (!end || event.button !== 0 || event.shiftKey || event.ctrlKey || event.altKey || drag) return;
  clearHover();
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, active: false };
  rail.setPointerCapture(event.pointerId);
});

rail.addEventListener('pointermove', event => {
  if (!drag) return hoverEdge(event);
  if (event.pointerId !== drag.id) return;
  const dx = event.clientX - drag.x;
  if (!drag.active) {
    if (Math.abs(dx) < 5) return;
    if (Math.abs(dx) < Math.abs(event.clientY - drag.y)) return releaseDrag(true);
    cancelAnimationFrame(animation);
    animation = 0;
    drag.active = true;
    drag.from = rail.scrollLeft;
    drag.first = current();
    rail.classList.add('dragging', 'moving');
    window.getSelection()?.removeAllRanges();
  }
  rail.scrollLeft = drag.from - dx;
});

function releaseDrag(cancelled) {
  if (!drag) return;
  const last = drag;
  drag = null;
  if (rail.hasPointerCapture(last.id)) rail.releasePointerCapture(last.id);
  if (!last.active) return;
  rail.classList.remove('dragging');
  const moved = rail.scrollLeft - last.from;
  const threshold = Math.min(88, step * .18);
  let target = current();
  if (!cancelled && target === last.first && Math.abs(moved) >= threshold) {
    target += Math.sign(moved);
  }
  go(cancelled ? last.first : target);
}

for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  rail.addEventListener(name, event => {
    if (drag?.id === event.pointerId) releaseDrag(name !== 'pointerup');
  });
}
document.addEventListener('visibilitychange', clearHover);
window.addEventListener('blur', () => { clearHover(); releaseDrag(true); });
window.addEventListener('scroll', () => { clearHover(); setCurrentSection(); }, {passive: true});
window.addEventListener('resize', setCurrentSection);
reduced.addEventListener('change', () => { clearHover(); go(index, true); });
layout();
new ResizeObserver(layout).observe(rail);
setCurrentSection();
