# expo-editorial

把 UI Studio 的「温暖编辑风」做成 Expo / React Native 主题包：米白纸底、炭黑字、赤陶强调、衬线字体（Fraunces + Newsreader + 思源宋体系 Noto Serif SC）、发丝线代替卡片，自带深色模式。

结构规则来自 Expo 官方插件 [expo/skills](https://github.com/expo/skills) 的 `expo-design-system`（MIT）。建议两者一起装：Expo 管怎么组织，本包管长什么样。

## 内容

```
skills/expo-theme-editorial/
  SKILL.md                     规则与交付检查
  assets/template/src/
    theme/                     colors / spacing / fonts / typography / radius / shadows / motion
    components/                ThemedText / Button / ListRow / Hairline / Screen
    app/                       可选演示：_layout.tsx（加载字体、原生 Stack）+ index.tsx
  examples/                    演示截图（web 导出）
```

## 用法

```bash
npx expo install @expo-google-fonts/fraunces @expo-google-fonts/newsreader @expo-google-fonts/noto-serif-sc expo-font expo-splash-screen
# 把 template/src 下的 theme/ 与 components/ 拷进项目 src/
```

字体按字重从子路径导入，只打包用到的 7 个字体文件（v0.1.1）。

在 Expo SDK 58（create-expo-app 默认模板）上验证：`tsc --noEmit` 通过，`expo export -p web` 成功。原生真机未实测。

兼容 Claude Code 与 Antigravity。
