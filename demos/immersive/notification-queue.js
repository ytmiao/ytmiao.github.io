/**
 * NotificationQueue - 通知排队系统，支持上下文提示
 * 替代 game.js 中的 notify() 函数
 */
(function(){
'use strict';

class NotificationQueue{
  constructor(){
    this.queue=[];
    this.current=null;
    this.timer=null;
    this.el=document.getElementById('notification');
    this.iconEl=this.el?.querySelector('.notif-icon');
    this.textEl=this.el?.querySelector('.notif-text');
    // Create context hint element if not exists
    this.hintEl=document.getElementById('notif-hint');
    if(!this.hintEl&&this.el){
      this.hintEl=document.createElement('div');
      this.hintEl.id='notif-hint';
      this.hintEl.className='notif-hint hidden';
      this.el.parentElement.insertBefore(this.hintEl,this.el.nextSibling);
    }
  }

  /** 推送通知（立即替换当前通知） */
  push(icon,text,options){
    const opts=Object.assign({contextHint:null,duration:3000},options);
    const item={icon,text,contextHint:opts.contextHint,duration:opts.duration};
    // Clear any queued items and replace current immediately
    this.queue=[];
    clearTimeout(this.timer);
    this.current=item;
    if(this.iconEl)this.iconEl.textContent=item.icon;
    if(this.textEl)this.textEl.textContent=item.text;
    if(this.el){
      this.el.classList.remove('hidden');
      this.el.classList.add('show');
    }
    // Context hint
    if(item.contextHint&&this.hintEl){
      this.hintEl.textContent=item.contextHint;
      this.hintEl.classList.remove('hidden');
      clearTimeout(this._hintTimer);
      this._hintTimer=setTimeout(()=>{this.hintEl.classList.add('hidden')},4000);
    }else if(this.hintEl){
      this.hintEl.classList.add('hidden');
    }
    // Auto dismiss
    this.timer=setTimeout(()=>{
      if(this.el)this.el.classList.remove('show');
      setTimeout(()=>{
        if(this.el)this.el.classList.add('hidden');
        if(this.hintEl)this.hintEl.classList.add('hidden');
        this.current=null;
      },500);
    },item.duration);
  }

  clear(){
    this.queue=[];
    clearTimeout(this.timer);
    if(this.el){this.el.classList.remove('show');this.el.classList.add('hidden')}
    if(this.hintEl)this.hintEl.classList.add('hidden');
    this.current=null;
  }
}

window.NarrativeDemo=window.NarrativeDemo||{};
window.NarrativeDemo.NotificationQueue=NotificationQueue;

})();
