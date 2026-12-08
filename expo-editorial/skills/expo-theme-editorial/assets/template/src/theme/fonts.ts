// Serif families. Load them once in the root layout with useEditorialFonts().
// Static font files: weight is chosen by fontFamily name, never by fontWeight.
import {
  useFonts,
  Fraunces_400Regular,
  Fraunces_500Medium,
  Fraunces_400Regular_Italic,
} from "@expo-google-fonts/fraunces";
import { Newsreader_400Regular, Newsreader_400Regular_Italic } from "@expo-google-fonts/newsreader";
import { NotoSerifSC_400Regular, NotoSerifSC_500Medium } from "@expo-google-fonts/noto-serif-sc";

export const fontFamily = {
  display: "Fraunces_400Regular",
  displayMedium: "Fraunces_500Medium",
  displayItalic: "Fraunces_400Regular_Italic",
  body: "Newsreader_400Regular",
  bodyItalic: "Newsreader_400Regular_Italic",
  // Chinese serif. Each weight is several MB on native; drop these two (and use the
  // system font for CJK) if the app has no Chinese copy.
  cjk: "NotoSerifSC_400Regular",
  cjkMedium: "NotoSerifSC_500Medium",
} as const;

export function useEditorialFonts() {
  return useFonts({
    Fraunces_400Regular,
    Fraunces_500Medium,
    Fraunces_400Regular_Italic,
    Newsreader_400Regular,
    Newsreader_400Regular_Italic,
    NotoSerifSC_400Regular,
    NotoSerifSC_500Medium,
  });
}
