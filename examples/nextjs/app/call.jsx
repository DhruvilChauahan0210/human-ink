'use client';
import { useRef } from 'react';
import { Arrow, Write } from 'human-ink/react';

// <Arrow> joins two refs, so this part is a client component.
export default function Call() {
  const hint = useRef(null);
  const link = useRef(null);
  return (
    <div className="call">
      <span ref={hint} className="hint"><Write pen="pencil">after six</Write></span>
      <a ref={link} href="#top">Ring the bell</a>
      <Arrow from={hint} to={link} pen="pencil" />
    </div>
  );
}
