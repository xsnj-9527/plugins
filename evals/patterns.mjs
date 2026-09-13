/**
 * 中文 AI 味特征模式表（机器可读版）
 *
 * 这是 `reference/zh-ai-flavor-checklist.md` 的可执行版本。两者要同步改：
 * 清单里加一条特征，这里就要加一个 pattern，并补上对应的 eval case。
 *
 * 设计原则：
 * 1. 宁可漏报，不可误报。"人话"被标红比"AI 味"漏掉更伤——用户会因此不信任工具。
 * 2. 高频特征用正则；需要看上下文的（密度、连续数）用自定义 detector。
 * 3. 每条都有 `boundary` 字段说明边界，误报时按它调。
 */

/** @typedef {{ id: string, label: string, severity: 'high'|'medium'|'low', re: RegExp, advice: string, boundary: string }} RegexPattern */
/** @typedef {{ id: string, label: string, severity: 'high'|'medium'|'low', test: (text: string) => number, advice: string, boundary: string }} CustomPattern */

/**
 * 单条正则命中的模式。`severity` 决定它在评分里的权重。
 * @type {RegexPattern[]}
 */
export const REGEX_PATTERNS = [
  {
    id: 'duiju',
    label: '对举句式',
    severity: 'high',
    re: /不(?:是|仅|只|止)[^。！？；\n]{0,30}[，,][^。！？；\n]{0,12}而(?:是|且|更)|不仅[^。！？；\n]{0,30}(?:更|还|也)|与其说[^。！？；\n]{0,30}不如说|并非[^。！？；\n]{0,30}[，,]而(?:是|在)/,
    advice: '直接说后半句。前半句的否定通常不承载信息。',
    boundary: '前半句在做「排除读者正在相信的错误判断」时保留，例如「这不是性能问题，是正确性问题」。',
  },
  {
    id: 'forced-triads',
    label: '硬凑三点',
    severity: 'high',
    // 注意：必须允许跨句号。「首先，X。其次，Y。」是最常见的形态，
    // 早期版本写成 [^。\n] 会漏掉整整一类。用 [^\n] 限界，避免跨段匹配。
    re: /首先[^\n]{0,150}?其次|其次[^\n]{0,150}?(?:最后|第三)|(?:第一|其一)[，,、][^\n]{0,150}?(?:第二|其二)/,
    advice: '数一数内容真有几点。两点写两点，五点写五点，点数不整反而更像人写的。',
    boundary: '内容确实恰好三点时没问题。判断标准是「删掉一个还剩几个」。',
  },
  {
    id: 'summary-tics',
    label: '空洞总结',
    severity: 'high',
    re: /(?:综上所述|总而言之|总的来说|一言以蔽之|由此可见|综合(?:以上|上述)分析|综上)[，,]?/,
    advice: '结尾不重复正文。要结尾就加一个正文里没有的东西：数字、边界、下一步，或一句判断。',
    boundary: '学术论文、正式公文里「综上所述」是规范写法。看文体。',
  },
  {
    id: 'question-opener',
    label: '问题导入',
    severity: 'high',
    re: /在(?:当今|如今|这个)[^。\n]{0,15}(?:时代|背景下|大环境下|今天)|随着[^。\n]{0,20}的(?:快速|飞速|高速|不断|迅猛)发展|近年来[，,]随着/,
    advice: '整句删掉，直接从第一件具体的事说起。',
    boundary: '几乎没有边界。这条删了基本不会错。',
  },
  {
    id: 'translationese',
    label: '翻译腔',
    severity: 'high',
    re: /(?:值得注意的是|值得一提的是|需要注意的是|需要指出的是|不难发现|众所周知)|(?:进行了一?[次个]|做出了一?[个次])|一个[^。\n]{2,10}的存在|(?:使得|让)[^。\n]{0,20}成为可能|基于[^。\n]{0,15}的基础上|对于[^。\n]{0,15}而言/,
    advice: '直接删，从下一句开始。',
    boundary: '需要强调一个读者会踩坑的具体事实时，把「值得注意的是」换成「注意：」——保留提醒，换掉英文形状。',
  },
  {
    id: 'pseudo-precision',
    label: '伪精确（形容词后无数字）',
    severity: 'high',
    re: /(?:极大地|显著地|大幅度地|大幅提升|明显提升|全面提升|极大提升)(?![^。\n]{0,25}\d)/,
    advice: '给出数字。给不出数字说明没测过，把那半句删掉。',
    boundary: '引用别人结论且确实没数据时，写「据作者称显著提升」是可以的。关键是别冒充自己测过。',
  },
  {
    id: 'empty-adjectives',
    label: '万能形容词',
    severity: 'medium',
    re: /(?:强大|优雅|丝滑|无缝|极致|卓越|极佳|健壮|简洁明了|清晰明了)/,
    advice: '换成可验证的说法：具体数字、对比，或者具体后果。',
    boundary: '引言、宣传语、README 一句话简介里可以有情绪。技术描述段落里出现才是问题。',
  },
  {
    id: 'jargon',
    label: '企业黑话',
    severity: 'medium',
    re: /(?:赋能|抓手|颗粒度|顶层设计|组合拳|方法论沉淀|势能|心智|对齐一下)/,
    advice: '换成人话。判断标准：换成一个外行也懂的词，信息有没有损失。',
    boundary: '「链路」在可观测性领域、「闭环」在控制论里都是精确术语，不算黑话。',
  },
  {
    id: 'emoji-bullets',
    label: 'emoji 当项目符号',
    severity: 'medium',
    // 必须真的有列表标记，才叫「emoji 当项目符号」。
    // 早期版本把 [-*+] 写成可选，结果把 HTML 注释里的 `📮 邮箱`、
    // 以及 `#### 🔭 在做的东西` 这类标题装饰也标了出来——标题 emoji 是另一回事。
    re: /^[ \t]*[-*+][ \t]*[\u2705\u26A0\uD83D\uDE80\uD83D\uDCA1\uD83D\uDCCC\uD83C\uDFAF\uD83D\uDD25\u2728\u274C\u26A1]/m,
    advice: '删掉 emoji，用文字分优先级：必须／建议／可选。',
    boundary: '给非技术读者的说明、README 顶部的状态徽章，emoji 有视觉锚点功能。',
  },
  {
    id: 'empty-verbs',
    label: '空转动词',
    severity: 'medium',
    re: /(?:致力于|旨在|力图|力求|努力打造|倾力)/,
    advice: '删掉。它描述的是意图，不是事实。',
    boundary: '几乎无边界。',
  },
  {
    id: 'hollow-conclusion',
    label: '零信息结论句',
    severity: 'medium',
    // 中间允许插修饰语：「整体表现得到了全方位的提升」要能命中。
    re: /(?:整体表现|综合能力|在多个维度上|全方位)[^\n。]{0,15}(?:提升|增强|改善|优化)|(?:打下|奠定)了?[^\n。]{0,10}基础/,
    advice: '删掉。把「整体表现提升」换成具体指标和数字。',
    boundary: '能落到具体指标上的句子保留，例如「P99 从 800ms 降到 120ms」。',
  },
  {
    id: 'vague-hedge',
    label: '不敢下判断',
    severity: 'medium',
    re: /(?:视情况而定|因人而异|需要结合具体情况|根据实际情况(?:来)?(?:决定|判断)|具体(?:选型|方案)?可以?根据[^。\n]{0,15}决定)/,
    advice: '给出判据表：在什么条件下选什么。判据必须是读者自己能填的。',
    boundary: '真正的开放问题可以不下判断，但要写清「取决于什么」，不能拿这句话糊过去。',
  },
  {
    id: 'fake-causal',
    label: '可疑因果粘合剂',
    severity: 'low',
    re: /(?:因此|所以|从而|进而|进一步)[^。\n]{0,12}(?:提升了|改善了|增强了|降低了|提高了|促进了)/,
    advice: '问一句：这个因果是我观测到的，还是我推的？推的就换成「可能」或者断开。',
    boundary: '有对照数据支撑的因果保留。这一条是启发式，误报率较高，仅作提示。',
  },
]

