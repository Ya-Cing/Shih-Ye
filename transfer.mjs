export const MAX_BACKUP=24*1024*1024;
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export function makeBackup(book,progress){
 const item={format:'shih-ye-reading',version:1,book:{id:book.id,title:book.title,chapters:book.chapters.map(c=>({title:c.title,paras:c.paras}))},progress:{c:progress.c,p:progress.p,f:progress.f,at:Date.now()}};
 return JSON.stringify(item);
}
export function readBackup(source){
 const obj=JSON.parse(source);
 if(!obj||obj.format!=='shih-ye-reading'||obj.version!==1)throw Error('format');
 const {book:b,progress:p}=obj;
 if(!b||!uuid.test(b.id)||typeof b.title!=='string'||!b.title.trim()||b.title.length>512||!Array.isArray(b.chapters)||!b.chapters.length||b.chapters.length>25000||!b.chapters.every(c=>c&&typeof c.title==='string'&&c.title.length<=1000&&Array.isArray(c.paras)&&c.paras.every(p=>typeof p==='string')))throw Error('book');
 if(!p||!Number.isInteger(p.c)||p.c<0||p.c>=b.chapters.length||!Number.isInteger(p.p)||p.p<0||p.p>=Math.max(1,b.chapters[p.c].paras.length)||!Number.isFinite(p.f)||p.f<0||p.f>1)throw Error('progress');
 return {book:{id:b.id,title:b.title,chapters:b.chapters.map(c=>({title:c.title,paras:c.paras})),updated:Date.now()},progress:{c:p.c,p:p.p,f:p.f,at:Date.now()}};
}
