import { useState } from 'react';
import {
  getCategoryFallbackSvg,
  getCategoryMediaUrl,
  hasRealPhotoForCategory,
  type MediaCategory,
} from '../../config/mediaRegistry';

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
  const isLegacySvg = Boolean(src && src.startsWith('data:image/svg+xml'));
  const preferredReal = hasRealPhotoForCategory(category)
    ? getCategoryMediaUrl(category, seedKey, alt)
    : undefined;
  const fallbackSvg = getCategoryFallbackSvg(category, seedKey, alt);
  const activeSrc = errored
    ? fallbackSvg
    : !src || (isLegacySvg && preferredReal)
      ? (preferredReal ?? fallbackSvg)
      : src;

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
