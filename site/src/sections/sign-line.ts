/* What a pointer leaves, as the path data sketch() takes. */
export type Dot = [x: number, y: number];

const n = (v: number) => v.toFixed(1);

/** Add a point the hand has reached. Points too close together only add jitter. */
export function reach(dots: Dot[], p: Dot, apart: number): boolean {
  const last = dots[dots.length - 1];
  if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < apart) return false;
  dots.push(p);
  return true;
}

/** A smooth curve through the points. Each one leans on its two neighbours only, so what is drawn stays put as the line grows. */
export function curve(dots: Dot[]): string {
  const [x, y] = dots[0];
  // A tap is a full stop.
  if (dots.length < 2) return `M${n(x)} ${n(y)}C${n(x + 2)} ${n(y - 1)} ${n(x + 4)} ${n(y)} ${n(x + 5)} ${n(y + 2)}`;
  const p = dots.map((d, i): Dot => {
    const [a, b] = [dots[i - 1], dots[i + 1]];
    return a && b ? [(a[0] + 2 * d[0] + b[0]) / 4, (a[1] + 2 * d[1] + b[1]) / 4] : d;
  });
  let d = `M${n(x)} ${n(y)}`;
  for (let i = 1; i < p.length; i++) {
    const [a, b, c, e] = [p[i - 2] ?? p[i - 1], p[i - 1], p[i], p[i + 1] ?? p[i]];
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  }
  return d;
}
