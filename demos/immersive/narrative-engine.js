/**
 * NarrativeEngine - 叙事故事引擎核心
 * 管理故事章节/步骤推进、条件检测、动作执行、状态持久化
 */
(function(){
'use strict';

// === 故事数据 ===
const STORY_DATA={
  chapters:[
    {
      id:'morning-home',title:'早晨·居家',description:'智能家居的清晨协奏曲',icon:'🌅',scene:'home',
      steps:[
        {id:'in-bed',type:'interact',
          narration:'清晨6:30，小张还在睡梦中...<span class="sp-dim">按 <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 起床</span>',
          trigger:{type:'manual'},
          actions:[],
          completion:{type:'manual'}},
        {id:'morning-lights',type:'auto',
          narration:'<span class="sp-highlight">HyperMind 感知到起床</span>，灯光自动亮起，窗帘缓缓拉开<span class="sp-dim">智能家居早安场景自动执行</span>',
          trigger:{type:'auto',delay:500},
          actions:[{type:'notify',icon:'💡',text:'早安模式 - 灯光亮起，窗帘拉开',contextHint:'智能家居感知到起床动作，自动执行早安场景'}],
          completion:{type:'auto',delay:5000}},
        {id:'watch-tv',type:'interact',
          narration:'走到客厅，<span class="sp-highlight">打开电视</span>看看早间新闻<span class="sp-dim">靠近电视区域按 <kbd>E</kbd></span>',
          trigger:{type:'interact_device',device:'电视',key:'E'},
          actions:[{type:'screen_content',screen:'tv',content:'tv-news'},{type:'notify',icon:'📺',text:'电视已打开 - 正在播放早间新闻',contextHint:'也可以说"语音助手，打开电视"语音控制'}],
          completion:{type:'interact',device:'电视'}},
        {id:'speaker-control',type:'interact',
          narration:'试试用<span class="sp-highlight">语音助手音箱</span>语音控制<span class="sp-dim">靠近音箱按 <kbd>E</kbd></span>',
          trigger:{type:'interact_device',device:'语音助手音箱',key:'E'},
          actions:[{type:'notify',icon:'🔊',text:'"语音助手，今天天气怎么样？"',contextHint:'语音控制全屋设备，查天气、播音乐、设闹钟'}],
          completion:{type:'interact',device:'语音助手音箱'}},
        {id:'leave-home',type:'interact',
          narration:'该出门上班了！走向<span class="sp-highlight">门口</span><span class="sp-dim">靠近门口按 <kbd>E</kbd> 出门</span>',
          trigger:{type:'interact_device',device:'出门',key:'E'},
          actions:[{type:'notify',icon:'📺',text:'检测到离家 - 电视内容已流转到手机',contextHint:'家里还有人看电视不会关闭，内容同步到你的手机继续看'}],
          completion:{type:'interact',device:'出门'}},
      ]
    },
    {
      id:'commute-car',title:'出行·上车',description:'无缝衔接的智能出行',icon:'🚗',scene:'street',
      steps:[
        {id:'approach-car',type:'proximity',
          narration:'小张走向停在路边的<span class="sp-highlight">智能汽车</span>。<span class="sp-dim">靠近车辆，手机蓝牙自动感应解锁</span>',
          trigger:{type:'proximity',target:'智能汽车',range:4.5},
          actions:[{type:'notify',icon:'🔓',text:'蓝牙感应解锁 - 欢迎回来',contextHint:'手机蓝牙自动感应，无需掏出手机即可解锁车辆'}],
          completion:{type:'auto',delay:2500}},
        {id:'enter-car',type:'interact',
          narration:'车已解锁，<span class="sp-highlight">上车</span>体验智能座舱。<span class="sp-dim">靠近车门按 <kbd>E</kbd> 上车</span>',
          trigger:{type:'interact_device',device:'上车',key:'E'},
          actions:[],
          completion:{type:'interact',device:'上车'}},
        {id:'auto-connect',type:'auto',
          narration:'落座关门，<span class="sp-highlight">手机自动连接车机</span>。<span class="sp-dim">互联 · 无感连接</span>',
          trigger:{type:'scene_enter',scene:'carInside',delay:500},
          actions:[{type:'notify',icon:'📱',text:'手机已自动连接车机',contextHint:'主驾落座自动连接，中控屏出现手机图标，一键即可操作'}],
          completion:{type:'auto',delay:1500}},
        {id:'nav-transfer',type:'auto',
          narration:'手机上的<span class="sp-highlight">导航自动流转到车机</span>。<span class="sp-dim">上车前设好目的地，上车即走</span>',
          trigger:{type:'auto',delay:300},
          actions:[{type:'notify',icon:'🗺️',text:'导航已自动流转到车机中控屏',contextHint:'手机导航路线自动同步到车机大屏，无需重新输入目的地'},{type:'car_screen',content:'nav'}],
          completion:{type:'auto',delay:2000}},
        {id:'music-resume',type:'interact',
          narration:'试试<span class="sp-highlight">音乐断点续播</span>。<span class="sp-dim">点击底部「🎵 音乐流转」按钮体验</span>',
          trigger:{type:'car_button',button:'screen'},
          actions:[{type:'notify',icon:'🎵',text:'音乐断点续播 - 从手机接续到车机',contextHint:'上车后音乐自动从手机切换到车机播放，从上次暂停处继续'}],
          completion:{type:'car_button',button:'screen'}},
        {id:'voice-assistant',type:'interact',
          narration:'试试<span class="sp-highlight">语音助手</span>语音助手。<span class="sp-dim">点击底部「🗣️ 语音助手」按钮</span>',
          trigger:{type:'car_button',button:'voice'},
          actions:[{type:'notify',icon:'🗣️',text:'"语音助手，导航去最近的咖啡店"',contextHint:'一句话操作车机和手机，复杂步骤也能一步到位'}],
          completion:{type:'car_button',button:'voice'}},
        {id:'home-camera',type:'interact',
          narration:'在车里也能<span class="sp-highlight">查看家中摄像头</span>。<span class="sp-dim">点击底部「🏠 车家互联」按钮</span>',
          trigger:{type:'car_button',button:'home'},
          actions:[{type:'notify',icon:'🏠',text:'车家互联 - 查看家中摄像头实时画面',contextHint:'在车里随时调用家中摄像头，门铃响了也能一键对讲'}],
          completion:{type:'car_button',button:'home'}},
        {id:'exit-car',type:'interact',
          narration:'到达目的地，<span class="sp-highlight">下车</span>前往办公室。<span class="sp-dim">点击底部「🚪 下车」按钮</span>',
          trigger:{type:'car_button',button:'exit'},
          actions:[],
          completion:{type:'car_button',button:'exit'}},
      ]
    },
    {
      id:'office-collab',title:'办公·协同',description:'跨设备无缝协作',icon:'💼',scene:'office',
      steps:[
        {id:'sit-down',type:'interact',
          narration:'到达办公室，走到你的<span class="sp-highlight">工位</span>坐下。<span class="sp-dim">靠近空工位按 <kbd>E</kbd></span>',
          trigger:{type:'interact_device',device:'坐下办公',key:'E'},
          actions:[],
          completion:{type:'interact',device:'坐下办公'}},
        {id:'pc-connect',type:'interact',
          narration:'桌上的手机显示着桌面。点击<span class="sp-highlight">「💻 电脑互联」</span>，将手机画面同步到电脑。',
          trigger:{type:'desk_button',button:'pc'},
          actions:[{type:'desk_effect',effect:'pc-mirror'},{type:'notify',icon:'💻',text:'手机电脑互联 - 手机画面已同步到电脑',contextHint:'手机与电脑互联，在电脑上直接操作手机应用'}],
          completion:{type:'desk_button',button:'pc'}},
        {id:'tablet-relay',type:'interact',
          narration:'手机上打开了备忘录。注意平板上<span class="sp-highlight">跳动的图标</span>！点击<span class="sp-highlight">「📱 平板接力」</span>将应用接力到平板。',
          trigger:{type:'desk_button',button:'tablet'},
          actions:[{type:'desk_effect',effect:'app-relay'},{type:'notify',icon:'📱',text:'应用接力 - 备忘录已从手机流转到平板',contextHint:'在一台设备上使用的应用，可以在另一台设备上无缝继续'}],
          completion:{type:'desk_button',button:'tablet'}},
        {id:'earphone-switch',type:'interact',
          narration:'耳机正连着手机播放音乐 🎵。点击<span class="sp-highlight">「🎧 耳机流转」</span>，将音频切换到平板播放。',
          trigger:{type:'desk_button',button:'earphone'},
          actions:[{type:'notify',icon:'🎧',text:'耳机音频已从手机切换到平板',contextHint:'耳机跟随音频焦点，在同账号设备间自动切换'}],
          completion:{type:'desk_button',button:'earphone'}},
        {id:'earphone-back',type:'interact',
          narration:'平板在播放 Homeward。点击<span class="sp-highlight">「📱 切回手机」</span>，耳机流转回手机继续听 Chrome Velocity。',
          trigger:{type:'desk_button',button:'phone-back'},
          actions:[{type:'notify',icon:'📱',text:'耳机音频已切回手机',contextHint:'点击哪台设备播放，耳机就自动跟随切换'}],
          completion:{type:'desk_button',button:'phone-back'}},
        {id:'meeting-cast',type:'interact',
          narration:'去<span class="sp-highlight">会议室投屏</span>开会。<span class="sp-dim">点击底部「🚶 站起来」离开工位，走到会议室大屏按 <kbd>E</kbd></span>',
          trigger:{type:'interact_device',device:'会议大屏',key:'E'},
          actions:[{type:'notify',icon:'📊',text:'无线投屏 - 手机画面已投射到会议大屏',contextHint:'无需数据线，手机一键投屏到会议室大屏'}],
          completion:{type:'interact',device:'会议大屏'}},
        {id:'leave-office',type:'interact',
          narration:'下班了，<span class="sp-highlight">回家</span>吧。<span class="sp-dim">走到门口按 <kbd>E</kbd> 下班回家</span>',
          trigger:{type:'interact_device',device:'出门',key:'E'},
          actions:[{type:'time_of_day',tod:'evening'}],
          completion:{type:'interact',device:'出门'}},
      ]
    },
    {
      id:'evening-home',title:'傍晚·归家',description:'温馨互联的居家时光',icon:'🌆',scene:'home',
      steps:[
        {id:'evening-lights',type:'auto',
          narration:'傍晚回到家，<span class="sp-highlight">灯光自动亮起</span>迎接归来。<span class="sp-dim">到家模式自动激活</span>',
          trigger:{type:'scene_enter',delay:800},
          actions:[{type:'time_of_day',tod:'evening'},{type:'notify',icon:'💡',text:'到家模式 - 灯光和空调已自动开启',contextHint:'接近小区时，HyperTask自动激活回家场景'}],
          completion:{type:'auto',delay:3500}},
        {id:'sit-sofa',type:'interact',
          narration:'走到客厅<span class="sp-highlight">沙发</span>坐下看电视。<span class="sp-dim">靠近电视区域按 <kbd>E</kbd></span>',
          trigger:{type:'interact_device',device:'电视',key:'E'},
          actions:[{type:'tv_evening'},{type:'notify',icon:'📺',text:'电视已打开 - 正在播放晚间电视剧',contextHint:'回家后舒适地坐在沙发上看电视'}],
          completion:{type:'interact',device:'电视'}},
        {id:'doorbell',type:'auto',
          narration:'<span class="sp-highlight">门铃响了</span>！电视自动显示门口摄像头画面。',
          trigger:{type:'auto',delay:3000},
          actions:[{type:'tv_doorbell'},{type:'notify',icon:'🔔',text:'有人按门铃 - 门口摄像头画面已推送到电视',contextHint:'智能门铃联动电视，来访者画面自动推送，一键对讲'}],
          completion:{type:'auto',delay:4000}},
        {id:'story-end',type:'auto',
          narration:'<span class="sp-highlight">小张的一天</span>体验完成！<span class="sp-dim">你已经体验了人车家全生态的核心互联功能</span>',
          trigger:{type:'auto',delay:1000},
          actions:[],
          completion:{type:'auto',delay:3000}},
      ]
    },
  ]
};


// === 叙事引擎类 ===
class NarrativeEngine{
  constructor(deps){
    this.storyUI=deps.storyUI;
    this.progressTracker=deps.progressTracker;
    this.notifQueue=deps.notifQueue;
    this.guideIndicator=deps.guideIndicator;
    this.flowSystem=deps.flowSystem;
    this.screenAnimator=deps.screenAnimator;

    this.chapters=STORY_DATA.chapters;
    this.currentChapter=0;
    this.currentStep=0;
    this.active=false;
    this.stepStartTime=0;
    this.idleTime=0;
    this.idleHintShown=false;
    this.waitingForAction=false;
    this.autoTimer=null;
    this.freeMode=false; // after first completion, allow free exploration

    // Bind UI callbacks
    if(this.storyUI){
      this.storyUI.onContinue(()=>this.advanceStep());
      this.storyUI.onSkip(()=>this.skipStep());
      this.storyUI.onReplay(()=>this.restart());
    }
    if(this.progressTracker){
      this.progressTracker.onChapterClick((idx)=>this.replayChapter(idx));
    }
  }

  start(){
    this.active=true;
    if(this.progressTracker)this.progressTracker.render();
    this.beginChapter(0);
  }

  restart(){
    if(this.progressTracker)this.progressTracker.reset();
    this.currentChapter=0;this.currentStep=0;
    if(window.setTimeOfDay)window.setTimeOfDay('morning');
    this._unlockAllInteractables();
    if(this._onRestart)this._onRestart();
    this.start();
  }

  beginChapter(index){
    if(index>=this.chapters.length){this._showCompletion();return}
    this.currentChapter=index;
    this.currentStep=0;
    const ch=this.chapters[index];

    // Set time of day based on chapter
    if(window.setTimeOfDay){
      if(ch.id==='evening-home')window.setTimeOfDay('evening');
      else if(ch.id==='morning-home'||ch.id==='commute-car'||ch.id==='office-collab')window.setTimeOfDay('morning');
    }

    if(this.progressTracker){
      this.progressTracker.setChapterStatus(index,'in_progress');
      this.progressTracker.render();
    }

    // Show chapter title card, then begin first step
    // Skip card if already in the target scene (user navigated manually)
    if(this.storyUI){
      this.storyUI.hideNarration();
      this.storyUI.showChapterCard(ch.title,ch.description,ch.icon).then(()=>{
        if(this._onSceneRequest)this._onSceneRequest(ch.scene);
        this._beginCurrentStep();
      });
    }else{
      if(this._onSceneRequest)this._onSceneRequest(ch.scene);
      this._beginCurrentStep();
    }
  }

  _beginCurrentStep(){
    const ch=this.chapters[this.currentChapter];
    if(!ch||this.currentStep>=ch.steps.length){
      this._completeChapter();return;
    }
    const step=ch.steps[this.currentStep];
    this.stepStartTime=performance.now();
    this.idleTime=0;this.idleHintShown=false;
    this.waitingForAction=step.type!=='auto';

    // Lock interactables: only the current step's target device is enabled
    this._lockInteractables(ch,step);

    // Execute preAction if defined (setup state before user sees the step)
    if(step.preAction){
      if(step.preAction.type==='desk_effect'&&this._onDeskEffect){
        this._onDeskEffect(step.preAction.effect);
      }
    }

    // Show narration
    if(this.storyUI){
      this.storyUI.showNarration(step.narration,{
        showContinue:false,showSkip:false,
        keyHint:step.trigger?.key||null
      });
    }

    // Set guide indicator for interact/proximity steps
    if(step.type==='interact'||step.type==='proximity'){
      // Find target device position from interactables
      if(this.guideIndicator&&this._findDevicePosition){
        const pos=this._findDevicePosition(step.trigger?.device,ch.scene);
        if(pos)this.guideIndicator.setTarget(pos);
      }
    }

    // Auto-trigger steps: execute actions then advance quickly (no long timeout)
    if(step.type==='auto'){
      const delay=step.trigger?.delay||500;
      this.autoTimer=setTimeout(()=>{
        this._executeActions(step);
        // Advance after actions finish (short delay based on action count)
        const actionTime=step.actions?.length?step.actions.length*800+300:500;
        this.autoTimer=setTimeout(()=>{
          this.advanceStep();
        },actionTime);
      },delay);
    }
    // interact and proximity steps: NO auto-advance, wait for user action
  }

  _executeActions(step){
    if(!step.actions)return;
    step.actions.forEach((action,i)=>{
      setTimeout(()=>{
        if(action.type==='notify'&&this.notifQueue){
          this.notifQueue.push(action.icon,action.text,{contextHint:action.contextHint});
        }
        if(action.type==='screen_content'&&this.screenAnimator){
          this.screenAnimator.setContent(action.screen,action.content,action.options);
        }
        // Car screen content (nav, music, etc.)
        if(action.type==='car_screen'&&this._onCarScreen){
          this._onCarScreen(action.content);
        }
        // Car music playback
        if(action.type==='car_music'&&this._onCarMusic){
          this._onCarMusic(action.play);
        }
        // Desk visual effects
        if(action.type==='desk_effect'&&this._onDeskEffect){
          this._onDeskEffect(action.effect);
        }
        // Time of day change
        if(action.type==='time_of_day'&&window.setTimeOfDay){
          window.setTimeOfDay(action.tod);
        }
        // TV doorbell camera view
        if(action.type==='tv_doorbell'&&window._showTVDoorbell){
          window._showTVDoorbell();
        }
        // TV evening program
        if(action.type==='tv_evening'&&window._showTVEvening){
          window._showTVEvening();
        }
      },i*800);
    });
  }

  advanceStep(){
    clearTimeout(this.autoTimer);
    if(this.guideIndicator)this.guideIndicator.clearTarget();

    const ch=this.chapters[this.currentChapter];
    const step=ch?.steps[this.currentStep];
    if(step){
      if(this.progressTracker){
        this.progressTracker.setStepCompleted(ch.id,step.id);
        this.progressTracker.showCompletionAnim(step.id);
      }
    }

    this.currentStep++;
    if(this.currentStep>=ch.steps.length){
      this._completeChapter();
    }else{
      this._beginCurrentStep();
    }
  }

  skipStep(){
    this.advanceStep();
  }

  // Skip to a specific step by ID in the current chapter
  skipToStep(stepId){
    if(!this.active)return;
    clearTimeout(this.autoTimer);
    if(this.guideIndicator)this.guideIndicator.clearTarget();
    const ch=this.chapters[this.currentChapter];
    if(!ch)return;
    const idx=ch.steps.findIndex(s=>s.id===stepId);
    if(idx>=0&&idx>this.currentStep){
      this.currentStep=idx;
      this._beginCurrentStep();
    }
  }

  _completeChapter(){
    const ch=this.chapters[this.currentChapter];
    if(this.progressTracker&&ch)this.progressTracker.markChapterComplete(ch.id);
    if(this.storyUI)this.storyUI.hideNarration();
    this.currentChapter++;
    if(this.currentChapter>=this.chapters.length){
      this._showCompletion();
    }else{
      setTimeout(()=>this.beginChapter(this.currentChapter),500);
    }
  }

  _showCompletion(){
    this.active=false;
    this.freeMode=true; // enable free exploration on replay
    this._unlockAllInteractables();
    if(this.storyUI){
      this.storyUI.hideNarration();
      this.storyUI.showCompletionScreen(
        `<div style="text-align:center;margin-bottom:10px">小张的一天，你体验了人车家全生态互联</div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;text-align:left;font-size:12px;line-height:1.8">
        <div><div style="color:#FF6900;font-weight:600;margin-bottom:4px">🏠 居家</div>
        ✦ 智能早安模式<br>✦ 手机投屏电视<br>✦ 语音助手语音控制<br>✦ 离家内容流转<br>✦ 到家自动激活<br>✦ 门铃联动电视</div>
        <div><div style="color:#FF6900;font-weight:600;margin-bottom:4px">🚗 出行</div>
        ✦ 蓝牙感应解锁<br>✦ 自动连接车机<br>✦ 导航自动流转<br>✦ 音乐断点续播<br>✦ 语音助手助手<br>✦ 车家远程互联</div>
        <div><div style="color:#FF6900;font-weight:600;margin-bottom:4px">💼 办公</div>
        ✦ 手机电脑互联<br>✦ 应用接力<br>✦ 耳机音频流转<br>✦ 会议无线投屏</div>
        </div>`
      );
    }
  }

  replayChapter(index){
    if(this.storyUI)this.storyUI.hideCompletionScreen();
    this.active=true;
    this.beginChapter(index);
  }

  // === 事件回调（供 game.js 调用） ===
  onDeviceInteract(deviceName,scene){
    if(!this.active||!this.waitingForAction)return;
    const ch=this.chapters[this.currentChapter];
    const step=ch?.steps[this.currentStep];
    if(!step||step.type!=='interact')return;
    if(step.trigger?.device===deviceName){
      this._executeActions(step);
      this.waitingForAction=false;
      if(this.guideIndicator)this.guideIndicator.clearTarget();
      const delay=step.actions?.length?step.actions.length*800+500:100;
      setTimeout(()=>{
        this.advanceStep();
      },delay);
    }
  }

  onCarButton(button){
    if(!this.active||!this.waitingForAction)return;
    const ch=this.chapters[this.currentChapter];
    const step=ch?.steps[this.currentStep];
    if(!step)return;
    if(step.trigger?.type==='car_button'&&step.trigger.button===button){
      this._executeActions(step);
      this.waitingForAction=false;
      this.advanceStep(); // immediate, no delay
    }
  }

  onDeskButton(button){
    if(!this.active)return;
    const ch=this.chapters[this.currentChapter];
    const step=ch?.steps[this.currentStep];
    if(!step)return;
    if(!this.waitingForAction)return;
    if(step.trigger?.type==='desk_button'&&step.trigger.button===button){
      this._executeActions(step);
      this.waitingForAction=false;
      this.advanceStep(); // immediate, no delay
    }
  }

  onSceneEnter(sceneName){
    if(!this.active)return;
    const ch=this.chapters[this.currentChapter];

    // If the user manually switched to a scene that doesn't match the current chapter,
    // find the matching chapter and jump to it
    if(ch){
      const chScene=ch.scene;
      const matchesCurrent=chScene===sceneName||
        // commute-car chapter uses 'street' but also has carInside steps
        (ch.id==='commute-car'&&sceneName==='carInside')||
        // office chapter uses 'office' but also has deskInside steps
        (ch.id==='office-collab'&&sceneName==='deskInside');

      if(!matchesCurrent){
        // Find the best matching chapter for this scene
        // Prefer chapters we haven't started yet, or the latest one matching this scene
        let bestIdx=-1;
        for(let i=0;i<this.chapters.length;i++){
          const c=this.chapters[i];
          if(c.scene===sceneName){
            // For 'home' scene: pick morning if not done, otherwise evening
            if(i>=this.currentChapter||bestIdx===-1){
              bestIdx=i;
            }
          }
          // carInside maps to commute-car chapter
          if(sceneName==='carInside'&&c.id==='commute-car'&&i>=this.currentChapter){
            bestIdx=i;
          }
          // deskInside maps to office-collab chapter
          if(sceneName==='deskInside'&&c.id==='office-collab'&&i>=this.currentChapter){
            bestIdx=i;
          }
        }
        if(bestIdx>=0&&bestIdx!==this.currentChapter){
          clearTimeout(this.autoTimer);
          if(this.guideIndicator)this.guideIndicator.clearTarget();
          this.beginChapter(bestIdx);
          return;
        }
      }
    }

    // Normal scene_enter trigger check for current step
    const step=ch?.steps[this.currentStep];
    if(!step)return;
    if(step.trigger?.type==='scene_enter'&&(!step.trigger.scene||step.trigger.scene===sceneName)){
      if(step.type==='auto'){
        const delay=step.trigger.delay||500;
        this.autoTimer=setTimeout(()=>{
          this._executeActions(step);
          if(step.completion?.type==='auto'){
            this.autoTimer=setTimeout(()=>{
              this.advanceStep();
            },step.completion.delay||2000);
          }
        },delay);
      }
    }
  }

  // Proximity check (called from game.js updateInteraction)
  checkProximity(playerPos,deviceName,distance){
    if(!this.active||!this.waitingForAction)return;
    const ch=this.chapters[this.currentChapter];
    const step=ch?.steps[this.currentStep];
    if(!step||step.type!=='proximity')return;
    if(step.trigger?.target===deviceName&&distance<(step.trigger.range||4)){
      this._executeActions(step);
      this.waitingForAction=false;
      if(this.guideIndicator)this.guideIndicator.clearTarget();
      // Advance after actions play
      const actionTime=step.actions?.length?step.actions.length*800+300:500;
      this.autoTimer=setTimeout(()=>{
        this.advanceStep();
      },actionTime);
    }
  }

  // Idle timeout check
  update(dt){
    if(!this.active||!this.waitingForAction)return;
    this.idleTime+=dt*1000;
    if(this.idleTime>10000&&!this.idleHintShown){
      this.idleHintShown=true;
      const ch=this.chapters[this.currentChapter];
      const step=ch?.steps[this.currentStep];
      if(step&&this.storyUI){
        this.storyUI.showIdleHint('试试按照提示操作吧！');
      }
    }
  }

  // Scene request callback (set by game.js)
  onSceneRequest(cb){this._onSceneRequest=cb}
  // Device position finder (set by game.js)
  setDevicePositionFinder(fn){this._findDevicePosition=fn}
  // Car screen callback (set by game.js)
  onCarScreen(cb){this._onCarScreen=cb}
  // Car music callback (set by game.js)
  onCarMusic(cb){this._onCarMusic=cb}
  // Desk effect callback (set by game.js)
  onDeskEffect(cb){this._onDeskEffect=cb}
  // Restart callback (set by game.js)
  onRestart(cb){this._onRestart=cb}

  // Lock/unlock interactables so only the current step's target is active
  _lockInteractables(ch,step){
    if(!window._gameInteractables)return;
    if(this.freeMode)return; // free mode: no locking
    const items=window._gameInteractables;
    const targetDevice=step.trigger?.device||step.trigger?.target||null;
    const chScene=ch.scene;
    // For auto steps or car/desk button steps, unlock all (buttons handle those)
    if(step.type==='auto'||step.trigger?.type==='car_button'||step.trigger?.type==='desk_button'){
      items.forEach(it=>{if(it._narrativeLocked){it._narrativeLocked=false}});
      return;
    }
    // For interact/proximity steps, lock same-scene items except the target
    items.forEach(it=>{
      // Never lock carInside or deskInside items (those scenes use buttons, not E-key)
      if(it.scene==='carInside'||it.scene==='deskInside')return;
      // Only lock items in the chapter's scene
      const inScope=it.scene===chScene;
      if(!inScope)return;
      if(it.name===targetDevice){
        it._narrativeLocked=false;
      }else{
        it._narrativeLocked=true;
      }
    });
  }

  _unlockAllInteractables(){
    if(!window._gameInteractables)return;
    window._gameInteractables.forEach(it=>{it._narrativeLocked=false});
  }
}

window.NarrativeDemo=window.NarrativeDemo||{};
window.NarrativeDemo.NarrativeEngine=NarrativeEngine;
window.NarrativeDemo.STORY_DATA=STORY_DATA;

})();
