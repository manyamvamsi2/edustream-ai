'use client';
import React from 'react';
import { motion } from 'motion/react';

type Variant = 'scale' | 'wiggle' | 'bounce' | 'spin' | 'pulse';

export function AnimatedIcon({ icon: Icon, className = 'w-4 h-4', variant = 'scale', active = false }: { icon: React.ComponentType<{ className?: string }>; className?: string; variant?: Variant; active?: boolean }) {
  const hoverAnim = variant === 'wiggle' ? { rotate: [0, -10, 10, -6, 0], scale: 1.1 } : variant === 'bounce' ? { y: [0, -3, 0], scale: 1.08 } : variant === 'spin' ? { rotate: 180, scale: 1.08 } : variant === 'pulse' ? { scale: [1, 1.18, 1] } : { scale: 1.15 };
  return (
    <motion.span className="inline-flex items-center justify-center shrink-0" whileHover={hoverAnim} whileTap={{ scale: 0.9 }} animate={active ? { scale: 1.08 } : { scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 20 }}>
      <Icon className={className} />
    </motion.span>
  );
}
