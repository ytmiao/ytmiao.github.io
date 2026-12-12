(function(root){
'use strict';
const HOUR=3600000,DAY=24*HOUR;
const scopeOf=(s,media,target)=>s.id+'|'+target.id+'|'+media;
const dayOf=now=>new Date(now+8*HOUR).toISOString().slice(0,10);
function fridayWindow(now){
 const date=new Date(now+8*HOUR),midnight=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())-8*HOUR;
 let days=(5-date.getUTCDay()+7)%7;
 if(now>midnight+days*DAY+23*HOUR)days+=7;
 return {start:midnight+days*DAY+18*HOUR,end:midnight+days*DAY+23*HOUR};
}
function bookingDate(appointment){const date=new Date(appointment.start+8*HOUR);return (date.getUTCMonth()+1)+' 月 '+date.getUTCDate()+' 日 周五';}
function freshMemory(){return {history:[],preferences:{},appointment:null,generation:globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random()};}
function nextOpportunity(memory,policy,now){
 const offers=(memory.history||[]).filter(h=>h.type==='offer'&&!h.booking);
 let time=Math.max(now,...offers.map(h=>h.at+policy.minGapMinutes*60000));
 while(offers.filter(h=>dayOf(h.at)===dayOf(time)).length>=policy.dailyCap)time+=DAY;
 return time;
}
function targetOf(s,media){
 if(s.id==='arrival'||s.id==='interrupted')return media==='audio'?{id:'living-speaker',name:'客厅音箱',public:true}:{id:'living-tv',name:'客厅电视',public:true};
 return {id:s.targetId,name:s.target,public:s.id!=='departure'};
}
function decide(input){
 const {scenario:s,signals:x,session,memory:m,policy:p,now,eventId,recheck=false}=input;
 const media=s.id==='front'?'audio':x.media;
 const target=targetOf(s,x.media),scope=scopeOf(s,media,target),booking=s.id==='booking';
 const block=(code,reason,detail,kind='blocked')=>({kind,code,reason,detail,target,media,scope});
 if(!x.allReminders)return block('all-off','全部提醒已关闭','保留当前任务，主动推荐与预约提醒都不弹出。');
 if(!x.permission)return block('permission','账号或授权不可用','身份、家庭设备与媒体会话授权齐全后才能评估，不跨账号读取内容。');
 if(x.quiet)return block('quiet','当前不适合打扰','勿扰、睡眠或通话期间不弹出；本次自动推荐不在结束后补弹。');
 if(!booking&&!x.proactive)return block('proactive-off','主动流转推荐已关闭','用户主动确认的预约仍单独管理；不会自动重新开启推荐。');
 if(x.context!=='trusted')return block('context',x.context==='wifi-only'?'只有网络变化，尚不足以判断场景':'场景信号不稳定','需要可信网络或车辆身份，以及额外到家、离家或座位证据，避免经过门口、断网重连导致误判。');
 if(s.id==='rear'||s.id==='front'){
  if(x.seat==='unknown')return block('seat','座位状态无法确认','不向任何车内屏幕推荐视频，也不擅自启动车载外放。');
  if(s.id==='rear'&&x.seat!=='rear')return block('front-filter','已识别为前排，不推荐后排视频','前排仅考虑服务明确支持的音频接续，可切换“前排改为听”查看。');
  if(s.id==='front'&&x.seat!=='front')return block('seat-mismatch','座位与当前音频场景不一致','重新核对目标设备，不沿用旧座位确认。');
 }
 if(booking){
  if(m.appointment?.status!=='confirmed')return block('booking-missing','先确认这项预约','在手机上补齐片名、具体日期、时间窗口与目标设备。','wait');
  if(m.appointment.cancelPending)return block('booking-version','预约修改尚未同步','暂不执行电视上的旧预约，等待同步最新版本。','wait');
  if(now<m.appointment.start||now>m.appointment.end)return block('booking-window','当前不在预约时间窗口','过期预约不顺延到下周，也不会在下一次到家补弹。','wait');
  if(!x.targetPower)return block('tv-off','等待电视开启','预约不会自动开机或自动播放；手机中保留这项预约。','wait');
 }
 if(session.state==='ended')return block('ended','用户已结束这项内容','明确结束、已看完或主动标记不再继续，都优先于旧断点。');
 if(session.state==='changed')return block('content-changed','用户已切换内容','旧会话的推荐失效，不能用旧提示覆盖新任务。');
 if(session.state==='expired')return block('expired','断点记录已过期','不使用陈旧观看记录推断当前意图。');
 if(session.state==='unsupported')return block('rights','内容服务不支持接续','不绕过权益、不擅自转成投屏；继续使用原设备。');
 if(s.id==='front'&&!x.audioSupported)return block('audio-rights','此内容不支持独立音频接续','前排仍不提供视频候选，也不会擅自提取音轨。');
 if(x.targetState!=='idle')return block('target',x.targetState==='busy'?'目标设备正在使用':'目标设备当前离线','不抢占现有播放、通话或投屏；不自动更换其他设备追问。');
 if(target.public&&(x.presence!=='solo'||(booking&&!x.tvProfile))){
  return block('privacy',x.presence==='others'?'共享环境中不发外放推荐':'隐私状态尚未确认',booking?'电视不展示片名与预约，手机保留一项私密预约待办。':'不把“未检测到别人”当成无人；保留当前设备，不暴露观看内容。');
 }
 if(!booking&&x.competingBooking)return block('priority','已有用户确认的预约待处理','同一时机只保留一条提示，先处理显式意图，不再叠加本次自动推荐。','wait');
 if(!booking){
  const pref=m.preferences?.[scope];
  if(pref?.permanent)return block('permanent','此类推荐已关闭','只有你到偏好设置主动恢复后，才会再次评估。');
  if(pref?.until>now)return block('cooldown','正在尊重你的反馈',pref.reason||'同类主动推荐处于冷却中。');
  if(!recheck){
   const offers=(m.history||[]).filter(h=>h.type==='offer'&&!h.booking);
   if(offers.some(h=>h.eventId===eventId))return block('dedup','这次场景已经提示过','无论接受、拒绝或忽略，同一时机都不反复弹出。');
   if(offers.filter(h=>dayOf(h.at)===dayOf(now)).length>=p.dailyCap)return block('daily-cap','今天的主动推荐已达上限','保持安静，用户仍可手动流转或管理自己的预约。');
   if(offers.some(h=>now-h.at<p.minGapMinutes*60000))return block('gap','距离上次提示太近','不同候选也要留出安静间隔，不连续追问。');
  }
 }else if(!recheck&&(m.history||[]).some(h=>h.type==='offer'&&h.booking&&h.appointmentVersion===m.appointment.version)){
  return block('booking-dedup','这项预约已经提醒过','不因电视重开或 Wi-Fi 重连重复弹出；可在手机主动查看。');
 }
 return {kind:'offer',code:'eligible',reason:'条件成立，等待用户选择',detail:'只呈现建议，不提前向目标设备发起播放。',target,media,scope,booking,surface:booking?'tv':'phone',fingerprint:[session.id,session.version,target.id,media,booking?m.appointment.version:''].join('|')};
}
function offer(memory,decision,context){
 memory.history.push({type:'offer',at:context.now,scope:decision.scope,eventId:context.eventId,booking:decision.booking,appointmentVersion:memory.appointment?.version});
}
function feedback(memory,decision,type,now,policy){
 memory.history.push({type,at:now,scope:decision.scope,booking:decision.booking});
 if(decision.booking){if(type==='accept'||type==='reject'||type==='ignore')memory.appointment.status=type==='accept'?'completed':'dismissed';return;}
 memory.preferences ||= {};
 if(type==='never'){memory.preferences[decision.scope]={permanent:true,reason:'你已关闭此类推荐。'};return;}
 if(type==='reject'){
  const count=memory.history.filter(h=>h.scope===decision.scope&&!h.booking&&h.type==='reject'&&now-h.at<=policy.rejectWindowDays*DAY).length;
  memory.preferences[decision.scope]=count>=policy.rejectThreshold?{until:now+policy.rejectMuteDays*DAY,reason:policy.rejectWindowDays+' 天内拒绝 '+count+' 次，暂停同类推荐 '+policy.rejectMuteDays+' 天。'}:{until:now+policy.declineHours*HOUR,reason:'这次不需要；同类推荐安静 '+policy.declineHours+' 小时。'};
 }
 if(type==='ignore'){
  const actions=memory.history.filter(h=>h.scope===decision.scope&&!h.booking&&h.type!=='offer');
  let n=0;for(let i=actions.length-1;i>=0&&actions[i].type==='ignore';i--)n++;
  if(n>=policy.ignoreThreshold)memory.preferences[decision.scope]={until:now+policy.ignoreMuteDays*DAY,reason:'连续忽略 '+n+' 次，同类推荐冷却 '+policy.ignoreMuteDays+' 天。'};
 }
}
function rank(candidates){return [...candidates].sort((a,b)=>({booking:3,active:2,interrupted:1}[b.intent]||0)-({booking:3,active:2,interrupted:1}[a.intent]||0));}
const api={decide,targetOf,scopeOf,offer,feedback,rank,fridayWindow,bookingDate,freshMemory,nextOpportunity,DAY,HOUR};
root.ContinuityEngine=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(globalThis);
