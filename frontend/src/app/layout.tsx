import type { Metadata } from 'next';
import vi from '@/shared/i18n/vi.json';
import './globals.css';

export const metadata: Metadata = {
  title: vi.app.title,
  description: vi.app.subtitle,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
