// 4-point grid. Editorial rhythm: row gap < group gap < section gap, with generous sections.
export const spacing = {
  xs: 4,
  sm: 8,
  md: 16, // screen edge padding
  lg: 24,
  xl: 32,
  xxl: 48,
  section: 72, // between editorial sections on a scrolling screen
} as const;
