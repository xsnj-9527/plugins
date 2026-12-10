---
name: poster-taste
description: Use when the user wants an illustration, poster, cover image, hero visual, or single editorial image generated in their established taste — applying a saved style card (cosmos-poster-taste first, magazine-editorial second), generating from its prompt skeleton, checking against its acceptance list, and writing deviations back to the card. Not for website/page design (design-styles / ui-studio) and not for learning a new style from reference material (style-mimic).
---

# 品味海报生成（poster-taste）

用已经学好的品味出单张图：插图、海报、封面、主视觉。风格不在提示词里现编，全部来自 `styles/` 下的风格卡——卡里是可测参数（配色统计、构图规律支持率、禁止项），不是形容词。

与相邻 skill 的分工：
- **style-mimic** 负责"学新风格"：拿到新参考素材，分析出新卡。
- **poster-taste（本 skill）** 负责"用已学好的品味出图"：选卡 → 生成 → 验收 → 偏差写回。
- **design-styles / ui-studio** 负责网站整页设计（版式、动效、组件），不是单张图；不要把网站风格混进海报生成。

## Never

- Never 红+蓝对撞配色（用户 2026-12-10 明确判"太土"），Never 规则几何母题（正圆、对称波浪等，用户判"太死板"）；优先有机曲线、标本式构图、低饱和暖中性+单点缀色。
- Never 抄参考图的主体、意象或构图；风格卡只提供画法参数，主体永远是用户要的那个。
- Never 打包或分发参考图；卡片是参数与范例，参考图是临时输入（用户原则，style-mimic 同款）。
- Never 把网站设计风格（design-styles 的 12 种）套到单张海报上，反之亦然。
- Never 在没读卡的情况下凭印象写风格提示词；先读选中的卡全文再生成。
- Never 多色高饱和、蓝紫渐变、玻璃拟态、塑料光泽、摆拍人物、图库感（两张卡共同禁止项）。

## 风格卡（styles/）

| 卡 | 来源 | 适用 | 优先级 |
|---|---|---|---|
| `styles/cosmos-poster-taste.md` | 用户亲自在 Cosmos 收藏的 24 张插画海报（下载成功 22 张）提炼 | 海报式主视觉、封面、平面插画：世纪中期现代主义/瑞士海报+独立印刷 zine，纸底+墨色+2–4 色平涂、留白、印刷颗粒 | **默认首选** |
| `styles/magazine-editorial.md` | 50 张杂志级大图样本统计（Cosmos/Are.na/50 Watts） | 摄影感主视觉、人物肖像、编辑大图：单一光源、明暗两极、单色高饱和 | 用户要摄影感/人物/大图叙事时 |

用户没指定时默认 cosmos-poster-taste；用户说"杂志感/摄影感/大图"时用 magazine-editorial；拿不准就问一句，不要两张卡混着用。

## 流程

1. **选卡**：按上表选一张，读全文（不变量、禁止项、prompt 骨架、验收清单、已知坑）。
2. **套骨架生成**：用卡里的 prompt 骨架，把用户主体填进去；骨架里的禁止项一条不删。注意已知坑里的修正（如 cosmos 卡：补「不要文字」「母题占画面 60% 以上、纯平涂无渐变」；magazine 卡：补「无边框满幅出血、不要额外人物」）。
3. **对照验收**：逐项过卡里的验收清单；不过就只改该项重生成，最多 3 轮。3 轮仍不过，如实告诉用户哪项没过，不要硬交。
4. **偏差写回**：生成结果与卡的偏差、用户的好恶反馈，写回对应卡的「已知坑」（注明日期）。用户说喜欢/不喜欢是最高优先级信号，直接记成规则。
5. **交付**：图 + 一句话说明用了哪张卡；用户反馈后更新卡并确认。

## 输出契约

- 交付物：生成的图（文件路径）+ 所用风格卡名 + 验收结论（全过 / 哪项偏差）。
- 只交付给用户本人；不擅自发布、上传或分享。
- 新参考素材出现时不在本 skill 里学，转 style-mimic 出新卡后再回来用。
