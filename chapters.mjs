const digits='零一二三四五六七八九';
const unit4=['','十','百','千'], big=['','萬','億','兆'];
function under10k(n){
 let s='',gap=false;
 for(let i=3;i>=0;i--){const d=Math.floor(n/(10**i))%10;if(d){if(gap)s+='零';s+=digits[d]+unit4[i];gap=false;}else if(s)gap=true}
 return s;
}
export function ordinal(n){
 if(!Number.isSafeInteger(n)||n<1)return String(n);
 let s='',gap=false;
 for(let i=3;i>=0;i--){const g=Math.floor(n/(10000**i))%10000;
  if(g){if(s&&(gap||g<1000))s+='零';s+=under10k(g)+big[i];gap=false}
  else if(s)gap=true;
 }
 return s.replace(/^一十/,'十');
}
export const titleKey=s=>String(s).normalize('NFKC').toLocaleLowerCase('zh-Hant').replace(/\s+/g,'');
export function labelsFor(chapters){
 const counts=new Map(), seen=new Map();
 for(const {title} of chapters){const k=titleKey(title);counts.set(k,(counts.get(k)||0)+1)}
 return chapters.map(({title})=>{
  const k=titleKey(title);if(counts.get(k)===1)return title;
  const n=(seen.get(k)||0)+1;seen.set(k,n);return title+'（'+ordinal(n)+'）';
 });
}
export function findChapters(labels,query){
 const terms=String(query).normalize('NFKC').trim().split(/\s+/).map(titleKey).filter(Boolean);
 return labels.flatMap((label,index)=>{const k=titleKey(label);return terms.every(t=>k.includes(t))?[index]:[]});
}
