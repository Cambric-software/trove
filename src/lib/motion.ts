"use client";

import { useReducedMotion } from "framer-motion";
import type { Variants } from "framer-motion";

/**
 * Shared animation variants that respect `prefers-reduced-motion`.
 *
 * When reduced motion is active, all animations return instant/no-op variants.
 *
 * Usage:
 *   const variants = useMotionVariants();
 *   <motion.div variants={variants.fade} initial="hidden" animate="visible" />
 */

export interface MotionVariants {
  fade: Variants;
  slideUp: Variants;
  scale: Variants;
  staggerContainer: Variants;
}

/** Instant variants for users who prefer reduced motion */
const instantVariants: MotionVariants = {
  fade: {
    hidden: { opacity: 1 },
    visible: { opacity: 1 },
    exit: { opacity: 1 },
  },
  slideUp: {
    hidden: { opacity: 1, y: 0 },
    visible: { opacity: 1, y: 0 },
    exit: { opacity: 1, y: 0 },
  },
  scale: {
    hidden: { opacity: 1, scale: 1 },
    visible: { opacity: 1, scale: 1 },
    exit: { opacity: 1, scale: 1 },
  },
  staggerContainer: {
    hidden: {},
    visible: {},
  },
};

/** Animated variants for users without reduced-motion preference */
const animatedVariants: MotionVariants = {
  fade: {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { duration: 0.3, ease: "easeOut" },
    },
    exit: {
      opacity: 0,
      transition: { duration: 0.2, ease: "easeIn" },
    },
  },
  slideUp: {
    hidden: { opacity: 0, y: 16 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.35, ease: [0.4, 0, 0.2, 1] },
    },
    exit: {
      opacity: 0,
      y: 8,
      transition: { duration: 0.2, ease: "easeIn" },
    },
  },
  scale: {
    hidden: { opacity: 0, scale: 0.95 },
    visible: {
      opacity: 1,
      scale: 1,
      transition: { duration: 0.3, ease: [0.4, 0, 0.2, 1] },
    },
    exit: {
      opacity: 0,
      scale: 0.95,
      transition: { duration: 0.2, ease: "easeIn" },
    },
  },
  staggerContainer: {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: 0.07,
        delayChildren: 0.1,
      },
    },
  },
};

/**
 * Returns animation variants based on the user's reduced-motion preference.
 * Must be called in a client component (uses a React hook).
 */
export function useMotionVariants(): MotionVariants {
  const shouldReduceMotion = useReducedMotion();
  return shouldReduceMotion ? instantVariants : animatedVariants;
}

/**
 * Static variants for use outside components (e.g. in constants files).
 * These don't react to the user's preference; use `useMotionVariants` in
 * components instead.
 */
export const motionVariants = animatedVariants;
export const reducedMotionVariants = instantVariants;
