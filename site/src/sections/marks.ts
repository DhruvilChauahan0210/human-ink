import { arrow, box, bracket, circle, cross, highlight, note, strike, underline, type Ink } from 'human-ink';

export function init() {
  const section = document.querySelector<HTMLElement>('#marks')!;

  // The same calls the code beside each specimen shows.
  const drawn: Record<string, Ink[]> = {
    circle: [circle('#price')],
    underline: [underline('#promise')],
    highlight: [highlight('#ring-first')],
    arrow: [arrow('#ask', '#install', { width: 4 })],
    note: [note('#same-day', 'or we lend you a bike', { size: 40 })],
    small: [box('#date'), bracket('#aside'), strike('#old-price'), cross('#wont')],
  };

  section.querySelectorAll<HTMLButtonElement>('[data-again]').forEach((b) => {
    const again = () => drawn[b.dataset.again!].forEach((ink) => ink.replay());
    b.addEventListener('click', again);
    // Arriving by keyboard shows it too; a mouse press focuses as well, and must not draw twice.
    b.addEventListener('focus', () => b.matches(':focus-visible') && again());
  });

  // "Copy code" copies the language on show. (The panes themselves switch in CSS.)
  const pick = () => {
    const lang = section.querySelector<HTMLInputElement>('[name=marks-lang]:checked')!.value;
    section.querySelectorAll<HTMLElement>('[data-copy-id]').forEach((b) => {
      b.dataset.copyFrom = `#marks-${b.dataset.copyId}-${lang}`;
    });
  };
  section.addEventListener('change', pick);
  pick();
}
