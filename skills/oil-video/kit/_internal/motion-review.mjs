// Source times enter here in seconds. The caller maps them to film time once.
export function cutTimes(sheet, registered=[]){
  const rows=Array.isArray(sheet)?sheet:sheet?.events??[];
  return [...(sheet?.cuts??[]),...[...rows,...registered].filter(e=>/^(cut|hardCut|hard-cut)$/i.test(e?.kind??e?.type))]
    .map(e=>typeof e==="number"?e:e?.at??e?.tStart??e?.t??e?.start).filter(Number.isFinite);
}

// Steps are per-frame distances in screen diagonals. A single teleport is
// not a sustained fast run. Never infer a stop from the end of a sample.
export function checkVelocity(steps,fps,cuts=[]){
  const out=[],len=Math.max(6,Math.ceil(.42*fps));
  let run=[],reported=false;
  for(const {f,d} of steps){
    const t=f/fps, v=d*fps;
    if(run.at(-1)?.f!==f-1){run=[];reported=false}
    if(cuts.some(c=>Math.abs(c-t)<=1.5/fps)||v>10){run=[];reported=false;continue}
    const prev=run.slice(-3);
    if(prev.length===3&&Math.min(...prev.map(x=>x.v))>.48&&v<prev[2].v*.22&&prev[2].v>prev[0].v*.65){
      const at=(f-1)/fps;
      out.push({kind:"cliff",start:at,end:t,at,what:at.toFixed(3)+" 秒速度从每秒 "+prev[2].v.toFixed(2)+" 个画面对角线降到 "+v.toFixed(2)+"。"});
    }
    if(v<.17){run=[];reported=false;continue}
    run.push({f,v});
    if(run.length>len)run.shift();
    if(!reported&&run.length===len){
      const speeds=run.map(x=>x.v),avg=speeds.reduce((a,b)=>a+b,0)/len;
      if(Math.max(...speeds)-Math.min(...speeds)<avg*.065){
        const start=(run[0].f-1)/fps;
        out.push({kind:"linear",start,end:t,at:(start+t)/2,what:start.toFixed(3)+"–"+t.toFixed(3)+" 秒几乎匀速平推，速度起伏不到 7%。"});
        reported=true;
      }
    }
  }
  return out;
}

// The camera matrix carries the screen centre back into world space.
// Comparing those points at the average scale removes dependence on origin.
export function cameraSteps(rows,diag){
  return rows.slice(1).map(({f,x,y,z},i)=>{
    const a=rows[i];
    const d=Math.hypot((x-a.x)*Math.sqrt(z*a.z)/diag,(y-a.y)*Math.sqrt(z*a.z)/diag,.5*Math.log(z/a.z));
    return {f,d};
  });
}

const hint=(kind,who,start,end,at,what)=>({kind,who,start,end,at,what,sure:false,size:.9});

// At most a pointer and a light grid remain. Require actual content on
// both sides, so leaders, white cards held for reading and fades out pass.
export function checkFrames({tone,ink,diff,fps},stop,cuts=[]){
  const out=[],blank=tone.map((m,f)=>{
    let dark=0;
    for(let i=0;i<ink[f].length;i++)
      if(Math.min(m[3*i],m[3*i+1],m[3*i+2])<246||ink[f][i]>3)dark++;
    return dark/ink[f].length;
  });
  const reach=Math.ceil(fps*.25);
  for(let i=1;i<blank.length-1;i++){
    if(blank[i]>.015||blank[i-1]<=.015)continue;
    let j=i+1;
    while(j<blank.length&&blank[j]<=.015)j++;
    if(j-i<=Math.ceil(fps*.35)&&blank.slice(Math.max(0,i-reach),i).some(d=>d>.08)&&
      blank.slice(j,j+reach).some(d=>d>.08)&&!cuts.some(c=>c>=(i-1)/fps&&c<=(j+1)/fps)){
      out.push(hint("white","画面",i/fps,(j-1)/fps,i/fps,i+" 帧起连续 "+(j-i)+" 帧近乎全白，前后都有主体。"));
    }
    i=j-1;
  }
  if(Number.isFinite(stop)){
    const first=Math.max(0,Math.ceil((stop+.04)*fps)),end=Math.min(diff.length,Math.ceil((stop+.46)*fps));
    const moving=[];
    for(let i=first;i<end;i++)if(diff[i].filter(d=>d>2).length>=diff[i].length*.04)moving.push(i);
    if(moving.length>=Math.max(2,.08*fps)){
      const at=moving[0]/fps;
      out.push(hint("rest","停住",at,moving.at(-1)/fps,at,"节奏表标记停住，"+at.toFixed(3)+" 秒起还有 "+moving.length+" 帧明显变化。"));
    }
  }
  return out;
}

// Match the same sound only, not the nearest unrelated click in the mix.
// Ambiguous repeated samples and deliberately rescored rhythm lines abstain.
// In an isolated stem a compact attack has a measurable energy peak.
// Skip sustained swells, overlaps, silence and windows at file boundaries.
function attack(wave,t){
  const centre=Math.round(t*200),energy=[];
  if(centre<40||(centre+41)*80>wave.length)return;
  for(let i=centre-40;i<=centre+40;i++){
    let sum=0;
    for(let j=i*80;j<(i+1)*80;j++)sum+=wave[j]**2;
    energy.push(sum/80);
  }
  const peak=Math.max(...energy),i=energy.indexOf(peak);
  if(peak<1e-6||i<3||i>77||energy.some((v,j)=>Math.abs(j-i)>8&&v>peak*.3))return;
  return (centre+i-40+.5)/200;
}

