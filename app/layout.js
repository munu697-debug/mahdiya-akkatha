import './globals.css';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/500.css';
import '@fontsource/poppins/600.css';
import '@fontsource/poppins/700.css';
import ScrollRevealObserver from './components/ScrollRevealObserver';
export const metadata = {
  title: 'akkathamfl',
  description: 'Welcome to Mahdiyaa.',
  icons: {
    icon: [
      { url: '/icon.webp', type: 'image/webp' },
      { url: '/icon.png', type: 'image/png' },
    ],
    apple: '/apple-icon.png',
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <ScrollRevealObserver />
        {children}
      </body>
    </html>
  );
}
