interface BrandLogoProps {
  /** Kept for backward compatibility; all variants render the exact official Header logo */
  variant?: 'badge' | 'mark';
  className?: string;
}

export function BrandLogo({ variant = 'badge', className = 'w-10 h-10' }: BrandLogoProps) {
  const hasRadius = /\brounded(-|\[)/.test(className);
  const radiusClass = hasRadius ? '' : variant === 'mark' ? 'rounded-[24%]' : 'rounded-[26%]';

  return (
    <span
      className={`${className} ${radiusClass} inline-flex items-center justify-center overflow-hidden shrink-0 select-none bg-[#0a362b]`}
    >
      <img
        src="/pwa-192x192.png"
        alt="Logo LenteraAyat"
        className="w-full h-full object-cover scale-[1.18] select-none"
        draggable={false}
      />
    </span>
  );
}
