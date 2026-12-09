// Serif families. Load them once in the root layout with useEditorialFonts().
// Static font files: weight is chosen by fontFamily name, never by fontWeight.
//
// Import each weight from its own subpath. Importing from the package root
// (`@expo-google-fonts/noto-serif-sc`) requires every weight's file, and Metro
// bundles all of them: for Noto Serif SC that is 8 weights x ~15 MB.
import { useFonts } from "expo-font";
import { Fraunces_400Regular } from "@expo-google-fonts/fraunces/400Regular";
import { Fraunces_500Medium } from "@expo-google-fonts/fraunces/500Medium";
import { Fraunces_400Regular_Italic } from "@expo-google-fonts/fraunces/400Regular_Italic";
import { Newsreader_400Regular } from "@expo-google-fonts/newsreader/400Regular";
import { Newsreader_400Regular_Italic } from "@expo-google-fonts/newsreader/400Regular_Italic";
import { NotoSerifSC_400Regular } from "@expo-google-fonts/noto-serif-sc/400Regular";
import { NotoSerifSC_500Medium } from "@expo-google-fonts/noto-serif-sc/500Medium";

export const fontFamily = {
  display: "Fraunces_400Regular",
  displayMedium: "Fraunces_500Medium",
  displayItalic: "Fraunces_400Regular_Italic",
  body: "Newsreader_400Regular",
  bodyItalic: "Newsreader_400Regular_Italic",
  // Chinese serif, ~15 MB per weight on native. With no Chinese copy, delete these
  // two, their imports and cjkFamily in typography.ts. To save more, map cjkMedium
  // to NotoSerifSC_400Regular and drop the 500 import (headlines lose a little weight).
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
