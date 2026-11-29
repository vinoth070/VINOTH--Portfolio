import React from 'react';
import { Magnet } from './Magnet';

interface ContactButtonProps {
  onClick?: () => void;
  className?: string;
  label?: string;
}

export const ContactButton: React.FC<ContactButtonProps> = ({
  onClick,
  className = '',
  label,
}) => {
  return (
    <Magnet padding={50} strength={4}>
      <button
        type="button"
        onClick={onClick}
        className={`contact-btn cursor-pointer rounded-full text-white font-medium uppercase tracking-widest whitespace-nowrap shrink-0 px-8 py-3 sm:px-10 sm:py-3.5 md:px-12 md:py-4 text-xs sm:text-sm md:text-base transition-transform duration-200 active:scale-95 focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 ${className}`}
        style={{
          background: 'var(--theme-cta-gradient)',
          boxShadow: 'var(--theme-cta-shadow)',
          outline: '2px solid white',
          outlineOffset: '-3px',
        }}
      >
        {label?.trim() || 'Contact Me'}
      </button>
    </Magnet>
  );
};
