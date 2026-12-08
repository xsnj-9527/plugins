// Demo screen: one editorial "issue" — overline, display title, quote, numbered list, actions.
import { Stack } from "expo-router";
import { View } from "react-native";
import { Screen } from "@/components/screen";
import { ThemedText } from "@/components/themed-text";
import { Hairline } from "@/components/hairline";
import { ListRow } from "@/components/list-row";
import { Button } from "@/components/button";
import { spacing } from "@/theme";

export default function Index() {
  return (
    <Screen>
      <Stack.Screen options={{ title: "今日" }} />
      <View style={{ gap: spacing.sm, paddingTop: spacing.lg }}>
        <ThemedText variant="overline">Issue 12 · 冬</ThemedText>
        <ThemedText variant="display">慢一点，{"\n"}写下今天。</ThemedText>
      </View>
      <ThemedText variant="body" tone="inkSoft">三件小事，一句心情。</ThemedText>
      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <Button title="开始记录" />
        <Button title="翻看往期" variant="quiet" />
      </View>
      <Hairline style={{ marginTop: spacing.xl }} />
      <ThemedText variant="quote" style={{ textAlign: "center", paddingVertical: spacing.xl }}>
        “日子是一页一页翻过去的。”
      </ThemedText>
      <Hairline />
      <View>
        <ListRow index="01" title="晨间散步" detail="二十分钟，沿河。" />
        <ListRow index="02" title="读完一章" detail="《看不见的城市》" />
        <ListRow index="03" title="给妈妈打电话" detail="周末前。" last />
      </View>
      <Button title="全部计划" variant="text" />
    </Screen>
  );
}
