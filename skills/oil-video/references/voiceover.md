# 口播片快路：从一句主题到带声音成片

只给主题、用户没有特别说明时，默认做**中文口播 + 画面 + 音效/轻配乐**的短片。用户明确说“不要配音、纯画面、给原声”才静音或改用[原声讲解](talking-head.md)。

## 先定成品规格

- 画幅按用途选：横屏宣讲/政策解读用 16:9、1920×1080、60fps、CRF 12；竖屏发布按用户指定画幅。
- 一条 20–30 秒的片子，口播 110–160 字，分 3–4 幕；每条结论只讲一个事实，数字不超过 3 个。
- 时间以 `voice.wav` 总时长为上限：`window.DURATION` 等于实际音轨时长，字幕与每一幕都排在这条时间线上。

## 1. 写脚本

写到 `工程目录/script.txt`，一句一行或一段，按“钩子 → 事实/步骤 → 结论”组织。用能直接念出来的短句；法条、政策名称保留准确全称；举例句与字幕逐字一致，交付前再对一遍。不要写“画面显示……”之类给制作人员看的话。

## 2. 合成口播

默认用百炼 TTS（`bl` 命令，需要已登录且调用方接受计费）：

```bash
bl speech synthesize --list-voices --model qwen-audio-3.1-tts-flash
bl speech synthesize --model qwen-audio-3.1-tts-flash \
  --voice longanlingxin_v3.1 --rate 1.06 --format wav \
  --text-file 工程目录/script.txt --out 工程目录/out/voice-raw.wav
```

- 实测女声 `longanlingxin_v3.1` 温暖清楚，`loongbella_v3.1` 干练，男声 `xunanchuan` 沉稳；`--rate 1.06–1.08` 接近短视频口播节奏。
- 用户已给录音或别的配音，直接用他的文件，不要重合成。
- 合成后不要反复重试；先 `ffprobe` 看时长，语速只微调一次。口播是付费调用，同一工程最多试两次。

## 3. 规整车音频并量时间

```bash
ffprobe -v error -show_entries format=duration -of csv=p=0 工程目录/out/voice-raw.wav
ffmpeg -y -i 工程目录/out/voice-raw.wav \
  -af "atempo=1.06,adelay=550|550,apad=pad_dur=1.05" \
  -ar 48000 -ac 2 -c:a pcm_s16le 工程目录/voice.wav
```

- `atempo` 只取 1.0–1.08；不自然就回到 1.0，把字幕和停留拉长。
- `adelay=550|550` 让声音在第 0.55 秒开口，给片头字和镜头半秒呼吸；`apad` 留 1 秒尾气。
- 成片时 `voice.wav` 应是 48kHz 立体声 pcm_s16le，`ffprobe` 时长就是 D。
- 句界时间：按实际句读在小样里对齐；若有字幕文件可 `node kit/oil.mjs timing-from-srt ...`，没有就按句长比例先排，再用 `look --range` 看图、看字幕换句时口型是否对得上。每句给 0.1–0.2 秒余量。

## 4. 先写整页再统一验

按底座先写 `工程目录/board.json` 并运行 `node kit/oil.mjs board 工程目录` 把画布打开给用户看，说一句“画布打开了，大概是这样，想改就在上面改”后继续写页面，不停下来等确认。

页面写 `window.DURATION`、`window.renderAt(t)`，底部一只统一字幕胶囊（`[data-oil-subtitle]`），每幕 3–5 个明确时间点，**不要整屏文字卡片重复口播**。颜色、字体、对象只要服务这一条：有一个贯通的视觉母题（徽章、印章、卡片、时间轴等都行），每一幕换构图而不是换 PPT。

**字幕安全区**：成片底部 1/4（约 75%–100% 高度）不放需要读的元素。字幕胶囊占这一带，所有标题、正文、图表、印章、卡片、脚注都排在 75% 线以上；页脚小字若不是必要就删掉，背景/楼体/光晕等环境层可以延伸到底。设计分镜时先画一条 `75%` 参考线，再看有没有内容越线；每个画幅和每种字幕字号都按同一条线留空。

**提速**：
- 一次写完整个 HTML、全部时间函数和样式，不要边写边渲染。
- 最多 `look --range` 2–3 个最不确定的区间，每次只看总览和 1–2 张点名图；其余交给 `deliver` 自带的文字碰撞和成片审计。
- 渲染和审计合成一次 `deliver`；不要先手工 `audio`/`mix.wav` 再转 `_internal/deliver.mjs`。`--crf`、`--fps`、`--workers`、`--vo` 都直接传给 `deliver`。

## 5. 声音

成片必须有口播和一点点质感，但音乐不要压话：

```json
{
  "schemaVersion": 1,
  "duration": 29.97,
  "events": [
    {"id":"open","type":"silk-shift","at":0.08,"weight":"sweep"},
    {"id":"key","type":"card-drop","at":14.88,"weight":"tap"}
  ],
  "groove": {"preset":"crisp-tech","bpm":92,"harmony":"minimal-fifth","db":-19,"startAt":0,"endAt":29.97}
}
```

- 口播片用 `warm-pulse` / `crisp-tech` / `dry-cinema` 低增益底噪，`db` 取 -18 到 -20；`--vo` 会自动在说话时压低，并把音效上限压到 -24 dBFS。
- 音效只钉画面里真实发生的事（印章落章、卡片落位、数字停住、切幕），用 `ui-pop/pen-stroke/card-lift/card-drop/pointer-click/brush-sweep/silk-shift` 就够；不要每移一下都响。
- 交付命令里的 `--vo` 传**绝对路径**：

```bash
node kit/oil.mjs deliver 工程目录 --ratio 16:9 --fps 60 --crf 12 --workers 4 \
  --vo /绝对路径/工程目录/voice.wav
```

## 6. 交付闸门

一次看这 6 项，全部过了再交给用户：

1. `out/audit.json` 的 `ok === true`，`blocking` 为空；有 error 先改再重导。
2. `out/grid.jpg` 从头看到尾：每幕有变化，构图不空、不挤，文字压字幕或互相叠的直接改；检查底部 1/4 字幕带里没有关键内容（除了背景/装饰）。
3. 场景切换有 0.1–0.15 秒叠化或遮挡，不能出现 1–2 帧整屏空白闪白。
4. 口播句界与字幕切换差不超过 0.15 秒；念法（数字、专名）与文字一致。
5. 声音图 `00-sound.png`：口播清楚、每幕至少一处轻敲或重音，没有长时间静音；典型口播混音均值约 -17 到 -20 dB，峰值低于 -2.5 dB。
6. 成片 `ffprobe`：H.264 + AAC，1920×1080、60fps、时长等于 D；文件能直接播放。
