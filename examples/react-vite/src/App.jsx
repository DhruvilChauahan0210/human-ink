import { useState } from 'react';
import { Ink, setInk } from 'human-ink/react';

export default function App() {
  const [on, setOn] = useState(true);
  const flip = () => {
    setInk(!on);
    setOn(!on);
  };

  return (
    <main>
      <h1>Bike repairs, <br /><Ink type="underline" pen="marker">done by Friday</Ink></h1>
      <p className="price">
        Any bike, one price
        <Ink type="circle" pen="marker" note="wash included" side="bottom" style={{ marginLeft: '.55em' }}>£60</Ink>
      </p>
      <button onClick={flip}>Turn the ink {on ? 'off' : 'on'}</button>
    </main>
  );
}
