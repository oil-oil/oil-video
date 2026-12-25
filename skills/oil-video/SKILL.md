---
name: oil-video
description: 做视频时使用，画面和做法由你自己定，做完用它看片、听声音、查错，改好再交付。也可以只检查一条现成的视频。不用于静态图文或普通网页开发。
license: MIT
compatibility: 需 Node.js 22+、ffmpeg、ffprobe 与 Chrome。认屏上的字和给视频抠图另需 macOS 14 与 swiftc，没有时前者跳过。照片三个系统都能自动抠，精细抠图第一次要联网下载约 250 MB 的模型。
metadata:
  version: "9.7.1"
---

# Oil Video

**怎么做由你定，先把整片做出来。** 只给题目时，默认用画面、文字和音效，用户要求配音才配。用网页做动画时，先看半尺寸、原帧率的粗片，改好再出全尺寸。

**动手前先给每一屏挑主角：镜头前只能摆一样摸得到的东西，摆什么最能讲这件事？** 讲软件、讲 AI 也一样，想谁在用、手边放着什么。然后搜一次照片，按编号拿一张，抠图和署名它都做好：

```bash
node kit/oil.mjs stock search --kind image --query "vintage camera" --limit 12 --sheet 候选.jpg
node kit/oil.mjs stock take 工程目录 --sheet 候选.jpg --no 1 --as camera    # 得到 assets/camera.png
```

主角放大，旁边两三样小的都跟它有关系，字只写它说不出的，界面只留正在点的那一处。讲产品再加官网的 logo。换两次词还没有合适的，就自己画，接着往下做。[怎么找、怎么抠、怎么放](references/media-sourcing.md)。

**新做一条片子，素材收好、分镜想好，先打开画布给用户看，再做动画。** 长片短片都一样，只改现成片子的一小处不用。把想好的分镜记成 `工程目录/board.json`，一幕一条，写标题、口播、画面上的字，和哪样素材摆在哪，写法见[脚本画布](references/board.md)，已经写了 `分镜.md` 就不用再写。然后运行 `node kit/oil.mjs board 工程目录`，网页会直接在他眼前打开。跟他说一句“画布打开了，大概是这样，想改就在上面改，点右上角复制给我”，**然后接着做，不停下来等**。他说过先给他看、等他确认，才停。他贴回修改，以改后的为准。

在本 Skill 目录运行，工程和成片写完整路径。最后用带声音的成片再查一次，任何 mp4 都行。

```bash
node kit/oil.mjs look 工程目录              # 网页工程先看粗片，改完再跑同一句，自动核对可沿用的片段
node kit/oil.mjs look 成片.mp4              # 找可疑的地方，图和文字放在成片旁的 look-片名/
node kit/oil.mjs look 改前.mp4 改后.mp4      # 改完对比，看毛病还在不在
```

先看总览图 `00-overview.jpg`，再看报告点名的图。

- **屏上的字** `00-text.jpg`：下半张是手机上的大小，读不清就放大或删掉。提示来不及读，就删字或多停一会儿。
- **声音图** `00-sound.png`：柱子是每一下新的声音，越高越重。一样高就是没有重点，红条是画面大变了却没有声音。
- **可疑时刻**：黄色时间码是出问题的那一帧，和前后几格比。写“像是”的多半是真的，写“请看”的看完图再定。

它量不出画面好不好看、事实对不对、谁挡住了谁，这些你自己看图。编出来的数字、界面、前后对比会让人当真，在旁边标“示意”，一看就是想象的不用标。只改真的会让观众看不清、听不清或出戏的地方，你有意这么做的就留着。改一到两轮就停，不要为了清空提示把片子改平，也不要因此换掉原来的做法。最后从头到尾看一遍再交付。

**用户点了某种风格，或想挑一种**：用 `node kit/oil.mjs style list` 查看，再读那一套的 `SKILL.md`。用户没提风格，就不要替用户选。

想要时再看：[修动效](references/debugging.md)、[排节奏](references/craft-and-flow.md)、[网页动画引擎](references/api-cheatsheet.md)、[查网页出片慢在哪](references/render-performance.md)、[内置配乐与音效](references/troubleshooting.md)。
