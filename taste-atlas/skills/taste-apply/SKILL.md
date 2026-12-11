---
name: taste-apply
description: Use when the user wants a taste-atlas style card applied to a surface that is not a single image — a website, web or mobile UI, app, slide deck, or document theme "in the style of" a creator, form, or taste cluster. Produces only a design brief (token draft, type/line/texture/motion vocabulary, prohibitions, imagery card references) and hands execution to a UI system such as ui-studio, agent-desk, or expo-editorial. Not for generating the image itself (poster-taste) and not for building whole pages or component systems.
---

# 品味应用桥（taste-apply）

图谱是品味层，UI 系统是执行层，两者之间只有一个接口：**设计简报**。
本 skill 把一张风格卡翻译成执行层能直接用的简报，然后交出去——
自己不写整页、不发明组件系统。单一风格同时出图和做网页是有先例的
（luoxiaohei-style 的生图提示词 + web-theme 就是「卡 + 简报」长什么样），
本 skill 把那个做法变成图谱的通用通道。

## Never

- Never 自己写整页网站/App 或组件系统；产出到简报为止，执行归 ui-studio /
  agent-desk / expo-editorial 等 UI 系统（装了哪个用哪个，没装就把简报交给用户指定的执行方）。
- Never 把卡的参数原样复制当简报。翻译必须过「表面约束」这一关：油画厚涂上不能直接压正文
  （笔触会吃掉文字）、海报的 2–4 色到了 UI 要分出底/面/墨/点缀/状态色、
  印刷颗粒到了屏幕要定强度和用法（背景纹理还是图片处理）。
- Never 一份简报混两张主卡。同一产品可以分工（克制卡做界面、浓烈卡做 hero 图），
  但简报里必须写清哪张卡管哪个表面，界面本身只有一张主卡。
- Never 发明卡里没有的风格要素来「补全」系统；卡没覆盖的（如动效、图标），
  简报里标「卡未覆盖，执行层按其系统默认 + 本简报禁止项」，不许现编成品味。
- Never 丢掉卡的禁止项；禁止项逐条翻译成执行层语言（「无数码渐变」→「不用渐变背景/
  渐变按钮，阴影用平涂偏移不用模糊」这类），一条不少。
- Never 用 draft 卡或 examples/ 范例卡出正式简报（用户明说试测除外，并标注）。

## 流程

1. **定卡与表面**：卡 id（拿不准先转 taste-atlas 选）+ 目标表面（网站整页 / 桌面应用 /
   移动端 / 演示稿）+ 执行系统。读卡全文与相关实体页。
2. **翻译成简报**，固定六节：
   - **来源**：卡 id、kind、双轴、取证强度；本简报管哪些表面、哪张卡管配图。
   - **色彩 tokens 草案**：从卡的脚本采样色派生——底 / 面 / 墨（正文）/ 次级文字 /
     点缀（卡的点缀色或点火色）/ 线与边框，每色给 hex + 出处（卡内哪一色、怎么派生的）。
     正文对比度不够的色只许做装饰，明说。
   - **字体与排版词汇**：卡有排版信号就用（海报卡的字体即图像、大字排版、网格分格）；
     没有就给气质约束（衬线/无衬线、字重跨度、留白密度）并标「推断」。
   - **线条 / 形状 / 质感**：边框粗细与颜色、圆角逻辑、阴影规则（平涂偏移还是无阴影）、
     纹理用法与强度、图片处理（颗粒、出血、裁切）。
   - **动效词汇**：卡有动效参数就翻译成时长/缓动；静态卡只给气质约束
     （克制极 = 慢、少、淡入；浓烈极不等于界面乱动——动的是图，不是控件），标「推断」。
   - **禁止项 + 配图引用**：卡的禁止项逐条译成执行层语言；页面配图指定用哪张卡走
     poster-taste 生成，哪些位置不许压字、哪些位置必须留白给标题。
3. **交接**：简报存到用户项目里（或对话交付），一句话说明交给哪个执行系统、
   哪几节是推断。执行结果回来后，只验「简报被守住没有」（tokens/禁止项/配图分工），
   整页质量归执行系统自己的验收。
4. **写回**：翻译中发现的卡的缺口（某维度卡没参数）、用户对应用效果的好恶，
   写回卡的「已知坑」（注明日期与表面）；跑 `python3 ../../scripts/build_index.py`。

## 输出契约

- 交付物：一份六节设计简报（文件路径或正文）+ 来源卡 id + 推断节清单 + 建议执行系统。
- 不交付页面代码；用户要连页面一起做时，简报先行，再由执行系统接手，两步分开汇报。
