'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { LogOut } from 'lucide-react';

export function InstructorSignOutButton() {
  const router = useRouter();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await fetch('/api/instructor/auth', { method: 'DELETE' });
    } catch {
      // Redirect to login even if request fails
    } finally {
      router.push('/instructor/login');
      router.refresh();
    }
  };

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={isSigningOut}
      onClick={handleSignOut}
      className="gap-1.5 text-xs text-slate-200 hover:text-red-200 hover:bg-red-500/20"
    >
      <LogOut className="w-3.5 h-3.5" />
      <span>{isSigningOut ? 'Signing Out...' : 'Sign Out'}</span>
    </Button>
  );
}
