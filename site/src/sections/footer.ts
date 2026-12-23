import { underline, write } from 'human-ink';

export function init() {
  // Two lines on a phone, so it can stay large.
  if (innerWidth <= 700) document.querySelector('#footer-words')!.textContent = 'Sign your\nwork.';
  write('#footer-words', { draw: 'view', duration: 1500 });
  // One flourish under the signature, after the last word.
  underline('.footer-hand', { draw: 'view', delay: 1500, duration: 600, color: '#fff', width: Math.max(4, innerWidth / 170), multiline: false, roughness: 1.6 });
}
