// Match explicit logo/icon names, never a generic screenshot or a wordmark
// on its own. A library match is a review suggestion, not proof of provenance.
const norm=s=>String(s??"").toLowerCase().replace(/^lib:/,"").replace(/[\s_.-]+/g,"");
const icon=/logo|icon|图标|徽标|标志/i;
export function openingLogo({title,scenes,all=[]},library,listed=[]){
  const first=scenes?.[0];
  if(!first||!library.length)return;
  const subject=[title,first.title,first.say,first.text,first.see].join(" ");
  const candidates=[];
  for(const item of library){
    const identity=[item.id,item.name,...item.tags??[]].join(" ");
    if(item.kind!=="logo"&&!icon.test(identity)||/wordmark|字标|[-_]mark(?: |$)/i.test(identity))continue;
    const keys=[item.id,item.name].map(x=>norm(x).replace(/官方|品牌|logo|icon|图标|徽标|标志/gi,""))
      .filter(x=>x.length>1&&!/^(app|ui|产品|应用)$/.test(x));
    // Don't match a short Latin name in the middle of another product.
    const key=keys.find(k=>/^[a-z0-9]+$/.test(k)
      ?new RegExp("(^|[^a-z0-9])"+[...k].join("[ _.-]*")+"(?![a-z0-9])","i").test(subject)
      :norm(subject).includes(k));
    if(key)candidates.push({item,key});
  }
  const match=candidates.sort((a,b)=>b.key.length-a.key.length)[0];
  if(!match)return;
  const {item,key}=match;
  const names=new Set([item.id,item.name,...listed.filter(x=>norm(x.library)===norm(item.id)).map(x=>x.id)].map(norm));
  const used=s=>[s.use??[]].flat().some(u=>names.has(norm(u.id??u)));
  if(used(first)||used({use:all}))return;
  const later=scenes.findIndex(used),mention=scenes.findIndex(s=>norm(s.say).includes(key));
  const note="素材库有 "+item.name+"，"+(later>0?"分镜到第 "+(later+1)+" 幕才用。":"首幕未列出。")+"对照开头和首次提及时的画面，核实官方来源，再决定是否提前露出。";
  return {id:item.id,key,note,mention};
}

// Keep craft prompts out of the material shelf and of the text a viewer reads.
export function reviewBoard({scenes,avoid}){
  const value=v=>typeof v==="string"&&!/^(?:无|没有|清场|无承接|none|-+|—+)$/i.test(v.trim())?v.trim():"";
  const structured=scenes.some(s=>["shot","cause","avoid","cutReason"].some(k=>k in s))||avoid!=null;
  const warnings=[],add=(code,scene,detail)=>warnings.push({code,scene,detail});
  const flat=s=>s&&(!s.replace(/标题|文字|文案|卡片|逐页|逐个|依次|先后|整屏|图片|静态|原地|出现|切换|淡入|淡出|展示|显示|换页|清场|换字|不动|静止|[，。 、]/g,"")||/^(fade( in| out)?|static)$/i.test(s));
  let prior="",run=0;
  for(const [i,s] of scenes.entries()){
    const n=i+1,shot=value(s.shot).replace(/景$/,"").toLowerCase(),cause=value(s.cause),move=value(s.move);
    if(structured){
      const missing=[!shot&&"shot",!cause&&"cause",!value(avoid)&&!value(s.avoid)&&"avoid"].filter(Boolean);
      if(missing.length)add("incomplete",n,"还没写 "+missing.join("、")+"。补上这一幕的取舍，见分镜说明。");
    }
    if(flat(cause||move)||(!cause&&!move&&(structured||s.text?.length&&!s.see&&!s.use?.length))||
       cause&&(cause===value(s.avoid)||cause===value(avoid)))
      add("slide",n,"像翻幻灯片。盖住文案，谁做了什么，留下什么变化？");
    if(i&&!value(s.keep)&&!value(s.cutReason))add("handoff",n,"上幕清掉后视线会断。留住物件、形状或运动方向，有意断开就写 cutReason。");
    run=shot&&prior===shot?run+1:1;
    if(run===3)add("same-shot",n,"第 "+(n-2)+" 到 "+n+" 幕景别相同。考虑推近因果细节或退远看影响，刻意重复时检查破格的那一下。");
    prior=shot;
  }
  return warnings;
}
