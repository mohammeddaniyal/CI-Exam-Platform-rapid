import React from 'react';

interface LogoProps {
  variant?: 'full' | 'icon';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function CodeImpactLogo({ variant = 'full', size = 'md', className = '' }: LogoProps) {
  const iconDimensions = {
    sm: { width: 28, height: 28 },
    md: { width: 36, height: 36 },
    lg: { width: 44, height: 44 },
  }[size];

  if (variant === 'icon') {
    return (
      <svg
        width={iconDimensions.width}
        height={iconDimensions.height}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={className}
      >
        <rect width="48" height="48" rx="10" fill="#2563EB" />
        <path d="M16 18L10 24L16 30" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M32 18L38 24L32 30" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M26 15L22 33" stroke="#93C5FD" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }

  const textSizes = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-2xl',
  }[size];

  return (
    <div className={`flex items-center gap-2.5 font-bold tracking-tight select-none ${className}`}>
      <svg
        width={iconDimensions.width}
        height={iconDimensions.height}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect width="48" height="48" rx="10" fill="#2563EB" />
        <path d="M16 18L10 24L16 30" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M32 18L38 24L32 30" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M26 15L22 33" stroke="#93C5FD" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <span className={`${textSizes} text-gray-900 font-bold`}>
        Code <span className="text-blue-600">Impact</span>
      </span>
    </div>
  );
}
