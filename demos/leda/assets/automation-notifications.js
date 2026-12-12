/* Result notifications share the task configuration. Delivery is local simulation only. */
(function(){
  'use strict';
  var KEY='lebuddy:automation-notification-connections:v1',sessionConnections={};
  var channels=[['outlook','Outlook 邮件'],['teams','Teams 消息'],['feishu','飞书消息'],['dingtalk','钉钉消息'],['slack','Slack 消息'],['other','其他消息平台']];
  function esc(value){return String(value==null?'':value).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function connections(){try{return Object.assign({},JSON.parse(localStorage.getItem(KEY)||'{}'),sessionConnections);}catch(e){return Object.assign({},sessionConnections);}}
  function copy(value){return Object.assign({enabled:false,channel:'',platform:'',target:'',when:'always',connected:false},value||{});}
  function label(n){var c=channels.find(function(c){return c[0]===n.channel;});return n.channel==='other'?(n.platform||'其他消息平台'):c?c[1]:'消息平台';}
  function connectionKey(n){return n.channel==='other'?'other:'+n.platform:n.channel;}
  function connected(n){return !!connections()[connectionKey(n)];}
  function connect(n){var all=connections();sessionConnections[connectionKey(n)]=all[connectionKey(n)]={connected:true,simulated:true};try{localStorage.setItem(KEY,JSON.stringify(all));}catch(e){}n.connected=true;}
  function key(n){n=copy(n);return JSON.stringify(n.enabled?[n.channel,n.platform,n.target.trim().toLowerCase(),n.when]:[]);}
  function meaningful(value){return value&&!/【|\[|请填写|请选择|待填写|待配置/.test(value);}
  function parse(text,previous){
    var s=String(text||''),explicit=Array.from(s.matchAll(/(?:结果通知|通知渠道|通知方式)[：:]([^\n]*)/g)),last=explicit[explicit.length-1],line=last?last[1]:'',n=copy(previous),tail=last?s.slice(last.index+last[0].length):'',override=/(?:发送|推送|通知|结果|通过).{0,50}(?:outlook|teams|飞书|钉钉|slack)|(?:outlook|teams|飞书|钉钉|slack).{0,30}(?:发送|推送|通知)/i.test(tail);
    if(override)line='';
    if(line&&/仅在任务内查看|不推送|不通知|关闭通知/.test(line)||/取消(?:结果)?通知|关闭(?:结果)?通知|不要(?:再)?(?:发送|推送)(?:结果|通知)/.test(s)){return {config:copy(),changed:true};}
    var intent=override||!!line||/(?:执行结果|执行结束|执行完成|执行成功|执行失败|报告|结果|通知).{0,60}(?:发送|推送|通知|outlook|teams|飞书|钉钉|slack)|(?:通过|用|使用).{0,20}(?:outlook|teams|飞书|钉钉|slack).{0,30}(?:发送|推送|通知)/i.test(s)||n.enabled&&/通知(?:接收对象|收件人|目标|时机)(?:改为|改成|设置为|[：:])/.test(s);
    if(!intent)return {config:n,changed:false};
    var source=override?tail:line||s,channelLine=(s.match(/通知平台[：:]([^\n]+)/)||[])[1]||'',tests=[['outlook',/outlook|邮件|邮箱/i],['teams',/teams/i],['feishu',/飞书/],['dingtalk',/钉钉/],['slack',/slack/i]],match=tests.find(function(c){return c[1].test(source);});
    if(!line){var sending=source.match(/(?:通过|使用|用)\s*(Outlook(?:\s*邮件)?|Teams(?:\s*消息)?|飞书|钉钉|Slack)/i);if(sending)match=tests.find(function(c){return c[1].test(sending[1]);});}
    if(channelLine)match=tests.find(function(c){return c[1].test(channelLine);});
    if(match){if(n.channel!==match[0]){n.target='';n.platform='';}n.channel=match[0];}
    else if(/其他|自定义/.test(source)||channelLine){n.channel='other';n.platform=channelLine.trim();}
    n.enabled=true;
    var targetLines=Array.from(s.matchAll(/(?:通知接收对象|通知收件人|通知目标)(?:改为|改成|设置为|[：:])([^\n]*)/g)),target=targetLines.length?targetLines[targetLines.length-1][1].trim():'';
    if(!target){var outgoing=(source.match(/(?:发送|推送|发)(?:通知|邮件|消息|执行结果|结果|报告)?(?:至|给|到)[：:]?\s*([^\n。]+)/)||[])[1];target=outgoing?outgoing.replace(/[，,；;](?:仅|只|每次|通知时机)[\s\S]*$/,'').trim():'';}
    if(n.channel==='outlook'){var emails=(target||source).match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig);if(emails)target=emails.join('; ');}
    if(target)n.target=target.replace(/[。；]$/,'').trim();
    var whenLines=Array.from(s.matchAll(/通知时机(?:改为|改成|设置为|[：:])([^\n]*)/g)),when=whenLines.length?whenLines[whenLines.length-1][1]:source;
    if(/仅.*失败|只.*失败|异常时/.test(when))n.when='failure';else if(/仅.*成功|只.*成功/.test(when))n.when='success';else if(/每次|结束|无论|全部|始终/.test(when))n.when='always';
    n.connected=connected(n);return {config:n,changed:true};
  }
  function validation(n){
    n=copy(n);if(!n.enabled)return '';
    if(!channels.some(function(c){return c[0]===n.channel;}))return '请选择结果通知平台。';
    if(n.channel==='other'&&!meaningful(n.platform))return '请填写其他消息平台的名称。';
    if(!meaningful(n.target))return '请填写通知接收对象。';
    if(n.channel==='outlook'&&!n.target.split(/[;,；，\s]+/).filter(Boolean).every(function(email){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);}))return '请填写有效的 Outlook 收件邮箱，多个邮箱用分号分隔。';
    if(!/^(always|success|failure)$/.test(n.when))return '请选择通知时机。';return '';
  }
  function question(n,deferredKey){
    n=copy(n);if(!n.enabled)return null;
    if(!n.channel)return {id:'notification-channel',label:'执行结果通过哪个平台通知？',options:channels.map(function(c){return c[1];}).concat(['仅在任务内查看'])};
    if(n.channel==='other'&&!meaningful(n.platform))return {id:'notification-platform',label:'请填写要推送结果的消息平台名称',options:['企业微信','Discord']};
    if(!meaningful(n.target)||validation(n))return {id:'notification-target',label:n.channel==='outlook'?'请填写 Outlook 通知收件邮箱（多个邮箱用分号分隔）':'请填写'+label(n)+'的接收对象（用户、群聊或频道）',options:[]};
    if(!connected(n)&&deferredKey!==key(n))return {id:'notification-config',label:'结果将通过'+label(n)+'通知「'+n.target+'」。需要配置该平台的发送连接，Demo 将模拟授权与发送',options:['一键配置通知','稍后配置通知']};
    return null;
  }
  function answer(auto,q,value){
    if(!q||q.id.indexOf('notification-')!==0)return false;
    var n=copy(auto.draft&&auto.draft.notifications);
    if(q.id==='notification-config'){if(/一键配置/.test(value)){connect(n);auto.notificationDeferredKey=null;}else auto.notificationDeferredKey=key(n);}
    else {var field={'notification-channel':'结果通知','notification-platform':'通知平台','notification-target':'通知接收对象'}[q.id];if(field)auto.sourcePrompt+='\n'+field+'：'+value;}
    return true;
  }
  function summary(n){n=copy(n);if(!n.enabled)return '仅在任务内查看';return label(n)+' · '+(n.target||'待填写接收对象')+' · '+({always:'每次执行结束',success:'仅执行成功',failure:'仅执行失败'}[n.when]||'每次执行结束')+(!connected(n)?' · 通知连接待配置':'');}
  function prompt(n){n=copy(n);return '\n结果通知：'+(n.enabled?label(n):'仅在任务内查看')+(n.enabled?'\n通知接收对象：'+n.target+'\n通知时机：'+({always:'每次执行结束',success:'仅执行成功',failure:'仅执行失败'}[n.when]||'每次执行结束')+(n.channel==='other'?'\n通知平台：'+n.platform:''):'');}
  function editor(n){
    n=copy(n);return '<fieldset class="automation-notification-fields"><legend>执行结果通知</legend><label>通知平台<select name="notificationChannel"><option value="">仅在任务内查看</option>'+channels.map(function(c){return '<option value="'+c[0]+'"'+(n.enabled&&n.channel===c[0]?' selected':'')+'>'+c[1]+'</option>';}).join('')+'</select></label><div data-auto-notification'+(n.enabled?'':' hidden')+'><label data-auto-notification-platform'+(n.channel==='other'?'':' hidden')+'>平台名称<input name="notificationPlatform" value="'+esc(n.platform)+'" placeholder="例如：企业微信"></label><label>接收对象<input name="notificationTarget" value="'+esc(n.target)+'" placeholder="Outlook 填邮箱；消息平台填用户、群聊或频道"></label><label>通知时机<select name="notificationWhen">'+[['always','每次执行结束'],['success','仅执行成功'],['failure','仅执行失败']].map(function(o){return '<option value="'+o[0]+'"'+(n.when===o[0]?' selected':'')+'>'+o[1]+'</option>';}).join('')+'</select></label><p class="automation-notification-note">通知包含执行状态、结果摘要和产物信息。当前为本地模拟，不会实际发送消息。</p></div></fieldset>';
  }
  function readEditor(form,previous){var f=form.elements,n=copy(previous);n.channel=f.notificationChannel.value;n.enabled=!!n.channel;n.platform=f.notificationPlatform.value.trim();n.target=f.notificationTarget.value.trim();n.when=f.notificationWhen.value;n.connected=connected(n);return n;}
  function syncEditor(host,n){host.querySelector('[data-auto-notification]').hidden=!n.enabled;host.querySelector('[data-auto-notification-platform]').hidden=n.channel!=='other';}
  function shouldNotify(n,status){return n.enabled&&(n.when==='always'||n.when===status);}
  function step(n,status){n=copy(n);return shouldNotify(n,status)&&connected(n)?'通过'+label(n)+'推送执行结果（模拟）':'';}
  function settle(record){
    if(record.status==='running'||record.notificationDelivery)return;
    var n=copy(record.definition&&record.definition.notifications);if(!n.enabled)return;
    var status=!shouldNotify(n,record.status)?'skipped':!connected(n)?'pending':'simulated';
    record.notificationDelivery={status:status,channel:n.channel,platform:label(n),target:n.target,when:n.when,at:Date.now(),subject:record.name+' · '+(record.status==='success'?'执行成功':'执行失败'),body:record.result||'',outputs:((record.conversation&&record.conversation.automationRun.conversationThread.outputs)||[]).map(function(o){return {id:o.id,name:o.name};})};
  }
  function deliveryText(record){var d=record.notificationDelivery;if(!d)return '';return d.status==='skipped'?'本次未推送通知：不符合设定的通知时机。':d.status==='pending'?'执行结果已保留；'+d.platform+'通知连接待配置，本次未推送。':'已模拟通过'+d.platform+'向「'+d.target+'」推送执行状态、结果摘要和产物信息，未实际发送。';}
  window.AutomationNotifications={copy:copy,key:key,parse:parse,question:question,answer:answer,label:label,connected:connected,connect:connect,validation:validation,summary:summary,prompt:prompt,editor:editor,readEditor:readEditor,syncEditor:syncEditor,step:step,settle:settle,deliveryText:deliveryText};
})();
