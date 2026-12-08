// Scroll progress meter (right edge). The fill shows how far through the whole page you are.

export function createProgressMeter(el) {
  const fill = el.querySelector('.progress-fill');

  return {
    update(p) {
      fill.style.transform = `scaleY(${p})`;
    },
  };
}
