import React, { useEffect, useState } from 'react';
import { Gift } from 'lucide-react';
import {
  getCachedServantPhoto,
  resolveServantPhotoUrl,
} from '../lib/gameService.ts';

interface SafeImageProps {
  src?: string;
  alt: string;
  fallbackLabel?: string;
  className?: string;
}

const FS_PHOTO_PREFIX = 'fs-photo://';

function isSafeRenderableSrc(value: string): boolean {
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  if (/^https?:\/\//i.test(value)) return true;
  if (/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) return true;
  return false;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  fallbackLabel,
  className = '',
}) => {
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(() => {
    if (!src) return null;
    if (src.startsWith(FS_PHOTO_PREFIX)) {
      return getCachedServantPhoto(src);
    }
    return isSafeRenderableSrc(src) ? src : null;
  });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);

    if (!src) {
      setResolvedSrc(null);
      return;
    }

    if (src.startsWith(FS_PHOTO_PREFIX)) {
      const cached = getCachedServantPhoto(src);
      if (cached) {
        setResolvedSrc(cached);
        return;
      }
      setResolvedSrc(null);
      void resolveServantPhotoUrl(src).then((dataUrl) => {
        if (!active) return;
        if (dataUrl && isSafeRenderableSrc(dataUrl)) {
          setResolvedSrc(dataUrl);
        } else {
          setFailed(true);
        }
      });
    } else {
      setResolvedSrc(isSafeRenderableSrc(src) ? src : null);
    }

    return () => {
      active = false;
    };
  }, [src]);

  const initials = (fallbackLabel || alt)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] || '')
    .join('');

  if (!resolvedSrc || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#164231] via-[#0e2e21] to-[#6b141a] text-[#f5d88a] select-none ${className}`}
      >
        {initials ? (
          <span className="font-display font-extrabold text-xl leading-none">
            {initials}
          </span>
        ) : (
          <Gift className="w-7 h-7 opacity-85" />
        )}
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
};
