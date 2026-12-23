import '@fontsource/caprasimo/latin-400.css';
import '@fontsource/anton/latin-400.css';
import '@fontsource/spline-sans-mono/latin-500.css';
import '@fontsource/la-belle-aurore/latin-400.css';
import '@fontsource/long-cang/latin-400.css';
import '@fontsource/zhi-mang-xing/latin-400.css';
import '@fontsource/nanum-pen-script/latin-400.css';
import '@fontsource-variable/alegreya/wght.css';
import '@fontsource-variable/alegreya/wght-italic.css';
import '@fontsource-variable/newsreader/standard.css';
import '@fontsource-variable/newsreader/standard-italic.css';
import '@fontsource-variable/familjen-grotesk';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/hanken-grotesk';
import './base.css';
import './sections/hero.css';
import './sections/play.css';
import './sections/marks.css';
import './sections/skill.css';
import './sections/sign.css';
import { init as hero } from './sections/hero';
import { init as play } from './sections/play';
import { init as marks } from './sections/marks';
import { init as skill } from './sections/skill';
import { init as sign } from './sections/sign';
import { $, copyButtons } from './page';

copyButtons();
// One section failing must not take the others with it.
const safe = (name: string, init: () => Promise<unknown>) => async () => {
  try {
    await init();
  } catch (e) {
    console.error(name, e);
  }
};
// The opening line comes first; it makes the others ready while the hand rests (see hero.ts).
const others = Object.entries({ play, marks, skill, sign }).map(([name, init]) => safe(name, () => {
  $('#' + name).removeAttribute('data-later');
  return init();
}));
await safe('hero', () => hero(others))();
document.documentElement.dataset.ready = '';
