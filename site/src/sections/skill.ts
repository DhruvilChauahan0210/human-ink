import { circle, underline } from 'human-ink';

export function init() {
  const tabs = [...document.querySelectorAll<HTMLButtonElement>('.skill-tabs [role=tab]')];
  // The pen circles the one you picked.
  const rings = tabs.map((t) => circle(t.firstElementChild, { draw: 'manual', padding: [5, 16] }));
  underline('#skill-three');

  const pick = (i: number, draw = true) => {
    tabs.forEach((t, j) => {
      const on = i == j;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')!)!.hidden = !on;
      if (!on) rings[j].hide();
    });
    rings[i].show();
    if (draw) rings[i].replay();
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => t.getAttribute('aria-selected') != 'true' && pick(i));
    t.addEventListener('keydown', (e) => {
      const to = { ArrowRight: (i + 1) % tabs.length, ArrowLeft: (i + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 }[e.key];
      if (to == null) return;
      e.preventDefault();
      tabs[to].focus();
      pick(to);
    });
  });
  pick(0, false);
  // The first ring is drawn when it is seen.
  const io = new IntersectionObserver((e) => {
    if (!e.some((x) => x.isIntersecting)) return;
    io.disconnect();
    rings[tabs.findIndex((t) => t.getAttribute('aria-selected') == 'true')].replay();
  }, { rootMargin: '0px 0px -15% 0px' });
  io.observe(tabs[0]);
}
