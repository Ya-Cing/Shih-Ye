import {linesFrom,makeChapters} from './parse.mjs?v=3';
import {labelsFor,findChapters} from './chapters.mjs?v=3';
import {makeBackup,readBackup,MAX_BACKUP} from './transfer.mjs?v=5';
import {DEFAULT_DRIVE} from './drive-config.mjs?v=6';
import {folderID,validConfig,prepareGoogle,authorize,chooseFolder,driveStore} from './drive.mjs?v=6';
const $=id=>document.getElementById(id);
let book=null,chapter=0, token=0, importing=false, scrollHandle, chapterLabels=[];
let backupToastTimer, driveToken='', driveClient=null, driveOK=false, driveBusy=false, googleReady=false;
const local=(key, fallback)=>{try{return JSON.parse(localStorage.getItem('shih-'+key))??fallback}catch{return fallback}};
const save=(key,val)=>{try{localStorage.setItem('shih-'+key,JSON.stringify(val))}catch{}};
const db=new Promise((resolve,reject)=>{
 const r=indexedDB.open('拾頁',1);
 r.onupgradeneeded=()=>r.result.createObjectStore('books',{keyPath:'id'});
 r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
});
db.catch(()=>{});
async function request(mode,fn){
 const tx=(await db).transaction('books',mode), r=fn(tx.objectStore('books'));
 return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
}
const pos=id=>local('pos-'+id,{c:0,p:0});
let driveConfig={...DEFAULT_DRIVE,...local('drive-setup',{})};
const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
function button(txt,fn,cls){const b=el('button',txt,cls);b.onclick=fn;return b}
function notice(message){$('notice').textContent=message;$('notice').hidden=!message}
const demo={id:'demo',title:'月台最後一盞燈',chapters:[
 {title:'第一章　末班車',paras:['十二點十七分，售票機又吐出了一張去海邊的車票。這是本週第三次。車站早在七年前停駛，我每天來，只是為了替父親餵站務室的貓。','那晚貓沒來。我沿著月台走到最後一盞燈下，才發現鐵軌的積水並沒有倒映出我。水裡站著一個提旅行袋的女人，鞋尖朝著我，肩膀落了一層薄雪。','「你遲到了。」她說。','我低頭看車票。日期不是今天，是父親消失那天。']},
 {title:'第二章　站務室',paras:['站務室裡的時鐘慢了七分鐘。我從前以為電池快沒電，現在才看清，分針每走完一圈，都會悄悄退回原地。','貓從暖氣管背後鑽出來，嘴裡叼著父親那把缺齒的鑰匙。我蹲下去，牠卻往門外退了一步，等我跟上。','遠處傳來列車入站的風聲。這回，我先看了那灘水。']}
]};
const summary=b=>({id:b.id,title:b.title,n:b.n??b.chapters.length,updated:b.updated??0});
async function persist(b){if(b.id==='demo')return;const meta=summary({...b,n:b.chapters.length});b.n=meta.n;await request('readwrite',s=>s.put(b));try{await request('readwrite',s=>s.put({...meta,id:'meta-'+b.id,bookId:b.id}));}catch{}}
async function listMeta(){
 const cursor=(await db).transaction('books').objectStore('books').openCursor(IDBKeyRange.bound('meta-','meta.'));const arr=[];
 return new Promise((resolve,reject)=>{cursor.onsuccess=()=>{const c=cursor.result;if(!c)return resolve(arr);const {value:v}=c;arr.push({...v,id:v.bookId});c.continue()};cursor.onerror=()=>reject(cursor.error)});
}
async function shelf(){
 checkpoint();
 document.body.classList.remove('quiet');book=null;token++;
 $('shelf').hidden=false;$('reading').hidden=true;$('tools').hidden=true;window.scrollTo(0,0);

 try{
  const books=(await listMeta()).sort((a,b)=>Math.max(pos(b.id).at||0,b.updated)-Math.max(pos(a.id).at||0,a.updated));
  $('count').textContent=books.length+' 本';
  $('books').replaceChildren(...books.map(b=>{
   const card=el('div',undefined,'card'), tools=el('div',undefined,'actions');
   card.append(el('h3',b.title),el('small',b.n+' 章 · '+(pos(b.id).at?'讀到第 '+(pos(b.id).c+1)+' 章':'尚未開始')),tools);
   tools.append(button(pos(b.id).at?'繼續閱讀':'開始閱讀',()=>openId(b.id),'primary'),
   button('改書名',()=>editText('修改書名',b.title,async title=>{const full=await request('readonly',s=>s.get(b.id));full.title=title;await persist(full);await shelf()})),
   button('移除',()=>del(b.id)));
   return card;
  }));
  if(!books.length)$('books').append(el('div','書架還空著。匯入可選取文字的 PDF，或用上方的範例試讀。','empty'));
 }catch{notice('瀏覽器無法開啟本機書架。可先試讀範例，或改用一般瀏覽視窗。')}
}
async function del(id){
 const dia=$('remove');dia.returnValue='';dia.showModal();
 dia.addEventListener('close',async()=>{if(dia.returnValue!=='delete')return;try{await request('readwrite',s=>{s.delete(id);return s.delete('meta-'+id)});save('pos-'+id,null);await shelf()}catch{notice('移除失敗，請再試一次。')}},{once:true});
}
async function openId(id){try{const b=await request('readonly',s=>s.get(id));if(!b)throw Error();openBook(b)}catch{notice('暫時讀不到這本書。')}}
function openBook(b){checkpoint();book=b;const p=pos(b.id);render(p.c,p.p,p.f)}
function render(i,p=0,f=0){
 token++; const seq=token;
 document.body.classList.remove('quiet');
 chapter=Math.max(0,Math.min(i,book.chapters.length-1));
 const c=book.chapters[chapter];
 chapterLabels=labelsFor(book.chapters);
 $('shelf').hidden=true;$('reading').hidden=false;$('tools').hidden=false;
 $('driveSave').hidden=!(book&&book.id!=='demo');
 $('bookname').textContent=book.title;$('chaptertitle').textContent=chapterLabels[chapter];
 const frag=document.createDocumentFragment();
 c.paras.forEach((s,i)=>{const n=el('p',s);n.dataset.index=i;frag.append(n)});
 $('body').replaceChildren(frag);
 $('prev').disabled=!chapter;$('next').disabled=chapter===book.chapters.length-1;
 window.scrollTo(0,0);
 if(p||f)requestAnimationFrame(()=>{if(seq!==token)return;const e=$('body').children[p];if(e)window.scrollTo(0,window.scrollY+e.getBoundingClientRect().top+e.offsetHeight*(f||0)-85)});
 save('pos-'+book.id,{c:chapter,p,f,at:Date.now()});
}
function readingPosition(){
 const kids=$('body').children; if(!kids.length||window.scrollY<45)return {p:0,f:0};
 const y=window.scrollY+85;let a=0,b=kids.length-1;
 while(a<b){const mid=Math.floor((a+b)/2);if(kids[mid].getBoundingClientRect().bottom+window.scrollY<=y)a=mid+1;else b=mid;}
 const k=kids[a];return {p:a,f:Math.min(.99,Math.max(0,(y-k.getBoundingClientRect().top-window.scrollY)/Math.max(1,k.offsetHeight)))};
}
function checkpoint(){if(book&&!$('reading').hidden)save('pos-'+book.id,{c:chapter,...readingPosition(),at:Date.now()})}
addEventListener('scroll',()=>{clearTimeout(scrollHandle);scrollHandle=setTimeout(checkpoint,160)},{passive:true});
addEventListener('pagehide',checkpoint);document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint()});
function openToc(){
 if(!book)return;
 const hold=readingPosition();
 const container=$('drawerBody');container.replaceChildren();$('drawerTitle').textContent='章節目錄 · '+book.chapters.length+' 章';
 if(book.id!=='demo'){
  const row=el('div',undefined,'chapterActions'), c=book.chapters[chapter];
  row.append(button('改章名',()=>{ $('drawer').close();editText('修改本章名稱',c.title,async t=>{c.title=t;await persist(book);render(chapter,hold.p,hold.f)})}));
  if(c.paras.length>1)row.append(button('從目前段落分章',()=>{$('drawer').close();const cut=Math.max(1,hold.p);editText('新增章節名稱','',async t=>{const tail=c.paras.splice(cut);book.chapters.splice(chapter+1,0,{title:t,paras:tail});await persist(book);render(chapter+1)})}));
  if(chapter>0)row.append(button('併入上一章',()=>{$('drawer').close();if(!confirm('將本章文字併入上一章？'))return;const i=chapter-1, prev=book.chapters[i];const p=prev.paras.length;prev.paras.push(c.title,...c.paras);book.chapters.splice(chapter,1);persist(book).then(()=>render(i,p)).catch(()=>alert('無法儲存本機修改。'))}));
  container.append(row);
 }
 const search=el('input');search.type='search';search.placeholder='輸入章名，例如「番外」';search.id='chapterSearch';search.autocomplete='off';
 const label=el('label','搜尋章名','search-label');label.htmlFor=search.id;label.append(search);
 const status=el('div',undefined,'search-status');status.setAttribute('role','status');
 const list=el('div');container.prepend(label,status);container.append(list);
 function item(k){
  const b=button(chapterLabels[k],()=>{$('drawer').close();render(k)},'tocItem');
  if(k===chapter)b.setAttribute('aria-current','true');
  return b;
 }
 function draw(){
  const q=search.value.trim();list.replaceChildren();
  if(q){
   const hits=findChapters(chapterLabels,q);
   status.textContent=hits.length?'找到 '+hits.length+' 章':'找不到符合的章名';
   const f=document.createDocumentFragment();hits.forEach(k=>f.append(item(k)));list.append(f);
  }else{
   status.textContent='';
   for(let n=0;n<book.chapters.length;n+=40){
    const d=el('details');d.open=chapter>=n&&chapter<n+40;d.append(el('summary','第 '+(n+1)+' 至 '+Math.min(book.chapters.length,n+40)+' 章'));
    for(let k=n;k<Math.min(n+40,book.chapters.length);k++)d.append(item(k));
    list.append(d);
   }
  }
 }
 search.addEventListener('input',draw);draw();
 $('drawer').showModal();$('drawer').scrollTop=0;
}
let onEdit;
function editText(t,v,fn){$('editTitle').textContent=t;$('editInput').value=v;onEdit=fn;$('edit').showModal();$('editInput').select()}
$('editForm').onsubmit=async e=>{e.preventDefault();const v=$('editInput').value.trim();if(!v)return;const fn=onEdit;$('edit').close();try{await fn(v)}catch{alert('無法儲存變更。瀏覽器的儲存空間可能不足。')}};
const prefs={theme:'paper',size:20,line:1.95,width:680,...local('prefs',{})};
function applyPrefs(){const d=document.documentElement;d.dataset.theme=prefs.theme;for(const [k,unit,id] of [['size','px','ovSize'],['line','','ovLine'],['width','px','ovWidth']]){d.style.setProperty(k==='line'?'--leading':'--'+k,prefs[k]+unit);$(id).value=prefs[k]+unit;}save('prefs',prefs)}
for(const k of Object.keys(prefs)){if(!$(k))continue;$(k).value=prefs[k];$(k).oninput=()=>{prefs[k]=$(k).value;applyPrefs()}}
applyPrefs();for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>$(b.dataset.close).close();
$('home').onclick=shelf;$('toc').onclick=$('lastToc').onclick=openToc;$('settings').onclick=()=>$('prefs').showModal();$('prev').onclick=()=>render(chapter-1);$('next').onclick=()=>render(chapter+1);
$('body').onclick=()=>{if(!String(window.getSelection()))document.body.classList.toggle('quiet')};
document.addEventListener('keydown',e=>{if(e.key==='Escape')document.body.classList.remove('quiet')});
$('add').onclick=()=>$('file').click();$('demo').onclick=()=>openBook(demo);
$('file').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file||importing)return;
 importing=true;$('add').disabled=true;notice('正在開啟 PDF⋯⋯');
 let doc;
 try{
  const pdfjs=await import('./vendor/build/pdf.min.mjs');
  const asset=p=>new URL('./vendor/'+p,import.meta.url).href;
  pdfjs.GlobalWorkerOptions.workerSrc=asset('build/pdf.worker.min.mjs');
  doc=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer()),cMapUrl:asset('cmaps/'),cMapPacked:true,standardFontDataUrl:asset('standard_fonts/'),isEvalSupported:false}).promise;
  const pages=[];
  for(let i=1;i<=doc.numPages;i++){
   const page=await doc.getPage(i), tc=await page.getTextContent();pages.push(linesFrom(tc.items));page.cleanup();
   if(i===1||i%10===0||i===doc.numPages){notice('擷取文字：'+i+' / '+doc.numPages+' 頁');await new Promise(r=>setTimeout(r,0));}
  }
  const chapters=makeChapters(pages);
  if(!chapters.length){notice('沒有讀到可選取的文字。掃描 PDF 需要先做 OCR，這一版還不支援。');return}
  const b={id:crypto.randomUUID(),title:file.name.replace(/\.pdf$/i,'').trim()||'未命名',chapters,updated:Date.now()};
  await persist(b);notice('「'+b.title+'」已匯入，共 '+chapters.length+' 章。');openBook(b);
 }catch(err){notice(err?.name==='PasswordException'?'這份 PDF 有密碼。請先用原本的 PDF 軟體解鎖並另存後，再匯入。':err?.name==='QuotaExceededError'?'這個瀏覽器的儲存空間不足。':'無法匯入這份 PDF。請確認檔案可正常開啟，或試一份較小的文字型 PDF。')}
 finally{if(doc)try{await doc.destroy()}catch{}importing=false;$('add').disabled=false}
};
function toast(msg){
 clearTimeout(backupToastTimer);$('backupToast').textContent=msg;$('backupToast').hidden=false;
 backupToastTimer=setTimeout(()=>$('backupToast').hidden=true,4800);
}
$('backupOpen').onclick=()=>$('backupFile').click();
$('backupFile').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 if(file.size>MAX_BACKUP){notice('進度檔超過 24 MB，無法匯入。');return;}
 let imported;
 try{imported=readBackup(await file.text());}catch{notice('讀不到進度檔。請選擇拾頁匯出的 .shihye.json 檔案。');return;}
 const {book:b,progress:p}=imported;
 try{
  const current=await request('readonly',s=>s.get(b.id));
  if(current&&!confirm('這台裝置已有同一本書。要採用這份進度檔的書籍與閱讀位置嗎？'))return;
  await persist(b);
  save('pos-'+b.id,p);notice('已匯入進度。');openBook(b);
 }catch{notice('無法儲存進度檔。請檢查此瀏覽器是否允許儲存，或是否有足夠空間。');}
};
const driveMsg=s=>$('driveMessage').textContent=s;
function statusError(e){
 const m={sign_in:'請重新連接 Google。授權已過期，或這次登入沒有完成。',cancelled:'這次沒有選取資料夾。',popup_closed:'Google 登入視窗已關閉。',popup_failed_to_open:'瀏覽器擋住登入視窗，請允許這個網站開啟彈出視窗。',wrong_folder:'選到另一個資料夾，未變更。請選設定裡的「拾頁」。',folder_access:'還不能讀寫這個資料夾。請確認帳號後，點「授權指定資料夾」。',folder_shared:'這個資料夾目前有分享對象。為了避免小說文字被其他人讀到，拾頁不會寫入。',drive_permission:'Google 拒絕存取。請確認 Drive／Picker API、授權來源與資料夾權限。',source:'Google 登入服務尚未載入，請稍後重試或重新開啟網頁。',rate_limit:'Google Drive 暫時限制操作，請稍後重試。'};
 return m[e.message]||'Google Drive 目前無法完成這項操作；本機書架不受影響。';
}
const fields={clientId:'cfgClient',projectNumber:'cfgProject',browserKey:'cfgKey',folderId:'cfgFolder'};
function startGoogle(){
 if(!validConfig(driveConfig)||googleReady)return;
 $('driveConnect').disabled=true;
 prepareGoogle().then(()=>{googleReady=true;}).catch(e=>driveMsg(statusError(e))).finally(()=>$('driveConnect').disabled=false);
}
function resetDrive(){
 driveOK=false;driveToken='';driveClient=null;$('driveBooks').replaceChildren();
 $('drivePick').hidden=true;$('driveRefresh').hidden=true;$('driveDisconnect').hidden=true;$('driveConnect').hidden=false;
}
$('driveSetup').onclick=()=>{
 for(const [key,id] of Object.entries(fields))$(id).value=driveConfig[key]||'';
 $('cfgError').textContent='';$('driveDialog').showModal();
};
$('driveForm').onsubmit=e=>{
 e.preventDefault();const setup=Object.fromEntries(Object.entries(fields).map(([k,id])=>[k,$(id).value.trim()]));
 setup.folderId=folderID(setup.folderId);
 if(!validConfig(setup)){$('cfgError').textContent='請確認網頁用戶端 ID、專案編號、瀏覽器 API Key，以及正確的 Google Drive 資料夾連結。';return;}
 resetDrive();driveConfig=setup;save('drive-setup',setup);$('driveDialog').close();
 driveMsg('設定已保存在此瀏覽器，現在可連接 Google。');startGoogle();
};
function lost(e){if(e?.message==='sign_in')resetDrive();}
async function refreshDrive(){
 if(!driveOK)return;const rows=await driveClient.list();
 const cards=rows.map(row=>{
  const card=el('div',undefined,'card'),title=row.name.replace(/\.shihye\.json$/i,''),lab=el('small','第 '+row.appProperties.chapter+' / '+row.appProperties.count+' 章');
  const action=button('接續雲端進度',()=>openDrive(row),'primary');
  card.append(el('h3',title),lab,el('div',undefined,'actions'));card.lastChild.append(action);return card;
 });
 $('driveBooks').replaceChildren(...cards);
 driveMsg(rows.length?'顯示同一資料夾裡最後手動存下的位置。':'已連接；開啟一本書並按「儲存進度」即可同步。');
}
async function checkDrive(){
 driveOK=false;$('driveRefresh').hidden=true;$('drivePick').hidden=false;
 const name=await driveClient.validate();
 driveOK=true;$('driveRefresh').hidden=false;$('drivePick').hidden=true;
 driveMsg('已連到「'+name+'」。');await refreshDrive();
}
$('driveConnect').onclick=async()=>{
 if(!validConfig(driveConfig)){$('driveSetup').click();return}
 if(!googleReady){startGoogle();driveMsg('Google 登入服務正在載入，請再按一次「連接 Google」。');return}
 if(driveBusy)return;driveBusy=true;$('driveConnect').disabled=true;
 try{
  driveToken=await authorize(driveConfig.clientId);
  driveClient=driveStore(driveConfig.folderId,driveToken);
  $('driveConnect').hidden=true;$('driveDisconnect').hidden=false;
  await checkDrive();
 }catch(e){lost(e);driveMsg(statusError(e))}
 finally{driveBusy=false;$('driveConnect').disabled=false;}
};
$('drivePick').onclick=async()=>{
 if(!driveToken||driveBusy)return;driveBusy=true;
 try{await chooseFolder(driveConfig,driveToken);await checkDrive()}catch(e){lost(e);driveMsg(statusError(e))}
 finally{driveBusy=false}
};
$('driveRefresh').onclick=()=>refreshDrive().catch(e=>{lost(e);driveMsg(statusError(e))});
$('driveDisconnect').onclick=()=>{if(driveBusy)return;resetDrive();driveMsg('本頁已中斷連線，雲端書籍與本機書籍均保留。')};
$('driveSave').onclick=async()=>{
 if(!book||book.id==='demo'||driveBusy)return;
 if(!driveOK){shelf().then(()=>$('driveShelf').scrollIntoView());driveMsg('請先連接 Google 並授權指定資料夾。');return}
 const b=book, p={c:chapter,...readingPosition()},source=makeBackup(b,p);
 if(new Blob([source]).size>MAX_BACKUP){toast('這本書超過 24 MB，尚未寫入 Google Drive。');return;}
 if(!local('drive-confirmed-'+driveConfig.folderId,false)){
  if(!confirm('把「'+b.title+'」的擷取文字、章節與所在位置存到私人 Google Drive 資料夾？不會上傳原 PDF。'))return;
  save('drive-confirmed-'+driveConfig.folderId,true);
 }
 driveBusy=true;$('driveSave').disabled=true;
 try{await driveClient.save(b,p.c,source);toast('已存到 Google Drive：第 '+(p.c+1)+' 章。');void refreshDrive().catch(()=>{});}
 catch(e){lost(e);toast(statusError(e))}
 finally{driveBusy=false;$('driveSave').disabled=false}
};
async function openDrive(row){
 if(driveBusy)return;driveBusy=true;
 try{
  const source=await driveClient.read(row.id);
  if(new Blob([source]).size>MAX_BACKUP)throw Error('drive_error');
  const {book:b,progress:p}=readBackup(source);
  if(b.id!==row.appProperties.bookId)throw Error('drive_error');
  const existing=await request('readonly',s=>s.get(b.id));
  if(!existing)await persist(b);
  else if(existing.title!==b.title||JSON.stringify(existing.chapters)!==JSON.stringify(b.chapters)){
   // Keep the local edition intact unless the owner explicitly applies the Drive copy.
   if(!confirm('雲端與本機的章節不同，要用雲端版取代本機這本書並接續嗎？'))return;
   await persist(b);
  }
  save('pos-'+b.id,p);openBook(b);
 }catch(e){lost(e);driveMsg(statusError(e))}
 finally{driveBusy=false}
}
startGoogle();
shelf();
