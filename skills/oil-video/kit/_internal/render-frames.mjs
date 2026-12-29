// Both continuous exports and independently cached ranges use exactly
// the same media waits, screenshot format, frame clock and encoder.
import {spawn,killTree,MIN} from "./run.cjs";
import {cursorPoint} from "./look-seams.mjs";
import {withHost} from "./render-host.mjs";

export function frameCapture(b,duration,{meta,scale=1,allowSingle=true,recordFrame,canvasFrame,settleVideo=false,staticCanvas=false,onReuse}){
  let previous;
  return async function snapAt(t, format = "jpeg", quality = 96, index, timing,record=false) {
    const before=timing&&performance.now();
    const budget=index!=null&&allowSingle?1:2;
    const check=staticCanvas&&format==="png"&&!record&&index!=null;
    const frame=`window.__oilFrame(${t},${JSON.stringify(meta(t,duration,index))},${!!timing},${budget},${check})`;
    let draw=scale===2?frame+`.then(data=>{window.__oilScreenSizes(${t});return data})`:frame;
    if(record)draw+=".then(()=>window.__oilState())";
    const metrics=await b.evaluate(draw);
    if(format==="measure") return;
    const sent=timing&&performance.now();
    const capture=()=>b.call("Page.captureScreenshot", {
      format,
      // Lossless either way. Speed mode only trades PNG size, and the pipe is local.
      ...(format === "jpeg" ? { quality } : { optimizeForSpeed: true }),
      fromSurface: true,
    });
    const direct=canvasFrame&&format==="png"&&!record&&!settleVideo&&index!=null;
    const reuse=check&&metrics?.reuseCanvas===true&&previous?.index===index-1;
    const frameData=reuse?{bytes:previous.image}:direct?await canvasFrame(capture):null;
    let {data,bytes}=frameData??await capture();
    // On a newly navigated document the first surface can still contain
    // Chromium's provisional video color conversion even after seeked.
    // Under load the provisional conversion can last for more than one
    // capture. Prime once, then compare successive post-refresh samples.
    // Only the final sample goes to the encoder. Never replay renderAt.
    if(settleVideo&&index===0&&await b.evaluate("!!document.querySelector('video')")){
      // Offline frames have vsync disabled. Give the compositor a real
      // display interval as well. Bound retries for continuously moving CSS.
      for(let pass=0;pass<4;pass++){
        await b.evaluate("new Promise(resolve=>setTimeout(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))),16))");
        const prior=data;
        ({data}=await capture());
        if(pass>0&&data===prior)break;
      }
    }
    const received=timing&&performance.now();
    const image=bytes??Buffer.from(data, "base64");
    previous=check&&metrics?.reuseCanvas!=null?{index,image}:undefined;
    if(reuse)onReuse?.();
    if(record)recordFrame(index,metrics);
    if(timing)Object.assign(timing,metrics,{
      canvasFrame:!!bytes&&!reuse,capture:received-sent,unpack:performance.now()-received,
      transport:Math.max(0,sent-before-metrics.script-metrics.media-metrics.refresh)
    });
    return image;
  };
}

