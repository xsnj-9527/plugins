// Quiet motion: fades and short rises, never bounce.
export const motion = {
  fast: 150, // press feedback
  base: 250, // enter / exit
  slow: 400, // sheets, screens
  reveal: 900, // first-time editorial reveal only
} as const;
