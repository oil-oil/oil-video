[English](README.md) · 中文

<p align="center">
  <img src="./assets/readme/readme-hero-zh.png" width="100%" alt="Oil Video：让 AI 写出干净流畅的动效视频——白色画布上把文字、猫咪照片、录音条和山雾胶片连入多模态模型，右侧便签写出它看懂的内容。">
</p>

<p align="center">
  <a href="https://video.oiloil.org">▶ 看 40 秒介绍</a>
</p>

# Oil Video

[![GitHub Stars](https://img.shields.io/github/stars/oil-oil/oil-video?style=flat-square&color=0b0b0c)](https://github.com/oil-oil/oil-video/stargazers) [![License: MIT](https://img.shields.io/github/license/oil-oil/oil-video?style=flat-square&color=0077b6)](LICENSE) [![官网](https://img.shields.io/badge/官网-video.oiloil.org-00c4ff?style=flat-square)](https://video.oiloil.org)

给 Claude Code、Codex、Cursor 及任意兼容 `SKILL.md` 的 AI 助手用的开源动效视频 Skill。发一句需求、选一套风格，就能生成带配乐和动效的宣传片、产品演示和知识解说视频。免费版自带 **3 套风格**（MIT 许可可商用）；**Pro** 含**全部风格**（另加 **Notion 风格**、**复古 Windows 风格**、**意象 3D**、**Piko** 及后续更新）、口播自动配画面和字幕、自动粗剪，以及能反复用的素材库。

**[免费风格](#免费版自带-3-套风格)** · **[快速开始](#快速开始)** · **[核心能力](#核心能力)** · **[免费版与 Pro](#免费版与-pro)** · **[AI 动效视频风格库](https://video.oiloil.org/styles)** · **[Claude Code 动效视频指南](https://video.oiloil.org/guide/claude-code-motion-graphics)** · **[官网](https://video.oiloil.org)**

---

## 免费版自带 3 套风格

在提示词里写上风格名即可使用；不指定风格时，AI 助手也能自由发挥。免费版自带 **3 套风格**（MIT 许可可商用，全部风格的动态实样与可复制提示词见 [Oil Video AI 动效视频风格库](https://video.oiloil.org/styles)）：

### 1. 无边白板（`freeform-canvas`）

照片、纸条和便签摆在一张白色画布上，光标直接动手，镜头推近看细节、拉远看全貌，适合知识解说和产品演示。

<p align="center">
  <img src="./assets/readme/freeform-canvas-zh.gif" width="100%" alt="无边白板预览：光标握着蓝线，把一座沙丘抹回满屏雪花点；换上“水母”两个字，同一片雪花变成蓝色水母；镜头拉远，十几格雪花各自变成不同的图，讲清 AI 画图从噪点开始。">
</p>

### 2. macOS 风格（`macos-desktop`）

电脑桌面视角，半透明窗口叠在壁纸上实时呈现界面变化，适合软件演示和职场故事。

<p align="center">
  <img src="./assets/readme/macos-desktop.gif" width="100%" alt="macOS 风格预览：桌面上的照片窗口里点击「增强」按钮，昏暗的城市夜景照片瞬间变为明亮清晰的 AI 夜景增强效果。">
</p>

### 3. iOS 风格（`ios-mobile`）

全屏手机触控界面，用轻点、拖拽、滑动和缩放手势串联界面变化，适合 App 演示、来电与聊天场景和竖屏短片。

<p align="center">
  <img src="./assets/readme/ios-mobile.gif" width="100%" alt="iOS 风格预览：手机屏幕弹出第 3 次陌生号码来电，手指按住滑块交给 AI 接听，绿色通话画面里自动回复快递对话。">
</p>

---

## 快速开始

### 1. 安装

```bash
npx skills add oil-oil/oil-video
```

自动装好 Skill 和免费版 3 套风格。

<details>
<summary>手动安装</summary>

克隆本仓库后，把仓库里的 Skill 目录复制到 AI 助手的 Skill 目录即可。

</details>

### 2. 发一句话试一试

- **AI 科普（无边白板）：**
  ```text
  用 Oil Video 的无边白板风格，做一条 15 秒的 AI 科普短片，讲清楚 AI 画图为什么是从一片雪花点开始的。
  ```
- **软件演示（macOS 风格）：**
  ```text
  用 Oil Video 的 macOS 风格，用这几张截图做一条 15 秒的功能演示，保留真实界面原貌。
  ```
- **手机演示（iOS 风格）：**
  ```text
  用 Oil Video 的 iOS 风格，做一条 12 秒的手机场景短片，演示滑动让 AI 代接陌生来电并自动回复快递。
  ```

> **分步实操指南：** 了解怎么解决 AI 写动画常见的字太小、节奏太赶和像 PPT 问题，见 [不用 AE：用 Claude Code / Codex 做动效视频指南](https://video.oiloil.org/guide/claude-code-motion-graphics)。

### 运行环境

需要 **Node.js**、**Chrome / Chromium**、**FFmpeg** 和 **ffprobe**（校验自建风格还需 **Ruby**）。已在 macOS 和 Windows 11 验证出片，Linux 待实机验证。详见[运行环境与依赖](skills/oil-video/README.md#兼容性与依赖)。

---

## 核心能力

1. **让变化自然发生。** 元素按速度曲线有快有慢地运动，不生硬弹出，也不机械匀速。
2. **同元素一镜到底转场。** 上一镜的元素直接衔接为下一镜主角，不黑屏、不硬切。无边白板里，镜头还会推近看清一个细节，再拉远露出整张画布。
3. **光标会真动手操作。** 在无边白板、macOS 风格、Piko 等几套带光标的风格里，光标能把东西叼走、甩开、点按，被碰到的元素会跟着动。无边白板和 Notion 的光标是圆角带高光的样子，说一声就能换颜色。
4. **镜头对齐口播（Pro）。** 说到哪个关键词，镜头、画面和字幕就在那一刻精准到位，支持按句局部重做。成片里删掉一句，后面的字幕、画面和声音会一起提前对上。
5. **自动进行视频评审。** 做完自动排查小字、字幕过快和声音错位，也会指出开头没劲、哪几秒太平，改好再交付。已有视频也能检查。

做每一屏之前，会先挑一样真实的东西或照片当主角，再把文字和界面围着它摆开。需要素材时，搜照片、抠成透明底和登记署名能一步做好，macOS 和 Windows 都行。抠好的图还能做成贴图：白边贴纸、撕纸边、单色印刷、轻轻浮起。真视频也能自动抠成透明底贴进画面，需要 macOS 14 以上。

支持直接导出 **4K** 成片，改完只重渲改过的部分，不用整条从头等。换话题时可以拖着画布顺滑过渡，做长片前也能先看一遍脚本画布，核对好结构再开始渲染。

包内自带可商用音效、配乐（CC0 1.0，无需署名）和原创壁纸；支持导入自己有权使用的参考视频提取配色和节奏，也支持自建风格。

---

## 免费版与 Pro

| 内容 | 免费版（MIT） | Pro |
| --- | :---: | :---: |
| 宣传片、产品演示与知识解说视频 + 内置可商用音效、配乐与壁纸 | ✓ | ✓ |
| 直接出 4K 成片，改完只重渲改过的部分 | ✓ | ✓ |
| 自动进行视频评审：找出并修正小字、字幕停留太短和声音错位 | ✓ | ✓ |
| 导入自己有权使用的参考视频提取配色和节奏，或自建专属风格 | ✓ | ✓ |
| 照片自动抠图，四种贴图效果 | ✓ | ✓ |
| 商用许可（代码与导出视频） | ✓ | ✓（导出视频） |
| 官方视频风格（在提示词里指定风格名即可使用） | **3 套**（无边白板、macOS 风格、iOS 风格） | **全部风格**（另加 Notion 风格、复古 Windows 风格、意象 3D、**Piko**：白底大黑字，亮湖蓝刷亮重点，镜头侧着推近 + 后续更新） |
| **口播自动配画面与字幕：** 导入口播视频或纯音频，按字同步配图、加字幕和人像同屏排版，支持按句局部重做 | | ✓ |
| **自动粗剪：** 从没剪过的录制里找出长停顿、“嗯啊”和说错重来的地方，每一刀都能试听、恢复 | | ✓ |
| **删一句自动重排：** 成片里删掉一句，后面的字幕、画面、人像和音效一起提前，后悔了能恢复 | | ✓ |
| **素材库：** 成片用过的外来图片连同来源自动存下来，下次做片直接用 | | ✓ |

> **口播说明（Pro）：** 没剪过的录制可以直接导入。自动粗剪适合一个人讲的片子，不保证找全，出片前请看一遍剪辑清单。音视频在你自己的电脑上处理；你用的 AI 会读到听写文字和检查截图，审片时可能打开成片。已在 macOS 和 Windows 11 上用中文口播验证。

**Pro 价格：** **¥99 一次买断**（无续费），**[现在就能购买 →](https://video.oiloil.org/buy)**。付款后运行 `npx github:oil-oil/oil-cli install oil-video-pro`，按提示验证后即可安装；也可以在官网直接下载安装包。

---

## 许可与署名

- 源码与原创壁纸：[MIT 许可](LICENSE)
- 内置音效、配乐（CC0 1.0，无需署名）与图标声明：[第三方许可清单](skills/oil-video/kit/THIRD_PARTY_LICENSES.md)
- 无边白板随包字体子集（SIL OFL 1.1——思源黑体、思源宋体、按要求改名后的 IBM Plex Mono 子集、Instrument Serif 斜体）：[字体说明](skills/oil-video/styles/freeform-canvas/fonts/README.md)
- 顶部横图与 iOS 风格 `scenes.jpg` 猫咪照片：[*Cat in Efremov, Russia1*](https://commons.wikimedia.org/wiki/File:Cat_in_Efremov,_Russia1.jpg) by Юрий Д.К.（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，已裁切）
- iOS 风格 `scenes.jpg` 小狗照片：[*Dog in Wae Rebo village, Flores Island, Indonesia, 20250824 0720 2989*](https://commons.wikimedia.org/wiki/File:Dog_in_Wae_Rebo_village,_Flores_Island,_Indonesia,_20250824_0720_2989.jpg) by Jakub Hałun（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，已裁切）
- macOS 风格 `scenes.jpg` 照片：
  - [*Porto Alegre - Brazil Landscape-Night*](https://commons.wikimedia.org/wiki/File:Porto_Alegre_-_Brazil_Landscape-Night.jpg) by Felipe Valduga（[CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)，已裁切、调色，并抹掉一块广告屏）
  - [*Latte art at Balzac's*](https://commons.wikimedia.org/wiki/File:Latte_art_at_Balzac%27s.jpg) by Linda N.（[CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)，已裁切）
  - [*Pre-roasted Coffee Beans (11516809276)*](https://commons.wikimedia.org/wiki/File:Pre-roasted_Coffee_Beans_(11516809276).jpg) by Paul Galow（[CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)，已裁切）
  - [*Madagascar’s southwestern coast along the Mozambique Channel*](https://images.nasa.gov/details/iss075e0085243) by NASA / Jessica Meir（`iss075e0085243`，NASA 公开素材，不代表 NASA 认可本产品）
- 各风格完整样片照片清单（含 CC0 与公有领域素材）：[无边白板](skills/oil-video/styles/freeform-canvas/CREDITS.md) · [macOS 风格](skills/oil-video/styles/macos-desktop/CREDITS.md) · [iOS 风格](skills/oil-video/styles/ios-mobile/CREDITS.md)
- 商标说明：macOS、iOS、Windows、Notion 仅用来说明画面对应的界面风格，Oil Video 与 Apple、Microsoft、Notion 无关。
- 官网页面：[Oil Video 首页](https://video.oiloil.org) · [AI 动效视频风格库](https://video.oiloil.org/styles) · [Claude Code 动效视频指南](https://video.oiloil.org/guide/claude-code-motion-graphics)
