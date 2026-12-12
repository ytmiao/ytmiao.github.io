(function(){
'use strict';
const D=window.CONTINUITY_DATA,E=window.ContinuityEngine,$=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BASE=Date.parse('2026-12-11T19:10:00+08:00'),STORE='yating-continuity-prototype-v2';
let saved={};try{saved=JSON.parse(localStorage.getItem(STORE)||localStorage.getItem('yating-continuity-prototype-v1')||'{}');}catch{}
let memory=saved.memory&&Array.isArray(saved.memory.history)?saved.memory:E.freshMemory();memory.generation ||= 'migrated-v1';
let now=Number.isFinite(saved.now)?saved.now:BASE,eventSerial=saved.eventSerial||0,scenario,signals,session,stage='context',decision=null,card=null,actionToken=0,complete=null,expiryTimer=null;
function persist(){try{localStorage.setItem(STORE,JSON.stringify({memory,now,eventSerial}));}catch{}}
function title(){return signals.media==='audio'?'暮色慢行':'远山来信';}
function position(){return scenario.id==='booking'?'00:00':signals.media==='audio'?'12:36':scenario.position;}
function eventId(){return scenario.id+':'+eventSerial;}
function input(recheck=false){return {scenario,signals,session,memory,policy:D.policy,now,eventId:eventId(),recheck};}
function needsBooking(){return memory.appointment?.status!=='confirmed'||now>memory.appointment.end;}
function clock(){return new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).format(now);}
function defaults(s){return {media:s.media,context:'trusted',targetState:'idle',presence:'solo',seat:s.id==='front'?'front':s.id==='rear'?'rear':'unknown',permission:true,proactive:true,allReminders:true,quiet:false,tvProfile:true,targetPower:true,audioSupported:true,transferFail:false,competingBooking:false,sharedWatching:false,contentState:'recent'};}
function choose(id){
 clearTimeout(expiryTimer);
 scenario=D.scenarios.find(s=>s.id===id)||D.scenarios[0];signals=defaults(scenario);session={id:scenario.id+'-film',version:eventSerial,state:'recent'};stage='context';decision=null;card=null;complete=null;actionToken++;
 history.replaceState(null,'','#'+scenario.id);renderNav();renderControls();render();$('#sessionResult').textContent='';
}
function renderNav(){
 $('#sceneNav').innerHTML=D.scenarios.map(s=>'<button data-scene="'+s.id+'" aria-pressed="'+(s.id===scenario.id)+'"><span class="scene-number">'+s.code.slice(1)+'</span><span><b>'+esc(s.short)+'</b><small>'+esc(s.phase)+'</small></span><span class="scene-arrow" aria-hidden="true">↗</span></button>').join('');
}
const select=(name,label,choices)=>'<label class="control-field"><span>'+label+'</span><select name="'+name+'">'+choices.map(([v,t])=>'<option value="'+v+'"'+(signals[name]===v?' selected':'')+'>'+t+'</option>').join('')+'</select></label>';
const toggle=(name,label)=>'<label class="toggle-field"><input type="checkbox" name="'+name+'"'+(signals[name]?' checked':'')+'><span>'+label+'</span></label>';
function renderControls(){
 let fields='';
 if(scenario.id!=='booking')fields+=select('media','当前媒体',[['video','视频内容'],['audio','音频内容']]);
 fields+=select('context','场景证据',[['trusted','可信身份 + 多信号一致'],['wifi-only','只有 Wi-Fi / 蓝牙变化'],['unstable','信号抖动 / 身份不明']]);
 fields+=select('targetState','目标设备',[['idle','在线、空闲、允许接续'],['busy','正在播放 / 通话 / 投屏'],['offline','离线或无法取得状态']]);
 fields+=select('presence','环境在场状态',[['solo','可靠单人状态 / 当次明确确认'],['others','有其他人在场'],['unknown','未知，不能确认是否有人']]);
 if(scenario.id==='rear'||scenario.id==='front')fields+=select('seat','车端座位信号',[['rear','明确后排'],['front','明确前排'],['unknown','仅知上车，座位未知']]);
 fields+=select('contentState','会话与内容状态',[['recent','本人内容、断点有效'],['ended','已看完 / 主动结束'],['changed','用户已切换到其他内容'],['expired','断点已超过有效期'],['unsupported','内容权益 / 接续能力不支持']]);
 $('#signalFields').innerHTML=fields;
 let toggles=toggle('permission','身份、家庭设备与会话均已授权')+toggle('allReminders','允许提醒')+toggle('proactive','主动流转推荐')+toggle('quiet','勿扰 / 睡眠 / 通话')+toggle('transferFail','模拟目标启动失败');
 if(scenario.id==='booking')toggles+=toggle('targetPower','电视已开启')+toggle('tvProfile','电视本人档案已确认');
 if(scenario.id==='front')toggles+=toggle('audioSupported','服务明确支持独立音频接续');
 if(scenario.id==='departure')toggles+=toggle('sharedWatching','原电视仍有其他人观看');
 if(!['booking'].includes(scenario.id))toggles+=toggle('competingBooking','另有用户确认的预约待处理');
 $('#signalToggles').innerHTML=toggles;
}
function posterMarkup(extra=''){
 const audio=signals.media==='audio';
 return '<div class="media-poster '+(audio?'audio-art':'film-art')+' '+extra+'"><span class="art-sun"></span><span class="art-ridge ridge-a"></span><span class="art-ridge ridge-b"></span><div class="poster-type"><small>'+(audio?'EVENING NOTES / DEMO AUDIO':'A FILM STUDY / DEMO CONTENT')+'</small><b>'+esc(signals.contentState==='changed'?'星野日记':title())+'</b><span>'+(audio?'城市慢下来，节奏继续。':'去很远的地方，也不必从头开始。')+'</span></div></div>';
}
function recommendationMarkup(surface){
 if(stage!=='offered'||!card||card.surface!==surface)return '';
 const booking=scenario.id==='booking',verb=card.media==='audio'?'听':'看';
 const heading=booking?'要看你预约的《'+title()+'》吗？':scenario.id==='front'?'前排就座，要只听音频吗？':scenario.id==='departure'?'出门了，要在手机接着看吗？':'要在'+card.target.name+'接着'+verb+'吗？';
 return '<section class="recommendation '+(booking?'tv-recommendation':'')+'" aria-label="接续建议"><p class="assistant-label">语音助手 · '+(booking?'你的预约':'内容接续')+'</p><h3>'+esc(heading)+'</h3><p>'+esc(title())+' · '+(booking?'周五预约':position()+' 处继续')+'</p><div class="recommendation-actions"><button class="accept-button" data-action="accept">'+(booking?'现在观看':scenario.id==='front'?'只听音频':'继续'+verb)+'</button><button data-action="reject" class="decline-button">这次不需要</button></div>'+(!booking?'<button class="never-button" data-action="never">不再推荐此类</button>':'')+'</section>';
}
function bookingPhone(){
 const draft=E.fridayWindow(now),expired=memory.appointment&&now>memory.appointment.end;
 if(needsBooking()&&(stage==='context'||['booking-missing','booking-window'].includes(decision?.code)))return '<div class="phone-chat"><p class="chat-person">语音助手</p><div class="user-bubble">周五下班后，我想看《远山来信》。</div><div class="assistant-bubble">'+(expired?'上次预约已过期，不自动顺延。请重新确认：':'确认一下：')+'<b>'+esc(E.bookingDate(draft))+'<br>18:00—23:00 · 到家后</b>在客厅电视提醒观看。电视未开启时会等待，不自动播放。</div><button class="booking-confirm" data-action="book">'+(expired?'确认新的周五预约':'确认这项预约')+'</button><small>可在语音助手的预约中修改或取消</small></div>';
 const a=memory.appointment;
 return '<div class="phone-chat"><p class="chat-person">语音助手 · 我的预约</p><div class="booking-ticket"><span>FRIDAY NIGHT</span><h3>远山来信</h3><p>'+esc(E.bookingDate(a||draft))+'<br>18:00—23:00 · 客厅电视</p><b>'+(a?.status==='confirmed'?'电视已确认接收预约':a?.status==='completed'?'本次预约已完成':a?.status==='dismissed'?'本次预约已结束':'等待确认')+'</b></div><p class="chat-private">'+(decision?.code==='privacy'?'环境尚未确认，电视不会展示片名。手机保留这项私密预约。':'点击“模拟周五到家”推进至预约日晚间；只在条件合适时提醒，接受后才播放。')+'</p>'+(a?.status==='confirmed'?'<button class="small-outline" data-action="cancel-booking">取消本次预约</button>':'')+'</div>';
}
function phoneMarkup(){
 let body='';const booking=scenario.id==='booking',depart=scenario.id==='departure';
 if(booking)body=bookingPhone();
 else if(depart){body='<div class="phone-home"><span class="phone-clock">19:10</span><p>周五 · 让节奏继续</p><div class="home-lines"></div></div>'+(complete?posterMarkup('phone-delivered'):'')+recommendationMarkup('phone');}
 else body='<div class="phone-player"><p class="player-heading">'+(signals.media==='audio'?'正在收听':'正在观看')+'</p>'+posterMarkup()+'<div class="player-description"><b>'+esc(signals.contentState==='changed'?'星野日记':title())+'</b><span>'+position()+' / '+(signals.media==='audio'?'38:42':'1:42:00')+'</span></div><div class="player-track"><i></i></div><div class="player-controls"><span>↶</span><b>'+(complete?.sourcePaused||scenario.id==='interrupted'?'▶':'Ⅱ')+'</b><span>↷</span></div><p class="source-state">'+(complete?.sourcePaused?'已在目标端接续 · 手机已暂停':scenario.id==='interrupted'?'临时中断 · 已保留断点':'当前设备继续播放')+'</p></div>'+recommendationMarkup('phone');
 if(stage==='handing')body+='<div class="handoff-note"><span class="loading-dot"></span><b>正在确认目标端…</b><p>原端保持现有状态</p><button data-action="cancel-transfer">取消本次流转</button></div>';
 if(stage==='failed')body+='<div class="inline-recovery"><b>目标暂未启动</b><p>原设备与进度已保留</p><button data-action="retry">重新校验并重试</button></div>';
 return '<div class="phone-column"><p class="device-caption">手机 <span>'+ (depart?'接续目标':'本人设备')+'</span></p><div class="phone-shell"><div class="phone-top"><span>19:10</span><span class="phone-island"></span><span>▰</span></div><div class="phone-content">'+body+'</div><span class="home-indicator"></span></div></div>';
}
function targetMarkup(){
 const target=decision?.target||E.targetOf(scenario,signals.media),depart=scenario.id==='departure',audio=target.id==='living-speaker'||target.id==='car-audio',rear=scenario.id==='rear';
 let content='';
 if(depart){content=posterMarkup('target-film')+'<div class="target-play-status"><span>'+position()+'</span><b>'+(complete?.sourcePaused?'已移交手机 · 电视暂停':complete?'电视仍有人观看 · 保持播放':'本人会话 · 电视正在播放')+'</b></div>';}
 else if(stage==='offered'&&scenario.id==='booking')content=recommendationMarkup('tv');
 else if(complete){content=audio?'<div class="audio-playing"><div class="sound-bars">'+Array(12).fill('<i></i>').join('')+'</div><span>音频接续中</span><h3>'+esc(title())+'</h3><p>从 '+position()+' 继续 · 视频保持关闭</p></div>':posterMarkup('target-film')+'<div class="target-play-status"><span>'+position()+'</span><b>同一内容 · 已接续</b></div>';}
 else content='<div class="target-idle"><span class="idle-symbol">'+(audio?'♪':rear?'▣':'◌')+'</span><p>'+(signals.targetState==='busy'?'设备正在使用':signals.targetState==='offline'?'设备离线':scenario.id==='booking'&&!signals.targetPower?'电视尚未开启':'空闲，等待用户选择')+'</p><small>'+(scenario.id==='front'?'前排仅考虑音频接续':scenario.id==='booking'?'预约不会自动开机或播放':signals.presence!=='solo'?'隐私状态未确认，不启动外放':'未收到播放指令')+'</small></div>';
 return '<div class="target-column"><p class="device-caption">'+esc(depart?'客厅电视':target.name)+' <span>'+ (depart?'原设备':scenario.id==='front'?'只接续音频':'接续目标')+'</span></p><div class="screen-device '+(audio?'audio-device':rear?'rear-device':'tv-device')+'"><div class="target-screen">'+content+'</div></div><p class="target-footnote">'+(complete?(depart&& !complete.sourcePaused?'共享观看继续，不暂停他人会话。':'目标已确认内容与断点，移交完成。'):scenario.id==='booking'?'预约按本人档案呈现，不向共享屏披露私人意图。':'确认前不播放，不抢占其他人的设备。')+'</p></div>';
}
function renderStage(){
 $('#deviceStage').innerHTML='<div class="stage-label"><span>'+esc(clock())+'</span><span>'+esc(scenario.phase)+' / '+(scenario.id==='rear'?'后排场景':scenario.id==='front'?'前排场景':'本人会话')+'</span></div><div class="device-pair">'+phoneMarkup()+targetMarkup()+'</div><div class="stage-outcome '+(complete?'is-complete':'')+'"><span class="outcome-dot"></span>'+esc(complete?'接续完成 · 内容与进度一致':stage==='handing'?'正在确认目标 · 原端尚未移交':stage==='offered'?'建议已提出 · 等待用户决定':stage==='declined'?'已记住选择 · 本次不再提示':stage==='blocked'?'保持安静 · 当前任务不受影响':stage==='booked'?'预约已保存 · 等待时间与场景':'内容留在原处，系统尚未发起流转')+'</div>';
}
function renderDecision(){
 const heading={context:'场景尚未发生',booked:'已确认预约，等待合适时机',offered:'可以建议，播放仍由你决定',handing:'接受不等于立即移交',success:'目标确认后，原端才移交',declined:'这次不需要，已经记住',failed:'未完成移交，原端已保留'};
 $('#decisionTitle').textContent=stage==='blocked'?(decision?.reason||'本次不推荐'):(heading[stage]||'等待下一次合适的时机');
 $('#decisionDetail').textContent=stage==='context'?'点击按钮触发场景；可以先改变下方条件，查看为何推荐或为何保持安静。':stage==='handing'?'确认内容、账号、目标设备与最新断点。只有目标应答成功，才暂停个人独占的原会话。':stage==='success'?(complete?.sourcePaused?'目标已返回同一内容与进度。个人原端已暂停，可以继续观看或收听。':'接续成功。原端为暂停记录或共享会话，保持其应有状态，不打断他人。'):stage==='booked'?'手机与电视已确认这项意图。预约只授权提醒，到家且电视开启后仍要由用户确认。':decision?.detail||'当前任务不受影响。';
 const state=stage==='context'?'pending':stage==='blocked'?'blocked':'ready';
 $('#decisionSteps').innerHTML=[['可信场景','网络变化与其他授权证据交叉判断'],['有效会话','本人内容、权限与当前意图一致'],['设备与隐私','空闲、可接续，环境允许外放'],['用户与频控','先尊重拒绝和偏好，再呈现一条建议']].map(([a,b],i)=>'<li class="'+state+'"><span>'+String(i+1).padStart(2,'0')+'</span><div><b>'+a+'</b><small>'+b+'</small></div></li>').join('');
 const target=E.targetOf(scenario,signals.media),media=scenario.id==='front'?'audio':signals.media,scope=E.scopeOf(scenario,media,target),pref=memory.preferences[scope],count=memory.history.filter(h=>h.scope===scope&&!h.booking&&h.type==='reject'&&now-h.at<=D.policy.rejectWindowDays*E.DAY).length;
 $('#memorySummary').innerHTML='<span>这一类建议的反馈</span><b>'+count+' / '+D.policy.rejectThreshold+' 次明确拒绝</b><p>'+esc(pref?.permanent?'此类推荐已关闭，可在偏好中主动恢复。':pref?.until>now?pref.reason:'未进入冷却；本次拒绝后，同类安静 24 小时。')+'</p>';
 $('#statusPill').textContent=({context:'等待场景发生',booked:'预约已待命',offered:'等待用户选择',handing:'确认目标中',success:'已接续',declined:'已尊重选择',blocked:'本次不提示',failed:'原端已保留'})[stage]||'等待';
 $('#statusPill').dataset.state=stage;
}
function renderPreferences(){
 const rows=Object.entries(memory.preferences).filter(([,p])=>p.permanent||p.until>now);
 $('#preferenceList').innerHTML=rows.length?rows.map(([scope,p])=>{const parts=scope.split('|'),s=D.scenarios.find(s=>s.id===parts[0]);return '<div><b>'+esc(s?.short||parts[0])+' · '+(parts[2]==='audio'?'音频':'视频')+'</b><p>'+esc(p.permanent?'已关闭，需主动恢复':p.reason)+'</p></div>';}).join(''):'<p class="empty-preferences">尚无生效中的关闭或冷却。拒绝与忽略后，这里会显示已记住的偏好。</p>';
}
function render(){
 $('#sceneCode').textContent=scenario.code+' / '+scenario.phase;
 $('#sceneTitle').textContent=signals.media==='audio'&&scenario.id==='arrival'?'正在听，到家接着听':scenario.title;$('#sceneContext').textContent=signals.media==='audio'&&scenario.id==='arrival'?scenario.context.replace('视频','音频'):scenario.context;
 $('#triggerScene').textContent=({arrival:'模拟到家',booking:'模拟周五到家',interrupted:'模拟稍后到家',departure:'模拟离开家',rear:'模拟后排就座',front:'模拟前排就座'})[scenario.id];
 $('#triggerScene').disabled=stage==='handing';$('#nextOpportunity').disabled=stage==='handing';$('#expireCard').disabled=stage!=='offered';
 renderStage();renderDecision();renderPreferences();persist();
}
function announce(text){$('#sessionResult').textContent=text;}
function trigger(){
 if(stage==='handing')return;
 if(stage==='offered'&&card){announce('当前建议仍在等待选择，不再重复弹出。');return;}
 if(scenario.id==='booking'&&!needsBooking())now=Math.max(now,memory.appointment.start+70*60000);
 decision=E.decide(input());
 if(decision.kind==='offer'){
  E.offer(memory,decision,{now,eventId:eventId()});card={...decision,eventId:eventId(),at:now,startedAt:performance.now()};stage='offered';announce('条件成立，已提出建议；目标设备尚未开始播放。');
  clearTimeout(expiryTimer);expiryTimer=setTimeout(()=>{if(stage==='offered'&&card){now=Math.max(now,card.at+D.policy.cardTTLSeconds*1000+1);reject('ignore');announce('建议已过期，保持安静。');}},D.policy.cardTTLSeconds*1000);
 }else{card=null;stage='blocked';announce(decision.reason+'。'+decision.detail);}
 render();
}
function saveBooking(){
 const version=(memory.appointment?.version||0)+1;
 memory.appointment={status:'confirmed',version,contentId:'film-mountain',targetId:'living-tv',...E.fridayWindow(now)};
 stage='booked';card=null;decision=null;render();announce('预约已确认，电视已接收；到家且电视开启后再提醒。');
}
function reject(type){
 if(!card)return;
 clearTimeout(expiryTimer);
 E.feedback(memory,card,type,now,D.policy);stage='declined';card=null;complete=null;
 decision={detail:type==='never'?'已关闭这一场景、目标设备和媒体类型的推荐；其他推荐不会被一起关闭。':type==='ignore'?'卡片已过期，不换设备补弹。连续忽略会让同类推荐进入更长冷却。':scenario.id==='booking'?'本次预约提醒已结束，不再因电视重开或网络变化补弹。':'本次不再提示，同类推荐安静 24 小时；多次拒绝会形成更长冷却。'};
 render();announce($('#memorySummary p').textContent);
}
function accept(){
 if(!card||stage!=='offered')return;
 clearTimeout(expiryTimer);
 if(Math.max(now-card.at,performance.now()-card.startedAt)>=D.policy.cardTTLSeconds*1000){reject('ignore');announce('建议已过期，旧按钮不能再发起流转。');return;}
 const check=E.decide(input(true));
 if(check.kind!=='offer'||check.fingerprint!==card.fingerprint){stage='blocked';decision=check.kind==='offer'?{...check,reason:'会话已变化，旧确认不再有效',detail:'原端保留当前任务，不使用旧内容、设备或座位确认。'}:check;card=null;render();announce('已重新校验：'+decision.reason+'。未发起流转。');return;}
 const token=++actionToken,confirmedCard=card;stage='handing';render();announce('正在确认目标端；原端尚未暂停。');
 setTimeout(()=>{
  if(token!==actionToken)return;
  const finalCheck=E.decide(input(true));
  if(finalCheck.kind!=='offer'||finalCheck.fingerprint!==confirmedCard.fingerprint){stage='blocked';decision=finalCheck.kind==='offer'?{reason:'执行过程中会话已变化',detail:'已取消旧请求，保留当前任务。'}:finalCheck;card=null;render();announce('执行前状态变化，本次移交已取消。');return;}
  if(signals.transferFail){stage='failed';decision={...finalCheck,detail:'目标未确认启动。原设备没有提前暂停，断点记录继续保留；可重新校验后重试。'};render();announce('目标启动失败，原端与进度已保留。');return;}
  const shared=scenario.id==='departure'&&(signals.sharedWatching||signals.presence==='others');
  complete={target:confirmedCard.target.id,position:position(),media:confirmedCard.media,sourcePaused:scenario.id!=='booking'&&scenario.id!=='interrupted'&&!shared};
  E.feedback(memory,confirmedCard,'accept',now,D.policy);stage='success';card=null;render();announce(shared?'手机已接续。电视仍有人观看，保持播放。':'目标已确认同一内容与断点，接续完成。');
 },1000);
}
$('#sceneNav').addEventListener('click',e=>{const b=e.target.closest('[data-scene]');if(b)choose(b.dataset.scene);});
$('#deviceStage').addEventListener('click',e=>{
 const a=e.target.closest('[data-action]')?.dataset.action;if(!a)return;
 if(a==='book')saveBooking();
 if(a==='accept')accept();
 if(a==='reject')reject('reject');
 if(a==='never')reject('never');
 if(a==='retry'){stage='offered';render();accept();}
 if(a==='cancel-transfer'){actionToken++;stage='offered';reject('reject');announce('已取消本次流转，原端未暂停。');}
 if(a==='cancel-booking'){memory.appointment.status='cancelled';memory.appointment.version++;stage='declined';card=null;decision={detail:'取消已同步至电视。旧预约版本失效，不会再触发提醒。'};render();announce('预约已取消并同步到电视。');}
});
$('#signalsForm').addEventListener('change',e=>{
 const el=e.target;if(!el.name)return;signals[el.name]=el.type==='checkbox'?el.checked:el.value;
 if(el.name==='contentState'){session.state=el.value;session.version++;}
 if(el.name==='media'){session.id=scenario.id+'-'+el.value;session.version++;}
 if(stage==='offered'&&(el.name==='media'||el.name==='contentState')){
  const check=E.decide(input(true));decision=check.kind==='offer'?{...check,kind:'blocked',code:'content-changed',reason:'当前内容已经变化',detail:'旧提示立即失效，不用旧会话覆盖新的选择。'}:check;stage='blocked';card=null;announce('当前内容已变化，旧提示已收起。');
 }else if(stage==='offered'&&(!signals.allReminders||!signals.permission||signals.quiet||(scenario.id==='booking'&&(signals.presence!=='solo'||!signals.tvProfile||!signals.targetPower)))){
  decision=E.decide(input(true));stage='blocked';card=null;announce('环境或授权发生变化，已收起提示；共享屏不继续展示私人预约。');
 }else announce(stage==='offered'||stage==='handing'?'条件已变化，接受及执行前将再次校验。':'条件已更新，点击场景按钮重新判断。');
 render();
});
$('#triggerScene').addEventListener('click',trigger);
$('#nextOpportunity').addEventListener('click',()=>{actionToken++;now+=E.DAY;eventSerial++;stage='context';card=null;decision=null;complete=null;session.version++;render();announce('时间推进 24 小时，产生新的场景机会。拒绝与关闭偏好继续保留。');});
$('#expireCard').addEventListener('click',()=>{if(!card)return;now=Math.max(now,card.at+D.policy.cardTTLSeconds*1000+1);reject('ignore');});
$('#restorePreferences').addEventListener('click',()=>{memory.preferences={};render();announce('已主动恢复推荐偏好；同一事件去重和今天的频控仍然生效。');});
$('#resetLab').addEventListener('click',()=>{actionToken++;now=BASE;eventSerial=0;memory=E.freshMemory();choose('arrival');announce('演示记录已重置。');});
window.ContinuityDemo={getState:()=>JSON.parse(JSON.stringify({scenario:scenario.id,signals,session,stage,decision,complete,memory,now,eventSerial}))};
window.addEventListener('storage',e=>{if(e.key!==STORE||!e.newValue)return;try{const remote=JSON.parse(e.newValue);if(!Array.isArray(remote.memory?.history))return;const reset=remote.memory.generation!==memory.generation;memory=remote.memory;now=Number.isFinite(remote.now)?remote.now:now;eventSerial=remote.eventSerial||0;if(reset){choose(scenario.id);return;}if(['offered','handing','failed'].includes(stage)&&card){const check=E.decide(input(true)),valid=memory.history.some(h=>h.type==='offer'&&h.eventId===card.eventId&&h.at===card.at),expired=now-card.at>=D.policy.cardTTLSeconds*1000;if(check.kind!=='offer'||!valid||expired){actionToken++;stage='blocked';decision=check.kind!=='offer'?check:{code:'synced-event',reason:'场景机会已经更新',detail:'另一个窗口更新了记录或推进了时间，旧建议失效。'};card=null;clearTimeout(expiryTimer);}}render();}catch{}});
choose(location.hash.slice(1));
})();
