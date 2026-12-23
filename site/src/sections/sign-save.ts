/* The signature as a PNG: the very strokes on the page, drawn once more on nothing. All of it happens here in the browser. */

/** Everything inked in `paper`, cropped to the ink. */
export async function png(paper: HTMLElement, name: HTMLElement | null): Promise<Blob | null> {
  const svgs = Array.from(paper.querySelectorAll<SVGSVGElement>(':scope > svg'));
  let [l, t, r, b] = [Infinity, Infinity, -Infinity, -Infinity];
  const add = (x0: number, y0: number, x1: number, y1: number) => {
    [l, t, r, b] = [Math.min(l, x0), Math.min(t, y0), Math.max(r, x1), Math.max(b, y1)];
  };
  for (const s of svgs) {
    for (const g of s.querySelectorAll<SVGGElement>(':scope > g, :scope > path')) {
      const q = g.getBBox();
      if (q.width || q.height) add(q.x, q.y, q.x + q.width, q.y + q.height);
    }
  }
  const o = paper.getBoundingClientRect();
  const q = name?.getBoundingClientRect();
  if (q) add(q.left - o.left, q.top - o.top, q.right - o.left, q.bottom - o.top);
  if (!(r > l)) return null;
  const edge = 16;
  [l, t, r, b] = [Math.floor(l - edge), Math.floor(t - edge), Math.ceil(r + edge), Math.ceil(b + edge)];
  const [w, h] = [r - l, b - t];
  const scale = Math.min(3, 4096 / w);

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d')!;
  if (svgs.length) {
    const inner = svgs.map((s) => Array.from(s.childNodes).map((c) => new XMLSerializer().serializeToString(c)).join('')).join('');
    const img = new Image();
    img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="${l} ${t} ${w} ${h}">${inner}</svg>`);
    await img.decode();
    ctx.drawImage(img, 0, 0);
  }
  if (name) {
    const cs = getComputedStyle(name);
    ctx.scale(scale, scale);
    ctx.font = `400 ${cs.fontSize} ${cs.fontFamily}`;
    ctx.fillStyle = cs.color;
    ctx.fillText(name.textContent!, q!.left - o.left - l, -t);
  }
  return new Promise((done) => canvas.toBlob(done, 'image/png'));
}
