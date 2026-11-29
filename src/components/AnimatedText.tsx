import React, { useRef } from 'react';
import { motion, MotionValue, useScroll, useTransform } from 'motion/react';

interface CharProps {
  char: string;
  range: [number, number];
  progress: MotionValue<number>;
}

const AnimatedChar: React.FC<CharProps> = ({ char, range, progress }) => {
  const opacity = useTransform(progress, range, [0.2, 1]);

  return (
    <span className="relative inline-block">
      <span className="invisible" aria-hidden="true">
        {char === ' ' ? '\u00A0' : char}
      </span>
      <motion.span
        style={{ opacity }}
        className="absolute left-0 top-0"
        aria-hidden="true"
      >
        {char === ' ' ? '\u00A0' : char}
      </motion.span>
    </span>
  );
};

interface AnimatedTextProps {
  text: string;
  className?: string;
  style?: React.CSSProperties;
}

export const AnimatedText: React.FC<AnimatedTextProps> = ({
  text,
  className = '',
  style,
}) => {
  const containerRef = useRef<HTMLParagraphElement>(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 0.8', 'end 0.2'],
  });

  const words = text.split(' ');
  const totalChars = text.length;
  let charCounter = 0;

  return (
    <p ref={containerRef} className={className} style={style} aria-label={text}>
      {words.map((word, wordIdx) => {
        const wordStart = charCounter;
        const chars = word.split('');
        charCounter += chars.length + (wordIdx < words.length - 1 ? 1 : 0);

        return (
          <span key={wordIdx} className="inline-block whitespace-nowrap">
            {chars.map((ch, charIdx) => {
              const idx = wordStart + charIdx;
              const start = idx / totalChars;
              const end = Math.min(1, (idx + 1) / totalChars);
              return (
                <AnimatedChar
                  key={charIdx}
                  char={ch}
                  range={[start, end]}
                  progress={scrollYProgress}
                />
              );
            })}
            {wordIdx < words.length - 1 && (
              <AnimatedChar
                char=" "
                range={[
                  (wordStart + chars.length) / totalChars,
                  Math.min(1, (wordStart + chars.length + 1) / totalChars),
                ]}
                progress={scrollYProgress}
              />
            )}
          </span>
        );
      })}
    </p>
  );
};