/**
 * 需要看上下文的检测器：密度、连续条数、缺失项。
 * 返回命中数（0 表示没问题）。
 * @type {CustomPattern[]}
 */
export const CUSTOM_PATTERNS = [
  {
    // 服务 zh-answer-first 技能。判据是「强结论信号词首次出现在全文 50% 之后，
    // 且第一句里没有结论」。只用强信号词，避免把正常的行文连接词也算进来。
    id: 'buried-conclusion',
    label: '结论埋在文末',
    severity: 'medium',
    test(text) {
      if (text.length < 80) return 0
      const marker = /根本原因|结论是|最终发现|最后发现|综合(?:以上|上述)分析|综上|导致的$/
      const first = text.search(marker)
      if (first < 0) return 0
      const firstSentence = text.split(/[。！？\n]/)[0] ?? ''
      if (marker.test(firstSentence)) return 0 // 结论已经在第一句，合格
      return first / text.length > 0.5 ? 1 : 0
    },
    advice: '第一句就给结论，理由和细节放后面。读者问「哪个／能不能／怎么办」时，答案必须在第一段。',
    boundary: '读者明确要过程（「带我排查」「讲原理」）或教程性长文可以铺垫，但每节仍要有路标。',
  },
  {
    // 故意定为 low：这是本表里误报率最高的一条。
    // 「- **标签**：内容」既可能是 AI 的填空模板，也可能是技术栈／参数表这类
    // 读者会按标签检索的合法结构，机器分不开。所以只提示，不参与评分升级。
    id: 'bold-label-bullets',
    label: '表头小标题轰炸',
    severity: 'low',
    test(text) {
      const lines = text.split('\n')
      let run = 0
      let worst = 0
      for (const line of lines) {
        if (/^[ \t]*[-*+][ \t]*\*\*[^*\n]+\*\*[：:]/.test(line)) {
          run += 1
          if (run > worst) worst = run
        } else if (line.trim() !== '') {
          run = 0
        }
      }
      // 连续 3 项以上才报，前 2 项不扣分
      return worst >= 3 ? worst - 2 : 0
    },
    advice: '问一句：读者会按这个标签去检索吗？会（参数表、技术栈、术语表）就保留；不会、而标签只是把后半句又说了一遍，就删掉标签。',
    boundary: '参数说明、术语表、环境变量清单、技术栈分类里，标签是必须的，不算问题。这条也是全表误报率最高的，低优先级处理。',
  },
  {
    id: 'em-dash-density',
    label: '破折号解释癖',
    severity: 'low',
    test(text) {
      const hits = (text.match(/——[^。\n]{4,}/g) ?? []).length
      const per1000 = text.length > 0 ? (hits / text.length) * 1000 : 0
      return per1000 > 3 ? hits : 0
    },
    advice: '把解释并进句子，或者删掉——大部分「解释」是在替读者假想一个疑问。',
    boundary: '代码注释、术语首次出现时的定义，用破折号是对的。',
  },
  {
    id: 'no-concrete',
    label: '通篇没有具体物',
    severity: 'high',
    test(text) {
      if (text.length < 150) return 0 // 太短不判，避免误报正常的技术简介
      const concrete = [
        /\d/,                                              // 任何数字
        /[\w./-]+\.(?:ts|js|mjs|py|kt|lua|go|rs|md|json|ya?ml|toml|sh)/, // 文件路径
        /[A-Z][A-Z_]{3,}/,                                 // 环境变量/常量
        /\d{4}-\d{2}-\d{2}/,                               // 日期
        /(?:ECONNREFUSED|ENOENT|TimeoutError|null|undefined|[45]\d\d\s)/, // 报错特征
      ]
      const total = concrete.reduce((n, re) => n + (re.test(text) ? 1 : 0), 0)
      // 200 字以上、五类具体物一个都没有，判定为空转
      return total === 0 ? 1 : 0
    },
    advice: '先补事实再润色：文件名、版本号、报错原文、数字、日期，至少要有几样。',
    boundary: '面向非技术读者的宣传文案不需要这些。技术文档需要。',
  },
  {
    id: 'bullet-overuse',
    label: '过度列表化',
    severity: 'medium',
    test(text) {
      const items = text.match(/^[ \t]*[-*+][ \t]+\S.*$/gm) ?? []
      if (items.length < 4) return 0
      const tiny = items.filter(i => i.replace(/^[ \t]*[-*+][ \t]+/, '').length < 15).length
      return tiny / items.length > 0.6 ? items.length : 0
    },
    advice: '一句完整的话能说清的事不要拆成三条。只要不是真并列项就合并。',
    boundary: '真正的并列项（多个文件、多个参数）该列就列。',
  },
]

