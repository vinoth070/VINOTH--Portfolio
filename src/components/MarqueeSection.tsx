import React, { useEffect, useRef, useState } from 'react';
import { MARQUEE_IMAGES_ROW_1, MARQUEE_IMAGES_ROW_2 } from '../data/defaultPortfolio';

interface MarqueeTileProps {
  src: string;
  alt: string;
}

const MarqueeTile: React.FC<MarqueeTileProps> = ({ src, alt }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="w-[420px] h-[270px] shrink-0 rounded-2xl bg-[#16181c] border border-[#D7E2EA]/10 flex items-center justify-center text-xs uppercase tracking-widest text-[#D7E2EA]/40">
        {alt}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-[420px] h-[270px] shrink-0 rounded-2xl object-cover bg-[#16181c]"
    />
  );
};

export const MarqueeSection: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const row1Ref = useRef<HTMLDivElement>(null);
  const row2Ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const updateTransforms = () => {
      if (!sectionRef.current || !row1Ref.current || !row2Ref.current) return;
      const sectionTop = sectionRef.current.offsetTop;
      const offset = (window.scrollY - sectionTop + window.innerHeight) * 0.3;
      row1Ref.current.style.transform = `translateX(${offset - 200}px)`;
      row2Ref.current.style.transform = `translateX(${-(offset - 200)}px)`;
    };

    updateTransforms();
    window.addEventListener('scroll', updateTransforms, { passive: true });
    return () => window.removeEventListener('scroll', updateTransforms);
  }, []);

  const row1Tripled = [...MARQUEE_IMAGES_ROW_1, ...MARQUEE_IMAGES_ROW_1, ...MARQUEE_IMAGES_ROW_1];
  const row2Tripled = [...MARQUEE_IMAGES_ROW_2, ...MARQUEE_IMAGES_ROW_2, ...MARQUEE_IMAGES_ROW_2];

  return (
    <section
      ref={sectionRef}
      className="bg-[var(--theme-bg)] pt-24 sm:pt-32 md:pt-40 pb-10 overflow-hidden transition-colors duration-250"
      aria-label="Creative showcase reel"
    >
      <div className="flex flex-col gap-3">
        <div
          ref={row1Ref}
          className="flex gap-3 w-max"
          style={{ willChange: 'transform', transform: 'translateX(-200px)' }}
        >
          {row1Tripled.map((url, idx) => (
            <MarqueeTile key={`r1-${idx}`} src={url} alt={`Showcase preview ${(idx % 11) + 1}`} />
          ))}
        </div>

        <div
          ref={row2Ref}
          className="flex gap-3 w-max"
          style={{ willChange: 'transform', transform: 'translateX(200px)' }}
        >
          {row2Tripled.map((url, idx) => (
            <MarqueeTile key={`r2-${idx}`} src={url} alt={`Showcase preview ${(idx % 10) + 12}`} />
          ))}
        </div>
      </div>
    </section>
  );
};
