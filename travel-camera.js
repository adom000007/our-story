(() => {
  'use strict';
  let audioContext;
  function shutterSound(){
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)return;
      audioContext??=new Audio();
      audioContext.resume().then(()=>{
        const now=audioContext.currentTime;
        for(const [delay,duration,level] of [[0,.035,.24],[.08,.055,.17]]){
          const buffer=audioContext.createBuffer(1,Math.ceil(audioContext.sampleRate*duration),audioContext.sampleRate);
          const samples=buffer.getChannelData(0);
          for(let n=0;n<samples.length;n++)samples[n]=(Math.random()*2-1)*Math.pow(1-n/samples.length,3);
          const source=audioContext.createBufferSource(),filter=audioContext.createBiquadFilter(),gain=audioContext.createGain();
          source.buffer=buffer;filter.type='bandpass';filter.frequency.value=1800;filter.Q.value=.7;gain.gain.value=level;
          source.connect(filter).connect(gain).connect(audioContext.destination);source.start(now+delay);
          source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
        }
        const body=audioContext.createOscillator(),gain=audioContext.createGain();
        body.frequency.setValueAtTime(190,now);body.frequency.exponentialRampToValueAtTime(85,now+.09);
        gain.gain.setValueAtTime(.055,now);gain.gain.exponentialRampToValueAtTime(.001,now+.1);
        body.connect(gain).connect(audioContext.destination);body.start(now);body.stop(now+.11);
        body.onended=()=>{body.disconnect();gain.disconnect();};
      }).catch(()=>{});
    }catch{}
  }
  class TravelCamera{
    constructor({artLayer,interactionLayer,photo,config,icon,onShutter,onReady,onError}){
      this.art=artLayer;this.interaction=interactionLayer;this.photo=photo;this.ready=false;this.disposed=false;this.timers=[];
      this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.state={captured:false,capturing:false};
      artLayer.className='art-layer camera-art';
      artLayer.innerHTML='<div class="camera-background"><img alt="" draggable="false"></div><div class="camera-screen"><img alt="" draggable="false"><div class="camera-flash" aria-hidden="true"></div></div><img class="camera-foreground" alt="" draggable="false">';
      this.screen=artLayer.querySelector('.camera-screen');
      const place=(el,rect)=>Object.assign(el.style,{left:rect.x/config.canvas.width*100+'%',top:rect.y/config.canvas.height*100+'%',width:rect.width/config.canvas.width*100+'%',height:rect.height/config.canvas.height*100+'%'});
      place(this.screen,config.screen);
      interactionLayer.innerHTML=`<button id="camera-shutter" class="camera-shutter" aria-label="按下快门拍摄当前合照" aria-pressed="false" disabled></button><div class="camera-captured" aria-hidden="true" hidden>${icon('check')}</div><div class="camera-swipe-hint" aria-hidden="true" hidden>${icon('touch')}${icon('arrow')}</div>`;
      this.button=interactionLayer.querySelector('#camera-shutter');place(this.button,config.shutter);
      this.button.onclick=()=>{if(this.ready&&!this.state.captured&&!this.state.capturing)onShutter();};
      this.images=[...artLayer.querySelectorAll('img')];
      let remaining=this.images.length,failed=false;
      this.images.forEach((img,index)=>{
        let settled=false;
        const finish=()=>{
          if(this.disposed||settled||failed)return;settled=true;
          if(!img.naturalWidth){failed=true;this.button.disabled=true;onError();return;}
          if(--remaining===0){this.ready=true;this.update(this.state);onReady();}
        };
        img.onload=finish;img.onerror=finish;img.src=index===2?config.foreground:photo;
        if(img.complete)finish();
      });
    }
    update(state){
      this.state={captured:state.captured,capturing:state.capturing};
      this.art.dataset.captured=String(state.captured);this.art.dataset.capturing=String(state.capturing);
      this.button.disabled=!this.ready||state.captured||state.capturing;
      this.button.setAttribute('aria-pressed',String(state.captured));
      this.button.classList.toggle('is-captured',state.captured);this.button.classList.toggle('is-capturing',state.capturing);
      this.interaction.querySelector('.camera-captured').hidden=!state.captured;
      this.interaction.querySelector('.camera-swipe-hint').hidden=!state.captured;
    }
    shoot(done){
      shutterSound();
      this.art.classList.add('camera-shooting');
      this.timers.push(setTimeout(()=>{
        if(this.disposed)return;
        this.art.classList.remove('camera-shooting');done();
      },420));
    }
    nudge(){
      if(this.reduced)return;
      this.button.animate([{boxShadow:'0 0 0 0 #ffe7b9aa'},{boxShadow:'0 0 0 14px #ffe7b944'},{boxShadow:'0 0 0 0 #ffe7b900'}],{duration:480});
    }
    enter(previousPhoto){
      if(this.reduced)return;
      const containers=[this.art.querySelector('.camera-background'),this.screen];
      for(const container of containers){
        if(previousPhoto){
          const old=document.createElement('img');old.src=previousPhoto;old.alt='';old.draggable=false;old.className='camera-outgoing';container.append(old);
        }
      }
      this.art.classList.add('camera-enter-left');
      this.timers.push(setTimeout(()=>{
        if(this.disposed)return;
        this.art.classList.remove('camera-enter-left');this.art.querySelectorAll('.camera-outgoing').forEach(el=>el.remove());
      },520));
    }
    dispose(){
      this.disposed=true;this.timers.forEach(clearTimeout);
      this.images.forEach(img=>{img.onload=null;img.onerror=null;});
      this.button.onclick=null;
    }
  }
  window.TravelCamera=TravelCamera;
})();
