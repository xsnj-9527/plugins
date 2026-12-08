// Named text styles on the Apple text-style ramp, set in serif with big contrast.
// Colors live in ThemedText so they can follow dark mode on every platform.
import { TextStyle } from "react-native";
import { fontFamily } from "./fonts";

export const type = {
  display: { fontFamily: fontFamily.display, fontSize: 44, lineHeight: 48, letterSpacing: -0.4 },
  largeTitle: { fontFamily: fontFamily.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.3 },
  title: { fontFamily: fontFamily.display, fontSize: 22, lineHeight: 28 },
  headline: { fontFamily: fontFamily.displayMedium, fontSize: 17, lineHeight: 24 },
  body: { fontFamily: fontFamily.body, fontSize: 17, lineHeight: 28 },
  subhead: { fontFamily: fontFamily.body, fontSize: 15, lineHeight: 24 },
  quote: { fontFamily: fontFamily.displayItalic, fontSize: 24, lineHeight: 32 },
  numeral: { fontFamily: fontFamily.display, fontSize: 48, lineHeight: 52 },
  overline: { fontFamily: fontFamily.display, fontSize: 12, lineHeight: 16, letterSpacing: 2.4, textTransform: "uppercase" },
  caption: { fontFamily: fontFamily.body, fontSize: 13, lineHeight: 18 },
} as const satisfies Record<string, TextStyle>;

/** Which color token each style uses by default. */
export const typeColor = {
  display: "ink",
  largeTitle: "ink",
  title: "ink",
  headline: "ink",
  body: "ink",
  subhead: "inkSoft",
  quote: "ink",
  numeral: "accentLarge",
  overline: "accent",
  caption: "inkSoft",
} as const;

/** CJK text swaps to the Chinese serif while keeping size and rhythm. */
export const cjkFamily: Partial<Record<keyof typeof type, string>> = {
  display: fontFamily.cjk,
  largeTitle: fontFamily.cjk,
  title: fontFamily.cjk,
  headline: fontFamily.cjkMedium,
  body: fontFamily.cjk,
  subhead: fontFamily.cjk,
  quote: fontFamily.cjk,
  caption: fontFamily.cjk,
  overline: fontFamily.cjk,
  numeral: fontFamily.cjk,
};
