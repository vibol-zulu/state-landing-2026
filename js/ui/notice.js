// Small card shown at a screen point (above it if there's room, else below),
// e.g. "Not live yet" after a click on a country that isn't live. Stays until
// closed: its × button, Escape, a click anywhere else, or scrolling.

const EDGE = 16;   // min space from the screen edges (px)
const GAP = 14;    // space between the point and the card (px)

export function createNotice(el) {
  let shownAt = 0;

  function hide() {
    el.classList.remove('show');
  }

  function show(x, y) {
    el.classList.add('show');
    const w = el.offsetWidth, h = el.offsetHeight;
    const left = Math.min(Math.max(EDGE, x - w / 2), innerWidth - w - EDGE);
    const top = y - GAP - h >= EDGE ? y - GAP - h : Math.min(y + GAP, innerHeight - h - EDGE);
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    shownAt = performance.now();
  }

  el.querySelector('.notice-close')?.addEventListener('click', hide);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  // (not the click that opened it)
  addEventListener('pointerdown', (e) => {
    if (el.classList.contains('show') && !el.contains(e.target) && performance.now() - shownAt > 50) hide();
  });
  addEventListener('scroll', () => { if (window.scrollY > 0) hide(); }, { passive: true });

  return { show, hide };
}
