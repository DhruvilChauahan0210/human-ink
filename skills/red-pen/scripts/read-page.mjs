// Runs inside the page: every word and where it stands, the blocks it is set in, and a few things that can be counted.
// It only reads. It must not use anything from outside itself: red-pen.mjs sends it to the browser as text.
export function readPage() {
  const width = document.documentElement.clientWidth;
  const words = [];
  const blocks = [];
  const known = new Map();
  const round = (n) => Math.round(n * 10) / 10;
  const box = (r) => ({ x: round(r.left + scrollX), y: round(r.top + scrollY), w: round(r.width), h: round(r.height) });
  const seen = (el) => el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) ?? true;
  const solid = (c) => {
    const n = (c.match(/[\d.]+/g) ?? []).map(Number);
    return /^rgb/.test(c) && (n.length < 4 || n[3] > 0.95) ? n.slice(0, 3) : null;
  };
  const clear = (c) => /^rgba\(.*, 0\)$|^transparent$/.test(c);
  const light = ([r, g, b]) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  /** The flat colour behind an element, or null when it is a picture, a gradient or see-through. */
  const behind = (el) => {
    for (let n = el; n; n = n.parentElement ?? n.getRootNode().host) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage != 'none' || cs.backdropFilter != 'none' || +cs.opacity < 1) return null;
      if (!clear(cs.backgroundColor)) return solid(cs.backgroundColor);
      if (/absolute|fixed/.test(cs.position) && n != document.body) return null;
    }
    return [255, 255, 255];
  };
  const add = (el, kind) => {
    if (known.has(el)) return known.get(el);
    const r = box(el.getBoundingClientRect());
    const cs = getComputedStyle(el);
    const b = { id: `e${blocks.length + 1}`, kind, ...r, size: Math.round(parseFloat(cs.fontSize)), color: cs.color, text: '' };
    if (cs.webkitTextFillColor != cs.color && clear(cs.webkitTextFillColor) || clear(cs.color)) b.gradient = cs.backgroundImage.includes('gradient');
    known.set(el, b);
    blocks.push(b);
    return b;
  };
  const blockOf = (el) => {
    let n = el;
    while (n.parentElement && /^(inline|contents)$/.test(getComputedStyle(n).display) && !/^(A|BUTTON|LABEL)$/.test(n.tagName)) n = n.parentElement;
    // An inline link in a sentence belongs to the sentence; one on its own is a block.
    if (n.tagName == 'A' && getComputedStyle(n).display == 'inline' && [...(n.parentElement?.childNodes ?? [])].some((c) => c.nodeType == 3 && c.data.trim())) return blockOf(n.parentElement);
    return n;
  };
  const kindOf = (el) => {
    const q = el.closest('h1,h2,h3,h4,h5,h6,a,button,[role=button],label,li,figcaption,nav');
    const tag = q?.tagName.toLowerCase();
    if (/^h\d$/.test(tag ?? '')) return tag;
    if (tag == 'a' || tag == 'button' || q?.getAttribute('role') == 'button') {
      const cs = getComputedStyle(q);
      return tag != 'a' || !clear(cs.backgroundColor) || cs.backgroundImage != 'none' || parseFloat(cs.borderTopWidth) > 0 ? 'button' : 'link';
    }
    return 'text';
  };

  const range = document.createRange();
  const weak = [];
  let unsure = 0;
  const small = new Set();
  const walk = (root) => {
    for (const n of root.childNodes) {
      if (n.nodeType == 1) {
        if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|HEAD|IFRAME)$/.test(n.tagName) || !seen(n)) continue;
        const r = n.getBoundingClientRect();
        if (/^(IMG|VIDEO|CANVAS|INPUT|TEXTAREA|SELECT)$/i.test(n.tagName) || n.tagName == 'svg') {
          if (r.width >= 14 && r.height >= 14) {
            const b = add(n, n.tagName.toLowerCase());
            b.text = n.getAttribute('alt') ?? n.getAttribute('placeholder') ?? n.getAttribute('aria-label') ?? '';
            if (n.tagName == 'IMG' && !n.hasAttribute('alt')) b.noAlt = true;
          }
          if (n.tagName == 'svg') continue;
        }
        if (n.shadowRoot) walk(n.shadowRoot);
        walk(n);
      } else if (n.nodeType == 3 && n.data.trim()) {
        const el = n.parentElement ?? n.getRootNode().host;
        // Text for screen readers only, shrunk to a dot or moved off the page.
        const home = el.getBoundingClientRect();
        if ((home.width <= 2 || home.height <= 2) && getComputedStyle(el).overflow != 'visible') continue;
        const cs = getComputedStyle(el);
        const size = parseFloat(cs.fontSize);
        let block;
        for (const m of n.data.matchAll(/\S+/g)) {
          range.setStart(n, m.index);
          range.setEnd(n, m.index + m[0].length);
          for (const r of range.getClientRects()) {
            if (r.width < 1 || r.height < 1 || r.right + scrollX < 2 || r.left + scrollX > width - 2 || r.bottom + scrollY < 2) continue;
            if (!block) {
              const holder = blockOf(el);
              block = add(holder, kindOf(holder));
            }
            // A word broken over two lines counts where it starts.
            words.push({ t: m[0], ...box(r), size: Math.round(size), color: cs.color, b: block.id, gap: m.index > 0 || !!n.previousSibling });
            // The size of its words, not of the box round them.
            block.size = Math.max(block.text ? block.size : 0, Math.round(size));
            block.text += (block.text ? ' ' : '') + m[0];
            break;
          }
        }
        if (!block) continue;
        if (size < 12) small.add(block.id);
        const [fg, bg] = [solid(cs.color), behind(el)];
        if (!fg || !bg || block.gradient) unsure++;
        else {
          const [a, b] = [light(fg), light(bg)];
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          const need = size >= 24 || (size >= 18.66 && +cs.fontWeight >= 700) ? 3 : 4.5;
          if (ratio < need - 0.05 && !weak.some((w) => w.id == block.id)) weak.push({ id: block.id, ratio: round(ratio), need });
        }
      }
    }
  };
  walk(document.body);
  const meta = document.querySelector('meta[name=description]')?.content ?? '';
  return {
    title: document.title, description: meta, lang: document.documentElement.lang, width,
    height: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
    words, blocks, weak, unsure, small: [...small], h1: document.querySelectorAll('h1').length,
  };
}

/** What sticks out past the right edge of a phone. */
export function readPhone() {
  const wide = document.documentElement.clientWidth;
  const over = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - wide;
  if (over <= 1) return { over: 0 };
  const all = [...document.body.querySelectorAll('*')].filter((e) => {
    const r = e.getBoundingClientRect();
    return r.right + scrollX > wide + 1 && r.width > 0 && ![...e.children].some((c) => c.getBoundingClientRect().right + scrollX > wide + 1);
  });
  return { over: Math.round(over), who: all.slice(0, 4).map((e) => `<${e.tagName.toLowerCase()}> ${(e.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)}`.trim()).join('; ') };
}
