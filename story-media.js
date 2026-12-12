(() => {
  'use strict';
  const BUILD='20261212-cover-bgm-preload';
  class StoryMedia {
    constructor(){
      this.base=new URL('./',location.href);this.cacheName='proposal-story-media-v1:'+this.base.pathname;
      this.urls=new Map();this.downloaded=new Map();this.complete=new Set();this.entries=[];
      this.total=0;this.cache=null;this.workerReady=false;this.ready=false;this.inFlight=null;
    }
    url(source){return source?(this.urls.get(source)||new URL(source,this.base).href):source;}
    prepare(onProgress){
      if(this.inFlight)return this.inFlight;
      this.onProgress=onProgress;
      this.inFlight=this.load().finally(()=>{this.inFlight=null;});
      return this.inFlight;
    }
    report(status='loading',failed=0){
      const bytes=[...this.downloaded.values()].reduce((a,b)=>a+b,0);
      this.onProgress?.({status,bytes,total:this.total,completed:this.complete.size,count:this.entries.length,failed});
    }
    async setupStorage(){
      try{this.cache=await caches.open(this.cacheName);}catch{this.cache=null;}
      if(!this.cache||!('serviceWorker' in navigator))return;
      try{
        const install=async()=>{
          const script=new URL('story-cache-worker.js?v='+BUILD,this.base);
          await navigator.serviceWorker.register(script.href,{scope:this.base.pathname,updateViaCache:'none'});
          await navigator.serviceWorker.ready;
          if(!navigator.serviceWorker.controller){
            await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
          }
          return new URL(navigator.serviceWorker.controller.scriptURL).pathname===script.pathname;
        };
        let timer;
        this.workerReady=await Promise.race([install(),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),6000);})]);
        clearTimeout(timer);
      }catch{this.workerReady=false;}
    }
    async load(){
      this.ready=false;this.report();
      if(!this.entries.length){
        const response=await fetch(new URL('story-preload.json?v='+BUILD,this.base),{cache:'no-store'});
        if(!response.ok)throw new Error('无法载入素材清单');
        const manifest=await response.json();
        this.entries=manifest.assets.map(entry=>{
          const url=new URL(entry.src,this.base);
          if(url.origin!==this.base.origin||!url.pathname.startsWith(this.base.pathname+'assets/')||!Number.isSafeInteger(entry.bytes)||entry.bytes<=0)throw new Error('素材清单无效');
          url.searchParams.set('media',entry.sha256);
          this.urls.set(entry.src,url.href);
          return {...entry,url:url.href};
        });
        this.total=this.entries.reduce((sum,item)=>sum+item.bytes,0);
        await this.setupStorage();
      }
      const failed=[];let cursor=0;
      const worker=async()=>{
        while(cursor<this.entries.length){
          const entry=this.entries[cursor++];
          if(this.complete.has(entry.src))continue;
          let loaded=false;
          for(let attempt=0;attempt<2&&!loaded;attempt++){
            try{await this.loadOne(entry);loaded=true;}
            catch{this.downloaded.set(entry.src,0);this.report();}
          }
          if(!loaded)failed.push(entry.src);
        }
      };
      await Promise.all(Array.from({length:3},worker));
      if(failed.length){this.report('error',failed.length);throw new Error('部分素材未载入，请重试');}
      await this.ensureFallback();
      this.ready=true;this.report('ready');return this;
    }
    async loadOne(entry){
      let cached;
      if(this.cache){
        try{cached=await this.cache.match(entry.url);}catch{cached=null;}
        if(cached&&cached.headers.get('X-Story-SHA256')===entry.sha256&&Number(cached.headers.get('Content-Length'))===entry.bytes){
          if(!this.workerReady)this.urls.set(entry.src,URL.createObjectURL(await cached.blob()));
          this.downloaded.set(entry.src,entry.bytes);this.complete.add(entry.src);this.report();return;
        }
      }
      const controller=new AbortController();let timeout,count=0;
      const arm=()=>{clearTimeout(timeout);timeout=setTimeout(()=>controller.abort(),45000);};
      arm();
      try{
        const response=await fetch(entry.url,{cache:'no-store',signal:controller.signal});
        if(!response.ok||response.status!==200||!response.body)throw new Error('素材下载失败');
        const reader=response.body.getReader();
        const stream=new ReadableStream({
          pull:async sink=>{
            try{
              const {done,value}=await reader.read();arm();
              if(done){if(count!==entry.bytes)throw new Error('素材下载不完整');sink.close();return;}
              count+=value.byteLength;this.downloaded.set(entry.src,count);this.report();sink.enqueue(value);
            }catch(error){sink.error(error);}
          },cancel:reason=>reader.cancel(reason)
        });
        const full=new Response(stream,{headers:{'Content-Type':entry.type,'Content-Length':String(entry.bytes),'X-Story-SHA256':entry.sha256}});
        if(this.cache){
          try{await this.cache.put(entry.url,full);}
          catch(error){
            try{await this.cache.delete(entry.url);}catch{}
            // Storage can be unavailable or full on phones. Retry using local blobs.
            this.cache=null;this.workerReady=false;throw error;
          }
          if(!this.workerReady){const stored=await this.cache.match(entry.url);this.urls.set(entry.src,URL.createObjectURL(await stored.blob()));}
        }else this.urls.set(entry.src,URL.createObjectURL(await full.blob()));
        this.complete.add(entry.src);this.report();
      }finally{clearTimeout(timeout);}
    }
    async ensureFallback(){
      // If storage failed mid-download, previously cached files also need blob URLs.
      if(this.workerReady)return;
      let cache;
      try{cache=await caches.open(this.cacheName);}catch{return;}
      for(const entry of this.entries){
        if(this.url(entry.src).startsWith('blob:'))continue;
        const response=await cache.match(entry.url);
        if(response)this.urls.set(entry.src,URL.createObjectURL(await response.blob()));
      }
    }
  }
  window.StoryMedia=StoryMedia;
})();
