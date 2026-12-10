import React from 'react';

export const BRAND_NAVY_HEX = '#0A1A2B';
export const BRAND_HEADER_SURFACE_CLASS = 'bg-[#0A1A2B] border-b border-[#18314E] text-white';

interface LogoProps {
  variant?: 'full' | 'wordmark' | 'icon';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  theme?: 'light' | 'dark';
  className?: string;
}

/**
 * Shared Code Impact brand lockup using the official wordmark derived strictly
 * from public/images/brand/logo-text.jpeg on dark navy (#0A1A2B), while preserving
 * /brand/logo.png for square icon contexts.
 */
export function CodeImpactLogo({
  variant = 'full',
  size = 'md',
  className = '',
}: LogoProps) {
  if (variant === 'icon') {
    const iconDimensions = {
      sm: { width: 28, height: 28 },
      md: { width: 36, height: 36 },
      lg: { width: 44, height: 44 },
      xl: { width: 56, height: 56 },
    }[size];

    return (
      <div className={`inline-flex items-center ${className}`}>
        <img
          src="/brand/logo.png"
          alt="Code Impact"
          width={iconDimensions.width}
          height={iconDimensions.height}
          decoding="async"
          className="rounded-lg object-contain shrink-0 shadow-xs select-none"
          style={{
            width: `${iconDimensions.width}px`,
            height: `${iconDimensions.height}px`,
          }}
        />
      </div>
    );
  }

  // Exact crop dimensions of /brand/logo-wordmark-navy.png are 505x85 (~5.941 aspect ratio)
  const wordmarkDimensions = {
    sm: { width: 166, height: 28, heightClass: 'h-7' },
    md: { width: 196, height: 33, heightClass: 'h-[33px]' },
    lg: { width: 238, height: 40, heightClass: 'h-10' },
    xl: { width: 285, height: 48, heightClass: 'h-12' },
  }[size];

  return (
    <div className={`inline-flex items-center shrink-0 select-none ${className}`}>
      <img
        src="/brand/logo-wordmark-navy.png"
        alt="CODE IMPACT"
        width={wordmarkDimensions.width}
        height={wordmarkDimensions.height}
        decoding="async"
        className={`${wordmarkDimensions.heightClass} w-auto object-contain block`}
      />
    </div>
  );
}