export async function encodeFrames({
  fpsNum, fpsDen, meta, range, first, SLOW=1, isDraft=false, CRF=17, host, cache, profile,

  prepared,
  cursorEdges,totalFrames,
  frameStart,
  frameEnd,
  startT,
  endT,
  usePngPipe,
  outW,
  outH,
  audioPath,
  audioStartT,
  targetPath,
  onProgress,
  collectProfile,
}) {
  const FPS=fpsNum/fpsDen;
  const ffArgs = [
    "-y", "-v", "error",
    "-f", "image2pipe", "-vcodec", usePngPipe ? "png" : "mjpeg", "-r", (host?.paired?2:1)*fpsNum+"/"+fpsDen, "-i", "pipe:0",
  ];
  if (audioPath) {
    if (audioStartT > 0) ffArgs.push("-ss", audioStartT.toFixed(4));
    ffArgs.push("-i", audioPath);
  }
  const vfScale = `scale=${outW}:${outH}:flags=lanczos+accurate_rnd+full_chroma_int:in_range=full:out_color_matrix=bt709:out_range=tv,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv,format=yuv420p`;
  if(host)withHost(ffArgs,host,vfScale,!!audioPath,startT+frameStart/FPS,fpsNum+"/"+fpsDen);
  else ffArgs.push("-vf",vfScale);
  ffArgs.push(
    "-c:v", "libx264", "-preset", isDraft ? "ultrafast" : "medium", "-crf", String(CRF),
    "-x264-params", "colorprim=bt709:transfer=bt709:colormatrix=bt709",
    "-pix_fmt", "yuv420p",
    "-color_range", "tv", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
    "-movflags", "+faststart",
  );
  if (audioPath) {
    ffArgs.push("-af","aresample=48000,apad,atrim=end_sample="+Math.ceil((frameEnd-frameStart)*48000/FPS));
    ffArgs.push("-c:a", "aac", "-b:a", isDraft ? "128k" : "160k", "-ar", "48000", "-ac", "2");
  } else {
    ffArgs.push("-an");
  }
  ffArgs.push(targetPath);

  // How long a film takes depends on its pages, so the encoder is only watched while it is being waited for.
  const ff = spawn("ffmpeg", ffArgs, { stdio: ["pipe", "inherit", "inherit"], limit: 0 });
  const watch=(ms,what)=>{const timer=setTimeout(()=>{stuck=what+"，等了 "+ms/MIN+" 分钟没有动静，已经停掉";killTree(ff.pid)},ms);return ()=>clearTimeout(timer)};
  let stuck;
  let ffFailed = false;
  ff.stdin.on("error", () => { ffFailed = true; });
  const ffDone = new Promise((res, rej) => {
    ff.once("error", (e) => { ffFailed = true; rej(e); });
    ff.once("close", (code) => {
      if (code === 0) res();
      else { ffFailed = true; rej(new Error(stuck ?? "ffmpeg exit " + code)); }
    });
  });

  const frameTimes = [];
  let previousPng;
  if(collectProfile)profile.startupMs??=performance.now()-profile.t0;
  // Handle premature encoder exit even when a screenshot is in flight.
  ffDone.catch(()=>{});
  try {
  for (let i = frameStart; i < frameEnd; i++) {
    if (ffFailed) break;
    const t = range?(first+i)*fpsDen/fpsNum:startT + i / (FPS * SLOW);
    const ft0 = performance.now();
    const at=Math.min(endT - 0.0001,t);
    const timing=collectProfile?{t:at,index:i,globalFrame:meta(at,prepared.duration,i).globalFrame}:null;
    const buf = await prepared.snapAt(at, usePngPipe ? "png" : "jpeg", isDraft ? 82 : 96,i,timing,!!cache);
    // Only chapter exports inspect the actual boundary frames. No extra seek.
    if(cursorEdges&&(i<4||i>=totalFrames-4))
      cursorEdges[i]=await prepared.browser.evaluate("("+cursorPoint.toString()+")("+outW+","+outH+")").catch(()=>null);
    const captured=collectProfile&&performance.now();
    if (!ff.stdin.write(buf)) {
      await new Promise((res) => {
        const calm = watch(10*MIN,"编码器不再收画面，停在第 "+i+" 帧");
        const done = () => {
          calm();
          ff.stdin.off("drain", done);
          ff.stdin.off("close", done);
          ff.stdin.off("error", done);
          res();
        };
        ff.stdin.once("drain", done);
        ff.stdin.once("close", done);
        ff.stdin.once("error", done);
        ffDone.then(done, done);
      });
    }
    if(timing){
      const done=performance.now();
      // Compare encoder inputs for profiling only. Never infer static state from these counts.
      if(usePngPipe){
        timing.samePng=previousPng?previousPng.equals(buf):null;
        previousPng=buf;
        timing.compareMs=performance.now()-done;
      }
      frameTimes.push({...timing,ms:captured-ft0,pipe:done-captured,total:done-ft0});
    }
    if (onProgress) onProgress();
  }
  } catch(error) {
    ff.stdin.destroy();
    ff.kill();
    await ffDone.catch(()=>{});
    throw error;
  }
  const finishing=collectProfile&&performance.now();
  ff.stdin.end();
  const calm=watch(30*MIN,"画面已经全部送完，编码器没有收尾");
  try{await ffDone}finally{calm()}
  if(collectProfile)profile.flushMs.push(performance.now()-finishing);
  return frameTimes;
}
