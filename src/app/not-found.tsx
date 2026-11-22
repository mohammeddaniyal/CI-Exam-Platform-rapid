import Link from 'next/link';
import { CodeImpactLogo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { FileQuestion, Home } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAFAFA] p-6 text-center">
      <div className="mb-6">
        <CodeImpactLogo size="lg" />
      </div>
      <div className="w-16 h-16 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
        <FileQuestion className="w-8 h-8" />
      </div>
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Page Not Found</h1>
      <p className="text-sm text-gray-600 max-w-sm mb-6">
        The examination resource or page you requested could not be located.
      </p>
      <Link href="/">
        <Button className="gap-2">
          <Home className="w-4 h-4" /> Return to Home
        </Button>
      </Link>
    </div>
  );
}
