import React, { useMemo } from 'react';
import { motion } from 'motion/react';

type SupportedTag = 'div' | 'section' | 'nav' | 'header' | 'h1' | 'h2' | 'p' | 'span';

interface FadeInProps {
  children: React.ReactNode;
  as?: SupportedTag;
  delay?: number;
  duration?: number;
  x?: number;
  y?: number;
  className?: string;
  style?: React.CSSProperties;
}

export const FadeIn: React.FC<FadeInProps> = ({
  children,
  as = 'div',
  delay = 0,
  duration = 0.7,
  x = 0,
  y = 30,
  className,
  style,
}) => {
  const MotionTag = useMemo(() => motion.create(as), [as]);

  return (
    <MotionTag
      initial={{ opacity: 0, x, y }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true, margin: '50px', amount: 0 }}
      transition={{
        duration,
        delay,
        ease: [0.25, 0.1, 0.25, 1],
      }}
      className={className}
      style={style}
    >
      {children}
    </MotionTag>
  );
};
