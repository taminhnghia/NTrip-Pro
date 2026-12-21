import React from 'react';
import { BRAND_CONFIG } from '../../config/brand';

interface BrandLogoProps {
  variant?: 'horizontal' | 'compact' | 'sidebar' | 'login';
  theme?: 'light' | 'dark';
  className?: string;
}

/**
 * Custom original flat-color NTrip Pro SVG brand mark (no gradients).
 * Incorporates: letter N, travel route path, location pin dot, forward arrow, and PRO badge.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'horizontal',
  theme = 'light',
  className = '',
}) => {
  if (BRAND_CONFIG.customLogoUrl) {
    return (
      <img
        src={BRAND_CONFIG.customLogoUrl}
        alt={BRAND_CONFIG.name}
        className={`h-8 w-auto object-contain ${className}`}
        referrerPolicy="no-referrer"
      />
    );
  }

  const isDark = theme === 'dark';
  const textPrimary = isDark ? '#FFFFFF' : '#10233F';
  const iconBg = isDark ? '#0066FF' : '#10233F';
  const proBg = isDark ? '#1E3A5F' : '#EBF2FF';
  const proText = isDark ? '#60A5FA' : '#0066FF';

  const size = variant === 'login' ? 40 : variant === 'compact' ? 32 : 32;

  const mark = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="9" fill={iconBg} />
      {/* Geometric N forming a travel route */}
      <path
        d="M10 29V12.5C10 11.6716 10.6716 11 11.5 11H13.8L23.2 24.5V11H27V27.5C27 28.3284 26.3284 29 25.5 29H23.2L13.8 15.5V29H10Z"
        fill="#FFFFFF"
      />
      {/* Location pin symbolism */}
      <circle cx="30.5" cy="11.5" r="3.2" fill="#FF681F" />
      {/* Forward movement arrow */}
      <path d="M28.5 18.5L32.8 14.2L31.4 20.5L28.5 18.5Z" fill="#00B8A9" />
    </svg>
  );

  if (variant === 'compact') {
    return (
      <div className={`inline-flex items-center justify-center shrink-0 ${className}`}>
        {mark}
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      {mark}
      <div className="flex items-center gap-1.5 whitespace-nowrap">
        <span
          className={`font-bold tracking-tight ${
            variant === 'login' ? 'text-2xl' : 'text-[17px]'
          }`}
          style={{ color: textPrimary }}
        >
          {BRAND_CONFIG.shortName}
        </span>
        <span
          className="px-1.5 py-0.5 text-[10px] font-bold tracking-wider rounded leading-none"
          style={{ backgroundColor: proBg, color: proText }}
        >
          {BRAND_CONFIG.identifier}
        </span>
      </div>
    </div>
  );
};
