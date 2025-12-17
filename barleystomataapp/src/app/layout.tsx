import type { Metadata } from 'next';
import { ClientLayout } from './layout.client';

export const metadata: Metadata = {
  title: 'Barley Stomata Analysis',
  description: 'AI-powered stomata detection and analysis tool',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ClientLayout>{children}</ClientLayout>;
} 