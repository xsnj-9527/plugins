import type React from "react";
import { Text, TextProps } from "react-native";
import { type, typeColor, cjkFamily, useEditorialColors } from "@/theme";

const CJK = /[\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/;

function textOf(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  return "";
}

/** The only place screens get type from. `cjk` is auto-detected from string children. */
export function ThemedText({
  variant = "body",
  tone,
  cjk,
  style,
  children,
  ...props
}: TextProps & {
  variant?: keyof typeof type;
  tone?: "ink" | "inkSoft" | "accent" | "accentLarge" | "onAccent";
  cjk?: boolean;
}) {
  const c = useEditorialColors();
  const isCjk = cjk ?? CJK.test(textOf(children));
  const family = isCjk ? cjkFamily[variant] : undefined;
  return (
    <Text
      style={[type[variant], { color: c[tone ?? typeColor[variant]] }, family ? { fontFamily: family } : null, style]}
      {...props}
    >
      {children}
    </Text>
  );
}
