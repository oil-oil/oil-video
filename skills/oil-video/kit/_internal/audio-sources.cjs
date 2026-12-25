const {local,hash,library}=require('./local-assets.cjs');
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require("./run.cjs");
const tonality=require('./tonality.cjs');
const SR=48000;
const energies=['low','medium','high'];
function musicLibrary(){
 const {items}=JSON.parse(fs.readFileSync(local(require('./paths.cjs'),'music-library/catalog.json'),'utf8'));
 const tracks=items.filter(i=>i.reviewed===true);
 const ids=new Set();
 for(const i of tracks){
  if(![i.id,i.file,i.title,i.author,i.license,i.sourceUrl].every(v=>typeof v==='string'&&v.trim())||
     !/^[a-f0-9]{64}$/.test(i.sha256)||!energies.includes(i.energy)||ids.has(i.id)||
     ![i.bpm,i.durationSec].every(v=>Number.isFinite(v)&&v>0)||!i.mood||i.sectionsHint==null)
   throw Error('Invalid reviewed music metadata '+i.id);
  ids.add(i.id);
 }
 return tracks;
}
function musicSearch(o){
 const min=Number(o['bpm-min']??0),max=Number(o['bpm-max']??Number.MAX_VALUE),limit=Number(o.limit??6);
 if(!Number.isFinite(min)||min<0||!Number.isFinite(max)||max<min||!Number.isInteger(limit)||limit<1||
    o.energy!==undefined&&!energies.includes(o.energy))throw Error('Invalid music-search filters');
 const matches=musicLibrary().filter(i=>i.bpm>=min&&i.bpm<=max&&(!o.energy||i.energy===o.energy)&&
  String(i.mood).toLowerCase().includes((o.mood??'').trim().toLowerCase())).slice(0,limit)
  .map(({id,title,mood,bpm,durationSec,nativeRmsDb,midHighPct,sectionsHint,license,author,sourceUrl,key})=>
   ({id,title,mood,bpm,...(key?{key:key.pitched?key.home+(key.minor?' minor':' major'):'unpitched'}:{}),durationSec,nativeRmsDb,midHighPct,sectionsHint,license,author,sourceUrl}));
 return matches.length?{matches}:{matches,note:'no-match'};
}
function search(o){
 const query=(o.query||'').toLowerCase().trim().split(/\s+/).filter(Boolean);
 const limit=Number(o.limit??5);
 if(!Number.isInteger(limit)||limit<1)throw Error('Bad limit');
 const exclude=o.exclude?fs.readFileSync(local(path.dirname(path.resolve(o.exclude)),path.basename(o.exclude)),'utf8'):'';
 const json=exclude.trimStart().startsWith("{");
 let ids=new Set(exclude.split(/[^\w-]+/));
 if(json){
  const x=JSON.parse(exclude);
  ids=new Set((x.items||x.clips||[]).filter(i=>i.usedInFinal!==false).flatMap(i=>[i.id,i.catalogId,i.sha256,i.sourceUrl,path.parse(i.localPath||'').name]));
 }
 const matches=library().filter(i=>!ids.has(i.id)&&!ids.has(i.sha256)&&!ids.has(i.page)&&
  (json||!exclude.includes(i.page)&&!exclude.includes(i.url))&&
  ['material','action','energy'].every(k=>!o[k]||o[k].toLowerCase()===i[k])&&
  query.every(q=>[...i.tags,i.material,i.action,i.id].includes(q))).slice(0,limit);
 return matches.length?{matches}:{matches,note:'no-match'};
}
function decode(file,channels=1,rate=1){
 const buf=execFileSync('ffmpeg',['-v','error','-protocol_whitelist','file','-i',file,'-map','0:a:0',
  '-af','aresample=48000,asetrate='+Math.round(SR*rate)+',aresample=48000','-ac',String(channels),'-f','f32le','-'],{maxBuffer:512*1024**2});
 return new Float32Array(buf.buffer,buf.byteOffset,buf.length/4);
}
// 10 ms RMS windows, no fixed tempo prior. Require both stable intervals and phase lock.
function analyse(file,{mergeGapMs=220}={}){
 const pcm=decode(local(path.dirname(path.resolve(file)),path.basename(file)));
 const env=[];
 let peak=0;
 for(let i=0;i<pcm.length;i+=480){
  let s=0;
  for(let j=i;j<Math.min(i+480,pcm.length);j++)s+=pcm[j]**2;
  const v=Math.sqrt(s/480);
  peak=Math.max(peak,v);env.push(v);
 }
 const duration=pcm.length/SR,quietSpans=[],phrases=[],onsets=[];
 let quiet=null;
 for(let i=0;i<=env.length;i++){
  if(i<env.length&&env[i]<=Math.max(.0001,peak*.018)){quiet??=i;continue}
  if(quiet!==null&&i-quiet>=12)quietSpans.push({start:quiet/100,end:Math.min(duration,i/100)});
  quiet=null;
  if(i===env.length)break;
  const p=phrases.at(-1);
  if(p&&(i===p.end||(i-p.end)*10<mergeGapMs))p.end=i+1;
  else phrases.push({start:i,end:i+1});
  const strength=(env[i]-(env[i-1]||0))/peak;
  if(strength>.12){
   const last=onsets.at(-1);
   if(!last||i/100-last.time>.085)onsets.push({time:i/100,strength});
   else if(strength>last.strength)Object.assign(last,{time:i/100,strength});
  }
 }
 for(const p of phrases){p.start/=100;p.end=Math.min(duration,p.end/100)}
 const gaps=onsets.slice(1).map((p,i)=>p.time-onsets[i].time).sort((a,b)=>a-b);
 const period=gaps[Math.floor(gaps.length/2)];
 let confidence=0;
 if(gaps.length>=6&&period>=.25&&period<=1.5){
  const mean=(onsets.at(-1).time-onsets[0].time)/gaps.length;
  const lock=onsets.filter((p,i)=>Math.abs(p.time-onsets[0].time-i*mean)<.035).length/onsets.length;
  confidence=Math.min(lock,gaps.filter(d=>Math.abs(d-period)<.03).length/gaps.length);
 }
 const bpm=confidence>=.85?Number((60*gaps.length/(onsets.at(-1).time-onsets[0].time)).toFixed(2)):null;
 return {duration,onsets,quietSpans,phrases,confidence,bpm,beats:bpm?onsets.map(({time})=>({time,confidence})):[]};
}
// Key and beat of the chosen music. Catalog tracks carry theirs; the author's own file is measured once here.
function musicProfile(root,{track,file,inSec=0}){
 const c=track===undefined?null:musicLibrary().find(i=>i.id===track);
 if(c?.key)return {key:c.key,beat:c.beat??null,trackSec:c.durationSec};
 const path_=c?local(path.join(require('./paths.cjs'),'music-library'),c.file):local(root,file);
 const read=(...cut)=>{
  const buf=execFileSync('ffmpeg',['-v','error','-protocol_whitelist','file',...cut,'-i',path_,'-map','0:a:0','-ac','1','-ar',String(tonality.RATE),'-f','f32le','-'],{maxBuffer:512*1024**2});
  return new Float32Array(buf.buffer,buf.byteOffset,buf.length/4);
 };
 const pcm=read(),part=pcm.subarray(Math.round(inSec*tonality.RATE)).subarray(0,60*tonality.RATE);
 const beat=tonality.beats(part,c?.bpm);
 return {key:tonality.key(part),beat:beat&&{...beat,firstBeatSec:beat.firstBeatSec+inSec},trackSec:pcm.length/tonality.RATE};
}
function duck(phrases,n,db,{preRollMs=80,releaseMs=200}={}){
 const pre=preRollMs/1000,post=releaseMs/1000;
 const gain=new Float32Array(n).fill(1),target=10**(db/20);
 for(const {start,end} of phrases){
  for(let i=Math.max(0,Math.floor((start-pre)*SR));i<Math.min(n,(end+post)*SR);i++){
   const t=i/SR,u=Math.min(1,t<start?(pre?(start-t)/pre:1):t>end?(post?(t-end)/post:1):0);
   const g=target+(1-target)*(.5-.5*Math.cos(u*Math.PI));
   gain[i]=target<=1?Math.min(gain[i],g):Math.max(gain[i],g);
  }
 }
 return gain;
}
function sources(root,n){
 const clips=[],cache=new Map();
 let catalog;
 function mix(e,L,R,music=false){
  const track=music&&e.track!==undefined;
  const c=music?(track&&musicLibrary().find(i=>i.id===e.track)):(catalog??=library()).find(i=>i.id===e.sample);
  if(track&&(!c||e.file!==undefined))throw Error('Expected one reviewed music.track or music.file');
  const file=c?local(path.join(require('./paths.cjs'),music?'music-library':'sound-library'),c.file):local(root,music?e.file:e.sample);
  const {at=0,pan=0,pitchRate=1,db=0,inSec=c?.inSec??0,outSec=c?.outSec,fadeIn=c?.fadeIn??0,fadeOut=c?.fadeOut??.005}=e;
  if(![at,pan,pitchRate,db,inSec,fadeIn,fadeOut].every(Number.isFinite)||Math.abs(pan)>1||
    pitchRate<.5||pitchRate>2||inSec<0||fadeIn<0||fadeOut<0||at<0||at*SR>=n||
    (outSec!=null&&(!Number.isFinite(outSec)||outSec<=inSec))||db>36||
    (!music&&!['action','ambience'].includes(e.role??'action')))throw Error('Invalid sample parameters');
  // A few recordings carry a rumble under the part worth hearing, or a sting over it. The catalog says where to cut. lowCut:false plays them raw.
  const cut=!music&&e.lowCut!==false&&c?.lowCutHz||0,key=JSON.stringify([file,pitchRate,cut]);
  if(!cache.has(key)){
   const sha256=hash(file);
   if(c&&c.sha256!==sha256)throw Error('Catalog hash mismatch '+c.id);
   const pcm=decode(file,2,pitchRate);
   if(cut){
    const most=l=>{let m=1e-9;for(const v of l)m=Math.max(m,Math.abs(v));return m},was=most(pcm),shape=require('./foley.cjs').pass;
    for(const side of [0,1]){const x=new Float32Array(pcm.length/2);for(let i=0;i<x.length;i++)x[i]=pcm[2*i+side];shape(x,cut,true);if(c.highCutHz)shape(x,c.highCutHz,false);for(let i=0;i<x.length;i++)pcm[2*i+side]=x[i]}
    // What was taken out may be made up for, but never past the peak it came with.
    const k=Math.min(10**((c.trimDb??0)/20),was/most(pcm));for(let i=0;i<pcm.length;i++)pcm[i]*=k;
   }
   cache.set(key,{sha256,pcm});
  }
  const {sha256,pcm}=cache.get(key);
  const leadSec=music?0:e.leadSec??0;
  // A shipped recording may be a cut of the original. Times always mean the original's own seconds.
  const from=c?.startsAtSec??0,total=pcm.length/2*pitchRate/SR;
  if(from&&(inSec<from||(outSec??0)>from+total+.001)||c?.sourceSha256&&outSec>from+total+.001)
   throw Error(`${c.id} only keeps ${from.toFixed(2)}–${(from+total).toFixed(2)} s of the original recording. Use that range, or download the full file from ${c.page} and pass its path as sample`);
  const start=Math.round((at-leadSec)*SR),a=Math.round((inSec-from)*SR/pitchRate);
  const b=outSec==null?pcm.length/2:Math.round((outSec-from)*SR/pitchRate);
  const span=Math.min(b,pcm.length/2)-a;
  const ambience=!music&&e.role==='ambience';
  if(music&&((e.mode!==undefined&&!['continuous','excerpt'].includes(e.mode))||
     (e.loop!==undefined&&typeof e.loop!=='boolean')||
     (e.normalize!==undefined&&typeof e.normalize!=='boolean')||
     (e.endSec!=null&&(!Number.isFinite(e.endSec)||e.endSec<=at))))throw Error('Invalid music options');
  const loop=music?e.loop===true||e.mode==='continuous':ambience&&e.loop===true;
  const until=music&&e.endSec!=null?Math.min(n,Math.round(e.endSec*SR)):n;
  const duration=ambience?e.duration:undefined;
  if(!Number.isFinite(leadSec)||start>=n||
    (duration!==undefined&&(!Number.isFinite(duration)||duration<=0))||
    (ambience&&e.loop!==undefined&&typeof e.loop!=='boolean'))throw Error('Invalid event timing');
  const len=Math.min(until-start,loop?Infinity:span,duration===undefined?Infinity:Math.round(duration*SR));
  if(span<=0||len<=Math.max(0,-start))throw Error('Empty sample');
  const drops=music&&e.drops!==undefined?e.drops:[];
  const envelope=dropEnvelope(drops,"music");
  let coverage;
  if(music){
   const coveredFromSec=start/SR,coveredToSec=(start+len)/SR,uncoveredTailSec=(n-start-len)/SR;
   const outOfRangeDrops=drops.filter(([from,to])=>from<coveredFromSec||to>coveredToSec);
   const missed=outOfRangeDrops.find(([from])=>from>=coveredToSec);
   if(!loop&&e.mode!=='excerpt'&&e.loop!==false&&uncoveredTailSec>1.5&&missed)
    throw Error(`Music ends at ${+coveredToSec.toFixed(3)}s before drop at ${missed[0]}s; set music.loop=true or trim drops`);
   coverage={mode:loop?'continuous':e.mode??'once',loop,trackDurationSec:pcm.length*pitchRate/(2*SR),
    coveredFromSec,coveredToSec,projectDurationSec:n/SR,uncoveredTailSec,outOfRangeDrops};
  }
  // Crossfade the tail into the next head, consuming each overlap just once.
  const overlap=loop?Math.min(960,Math.floor(span/4)):0;
  const normalizationDb=track&&e.normalize!==false&&Number.isFinite(c.nativeRmsDb)
    ?Math.max(-12,Math.min(12,-16-c.nativeRmsDb)):0;
  const level=10**((db+normalizationDb)/20);
  for(let i=Math.max(0,-start);i<len;i++){
   const t=start+i;
   const g=level*envelope(t)*Math.min(1,fadeIn?i/(fadeIn*SR):1,fadeOut?(len-1-i)/(fadeOut*SR):1);
   const offset=i<span?i:overlap+(i-span)%(span-overlap);
   const j=2*(a+offset),head=offset-span+overlap;
   let left=pcm[j],right=pcm[j+1];
   if(head>=0&&i-head+overlap<len){
    const k=2*(a+head),phase=Math.PI*.5*head/overlap;
    const incoming=music?Math.sin(phase):Math.sin(phase)**2;
    const outgoing=music?Math.cos(phase):1-incoming;
    left=left*outgoing+pcm[k]*incoming;
    right=right*outgoing+pcm[k+1]*incoming;
   }
   L[t]+=left*g*Math.min(1,1-pan);
   R[t]+=right*g*Math.min(1,1+pan);
  }
  const end=inSec+Math.min(span,len)*pitchRate/SR;
  clips.push({catalogId:c?.id,localPath:c?undefined:path.relative(local(root,".","dir"),file),sha256,role:music?'music':e.role??'action',at,inSec,
   ...(leadSec?{leadSec,startSec:start/SR}:{}),...(loop||duration!==undefined?{loop,duration:len/SR}:{}),
   ...(track?{normalizationDb}:{}),...(drops.length?{drops}:{}),outSec:end,db,pan,pitchRate,fadeIn,fadeOut,
   edits:`clip ${inSec}–${end.toFixed(4)} s, rate ${pitchRate}, ${db} dB, pan ${pan}, fades ${fadeIn} + ${fadeOut} s`});
  return coverage;
 }
 return {mix,clips};
}
module.exports={decode,musicProfile,musicLibrary,musicSearch,dropEnvelope,sources,search,analyse,duck};

// Both beds use project sample indices. Take the minimum even during overlapping ramps.
function dropEnvelope(drops,name,duration){
  if(!Array.isArray(drops))throw Error('Invalid '+name+'.drops');
  const windows=drops.map(d=>{
   if(!Array.isArray(d)||d.length<2||d.length>3||!d.every(Number.isFinite)||
      d[0]<0||d[1]<=d[0]||d[2]>0||(name==="groove"&&d[1]>duration))throw Error('Invalid '+name+'.drops interval');
   return [d[0]*SR,d[1]*SR,10**((d[2]??-48)/20)];
  });
  if(!windows.length)return ()=>1;
  return t=>{
   let envelope=1;
   for(const [from,to,floor] of windows){
    const u=Math.max(0,(from-t)/(.06*SR),(t-to)/(.08*SR));
    if(u<1)envelope=Math.min(envelope,floor+(1-floor)*(.5-.5*Math.cos(Math.PI*u)));
   }
   return envelope;
  };
}
