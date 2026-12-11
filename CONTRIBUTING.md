# 新增插件约定

这个仓库是平铺的 monorepo：一个子目录一个独立项目，分类只写在根 [README](./README.md) 的索引里，**路径不编码分类**——不要建 `design/`、`dsh/` 这类分类目录，也不要为了整齐给已有目录改名，安装命令和外部链接会全断。

形态不止一种，也不必硬掰成一种：双清单 skill 插件（Antigravity + Claude Code）、DSH 插件、MCP server、策略+脚本包都可以进。下面的骨架针对最常见的双清单 skill 插件；其他形态至少守住「README + LICENSE + 根索引登记」三条。

## 双清单插件的目录骨架

```
<plugin-name>/                  # kebab-case；后缀传达形态（-style / -studio / -skills / -mcp），是信息不是噪音
  .claude-plugin/plugin.json
  .antigravity-plugin/plugin.json
  README.md                     # 是什么、装法、用法、局限；插件名 ≠ skill 名时第一段就写明
  LICENSE                       # MIT 全文。清单里写 "license": "MIT" 不算数，文件要真的在
  CHANGELOG.md                  # 可选，发到 1.0 或开始有人用之后再补也不迟
  skills/
    <skill-name>/SKILL.md       # frontmatter 至少 name + description，缺一个整个 skill 会被静默忽略
```

skill 按「动词」分（学 / 画 / 查 / 同步），数据（风格卡、词表、案例）放普通文件，**不要一张卡一个 skill**——触发描述会互相打架。多个 skills 共用的数据放插件根（如 taste-atlas 的 `library/`），不要塞进某个 skill 内部让别人跨目录引用。

## 清单字段

两个 `plugin.json` 都写格式化多行 JSON（不要单行压缩），版本号两边一致。

Claude Code（`.claude-plugin/plugin.json`）：

```json
{
  "name": "<plugin-name>",
  "description": "One or two English sentences: what it does and what it contains.",
  "version": "0.1.0",
  "author": { "name": "Zheng" }
}
```

Antigravity（`.antigravity-plugin/plugin.json`），字段一个都别省：

```json
{
  "$schema": "https://antigravity.google/schemas/v1/plugin.json",
  "name": "<plugin-name>",
  "displayName": "中文或品牌显示名",
  "version": "0.1.0",
  "description": "中文说明：解决什么、包含什么、边界在哪。",
  "suggestedPrompts": [
    "一条用户真的会说出口的中文指令",
    "再来两三条，覆盖主要用法"
  ],
  "author": { "name": "Zheng" },
  "license": "MIT",
  "keywords": ["kebab-case", "english", "tags"]
}
```

语言约定（照 poster-taste 的既有做法写成规矩）：**Claude 清单 description 用英文，Antigravity 清单用中文 displayName + 中文 description + 中文 suggestedPrompts**。已有插件没完全对齐的不必回头大改，新插件按这个来。

## 提交前检查

1. 两个 `plugin.json` 能被 JSON 解析，`name` 与目录名一致，`version` 两边相同且与 README 里写的版本相同。
2. `LICENSE` 文件在；涉及第三方风格、官方模板的，README 里写清来源与对方许可（如 luoxiaohei-style、expo-editorial 的写法）。
3. 每个 `SKILL.md` 的 frontmatter 有 `name`（kebab-case、与文件夹同名）和 `description`（写清触发条件和不触发的边界）。
4. 根 README 索引里登记：放进对应分类，写平台、版本、安装一句；插件名 ≠ skill 名的注明。**加了目录没改索引 = 没发布**（poster-taste 上次就是这么漏的）。
5. README 里的相对链接逐个点得开；引用仓库外的东西（本地 skill、旧仓库）要么给全 URL，要么说明它不在本仓库。
6. 参考原图、收藏账本、密钥、`.env` 不进仓库：参考图放 `local-references/`（根 .gitignore 已挡），插件自己的私有路径在插件目录内加 `.gitignore`。公开的是提炼后的方法与参数，不是素材本身。
7. 装一次验一次：`agy plugin validate ./<plugin-name>` 或 `claude --plugin-dir ./<plugin-name>` 真的能触发，再写「兼容」二字；没实测的平台在 README 里如实标「未实测」。

## 版本与破坏性变更

- 新插件从 `0.1.0` 起；修文案/补字段升 patch，加 skill 或改行为升 minor。
- 改名、搬目录、删旧目录、改 skill 名都是破坏性动作：先留一版「已迁移」指针 README，确认没人再按旧路径装，再删。一次攒够理由再做，不要零敲碎打。
