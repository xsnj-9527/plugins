---
name: expo-theme-editorial
description: Warm editorial theme for Expo / React Native apps - cream paper, charcoal ink, terracotta accent, serif type (Fraunces, Newsreader, Noto Serif SC), hairlines instead of cards. Use when building or restyling an Expo app and the user wants UI Studio's editorial / warm / 杂志感 look on mobile. Works on top of Expo's official expo-design-system skill.
license: MIT
---

# Expo 主题：Editorial（温暖编辑风）

把 UI Studio 的 editorial 主题搬到 Expo App 上。**怎么组织**（token 放哪、组件契约、何时抽组件、审计）全部沿用 Expo 官方 `expo-design-system`；本技能只规定**长什么样**。两者冲突时：结构听 Expo，外观听本文件。

## 0. 先探测，再动手（同 expo-design-system）

1. 项目已有 NativeWind / Tamagui / Restyle / Unistyles 或 `theme.ts`：**不新建第二套**，把第 1–4 节的值映射进它原有的命名和格式。
2. `create-expo-app` 新项目：模板自带的 `src/constants/theme.ts`、`themed-text.tsx` 等若还没被业务用到，删掉，换成本包的 `src/theme/`，保证全项目只有一个主题入口。
3. 空项目：直接拷 `assets/template/src/` 下的 `theme/`、`components/`，`app/` 里的两个文件是可选演示。
4. 依赖：`npx expo install @expo-google-fonts/fraunces @expo-google-fonts/newsreader @expo-google-fonts/noto-serif-sc expo-font expo-splash-screen`。

## 1. 颜色（`theme/colors.ts`）

| token | 浅色 | 深色 | 用途 |
|---|---|---|---|
| paper | #F4EFE6 | #1C1B19 | 页面底 |
| paperRaised | #FAF7F1 | #252320 | 按下态、sheet |
| ink | #1F1E1C | #EDE6D8 | 正文、线条 |
| inkSoft | #5C5A55 | #A9A294 | 次要文字 |
| rule | #D9D2C5 | #3A3732 | 发丝线 |
| accent | #9E4428 | #D98260 | 小字强调、主按钮 |
| accentLarge | #C96442 | #C96442 | 大号数字、大块标记 |
| olive / ochre | #7A7D4E / #D4A24C | — | 每屏最多一次 |

- 组件里用 `useEditorialColors()`（随系统深浅色）；静态样式文件用 `colors`（iOS 走 `DynamicColorIOS` 自动适配）。
- 强调色面积 < 10%。不用系统蓝做主色；不要紫、霓虹、渐变、毛玻璃。
- 这是品牌色方案，**有意不用**平台语义色做底色；系统控件（Switch、DatePicker、原生 Tab）保持原生，不强行染色。

## 2. 字体（`theme/fonts.ts` + `theme/typography.ts`）

- 标题 Fraunces，正文 Newsreader，中文 Noto Serif SC；静态字体文件，**用 fontFamily 选字重，不写 fontWeight**。
- 根布局 `useEditorialFonts()` 加载完再隐藏启动屏。
- 文字只经 `ThemedText` 出：`variant` = display / largeTitle / title / headline / body / subhead / quote / numeral / overline / caption；中文自动切宋体。
- 层级靠大反差：display 44、body 17、overline 12 全大写字距 2.4。不要 700 粗黑标题，不要无衬线标题。
- **按字重从子路径导入**（`@expo-google-fonts/noto-serif-sc/400Regular`），不要从包根导入：包根会把 8 个字重（每个约 15 MB）全部打进 App。
- 中文宋体每个字重约 15 MB：App 没中文就把 `cjk` 两项删掉；想再省就让 `cjkMedium` 也用 400。
- 保留 Dynamic Type：不关 `allowFontScaling`，行高写在 token 里，容器用 padding/minHeight 让行能长高。
- 这属于 expo 反模式 #6「Inter Everywhere」的**合理例外**（用户指定品牌字体），交付前在真机最大字号下看一遍可读性。

## 3. 版式

- 圆角 2–4（`radius.sm/md`），不用 16+ 大圆角；`borderCurve: "continuous"`。
- 不画卡片：分组用 `Hairline` 发丝线 + 留白（正好避开 expo 反模式 #7、#8、#9）。
- 间距 4 点网格；行距 < 组距 < 段距（`spacing.section = 72`），避免「16-Everything」。
- 每屏 = 一个 overline + 一个大标题 + 至多一句话；列表用 `ListRow`（编号 01 02 03 赤陶色）。少字多白。
- 标题栏用原生 Stack header（纸色底、无阴影、Fraunces），不要 `headerShown:false` 自己画。

## 4. 组件（`components/`）

| 组件 | 要点 |
|---|---|
| `ThemedText` | 唯一文字出口；`tone` 只在需要时覆盖颜色 |
| `Button` | primary 赤陶块 / quiet 炭黑描边 / text 下划线；按下变深，不缩放、不发光 |
| `ListRow` | 编号 + 标题 + 一行；按下底色变 paperRaised |
| `Hairline` | `StyleSheet.hairlineWidth` + rule 色 |
| `Screen` | 纸色 ScrollView，`contentInsetAdjustmentBehavior="automatic"` |

契约（variant / size / state / style 最后合并 / 无障碍）完全按 expo-design-system 的 component contract。

## 5. 动效

- 只有淡入和 ≤14px 上浮，无弹簧回弹；`motion.reveal = 900` 只用于首次出现的编辑式画面，常规页面直接出现（避开「The Grand Entrance」）。
- 尊重系统「减少动态效果」。

## 6. 插画

沿用 UI Studio editorial：几何构成 / 极简涂鸦 / 厚涂油画，赤陶·橄榄·赭黄·炭黑，米白底。用 `expo-image` 放，背景透明或纸色，不加阴影边框。

## 7. 交付检查

- [ ] 全项目只有一个主题入口；screens 里没有 hex、裸 fontSize。
- [ ] 标题与正文都是衬线，中文是宋体；没有 fontWeight 配静态字体。
- [ ] 字体全部按字重子路径导入：`grep -rn "@expo-google-fonts/[a-z-]*\"" src` 无结果。
- [ ] 没有卡片阴影、大圆角、紫色、渐变 hero、emoji 图标。
- [ ] 深色模式切换后颜色正确（Android / web 也看）。
- [ ] 最大系统字号下不截断；按钮有按下反馈和无障碍 label。
- [ ] 跑一遍 expo-design-system 的 `references/audit.md` 与 `native-slop.md` grep。
