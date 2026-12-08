// Short message shown at a screen point, e.g. "Coming soon". Hides itself.

export function createToast(el, { duration = 1.6 } = {}) {
  let timer = null;

  function hide() {
    el.classList.remove('show');
  }

  function show(text, x, y) {
    el.textContent = text;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(hide, duration * 1000);
  }

  // Scrolling away hides it.
  addEventListener('scroll', () => { if (window.scrollY > 0) hide(); }, { passive: true });

  return { show, hide };
}
