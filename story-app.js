(() => {
  'use strict';
  const data=window.STORY_DATA, state=new window.StoryState(data.chapters), $=id=>document.getElementById(id);
  const media=new window.StoryMedia();window.storyMedia=media;
  let storyReady=false,bgm=null,musicWanted=true,musicUnlocked=false;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const paths={
    music:'<path d="M9 18V5l11-2v13M9 8l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/>',
    musicOff:'<path d="M9 18V5l11-2v9M9 8l11-2M3 3l18 18"/><ellipse cx="6" cy="18" rx="3" ry="2"/>',
    heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
    touch:'<path d="M9 12V5a2 2 0 0 1 4 0v7l1-1a2 2 0 0 1 3 1l1 4c.5 3-1 5-4 5h-2c-2 0-3-1-4-3l-3-4a2 2 0 0 1 3-2l1 1"/>',
    arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
    camera:'<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
    frame:'<path d="M3 8V3h5m8 0h5v5m0 8v5h-5M8 21H3v-5"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    phone:'<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M10 18h4M10 5h4"/>',
    book:'<path d="M3 4c3-1 6 0 9 2 3-2 6-3 9-2v15c-3-1-6 0-9 2-3-2-6-3-9-2zM12 6v15"/>',
    bag:'<rect x="5" y="7" width="14" height="15" rx="3"/><path d="M9 7V5a3 3 0 0 1 6 0v2M8 13h8v5H8z"/>',
    medal:'<path d="M7 2l5 8 5-8M4 2l6 10M20 2l-6 10"/><circle cx="12" cy="16" r="5"/>',
    flower:'<path d="M12 11v11m0-5-5-3m5 5 5-4"/><path d="M12 10C0 12 4 1 9 5c-2-7 8-7 6 0 5-4 9 7-3 5Z"/>',
    spark:'<path d="M5 21l12-12 2 2L7 23zM17 1v3M23 7h-3M10 3l2 2M22 2l-2 2"/>',
    balloon:'<ellipse cx="12" cy="8" rx="6" ry="7"/><path d="m12 15-1 3h2zM12 18c4 5-4 2 0 6"/>',
    paw:'<ellipse cx="12" cy="16" rx="5" ry="4"/><ellipse cx="5" cy="10" rx="2" ry="3"/><ellipse cx="10" cy="5" rx="2" ry="3"/><ellipse cx="16" cy="6" rx="2" ry="3"/><ellipse cx="20" cy="12" rx="2" ry="3"/>',
    hand:'<path d="m2 13 5-5 5 2 4-3 6 5-7 9-6-3-7-5Zm7-3 4 4 4-3M7 8l-3-2M18 7l3-2"/>',
    check:'<path d="m5 12 4 4L19 6"/>',
    fullscreen:'<path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/>',
    replay:'<path d="M3 10a9 9 0 1 1 2 8M3 4v6h6"/>',
    picture:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M5 17l5-6 4 4 2-2 3 4"/><circle cx="15" cy="8" r="1.5"/>',
    hold:'<path d="M8 5v14M16 5v14"/>',
    play:'<path d="m8 4 12 8-12 8Z"/>'
  };
  const icon=(name)=>`<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name]||paths.touch}</svg>`;
  // The historical review notes remain in localStorage; this viewer never changes them.
  let renderRevision=0,lastAdvance=-Infinity;
  let activeVideo=null,disposeVideo=null,cameraView=null,cardTransition=null;
  function clearCardTransition(){
    if(!cardTransition)return;
    cardTransition.overlay.remove();cardTransition.animations.forEach(a=>a.cancel());cardTransition=null;
  }
  function announce(message){$('stage').setAttribute('aria-label',message);}
  function emptyArt(){return `<div class="empty-art" role="img" aria-label="这个情节的画面待补">${icon('picture')}</div>`;}
  function artMarkup(b){
    if(b.pair)return b.art.map(id=>`<div class="art-half">${id?`<img src="${media.url(data.assets[id].src)}" alt="" draggable="false">`:emptyArt()}</div>`).join('');
    if(!b.art)return emptyArt();
    return `<img src="${media.url(data.assets[b.art].src)}" alt="" draggable="false">`;
  }
  function renderArt(b){
    clearCardTransition();
    if(disposeVideo){disposeVideo();disposeVideo=null;}
    if(cameraView){cameraView.dispose();cameraView=null;}
    const revision=++renderRevision,layer=$('art-layer');
    $('stage').dataset.error='false';
    if(b.video){renderVideo(b,revision);return;}
    if(b.interaction.type==='camera'){
      const token=state.token();$('image-loading').hidden=false;
      cameraView=new window.TravelCamera({artLayer:layer,interactionLayer:$('interaction-layer'),photo:media.url(data.assets[b.art].src),config:{...data.travelCamera,foreground:media.url(data.travelCamera.foreground)},icon,
        onShutter:()=>act(token,'shutter'),
        onReady:()=>{if(revision===renderRevision)$('image-loading').hidden=true;},
        onError:()=>{
          if(revision!==renderRevision)return;
          $('image-loading').hidden=true;$('stage').dataset.error='true';
          layer.innerHTML=`<div class="image-error">${icon('picture')}<button id="retry-image" aria-label="重新载入图片">${icon('replay')}</button></div>`;
          $('retry-image').onclick=render;announce('图片未载入，可以点击圆形箭头重试。');
        }});
      return;
    }
    layer.className='art-layer'+(b.pair?' paired':'');layer.innerHTML=artMarkup(b);
    const imgs=[...layer.querySelectorAll('img')];let loaded=0,failed=false;
    $('image-loading').hidden=imgs.length===0;
    function done(){if(revision!==renderRevision||failed)return;if(++loaded>=imgs.length)$('image-loading').hidden=true;}
    function error(){
      if(revision!==renderRevision||failed)return;failed=true;
      $('image-loading').hidden=true;$('stage').dataset.error='true';layer.className='art-layer';
      layer.innerHTML=`<div class="image-error">${icon('picture')}<button id="retry-image" aria-label="重新载入图片">${icon('replay')}</button></div>`;
      $('retry-image').onclick=()=>renderArt(b);announce('图片未载入，可以点击圆形箭头重试。');
    }
    imgs.forEach(img=>{let settled=false;const settle=()=>{if(settled)return;settled=true;img.naturalWidth?done():error();};img.onload=settle;img.onerror=settle;if(img.complete)settle();});
  }
  function updateVideoControls(){
    const video=activeVideo,button=$('video-play'),start=$('video-start');
    const gatePending=!!state.current().video?.gate_seconds&&video?.dataset.gateResumed!=='true';
    const dragPending=state.current().interaction.type==='drag'&&!!state.current().video&&!state.mediaStarted;
    button.hidden=!video||gatePending||dragPending;
    if(!video)return;
    if(dragPending){announce(state.current().interaction.hint);return;}
    button.disabled=$('stage').dataset.error==='true';
    const title=state.current().title,ended=video.ended||video.dataset.skippedToEnd==='true';
    button.innerHTML=icon(ended?'replay':video.paused?'play':'hold');
    button.setAttribute('aria-label',ended?'重播本段视频':video.paused?'播放'+title:'暂停'+title);
    if(start)start.hidden=!video.paused||ended;
    $('restart').disabled=state.ordinal===1&&video.paused&&video.currentTime===0;
    if(!gatePending)announce(ended&&state.terminal?'画面会停留在这里，由你决定何时开口。':video.paused?'点击播放图标，继续'+title+'。':title+'正在播放。');
  }
  function playVideo(){
    const video=activeVideo;
    if(!video||$('stage').dataset.error==='true')return;
    if(state.current().interaction.type==='drag'&&!state.mediaStarted)return;
    if(video.dataset.skippedToEnd==='true'){
      delete video.dataset.skippedToEnd;
      $('video-end-frame')?.remove();video.hidden=false;video.currentTime=0;
    }
    if(video.ended)video.currentTime=0;
    video.muted=true;
    video.play().catch(error=>{
      if(video!==activeVideo||error.name==='AbortError')return;
      $('image-loading').hidden=true;updateVideoControls();
      announce('视频尚未开始，请再次点击播放图标。');
    });
  }
  function toggleVideo(){
    if(!activeVideo)return;
    if(activeVideo.paused)playVideo();else activeVideo.pause();
  }
  function skipVideoToEnd(){
    const video=activeVideo,source=state.current().video?.end_poster;
    if(!video||!source)return;
    // Some local servers cannot seek. Show a frame extracted from the exact original.
    video.pause();video.dataset.skippedToEnd='true';video.hidden=true;
    $('video-end-frame')?.remove();
    const frame=document.createElement('img');frame.id='video-end-frame';frame.src=media.url(source);
    frame.alt='';frame.draggable=false;$('art-layer').replaceChildren(video,frame);
    $('stage').dataset.error='false';$('image-loading').hidden=true;
    updateVideoControls();
  }
  function renderVideo(b,revision){
    const layer=$('art-layer'),video=document.createElement('video'),token=state.token();
    const controller=new AbortController(),options={signal:controller.signal};
    const current=()=>revision===renderRevision&&token===state.token()&&activeVideo===video;
    layer.className='art-layer video-art';layer.replaceChildren(video);
    video.id='story-video';video.preload='auto';video.playsInline=true;
    // Video sound stays off; independent interaction effects use Web Audio.
    video.muted=true;video.defaultMuted=true;
    video.controls=false;video.loop=false;video.poster=media.url(b.video.poster);
    video.setAttribute('aria-label',b.title);
    activeVideo=video;$('image-loading').hidden=true;
    for(const event of ['loadeddata','canplay','playing'])video.addEventListener(event,()=>{
      if(current())$('image-loading').hidden=true;
    },options);
    video.addEventListener('waiting',()=>{if(current()&&!video.paused)$('image-loading').hidden=false;},options);
    for(const event of ['play','pause'])video.addEventListener(event,()=>{
      if(!current())return;
      if(video.paused)$('image-loading').hidden=true;
      updateVideoControls();
    },options);
    video.addEventListener('ended',()=>{
      if(!current()||!video.ended)return;
      const result=state.completeMedia(token);
      if(result.changed){
        lastAdvance=performance.now();render();
      }
      else updateVideoControls();
    },options);
    video.addEventListener('error',()=>{
      if(!current())return;
      $('image-loading').hidden=true;$('stage').dataset.error='true';
      layer.innerHTML=`<div class="image-error">${icon('picture')}<button id="retry-video" aria-label="重新载入视频">${icon('replay')}</button></div>`;
      $('retry-video').onclick=()=>render();updateVideoControls();
      announce('视频未能载入，可以点击圆形箭头重试。');
    },options);
    disposeVideo=()=>{
      controller.abort();video.pause();video.removeAttribute('src');video.load();
      if(activeVideo===video)activeVideo=null;
    };
    video.src=media.url(b.video.src);
    video.dataset.gateShown='';
    video.dataset.gateResumed='';
    const gateSeconds=Number(b.video.gate_seconds);
    if(Number.isFinite(gateSeconds)&&gateSeconds>0){
      video.addEventListener('timeupdate',()=>{
        if(!current()||video.dataset.gateShown==='true'||video.dataset.gateResumed==='true')return;
        if(video.currentTime>=gateSeconds){
          video.dataset.gateShown='true';
          video.pause();
          showGate(video,b);
        }
      },options);
    }
  }
  function showGate(video,b){
    const layer=$('interaction-layer'),i=b.interaction;
    layer.innerHTML=i.targets.map(t=>`<button class="hotspot video-gate" data-target="${t.id}" style="left:${t.x}%;top:${t.y}%" aria-label="${esc(t.label)}">${icon(t.icon||'touch')}</button>`).join('');
    layer.querySelectorAll('[data-target]').forEach(el=>el.onclick=()=>{
      video.dataset.gateResumed='true';
      layer.innerHTML='';
      playVideo();
    });
    updateVideoControls();
    announce(i.hint);
  }
  function updateInteraction(){
    const i=state.current().interaction;
    if(i.type==='camera'){
      cameraView?.update(state);
      $('stage').dataset.cameraState=state.captured?'captured':state.capturing?'capturing':'ready';
      announce(state.captured?'拍摄完成，从右向左滑动进入下一处。':state.capturing?'正在拍摄。':i.hint);return;
    }
    if(i.type==='video'||(state.current().video&&state.mediaStarted)){updateVideoControls();return;}
    document.querySelectorAll('.hotspot').forEach(el=>{
      const touched=state.touched.has(el.dataset.target);el.setAttribute('aria-pressed',String(touched));
      if(touched){el.innerHTML=icon('check');el.disabled=true;}
      if(i.type==='drag')el.classList.toggle('ready',state.selected);
    });
    const prop=$('drag-prop');if(prop)prop.setAttribute('aria-pressed',String(state.selected));
    let hint=i.hint;
    if(i.type==='dual'&&state.touched.size)hint=`再点击${i.targets.find(t=>!state.touched.has(t.id)).label}。`;
    if(i.type==='drag'&&state.selected)hint=`已拿起${i.prop}，点击${i.targets[0].label}放下；按 Escape 可放回。`;
    announce(hint);
  }
  function act(token,target,opts){
    // Ignore a double click that could otherwise land on the next picture.
    if($('stage').dataset.error==='true'||performance.now()-lastAdvance<300)return;
    const result=state.hit(token,target,opts);
    if(result.changed){lastAdvance=performance.now();render();}
    else if(result.reason==='media-started'){
      $('interaction-layer').replaceChildren();
      $('stage').dataset.swipe=String(state.canSwipe);
      playVideo();updateVideoControls();
    }
    else if(result.reason==='capture-started'){
      updateInteraction();cameraView.shoot(()=>{state.completeCapture(token);if(token===state.token())updateInteraction();});
    }
    else if(result.reason==='select-first'){
      const prop=$('drag-prop');if(prop){prop.classList.remove('attention');void prop.offsetWidth;prop.classList.add('attention');}
      announce('先点击或拖动道具，再放到虚线框中。');
    }else updateInteraction();
  }
  function renderInteraction(){
    const i=state.current().interaction,token=state.token(),layer=$('interaction-layer');
    $('video-play').hidden=i.type!=='video';
    if(i.type==='camera'){updateInteraction();return;}
    if(i.type==='swipe'){
      layer.innerHTML=`<div class="camera-swipe-hint opening-swipe-hint" aria-hidden="true">${icon('touch')}${icon('arrow')}</div>`;
      announce(i.hint);return;
    }
    if(i.type==='video'){
      layer.innerHTML=`<button id="video-start" class="hotspot video-start" style="left:50%;top:50%" aria-label="播放${esc(state.current().title)}">${icon('play')}</button>`;
      $('video-start').onclick=toggleVideo;updateVideoControls();return;
    }
    if(i.type==='tap-play'){
      if(state.current().video?.gate_seconds){layer.replaceChildren();updateVideoControls();announce('视频自动播放，暂停后点击女孩继续。');return;}
      layer.innerHTML=i.targets.map(t=>`<button class="hotspot${t.icon==='heart'?' heart-hotspot':''}" data-target="${t.id}" style="left:${t.x}%;top:${t.y}%" aria-label="${esc(t.label)}">${icon(t.icon||'touch')}</button>`).join('');
      layer.querySelectorAll('[data-target]').forEach(el=>el.onclick=()=>{layer.innerHTML='';playVideo();});
      announce(i.hint);return;
    }
    layer.innerHTML=i.targets.map(t=>`<button class="hotspot ${i.type==='drag'?'drop-target':''}" data-target="${t.id}" style="left:${t.x}%;top:${t.y}%" aria-label="${esc(t.label)}" aria-pressed="false">${icon(t.icon)}</button>`).join('');
    layer.querySelectorAll('[data-target]').forEach(el=>el.onclick=()=>act(token,el.dataset.target));
    if(i.type==='drag'){
      const p=document.createElement('button');p.id='drag-prop';p.className='prop';p.setAttribute('aria-label',`拖动${i.prop}到虚线框，或点击后再点目标`);p.setAttribute('aria-pressed','false');p.innerHTML=icon(i.icon);layer.append(p);
      let pointer=null,skipClick=false;
      p.onclick=()=>{if(skipClick){skipClick=false;return;}state.select(token);updateInteraction();};
      p.onpointerdown=e=>{if(e.pointerType==='mouse'||e.button!==0)return;pointer={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};p.setPointerCapture(e.pointerId);};
      p.onpointermove=e=>{if(!pointer||e.pointerId!==pointer.id)return;if(Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>6)pointer.moved=true;if(pointer.moved){p.classList.add('dragging');const r=$('stage').getBoundingClientRect();p.style.left=(e.clientX-r.left)+'px';p.style.top=(e.clientY-r.top)+'px';}};
      function reset(){pointer=null;p.classList.remove('dragging');p.style.left='';p.style.top='';}
      const inside=(e,el)=>{const r=el.getBoundingClientRect();return e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom;};
      p.onpointerup=e=>{
        if(!pointer||e.pointerId!==pointer.id)return;const moved=pointer.moved;
        if(p.hasPointerCapture(e.pointerId))p.releasePointerCapture(e.pointerId);reset();if(!moved)return;
        skipClick=true;setTimeout(()=>{skipClick=false;},0);
        const target=layer.querySelector('.drop-target');
        if(inside(e,target))act(token,target.dataset.target,{dragged:true});else{state.cancel();updateInteraction();}
      };
      p.onpointercancel=()=>{reset();state.cancel();updateInteraction();};
      p.draggable=true;let dragCancelled=false;
      const cancelNative=e=>{if(e.key==='Escape')dragCancelled=true;};
      p.ondragstart=e=>{dragCancelled=false;window.addEventListener('keydown',cancelNative);reset();skipClick=true;e.dataTransfer.setData('text/plain','story-prop:'+token);e.dataTransfer.effectAllowed='move';layer.querySelector('.drop-target').classList.add('ready');};
      const drop=layer.querySelector('.drop-target');
      drop.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='move';};
      drop.ondrop=e=>{e.preventDefault();if(e.dataTransfer.getData('text/plain')==='story-prop:'+token)act(token,drop.dataset.target,{dragged:true});};
      p.ondragend=e=>{
        setTimeout(()=>{skipClick=false;},0);window.removeEventListener('keydown',cancelNative);reset();
        if(!dragCancelled&&token===state.token()&&inside(e,drop))act(token,drop.dataset.target,{dragged:true});
        else if(token===state.token()){state.cancel();updateInteraction();}
      };
    }
    updateInteraction();
  }
  function render(){
    const b=state.current(),c=state.currentChapter;
    delete $('stage').dataset.cameraState;
    $('stage').dataset.swipe=String(state.canSwipe);
    $('prev-beat').disabled=state.ordinal===1;$('restart').disabled=state.ordinal===1;
    document.body.dataset.terminal=String(state.terminal);
    renderArt(b);renderInteraction();
    try{history.replaceState(null,'',`#${c.id}/${b.id}`);}catch{}
    document.body.dataset.ready='true';document.body.dataset.scene=c.id;document.body.dataset.beat=b.id;
    // Every entry path starts video here; explicit user controls still pause/resume.
    if(activeVideo&&state.current().video?.autoplay!==false)playVideo();
  }
  function navigate(c,b=0){if(state.jump(c,b))render();}
  function enterFromCard(previous){
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const options={duration:520,easing:'cubic-bezier(.2,.7,.25,1)'};
      const outgoing=document.createElement('img');outgoing.src=previous;outgoing.alt='';outgoing.draggable=false;
      outgoing.className='opening-card-outgoing';$('stage').append(outgoing);
      const incoming=[$('art-layer'),$('interaction-layer')].map(el=>el.animate([{transform:'translateX(100%)'},{transform:'translateX(0)'}],options));
      const leave=outgoing.animate([{transform:'translateX(0)'},{transform:'translateX(-100%)'}],{...options,fill:'forwards'});
      cardTransition={overlay:outgoing,animations:[...incoming,leave]};
      leave.onfinish=()=>{if(cardTransition?.overlay===outgoing)clearCardTransition();};
    }
  }
  function swipeForward(){
    if(!storyReady||!state.canSwipe||performance.now()-lastAdvance<550)return;
    // A video can be skipped even while buffering or after a load error.
    if(!state.current().video&&($('stage').dataset.error==='true'||!$('image-loading').hidden))return;
    const previousBeat=state.current(),previous=media.url(data.assets[previousBeat.art]?.src),result=state.swipe(state.token());
    if(result.changed){
      lastAdvance=performance.now();render();
      if(previousBeat.interaction.type==='swipe')enterFromCard(previous);
      else if(previous)cameraView?.enter(previous);
    }
    else if(result.reason==='video-end'){lastAdvance=performance.now();skipVideoToEnd();}
    else if(result.reason==='needs-photo')cameraView?.nudge();
  }
  // Right-to-left skips a video, advances a card, or leaves a captured photo.
  let swipePointer=null,wheelDistance=0,wheelTime=0;
  $('stage').addEventListener('pointerdown',e=>{
    if(!storyReady||!state.canSwipe||e.button!==0||e.isPrimary===false||e.target.closest('button'))return;
    swipePointer={id:e.pointerId,x:e.clientX,y:e.clientY,token:state.token()};$('stage').setPointerCapture(e.pointerId);
  });
  $('stage').addEventListener('pointerup',e=>{
    if(!swipePointer||swipePointer.id!==e.pointerId)return;
    const p=swipePointer;swipePointer=null;
    if($('stage').hasPointerCapture(e.pointerId))$('stage').releasePointerCapture(e.pointerId);
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(p.token===state.token()&&-dx>=Math.max(42,$('stage').clientWidth*.08)&&-dx>Math.abs(dy)*1.5)swipeForward();
  });
  $('stage').addEventListener('pointercancel',()=>{swipePointer=null;});
  $('stage').addEventListener('lostpointercapture',()=>{swipePointer=null;});
  $('stage').addEventListener('wheel',e=>{
    if(!state.canSwipe||Math.abs(e.deltaX)<=Math.abs(e.deltaY))return;
    e.preventDefault();const now=performance.now(),unit=e.deltaMode===1?16:e.deltaMode===2?$('stage').clientWidth:1;
    if(now-wheelTime>180)wheelDistance=0;wheelTime=now;
    wheelDistance=Math.max(0,wheelDistance+e.deltaX*unit);
    if(wheelDistance>=90){wheelDistance=0;swipeForward();}
  },{passive:false});
  function fromHash(){if(!storyReady)return;const requested=location.hash.slice(1)||'';const route=({'S04':'S05/hiding','S04/study':'S05/hiding','S04/recontact':'S05/hiding','S05/accepted':'S06/summer','S08/cad':'S09/reunion_video','S10/shared_study':'S10/graduation_card','S03/photo_mid':'S03/photo_start'})[requested]||requested;const [chapter,beat]=route.split('/');const ci=data.chapters.findIndex(c=>c.id===chapter);if(ci<0)return;const bi=data.chapters[ci].beats.findIndex(b=>b.id===beat);navigate(ci,Math.max(0,bi));}
  $('prev-beat').innerHTML=icon('arrow');$('prev-beat').onclick=()=>{if(state.previous())render();};
  $('restart').innerHTML=icon('replay');$('restart').onclick=()=>navigate(0);
  $('video-play').onclick=toggleVideo;
  $('fullscreen').innerHTML=icon('fullscreen');
  $('fullscreen').hidden=!document.fullscreenEnabled;
  $('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('story').requestFullscreen();}catch{announce('此浏览器无法进入全屏。');}};
  document.addEventListener('fullscreenchange',()=>{$('fullscreen').setAttribute('aria-label',document.fullscreenElement?'退出全屏':'全屏查看');$('fullscreen').setAttribute('aria-pressed',String(!!document.fullscreenElement));});
  document.addEventListener('keydown',e=>{
    if(!storyReady||e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.code==='Space'&&activeVideo&&!e.target.closest('button')){e.preventDefault();toggleVideo();}
    if(e.key==='Escape'&&state.selected){state.cancel();updateInteraction();}
    if(e.key==='ArrowLeft'){e.preventDefault();if(state.previous())render();}
    if(e.key==='ArrowRight'&&state.canSwipe){e.preventDefault();swipeForward();}
  });
  window.addEventListener('hashchange',fromHash);
  function updateMusic(){
    const button=$('music-toggle');button.hidden=!bgm;
    if(!bgm)return;
    button.innerHTML=icon(bgm.paused?'musicOff':'music');
    button.setAttribute('aria-label',bgm.paused?'播放背景音乐':'暂停背景音乐');
    button.setAttribute('aria-pressed',String(!bgm.paused));
  }
  function playMusic(){
    if(!storyReady||!bgm||!musicWanted||document.hidden||!bgm.paused)return;
    bgm.play().then(()=>{musicUnlocked=true;updateMusic();}).catch(()=>updateMusic());
  }
  function prepareMusic(){
    if(!data.backgroundMusic||bgm)return;
    bgm=new Audio();bgm.id='story-bgm';bgm.preload='auto';bgm.loop=true;
    bgm.volume=data.backgroundMusic.volume??.45;bgm.src=media.url(data.backgroundMusic.src);
    document.body.append(bgm);
    for(const event of ['play','pause','error'])bgm.addEventListener(event,updateMusic);
    updateMusic();
  }
  $('music-toggle').onclick=()=>{
    if(!bgm)return;
    if(bgm.paused){musicWanted=true;playMusic();}else{musicWanted=false;bgm.pause();}
  };
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('#music-toggle'))playMusic();},{capture:true});
  document.addEventListener('keydown',e=>{if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&['Enter','Space','ArrowRight','ArrowLeft'].includes(e.code)&&!e.target.closest('#music-toggle'))playMusic();},{capture:true});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){if(activeVideo)activeVideo.pause();if(bgm)bgm.pause();}
    else if(musicUnlocked)playMusic();
  });
  function progress(info){
    const percent=info.total?Math.min(100,Math.round(info.bytes/info.total*1000)/10):0;
    $('asset-progress').setAttribute('aria-valuenow',String(percent));
    $('asset-progress').setAttribute('aria-valuetext',`已准备${info.completed}项，共${info.count}项`);
    $('asset-progress-fill').style.width=percent+'%';
  }
  async function boot(){
    $('asset-retry').hidden=true;$('asset-progress').hidden=false;
    $('stage').setAttribute('aria-busy','true');document.body.dataset.preload='loading';
    try{
      await media.prepare(progress);storyReady=true;prepareMusic();
      $('asset-preload').hidden=true;$('picture-controls').hidden=false;
      $('stage').setAttribute('aria-busy','false');document.body.dataset.preload='ready';
      fromHash();if(document.body.dataset.ready!=='true')render();
    }catch{
      $('asset-retry').hidden=false;$('asset-progress').hidden=true;
      document.body.dataset.preload='error';
      $('stage').setAttribute('aria-busy','false');announce('部分素材尚未载入，点击圆形箭头继续准备。');
    }
  }
  $('preload-cover').src=data.assets[data.chapters[0].beats[0].art].src;
  $('asset-retry').innerHTML=icon('replay');$('asset-retry').onclick=boot;
  boot();
})();
