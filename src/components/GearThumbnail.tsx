import React, { useState } from 'react';
import { Tent, Backpack, Flame, Compass } from 'lucide-react';
import { safeImageUrl } from '../lib/format';

interface GearThumbnailProps {
  src?: string | null;
  alt: string;
  category?: string;
  className?: string;
}

export const GearThumbnail: React.FC<GearThumbnailProps> = ({
  src,
  alt,
  category = '',
  className = 'w-full h-full',
}) => {
  const [failed, setFailed] = useState(false);
  const validSrc = safeImageUrl(src);

  const lower = category.toLowerCase();
  const Icon = lower.includes('tenda') || lower.includes('flysheet')
    ? Tent
    : lower.includes('carrier') || lower.includes('daypack')
      ? Backpack
      : lower.includes('kompor') || lower.includes('masak')
        ? Flame
        : Compass;

  if (!validSrc || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 via-rose-50/50 to-slate-200 dark:from-slate-800 dark:via-slate-800/80 dark:to-slate-900 text-slate-400 dark:text-slate-500 ${className}`}
        aria-label={alt}
      >
        <Icon className="w-7 h-7 stroke-[1.5] text-brand-500/70 dark:text-brand-400/70" />
        <span className="mt-1.5 text-[11px] font-medium px-2 text-center truncate max-w-full text-slate-500 dark:text-slate-400">
          {category || 'Alat Outdoor'}
        </span>
      </div>
    );
  }

  return (
    <img
      src={validSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
};
