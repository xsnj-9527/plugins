import { Pressable, ActivityIndicator, ViewStyle, StyleProp } from "react-native";
import { spacing, radius, useEditorialColors } from "@/theme";
import { ThemedText } from "./themed-text";

const sizes = {
  sm: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  md: { paddingVertical: 12, paddingHorizontal: spacing.lg },
} as const;

/** primary = terracotta block, quiet = ink outline, text = underlined link. No shadow, no glow. */
export function Button({
  variant = "primary",
  size = "md",
  title,
  loading,
  disabled,
  style,
  onPress,
}: {
  variant?: "primary" | "quiet" | "text";
  size?: keyof typeof sizes;
  title: string;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  const c = useEditorialColors();
  const fg = variant === "primary" ? c.onAccent : variant === "quiet" ? c.ink : c.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        {
          alignItems: "center",
          alignSelf: "flex-start",
          borderRadius: radius.sm,
          borderCurve: "continuous",
          opacity: disabled ? 0.4 : 1,
          ...(variant === "text" ? { paddingVertical: spacing.xs } : sizes[size]),
          backgroundColor:
            variant === "primary" ? (pressed ? c.ink : c.accent) : pressed && variant === "quiet" ? c.paperRaised : "transparent",
          borderWidth: variant === "quiet" ? 1 : 0,
          borderColor: c.ink,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <ThemedText
          variant="headline"
          style={{ color: fg, textDecorationLine: variant === "text" ? "underline" : "none" }}
        >
          {title}
        </ThemedText>
      )}
    </Pressable>
  );
}
