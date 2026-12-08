import { ScrollView, ScrollViewProps } from "react-native";
import { spacing, useEditorialColors } from "@/theme";

/** Paper background, edge padding, safe areas handled by the native header / insets. */
export function Screen({ children, contentContainerStyle, ...props }: ScrollViewProps) {
  const c = useEditorialColors();
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ flex: 1, backgroundColor: c.paper }}
      contentContainerStyle={[{ padding: spacing.md, paddingBottom: spacing.section, gap: spacing.lg }, contentContainerStyle]}
      {...props}
    >
      {children}
    </ScrollView>
  );
}
