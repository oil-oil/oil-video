English · [中文](README.zh-CN.md)

<p align="center">
  <img src="./assets/readme/readme-hero-en.png" width="100%" alt="Oil Video: Motion videos with real craft — a whiteboard explainer placing a torn line of text, a cat photo cutout, a voice waveform strip, and a misty mountain filmstrip wired into a multimodal model with a sticky note showing what it found.">
</p>

<p align="center">
  <a href="https://video.oiloil.org/en">▶ Watch 40-second intro</a>
</p>

# Oil Video

[![GitHub Stars](https://img.shields.io/github/stars/oil-oil/oil-video?style=flat-square&color=0b0b0c)](https://github.com/oil-oil/oil-video/stargazers) [![License: MIT](https://img.shields.io/github/license/oil-oil/oil-video?style=flat-square&color=0077b6)](LICENSE) [![Website](https://img.shields.io/badge/website-video.oiloil.org-00c4ff?style=flat-square)](https://video.oiloil.org/en)

A motion graphics video skill for Claude Code, Codex, Cursor, and other `SKILL.md`-compatible AI agents. Describe your video, pick a visual style, and generate promos, product demos, and explainers with sound. Free ships with **3 styles** (commercial use under MIT); **Pro** includes **all official styles** (adding **Notion Style**, **Retro Windows Style**, **Abstract 3D**, **Piko**, plus future updates), voiceover visuals with subtitles, auto rough-cut, and a reusable media library.

**[Styles](#included-free-styles)** · **[Quick Start](#quick-start)** · **[Core Capabilities](#core-capabilities)** · **[Free vs. Pro](#free-vs-pro)** · **[Live Style Gallery](https://video.oiloil.org/en/styles)** · **[Claude Code Motion Graphics Guide](https://video.oiloil.org/en/guide/claude-code-motion-graphics)** · **[Website](https://video.oiloil.org/en)**

---

## Included Free Styles

Name any style below in your prompt to apply its visual look and motion—or leave the style open and let your agent decide. Free includes **3 styles** under MIT (preview every official style and copy ready-to-use prompts in the [AI Motion Graphics Styles Gallery](https://video.oiloil.org/en/styles)):

### 1. Infinite Whiteboard (`freeform-canvas`)

Photos, torn notes, and sticky notes on one clean white canvas. The cursor moves things by hand, and the camera pushes in for detail and pulls back for the whole picture. For explainers and product demos.

<p align="center">
  <img src="./assets/readme/freeform-canvas-en.gif" width="100%" alt="Infinite Whiteboard preview: a hand drags a blue line to wipe a sand dune back into noise, the word Jellyfish turns the same noise into a blue jellyfish, then the camera pulls back to a wall of pictures that all began as that noise.">
</p>

### 2. macOS Style (`macos-desktop`)

Desktop view with translucent windows over wallpaper, showing live cursor and UI changes. For software demos and workplace stories.

<p align="center">
  <img src="./assets/readme/macos-desktop.gif" width="100%" alt="macOS Style preview: clicking Enhance inside a desktop Photos window transforms a dim city skyline into a bright, detailed night photo.">
</p>

### 3. iOS Style (`ios-mobile`)

Full-screen mobile interface driven by tap, drag, swipe, and pinch gestures. For app demos, messaging flows, and vertical shorts.

<p align="center">
  <img src="./assets/readme/ios-mobile.gif" width="100%" alt="iOS Style preview: an incoming unknown call appears on a mobile screen, a swipe hands the call to an AI assistant, and chat bubbles handle a package delivery automatically.">
</p>

---

## Quick Start

### 1. Install

```bash
npx skills add oil-oil/oil-video
```

Installs the skill and all 3 free styles together.

<details>
<summary>Manual installation</summary>

Clone this repository and copy the skill folders into your agent's skills directory.

</details>

### 2. Try a prompt

- **AI Explainer (Infinite Whiteboard):**
  ```text
  Use Oil Video with Infinite Whiteboard to make a 15-second AI explainer showing how AI image generation can start from pure noise.
  ```
- **Software demo (macOS Style):**
  ```text
  Use Oil Video with macOS Style to make a 15-second feature demo from these screenshots, keeping the real UI intact.
  ```
- **Mobile demo (iOS Style):**
  ```text
  Use Oil Video with iOS Style to make a 12-second mobile demo showing a swipe-to-answer AI call screen handling a delivery automatically.
  ```

> **Step-by-step walkthrough:** See how to avoid tiny text, rushed cuts, and slide-like AI animations in the [Claude Code & Codex Motion Graphics Guide (No After Effects)](https://video.oiloil.org/en/guide/claude-code-motion-graphics).

### Requirements

Requires **Node.js**, **Chrome / Chromium**, **FFmpeg**, and **ffprobe** (plus **Ruby** only for validating custom styles). Verified on macOS and Windows 11; Linux is not yet verified on real hardware. See [Environment & Dependencies](skills/oil-video/README.md#兼容性与依赖).

---

## Core Capabilities

1. **Motion that feels natural.** Elements ease smoothly with realistic acceleration instead of popping in or moving robotically.
2. **Seamless match cuts.** An element from one shot carries directly into the next—no black gaps or jarring cuts. On the Infinite Whiteboard, the camera also pushes in on a detail, then pulls back to reveal the whole canvas.
3. **A cursor that actually moves things.** Across cursor-driven styles like Infinite Whiteboard, macOS Style, and Piko, the cursor can grab and carry items away, flick them aside, or click and press them—and whatever it touches moves and reacts with it. In Infinite Whiteboard and Notion Style it has a rounded, glossy look, and you can ask for another color.
4. **Synced to your voiceover (Pro).** Camera zooms, visuals, and subtitles arrive on the word, with line-by-line re-renders. Delete a sentence from the finished video and the subtitles, visuals, and sound after it move up to match.
5. **Automatic video review.** Catches and fixes tiny text, rushed captions, and mistimed audio before delivery. It also points out weak openings and stretches where nothing happens. Works on existing videos too.

Each shot starts with one real object or photo as the subject, with text and interface elements built around it. Finding photos, cutting them out onto transparent backgrounds, and recording their credits happen in one step, on both macOS and Windows. Cutouts can become stickers with a white border, torn-paper edge, single-color print, or soft lift. Video clips can be cut out automatically on macOS 14 or later.

Exports directly in **4K**, and after edits only re-renders the changed parts instead of rebuilding the whole video from scratch. Topic changes can drag smoothly across the canvas, and longer videos can be reviewed on a script canvas before full rendering.

Includes commercially usable sound effects and music (CC0 1.0, no attribution required) and original wallpapers. You can also extract color and pacing from reference videos you have the rights to use, or build custom styles.

---

## Free vs. Pro

| Included | Free (MIT) | Pro |
| --- | :---: | :---: |
| Promos, product demos & explainers + commercially usable sound effects, music & wallpapers | ✓ | ✓ |
| Direct 4K export & partial re-render for changed parts only | ✓ | ✓ |
| Automatic video review: catch and fix tiny text, rushed captions & mistimed sound | ✓ | ✓ |
| Extract color & pacing from reference videos you have the rights to use, or build custom styles | ✓ | ✓ |
| Automatic photo cutouts & four sticker looks | ✓ | ✓ |
| Commercial use (skill code & exported videos) | ✓ | ✓ (exported videos) |
| Official styles (name a style in your prompt to apply it) | **3 styles** (Infinite Whiteboard, macOS Style, iOS Style) | **All official styles** (+Notion Style, Retro Windows Style, Abstract 3D, **Piko** — bold black type on pure white, bright lake-blue highlights brushed across key words, tilted camera pushing in — & future updates) |
| **Voiceover visuals & subtitles:** import a video or audio track for word-synced visuals, subtitles & speaker layouts, with line-by-line re-renders | | ✓ |
| **Auto rough-cut:** finds long pauses, filler words, and repeated takes in unedited recordings; preview or restore every cut | | ✓ |
| **Delete a sentence, the rest follows:** subtitles, visuals, speaker footage, and sound effects move up together, and you can restore it | | ✓ |
| **Media library:** outside images used in finished videos are saved automatically with their sources, ready for the next one | | ✓ |

> **Voiceover note (Pro):** Unedited recordings can be imported directly. Auto rough-cut suits single-speaker videos and may miss some spots, so review the cut list before rendering. Audio and video are processed on your computer; your AI model reads the transcript and check screenshots, and may open the finished video when reviewing it. Verified on macOS and Windows 11 with Chinese narration.

**Pro pricing:** **¥99 one-time** (no subscription). **[Buy Pro →](https://video.oiloil.org/en/buy)** After payment, run `npx github:oil-oil/oil-cli install oil-video-pro` and follow the prompt to verify and install, or download the package from the website.

---

## License & Credits

- Code & original wallpapers: [MIT License](LICENSE)
- Built-in audio (CC0 1.0, no attribution required) & icon notices: [Third-Party Licenses](skills/oil-video/kit/THIRD_PARTY_LICENSES.md)
- Bundled Infinite Whiteboard font subsets (SIL OFL 1.1 — Noto Sans SC, Noto Serif SC, renamed IBM Plex Mono subset, Instrument Serif Italic): [freeform-canvas/fonts/README.md](skills/oil-video/styles/freeform-canvas/fonts/README.md)
- Header hero & iOS Style `scenes.jpg` cat photo: [*Cat in Efremov, Russia1*](https://commons.wikimedia.org/wiki/File:Cat_in_Efremov,_Russia1.jpg) by Юрий Д.К. ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), cropped
- iOS Style `scenes.jpg` dog photo: [*Dog in Wae Rebo village, Flores Island, Indonesia, 20250824 0720 2989*](https://commons.wikimedia.org/wiki/File:Dog_in_Wae_Rebo_village,_Flores_Island,_Indonesia,_20250824_0720_2989.jpg) by Jakub Hałun ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), cropped
- macOS Style `scenes.jpg` photos:
  - [*Porto Alegre - Brazil Landscape-Night*](https://commons.wikimedia.org/wiki/File:Porto_Alegre_-_Brazil_Landscape-Night.jpg) by Felipe Valduga ([CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)), cropped, retouched, billboard removed
  - [*Latte art at Balzac's*](https://commons.wikimedia.org/wiki/File:Latte_art_at_Balzac%27s.jpg) by Linda N. ([CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)), cropped
  - [*Pre-roasted Coffee Beans (11516809276)*](https://commons.wikimedia.org/wiki/File:Pre-roasted_Coffee_Beans_(11516809276).jpg) by Paul Galow ([CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)), cropped
  - [*Madagascar’s southwestern coast along the Mozambique Channel*](https://images.nasa.gov/details/iss075e0085243) by NASA / Jessica Meir (`iss075e0085243`, NASA public media; does not imply NASA endorsement)
- Full per-style sample photo credits (including CC0 & public domain photos): [freeform-canvas](skills/oil-video/styles/freeform-canvas/CREDITS.md) · [macos-desktop](skills/oil-video/styles/macos-desktop/CREDITS.md) · [ios-mobile](skills/oil-video/styles/ios-mobile/CREDITS.md)
- Trademark notice: macOS, iOS, Windows, and Notion are used purely to describe visual interface styles; Oil Video is not affiliated with Apple, Microsoft, or Notion.
- Official pages: [Oil Video Home](https://video.oiloil.org/en) · [AI Motion Graphics Styles Gallery](https://video.oiloil.org/en/styles) · [Claude Code Motion Graphics Guide](https://video.oiloil.org/en/guide/claude-code-motion-graphics)
