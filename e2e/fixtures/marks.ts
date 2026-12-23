// The page is plain; each test puts its own ink on it through window.hi.
import * as hi from 'human-ink';

declare global {
  interface Window {
    hi: typeof hi;
    ink: Record<string, hi.Ink>;
  }
}
window.hi = hi;
window.ink = {};
document.documentElement.dataset.ready = '';
