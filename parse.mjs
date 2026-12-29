const compact=s=>s.trim().replace(/\u3000/g,' ').replace(/\s+/g,' ');
const chapter=/^(?:(?:第\s*[〇零一二兩两三四五六七八九十百千萬万0-9０-９]+\s*[章回節节卷部](?![的了是在中]))|(?:ch(?:apter)?\.?\s*[0-9]+\b)|(?:序章|楔子|前言|後記|后记|尾聲|尾声|番外|終章|终章|正文完)(?=$|[：:、．.（(【〔「　\s〇零一二兩两三四五六七八九十百千0-9０-９]))(?!.{54})/i;
const cjk=/[\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/;
const concat=(a,b)=>a&&b&&!(cjk.test(a.at(-1))||cjk.test(b[0]))?a+' '+b:a+b;
const numeric=/^(?:第\s*)?[-–—·]?\s*\d+\s*(?:(?:\/|共)\s*\d+)?\s*(?:頁|页)?\s*[-–—·]?$/;
const median=a=>a.length?[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)]:0;
export function linesFrom(items){
 const ls=[];let l;
 for(const i of items){
  if(typeof i.str!=='string')continue;
  const [, , ,d,x,y]=i.transform, h=i.height||Math.abs(d)||10;
  if(i.str.trim()){
   if(!l||Math.abs(y-l.y)>Math.max(2,h*.45)){l={s:'',x,y,h,end:x};ls.push(l);}
   const gap=x-l.end;
   l.s+=l.s&&gap>h*.2&&!/\s$/.test(l.s)&&!/^\s/.test(i.str)?' '+i.str:i.str;
   l.end=x+i.width;
  }
  if(i.hasEOL)l=null;
 }
 return ls;
}
export function makeChapters(pages){
 const seen=new Map();
 for(const page of pages){
  if(page.length<4)continue;
  for(const k of new Set([page[0],page.at(-1)].map(a=>compact(a.s)))) if(k.length<=75&&!chapter.test(k))seen.set(k,(seen.get(k)||0)+1);
 }
 let out=[], part={title:'正文',paras:[]}, p='',prev=null;
 const flush=()=>{if(p.trim())part.paras.push(p.trim());p='';};
 const push=()=>{flush();if(part.paras.length||part.title!=='正文')out.push(part);};
 for(const [pageNo,raw] of pages.entries()){
  const page=raw.filter((l,i)=>{
   if(i!==0&&i!==raw.length-1)return true;
   const k=compact(l.s),justPage=numeric.test(k)&&Number((k.match(/\d+/)||[])[0])>=1;
   return !(raw.length>=3&&(justPage||(seen.get(k)||0)>=Math.max(3,Math.ceil(pages.length*.36))));
  });
  const left=median(page.map(l=>l.x));
  const right=median(page.filter(l=>l.s.trim().length>12).map(l=>l.end));
  const bodyHeight=median(page.filter(l=>!chapter.test(compact(l.s))).map(l=>l.h));
  const step=median(page.slice(1).map((l,i)=>Math.abs(l.y-page[i].y)).filter(d=>d>3&&d<45));
  for(const [lineNo,l] of page.entries()){
   const s=compact(l.s);if(!s)continue;
   if(s.length<=56&&chapter.test(s)&&!/[.．…·]{3,}\s*\d+$/.test(s)){
    const normal=v=>v.replace(/\s+/g,'');
    if(pageNo>0&&lineNo===0&&bodyHeight&&l.h<bodyHeight*.96&&normal(part.title)===normal(s))continue;
    push();part={title:s,paras:[]};prev=null;continue;
   }
   const indent=/^[\s\u3000]{2,}/.test(l.s)||l.x>left+l.h*.75;
   const gap=prev&&prev.pageNo===pageNo&&step&&Math.abs(prev.y-l.y)>step*1.48;
   const short=prev&&prev.right&&prev.end<prev.right-prev.h*3&&/[。！？!?」』”…]$/.test(p);
   if(indent||gap||short||/^\s*[＊*◆]{2,}\s*$/.test(s))flush();
   p=concat(p,s);
   prev={...l,right,pageNo};
  }
 }
 push();
 if(!out.some(c=>c.paras.join('').length))return [];
 return out;
}
