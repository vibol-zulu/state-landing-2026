// Footer link lists. On phones each list is folded away under its heading and
// opens with a tap, one at a time, to keep the footer short. On wider screens
// the lists are always open and the headings are plain text.
// (Styles: css/sections/footer.css. Without this script the lists just stay open.)
export function footerMenu(footer, { onChange } = {}) {
  if (!footer) return;
  const phone = matchMedia('(max-width: 600px)');
  const cols = [...footer.querySelectorAll('.footer-col')];

  function set(col, open) {
    const toggle = col.querySelector('.footer-toggle');
    col.classList.toggle('open', open);
    if (phone.matches) {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.tabIndex = 0;
    } else {
      toggle.removeAttribute('aria-expanded');   // not a control here: the list is always open
      toggle.tabIndex = -1;
    }
  }

  for (const col of cols) {
    col.querySelector('.footer-toggle').addEventListener('click', () => {
      if (!phone.matches) return;
      const open = !col.classList.contains('open');
      cols.forEach((c) => set(c, c === col && open));
      onChange?.();   // the page just changed height
    });
  }

  phone.addEventListener('change', () => cols.forEach((c) => set(c, false)));
  cols.forEach((c) => set(c, false));
  footer.classList.add('has-menu');
}
