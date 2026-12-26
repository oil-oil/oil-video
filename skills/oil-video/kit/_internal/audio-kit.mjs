#!/usr/bin/env node
import kitRoot from "./paths.cjs";
// Oil Video 2.4 — Pure Physical Foley + Musical Harmony/Groove + Voiceover Audio Engine
// Upgrades in v2.4:
//   - First-class Pure Physical Foley mode (`groove: { preset: "none" }`) with bounded true-peak calibration, independent of loudness normalization
//   - 4 tactile foley events: `click` (2-stage press+release), `bump` (soft settle), `sheet` (card/paper flick), `glide` (subtle camera breath)
//   - Separate groove/SFX buses + clean float32 WAV export (no `tanh` pre-clipping); in `--vo` mode, ducks groove deeply while keeping SFX articulate
// Usage: node kit/oil.mjs audio <cues.json> <out.wav> [--vo voice.wav --duck-db -13] [--lufs -16]
import { rename, readFile, writeFile, mkdtemp, rm, mkdir, copyFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import {execFileSync,spawnSync} from "./run.cjs";
import { createHash } from "node:crypto";
import { join, resolve, dirname, basename } from "node:path";
import { tmpdir } from "node:os";
import localAssets from './local-assets.cjs';
import audio from './audio-sources.cjs';
import cueGroups from './cue-groups.cjs';
import foley from './foley.cjs';
import { parseArgs } from "node:util";

// Allow negative numbers after space (e.g. `--duck-db -13` or `--lufs -15`) cleanly with Node parseArgs
const normArgs = [];
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (["--duck-db","--lufs","--floor-db","--top-db"].includes(a) && i + 1 < process.argv.length && /^-\d/.test(process.argv[i + 1])) {
    normArgs.push(`${a}=${process.argv[++i]}`);
  } else {
    normArgs.push(a);
  }
}
const { values: opts, positionals: [cuesFile, outWav] } = parseArgs({
  args: normArgs,
  allowPositionals: true,
  options: {
    help: { type: "boolean", short: "h" },
    ...Object.fromEntries("min-duration mood bpm-min bpm-max query material action surface energy exclude limit sfx-stem band floor-db top-db window-ms rate out events tone fps from count every".split(" ").map(k=>[k,{type:"string"}])),
    vo: { type: "string" },
    "duck-db": { type: "string" },
    lufs: { type: "string" },
  },
});

if (opts.help) {
  console.log(
    "Usage: node kit/oil.mjs audio <cues.json> <out.wav> [options]\n\n" +
    "       node kit/oil.mjs audio envelope <wav> --band lowHz..highHz [--floor-db -50 --top-db -20 --window-ms 30 --rate 200] --out env.json\n" +
    "       node kit/oil.mjs audio search [--query TEXT] [--material M] [--surface soft-ui|crisp-mechanical|coarse-physical|ambience] [--action A] [--energy soft|medium|sharp] [--exclude creditsOrManifestPath] [--limit 5]\n" +
    "       node kit/oil.mjs audio rhythm <wav-or-mp3> [--out rhythm.json]\n" +
    "  events[].sample: catalog ID or local path relative to cues.json. Optional inSec/outSec/db/pan/pitchRate/role (action|ambience).\n" +
    "       node kit/oil.mjs audio beats <cues.json> [--from SEC --count N --every 0.5|1|2]  Beat times of the chosen music on the film clock, ready for the page\n" +
    "       node kit/oil.mjs audio key <music-file>  Key, tuning and beat of your own music\n" +
    "  {type:group, id, at:[sec,...], land?}: several things appearing one after another, as one phrase. Omit at/land when the page registers the same id with OilKit.events.group.\n" +
    "    Pitch, tone, level, frame alignment and the rest before a landing are automatic. Optional shape rise|fall|wave|steady, tone keys|mallet|chip|glass, hush:false, db (trim), variant 0|1|2.\n" +
    "    --events <out/events.json> supplies page groups, --tone the style's default, --fps the picture rate (60).\n" +
    "       node kit/oil.mjs audio music-search [--mood TEXT] [--bpm-min N] [--bpm-max N] [--energy low|medium|high] [--limit 6]\n" +
    "  music: track (reviewed catalog ID) or file, inSec, outSec, at, endSec, loop, mode (continuous/excerpt), normalize (catalog default true), db, fadeIn, fadeOut, duckDb, mergeGapMs/preRollMs/releaseMs (220/80/200), duckMode (phrase by default with --vo, or continuous). Writes audio-used.json beside mix.\n" +
    "  music.sections: [{from,to,db=0,lpfHz?}] ascending project seconds, 180 ms cosine transitions\n" +
    "  --vo never boosts action Foley. Ceiling -24 dBFS. Use events:[] for no Foley.\n" +
    "  Studio Foley: silk-shift (transition), soft-glide, pointer-click, card-lift, card-drop, ui-pop, pen-stroke (matte nib on paper), brush-sweep (felt highlighter). --min-duration <seconds> extends the mix for VO.\n" +
    "  cues: events[].id locks variation. lowCut:false plays a catalog recording with its rumble. align: start (default, leadSec positive = earlier) or attack (catalog peak at event.at, replaces leadSec).\n" +
    "  hush: [[from,to]]  dead silence for music, ambience and sound effects, voice excepted. The music loses its boom below 150 Hz (music.lowCut:false keeps it)\n" +
    "  events[].duckMusicDb / duckDur, music.autoImpactDuck at duckAt ?? at, ambience sample loop/duration/fadeIn/fadeOut (seconds)\n" +
    "  groove: preset crisp-tech|dry-cinema|warm-pulse|ambient-pad (drumless)|none (off), bpm, db, startAt, endAt, silences [[from,to]]\n" +
    "  groove.harmony: clean-tech|warm-maj9|minimal-fifth|cinematic-minor|editorial-pulse|none (legacy backing only)\n" +
    "  groove.progression overrides harmony: one chord per bar, e.g. [\"Dm9\",\"Bbmaj7\",\"F\",\"Csus4\"] or arrays of Hz (root first).\n" +
    "  groove.sections: ordered non-overlapping [{from,to,energy,drums?,melody?,pad?}] in project seconds, boolean layer switches.\n" +
    "  energy: sparse|build|drive|bloom|resolve|silent or 0..1. Unspecified spans retain the default bed.\n" +
    "  groove.drops / music.drops: [[startSec,endSec,dropDb?]] on project clock (-48 dB, 60 ms out / 80 ms back, deepest wins)\n" +
    "  --sfx-stem <path>  Aligned dry SFX + ambience, excluding both music beds and VO (48 kHz stereo float WAV)\n" +
    "Options:\n" +
    "  --vo <voice.wav>   Mix voiceover and phrase-duck groove, music and ambience\n" +
    "  --duck-db <n>      Ducking gain in dB when VO speaks (overrides music.duckDb, default: -9)\n" +
    "  --lufs <n>         Target integrated loudness (default: -16, or -15 with --vo). Sound effects alone aim at -18 unless --lufs is set. Normalized catalog music alone uses 3 dB master headroom unless --lufs is set.\n" +
    "  -h, --help         Show this help",
  );
  process.exit(0);
}

if(cuesFile==='music-search'){
 await new Promise(done=>process.stdout.write(JSON.stringify(audio.musicSearch(opts))+'\n',done));
 process.exit(0);
} else if(cuesFile==='search'){
 const limit=Number(opts.limit??5);
 if(!Number.isInteger(limit)||limit<1)throw Error("Bad limit");
 if(opts.surface!==undefined&&!["soft-ui","crisp-mechanical","coarse-physical","ambience"].includes(opts.surface))
   throw Error("Invalid --surface");
 // Apply the material class before the result cap, preserving query and exclusion semantics.
 const matches=audio.search({...opts,limit:Number.MAX_SAFE_INTEGER}).matches
   .filter(c=>!opts.surface||c.surfaceClass===opts.surface).slice(0,limit);
 const result=JSON.stringify(matches.length?{matches}:{matches,note:"no-match"});
 await new Promise(done=>process.stdout.write(result+'\n',done));
 process.exit(0);
}
if(cuesFile==='rhythm'&&outWav){
 const result=JSON.stringify(audio.analyse(outWav));
 if(opts.out)await writeFile(opts.out,result+'\n');
 await new Promise(done=>process.stdout.write(result+'\n',done));
 process.exit(0);
}
if(cuesFile==='key'&&outWav){
 const {key,beat}=audio.musicProfile(dirname(resolve(outWav)),{file:basename(outWav)});
 console.log(JSON.stringify({...key,...(beat??{bpm:null})}));
 process.exit(0);
}
// Where the placed music's beats fall on the film clock. Null when it has no steady beat.
function musicBeats(root,music,duration){
 if(!music)return {};
 const {key,beat,trackSec}=audio.musicProfile(root,music);
 return {key,beats:beat&&beat.lift>=2?cueGroups.clock(beat,{...music,trackSec},duration):null};
}
if(cuesFile==='beats'&&outWav){
 const {duration,music}=JSON.parse(await readFile(outWav,"utf8")),{beats,key}=musicBeats(dirname(resolve(outWav)),music,duration);
 const from=Number(opts.from??0),count=Number(opts.count??0),every=opts.every===undefined?1:Number(opts.every);
 if(!(from>=0)||!Number.isInteger(count)||count<0||![.5,1,2].includes(every))throw Error("Invalid --from, --count or --every");
 console.log(JSON.stringify(!beats?{bpm:null,note:music?"no-steady-beat":"no-music"}:
   {bpm:beats.bpm,key:key.home,...(count?{group:cueGroups.onGrid(beats,{from,count,every,duration})}:{beats:beats.times.filter(t=>t>=from)})}));
 process.exit(0);
}
if (!cuesFile || !outWav) {
  console.error("Usage: node kit/oil.mjs audio <cues.json> <out.wav> [--vo voice.wav --duck-db -13] [--lufs -16]");
  process.exit(1);
}

