import { useState } from 'react';
import { getCategoryMediaUrl, type MediaCategory } from '../../config/mediaRegistry';

interface SafeImageProps {
  src?: string;
  alt: string;
  category: MediaCategory;
  seedKey: string;
  className?: string;
  loading?: 'lazy' | 'eager';
}

export function SafeImage({
  src,
  alt,
  category,
  seedKey,
  className = 'w-full h-full object-cover',
  loading = 'lazy',
}: SafeImageProps) {
  const [errored, setErrored] = useState(false);
  const fallback = getCategoryMediaUrl(category, seedKey, alt);
  const activeSrc = !src || errored ? fallback : src;

  return (
    <img
      src={activeSrc}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={() => {
        if (!errored) setErrored(true);
      }}
      className={className}
    />
  );
}
