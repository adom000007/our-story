'use strict';
const CACHE='proposal-story-media-v1:'+new URL(self.registration.scope).pathname;
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url),scope=new URL(self.registration.scope);
  if(request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname+'assets/')||!url.searchParams.has('media'))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE),response=await cache.match(request.url);
    if(!response)return fetch(request);
    const range=request.headers.get('Range');
    if(!range)return response;
    const blob=await response.blob(),size=blob.size,match=/^bytes=(\d*)-(\d*)$/.exec(range);
    let start=0,end=size-1,valid=!!(match&&(match[1]||match[2])&&size);
    if(valid){
      if(match[1]){start=Number(match[1]);end=match[2]?Math.min(Number(match[2]),size-1):size-1;}
      else{valid=Number(match[2])>0;start=Math.max(0,size-Number(match[2]));}
      valid=valid&&Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start<=end&&start<size;
    }
    if(!valid)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`}});
    return new Response(blob.slice(start,end+1),{status:206,headers:{
      'Content-Type':response.headers.get('Content-Type')||'application/octet-stream',
      'Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'
    }});
  })());
});
