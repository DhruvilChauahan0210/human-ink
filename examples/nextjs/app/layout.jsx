import 'human-ink/hands.css'; // the handwriting of every pen
import './globals.css';

export const metadata = { title: 'A room to let, marked up' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
