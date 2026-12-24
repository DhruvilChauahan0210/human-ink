import { Ink } from 'human-ink/react';
import Call from './call';

// A server component. <Ink> works here as it is.
export default function Page() {
  return (
    <main>
      <h1>Room to let</h1>
      <p>Top floor, <Ink type="underline" pen="pencil">morning sun</Ink>, 61 stairs.</p>
      <p>The cat <Ink type="strike" pen="pencil">is negotiable</Ink> stays.</p>
      <Call />
    </main>
  );
}
