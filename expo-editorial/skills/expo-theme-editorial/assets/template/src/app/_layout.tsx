import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { useEditorialFonts, useEditorialColors, fontFamily } from "@/theme";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded] = useEditorialFonts();
  const c = useEditorialColors();
  useEffect(() => {
    if (loaded) SplashScreen.hideAsync();
  }, [loaded]);
  if (!loaded) return null;
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.paper },
        headerTintColor: c.ink,
        headerShadowVisible: false,
        // Header titles are plain strings, so pick the family for the app's language here:
        // fontFamily.display for Latin titles, fontFamily.cjk for Chinese ones.
        headerTitleStyle: { fontFamily: fontFamily.cjk },
        headerLargeTitleStyle: { fontFamily: fontFamily.cjk },
        contentStyle: { backgroundColor: c.paper },
      }}
    />
  );
}
