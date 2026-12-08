// "globe paused · [^]" control (bottom right). The button glides back to the top.

export function createBackToStart(el, { onClick }) {
  const button = el.querySelector('.reset-btn');
  const caption = el.querySelector('.reset-caption');
  let shown = false;

  button.addEventListener('click', onClick);

  return {
    /** visible: show the control. captionOpacity: 0–1 for the "globe paused" label. */
    update({ visible, captionOpacity = 1 }) {
      if (visible !== shown) {
        shown = visible;
        el.classList.toggle('show', visible);
        el.setAttribute('aria-hidden', String(!visible));
        button.tabIndex = visible ? 0 : -1;
      }
      caption.style.opacity = captionOpacity;
    },
  };
}