/** 权重：high 记 3 分，medium 记 1.5 分，low 记 0.5 分。 */
export const SEVERITY_WEIGHT = { high: 3, medium: 1.5, low: 0.5 }

/**
 * 剥掉代码，只留散文。用空格替换而非删除，这样字符长度不变，
 * 每千字密度仍然可比。
 *
 * 为什么必须剥：反引号里的 `综上所述` 是**提及**，不是**使用**。
 * 一个讲解特征表的文档必然包含特征词，不剥的话它会把自己的例子全判成违规。
 * 这也是 prose linter 的通行做法——只检查散文。
 *
 * @param {string} text
 * @returns {string}
 */
export function stripCode(text) {
  return text
    .replace(/```[\s\S]*?```/g, m => m.replace(/[^\n]/g, ' ')) // 围栏代码块
    .replace(/`[^`\n]*`/g, m => ' '.repeat(m.length))          // 行内代码
}

/**
 * 剥掉显式忽略区。用于确实需要在正文里成段引用特征词的场合：
 *
 *   <!-- zh-slop-ignore-start -->
 *   这段文字不参与检查
 *   <!-- zh-slop-ignore-end -->
 *
 * @param {string} text
 * @returns {string}
 */
export function stripIgnored(text) {
  return text.replace(
    /<!--\s*zh-slop-ignore-start\s*-->[\s\S]*?<!--\s*zh-slop-ignore-end\s*-->/g,
    m => m.replace(/[^\n]/g, ' '),
  )
}

/**
 * 剥掉引用块。默认开启。
 *
 * 为什么默认剥：中文技术文档里的引用块几乎都是在**引述别人的东西**——
 * 日志、报错原文、别人的结论、改前对照样本。检查器要量的是**你写的散文**。
 * 案例文件和特征表按构造就充满了「改前」样本，不剥的话它们会把自己判成重度。
 *
 * 代价是会漏掉「有人把整段话都写在引用块里」的情况。按本表 `宁可漏报不可误报`
 * 的原则，这个代价可以接受；需要时用 `--include-quotes` 关掉。
 *
 * @param {string} text
 * @returns {string}
 */
export function stripQuotes(text) {
  return text.replace(/^[ \t]*>.*$/gm, m => ' '.repeat(m.length))
}

/**
 * 剥掉中文引号包起来的片段，默认开启。
 *
 * 为什么：中文里 `“……”` 和 `「……」` 的作用跟英文引号一样，主要是**提及**一个词，
 * 而不是使用它。`"视情况而定"之所以让人火大` 里的那个词是被谈论的对象，
 * 不该算作作者在使用模糊话术。
 *
 * 这跟反引号、引用块是同一条原则的三种形态：**只给作者自己写的、未被引用的散文计分。**
 * 引用别人的东西（哪怕是 AI 写的）不属于你的文风问题。
 *
 * 只处理成对的引号，不碰撇号类的单引号，避免过度剥离。
 * 未闭合的引号不匹配，宁可少剥。
 *
 * 半角双引号 `"` 也算：大量中文技术文档（尤其 GitHub 上的）用半角引号写中文，
 * 只认全角的话会漏掉一大片。要求同行闭合且长度封顶，避免奇数个引号时吞掉整段正文。
 *
 * @param {string} text
 * @returns {string}
 */
export function stripQuotedSpans(text) {
  return text.replace(
    /[\u201C][^\u201D\n]{0,120}[\u201D]|「[^」\n]{0,120}」|『[^』\n]{0,120}』|"[^"\n]{0,120}"/g,
    m => ' '.repeat(m.length),
  )
}

