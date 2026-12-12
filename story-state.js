(function(root){
  'use strict';
  class StoryState {
    constructor(chapters){this.chapters=chapters;this.chapter=0;this.beat=0;this.revision=0;this.selected=false;this.touched=new Set();this.captured=false;this.capturing=false;this.mediaStarted=false;}
    current(){return this.chapters[this.chapter].beats[this.beat];}
    token(){return `${this.chapter}:${this.beat}:${this.revision}`;}
    resetInput(){this.selected=false;this.touched.clear();this.captured=false;this.capturing=false;this.mediaStarted=false;this.revision++;}
    jump(chapter,beat=0){if(!Number.isInteger(chapter)||!Number.isInteger(beat)||!this.chapters[chapter]?.beats[beat])return false;this.chapter=chapter;this.beat=beat;this.resetInput();return true;}
    next(){if(this.beat+1<this.chapters[this.chapter].beats.length)return this.jump(this.chapter,this.beat+1);if(this.chapter+1<this.chapters.length)return this.jump(this.chapter+1,0);return false;}
    previous(){if(this.beat>0)return this.jump(this.chapter,this.beat-1);if(this.chapter>0)return this.jump(this.chapter-1,this.chapters[this.chapter-1].beats.length-1);return false;}
    select(token){if(token!==this.token()||this.current().interaction.type!=='drag'||this.mediaStarted)return false;this.selected=!this.selected;return true;}
    cancel(){this.selected=false;}
    get canSwipe(){
      return (this.current().interaction.type==='drag'&&!!this.current().video&&this.mediaStarted)||['camera','swipe','video'].includes(this.current().interaction.type)||(this.current().interaction.type==='tap'&&
        (this.currentChapter.beats[this.beat+1]||this.chapters[this.chapter+1]?.beats[0])?.interaction.type==='camera');
    }
    swipe(token){
      if(token!==this.token())return {changed:false,reason:'stale'};
      if(!this.canSwipe)return {changed:false,reason:'invalid'};
      if(this.current().interaction.type==='camera'&&!this.captured)return {changed:false,reason:'needs-photo'};
      if(this.current().video&&this.terminal)return {changed:false,reason:'video-end'};
      return {changed:this.next(),reason:'swipe'};
    }
    completeCapture(token){
      if(token!==this.token())return {changed:false,reason:'stale'};
      if(this.current().interaction.type!=='camera'||!this.capturing)return {changed:false,reason:'invalid'};
      this.capturing=false;this.captured=true;
      return {changed:false,reason:'captured'};
    }
    completeMedia(token){
      if(token!==this.token())return {changed:false,reason:'stale'};
      if(!['video','tap-play'].includes(this.current().interaction.type)&&!(this.current().interaction.type==='drag'&&this.current().video&&this.mediaStarted))return {changed:false,reason:'invalid'};
      if(this.current().video?.end_behavior==='hold')return {changed:false,reason:'hold'};
      return {changed:this.next(),reason:'ended'};
    }
    hit(token,target,{dragged=false}={}){
      if(token!==this.token())return {changed:false,reason:'stale'};
      const i=this.current().interaction;
      if(i.type==='hold'||i.type==='video'||i.type==='swipe'||!i.targets.some(t=>t.id===target))return {changed:false,reason:'invalid'};
      if(i.type==='camera'){
        if(this.capturing)return {changed:false,reason:'busy'};
        if(this.captured)return {changed:false,reason:'already-captured'};
        this.capturing=true;return {changed:false,reason:'capture-started'};
      }
      if(i.type==='drag'&&this.mediaStarted)return {changed:false,reason:'already-playing'};
      if(i.type==='drag'&&!dragged&&!this.selected)return {changed:false,reason:'select-first'};
      if(i.type==='drag'&&this.current().video){
        this.mediaStarted=true;this.selected=false;
        return {changed:false,reason:'media-started'};
      }
      if(i.type==='dual'){
        if(this.touched.has(target))return {changed:false,reason:'repeated'};
        this.touched.add(target);
        if(this.touched.size<i.targets.length)return {changed:false,reason:'partial'};
      }
      return {changed:this.next(),reason:'advance'};
    }
    get terminal(){return this.chapter===this.chapters.length-1&&this.beat===this.currentChapter.beats.length-1;}
    get currentChapter(){return this.chapters[this.chapter];}
    get ordinal(){return this.chapters.slice(0,this.chapter).reduce((n,c)=>n+c.beats.length,0)+this.beat+1;}
  }
  if(typeof module!=='undefined'&&module.exports)module.exports=StoryState;else root.StoryState=StoryState;
})(typeof window!=='undefined'?window:globalThis);
