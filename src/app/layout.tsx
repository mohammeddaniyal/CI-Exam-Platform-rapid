import type { Metadata } from 'next';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: 'Code Impact Exam',
  description: 'Interactive Technical Examination Platform for Code Impact',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body
        className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#111827]"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
