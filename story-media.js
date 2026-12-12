(() => {
  'use strict';
  const BUILD='20261212-loading-fix';
  const within=(promise,ms)=>{
    let timer;
    return Promise.race([promise,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new Error('素材准备超时')),ms);
    })]).finally(()=>clearTimeout(timer));
  };
  class StoryMedia {
    constructor(){
      this.base=new URL('./',location.href);this.cacheName='proposal-story-media-v1:'+this.base.pathname;
      this.urls=new Map();this.downloaded=new Map();this.complete=new Set();this.entries=[];
      this.total=0;this.cache=null;this.workerReady=false;this.ready=false;this.inFlight=null;
      this.phase='manifest';this.failures=[];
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
      this.onProgress?.({status,phase:this.phase,bytes,total:this.total,completed:this.complete.size,count:this.entries.length,failed});
    }
    async manifest(){
      let error;
      for(let attempt=0;attempt<2;attempt++){
        const controller=new AbortController();
        const timer=setTimeout(()=>controller.abort(),20000);
        try{
          const response=await fetch(new URL('story-preload.json?v='+BUILD,this.base),{cache:'no-store',signal:controller.signal});
          if(!response.ok)throw new Error('无法载入素材清单');
          const manifest=await response.json();
          if(!Array.isArray(manifest.assets)||!manifest.assets.length)throw new Error('素材清单无效');
          return manifest;
        }catch(e){error=e;}finally{clearTimeout(timer);}
      }
      throw error;
    }
    async load(){
      this.ready=false;this.failures=[];this.phase='manifest';this.report();
      if(!this.entries.length){
        const manifest=await this.manifest();
        this.entries=manifest.assets.map(entry=>{
          const url=new URL(entry.src,this.base);
          if(url.origin!==this.base.origin||!url.pathname.startsWith(this.base.pathname+'assets/')||!Number.isSafeInteger(entry.bytes)||entry.bytes<=0||!(/^[a-f0-9]{64}$/).test(entry.sha256))throw new Error('素材清单无效');
          url.searchParams.set('media',entry.sha256);
          // A stale worker must never stand between the downloader and the network.
          const download=new URL(url);download.searchParams.delete('media');download.searchParams.set('download',entry.sha256);
          return {...entry,url:url.href,download:download.href};
        });
        this.total=this.entries.reduce((sum,item)=>sum+item.bytes,0);
      }
      this.phase='storage';this.report();
      try{this.cache=await within(caches.open(this.cacheName),2500);}catch{this.cache=null;}
      this.phase='download';this.report();
      let cursor=0;
      const worker=async()=>{
        while(cursor<this.entries.length){
          const entry=this.entries[cursor++];
          if(this.complete.has(entry.src))continue;
          let loaded=false,lastError;
          for(let attempt=0;attempt<2&&!loaded;attempt++){
            try{await this.loadOne(entry);loaded=true;}
            catch(e){lastError=e;this.downloaded.set(entry.src,0);this.report();}
          }
          if(!loaded)this.failures.push({src:entry.src,reason:String(lastError?.message||lastError)});
        }
      };
      await Promise.all(Array.from({length:3},worker));
      if(this.failures.length){this.report('error',this.failures.length);throw new Error('部分素材未载入，请重试');}
      this.ready=true;this.phase='ready';this.report('ready');return this;
    }
    accept(entry,blob){
      // Use the already-loaded bytes directly for every image, video and song.
      // Playback no longer depends on worker activation or further cache reads.
      const old=this.urls.get(entry.src);if(old?.startsWith('blob:'))URL.revokeObjectURL(old);
      this.urls.set(entry.src,URL.createObjectURL(blob));
      this.downloaded.set(entry.src,entry.bytes);this.complete.add(entry.src);this.report();
    }
    async loadOne(entry){
      const cache=this.cache;
      if(cache){
        try{
          const cached=await within(cache.match(entry.url),2500);
          if(cached&&cached.headers.get('X-Story-SHA256')===entry.sha256&&Number(cached.headers.get('Content-Length'))===entry.bytes){
            const blob=await within(cached.blob(),8000);
            if(blob.size===entry.bytes){this.accept(entry,blob);return;}
          }
        }catch{this.cache=null;}
      }
      const controller=new AbortController();let timeout,count=0;
      const arm=()=>{clearTimeout(timeout);timeout=setTimeout(()=>controller.abort(),30000);};
      const deadline=setTimeout(()=>controller.abort(),300000);arm();
      let blob;
      try{
        const response=await fetch(entry.download,{cache:'no-store',signal:controller.signal});
        if(!response.ok||response.status!==200||!response.body)throw new Error('素材下载失败');
        const reader=response.body.getReader(),chunks=[];
        while(true){
          const {done,value}=await reader.read();
          if(done)break;
          arm();count+=value.byteLength;
          if(count>entry.bytes)throw new Error('素材大小不符');
          chunks.push(value);this.downloaded.set(entry.src,count);this.report();
        }
        if(count!==entry.bytes)throw new Error('素材下载不完整');
        blob=new Blob(chunks,{type:entry.type});
      }finally{clearTimeout(timeout);clearTimeout(deadline);controller.abort();}
      this.accept(entry,blob);
      if(this.cache){
        try{
          const full=new Response(blob,{headers:{'Content-Type':entry.type,'Content-Length':String(entry.bytes),'X-Story-SHA256':entry.sha256}});
          await within(this.cache.put(entry.url,full),4000);
        }catch{this.cache=null;}
      }
    }
  }
  window.StoryMedia=StoryMedia;
})();
