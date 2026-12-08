// "globe paused · [^]" control (bottom right). The button glides back to the top.
// It is fixed to the bottom of the screen until `stopAbove` (the footer's bottom
// line) scrolls into view; from then on it rides just above that line.

export function createBackToStart(el, { onClick, stopAbove = null }) {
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

      // How far the stop line is above the bottom of the screen (CSS adds the gap).
      const lift = stopAbove ? window.innerHeight - stopAbove.getBoundingClientRect().top : 0;
      if (lift > 0) el.style.setProperty('--stop', `${lift}px`);
      else el.style.removeProperty('--stop');
    },
  };
}
