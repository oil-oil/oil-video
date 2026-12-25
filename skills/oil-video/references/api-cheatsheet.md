# 起步卡

回到[主流程](../SKILL.md)。在 Skill 目录执行命令，`PROJ` 指向工程目录。
制作时按手册用 `kit/oil.mjs`，不翻工具包内部源码，不手写抽帧和扫参脚本。

## 一个页面就是一条片子

项目根放一个 `index.html`，只要给出两样东西：`window.DURATION` 是总秒数，`window.renderAt(t)` 把画面摆成第 `t` 秒的样子。怎么画随你，HTML、SVG、Canvas、WebGL、照片、视频都行。
`t` 是绝对秒数。跳到同一时刻应得到同一帧，不能依赖上一帧、计时器或随机数。

```html
<!doctype html>
<meta charset="utf-8">
<style>body {margin:0; width:100vw; height:100vh; overflow:hidden; position:relative}</style>
<body>
<script src="/__kit__/oil-runtime.js"></script>
<script>
const {ease, clamp} = OilKit
const L = OilKit.rhythm({bpm:104}).line("one", "-- ~-..!' ----")   // 这一幕的节奏，下面有记号表
const it = document.body.appendChild(document.createElement("div"))   // 换成你要画的东西
it.style.cssText = "position:absolute; width:20vh; height:20vh; background:currentColor"
window.DURATION = 4
window.renderAt = t => {
  const k = ease.studioWhip(clamp((t - L.sweep) / (L.hit - L.sweep)))   // 从起手走到重落
  it.style.transform = `translate(${10 + 60 * k}vw, 40vh)`
}
// 这个示例在函数返回前画完。只有能保证每一帧都同步画完的页面才加这一行。
window.renderAt.oilSynchronous = true
renderAt(0)
</script>
```

默认舞台尺寸（`--ratio`，单位为像素）为 16:9 1920×1080、9:16 1080×1920、3:4 1080×1440、4:3 1440×1080、4:5 1080×1350、1:1 1080×1080。
字体用系统自带的，或放进工程并留好授权。
如果用异步回调、定时器、画布或视频更新画面，就去掉上面的同步声明。见[出片耗时与同帧核对](render-performance.md)。

## 先写节奏，画面和声音都照它走

```js
const R = OilKit.rhythm({bpm:104})
const ask = R.line("ask", "~..:. !' ----")
const end = R.line("end", "**** # -----")
// ask.sweep 起手，ask.tapped(t) 敲了几下，ask.hit 重落，ask.rest 停住
// end.shown(t) 出了几个词，end.land 落定
```

一个记号占半拍：`~` 轻扫，`.` 轻敲，`:` 连敲两下，`o` 中，`!` 重，`'` 尾音，`*` 逐词，`#` 落定，`-` 空，`_` 全静，连配乐也停。
各行自动接上。跟人声用 `{hit:秒}` 把重的一下钉在关键词上，见[怎么排](craft-and-flow.md)。

跑 `node kit/oil.mjs cues "$PROJ"`。有节奏谱就照谱排，否则保留动作自带的声音，按点击、拖放等动作补漏。自写动作可标 `data-oil-action="click" data-start="1.2"`（秒）。已有手写清单会保留。手写一声可以这样写。

```json
{"duration":2.4,"events":[{"id":"tap","at":1.5,"sample":"ctrl-key","align":"attack"}]}
```

要配乐，先写 `{"music":{"track":"minimal-modern-beat"}}`，用 `audio beats` 量出拍速和第一拍，填进 `bpm` 和 `from`。
音效查 `node kit/oil.mjs audio search`，配乐查 `node kit/oil.mjs audio music-search`，见[声音参数](troubleshooting.md)。

## 试一段，出成片

```bash
node kit/oil.mjs look "$PROJ" --range 1..2.4
node kit/oil.mjs deliver "$PROJ" --ratio 16:9
```

有口播时两条都加 `--vo "$PROJ/voice.wav"`。动作不顺就读[看片与修动效](debugging.md)。

- [运镜、快门、合成、过场与实景](effects.md)
- [光标叼走、甩开、点一下东西，窗口、打字与画布](interaction.md)
- [口播时序与原声](talking-head.md)
- [Canvas 覆盖声明、底层命令与排障](troubleshooting.md)（写 Canvas 前先读）
