/* Said once: vite.config.ts puts them on their page and in its data for search engines. */
type Asked = [q: string, a: string][];
export type About = 'arrows' | 'circles' | 'underlines';
export const QUESTIONS: Record<About, Asked> = {
  arrows: [
    ['Are the arrows free to use?', 'Yes. What you make here and what you take from this page is yours to use in anything, paid work included. No credit, no sign-up, no watermark.'],
    ['How do I get a hand-drawn arrow with a transparent background?', 'Press Save PNG. Only the ink is in the file, so whatever you put it on shows through. The SVG has no background either.'],
    ['How do I make a curved arrow?', 'Pull the small dot in the middle of the shaft to one side. Put it back on the line for a straight arrow. For one with a curl, pick loop.'],
    ['Can the arrow draw itself?', 'Yes. Save animated SVG gives you a file with the animation inside. It plays once each time it is loaded, in an ordinary image tag, with no script. People who ask their device for less motion see it finished.'],
    ['How is this different from an arrow font or an icon pack?', 'Those have the same few arrows for everyone. Here each one is drawn when you ask: Draw another makes a new one with the same ends, and the line gets thick, thin and shaky the way a pen does.'],
    ['Is anything uploaded?', 'No. The drawing happens in your browser, and the file is made there too.'],
  ],
  circles: [
    ['How do I circle something on a screenshot?', 'Press Circle something on your own picture and choose it, drop it on the page, or paste it with Ctrl+V. Pull the two dots until the ring sits right, then press Save PNG. You get your picture with the circle on it, at its own size.'],
    ['Is my picture uploaded?', 'No. It is opened in your browser, the circle is drawn there, and the file is saved from there. Nothing is sent.'],
    ['How do I get a circle with a transparent background?', 'Without a picture, Save PNG gives you the ink and nothing else, so whatever you put it on shows through. The SVG has no background either.'],
    ['How do I make a red circle?', 'Pick the red marker, or keep any pen and change its colour. The ready-made red ones are further down.'],
    ['Can I make it look less perfect, or more?', 'Yes. Shaky hand goes from almost a machine to a bus on a bad road, and Times over sends the pen round again. Draw another gives you a new circle of the same size.'],
    ['Are the circles free to use?', 'Yes, in anything, paid work included. No credit, no sign-up, no watermark.'],
  ],
  underlines: [
    ['How do I underline my own words?', 'Type them in the box. The line goes under them and takes their length. Tick Words in the PNG to save the two together.'],
    ['Can I get just the line?', 'Yes, and that is what you get unless you ask for the words. The SVG and the PNG have no background, so you can lay the line under any text.'],
    ['How do I make a squiggly underline?', 'Pick wavy or zigzag. Shaky hand makes the waves more uneven, and Times over puts a second one underneath.'],
    ['How do I put a hand-drawn underline on a web page?', 'Save the SVG and use it as a background image under the word. If the word can change or wrap, use the Human Ink library instead: it measures the word and draws the line to fit.'],
    ['Which typefaces are these?', 'Each pen brings its own: Newsreader, Familjen Grotesk, Archivo, Hanken Grotesk, Anton and Caprasimo. All are free, under the SIL Open Font License.'],
    ['Are the underlines free to use?', 'Yes, in anything, paid work included. No credit, no sign-up, no watermark.'],
  ],
};
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
export const list = (of: About) => QUESTIONS[of].map(([q, a]) => `<div><dt>${esc(q)}</dt><dd>${esc(a)}</dd></div>`).join('\n');
export const data = (of: About) => `<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org', '@type': 'FAQPage',
  mainEntity: QUESTIONS[of].map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })),
})}</script>`;
