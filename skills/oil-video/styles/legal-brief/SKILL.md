---
name: "legal-brief"
description: "用户指定「法典批注」风格，或要制作法律普法、法律文书指点、政策解读类知识视频时加载。"
metadata:
  version: "1.0.0"
  oil_video_extension: true
  style_id: "legal-brief"
  base_skill: oil-video-v2
  min_base_version: "9.7.0"
---

# 法典批注（Legal Margin Notes）

把一份真实的法条、合同/文书或政策原文摆在案头纸页上：红笔划出要紧的一句，页边批注用白话讲明白，文书改稿当场划掉旧写法、给出建议改法，印章最后落款。这套风格服务三件事：

- **法律普法**：原文 → 划重点 → 说人话 → 举个小例子（示意）。
- **法律文书指点**：原文 → 划掉 → 建议改为 → 依据/理由。
- **政策解读**：政策原文 → 谁适用、何时生效、变了什么 → 旧规与新规两页对照。

先读同目录的 `VIDEO_STYLE.md` 看完整排版、动作节奏与三条场景配方；精确数值、色板与禁用项看 `style.tokens.json`；招牌动作看 `signature.mp4`（11.55 秒，带纸笔拟音）；分镜总览看 `scenes.jpg`；版式预览看 `preview.jpg`。风格包内 `motion.js` 提供六件工具：`S.desk`、`S.paper`、`S.note`、`S.stamp`、`S.redline`、`S.mark`。

## 什么时候用

- 用户说「用法典批注做一条」「案头批注风格」「Legal Margin Notes」。
- 用户要讲一条法律规定或法条原文、手把手改一份合同/起诉状/律师函、给经营者或普通人解读一项新政策。
- 用户没有点名风格，但任务明确是上述三类之一，且希望画面克制、可信、以原文为主：可以把「法典批注」作为候选，先给出为什么适合。

不适用：纯娱乐化段子、庭审情景剧、需要大量人物表演或动画角色的内容。这套风格的主角是原文纸页、红笔、批注和印章。

## 工作流（Oil Video 安装目录）

`STYLE` 指向本包目录（`~/.oil-video/styles/legal-brief`），`PROJ` 指向项目目录，`RATIO` 用约定画幅（默认 `16:9`，竖屏未经成片验证）。

```sh
node kit/oil.mjs style apply-brief --style "$STYLE" --stage ideation
node kit/oil.mjs style cues "$PROJ"
```

构思阶段从 `style.tokens.json` 的 `ideation` 出发，先想清楚四件事：**这一屏读哪一句原文、划哪里、批注说什么、要不要落印**。再把每屏拆成 4 到 8 秒的一页：

1. **普法屏**：`S.desk` + `S.paper`（真实法条，kind "法条"）+ `S.mark`（underline 划关键句，highlight 铺黄重点）+ `S.note`（"说人话"加最多一条"举个例子（示意）"）+ 可选 `S.stamp`（"已核对"或"风险提示"）。
2. **文书屏**：`S.paper` 摆合同/起诉状条款（kind "文书"），可用 `S.mark` 的 strike 划掉问题句；右用 `S.redline` 给出「原文 → 建议改为 → 依据/理由」，按 `R.done` 排后续动作，最后可落"建议修改"印。一次只改一处。
3. **政策屏**：`S.paper` 摆政策名称、发文机关/文号、施行日期，`S.mark` 划适用对象与生效日期，`S.note` 写"谁能用""什么时候""变了什么"；新旧对照用两张 `S.paper` 并排（kind "旧规" / "新规"），各写施行日期；落印用"现行有效"或"已施行"。

定稿后进入制作：

```sh
node kit/oil.mjs style apply-brief --style "$STYLE" --stage production
node kit/oil.mjs style use "$PROJ" --style "$STYLE"   # 写入 oil-style.js，页面用 OilKit.styled
node kit/oil.mjs style cues "$PROJ"
node kit/oil.mjs try "$PROJ" --range 0..3
node kit/oil.mjs deliver "$PROJ" --ratio "$RATIO" --style "$STYLE"
node kit/oil.mjs look "$PROJ/out/final.mp4"
```

`style use` 后每个镜头页面写 `const S = OilKit.styled`，用 `S.desk` 建案头，`S.paper` 摆原文，再按语义顺序挂 `S.mark` / `S.note` / `S.redline` / `S.stamp`；最后 `window.renderAt = t => D.render(t)`，`window.DURATION` 写时长。关键句用 `<span id="key">` 包成同一行里的短句（必要时用 `<br>` 换行），别让 `S.mark` 的目标跨行。多屏连成一条片时，把各分镜组件都挂到同一张 `D` 上（纸页 `from:"right"` 与 `from:"bottom"` 交替），全部创建完再注册一条 `D.tick`，按分镜起止给各分镜新增子节点设 `visibility`，并同步改写 `.lb-chapter` 与 `.lb-page` 的文本。每个镜头都要满足项目原本的叙事与验收要求；`VIDEO_STYLE.md` 的「动作与节奏」有完整起手式代码和分镜写法。

## 交付前的硬要求

- **原文、条号、文号、施行日期先核对。** 只引用官方现行文本；拿不准就留空或写"以官方现行文本为准"。案例、改稿和示例数字标明"示意/一般情形"。
- **不冒充正式法律意见。** 不承诺"必赢""包过""稳赚"；页脚默认"依据现行文本 · 个案请咨询执业律师"，政策片可覆盖 `rightNote` 为"以官方发布文本为准"。
- **真实材料脱敏。** 当事人姓名、身份证号、电话、地址、案号、未打码合同不上屏；替换为化名或示意，文书页脚写"已隐去当事人信息"。
- **视觉克制。** 红只用于划线、删除线、批注边线、标签和印章；荧光黄一屏最多一处；不铺红底、不撒金；不用法槌、天平、卡通法官或庭审剧照，不把法徽/国徽变形作装饰。
- **旧规新规分开。** 两版规定各写施行日期，不混成一条时间线；已废止条文不当现行法引用。
- **动作有先后。** 纸页先停稳，再出现红线/重点；标记画完再出批注；文书改稿按 `S.redline` 自身时序，等 `R.done` 再排后续；印章最后落；不用硬切、光圈、叠化、甩镜过场。

## 状态与验收

本包当前 `status` 是 `single-video-candidate`（候选）：已通过 `style validate`，自带 11.55 秒带拟音和轻暖底律动的招牌样片 `signature.mp4`、22.5 秒四镜总演示 `demo.mp4`（普法/文书/政策/小结）、分镜总览 `scenes.jpg` 和 16:9 预览 `preview.jpg`；两条样片为 1920×1080/60fps/CRF 12 带 AAC 音轨；**尚未用两个不同真实题材各自完整走完 `deliver` 验收**。正式长期使用前，建议用一条劳动法普法 + 一条合同改稿（或政策解读）各出一整条片，按 `VIDEO_STYLE.md` 的「做完这样看」核对后再把 `style.tokens.json` 的 `status` 与 `SKILL.md` 中的状态说明改为 `verified`。竖屏 9:16 的纸张与批注位置也尚未在成片里验证。
