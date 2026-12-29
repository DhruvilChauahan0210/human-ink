/* Said once: vite.config.ts puts them on the page and in its data for search engines. */
export const QUESTIONS: [q: string, a: string][] = [
  ['Are the arrows free to use?', 'Yes. What you make here and what you take from this page is yours to use in anything, paid work included. No credit, no sign-up, no watermark.'],
  ['How do I get a hand-drawn arrow with a transparent background?', 'Press Save PNG. Only the ink is in the file, so whatever you put it on shows through. The SVG has no background either.'],
  ['How do I make a curved arrow?', 'Pull the small dot in the middle of the shaft to one side. Put it back on the line for a straight arrow. For one with a curl, pick loop.'],
  ['Can the arrow draw itself?', 'Yes. Save animated SVG gives you a file with the animation inside. It plays once each time it is loaded, in an ordinary image tag, with no script. People who ask their device for less motion see it finished.'],
  ['How is this different from an arrow font or an icon pack?', 'Those have the same few arrows for everyone. Here each one is drawn when you ask: Draw another makes a new one with the same ends, and the line gets thick, thin and shaky the way a pen does.'],
  ['Is anything uploaded?', 'No. The drawing happens in your browser, and the file is made there too.'],
];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
export const list = () => QUESTIONS.map(([q, a]) => `<div><dt>${esc(q)}</dt><dd>${esc(a)}</dd></div>`).join('\n');
export const data = () => `<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org', '@type': 'FAQPage',
  mainEntity: QUESTIONS.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })),
})}</script>`;
