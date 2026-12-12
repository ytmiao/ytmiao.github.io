/**
 * ProgressTracker - 故事进度追踪与持久化
 */
(function(){
'use strict';

const STORAGE_KEY='connected_living_progress';

const CHAPTERS=[
  {id:'morning-home',title:'早晨·居家',icon:'🌅'},
  {id:'commute-car',title:'出行·上车',icon:'🚗'},
  {id:'office-collab',title:'办公·协同',icon:'💼'},
  {id:'evening-home',title:'傍晚·归家',icon:'🌆'},
];

class ProgressTracker{
  constructor(){
    this.state={currentChapter:0,completedSteps:{},lastActiveStep:null,timestamp:0};
    CHAPTERS.forEach(ch=>{this.state.completedSteps[ch.id]=[]});
    this.el=document.getElementById('progress-tracker');
    this.onChapterClickCb=null;
    this.load();
    // Delay initial render until STORY_DATA is available
    setTimeout(()=>this.render(),500);
  }

  render(){
    if(!this.el)return;
    const chIdx=this.state.currentChapter;
    const ch=CHAPTERS[chIdx];
    if(!ch){this.el.innerHTML='';return}
    const storyData=window.NarrativeDemo&&window.NarrativeDemo.STORY_DATA;
    const chData=storyData?storyData.chapters[chIdx]:null;
    const completedSteps=this.state.completedSteps[ch.id]||[];

    let html=`<div class="pt-header">${ch.icon} ${ch.title}</div>`;

    // Show story steps
    if(chData&&chData.steps){
      html+='<div class="pt-steps">';
      chData.steps.forEach(step=>{
        const done=completedSteps.includes(step.id);
        const plain=step.narration.replace(/<[^>]+>/g,'').substring(0,25);
        html+=`<div class="pt-step ${done?'done':''}"><span class="pt-check">${done?'✅':'○'}</span><span class="pt-step-text">${plain}...</span></div>`;
      });
      html+='</div>';
    }

    // Show available features in current scene
    const sceneDevices=this._getSceneDevices(ch);
    if(sceneDevices.length>0){
      html+='<div class="pt-features"><div class="pt-feat-title">可体验功能</div>';
      sceneDevices.forEach(d=>{
        html+=`<div class="pt-feat">${d.icon} ${d.name}</div>`;
      });
      html+='</div>';
    }

    this.el.innerHTML=html;
  }

  _getSceneDevices(ch){
    // Get interactable devices for the current chapter's scene
    const sceneName=ch.id==='morning-home'||ch.id==='evening-home'?'home':
                    ch.id==='commute-car'?'street':
                    ch.id==='office-collab'?'office':'street';
    const devices=[];
    if(window._gameInteractables){
      window._gameInteractables.forEach(it=>{
        if(it.scene===sceneName&&it.name!=='出门'&&it.name!=='上车'&&it.name!=='下车'){
          devices.push({icon:it.icon,name:it.name});
        }
      });
    }
    return devices;
  }

  setChapterStatus(index,status){
    // status not directly stored; derived from completedSteps
    if(status==='in_progress')this.state.currentChapter=index;
    this.render();
  }

  setStepCompleted(chapterId,stepId){
    if(!this.state.completedSteps[chapterId])this.state.completedSteps[chapterId]=[];
    if(!this.state.completedSteps[chapterId].includes(stepId)){
      this.state.completedSteps[chapterId].push(stepId);
    }
    this.state.lastActiveStep=stepId;
    this.save();
    this.render();
  }

  showCompletionAnim(stepId){
    // Brief flash on the tracker
    if(this.el)this.el.classList.add('pt-flash');
    setTimeout(()=>{if(this.el)this.el.classList.remove('pt-flash')},600);
  }

  isChapterComplete(chapterId){
    // Will be checked against actual step count by NarrativeEngine
    return this._chapterMarkedComplete&&this._chapterMarkedComplete[chapterId];
  }

  markChapterComplete(chapterId){
    if(!this._chapterMarkedComplete)this._chapterMarkedComplete={};
    this._chapterMarkedComplete[chapterId]=true;
    this.save();this.render();
  }

  getCompletedSteps(chapterId){return this.state.completedSteps[chapterId]||[]}
  getLastActiveStep(){return this.state.lastActiveStep}

  onChapterClick(cb){this.onChapterClickCb=cb}

  save(){
    this.state.timestamp=Date.now();
    try{
      localStorage.setItem(STORAGE_KEY,JSON.stringify({
        ...this.state,
        _chapterMarkedComplete:this._chapterMarkedComplete||{}
      }));
    }catch(e){console.warn('进度保存失败:',e.message)}
  }

  load(){
    try{
      const raw=localStorage.getItem(STORAGE_KEY);
      if(raw){
        const data=JSON.parse(raw);
        if(data.currentChapter!==undefined)this.state.currentChapter=data.currentChapter;
        if(data.completedSteps)this.state.completedSteps=data.completedSteps;
        if(data.lastActiveStep)this.state.lastActiveStep=data.lastActiveStep;
        if(data._chapterMarkedComplete)this._chapterMarkedComplete=data._chapterMarkedComplete;
      }
    }catch(e){console.warn('进度加载失败:',e.message)}
  }

  reset(){
    this.state={currentChapter:0,completedSteps:{},lastActiveStep:null,timestamp:0};
    CHAPTERS.forEach(ch=>{this.state.completedSteps[ch.id]=[]});
    this._chapterMarkedComplete={};
    this.save();this.render();
  }
}

window.NarrativeDemo=window.NarrativeDemo||{};
window.NarrativeDemo.ProgressTracker=ProgressTracker;
window.NarrativeDemo.CHAPTERS=CHAPTERS;

})();
