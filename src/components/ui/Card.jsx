import React from 'react';
import { motion } from 'framer-motion';

export function Card({ children, className = '', hover = false, padding = 'p-5', ...props }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: 'easeOut' }}
      whileHover={hover ? { y: -2, transition: { duration: 0.16 } } : undefined}
      className={`bg-white rounded-2xl border border-slate-100 shadow-soft ${padding} ${className}`}
      {...props}
    >
      {children}
    </motion.div>
  );
}
