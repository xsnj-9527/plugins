import { Pressable, View } from "react-native";
import { spacing, useEditorialColors } from "@/theme";
import { ThemedText } from "./themed-text";
import { Hairline } from "./hairline";

/** A grouped-list row: optional numeral, title, one short line. Highlights on press, never scales. */
export function ListRow({
  index,
  title,
  detail,
  last,
  onPress,
}: {
  index?: string;
  title: string;
  detail?: string;
  last?: boolean;
  onPress?: () => void;
}) {
  const c = useEditorialColors();
  return (
    <View>
      <Pressable
        accessibilityRole={onPress ? "button" : undefined}
        onPress={onPress}
        style={({ pressed }) => ({
          flexDirection: "row",
          gap: spacing.md,
          paddingVertical: spacing.md,
          backgroundColor: pressed && onPress ? c.paperRaised : "transparent",
        })}
      >
        {index ? (
          <ThemedText variant="title" tone="accentLarge" style={{ width: 36 }}>
            {index}
          </ThemedText>
        ) : null}
        <View style={{ flex: 1, gap: spacing.xs }}>
          <ThemedText variant="headline">{title}</ThemedText>
          {detail ? <ThemedText variant="subhead">{detail}</ThemedText> : null}
        </View>
      </Pressable>
      {last ? null : <Hairline />}
    </View>
  );
}
