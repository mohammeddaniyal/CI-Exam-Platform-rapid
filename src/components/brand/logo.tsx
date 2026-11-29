import React from 'react';

interface LogoProps {
  variant?: 'full' | 'icon';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  theme?: 'light' | 'dark';
  className?: string;
}

export function CodeImpactLogo({
  variant = 'full',
  size = 'md',
  theme = 'light',
  className = '',
}: LogoProps) {
  const iconDimensions = {
    sm: { width: 28, height: 28 },
    md: { width: 36, height: 36 },
    lg: { width: 44, height: 44 },
    xl: { width: 56, height: 56 },
  }[size];

  const textSizes = {
    sm: 'text-base',
    md: 'text-lg',
    lg: 'text-xl',
    xl: 'text-2xl',
  }[size];

  const textColor = theme === 'dark' ? 'text-white' : 'text-[#05192F]';

  const logoImg = (
    <img
      src="/brand/logo.png"
      alt="Code Impact"
      width={iconDimensions.width}
      height={iconDimensions.height}
      decoding="async"
      className={`rounded-lg object-contain shrink-0 shadow-xs select-none`}
      style={{
        width: `${iconDimensions.width}px`,
        height: `${iconDimensions.height}px`,
      }}
    />
  );

  if (variant === 'icon') {
    return <div className={`inline-flex items-center ${className}`}>{logoImg}</div>;
  }

  return (
    <div className={`inline-flex items-center gap-2.5 font-bold tracking-tight select-none ${className}`}>
      {logoImg}
      <span className={`${textSizes} font-extrabold tracking-tight flex items-center gap-1.5`}>
        <span className={textColor}>Code</span>
        <span className="text-[#FF5800]">Impact</span>
      </span>
    </div>
  );
}
