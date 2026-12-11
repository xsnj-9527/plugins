---
name: poster-taste
description: Use when the user wants an illustration, poster, cover image, hero visual, avatar, or single editorial image generated in their established taste — applying an active style card from the taste-atlas library (cosmos-poster-taste by default, magazine-editorial for photographic/editorial work, van-gogh-post-impressionism for the expressive pole), generating from its prompt skeleton, checking against its acceptance list, and writing deviations back to the card. Not for website/page design (taste-apply produces the brief, a UI system executes it), not for learning a new style from reference material (style-mimic), and not for browsing or comparing the atlas (taste-atlas).
---

# 品味出图（poster-taste）

用已经学好的品味出单张图：插图、海报、封面、主视觉、头像。风格不在提示词里现编，
全部来自 `../../library/cards/` 的风格卡——卡里是可测参数（配色统计、构图规律支持率、
禁止项），不是形容词。名字里的 poster 是历史（它从海报卡长出来），职能是「用卡出图」。

与相邻 skill 的分工：
- **taste-atlas** 负责查图谱、拿不准时选卡；**style-mimic** 负责"学新风格"，拿到新参考素材分析出新卡。
- **poster-taste（本 skill）** 负责"用已学好的品味出图"：选卡 → 生成 → 验收 → 偏差写回。
- **taste-apply** 把风格译成网站/UI 设计简报，整页执行归 UI 系统（ui-studio 等），不是单张图。

## Never

- Never 在海报/克制极用红+蓝对撞配色（用户 2026-12-10 明确判"太土"），Never 规则几何母题（正圆、对称波浪等，用户判"太死板"）；优先有机曲线、标本式构图、低饱和暖中性+单点缀色。油画卡按卡内「统治色域+互补色点火」走，不拿海报禁令套油画，反之亦然。
- Never 抄参考图的主体、意象或构图；风格卡只提供画法参数，主体永远是用户要的那个。
- Never 打包或分发参考图；卡片是参数与范例，参考图是本地私有档案里的临时输入（用户原则，style-mimic 同款）。
- Never 把网站设计风格套到单张海报上，反之亦然。
- Never 在没读卡的情况下凭印象写风格提示词；先读选中的卡全文再生成。
- Never 用 `status` 不是 `active` 的卡正式出图（draft 卡只能应用户要求试测，并明说未验收）；
  Never 用 `../../library/examples/` 的范例卡出图。
- Never 一张图混两张主卡，尤其不混两极（克制海报 × 浓烈厚涂混出来两边好处都丢）。
  唯一允许的叠加：创作者卡 + 形式卡，冲突时创作者卡优先并记录冲突。
- Never 多色高饱和堆砌、蓝紫渐变、玻璃拟态、塑料光泽、摆拍人物、图库感（各卡共同禁止项，具体以所选卡为准）。

## 风格卡（../../library/cards/，以 INDEX.md 为准）

下表是建图谱时的三张种子卡；卡变多以后先读 `../../library/INDEX.md`，
不要只认这张表。

| 卡 | kind / 双轴 | 适用 | 优先级 |
|---|---|---|---|
| `cosmos-poster-taste` | taste-cluster · 丝网海报/编辑插画 | 海报式主视觉、封面、平面插画：世纪中期现代主义/瑞士海报+独立印刷 zine，纸底+墨色+2–4 色平涂、留白、印刷颗粒（克制极） | **默认首选** |
| `magazine-editorial` | form · 摄影/编辑插画 | 摄影感主视觉、人物肖像、编辑大图：单一光源、明暗两极、单色高饱和 | 用户要摄影感/人物/大图叙事时 |
| `van-gogh-post-impressionism` | creator · 梵高 × 油画 | 情绪浓烈的插图、夜景与自然、需要「手画的体温」的 hero：厚涂笔触全覆盖、统治色域+互补点火、零留白（浓烈极） | 用户点名梵高/厚涂，或要「感受」而非「读」的表面时 |

选卡原则：要「读」的东西用 Cosmos，要「感受」的东西用梵高，摄影叙事用 magazine。
用户没指定时默认 cosmos-poster-taste；拿不准就问一句或转 taste-atlas 给候选，不要混卡。

## 流程

1. **选卡**：读 `../../library/INDEX.md` 确认 active 卡，按上表/原则选一张主卡
   （可叠一张形式卡），读全文（不变量、禁止项、prompt 骨架、验收清单、已知坑）。
2. **套骨架生成**：用卡里的 prompt 骨架，把用户主体填进去；骨架里的禁止项一条不删。注意已知坑里的修正（如 cosmos 卡：补「不要文字」「母题占画面 60% 以上、纯平涂无渐变」；magazine 卡：补「无边框满幅出血、不要额外人物」；梵高卡：先定统治色域再定点火色，主体全新、不滑向名画复刻、不签名）。
3. **对照验收**：逐项过卡里的验收清单；不过就只改该项重生成，最多 3 轮。3 轮仍不过，如实告诉用户哪项没过，不要硬交。
4. **偏差写回**：生成结果与卡的偏差、用户的好恶反馈，写回对应卡的「已知坑」（注明日期），并更新 frontmatter `updated`；改完跑 `python3 ../../scripts/build_index.py`。用户说喜欢/不喜欢是最高优先级信号，直接记成规则。
5. **交付**：图 + 一句话说明用了哪张卡；用户反馈后更新卡并确认。

## 输出契约

- 交付物：生成的图（文件路径）+ 所用风格卡 id + 验收结论（全过 / 哪项偏差）。
- 只交付给用户本人；不擅自发布、上传或分享。
- 新参考素材出现时不在本 skill 里学，转 style-mimic 出新卡后再回来用。
