const SCOPE='https://www.googleapis.com/auth/drive.file';
const API='https://www.googleapis.com/drive/v3';
const UPLOAD='https://www.googleapis.com/upload/drive/v3';
const MIME='application/vnd.google-apps.folder';
const TAG='shih-ye-book-v1';
const IDENT=/^[A-Za-z0-9_-]{10,180}$/;
const BOOKID=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const FIELDS='id,name,modifiedTime,appProperties';
const names=new Map();
export function folderID(s){
 const v=String(s||'').trim();if(IDENT.test(v))return v;
 try{const u=new URL(v),id=u.pathname.match(/^\/drive\/(?:u\/\d+\/)?folders\/([^/]+)\/?$/)?.[1];
  return u.origin==='https://drive.google.com'&&IDENT.test(id||'')?id:'';}catch{return ''}
}
export function validConfig(c){return /^[0-9]+-[a-z0-9_-]+\.apps\.googleusercontent\.com$/i.test(c.clientId||'')&&/^\d{5,}$/.test(c.projectNumber||'')&&/^[A-Za-z0-9_-]{20,}$/.test(c.browserKey||'')&&!!folderID(c.folderId)}
function script(url,check){
 if(check())return Promise.resolve();
 if(names.has(url))return names.get(url);
 const p=new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src=url;s.async=true;
  s.onload=()=>check()?resolve():reject(Error('source'));
  s.onerror=()=>reject(Error('source'));document.head.append(s);
 });names.set(url,p);p.catch(()=>names.delete(url));return p;
}
export const prepareGoogle=()=>script('https://accounts.google.com/gsi/client',()=>!!globalThis.google?.accounts?.oauth2);
export function authorize(clientId){
 if(!globalThis.google?.accounts?.oauth2)throw Error('source');
 return new Promise((resolve,reject)=>{
  const client=google.accounts.oauth2.initTokenClient({client_id:clientId,scope:SCOPE,include_granted_scopes:false,
   callback:r=>r.error||!r.access_token?reject(Error(r.error||'sign_in')):resolve(r.access_token),
   error_callback:e=>reject(Error(e.type||'sign_in'))});
  client.requestAccessToken({prompt:''});
 });
}
async function pickerReady(){
 await script('https://apis.google.com/js/api.js',()=>!!globalThis.gapi?.load);
 if(globalThis.google?.picker?.PickerBuilder)return;
 await new Promise((resolve,reject)=>gapi.load('picker',{callback:resolve,onerror:()=>reject(Error('source')),timeout:14000,ontimeout:()=>reject(Error('source'))}));
}
export async function chooseFolder(config,token){
 await pickerReady();
 const p=google.picker;
 return new Promise((resolve,reject)=>{
   const view=new p.DocsView(p.ViewId.FOLDERS).setIncludeFolders(true).setSelectFolderEnabled(true).setMimeTypes(MIME);
   new p.PickerBuilder().addView(view).setOAuthToken(token).setDeveloperKey(config.browserKey)
   .setAppId(config.projectNumber).setOrigin(location.origin).setTitle('選取私人「拾頁」資料夾')
   .setCallback(r=>{
    if(r.action===p.Action.PICKED){
     const id=r.docs?.[0]?.id;
     return id===config.folderId?resolve(id):reject(Error('wrong_folder'));
    }
    if(r.action===p.Action.CANCEL)reject(Error('cancelled'));
   }).build().setVisible(true);
 });
}
export function driveStore(folder,token,transport=fetch){
 if(!IDENT.test(folder)||!token)throw Error('sign_in');
 const checked=async(url,init={})=>{
  const u=new URL(url);if(!['https://www.googleapis.com','https://content.googleapis.com'].includes(u.origin))throw Error('endpoint');
  const r=await transport(u.href,{...init,credentials:'omit',redirect:'error',headers:{Authorization:'Bearer '+token,...init.headers}});
  if(!r.ok){const e=Error(r.status===401?'sign_in':r.status===404?'folder_access':r.status===403?'drive_permission':r.status===429?'rate_limit':'drive_error');e.status=r.status;throw e;}
  return r;
 };
 async function list(bookId){
  const select=bookId&&BOOKID.test(bookId)? " and appProperties has { key='bookId' and value='"+bookId+"' }":"";
  const q="'"+folder+"' in parents and trashed=false and appProperties has { key='reader' and value='"+TAG+"' }"+select;
  let pageToken;const rows=[];
  do {
   const params=new URLSearchParams({q,fields:'nextPageToken,files('+FIELDS+')',pageSize:'100',orderBy:'modifiedTime desc'});
   if(pageToken)params.set('pageToken',pageToken);
   const r=await (await checked(API+'/files?'+params)).json();
   rows.push(...(r.files??[]));pageToken=r.nextPageToken;
  }while(pageToken);
  const seen=new Set();
  return rows.filter(f=>IDENT.test(f.id||'')&&BOOKID.test(f.appProperties?.bookId||'')&&!seen.has(f.appProperties.bookId)&&seen.add(f.appProperties.bookId));
 }
 return {
  async validate(){
   const p=new URLSearchParams({fields:'id,name,mimeType,trashed,shared,capabilities(canAddChildren)'});
   const d=await (await checked(API+'/files/'+folder+'?'+p)).json();
   if(d.id!==folder||d.mimeType!==MIME||d.trashed||!d.capabilities?.canAddChildren)throw Error('folder_access');
   if(d.shared)throw Error('folder_shared');
   return d.name;
  },
  list,
  async read(fileID){if(!IDENT.test(fileID))throw Error('drive_error');return (await checked(API+'/files/'+fileID+'?alt=media')).text()},
  async save(book,chapter,json){
   if(!BOOKID.test(book.id))throw Error('drive_error');
   const existing=(await list(book.id))[0], target=UPLOAD+'/files'+(existing?'/'+existing.id:''),method=existing?'PATCH':'POST';
   const name=(Array.from(book.title.trim()).slice(0,125).join('')||'未命名')+'.shihye.json';
   const meta={name,appProperties:{reader:TAG,bookId:book.id,chapter:String(chapter+1),count:String(book.chapters.length)}};
   if(!existing){meta.parents=[folder];meta.mimeType='application/json'}
   const payload=new Blob([json],{type:'application/json'});
   if(payload.size>5*1024*1024){
    const r=await checked(target+'?'+new URLSearchParams({uploadType:'resumable',fields:FIELDS}),{method,headers:{'Content-Type':'application/json; charset=UTF-8','X-Upload-Content-Type':'application/json','X-Upload-Content-Length':String(payload.size)},body:JSON.stringify(meta)});
    const loc=r.headers.get('Location');if(!loc)throw Error('drive_error');
    return (await checked(new URL(loc,target),{method:'PUT',headers:{'Content-Type':'application/json'},body:payload})).json();
   }
   const boundary='shihye_'+crypto.randomUUID();
   const mixed=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+boundary+'\r\nContent-Type: application/json\r\n\r\n',payload,'\r\n--'+boundary+'--\r\n']);
   return (await checked(target+'?'+new URLSearchParams({uploadType:'multipart',fields:FIELDS}),{method,headers:{'Content-Type':'multipart/related; boundary='+boundary},body:mixed})).json();
  }
 };
}
