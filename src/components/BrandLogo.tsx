interface BrandLogoProps {
  /** Use 'badge' for rounded emerald badge background, 'mark' for transparent icon inside existing medallion */
  variant?: 'badge' | 'mark';
  className?: string;
}

export function BrandLogo({ variant = 'badge', className = 'w-10 h-10' }: BrandLogoProps) {
  if (variant === 'mark') {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        {/* Lantern hanging ring & dome */}
        <circle cx="32" cy="10.2" r="2.1" stroke="#f3d082" strokeWidth="1.9" />
        <path
          d="M27.2 16.5C27.2 13.6 29.3 12 32 12C34.7 12 36.8 13.6 36.8 16.5"
          fill="#f3d082"
        />
        <rect x="23.5" y="16" width="17" height="2.6" rx="1.3" fill="#f3d082" />

        {/* Lantern body */}
        <path
          d="M24.6 18.6H39.4L41.6 31C41.8 32.3 40.8 33.6 39.4 33.6H24.6C23.2 33.6 22.2 32.3 22.4 31L24.6 18.6Z"
          fill="#0b3228"
          stroke="#f3d082"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M32 21.6C33.8 23.7 34.5 25.4 34.5 27C34.5 28.6 33.4 29.8 32 29.8C30.6 29.8 29.5 28.6 29.5 27C29.5 25.4 30.2 23.7 32 21.6Z"
          fill="#fef08a"
        />
        <rect x="25.2" y="33.6" width="13.6" height="2.6" rx="1.3" fill="#f3d082" />

        {/* Open Mushaf / Ayat pages */}
        <path
          d="M32 43.2C27.2 39.2 19.6 38.6 13.5 40.2V51.4C19.6 49.8 27.2 50.4 32 54.4Z"
          fill="#fdfbf6"
          stroke="#f3d082"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M32 43.2C36.8 39.2 44.4 38.6 50.5 40.2V51.4C44.4 49.8 36.8 50.4 32 54.4Z"
          fill="#f3e9ce"
          stroke="#f3d082"
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
        <path
          d="M17.5 43.6C21.2 42.8 25.2 43.2 28.4 45"
          stroke="#b87e1b"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <path
          d="M17.5 47C21.2 46.2 25.2 46.6 28.4 48.4"
          stroke="#b87e1b"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <path
          d="M46.5 43.6C42.8 42.8 38.8 43.2 35.6 45"
          stroke="#b87e1b"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <path
          d="M46.5 47C42.8 46.2 38.8 46.6 35.6 48.4"
          stroke="#b87e1b"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <path d="M32 42.8V54.8" stroke="#f3d082" strokeWidth="1.7" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <span
      className={`${className} inline-flex items-center justify-center overflow-hidden shrink-0 select-none bg-[#0a362b]`}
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