const SR = 48000;
if(cuesFile==="envelope"){
  const [low,high,...extra]=(opts.band||"").split("..").map(Number);
  const floorDb=Number(opts["floor-db"]??-50),topDb=Number(opts["top-db"]??-20);
  const rate=Number(opts.rate??200),windowMs=Number(opts["window-ms"]??30);
  if(!opts.out||extra.length||![low,high,floorDb,topDb,rate,windowMs].every(Number.isFinite)||
    !(low>=0&&low<high&&high<=SR/2&&floorDb<topDb&&rate>0&&rate<=SR&&windowMs>0))throw Error("Invalid envelope options");
  const filters=["aresample=48000",low&&"highpass=f="+low,high<SR/2&&"lowpass=f="+high].filter(Boolean);
  const pcm=execFileSync("ffmpeg",["-v","error","-i",resolve(outWav),"-map","0:a:0","-af",filters.join(","),"-ac","2","-f","f32le","-"],{maxBuffer:512*1024**2});
  const count=pcm.length/8,width=Math.max(1,Math.round(windowMs*SR/1000));
  const samples=[];
  let sum=0,left=0,right=0;
  const energy=i=>(pcm.readFloatLE(i*8)**2+pcm.readFloatLE(i*8+4)**2)/2;
  for(let i=0;i*SR/rate<count;i++){
    const a=Math.round(i*SR/rate)-Math.floor(width/2);
    while(right<Math.min(count,a+width))sum+=energy(right++);
    while(left<a)sum-=energy(left++);
    const db=10*Math.log10(Math.max(1e-30,sum/width));
    samples.push(Math.max(0,Math.min(1,(db-floorDb)/(topDb-floorDb))));
  }
  const env={rate,band:[low,high],floorDb,topDb,windowMs,duration:count/SR,samples};
  await mkdir(dirname(resolve(opts.out)),{recursive:true});
  await writeFile(opts.out,JSON.stringify(env)+"\n");
  console.log(JSON.stringify({out:opts.out,rate,count:samples.length}));
  process.exit(0);
}
const spec = JSON.parse(await readFile(cuesFile, "utf8"));
const dur = Math.max(Number(spec.duration ?? 16),Number(opts["min-duration"]??0));
if (!Number.isFinite(dur) || dur <= 0) throw new Error(`Invalid duration: ${spec.duration}`);
const targetLufs = opts.lufs != null ? Number(opts.lufs) : (opts.vo ? -15 : -16);
if (!Number.isFinite(targetLufs) || targetLufs < -70 || targetLufs > -5) {
  throw new Error(`Invalid --lufs "${opts.lufs}" (must be in [-70, -5])`);
}
const duckDb = Number(opts["duck-db"] ?? spec.music?.duckDb ?? -9);
if (!Number.isFinite(duckDb) || duckDb < -60 || duckDb > 12) {
  throw new Error(`Invalid --duck-db or music.duckDb "${duckDb}"`);
}

const nSamples = Math.ceil(dur * SR);
const bedL = new Float32Array(nSamples);
const bedR = new Float32Array(nSamples);
const sfxL = new Float32Array(nSamples);
const sfxR = new Float32Array(nSamples);

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

// Cosine tail fade helper to eliminate end-of-buffer truncation clicks
function tailWindow(i, len, fadeSamples = 576) { // 576 samples = 12ms @ 48kHz
  const rem = len - 1 - i;
  if (rem >= fadeSamples) return 1;
  return 0.5 * (1 - Math.cos((Math.PI * Math.max(0, rem)) / Math.max(1, fadeSamples)));
}

