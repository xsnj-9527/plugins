// Warm Editorial palette for Expo. Static-safe: plain hex pairs wrapped per platform,
// so token files can import them at module scope. Light = cream paper, dark = warm charcoal.
import { Platform, DynamicColorIOS, useColorScheme } from "react-native";

const palette = {
  light: {
    paper: "#F4EFE6",
    paperRaised: "#FAF7F1",
    ink: "#1F1E1C",
    inkSoft: "#5C5A55",
    rule: "#D9D2C5",
    accent: "#9E4428", // terracotta-deep: small text, buttons (>= 4.5:1 on paper)
    accentLarge: "#C96442", // terracotta: numerals, large marks only
    onAccent: "#FAF7F1",
    olive: "#7A7D4E",
    ochre: "#D4A24C",
  },
  dark: {
    paper: "#1C1B19",
    paperRaised: "#252320",
    ink: "#EDE6D8",
    inkSoft: "#A9A294",
    rule: "#3A3732",
    accent: "#D98260",
    accentLarge: "#C96442",
    onAccent: "#1C1B19",
    olive: "#9EA06C",
    ochre: "#D4A24C",
  },
} as const;

export type ColorToken = keyof typeof palette.light;

function pair(token: ColorToken): string {
  const light = palette.light[token];
  const dark = palette.dark[token];
  if (Platform.OS === "ios") {
    // Resolves on-device and follows the system appearance, so it stays static-safe.
    return DynamicColorIOS({ light, dark }) as unknown as string;
  }
  return light; // Android / web: use useEditorialColors() where dark mode matters.
}

/** Static tokens (iOS adapts automatically; other platforms are the light values). */
export const colors = Object.fromEntries(
  (Object.keys(palette.light) as ColorToken[]).map((k) => [k, pair(k)]),
) as Record<ColorToken, string>;

/** Hook-only: exact light/dark values for the current scheme on every platform. */
export function useEditorialColors() {
  const scheme = useColorScheme();
  return palette[scheme === "dark" ? "dark" : "light"];
}

export { palette };
