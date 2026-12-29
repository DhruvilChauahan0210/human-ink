/* The page about arrows: the maker, and two words that the library joins. */
import { arrow } from 'human-ink';
import { $ } from '../page';
import { start } from './page';

const words = $('.words');
let at = 0;
$('#move').addEventListener('click', () => (words.className = 'words at-' + (at = (at + 1) % 3)));

await start();
arrow('#this', '#that', { pen: 'chalk', color: 'var(--paint)', width: 7 });
document.documentElement.dataset.ready = '';