// One chord per 4/4 bar. Keep roots in a compact register and spread close
// extensions above the fifth so maj9/m9 voicings leave room for the bass.
const PROGRESSIONS = {
  "clean-tech": ["Cmaj9","Am9","Fmaj9","G6","Em7","Am7","Dm9","Gsus4"],
  "warm-maj9": ["Dmaj9","Gmaj9","Bm9","Asus2","F#m7","Gmaj9","Em9","A6"],
  "minimal-fifth": ["C5","A5","F5","G5"],
  "cinematic-minor": ["Dm9","Bbmaj7","Fadd9","Csus4","Gm7","Bbmaj9","Dm7","A7"],
  "editorial-pulse": ["Em7","G6","Aadd9","Dmaj7","Bm7","A6","Gmaj9","F#m7"],
};
const INTERVALS = {
  "":[0,4,7], m:[0,3,7], "5":[0,7], sus2:[0,2,7], sus4:[0,5,7],
  "6":[0,4,7,9], "7":[0,4,7,10], m7:[0,3,7,10], maj7:[0,4,7,11],
  add9:[0,4,7,14], "9":[0,4,7,10,14], maj9:[0,4,7,11,14], m9:[0,3,7,10,14],
};
function chordHz(chord, index) {
  if (Array.isArray(chord) && chord.length >= 2 && chord.length <= 12 &&
      chord.every(f => Number.isFinite(f) && f >= 40 && f <= 2000)) return chord;
  const match = typeof chord === "string" && /^([A-G])([#b]?)(.*)$/.exec(chord);
  if (!match || !Object.hasOwn(INTERVALS, match[3]))
    throw Error("Invalid groove.progression chord at index " + index);
  const [,note,accidental,quality] = match;
  const pc = "C D EF G A B".indexOf(note) + (accidental === "#" ? 1 : accidental === "b" ? -1 : 0);
  const root = 41 + (pc + 7) % 12; // F2 .. E3
  return INTERVALS[quality].map(n => n > 0 && n < 7 ? n+12 : n)
    .sort((a,b)=>a-b).map(n => 440 * 2 ** ((root+n-69)/12));
}

const ENERGY = { sparse:[.24,.24], build:[.38,.87], drive:[.89,.89],
  bloom:[1,1], resolve:[.72,.25], silent:[0,0] };
function arrangement(sections, start, end) {
  if (!Array.isArray(sections)) throw Error("Invalid groove.sections array");
  const spans = [];
  function gap(a,b) {
    if (b <= a) return;
    spans.push({from:a,to:b,range:[.75,.75]});
  }
  let cursor = 0;
  for (const s of sections) {
    if (!s || !Number.isFinite(s.from) || !Number.isFinite(s.to) ||
        s.from < cursor || s.to <= s.from || s.to > dur)
      throw Error("Invalid groove.sections interval (ordered, non-overlapping, within duration)");
    const e = s.energy;
    const range = typeof e === "string" && Object.hasOwn(ENERGY,e) ? ENERGY[e] :
      Number.isFinite(e) && e >= 0 && e <= 1 ? [e,e] : null;
    if (!range) throw Error("Invalid groove.sections energy");
    for (const k of ["drums","melody","pad"])
      if (s[k] !== undefined && typeof s[k] !== "boolean") throw Error("Invalid groove.sections "+k);
    gap(cursor,s.from);
    spans.push({...s,range});
    cursor = s.to;
  }
  gap(cursor,dur);
  // A gentle swell for long unscored beds. No imposed rests.
  const swell = !sections.length && end-start >= 12;
  function level(s, layer, u) {
    if (!s || s[layer] === false) return 0;
    const e = s.range[0]+(s.range[1]-s.range[0])*u;
    if (layer === "pad") return Math.sqrt(e);
    if (layer === "drums") return e*e*1.25;
    return e;
  }
  return (layer,L,R) => {
    for (const [j,s] of spans.entries()) {
      const a = Math.round(s.from*SR), b = Math.min(nSamples,Math.round(s.to*SR));
      const fade = Math.min((b-a)/2, SR*.045);
      const prev = level(spans[j-1],layer,1), next = level(spans[j+1],layer,0);
      for (let i=a;i<b;i++) {
        let g = level(s,layer,(i-a)/(b-a));
        // Only ramp the louder side, so muted intervals include delay tails.
        if (j && i-a<fade && g>prev) g = prev+(g-prev)*(.5-.5*Math.cos(Math.PI*(i-a)/fade));
        if (j+1<spans.length && b-i<=fade && g>next)
          g = next+(g-next)*(.5-.5*Math.cos(Math.PI*(b-1-i)/fade));
        if (swell) g *= .86+.23*Math.sin(Math.PI*(i/SR-start)/(end-start));
        bedL[i] += L[i]*g;
        bedR[i] += R[i]*g;
      }
    }
    L.fill(0);
    R.fill(0);
  };
}

function renderGroove(cfg) {
  if (!cfg || cfg.preset === "none") return {preset:"none",steps:0,harmony:"none"};
  let preset = cfg.preset || "crisp-tech";
  let harmony = cfg.harmony;
  if (Object.hasOwn(PROGRESSIONS,preset)) {
    harmony ??= preset;
    preset = preset === "warm-maj9" ? "warm-pulse" :
      ["minimal-fifth","cinematic-minor"].includes(preset) ? "dry-cinema" : "crisp-tech";
  }
  const ambient = preset === "ambient-pad", dry = preset === "dry-cinema", warm = preset === "warm-pulse";
  if (harmony === false) harmony = "none";
  if (harmony !== "none" && !Object.hasOwn(PROGRESSIONS,harmony))
    harmony = warm || ambient ? "warm-maj9" : dry ? "minimal-fifth" : "clean-tech";
  const progression = cfg.progression === undefined ?
    PROGRESSIONS[harmony === "none" ? (ambient ? "warm-maj9" : "clean-tech") : harmony] : cfg.progression;
  if (!Array.isArray(progression) || !progression.length) throw Error("Invalid groove.progression array");
  const chords = progression.map(chordHz);
  if (cfg.progression !== undefined) harmony = "custom";
  const bpm = Math.max(80,Math.min(150,Number(cfg.bpm || (preset==="crisp-tech"?124:dry?118:114))));
  const db = Number(cfg.db ?? -13), startAt = Number(cfg.startAt ?? 0), endAt = Number(cfg.endAt ?? dur);
  if (![bpm,db,startAt,endAt].every(Number.isFinite)) throw Error("Invalid groove timing or level");
  const end = Math.min(dur,endAt), gain = 10**(db/20);
  const {sections=[],drops=[]} = cfg;
  const silences = Array.isArray(cfg.silences) ? cfg.silences : [];
  const drop = audio.dropEnvelope(drops,"groove",dur);
  const commit = arrangement(sections,startAt,end);
  const stepSec = 15/bpm, barSec = stepSec*16;
  const gL = new Float32Array(nSamples), gR = new Float32Array(nSamples);
  const tau = 2*Math.PI;
  function hit(at, length, pan, synth) {
    const offset = Math.round(at*SR), len = Math.ceil(length*SR);
    const l = Math.cos((pan+1)*Math.PI/4), r = Math.sin((pan+1)*Math.PI/4);
    for (let i=Math.max(0,-offset);i<Math.min(len,nSamples-offset);i++) {
      const v = synth(i/SR)*tailWindow(i,len);
      gL[offset+i] += v*l;
      gR[offset+i] += v*r;
    }
  }
  function bars(play) {
    for (let b=Math.max(0,Math.floor(-startAt/barSec)-1);b*barSec<end-startAt;b++)
      play(startAt+b*barSec,chords[b%chords.length],b);
  }
  if (ambient || harmony !== "none") {
    bars((at,chord,b)=>{
      const release = ambient ? .68 : .34;
      chord.forEach((f,v)=>{
        const pan = v===0 ? 0 : (v%2 ? -.48 : .48);
        const weight = (ambient ? .39:dry ? .205:.235)/Math.sqrt(chord.length);
        hit(at,barSec+release,pan,t=>{
          const phase = tau*f*t;
          const env = Math.sin(Math.PI/2*Math.min(1,t/release,(barSec+release-t)/release));
          const osc = .72*Math.sin(phase)+.23*Math.sin(phase*(v%2?1.0015:.9985))+.09*Math.sin(2*phase);
          return weight*env*osc*(.9+.1*Math.sin(t*2.4+v+b));
        });
      });
    });
    commit("pad",gL,gR);
  }

  // FM keys. Roll the voicing slightly, then answer it with a changing upper voice.
  function key(at,f,amp,pan,length) {
    hit(at,length,pan,t=>{
      const p = tau*f*t, index = (warm||ambient ? .46:.88)*Math.exp(-12*t);
      const env = (1-Math.exp(-165*t))*Math.exp(-(ambient?2.1:dry?4.8:3.6)*t);
      return amp*env*(Math.sin(p+index*Math.sin(2.003*p))+.11*Math.sin(2*p)*Math.exp(-6*t));
    });
  }
  bars((at,chord,b)=>{
    if (harmony !== "none") chord.forEach((f,v)=>{
      key(at+.009*v,f,.26/Math.sqrt(chord.length),.18*(v%3-1),barSec*.95);
    });
    if (ambient || (dry && harmony==="none")) return;
    const offsets = dry ? [[10],[7,12],[],[6,10]] : warm ? [[3,11],[6,10,13],[3,9],[6,11]] :
      [[2,6,11],[2,7,10,14],[3,6,10],[2,6,12]];
    const pattern = offsets[b%4];
    pattern.forEach((s,k)=>{
      const voice = (b%2 ? chord.length-1-k : 1+k)%chord.length;
      let f = chord[(voice+chord.length)%chord.length];
      while (f<310) f*=2;
      key(at+s*stepSec+(k%2 ? .009:0),f,(dry ? .09:.132)/(1+.2*k),k%2?-.27:.27,.73);
    });
  });
  // Dotted eighth, alternating sides with a darkening feedback path.
  const delay = Math.round(3*stepSec*SR);
  let left=0,right=0;
  for (let i=delay;i<nSamples;i++) {
    left += .24*(gR[i-delay]-left);
    right += .24*(gL[i-delay]-right);
    gL[i] += left*(dry ? .075:.14);
    gR[i] += right*(dry ? .13:.235);
  }
  commit("melody",gL,gR);

  if (!ambient) {
    bars((at,chord,b)=>{
      let root=chord[0];
      while (root>82) root/=2;
      const bass = dry ? [0,8] : warm ? [0,6,12] : [0,6,10];
      for (const s of bass) {
        const f = s && b%4===3 ? root*2 : root;
        hit(at+s*stepSec,stepSec*(dry?7:4),0,t=>{
          const p = tau*f*t;
          return (s ? .235:.36)*(1-Math.exp(-110*t))*Math.exp(-(warm?4:5.4)*t)*
            Math.tanh(1.35*Math.sin(p)+.26*Math.sin(2*p));
        });
      }
    });
    commit("bass",gL,gR);
    const noise = makeRng(7321);
    bars((at,chord,b)=>{
      for (const s of dry ? [0,10] : b%4===1 ? [0,8,14] : [0,8]) {
        hit(at+s*stepSec,.23,0,t=>(s ? .43:.61)*Math.sin(tau*((dry?44:50)*t+1.8*(1-Math.exp(-36*t))))*
          Math.exp(-18*t)*(1-Math.exp(-750*t)));
      }
      for (const s of [4,12]) {
        const f = dry?670:warm?455:790;
        hit(at+s*stepSec+.008,.105,s===4?-.17:.17,t=>
          .16*(1-Math.exp(-600*t))*Math.exp(-53*t)*
          (.68*Math.sin(tau*f*t)+.28*Math.sin(tau*f*1.62*t)+.34*noise()));
      }
      if (!dry) for (const s of b%4===3 ? [2,6,10,13,14] : [2,6,10,14]) {
        let last=0;
        hit(at+s*stepSec+.004,.092,s%4===2 ? .31:-.31,t=>{
          const x=noise(), v=x-last;
          last=x;
          return (warm ? .023:.038)*v*Math.exp(-(s===6?54:84)*t)*(1-Math.exp(-1200*t));
        });
      }
    });
    commit("drums",gL,gR);
  }
  // Clickless 15ms vacuum silence cutouts + smooth 30ms tail fade-out at endAt
  const fadeSamples = Math.round(0.015 * SR);
  const envMask = new Float32Array(nSamples).fill(1);
  const endSample = Math.min(nSamples, Math.round(endAt * SR));
  const tailFade = Math.round(0.030 * SR);
  for (let i = endSample; i < nSamples; i++) envMask[i] = 0;
  for (let i = 0; i < tailFade; i++) {
    const idx = endSample - tailFade + i;
    if (idx >= 0 && idx < nSamples) {
      envMask[idx] = Math.min(envMask[idx], 0.5 * (1 + Math.cos((Math.PI * i) / tailFade)));
    }
  }
  for (const seg of silences) {
    if (!Array.isArray(seg) || seg.length < 2) continue;
    const s0 = Math.max(0, Math.round(Number(seg[0]) * SR));
    const s1 = Math.min(nSamples, Math.round(Number(seg[1]) * SR));
    if (s1 <= s0) continue;
    for (let i = s0; i < s1; i++) envMask[i] = 0;
    for (let i = 0; i < fadeSamples; i++) {
      const a = 0.5 * (1 + Math.cos((Math.PI * i) / fadeSamples));
      if (s0 - fadeSamples + i >= 0 && s0 - fadeSamples + i < nSamples) {
        envMask[s0 - fadeSamples + i] = Math.min(envMask[s0 - fadeSamples + i], a);
      }
      if (s1 + i >= 0 && s1 + i < nSamples) {
        envMask[s1 + i] = Math.min(envMask[s1 + i], 1 - a);
      }
    }
  }

  for (let i = 0; i < nSamples; i++) {
    const m = envMask[i] * gain * drop(i);
    bedL[i] *= m;
    bedR[i] *= m;
  }
  return { preset, bpm, db, startAt, endAt, steps:Math.max(0,Math.floor((end-startAt)/stepSec)),
    harmony, progression, sections, drops, silences };
}

const grooveRes = renderGroove(spec.groove);
const hasGroove = grooveRes.steps > 0 || grooveRes.harmony !== "none";

// ---------------------------------------------------------------------------
// 2. Clean Tactile SFX Events (ZERO harsh white-noise hiss + clickless tail fade)
// ---------------------------------------------------------------------------
const studioDur={"silk-shift":.24,"soft-glide":.32,"pointer-click":.052,"card-lift":.125,"card-drop":.145,"ui-pop":.14,"pen-stroke":.26,"brush-sweep":.30};
function addEvent(ev, idx, outL=sfxL, outR=sfxR) {
  const at = Number(ev.at)-(ev.leadSec??0);
  if (!Number.isFinite(at)) return;
  const start = Math.round(at * SR);
  if ((start < 0 && !ev.leadSec) || start >= nSamples) return;
  const defaultDb = ev.type === "glide" ? -18 : ev.type === "sheet" ? -12 : -6;
  const dbVal = Number(ev.db ?? defaultDb);
  const gain = Number.isFinite(dbVal) ? Math.pow(10, dbVal / 20) : 0.5;
  const rawPan = Number(ev.pan ?? 0);
  const pan = Number.isFinite(rawPan) ? Math.max(-1, Math.min(1, rawPan)) : 0;
  const gL = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  // Non-studio voices historically received no index (seed 0). Keep both legacy streams.
  const seed = ev.id == null ? (idx === undefined ? 0 : 104729 + idx * 7919)
    : createHash("sha256").update(String(ev.id)).digest().readUInt32LE();
  const rng = makeRng(seed);

  let lenSec = Object.hasOwn(studioDur,ev.type)?Number(ev.dur??studioDur[ev.type]):0.12;
  if (ev.type === "whoosh") lenSec = Number(ev.dur ?? 0.30);
  else if (ev.type === "whip") lenSec = Number(ev.dur ?? 0.22);
  else if (ev.type === "glide") lenSec = Number(ev.dur ?? 0.42);
  else if (ev.type === "sheet") lenSec = Number(ev.dur ?? 0.17);
  else if (ev.type === "click") lenSec = Number(ev.dur ?? 0.11);
  else if (ev.type === "tap") lenSec = Number(ev.dur ?? 0.055);
  else if (ev.type === "bump") lenSec = Number(ev.dur ?? 0.22);
  else if (ev.type === "subdrop") lenSec = Number(ev.dur ?? 0.55);
  else if (ev.type === "resolve" || ev.type === "chord") lenSec = Number(ev.dur ?? 1.35);
  else if (ev.type === "kick") lenSec = 0.20;
  else if (ev.type === "shutter") lenSec = 0.055;
  else if (ev.type === "tick") lenSec = 0.032;
  else if (ev.type === "lock") lenSec = 0.085;
  else if (ev.type === "rim") lenSec = 0.065;
  else if (ev.type === "pop") lenSec = 0.11;
  else if (ev.type === "chime" || ev.type === "tone") lenSec = Number(ev.dur ?? 0.45);
  if (!Number.isFinite(lenSec) || lenSec <= 0.005) lenSec = 0.12;

  const nominalLen = Math.ceil(lenSec * SR);
  const len = Math.min(nSamples - start, nominalLen);
  if(foley.names.includes(ev.type)){
    const x=foley.voice(ev.type,nominalLen,rng);
    for(let i=0;i<len;i++)if(start+i>=0){outL[start+i]+=x[i]*gL;outR[start+i]+=x[i]*gR}
    return;
  }
  const fade = Math.min(576, Math.floor(len * 0.25));
  let lp1 = 0, lp2 = 0;
  const clickPitch = Number.isFinite(Number(ev.freq)) ? Number(ev.freq) : 880 + (rng() * 0.5 + 0.5) * 420;

  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const u = Math.min(1, i / nominalLen);
    let s = 0;

    if (ev.type === "click") {
      // Crisp 2-stage mechanical press (0ms) + light release (62ms) with clean upper-mid presence
      const atk1 = Math.min(1, t * 4200);
      const env1 = Math.exp(-t * 145) * atk1;
      lp1 += 0.42 * (rng() - lp1);
      const press = (lp1 * 0.42 + Math.sin(2 * Math.PI * clickPitch * t) * 0.44 + Math.sin(2 * Math.PI * clickPitch * 0.28 * t) * 0.34) * env1;
      const tr = t - 0.062;
      let rel = 0;
      if (tr > 0) {
        const env2 = Math.exp(-tr * 165) * Math.min(1, tr * 4200);
        rel = (lp1 * 0.26 + Math.sin(2 * Math.PI * (clickPitch * 1.18) * tr) * 0.40 + Math.sin(2 * Math.PI * (clickPitch * 0.32) * tr) * 0.28) * env2 * 0.62;
      }
      s = (press + rel) * 0.88;
    } else if (ev.type === "tap") {
      // Soft felt/wood micro-tap (zero metallic ring; ideal for gentle typing, bubbles & soft UI)
      const f0 = Number.isFinite(Number(ev.freq)) ? Number(ev.freq) : 640 + (rng() * 0.5 + 0.5) * 220;
      const env = (1 - Math.exp(-t * 1200)) * Math.exp(-t * 95);
      lp1 += 0.16 * (rng() - lp1);
      s = (Math.sin(2 * Math.PI * (f0 - f0 * 0.22 * u) * t) * 0.72 + Math.sin(2 * Math.PI * (f0 * 1.5) * t) * 0.14 * Math.exp(-t * 180) + lp1 * 0.18 * Math.exp(-t * 140)) * env * 0.76;
    } else if (ev.type === "tick") {
      const f0 = Number.isFinite(Number(ev.freq)) ? Number(ev.freq) : 1850;
      const env = (1 - Math.exp(-t * 900)) * Math.exp(-t * 165);
      s = (Math.sin(2 * Math.PI * (f0 - f0 * 0.38 * u) * t) * 0.72 + Math.sin(2 * Math.PI * (f0 * 1.675) * t) * 0.28 * Math.exp(-t * 320)) * env * 0.65;
    } else if (ev.type === "rim") {
      const env = (1 - Math.exp(-t * 700)) * Math.exp(-t * 82);
      s = (Math.sin(2 * Math.PI * 940 * t) * 0.62 + Math.sin(2 * Math.PI * 1680 * t) * 0.38 * Math.exp(-t * 150)) * env * 0.78;
    } else if (ev.type === "shutter") {
      const e1 = (1 - Math.exp(-t * 1100)) * Math.exp(-t * 190);
      const dt2 = t - 0.016;
      const e2 = dt2 > 0 ? (1 - Math.exp(-dt2 * 1400)) * Math.exp(-dt2 * 210) * 0.55 : 0;
      const clickBody = Math.sin(2 * Math.PI * 1280 * t) * 0.55 + Math.sin(2 * Math.PI * 2460 * t) * 0.25;
      lp1 += 0.22 * (rng() - lp1);
      s = (clickBody * (e1 + e2) + lp1 * e1 * 0.22) * 0.78;
    } else if (ev.type === "lock") {
      const env = (1 - Math.exp(-t * 800)) * Math.exp(-t * 62);
      s = (Math.sin(2 * Math.PI * 1180 * t) * 0.55 + Math.sin(2 * Math.PI * 2360 * t) * 0.30 * Math.exp(-t * 140) + Math.sin(2 * Math.PI * 590 * t) * 0.15) * env * 0.78;
    } else if (ev.type === "kick") {
      const phase = 2 * Math.PI * (46 * t + (88 / 38) * (1 - Math.exp(-t * 38)));
      const env = Math.exp(-t * 18.0) * (1 - Math.exp(-t * 900));
      s = Math.sin(phase) * env * 0.88;
    } else if (ev.type === "subdrop") {
      const f0 = Number.isFinite(Number(ev.freq)) ? Number(ev.freq) : 56;
      const env = Math.exp(-t * 4.8) * (1 - Math.exp(-t * 240));
      const phase = 2 * Math.PI * (f0 * 0.72 * t + ((f0 * 0.28) / 7) * (1 - Math.exp(-t * 7)));
      s = (Math.sin(phase) * 0.88 + Math.sin(phase * 2) * 0.12) * env * 0.86;
    } else if (ev.type === "tone") {
      const root = Number.isFinite(Number(ev.freq)) ? Number(ev.freq) : 880;
      const decay = Number.isFinite(Number(ev.decay)) ? Math.max(0, Number(ev.decay)) : 5.5;
      const env = Math.sin(Math.min(1, u / 0.08) * Math.PI * 0.5) * Math.exp(-t * decay);
      s = Math.sin(2 * Math.PI * root * t) * env * 0.72;
    } else if (ev.type === "chime") {
      const root = Number.isFinite(Number(ev.freq)) ? Number(ev.freq) : 523.25;
      const atk = 1 - Math.exp(-t * 300);
      const body =
        Math.sin(2 * Math.PI * root * t) * 0.65 * Math.exp(-t * 8.5) +
        Math.sin(2 * Math.PI * (root * 2.0) * t) * 0.25 * Math.exp(-t * 20.0) +
        Math.sin(2 * Math.PI * (root * 3.0) * t) * 0.10 * Math.exp(-t * 38.0);
      lp1 += 0.20 * (body - lp1);
      s = lp1 * atk * 0.85;
    } else if (ev.type === "resolve" || ev.type === "chord") {
      const root = Number.isFinite(Number(ev.freq)) ? Number(ev.freq) : 294;
      const atk = 1 - Math.exp(-t * 42);
      const dLow = Math.exp(-t * 1.9);
      const dMid = Math.exp(-t * 3.0);
      const dHi = Math.exp(-t * 5.2);
      const detune = Math.sin(2 * Math.PI * 1.2 * t) * 0.0012;
      const n1 = Math.sin(2 * Math.PI * root * (1 + detune) * t) * 0.36 * dLow;
      const n2 = Math.sin(2 * Math.PI * (root * 1.498) * t) * 0.26 * dMid;
      const n3 = Math.sin(2 * Math.PI * (root * 1.888) * t) * 0.18 * dMid;
      const n4 = Math.sin(2 * Math.PI * (root * 2.245) * t) * 0.14 * dHi;
      const n5 = Math.sin(2 * Math.PI * (root * 2.52) * t) * 0.08 * dHi;
      lp1 += 0.13 * (n1 + n2 + n3 + n4 + n5 - lp1);
      s = lp1 * atk * 0.90;
    }

    const w = tailWindow(i, len, fade);
    if(start+i<0)continue;
    outL[start + i] += s * w * gL;
    outR[start + i] += s * w * gR;
  }
}

// Expand shorthand `ratchet` / burst events (e.g., damped dial detents or typing runs) into individual cues
// ease="out": decelerating (dense at start -> sparse at settle); ease="in": accelerating (sparse -> dense)
function expandEvents(rawEvents) {
  const out = [];
  for (const ev of rawEvents || []) {
    if (ev && ev.type === "ratchet") {
      const at = Number(ev.at ?? 0);
      const rawDur = Number(ev.dur ?? 0.8);
      const rawCount = Number(ev.count ?? 12);
      if (!Number.isFinite(at) || !Number.isFinite(rawDur) || !Number.isFinite(rawCount)) continue;
      const durSpan = Math.max(0.05, rawDur);
      const count = Math.max(2, Math.min(80, Math.round(rawCount)));
      const subType = ev.subType || "tick";
      const f0 = Number.isFinite(Number(ev.freqStart)) ? Number(ev.freqStart) : 900;
      const f1 = Number.isFinite(Number(ev.freqEnd)) ? Number(ev.freqEnd) : 1350;
      const pan0 = Number.isFinite(Number(ev.panStart ?? ev.pan)) ? Number(ev.panStart ?? ev.pan) : -0.15;
      const pan1 = Number.isFinite(Number(ev.panEnd ?? ev.pan)) ? Number(ev.panEnd ?? ev.pan) : 0.15;
      const baseDb = Number.isFinite(Number(ev.db)) ? Number(ev.db) : -10;
      const curve = ev.ease || "out";
      for (let i = 0; i < count; i++) {
        const u = i / (count - 1);
        const mapped = curve === "in" ? 1 - Math.pow(1 - u, 2.2) : curve === "linear" ? u : Math.pow(u, 2.2);
        out.push({
          id: ev.id == null ? undefined : JSON.stringify([ev.id,i]),
          leadSec: ev.leadSec, duckMusicDb:ev.duckMusicDb, duckDur:ev.duckDur,
          at: at + mapped * durSpan,
          type: subType,
          freq: f0 + (f1 - f0) * u,
          pan: pan0 + (pan1 - pan0) * u,
          db: baseDb,
        });
      }
    } else if (ev) {
      out.push(ev);
    }
  }
  return out;
}

const src=audio.sources(dirname(resolve(cuesFile)),nSamples);
const ambL=new Float32Array(nSamples),ambR=new Float32Array(nSamples);
// Process only the music stem. Keep the existing groove and Foley buses dry.
const impacts=new Set(["bass-impact","door-thud","wood-knock","paper-rip","camera-shutter"]);
const impactDucks=[];
// A name nobody knows used to play as silence. Say which one it is and what can be used.
const VOICES=[...Object.keys(studioDur),..."click tap tick rim lock pop kick bump sheet shutter subdrop whoosh whip glide tone chime resolve chord ratchet group".split(" ")];
for(const [i,e] of (spec.events??[]).entries()){
  if(!e)continue;
  const ids=()=>localAssets.library().map(c=>c.id),fail=why=>{throw Error(`第 ${i+1} 个声音（${[].concat(e.at??"没写时间")[0]} 秒）${why}\n  sample 可以用：${ids().join("、")}，或者声音文件的路径\n  type 可以用：${VOICES.join("、")}`)};
  if(e.sample!=null){if(!ids().includes(e.sample)&&!existsSync(resolve(dirname(resolve(cuesFile)),String(e.sample))))fail(`找不到 sample「${e.sample}」`)}
  else if(e.type==null){if(e.duckMusicDb==null)fail("没有写 sample 或 type，会没有声音")}
  else for(const type of [e.type,e.type==="ratchet"&&e.subType].filter(Boolean))if(!VOICES.includes(type))fail(`不认识 type「${type}」`+(ids().includes(type)?"，它是一段录音，要写成 sample":""));
}
const light=e=>["tap","sweep","tail"].includes(e.weight);
const voicePhrases=opts.vo&&spec.events?.some(light)?audio.analyse(opts.vo,{mergeGapMs:120}).phrases:[];
// Light marks belong in the pauses of a voice. Over speech only the heavy ones stay.
const spokenOver=e=>light(e)&&voicePhrases.some(p=>[].concat(e.at).some(t=>t>p.start-.04&&t<p.end+.02));
const muted=(spec.events??[]).filter(spokenOver);
const played=(spec.events??[]).filter(e=>!muted.includes(e));
const expanded=expandEvents(played).filter(e=>e.type!=="group");
// The page may already hold the moments, so picture and sound cannot drift apart.
const groupEvents=played.filter(e=>e?.type==="group");
if(groupEvents.length){
  const ledger=opts.events?JSON.parse(await readFile(opts.events,"utf8")):[];
  const page=new Map((ledger.events??ledger).filter(e=>e.attributes?.soundGroup).map(e=>[e.id,e.attributes.soundGroup]));
  const ids=groupEvents.map(e=>e.id);
  if(new Set(ids).size<ids.length)throw Error("Group ids must be unique");
  for(const e of groupEvents)if(e.at===undefined){
    if(!page.has(e.id))throw Error('Group "'+e.id+'" has no times. Register it on the page with OilKit.events.group, or give at. Known: '+([...page.keys()].join(", ")||"none"));
    const {at,land}=page.get(e.id);
    e.at=at;e.land??=land;
  }
}
// Smooth a section as the difference of two raised-cosine steps. Adjacent
// sections share one ramp, even when shorter than the 180 ms transition.
function applyMusicSections(sections,l,r,coverage){
  if(!Array.isArray(sections))throw Error("Invalid music.sections");
  if(!sections.length)return 0;
  const {coveredFromSec,coveredToSec}=coverage;
  const end=Math.round(coveredToSec*SR),level=new Float32Array(end),pole=new Float32Array(end);
  const step=t=>t<=-.09?0:t>=.09?1:.5+.5*Math.sin(Math.PI*t/.18);
  let last=0,count=0;
  for(const section of sections){
    const {from,to,db=0,lpfHz}=section??{};
    if(![from,to,db].every(Number.isFinite)||from<last||to<=from||
        !Number.isFinite(10**(db/20))||
        (lpfHz!==undefined&&(!Number.isFinite(lpfHz)||lpfHz<=0||lpfHz>=SR/2)))
      throw Error("Invalid or overlapping music.sections");
    last=to;
    if(to<=coveredFromSec||from>=coveredToSec)continue;
    count++;
    const feedback=lpfHz===undefined?0:Math.exp(-2*Math.PI*lpfHz/SR);
    for(let i=Math.max(0,Math.floor((from-.09)*SR));i<Math.min(end,(to+.09)*SR);i++){
      const t=i/SR;
      const weight=(from===0?1:step(t-from))-(to>=coveredToSec?0:step(t-to));
      level[i]+=weight*db;
      pole[i]+=weight*feedback;
    }
  }
  // A zero pole is exact bypass. Keep both channels' states warm between filters.
  let left=0,right=0;
  for(let i=0;i<end;i++){
    left=l[i]+pole[i]*(left-l[i]);
    right=r[i]+pole[i]*(right-r[i]);
    const gain=10**(level[i]/20);
    l[i]=left*gain;r[i]=right*gain;
  }
  return count;
}
let musicCoverage,musicSectionsApplied;
if(spec.music){
  const music={...spec.music};
  if(!opts.vo && music.db===undefined)music.db=-17.5;
  const fade=music.fadeOut===undefined?Math.min(1.2,Math.max(.6,dur*.065)):music.fadeOut;
  if(!Number.isFinite(fade)||fade<0)throw Error("Invalid music.fadeOut");
  const l=new Float32Array(nSamples),r=new Float32Array(nSamples);
  musicCoverage=src.mix({...music,fadeOut:0},l,r,true);
  if(music.sections!==undefined)musicSectionsApplied=applyMusicSections(music.sections,l,r,musicCoverage);
  // After dead silence a sub-heavy beat comes back as a thud, louder than anything it was meant to set off.
  // Films with a hush keep the tune and drop the boom. music.lowCut:false leaves the track as it is.
  if(spec.hush?.length&&music.lowCut!==false)for(const x of [l,r])for(const q of [.5412,1.3066]){
    const w=2*Math.PI*150/SR,c=Math.cos(w),al=Math.sin(w)/(2*q),n=1+al,b0=(1+c)/2/n,b1=-(1+c)/n,a1=-2*c/n,a2=(1-al)/n;
    let x1=0,x2=0,y1=0,y2=0;
    for(let i=0;i<nSamples;i++){const v=x[i],y=b0*v+b1*x1+b0*x2-a1*y1-a2*y2;x2=x1;x1=v;y2=y1;y1=y;x[i]=y}
  }
  const clip=src.clips.at(-1);
  clip.fadeOut=fade;
  clip.edits=clip.edits.replace(/ +0 s$/, " "+fade+" s (cosine)");
  const end=Math.round(musicCoverage.coveredToSec*SR);
  const gain=new Float32Array(nSamples).fill(1);
  for(const event of expanded){
    const automatic=event.duckMusicDb===undefined && music.autoImpactDuck!==false &&
      impacts.has(event.sample) && event.role!=="ambience";
    const db=event.duckMusicDb??(automatic?-4.5:0);
    if(db===0)continue;
    const duration=event.duckDur??(automatic?.16:.18);
    // Keep explicitly authored duckMusicDb envelopes tied to manual J-cuts.
    const preRoll=automatic||event.align==="attack" ? 0 : event.leadSec??0;
    const at=event.duckAt??((event.at??0)-preRoll);
    if(![duration,at,db].every(Number.isFinite)||duration<=0||db>0)throw Error("Invalid impact duck");
    const attack=Math.min(.015,duration/2),release=Math.min(.14,duration-attack);
    const start=at-attack;
    impactDucks.push({at,db,duration,automatic});
    for(let i=Math.max(0,Math.ceil(start*SR));i<Math.min(nSamples,(start+duration)*SR);i++){
      const t=i/SR-start;
      const u=Math.min(1,t/attack,(duration-t)/release);
      gain[i]=Math.min(gain[i],10**(db*(1-Math.cos(Math.PI*u))/40));
    }
  }
  for(let i=0;i<end;i++){
    const t=fade?Math.min(1,(end-1-i)/(fade*SR)):1;
    const level=gain[i]*(.5-.5*Math.cos(Math.PI*t));
    bedL[i]+=l[i]*level;
    bedR[i]+=r[i]*level;
  }
}
// Measure each catalog recording once, before slicing, fades or panning.
let builtins;
const calibration=new Map();
function mixSample(event,left,right){
  builtins??=new Map(localAssets.library().map(c=>[c.id,c]));
  const item=builtins.get(event.sample);
  if(event.align==="attack"){
    if(!Number.isFinite(item?.attackSec))throw Error("Attack alignment requires a catalog sample");
    // attackSec is relative to the catalog trim, before rate conversion.
    const {inSec=item.inSec,outSec=item.outSec,pitchRate=1}=event;
    const offset=item.attackSec+(item.inSec-inSec);
    if(offset<0||outSec!=null&&item.inSec+item.attackSec>=outSec)
      throw Error("Sample trim excludes catalog attack");
    event={...event,leadSec:offset/pitchRate};
  }
  if(!item)return src.mix(event,left,right);
  if(!calibration.has(item.id)){
    const file=localAssets.local(join(kitRoot,"sound-library"),item.file);
    if(localAssets.hash(file)!==item.sha256)throw Error("Catalog hash mismatch "+item.id);
    const bytes=execFileSync("ffmpeg",["-v","error","-protocol_whitelist","file","-i",file,
      "-map","0:a:0","-ar","48000","-ac","2","-f","f32le","-"],{maxBuffer:512*1024**2});
    // The catalog remembers the peak of the whole recording, so a cut one plays at the same level.
    let rawPeak=item.rawPeak??0;
    if(!rawPeak)for(const value of new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4))rawPeak=Math.max(rawPeak,Math.abs(value));
    const normalizationDb=rawPeak>1e-4&&rawPeak<.794?Math.min(18,-2-20*Math.log10(rawPeak)):0;
    calibration.set(item.id,{rawPeak,normalizationDb});
  }
  const level=calibration.get(item.id),db=event.db===undefined?0:event.db;
  if(!Number.isFinite(db)||db>36)throw Error("Invalid sample parameters");
  // Linear gain commutes with slicing and pan. Keep the author's dB in the ledger.
  const applied=Math.min(36-db,level.normalizationDb);
  src.mix({...event,db:db+applied},left,right);
  Object.assign(src.clips.at(-1),{db,rawPeak:level.rawPeak,normalizationDb:applied});
}
const airCount=expanded.filter(e=>e.sample==="air-swish").length;
const advisories=airCount>4?['Repeated sample "air-swish" ('+airCount+' uses). Prefer type: "silk-shift" for transitions.']:[];
for(const note of advisories)console.error("Advisory:",note);
// Weighted events: every timbre is brought to the loudness its weight asks for, as the ear hears it,
// so a deep knock and a thin key differ by meaning and not by recording.
let blows=0;
const WEIGHT={hit:-1.5,mid:-6,sweep:-9,tail:-8,tap:-13};
const weighted=played.some(e=>e.weight);
const heavy=!weighted?0:spec.music?cueGroups.loudness([bedL,bedR],musicCoverage.coveredFromSec,musicCoverage.coveredToSec,.5)+1:-17;
const loneL=weighted?new Float32Array(nSamples):null,loneR=weighted?new Float32Array(nSamples):null;
// Keys and knocks are all tip: up to 20 dB of click over the body. The tip hits the ceiling while the
// blow is still faint, and one such mark holds the whole film down. Shave it, then weigh again.
const CREST=7,SHAVE=12;
function shave(l,r,a,b){
  let peak=0;for(let i=a;i<b;i++)peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]));
  const body=()=>cueGroups.loudest([l,r],a/SR,b/SR);if(!(peak>1e-6))return body();
  const top=Math.max(peak*10**(-SHAVE/20),10**((body()+CREST)/20)),ahead=48,back=Math.exp(-1/(.012*SR));
  if(top>=peak)return body();
  // Gain falls just ahead of the tip and recovers in 12 ms, so the ring behind it is left alone.
  const need=new Float32Array(b-a+ahead).fill(1);
  for(let i=a;i<b;i++){const v=Math.max(Math.abs(l[i]),Math.abs(r[i]));if(v>top)need[i-a]=top/v}
  let g=1;for(let i=a;i<b;i++){let want=1;for(let k=0;k<ahead;k++)if(need[i-a+k]<want)want=need[i-a+k];g=want<g?Math.max(want,g*.9):want-(want-g)*back;const k=Math.min(g,need[i-a]);l[i]*=k;r[i]*=k}
  return body();
}
function addWeighted(event){
  if(!Object.hasOwn(WEIGHT,event.weight))throw Error("weight is one of "+Object.keys(WEIGHT).join(", "));
  const {weight,...plain}=event;
  if(plain.sample==null)addEvent(plain,Object.hasOwn(studioDur,plain.type)?0:undefined,loneL,loneR);else mixSample(plain,loneL,loneR);
  // Some recordings rumble long before they strike. A blow is not heard until it lands.
  if(plain.sample!=null&&weight!=="sweep"){const on=Math.round((plain.at-.015)*SR),ramp=Math.round(.02*SR);for(let i=Math.max(0,on-SR);i<Math.min(on,nSamples);i++){const k=Math.max(0,1-(on-i)/ramp);loneL[i]*=k;loneR[i]*=k}}
  const a=Math.max(0,Math.floor((plain.at-1.1)*SR)),b=Math.min(nSamples,Math.ceil((plain.at+3)*SR));
  if(weight==="hit"&&(["card-drop","bump"].includes(plain.type)||plain.sample==="tape-switch")){
    // Weight without a boom: the middle of the range opens for a moment under the same tip.
    const L=new Float32Array(nSamples),R=new Float32Array(nSamples),own=cueGroups.loudest([loneL,loneR],a/SR,b/SR);
    foley.thicken(L,R,plain.at,1,makeRng(createHash("sha256").update(String(event.id??plain.at)).digest().readUInt32LE()),{dry:plain.sample!=null,turn:blows++});
    const k=10**((own+(plain.sample!=null?0:1.5)-cueGroups.loudest([L,R],a/SR,b/SR))/20);
    // The tip leans into the swell instead of standing in front of it.
    const on=Math.round((plain.at-.004)*SR),g=plain.sample!=null?.8:.5,soft=i=>g*Math.sin(Math.PI/2*Math.max(0,Math.min(1,(i-on)/(.011*SR))));
    for(let i=a;i<b;i++){const q=soft(i);loneL[i]=loneL[i]*q+L[i]*k;loneR[i]=loneR[i]*q+R[i]*k}
  }
  const heard=!spec.music&&!opts.vo&&["hit","mid"].includes(weight)?shave(loneL,loneR,a,b):cueGroups.loudest([loneL,loneR],a/SR,b/SR);
  const k=10**((heavy+WEIGHT[weight]+(event.db??0)-heard)/20);
  for(let i=a;i<b;i++){sfxL[i]+=loneL[i]*k;sfxR[i]+=loneR[i]*k}
  loneL.fill(0,a,b);loneR.fill(0,a,b);
}
for(const [idx,event] of expanded.entries()){
 if(event.weight){addWeighted(event);continue}
 if(event.leadSec!==undefined&&!Number.isFinite(event.leadSec))throw Error('Invalid leadSec');
 if(event.align==="attack"&&event.sample==null)throw Error("Attack alignment requires a catalog sample");
 if(event.sample==null)addEvent(event,Object.hasOwn(studioDur,event.type)?idx:undefined);
 else if(event.role==='ambience')mixSample(event,ambL,ambR);
 else mixSample(event,sfxL,sfxR);
}
let voFoleyGainDb=0;
if(opts.vo&&spec.events?.length){
  let peak=0;
  for(let i=0;i<nSamples;i++)peak=Math.max(peak,Math.abs(sfxL[i]),Math.abs(sfxR[i]));
  const db=20*Math.log10(peak);
  if(db> -24){
    voFoleyGainDb=-24-db;
    const factor=10**(voFoleyGainDb/20);
    for(let i=0;i<nSamples;i++){sfxL[i]*=factor;sfxR[i]*=factor}
  }
}
const duckMode=spec.music?.duckMode??'phrase';
if(!['phrase','continuous'].includes(duckMode))throw Error('Invalid duckMode');
const {mergeGapMs=220,preRollMs=80,releaseMs=200}=spec.music??{};
if(![mergeGapMs,preRollMs,releaseMs].every(v=>Number.isFinite(v)&&v>=0))throw Error('Invalid phrase timing');
const phrases=!opts.vo?[]:duckMode==='continuous'?[{start:0,end:dur}]:audio.analyse(opts.vo,{mergeGapMs}).phrases
  .filter(p=>p.start<dur).map(p=>({...p,end:Math.min(dur,p.end)}));
