// Plays a looping video only while it is on screen, and pauses it otherwise.
// With reduced motion it never plays: the poster image stays.

import { prefersReducedMotion } from '../core/utils.js';

export function playInView(video) {
  if (!video || prefersReducedMotion() || !('IntersectionObserver' in window)) return;

  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) video.play().catch(() => {});   // blocked autoplay: keep the poster
    else video.pause();
  }, { rootMargin: '200px 0px' }).observe(video);
}
