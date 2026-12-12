(function(){
'use strict';
const mode=new URLSearchParams(location.search).get('mode');
if(mode==='legacy'){
 const a=document.createElement('a');a.className='hc-legacy-return';a.href='index.html';a.textContent='↗ 无缝流转 · 3D 场景';document.body.appendChild(a);return;
}
const B=window.HC3D,D=window.CONTINUITY_DATA,E=window.ContinuityEngine;
if(!B||!D||!E||window.HC3DInitError){document.getElementById('loading-screen').innerHTML='<div style="padding:32px;max-width:540px;text-align:center;color:#eef0e4;line-height:2"><h2 style="font-size:22px;margin-bottom:17px">当前浏览器未能启动 3D 场景</h2><p style="font-size:14px;color:#aeb9a4">可在支持 WebGL 的浏览器中重试，或继续查看场景原型与演示视频。</p><p style="margin-top:24px;display:flex;justify-content:center;gap:22px"><a style="color:#d9e7bf" href="../continuity/index.html">打开独立原型 ↗</a><a style="color:#d9e7bf" href="presentation.html">查看场景视频 ↗</a></p></div>';return;}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),STORE='yating-continuity-prototype-v2',BASE=Date.parse('2026-12-11T19:10:00+08:00');
let saved={};try{saved=JSON.parse(localStorage.getItem(STORE)||localStorage.getItem('yating-continuity-prototype-v1')||'{}');}catch{}
let memory=saved.memory&&Array.isArray(saved.memory.history)?saved.memory:E.freshMemory(),now=Number.isFinite(saved.now)?saved.now:BASE,serial=saved.eventSerial||0;
memory.generation ||= 'migrated-v1';
let s,x,session,stage='ready',entered=false,decision=null,card=null,complete=null,token=0,expiry=null,phoneVisible=true,free=false,deviceName=null,deviceOperated=false,noteTimer=null,conditionsChanged=false,bookingDraftRequested=false;
document.body.insertAdjacentHTML('beforeend',`<div id="hc-ui">
<header class="hc-header"><a href="../../index.html#project=immersive">‹ 回到作品集</a><div><span>CONNECTED LIVING / CONTINUITY</span><b>让内容，跟上生活的移动。</b></div><nav><a href="../continuity/index.html">规则原型 ↗</a><a href="index.html?mode=legacy" id="hc-legacy-link">原 16 项互联体验 ↗</a></nav></header>
<aside class="hc-sidebar"><p class="hc-eyebrow">选择一段连续体验</p><nav id="hc-scenes" aria-label="3D 流转场景"></nav><div class="hc-world-controls"><button id="hc-main" class="hc-primary"></button><button id="hc-next" class="hc-minor">下一次机会 · +24h</button></div><details class="hc-conditions"><summary>边界条件 <span>＋</span></summary><form id="hc-form"></form><p>信号和媒体均为模拟，沿用独立原型的决策规则。网络变化本身不足以证明到家或离家。</p></details><div class="hc-preference"><span id="hc-pref"></span><button id="hc-restore">恢复推荐偏好</button><button id="hc-reset">重置模拟</button></div></aside>
<div class="hc-scene-caption"><span id="hc-scene-code"></span><h1 id="hc-title"></h1><p id="hc-context"></p></div>
<div class="hc-view-tools"><button id="hc-person" title="V 切换第一／第三人称">第三人称</button><button id="hc-view" title="R 重置当前视角">重置视角</button><button id="hc-toggle-phone">收起手机</button><button id="hc-source" hidden>查看原电视</button></div>
<section class="hc-phone" id="hc-phone" aria-label="本人手机"><div class="hc-phone-top"><span id="hc-clock"></span><i></i><span>本人设备</span></div><div class="hc-phone-body" id="hc-phone-body"></div><span class="hc-home-bar"></span></section>
<div class="hc-world-chips" id="hc-chips"></div>
<button id="hc-interaction-hint" class="hc-interaction-hint" aria-label="与最近的设备交互">拖拽旋转 · WASD 移动 · E 交互</button>
<div id="hc-move-pad" class="hc-move-pad" aria-label="移动控制"><button data-move="w" aria-label="向前移动">↑</button><button data-move="a" aria-label="向左移动">←</button><button data-move="s" aria-label="向后移动">↓</button><button data-move="d" aria-label="向右移动">→</button></div>
<button id="hc-touch-interact" class="hc-touch-interact">交互</button>
<section id="hc-device-card" class="hc-device-card" aria-label="设备操作" hidden></section>
<p id="hc-device-note" class="hc-device-note" role="status" hidden></p>
<footer class="hc-status"><span id="hc-state-dot"></span><div><b id="hc-status-title"></b><p id="hc-status-detail" role="status" aria-live="polite"></p></div><small>3D 场景演示 · 设备与状态模拟</small></footer>
</div>`);
const $=q=>document.querySelector(q);
function persist(){try{localStorage.setItem(STORE,JSON.stringify({memory,now,eventSerial:serial}));}catch{}}
function title(){return x.media==='audio'?'暮色慢行':'远山来信';}
function pos(){return s.id==='booking'?'00:00':x.media==='audio'?'12:36':s.position;}
function inputs(recheck=false){return {scenario:s,signals:x,session,memory,policy:D.policy,now,eventId:'3d:'+s.id+':'+serial,recheck};}
function needsBooking(){return bookingDraftRequested||memory.appointment?.status!=='confirmed'||now>memory.appointment.end;}
function mainAction(){
 if(stage==='moving')return {label:'正在进入情境…',disabled:true};
 if(stage==='offered')return {label:'请在设备上选择',disabled:true};
 if(stage==='handing')return {label:'确认目标中…',disabled:true};
 if(stage==='success')return {label:'已完成接续',disabled:true};
 if(stage==='declined')return {label:'本次已处理，不再提示',disabled:true};
 if(stage==='failed')return {label:'重新校验并重试',action:'retry'};
 if(stage==='blocked'&&['dedup','booking-dedup','scene-left','synced-event'].includes(decision?.code))return {label:s.id==='booking'?'查看或重新预约':'开始新的场景机会',action:'opportunity'};
 if(!entered&&s.id==='booking'&&needsBooking())return {label:'请先确认周五预约',action:'booking'};
 if(!entered)return {label:({arrival:'走进家中',booking:'周五下班到家',interrupted:'稍后回到家中',departure:'走出家门',rear:'坐进后排',front:'坐进前排'})[s.id],action:'enter'};
 if(stage==='blocked'){
  if(conditionsChanged)return {label:'按新条件评估',action:'evaluate'};
  const labels={dedup:'本次已经提示过','booking-dedup':'本次预约已提醒',gap:'提示间隔不足 30 分钟','daily-cap':'今日推荐次数已用完',cooldown:'同类推荐暂停中',permanent:'此类推荐已关闭','booking-missing':'请先在手机确认预约','booking-window':'已超出预约时间'};
  if(labels[decision?.code])return {label:labels[decision.code],disabled:true};
  return conditionsChanged?{label:'按新条件评估',action:'evaluate'}:{label:'调整边界条件',action:'conditions'};
 }
 return {label:'评估当前条件',action:'evaluate'};
}
function outcome(){
 if(stage==='declined')return {title:'本次已处理',detail:decision?.detail||'不会在同一时机反复询问。'};
 const code=decision?.code;
 return {title:decision?.reason||'本次保持安静',detail:code==='gap'?'模拟时间没有自然推进。点击“模拟 30 分钟后”查看下一次机会。':code==='dedup'?'这次到家已经提示过。刷新或重复检查不会再弹出；可模拟明天的新机会。':code==='daily-cap'?'今天已达到 2 次主动提示。可模拟明天，或清空演示记录重新体验。':code==='cooldown'?(decision.detail+' 下一天仍可能处于冷却中。'):code==='permanent'?'你已选择不再推荐此类。需要时可点“恢复推荐偏好”。':decision?.detail||'调整边界条件后再评估，不会自动播放。'};
}
function replay(){memory=E.freshMemory();now=BASE;serial=0;choose(s.id);}
function scheduleOpportunity(){serial++;if(s.id!=='booking')now=E.nextOpportunity(memory,D.policy,now);}
function select(name,label,options){return '<label>'+label+'<select name="'+name+'">'+options.map(([v,t])=>'<option value="'+v+'"'+(x[name]===v?' selected':'')+'>'+t+'</option>').join('')+'</select></label>';}
function toggle(name,label){return '<label class="hc-check"><input type="checkbox" name="'+name+'"'+(x[name]?' checked':'')+'>'+label+'</label>';}
function controls(){
 let fields=(s.id!=='booking'?select('media','当前内容',[['video','视频'],['audio','音频']]):'')+select('context','场景证据',[['trusted','可信身份 + 多信号一致'],['wifi-only','只有 Wi-Fi / 蓝牙变化'],['unstable','信号抖动 / 不明确']])+select('targetState','目标设备',[['idle','在线且空闲'],['busy','正在使用'],['offline','离线']])+select('presence','环境在场状态',[['solo','可靠单人状态 / 当次明确确认'],['others','有其他人在场'],['unknown','不明确，不推断无人']]);
 if(s.id==='rear'||s.id==='front')fields+=select('seat','座位信号',[['rear','明确后排'],['front','明确前排'],['unknown','座位不明']]);
 fields+=select('contentState','内容与会话',[['recent','本人内容、有效断点'],['changed','用户已切换内容'],['ended','已看完 / 已结束'],['expired','断点过期'],['unsupported','不支持跨端接续']]);
 fields+=toggle('permission','账号、设备与会话已授权')+toggle('proactive','允许主动推荐')+toggle('allReminders','允许提醒')+toggle('quiet','勿扰 / 睡眠 / 通话')+toggle('transferFail','模拟目标启动失败');
 if(s.id==='booking')fields+=toggle('targetPower','电视已经开启')+toggle('tvProfile','电视本人档案已确认');
 if(s.id==='front')fields+=toggle('audioSupported','内容服务支持独立音频');
 if(s.id==='departure')fields+=toggle('sharedWatching','原电视仍有人观看');
 $('#hc-form').innerHTML=fields;
}
function choose(id,newOpportunity=false){
 clearTimeout(expiry);token++;s=D.scenarios.find(v=>v.id===id)||D.scenarios[0];
 if(newOpportunity)scheduleOpportunity();
 x={media:s.media,context:'trusted',targetState:'idle',presence:'solo',seat:s.id==='front'?'front':s.id==='rear'?'rear':'unknown',permission:true,proactive:true,allReminders:true,quiet:false,tvProfile:true,targetPower:true,audioSupported:true,transferFail:false,sharedWatching:false,contentState:'recent'};
 session={id:s.id+'-3d-content',version:serial,state:'recent'};stage='ready';entered=false;decision=null;card=null;complete=null;free=false;phoneVisible=true;conditionsChanged=false;bookingDraftRequested=false;
 history.replaceState(null,'',location.pathname+location.search+'#'+s.id);
 $('#hc-scenes').innerHTML=D.scenarios.map(v=>'<button data-scene="'+v.id+'" aria-pressed="'+(v.id===s.id)+'"><small>'+v.code.slice(1)+'</small><span>'+esc(v.short)+'</span><i aria-hidden="true">↗</i></button>').join('');
 deviceName=null;controls();B.prepare(s.id,{...x,title:title(),position:pos()});render();
}
function offerMarkup(tv=false){
 if(stage!=='offered'||!card)return '';
 const head=tv?'要看你预约的《'+title()+'》吗？':s.id==='front'?'前排就座，要只听音频吗？':s.id==='departure'?'出门了，在手机接着看吗？':'要在'+card.target.name+'接着'+(card.media==='audio'?'听':'看')+'吗？';
 return '<div class="hc-offer"><span>语音助手 · '+(tv?'你的预约':'内容接续')+'</span><h2>'+esc(head)+'</h2><p>'+esc(title())+' · '+(tv?'周五预约':pos()+' 处继续')+'</p><div><button class="hc-accept" data-action="accept">'+(tv?'现在观看':s.id==='front'?'只听音频':'继续'+(card.media==='audio'?'听':'看'))+'</button><button class="hc-decline" data-action="reject">这次不需要</button></div>'+(!tv?'<button class="hc-never" data-action="never">不再推荐此类</button>':'')+'</div>';
}
function phone(){
 const booking=s.id==='booking',departure=s.id==='departure';let content='';
 if(booking){
  const draft=E.fridayWindow(now),expired=memory.appointment&&now>memory.appointment.end;
  if(needsBooking()&&(stage==='ready'||['booking-missing','booking-window'].includes(decision?.code)))content='<div class="hc-chat"><span>语音助手</span><p class="hc-user-bubble">周五下班后，我想看《远山来信》。</p><p class="hc-assistant-bubble">'+(expired?'上次预约已过期，不会自动顺延。请重新确认：':'为你安排在')+'<b>'+esc(E.bookingDate(draft))+'<br>18:00—23:00</b>到家后，在客厅电视提醒。<br>你确认后才会保存，不自动播放。</p><button class="hc-accept" data-action="book">'+(expired?'确认新的周五预约':'确认预约')+'</button></div>';
  else content='<div class="hc-booking"><small>FRIDAY NIGHT</small><h2>远山来信</h2><p>'+esc(E.bookingDate(memory.appointment||draft))+'<br>18:00—23:00 · 客厅电视</p><b>'+(memory.appointment?.status==='confirmed'?'电视已接收这项预约':memory.appointment?.status==='completed'?'本次预约已完成':'本次预约已结束')+'</b><p>'+((decision?.code==='privacy')?'环境未确认，电视不显示片名。私人预约留在手机。':'点击“周五下班到家”模拟预约日晚间；电视开启且条件合适时，询问你是否开始。')+'</p>'+(memory.appointment?.status==='confirmed'?'<button data-action="cancel-booking" class="hc-never">取消本次预约</button>':'')+'</div>';
 }else{
  const playing=complete?(!complete.sourcePaused&&departure):s.id!=='interrupted';
  content='<div class="hc-player"><p>'+ (departure?'手机 · 接续目标':s.id==='interrupted'?'之前未看完':'当前手机内容')+'</p><div class="hc-poster"><span>'+esc(x.contentState==='changed'?'星野日记':title())+'</span><small>示例内容</small></div><div class="hc-player-meta"><b>'+esc(title())+'</b><span>'+pos()+'</span></div><div class="hc-progress"><i></i></div><p class="hc-playback">'+(complete?(departure?'已在手机接续':complete.sourcePaused?'手机已暂停 · 目标端继续':'已在目标端接续'):departure?'电视正在播放 · 手机尚未接续':playing?'Ⅱ 当前设备继续播放':'▶ 已暂停 · 保留断点')+'</p></div>';
  if(stage==='offered')content+=offerMarkup();
 }
 if(stage==='handing')content+='<div class="hc-phone-message"><i class="hc-spinner"></i><b>确认目标端中…</b><p>原会话保持现有状态</p><button data-action="cancel-transfer">取消这次流转</button></div>';
 if(stage==='failed')content+='<div class="hc-phone-message"><b>目标尚未启动</b><p>原设备与进度已保留</p><button data-action="retry">重新校验并重试</button></div>';
 if(['blocked','declined'].includes(stage)&&!['booking-missing','booking-window'].includes(decision?.code)){const o=outcome();content+='<div class="hc-phone-message hc-outcome"><b>'+esc(o.title)+'</b><p>'+esc(o.detail)+'</p><button data-action="replay" title="清空模拟提示、拒绝与预约记录，从当前场景重新开始">清空演示记录并重演</button></div>';}
 if(booking&&stage==='offered')content+='<div id="hc-tv-card" class="hc-tv-remote" aria-label="电视遥控器"><span>电视遥控器 · 也可点击电视屏幕按钮</span><div><button class="hc-accept" data-action="accept">确认观看</button><button class="hc-decline" data-action="reject">这次不需要</button></div></div>';
 $('#hc-phone-body').innerHTML=content;$('#hc-phone').hidden=!phoneVisible;
 $('#hc-toggle-phone').textContent=phoneVisible?'收起手机':'展开手机';
 B.prompt(booking&&stage==='offered',{stage,title:title(),position:pos(),target:card?.target.id});
}
function render(){
 const target=E.targetOf(s,x.media),scope=E.scopeOf(s,s.id==='front'?'audio':x.media,target),pref=memory.preferences[scope];
 const rejected=memory.history.filter(h=>h.scope===scope&&h.type==='reject'&&!h.booking&&now-h.at<=D.policy.rejectWindowDays*E.DAY).length;
 $('#hc-pref').textContent=pref?.permanent?'此类推荐已关闭':pref?.until>now?pref.reason:rejected?'已记住 '+rejected+' 次明确拒绝':'用户的接受与拒绝都会被尊重';
 const date=new Date(now+8*E.HOUR).toISOString(),clock=date.slice(11,16);
 $('#hc-clock').textContent=clock;$('#hc-scene-code').textContent=s.code+' / '+s.phase+' · 模拟 '+date.slice(5,10).replace('-','/')+' '+clock;$('#hc-title').textContent=x.media==='audio'&&s.id==='arrival'?'正在听，到家接着听':s.title;$('#hc-context').textContent=stage==='ready'?(x.media==='audio'&&s.id==='arrival'?s.context.replace('视频','音频'):s.context):s.cue;
 const labels={ready:'在场景中发生，才提出建议',moving:'进入情境，核对状态…',offered:'建议已提出，等待用户选择',handing:'目标确认前，原端不移交',success:'内容与进度已接续',declined:'已记住选择，本次不再提示',blocked:decision?.reason||'本次保持安静',booked:'预约已接收，等待时间与场景',failed:'目标未启动，原端已保留'};
 $('#hc-status-title').textContent=labels[stage]||'等待场景';
 $('#hc-status-detail').textContent=stage==='ready'?'可以点击进入情境，也可以自由观察 3D 空间。':stage==='success'?(s.id==='departure'&&!complete?.sourcePaused?'共享电视继续播放，不打断其他人的会话。':'目标设备确认接续成功后，个人原端才暂停。'):stage==='handing'?'再次检查设备占用、隐私、账号、内容与断点。':['blocked','declined'].includes(stage)?outcome().detail:decision?.detail||'预约只授权提醒，仍需本人确认播放。';
 $('#hc-state-dot').dataset.state=stage;
 const action=mainAction();$('#hc-main').textContent=action.label;$('#hc-main').disabled=!!action.disabled;
 $('#hc-next').textContent=decision?.code==='gap'?'模拟 30 分钟后':'下一次机会 · +24h';$('#hc-next').disabled=stage==='handing';
 $('#hc-source').hidden=!(s.id==='departure'&&stage==='success');$('#hc-view').textContent='重置视角';
 $('#hc-chips').innerHTML=[x.context==='trusted'?'多信号一致':'场景待确认',x.targetState==='idle'?'目标空闲':x.targetState==='busy'?'目标占用':'目标离线',x.presence==='solo'?'环境已确认':x.presence==='others'?'其他人在场':'在场状态未知',s.id==='front'?'前排仅音频':s.id==='rear'?'后排设备':'本人会话'].map(t=>'<span>'+esc(t)+'</span>').join('');
 B.conditions({...x,title:title(),position:pos()});phone();renderDevice();renderPerspective();persist();
}
function renderPerspective(){const world=B.getState(),third=world.view==='third-person',button=$('#hc-person');button.textContent=third?'第一人称':'第三人称';button.setAttribute('aria-label','切换到'+(third?'第一人称':'第三人称')+'视角');button.hidden=['carInside','deskInside'].includes(world.scene);}
B.onPerspective=renderPerspective;
function renderDevice(){
 const el=$('#hc-device-card');el.hidden=!deviceName;if(!deviceName)return;
 const target={'电视':'living-tv','语音助手音箱':'living-speaker','后排屏幕':'rear-screen','中控屏':'car-audio'}[deviceName],world=B.getState();
 const stateText=deviceOperated?'示例操作已执行，请观察设备效果。':deviceName==='电视'?(world.tv==='playing'?'当前正在播放，保持原会话。':world.tv==='busy'?'设备正在使用，不抢占当前会话。':world.tv==='off'?'设备尚未开启，预约不会自动开机。':'设备已就绪，等待用户选择。'):deviceName==='语音助手音箱'?(world.speaker?'音频已接续，灯环正在反馈播放状态。':'音箱待命，尚未发起外放。'):deviceName==='后排屏幕'?(world.rear==='playing'?'后排屏幕正在接续视频。':'后排屏幕待命，确认后才接续。'):'点击可查看设备状态与接续建议。';
 let actions='';
 if(stage==='offered'&&card?.target.id===target)actions='<button class="hc-accept" data-action="accept">确认接续</button><button class="hc-decline" data-action="reject">这次不需要</button>';
 else if(stage==='offered')actions='<button class="hc-accept" data-device-phone>查看手机上的建议</button>';
 else if(entered&&stage==='blocked'&&target&&!mainAction().disabled)actions='<button class="hc-accept" data-device-check>'+esc(mainAction().label)+'</button>';
 el.innerHTML='<button class="hc-device-close" data-device-close aria-label="关闭设备操作">×</button><span>场景设备 · 点击 / E 键</span><h2>'+esc(deviceName)+'</h2><p>'+esc(stateText)+'</p>'+(stage==='blocked'?'<p>'+esc(decision?.reason||'当前不推荐流转')+'</p>':'')+'<div>'+actions+'</div>';
}
B.onDevice=(name,operated=false)=>{if(name==='电视'&&s.id==='booking'&&stage==='offered'){B.focusTV();return;}deviceName=name;deviceOperated=operated;renderDevice();};
B.onTVAction=action=>{if(s.id==='booking'&&stage==='offered'){if(action==='accept')accept();else if(action==='reject')reject('reject');}};
B.onNotice=(icon,text)=>{clearTimeout(noteTimer);$('#hc-device-note').textContent=icon+' '+text;$('#hc-device-note').hidden=false;noteTimer=setTimeout(()=>$('#hc-device-note').hidden=true,3800);};
B.onViewInput=()=>{free=true;};
function evaluate(){
 clearTimeout(expiry);conditionsChanged=false;decision=E.decide(inputs());
 if(decision.kind==='offer'){
  E.offer(memory,decision,{now,eventId:inputs().eventId});card={...decision,eventId:inputs().eventId,at:now,startedAt:performance.now()};stage='offered';phoneVisible=true;
  if(s.id==='booking')B.focusTV();
  expiry=setTimeout(()=>{if(stage==='offered'&&card){now=Math.max(now,card.at+D.policy.cardTTLSeconds*1000+1);reject('ignore');}},D.policy.cardTTLSeconds*1000);
 }else{card=null;stage='blocked';}
 render();
}
function begin(){
 const action=mainAction();if(action.disabled)return;
 if(action.action==='opportunity'){choose(s.id,true);if(s.id==='booking'){bookingDraftRequested=true;render();return;}begin();return;}
 if(action.action==='booking'){phoneVisible=true;phone();$('#hc-phone [data-action="book"]')?.focus();return;}
 if(action.action==='conditions'){$('.hc-conditions').open=true;$('#hc-form select, #hc-form input')?.focus();return;}
 if(action.action==='retry'){stage='offered';accept();return;}
 if(s.id==='booking'&&!needsBooking())now=Math.max(now,memory.appointment.start+70*60000);
 if(action.action==='enter'){stage='moving';render();B.enter();}else evaluate();
}
B.onScene=(scene)=>{
 const wanted=s.id==='departure'?'street':s.id==='rear'||s.id==='front'?'carInside':'home';
 if(scene!==wanted){if(entered&&['moving','offered','handing','failed'].includes(stage)){token++;clearTimeout(expiry);card=null;decision={code:'scene-left',reason:'已离开这次推荐的场景',detail:'旧建议已收起，不会在场景变化后继续执行。重新进入可开始新的模拟机会。'};stage='blocked';entered=false;render();}return;}
 if(entered)return;if(decision?.code==='scene-left')scheduleOpportunity();if(s.id==='booking'&&!needsBooking())now=Math.max(now,memory.appointment.start+70*60000);entered=true;stage='moving';render();const ticket=++token;setTimeout(()=>{if(ticket===token)evaluate();},1100);
};
function reject(type){if(!card)return;clearTimeout(expiry);E.feedback(memory,card,type,now,D.policy);stage='declined';decision={detail:type==='never'?'同一场景、目标和媒体类型的推荐已关闭，可在设置主动恢复。':s.id==='booking'?'本次预约提醒已结束，不因电视重开或网络变化补弹。':type==='ignore'?'卡片已过期，不换设备补弹；连续忽略会进入更长冷却。':'同类推荐安静 24 小时；多次拒绝后停止同类主动推荐。'};card=null;render();}
function accept(){
 if(!card||stage!=='offered')return;clearTimeout(expiry);
 if(Math.max(now-card.at,performance.now()-card.startedAt)>=D.policy.cardTTLSeconds*1000){reject('ignore');return;}
 const check=E.decide(inputs(true));
 if(check.kind!=='offer'||check.fingerprint!==card.fingerprint){stage='blocked';decision=check.kind==='offer'?{reason:'原会话已经变化',detail:'旧确认失效，不覆盖新的内容或设备。'}:check;card=null;render();return;}
 const original=card,ticket=++token;stage='handing';render();
 setTimeout(()=>{
  if(ticket!==token)return;const final=E.decide(inputs(true));
  if(final.kind!=='offer'||final.fingerprint!==original.fingerprint){stage='blocked';decision=final.kind==='offer'?{reason:'执行中会话已变化',detail:'已取消旧请求，原设备不提前暂停。'}:final;card=null;render();return;}
  if(x.transferFail){stage='failed';decision={detail:'目标未返回成功，原设备与断点继续保留。修正条件后，可重新校验并重试。'};render();return;}
  const shared=s.id==='departure'&&(x.sharedWatching||x.presence==='others');complete={target:original.target.id,media:original.media,position:pos(),sourcePaused:!['booking','interrupted'].includes(s.id)&&!shared};
  B.commit(original,complete.sourcePaused);E.feedback(memory,original,'accept',now,D.policy);stage='success';card=null;render();
 },1000);
}
$('#hc-ui').addEventListener('click',e=>{
 if(e.target.closest('[data-device-close]')){deviceName=null;renderDevice();return;}
 if(e.target.closest('[data-device-phone]')){phoneVisible=true;phone();deviceName=null;renderDevice();return;}
 if(e.target.closest('[data-device-check]')){deviceName=null;renderDevice();begin();return;}
 const id=e.target.closest('[data-scene]')?.dataset.scene;if(id){choose(id,true);return;}
 const a=e.target.closest('[data-action]')?.dataset.action;if(!a)return;
 if(a==='replay'){replay();return;}
 deviceName=null;renderDevice();
 if(a==='accept')accept();if(a==='reject')reject('reject');if(a==='never')reject('never');
 if(a==='book'){bookingDraftRequested=false;memory.appointment={status:'confirmed',version:(memory.appointment?.version||0)+1,contentId:'film-mountain',targetId:'living-tv',...E.fridayWindow(now)};stage='booked';decision={detail:'电视已接收最小预约信息。点击“周五下班到家”，模拟预约日晚间的到家场景。'};render();}
 if(a==='cancel-booking'){memory.appointment.status='cancelled';memory.appointment.version++;token++;card=null;stage='declined';decision={detail:'取消已同步，旧预约不再提醒。'};render();}
 if(a==='retry'){stage='offered';render();accept();}
 if(a==='cancel-transfer'){token++;stage='offered';reject('reject');}
});
$('#hc-form').addEventListener('change',e=>{
 const el=e.target;if(!el.name)return;x[el.name]=el.type==='checkbox'?el.checked:el.value;conditionsChanged=true;
 if(el.name==='contentState'){session.state=el.value;session.version++;}
 if(el.name==='media'){session.id=s.id+'-'+el.value;session.version++;}
 if(stage==='offered'&&(['media','contentState'].includes(el.name)||!x.permission||!x.allReminders||x.quiet||(card.target.public&&(x.presence!=='solo'||(s.id==='booking'&&(!x.tvProfile||!x.targetPower)))))){
  const check=E.decide(inputs(true));decision=check.kind==='offer'?{reason:'当前内容已变化',detail:'旧提示立即失效，不覆盖新的选择。'}:check;stage='blocked';card=null;clearTimeout(expiry);
 }
 render();
});
$('#hc-main').addEventListener('click',begin);
$('#hc-next').addEventListener('click',()=>{now+=decision?.code==='gap'?D.policy.minGapMinutes*60000:E.DAY;serial++;choose(s.id);});
$('#hc-reset').addEventListener('click',()=>{memory=E.freshMemory();now=BASE;serial=0;choose('arrival');});
$('#hc-restore').addEventListener('click',()=>{memory.preferences={};if(stage==='blocked'&&['permanent','cooldown'].includes(decision?.code))evaluate();else render();});
$('#hc-source').addEventListener('click',()=>B.observeSource());
$('#hc-person').addEventListener('click',()=>B.togglePerspective());
$('#hc-view').addEventListener('click',()=>{free=false;B.resetPerspective();render();});
$('#hc-toggle-phone').addEventListener('click',()=>{phoneVisible=!phoneVisible;phone();});
window.addEventListener('hc-toggle-phone',()=>{phoneVisible=!phoneVisible;phone();});
window.addEventListener('hc-close-device',()=>{deviceName=null;renderDevice();});
$('#hc-interaction-hint').addEventListener('click',()=>B.interactNearest());$('#hc-touch-interact').addEventListener('click',()=>B.interactNearest());
document.querySelectorAll('[data-move]').forEach(button=>{const stop=()=>B.moveStop(button.dataset.move);button.addEventListener('pointerdown',e=>{e.preventDefault();button.setPointerCapture(e.pointerId);B.moveStart(button.dataset.move);});button.addEventListener('pointerup',stop);button.addEventListener('pointercancel',stop);button.addEventListener('lostpointercapture',stop);});
window.addEventListener('resize',()=>setTimeout(()=>B.resize(),60));
window.HCContinuity={getState:()=>JSON.parse(JSON.stringify({scenario:s.id,stage,entered,signals:x,session,memory,now,decision,complete,world:B.getState()}))};
window.addEventListener('storage',e=>{if(e.key!==STORE||!e.newValue)return;try{const remote=JSON.parse(e.newValue);if(!Array.isArray(remote.memory?.history))return;const reset=remote.memory.generation!==memory.generation;memory=remote.memory;now=Number.isFinite(remote.now)?remote.now:now;serial=remote.eventSerial||0;if(reset){choose(s.id);return;}if(['offered','handing','failed'].includes(stage)&&card){const check=E.decide(inputs(true)),valid=memory.history.some(h=>h.type==='offer'&&h.eventId===card.eventId&&h.at===card.at),expired=now-card.at>=D.policy.cardTTLSeconds*1000;if(check.kind!=='offer'||!valid||expired){token++;stage='blocked';decision=check.kind!=='offer'?check:{code:'synced-event',reason:'这次场景机会已经更新',detail:'另一个演示窗口更新了记录或推进了时间。旧建议失效，可开始新的场景机会。'};card=null;clearTimeout(expiry);}}render();}catch{}});
B.activate();choose(location.hash.slice(1));
setTimeout(()=>B.resize(),100);
})();