export function checkSync(sounds,cues,map,duration,wave){
  const out=[];
  for(const e of sounds){
    if(!/^(move|camera|stack|drop|flip|grow|draw)-/.test(e.id))continue;
    const at=(e.at-map.start)*map.slow;
    if(at<0||at>=duration)continue;
    const matches=(cues?.events??[]).filter(c=>!c.loop&&!c.weight&&
      (c.sample??c.type)===(e.sample??e.type)&&Math.abs(c.at-e.at)<.35);
    if(matches.length!==1||sounds.some(s=>s!==e&&s.sample===e.sample&&Math.abs(s.at-matches[0].at)<.35))continue;
    const target=matches[0].at;
    const isolated=wave&&!cues.events.some(c=>c!==matches[0]&&Math.abs(c.at-target)<.4);
    const peak=isolated?attack(wave,target):undefined;
    const heard=((peak??target)-map.start)*map.slow,delta=heard-at;
    if(heard<0||heard>=duration||Math.abs(delta)<=.055)continue;
    const mark=/^(move|camera)-/.test(e.id)?"动作重音":"落点";
    out.push(hint("sync",e.sample??e.id,Math.min(heard,at),Math.max(heard,at),at,
      mark+"在 "+at.toFixed(3)+" 秒，"+(peak==null?"音效单":"音效轨峰值")+"在 "+heard.toFixed(3)+" 秒，"+(delta>0?"晚":"早")+Math.round(1000*Math.abs(delta))+" 毫秒。"));
  }
  return out;
}

// Keep pointers out of the stage's subject count. Their small size requires
// an independent hold test, measured against the start, not the last frame.
export function checkCursorEdges(samples,fps,W,H){
  const runs=new Map(),out=[];
  for(const {id,f,x,y,w,h} of samples){
    const vw=Math.min(W,x+w)-Math.max(0,x),vh=Math.min(H,y+h)-Math.max(0,y);
    if(Math.min(vw,vh)<1.5||w>W*.35||h>H*.35)continue;
    const part=vw*vh/(w*h);
    if(part<.02||part>.6)continue;
    const prev=runs.get(id);
    if(!prev||prev.last!==f-1||Math.hypot(x-prev.x,y-prev.y,w-prev.w,h-prev.h)>.75){
      runs.set(id,{first:f,last:f,x,y,w,h});
      continue;
    }
    prev.last=f;
    if(f-prev.first<Math.max(2,Math.ceil(.3*fps)))continue;
    if(!prev.hit){
      const side=vw/w<vh/h?(x<0?"左":"右"):(y<0?"上":"下");
      prev.hit={first:prev.first,last:f,what:"光标停在画面"+side+"边缘，外框仅 "+Math.round(part*100)+"% 可见。"};
      out.push(prev.hit);
    }
    prev.hit.last=f;
  }
  return out;
}

// Inspect actual holds, including a page that has no moving frames at all.
// Skip full-bleed media, scene wrappers and purposeful scroll viewports.
export function checkLayout({shots,items,rate,width:W,height:H}){
  const out=[],runs=new Map(),settle=Math.max(2,Math.ceil(rate*.3));
  shots.forEach((rows,i)=>{
    const words=[];
    for(const r of rows){
      const [id,x,y,w,h,op,px]=r,item=items[id];
      if(op<.75||item.cropped)continue;
      const showW=Math.min(W,x+w)-Math.max(x,0),showH=Math.min(H,y+h)-Math.max(y,0);
      if(showW<=0||showH<=0)continue;
      const part=showW*showH/(w*h);
      if(item.text&&px>=58&&part>.85&&item.words?.length>=3)words.push(r);
      if(part<.06||part>.58||w*h<W*H*.008||w>W*.8||h>H*.8||
         !(item.art||item.fill||item.text))continue;
      const last=runs.get(id),count=last?.i===i-1&&Math.hypot(x-last.x,y-last.y,w-last.w,h-last.h)<2?last.count+1:1;
      runs.set(id,{x,y,w,h,i,count});
      if(count===settle){
        const start=(i-count+1)/rate;
        out.push(hint("edge",item.sel||item.words||item.tag,start,i/rate,start,
          "停住后只有 "+Math.round(part*100)+"% 留在画面边缘。"));
      }
    }
    const top=words.sort((a,b)=>b[6]-a[6])[0];
    if(!top)return;
    const peer=words.slice(1).find(r=>r[6]>.78*top[6]&&
      Math.hypot((r[1]+r[3]/2-top[1]-top[3]/2)/W,(r[2]+r[4]/2-top[2]-top[4]/2)/H)>.36);
    if(!peer)return;
    const key="text"+[top[0],peer[0]].sort().join("-"),last=runs.get(key),count=last?.i===i-1?last.count+1:1;
    runs.set(key,{i,count});
    if(count===settle){
      const start=(i-count+1)/rate;
      out.push(hint("focus","大字",start,i/rate,start,
        "「"+items[top[0]].words.slice(0,12)+"」与「"+items[peer[0]].words.slice(0,12)+"」分居两处，字号接近。"));
    }
  });
  return out;
}