const gains=audio.duck(phrases,nSamples,duckDb,{preRollMs,releaseMs});
let groups;
if(groupEvents.length){
  let voice=null;
  if(opts.vo){
    const pcm=audio.decode(resolve(opts.vo),2),spoken=audio.analyse(opts.vo).phrases;
    let sum=0,count=0;
    for(const p of spoken)for(let i=2*Math.round(p.start*SR);i<Math.min(pcm.length,2*p.end*SR);i++){sum+=pcm[i]**2;count++}
    voice={rms:10*Math.log10(sum/Math.max(1,count)+1e-9)};
  }
  const fps=Number(opts.fps??60);
  if(!(fps>0))throw Error("Invalid --fps");
  const {key,beats}=musicBeats(dirname(resolve(cuesFile)),spec.music,dur);
  const result=cueGroups.mix(groupEvents,{bed:[bedL,bedR],sfx:[sfxL,sfxR],duration:dur,fps,key,beats,heavy:weighted?heavy:null,tone:opts.tone,voice,
    phrases,foley:expanded.filter(e=>e.role!=="ambience")});
  groups=result.groups;
  for(const note of result.notes){advisories.push(note);console.error("Advisory:",note)}
}
const usage={...(groups?{groups}:{}),...(muted.length?{mutedUnderVoice:muted.map(e=>e.id)}:{}),advisories,voFoleyGainDb,voFoleyCeilingDbfs:opts.vo?-24:null,groove:grooveRes,generator:"oil-audio-kit",schemaVersion:1,clips:src.clips,musicCoverage,musicSectionsApplied,impactDucks,duckMode,phrases,duckDb};

