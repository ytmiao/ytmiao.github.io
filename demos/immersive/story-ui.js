/**
 * StoryUI - 旁白面板、章节标题卡、完成画面、空闲提示
 */
(function(){
'use strict';

class StoryUI{
  constructor(){
    this.panel=document.getElementById('story-panel');
    this.textEl=document.getElementById('sp-text');
    this.continueBtn=document.getElementById('sp-continue');
    this.skipBtn=document.getElementById('sp-skip');
    this.chapterCard=document.getElementById('chapter-card');
    this.completionScreen=document.getElementById('completion-screen');
    this._onContinue=null;
    this._onSkip=null;

    if(this.continueBtn){
      this.continueBtn.addEventListener('click',()=>{if(this._onContinue&&!this.continueBtn.disabled)this._onContinue()});
    }
    if(this.skipBtn){
      this.skipBtn.addEventListener('click',()=>{if(this._onSkip)this._onSkip()});
    }
    const replayBtn=document.getElementById('comp-replay');
    if(replayBtn){
      replayBtn.addEventListener('click',()=>{
        this.hideCompletionScreen();
        if(this._onReplay)this._onReplay();
      });
    }
  }

  /** 显示旁白文本 */
  showNarration(text,options){
    const opts=Object.assign({showContinue:true,showSkip:true,keyHint:null},options);
    if(!this.panel)return;
    let html=text;
    if(opts.keyHint){
      html+=` <kbd>${opts.keyHint}</kbd>`;
    }
    this.textEl.innerHTML=html;
    this.panel.classList.remove('hidden');
    this.continueBtn.style.display=opts.showContinue?'':'none';
    this.skipBtn.style.display=opts.showSkip?'':'none';
    this.setContinueEnabled(false); // disabled until action completes
  }

  hideNarration(){
    if(this.panel)this.panel.classList.add('hidden');
  }

  setContinueEnabled(enabled){
    if(this.continueBtn)this.continueBtn.disabled=!enabled;
  }

  /** 章节标题卡（2秒淡入淡出） */
  showChapterCard(title,desc,icon){
    if(!this.chapterCard)return;
    // Determine chapter number from narrative engine
    const eng=window.NarrativeDemo&&window.NarrativeDemo.engine;
    const chNum=eng?(eng.currentChapter+1):1;
    const numEl=document.getElementById('cc-num');
    if(numEl)numEl.textContent='— 第 '+['一','二','三','四'][chNum-1]+' 幕 —';
    document.getElementById('cc-icon').textContent=icon||'📖';
    document.getElementById('cc-title').textContent=title;
    document.getElementById('cc-desc').textContent=desc||'';
    this.chapterCard.classList.remove('hidden');
    // Reset animations by forcing reflow
    this.chapterCard.style.animation='none';
    this.chapterCard.offsetHeight;
    this.chapterCard.style.animation='';
    return new Promise(resolve=>{
      setTimeout(()=>{
        this.chapterCard.style.opacity='0';
        this.chapterCard.style.transition='opacity .6s';
        setTimeout(()=>{
          this.chapterCard.classList.add('hidden');
          this.chapterCard.style.opacity='';
          this.chapterCard.style.transition='';
          resolve();
        },600);
      },2500);
    });
  }

  /** 完成总结画面 */
  showCompletionScreen(summary){
    if(!this.completionScreen)return;
    document.getElementById('comp-summary').innerHTML=summary;
    this.completionScreen.classList.remove('hidden');
  }

  hideCompletionScreen(){
    if(this.completionScreen)this.completionScreen.classList.add('hidden');
  }

  /** 空闲提示 */
  showIdleHint(text){
    if(!this.textEl||!this.panel)return;
    // Append hint below current narration
    const existing=this.panel.querySelector('.sp-idle-hint');
    if(existing)existing.remove();
    const hint=document.createElement('div');
    hint.className='sp-idle-hint';
    hint.textContent='💡 '+text;
    hint.style.cssText='color:rgba(255,105,0,.7);font-size:11px;margin-top:6px;text-align:center;animation:fadeIn .3s';
    this.textEl.parentElement.insertBefore(hint,this.textEl.nextSibling);
    setTimeout(()=>hint.remove(),5000);
  }

  onContinue(cb){this._onContinue=cb}
  onSkip(cb){this._onSkip=cb}
  onReplay(cb){this._onReplay=cb}
}

window.NarrativeDemo=window.NarrativeDemo||{};
window.NarrativeDemo.StoryUI=StoryUI;

})();
