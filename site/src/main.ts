import '@fontsource-variable/schibsted-grotesk';
import '@fontsource-variable/inter';
import '@fontsource/spline-sans-mono/latin-400.css';
import '@fontsource/nanum-pen-script/latin-400.css';
import './base.css';
import './sections/mock.css';
import './sections/hero.css';
import './sections/marks.css';
import './sections/restraint.css';
import './sections/skill.css';
import './sections/footer.css';
import { setInk } from 'human-ink';
import { init as hero } from './sections/hero';
import { init as marks } from './sections/marks';
import { init as restraint } from './sections/restraint';
import { init as skill } from './sections/skill';
import { init as footer } from './sections/footer';

// Marks are measured from the text, so the faces come first (but never hold the page up).
Promise.race([
  Promise.all(['16px "Schibsted Grotesk Variable"', '16px "Inter Variable"', '26px "Nanum Pen Script"'].map((f) => document.fonts.load(f))),
  new Promise((r) => setTimeout(r, 1500)),
]).then(() => {
  for (const init of [hero, marks, restraint, skill, footer]) init();
  document.documentElement.dataset.ready = '';
});

const input = document.querySelector<HTMLInputElement>('#ink-switch')!;
input.addEventListener('change', () => {
  setInk(input.checked);
  document.documentElement.toggleAttribute('data-ink-off', !input.checked);
  input.parentElement!.querySelector('b')!.textContent = input.checked ? 'on' : 'off';
});

/** Any `<button data-copy="text">`, or `data-copy-from="#id"` to copy an element's text. */
document.addEventListener('click', async (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>('[data-copy],[data-copy-from]');
  if (!b) return;
  const text = b.dataset.copy ?? document.querySelector(b.dataset.copyFrom!)?.textContent ?? '';
  const label = b.querySelector('[data-label]') ?? b;
  const was = (b.dataset.was ??= label.textContent!);
  try {
    await navigator.clipboard.writeText(text.trim());
    label.textContent = 'Copied';
  } catch {
    label.textContent = 'Press Ctrl+C';
  }
  setTimeout(() => (label.textContent = was), 1600);
});
