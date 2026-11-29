import React from 'react';
import { Magnet } from './Magnet';

interface LiveProjectButtonProps {
  href?: string;
  onClick?: () => void;
  className?: string;
}

export const LiveProjectButton: React.FC<LiveProjectButtonProps> = ({
  href,
  onClick,
  className = '',
}) => {
  const baseClass = `inline-flex items-center justify-center rounded-full border-2 border-[#D7E2EA] text-[#D7E2EA] font-medium uppercase tracking-widest whitespace-nowrap shrink-0 px-8 py-3 sm:px-10 sm:py-3.5 text-sm sm:text-base hover:bg-[#D7E2EA]/10 transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D7E2EA] ${className}`;

  if (href && href.trim().length > 0) {
    return (
      <Magnet padding={40} strength={5}>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={baseClass}
        >
          Live Project
        </a>
      </Magnet>
    );
  }

  return (
    <Magnet padding={40} strength={5}>
      <button type="button" onClick={onClick} className={baseClass}>
        Live Project
      </button>
    </Magnet>
  );
};
