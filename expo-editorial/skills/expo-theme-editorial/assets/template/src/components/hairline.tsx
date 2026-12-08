import { StyleSheet, View, ViewStyle, StyleProp } from "react-native";
import { useEditorialColors } from "@/theme";

/** Editorial divider. Use between groups instead of boxing them in cards. */
export function Hairline({ style }: { style?: StyleProp<ViewStyle> }) {
  const c = useEditorialColors();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: c.rule }, style]} />;
}
