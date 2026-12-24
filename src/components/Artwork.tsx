import { useState } from 'react';
import { Disc3 } from 'lucide-react';

interface ArtworkProps {
  src?: string;
  alt: string;
  className?: string;
  imgClassName?: string;
}

export function Artwork({ src, alt, className = '', imgClassName = '' }: ArtworkProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-[#23201B] via-[#19191D] to-[#121816] text-[#E5A03D]/80 ${className}`}
        aria-label={alt}
      >
        <Disc3 className="h-7 w-7 opacity-80" strokeWidth={1.6} />
      </div>
    );
  }

  return (
    <div className={`overflow-hidden bg-[#19191D] ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover ${imgClassName}`}
      />
    </div>
  );
}
