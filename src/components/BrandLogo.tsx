import React from 'react';

interface BrandLogoProps {
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ className = 'w-5 h-5' }) => {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="gai-logo-bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#141822" />
          <stop offset="100%" stopColor="#0B0D11" />
        </linearGradient>
        <linearGradient id="gai-logo-accent" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6BA0FF" />
          <stop offset="100%" stopColor="#3B76F6" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill="url(#gai-logo-bg)" />
      <rect
        x="20"
        y="20"
        width="472"
        height="472"
        rx="96"
        fill="none"
        stroke="#252B39"
        strokeWidth="4"
      />
      <path
        d="M256 108L382 180V332L256 404L130 332V180L256 108Z"
        fill="none"
        stroke="url(#gai-logo-accent)"
        strokeWidth="22"
        strokeLinejoin="round"
      />
      <path
        d="M256 172L326 212V296L256 336L186 296V212L256 172Z"
        fill="url(#gai-logo-accent)"
        fillOpacity="0.18"
        stroke="#6BA0FF"
        strokeWidth="10"
        strokeLinejoin="round"
      />
      <circle cx="256" cy="254" r="24" fill="#F1F5F9" />
    </svg>
  );
};