/**
 * 把文本变成「可计分的散文」：剥掉代码、引用块、中文引号片段和显式忽略区。
 * @param {string} text
 * @param {{ includeQuotes?: boolean }} [options]
 * @returns {string}
 */
export function toProse(text, options = {}) {
  const stripped = stripQuotedSpans(stripIgnored(stripCode(text)))
  return options.includeQuotes === true ? stripped : stripQuotes(stripped)
}

/**
 * 统计一段文本的 AI 味命中情况。
 *
 * 默认只对散文计分：代码块、行内代码、引用块、显式忽略区都会被剥掉。
 * 传 `{ includeQuotes: true }` 可以把引用块也算进来。
 *
 * @param {string} text
 * @param {{ includeQuotes?: boolean }} [options]
 * @returns {{ hits: Array<{ id: string, label: string, severity: string, count: number, advice: string, boundary: string }>, score: number, per1000: number, chars: number, rawChars: number }}
 */
export function scan(text, options = {}) {
  const scannable = toProse(text, options)
  const hits = []
  for (const p of REGEX_PATTERNS) {
    const re = new RegExp(p.re.source, p.re.flags.includes('g') ? p.re.flags : `${p.re.flags}g`)
    const count = (scannable.match(re) ?? []).length
    if (count > 0) {
      hits.push({ id: p.id, label: p.label, severity: p.severity, count, advice: p.advice, boundary: p.boundary })
    }
  }
  for (const p of CUSTOM_PATTERNS) {
    const count = p.test(scannable)
    if (count > 0) {
      hits.push({ id: p.id, label: p.label, severity: p.severity, count, advice: p.advice, boundary: p.boundary })
    }
  }
  const score = hits.reduce((n, h) => n + SEVERITY_WEIGHT[h.severity] * h.count, 0)
  const chars = scannable.length
  const per1000 = chars > 0 ? (score / chars) * 1000 : 0
  return { hits, score, per1000, chars, rawChars: text.length }
}

/**
 * 把每千字得分翻译成人话判断。阈值是经验值，不是科学结论。
 * @param {number} per1000
 * @returns {{ verdict: string, level: 'clean'|'mild'|'heavy'|'severe' }}
 */
export function verdictFor(per1000) {
  if (per1000 === 0) return { verdict: '没检出 AI 味特征', level: 'clean' }
  if (per1000 < 2) return { verdict: '轻微，可能只是个别词', level: 'mild' }
  if (per1000 < 6) return { verdict: '明显，建议按特征表改一遍', level: 'heavy' }
  return { verdict: '重度，建议整段重写而不是逐词替换', level: 'severe' }
}
