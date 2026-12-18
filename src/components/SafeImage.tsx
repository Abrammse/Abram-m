import React, { useState } from 'react';
import { Gift } from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  fallbackLabel?: string;
  className?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({
  src,
  alt,
  fallbackLabel,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  const initials = (fallbackLabel || alt)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0] || '')
    .join('');

  if (!src || failed) {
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
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
};
