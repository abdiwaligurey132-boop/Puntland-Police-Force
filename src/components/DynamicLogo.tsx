import {useState} from 'react';
import {Shield} from 'lucide-react';
import type {LogoItem} from '../types.ts';

interface DynamicLogoProps {
  logo: LogoItem | null;
  alt: string;
  sizeClass?: string;
  roundedClass?: string;
}

export function DynamicLogo({
  logo,
  alt,
  sizeClass = 'h-12 w-12',
  roundedClass = 'rounded-lg',
}: DynamicLogoProps) {
  const [failed, setFailed] = useState(false);

  if (!logo || !logo.file_path || failed) {
    return (
      <div
        className={`${sizeClass} ${roundedClass} flex items-center justify-center bg-navy-900 border border-gold-500/50 text-gold-400 shrink-0`}
        aria-label={alt}
      >
        <Shield className="w-1/2 h-1/2" />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} bg-white/95 border border-gold-500/30 p-1 flex items-center justify-center overflow-hidden shrink-0`}
    >
      <img
        src={logo.file_path}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-contain"
      />
    </div>
  );
}