// Full-depth samples exclude attack/release. Count interior pauses that recover
// at least halfway to unity, even when the two short ramps overlap.
function measureBuses(vo){
  let ducked=0,effectiveGaps=0;
  const target=Math.fround(10**(duckDb/20));
  for(let j=1;j<phrases.length&&duckDb<0;j++){
    for(let i=Math.round(phrases[j-1].end*SR);i<phrases[j].start*SR;i++){
      if(gains[i]>=(1+target)/2){effectiveGaps++;break}
    }
  }
  const segments=[],count=Math.min(4,nSamples);
  for(let j=0;j<count;j++){
    const from=Math.floor(j*nSamples/count),to=Math.floor((j+1)*nSamples/count);
    let music=0,voice=0;
    for(let i=from;i<to;i++){
      if(duckDb<0&&gains[i]===target)ducked++;
      music+=(bedL[i]**2+bedR[i]**2)*gains[i]**2;
      if(vo&&2*i+1<vo.length)voice+=vo[2*i]**2+vo[2*i+1]**2;
    }
    const db=sum=>sum?10*Math.log10(sum/(2*(to-from))):null;
    const musicRmsDb=db(music),voRmsDb=db(voice);
    segments.push({fromSec:from/SR,toSec:to/SR,musicRmsDb,voRmsDb,
      musicMinusVoDb:music&&voice?musicRmsDb-voRmsDb:null});
  }
  return {duckDb,duckedRatio:ducked/nSamples,phraseCount:phrases.length,effectiveGaps,segments};
}

