/*
 * The poster as a PNG: the words drawn with the canvas where the page has them, and
 * each layer of ink as a picture of its own SVG, filters and all. Nothing is re-laid.
 */
import { SPACES, speak, type Face } from './play-layout';

export interface Text { text: string; x: number; y: number }
export interface Shot { section: HTMLElement; stage: HTMLElement; face: Face; size: number; words: Text[]; line: string }

function layer(group: Element, svg: SVGSVGElement, at: DOMRect, paint: string, w: number, h: number, k: number): Promise<HTMLImageElement> {
  const o = svg.getBoundingClientRect();
  const copy = group.cloneNode(true) as SVGElement;
  for (const el of [copy, ...Array.from(copy.querySelectorAll<SVGElement>('*'))]) {
    el.style.mixBlendMode = '';
    if (el.style.fill) el.style.fill = paint;
  }
  const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * k}" height="${h * k}" viewBox="0 0 ${w} ${h}">` +
    Array.from(svg.querySelectorAll('defs'), (d) => new XMLSerializer().serializeToString(d)).join('') +
    `<g transform="translate(${o.left - at.left} ${o.top - at.top})">${new XMLSerializer().serializeToString(copy)}</g></svg>`;
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(doc);
  return img.decode().then(() => img);
}

export async function picture({ section, stage, face, size, words, line }: Shot): Promise<HTMLCanvasElement> {
  const at = section.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  const cs = getComputedStyle(section);
  const w = Math.round(at.width);
  const u = parseFloat(cs.getPropertyValue('font-size')) || 16;
  const h = Math.round(s.bottom - at.top + u * 3.4);
  // Twice the size on a desk; a phone's poster is made as big as a wide one.
  const k = Math.min(4, Math.max(2, Math.ceil(1500 / w)));
  const c = document.createElement('canvas');
  c.width = w * k;
  c.height = h * k;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = cs.getPropertyValue('--ground');
  ctx.fillRect(0, 0, c.width, c.height);
  const paint = cs.getPropertyValue('--paint').trim();

  const inks = async (box: string) => {
    for (const svg of Array.from(stage.querySelectorAll<SVGSVGElement>(`${box} .human-ink`))) {
      for (const g of Array.from(svg.children)) {
        if (g.nodeName == 'defs') continue;
        const img = await layer(g, svg, at, paint, w, h, k);
        const blend = getComputedStyle(g).mixBlendMode;
        ctx.globalCompositeOperation = blend == 'multiply' ? 'multiply' : 'source-over';
        ctx.drawImage(img, 0, 0, c.width, c.height);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  };
  await inks('.under');
  ctx.save();
  speak(ctx, stage);
  ctx.scale(k, k);
  ctx.fillStyle = getComputedStyle(stage).color;
  ctx.font = face.font(size);
  ctx.textAlign = 'left';
  if (SPACES) ctx.letterSpacing = face.spacing * size + 'px';
  for (const t of words) ctx.fillText(t.text, t.x - at.left, Math.round((t.y - at.top) * k) / k);
  ctx.restore();
  await inks('.over');

  ctx.scale(k, k);
  if (SPACES) ctx.letterSpacing = '0px';
  ctx.font = `600 ${Math.max(13, u * 0.85)}px ${cs.getPropertyValue('--voice')}`;
  ctx.fillStyle = cs.color;
  ctx.textAlign = 'left';
  ctx.fillText(line, s.left - at.left, h - u * 1.3);
  return c;
}

export const file = (c: HTMLCanvasElement, name: string) =>
  new Promise<void>((done, fail) =>
    c.toBlob((b) => {
      if (!b) return fail(new Error('no image'));
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      done();
    }, 'image/png'),
  );
