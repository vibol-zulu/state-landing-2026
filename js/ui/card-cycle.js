// Shows a stack of cards one at a time, taking turns (see css/sections/discussions.css).
// The card on show has the class "on". With reduced motion the first card stays put.
export function cycleCards(list, { interval = 4 } = {}) {
  const cards = list ? [...list.children] : [];
  if (cards.length < 2 || list.hidden) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let current = Math.max(0, cards.findIndex((c) => c.classList.contains('on')));
  cards[current].classList.add('on');

  setInterval(() => {
    if (document.hidden) return;   // don't skip ahead while the tab is in the background
    const leaving = cards[current];
    leaving.classList.remove('on');
    leaving.classList.add('out');
    setTimeout(() => leaving.classList.remove('out'), 700);   // back to waiting, once it has faded

    current = (current + 1) % cards.length;
    cards[current].classList.add('on');
  }, interval * 1000);
}