// M/S protection on the combined bus before mastering. Preserve a purely
// anti-phase source by recovering its dominant side into the center first.
function protectStereo(l,r){
  const n=l.length,step=240,win=Math.min(4800,n);
  const blocks=Math.ceil(n/step),limits=new Float64Array(blocks+2).fill(1);
  const alpha=1-Math.exp(-2*Math.PI*160/SR);
  let low=0,recovery=0,midPower=0,sidePower=0;
  for(let i=0;i<n;i++){
    const mid=(l[i]+r[i])*.5,side=(l[i]-r[i])*.5;
    low+=alpha*(side-low);
    midPower+=(mid*mid-midPower)/960;
    sidePower+=(side*side-sidePower)/960;
    const target=Math.max(0,1-1.4*Math.sqrt(midPower/(sidePower+1e-20)));
    recovery+=(target-recovery)/240;
    l[i]=mid+recovery*side;
    r[i]=side-low;
  }
  // Bucket every sliding 100 ms window by its end. Interpolate the minimum
  // of all overlapping buckets so every sample respects every window cap.
  let mm=0,ss=0;
  for(let i=0;i<n;i++){
    mm+=l[i]**2;ss+=r[i]**2;
    if(i>=win){mm-=l[i-win]**2;ss-=r[i-win]**2}
    if(i>=win-1 && ss>1e-14 && ss>.72**2*mm){
      const j=Math.floor(i/step);
      limits[j]=Math.min(limits[j],.72*Math.sqrt(Math.max(0,mm)/ss));
    }
  }
  const gain=limits.map((_,j)=>{
    let ceiling=1;
    for(let k=Math.max(0,j-1);k<=Math.min(blocks-1,j+20);k++)ceiling=Math.min(ceiling,limits[k]);
    return ceiling;
  });
  for(let i=0;i<n;i++){
    const j=Math.floor(i/step),u=(i%step)/step;
    const mid=l[i],side=r[i]*(gain[j]+u*(gain[j+1]-gain[j]));
    l[i]=mid+side;r[i]=mid-side;
  }
}

