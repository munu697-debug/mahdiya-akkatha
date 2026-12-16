import './globals.css';
import '@fontsource/poppins/400.css';
import '@fontsource/poppins/700.css';
export const metadata = {
  title: 'Mahdiyaa',
  description: 'Welcome to Mahdiyaa.',
};

export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