// Float32 stereo WAV writer (zero premature tanh clipping before mixing/mastering)
function writeWavF32(filePath, chL, chR) {
  const n = chL.length;
  const buf = Buffer.alloc(44 + n * 8);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * 8, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(3, 20); // IEEE float
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 8, 28);
  buf.writeUInt16LE(8, 32);
  buf.writeUInt16LE(32, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * 8, 40);
  for (let i = 0; i < n; i++) {
    buf.writeFloatLE(Number.isFinite(chL[i]) ? chL[i] : 0, 44 + i * 8);
    buf.writeFloatLE(Number.isFinite(chR[i]) ? chR[i] : 0, 44 + i * 8 + 4);
  }
  return writeFile(filePath, buf);
}

const tmpDir = await mkdtemp(join(tmpdir(), "oil-audio-v24-"));
try {
  const outAbs = resolve(outWav);
  await mkdir(dirname(outAbs), { recursive: true });
  const usagePath=join(dirname(outAbs),'audio-used.json');
  const existingUsage=await readFile(localAssets.local(dirname(outAbs),'audio-used.json','output'),'utf8')
    .then(s=>JSON.parse(s).generator==="oil-audio-kit").catch(e=>{if(e.code==='ENOENT')return null;return false});
  if((src.clips.length||hasGroove||groups)&&existingUsage===false)throw Error("Refusing to overwrite unknown audio-used.json");
  // Dead silence. Music, ambience and the tails of everything before it are gone within a few hundredths of a
  // second, and what lands at the end of it lands out of nothing. A voice is never cut.
  const hushes=spec.hush??[];
  if(!Array.isArray(hushes)||hushes.some(h=>!Array.isArray(h)||h.length!==2||!h.every(Number.isFinite)||!(h[1]>h[0]&&h[0]>=0&&h[1]<=dur+.01)))throw Error("hush is a list of [from,to] seconds inside the film");
  for(const [from,to] of hushes){
    const a=Math.round(from*SR),out=Math.round(.03*SR),b=Math.min(nSamples,Math.round((to-.004)*SR)),back=Math.round(.004*SR);
    for(let i=a;i<Math.min(nSamples,b+back);i++){const k=i<a+out?.5+.5*Math.cos(Math.PI*(i-a)/out):i<b?0:(i-b)/back;for(const x of [bedL,bedR,ambL,ambR,sfxL,sfxR])x[i]*=k}
  }
  if(opts["sfx-stem"]){
    const stem=resolve(opts["sfx-stem"]);
    if(stem===outAbs) throw Error("Use distinct stem and mix paths");
    await mkdir(dirname(stem),{recursive:true});
    await writeWavF32(stem,sfxL.map((v,i)=>v+ambL[i]),sfxR.map((v,i)=>v+ambR[i]));
  }
  let voWarning = null;

  // Sparse Foley always keeps its authored gain, including ambient sample beds.
  const isFoleyPeakMode = !hasGroove && !spec.music && !opts.vo;

  if (isFoleyPeakMode) {
    const outL=sfxL.map((v,i)=>v+ambL[i]),outR=sfxR.map((v,i)=>v+ambR[i]);
    protectStereo(outL,outR);
    // Measure the unscaled float mix on the limiter's oversampled timebase.
    const rawWav=join(tmpDir,"foley.wav");
    await writeWavF32(rawWav, outL, outR);
    const meter=spawnSync("ffmpeg",["-nostats","-i",rawWav,"-af",
      "aresample=192000:osf=flt,astats=measure_perchannel=none:measure_overall=Peak_level","-f","null","-"],{encoding:"utf8"});
    const match=meter.stderr?.match(/Peak level dB: (-?inf|[-.0-9]+)/);
    if(meter.status!==0||!match)throw Error("Foley peak measurement failed: "+meter.stderr);
    const inputTruePeakDb=match[1]==="-inf"?-Infinity:Number(match[1]);
    // Nothing else is playing, so these sounds are the whole track and must be heard at
    // ordinary listening level. One gain for all of them keeps loud and soft as written.
    // Taps are all tip and little body: up to 9 dB of the tips may meet the limiter, a few
    // thousandths of the film. The rests between them stay as silent as they were.
    const loud=spawnSync("ffmpeg",["-nostats","-i",rawWav,"-af","ebur128=framelog=quiet","-f","null","-"],{encoding:"utf8"}).stderr?.match(/Integrated loudness:\s+I:\s+(-?[\d.]+)/);
    // A scored film lives on the gap between light and heavy, so its tips were shaved one by one already.
    // Only a quiet film still meets the limiter here, and then just its thinnest clicks.
    const acts=expandEvents(spec.events).some(e=>e.role!=="ambience"),aim=opts.lufs!=null?targetLufs:weighted?-20:-18,inputLufs=loud?Number(loud[1]):-70;
    const gainDb=acts&&inputTruePeakDb> -60&&inputLufs> -69
      ?Math.min(aim-inputLufs,(weighted?4:6.5)-inputTruePeakDb):Math.min(0,-3.5-inputTruePeakDb);
    const scale=10**(gainDb/20);
    execFileSync("ffmpeg", [
      "-y", "-v", "error", "-i", rawWav,
      "-af", `aresample=192000:osf=flt,volume=${gainDb}dB,alimiter=limit=0.75:level=disabled:attack=2:release=40:latency=1,aresample=48000,apad,atrim=end_sample=${nSamples}`,
      "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", outAbs,
    ]);
    console.log(JSON.stringify({
      ok: true,
      out: outAbs,
      mode: "foley-peak",
      groovePreset: "none",
      harmony: "none",
      grooveSteps: 0,
      events: (spec.events || []).length,
      hasVo: false,
      inputTruePeakDb,inputLufs,gainDb,
      peakScale: Number(scale.toFixed(3)),
      targetTP: -2.5,
    }));
  } else {
    // Combine groove + sfx cleanly (in --vo mode, duck groove deeply while keeping SFX articulate!)
    const mixL = new Float32Array(nSamples);
    const mixR = new Float32Array(nSamples);

    for (let i = 0; i < nSamples; i++) {
      mixL[i] = (bedL[i]+ambL[i]) * gains[i] + sfxL[i];
      mixR[i] = (bedR[i]+ambR[i]) * gains[i] + sfxR[i];
    }

    const rawWav = join(tmpDir, "raw.wav");
    const srcForNorm=rawWav;
    let voiceBus;
    if (opts.vo) {
      const voAbs = resolve(opts.vo);
      const voDurOut = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", voAbs], { encoding: "utf8" });
      const voDur = Number((voDurOut.stdout || "").trim());
      if (Number.isFinite(voDur) && voDur > dur + 0.15) {
        voWarning = `voiceover (${voDur.toFixed(2)}s) exceeds cues.duration (${dur.toFixed(2)}s) and will be trimmed at ${dur.toFixed(2)}s`;
      }
      const voiceBytes=execFileSync("ffmpeg", [
        "-y", "-v", "error",
        "-i", voAbs, "-filter_complex",
        "[0:a]aresample=48000,aformat=sample_fmts=flt:channel_layouts=stereo[meter]",
        "-map","[meter]","-t",String(dur),"-f","f32le","-",
      ],{maxBuffer:512*1024**2});
      voiceBus=new Float32Array(voiceBytes.buffer,voiceBytes.byteOffset,voiceBytes.length/4);
      for(let i=0;i<Math.min(nSamples,voiceBus.length/2);i++){
        mixL[i]+=voiceBus[2*i];mixR[i]+=voiceBus[2*i+1];
      }
    }
    protectStereo(mixL,mixR);
    await writeWavF32(rawWav,mixL,mixR);
    usage.duckingStats=measureBuses(voiceBus);

    const measureRun = spawnSync(
      "ffmpeg",
      ["-y", "-i", srcForNorm, "-af", `loudnorm=I=${targetLufs}:TP=-3.0:LRA=11:print_format=json`, "-f", "null", "-"],
      { encoding: "utf8" },
    );
    if (measureRun.status !== 0) {
      throw new Error(`ffmpeg loudnorm measure pass failed: ${(measureRun.stderr || "").slice(-300)}`);
    }
    const measureOut = `${measureRun.stdout || ""}\n${measureRun.stderr || ""}`;
    const jsonMatch = measureOut.match(/\{[^{}]*"input_i"[^{}]*\}/);
    const parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : null;
    const allFinite = parsed && ["input_i", "input_tp", "input_lra", "input_thresh", "target_offset"].every((k) => Number.isFinite(Number(parsed[k])));
    if (allFinite) {
      const m = parsed;
      // Dynamic loudnorm fallback can ride up during deliberate rests. For
      // isolated scores use a single measured gain and oversampled peak guard.
      // A rest before a landing is deliberate too, so those mixes take the same single gain.
      const scoreOnly = !opts.vo && (weighted || hushes.length || groups?.some(g=>g.rest) || hasGroove && !spec.music && !spec.events?.length);
      // A second loudness correction would undo catalog RMS matching when
      // auditioning isolated tracks. Explicit LUFS and actual mixes take priority.
      const catalogOnly=spec.music?.track && spec.music.normalize!==false &&
        !opts.vo && !hasGroove && !spec.events?.length && opts.lufs==null;
      // Reserve the same 3 dB headroom for every isolated track before
      // limiting, avoiding disproportionate attenuation of transient-heavy material.
      // A master loudness boost must not undo the VO transient ceiling.
      const masterDb=targetLufs-Number(m.input_i);
      if(opts.vo&&masterDb>0){
        const keep=10**(-masterDb/20);
        for(let i=0;i<nSamples;i++){
          mixL[i]-=(1-keep)*sfxL[i];mixR[i]-=(1-keep)*sfxR[i];
        }
        await writeWavF32(rawWav,mixL,mixR);
      }
      const normalize = opts.vo ? "volume="+masterDb+"dB,aresample=192000" : catalogOnly ? "volume=-3dB,aresample=192000" : scoreOnly ? `volume=${targetLufs-Number(m.input_i)}dB,aresample=192000` :
        `loudnorm=I=${targetLufs}:TP=-3.0:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
      execFileSync("ffmpeg", [
        "-y", "-v", "error", "-i", srcForNorm,
        "-af", `${normalize},alimiter=limit=0.708:level=disabled:attack=2:release=40:latency=1,aresample=48000,apad,atrim=end_sample=${nSamples}`,
        "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", outAbs,
      ]);
      console.log(JSON.stringify({
        ok: true,
        out: outAbs,
        mode: catalogOnly ? "catalog-rms" : "loudnorm",
        ...(catalogOnly ? {masterGainDb:-3} : {}),
        ...(scoreOnly ? { gainMode: "measured-linear" } : {}),
        groovePreset: grooveRes.preset,
        harmony: grooveRes.harmony,
        grooveSteps: grooveRes.steps,
        events: (spec.events || []).length,
        hasVo: !!opts.vo,
        targetLufs:catalogOnly?null:targetLufs,
        measuredInputI: m.input_i,
        targetTP: -3.0,
        ...(voWarning ? { warning: voWarning } : {}),
      }));
    } else {
      execFileSync("ffmpeg", ["-y", "-v", "error", "-i", srcForNorm, "-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2", outAbs]);
      console.log(JSON.stringify({ ok: true, out: outAbs, groovePreset: grooveRes.preset, harmony: grooveRes.harmony, grooveSteps: grooveRes.steps, events: (spec.events || []).length, hasVo: !!opts.vo, mode: "passthrough-silent" }));
    }
  }
  if(src.clips.length||hasGroove||groups||existingUsage||opts.vo&&existingUsage!==false){
    const next=usagePath+'.'+process.pid;
    await writeFile(next,JSON.stringify(usage,null,2)+'\n',{flag:'wx'});
    await rename(next,usagePath);
  }
} finally {
  await rm(tmpDir, { recursive: true, force: true });
}
