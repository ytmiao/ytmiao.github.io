(function(){
  'use strict';
  function esc(s){return String(s||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
  function decisionBlocks(t,round){
    var c=t.collaboration,options=round?(c.alternatives||c.options):c.options;
    if(round>1)options=[{key:'A',label:'协作有方向，交付有回响',reason:'突出过程可追溯与成果有回应。'},{key:'B',label:'把团队的每一步，连成一次交付',reason:'强调跨成员交接和最终成果。'}];
    return [{p:round?'换一个表达方向，突出可交付的协作结果。':'我整理了两条主标题建议，分别突出使用价值和产品定位。'},{options:options,more:'给我其他建议'}];
  }
  function initialBlocks(t){return t.collaboration&&t.collaboration.type==='decision'?decisionBlocks(t,0):[];}
  function handle(ctx,text){
    var p=ctx.project,t=window.leBuddyResolveLinkedTodo(p,ctx.task.todoId),c=t&&t.collaboration;
    if(!t||!t.delivery||p.execution.phase==='archived')return null;
    if(t.suggesting)return false;
    if(c&&c.type==='decision'&&/其他|其它|换.{0,8}(?:方案|建议|一组|表达)|更多|再.{0,8}(?:建议|方案|想)/.test(text)){
      if(!['ready','revision'].includes(t.delivery.state))return false;
      if(t.suggesting)return false;
      t.suggesting=true;window.TaskView.appendUser(text);
      var reply=window.TaskView.appendExecutionReply([{p:'正在结合你的反馈重新构思候选方案。'}],[{text:'读取已确认定位与用户偏好',state:'running'},{text:'对比表达方向与移动端长度',state:'pending'},{text:'生成两条新的建议',state:'pending'}]);
      [0,1,2].forEach(function(i){setTimeout(function(){reply.steps[i].state='done';if(reply.steps[i+1])reply.steps[i+1].state='running';if(i===2){t.suggestionRound=(t.suggestionRound||0)+1;reply.blocks=decisionBlocks(t,t.suggestionRound);t.suggesting=false;}window.TaskView.syncExecutionReply(ctx,reply);},1800*(i+1));});
      return true;
    }
    var feedback=t.reviewFeedback||[];
    var feedbackAssets=feedback.filter(function(f){return f.kind==='comment'||f.kind==='edit';}).map(function(f){return (p.assets||[]).find(function(a){return a.id===f.assetId&&a.sourceTodoId;})||(ctx.thread.outputs||[]).find(function(a){return a.id===f.assetId&&a.sourceTodoId;});}).filter(Boolean);
    var hasPendingArtifactFeedback=feedbackAssets.length>0;
    if(hasPendingArtifactFeedback&&!window.ProjectExecution.resolveCompletion(p,t,text,ctx)){
      if(!['ready','revision','review'].includes(t.delivery.state)||t.assignee!==p.currentUserId||!window.ProjectExecution.ready(p,t))return false;
      var source=feedbackAssets[0];
      var draft=(ctx.thread.outputs||[]).find(function(a){return a.id===source.id;});
      if(window.LeBuddyQueryQueue&&window.LeBuddyQueryQueue.discard)window.LeBuddyQueryQueue.discard(ctx,text);
      window.TaskView.appendUser(text);
      var reason=[text].concat(feedback.filter(function(f){return f.assetId===source.id;}).map(function(f){return f.text;})).join('\n');
      var accepted=window.ProjectExecution.reviseUpstream(p,t,source.sourceTodoId,reason,draft&&draft.__deHtml,function(){window.TaskView.appendExecutionReply([{p:'已将修改意见交给上游处理，完成后会把新版结果发到这里。'}]);});
      if(!accepted){window.TaskView.appendExecutionReply([{p:'当前无法发起修订，请先等待上游交付完成。'}]);return false;}
      t.reviewFeedback=[];return true;
    }
    return null;
  }
  function resolveCustom(t,text){
    if(!t.collaboration||t.collaboration.type!=='decision')return null;
    var m=String(text).match(/^(?:我(?:自己)?(?:最终)?(?:确定|定|决定)|最终(?:确定|采用)|就用|标题(?:确定为|用|改成)|采用自定义)[：:\s]*(.+)$/);
    return m?{summary:'最终确定：'+m[1],selection:{key:'custom',label:m[1]}}:null;
  }
  function applyWebComments(html,revision){
    if(!revision||!revision.comments||!revision.comments.length)return html;
    var doc=new DOMParser().parseFromString(html,'text/html');
    revision.comments.forEach(function(comment){
      if(!comment.quote)return;
      var targets=Array.from(doc.querySelectorAll('[data-de-anchor]')).filter(function(el){return el.getAttribute('data-de-anchor')===comment.anchor;});
      if(!targets.length){
        // Locate the exact quoted range even when it crosses bold or other inline elements.
        var walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT),parts=[],text='',node;
        while((node=walker.nextNode())){parts.push({node:node,start:text.length});text+=node.textContent;}
        var start=text.indexOf(comment.quote),end=start+comment.quote.length;
        if(start<0)return;
        var first=parts.find(function(p){return p.start+p.node.length>start;}),last=parts.find(function(p){return p.start+p.node.length>=end;});
        if(!first||!last)return;
        var range=doc.createRange();range.setStart(first.node,start-first.start);range.setEnd(last.node,end-last.start);
        var span=doc.createElement('span');span.appendChild(range.extractContents());range.insertNode(span);targets=[span];
      }
      var instruction=comment.text||'',replacement=instruction.match(/(?:改为|改成|替换为)[「“"：:\s]*([^」”"，。\n]+)/);
      // Explicit references to a button must not replace an unrelated selected heading.
      var styleOnly=replacement&&/^(?:(?:红|蓝|绿|黑|灰|白)(?:色)?|加粗|粗体|细体|大一点|小一点|居中|左对齐|右对齐)$/.test(replacement[1].trim());
      if(replacement&&!styleOnly&&!/(?:按钮|CTA)/i.test(instruction)){targets[0].textContent=replacement[1];targets.slice(1).forEach(function(el){el.textContent='';});}
      targets.forEach(function(el){
        el.setAttribute('data-web-revised','');
        el.style.color=/(?:蓝|blue)/i.test(instruction)?'#2563b9':/(?:绿|green)/i.test(instruction)?'#238363':'#b8322b';
        el.style.fontWeight=/(?:细|轻)/.test(instruction)?'400':'700';
        if(/(?:小一点|缩小)/.test(instruction))el.style.fontSize='0.9em';
        else if(/(?:大一点|放大|醒目|突出)/.test(instruction))el.style.fontSize='1.12em';
        var block=el.closest('h1,h2,h3,p,a,article');
        if(block&&/(?:间距|排版|行距|拥挤)/.test(instruction)){block.style.lineHeight='1.65';block.style.marginBottom='20px';}
      });
    });
    doc.querySelectorAll('.de-cmt-anchor').forEach(function(el){el.classList.remove('de-cmt-anchor');el.removeAttribute('data-de-anchor');el.removeAttribute('data-de-comment');el.removeAttribute('data-comment-count');el.removeAttribute('role');el.removeAttribute('tabindex');el.removeAttribute('title');});
    return doc.body.innerHTML;
  }
  function webpage(p,t,v){
    var title=p.selectedTitleText||(p.selectedTitleOption==='long'?'每个团队，都有自己的智能协作者':'让复杂工作，协作更简单');
    var revision=t.pendingRevision,html=revision&&revision.html;
    if(!html)html='<header><b>乐搭</b><nav>产品 · 协作 · 资源</nav></header><section class="execution-web-hero"><h1>'+esc(title)+'</h1><p>从一个想法到一次交付，人和 Agent 在同一张协作地图里推进工作。</p><a href="/experience" data-web-cta>开始体验</a><img src="./assets/collaboration-map-preview.png" alt="乐搭实际协作地图"></section><section><h2>让每一份成果，都有下一步</h2><div class="execution-web-features"><article><b>明确目标</b><p>把需求变成可执行的计划。</p></article><article><b>协作接续</b><p>成果、上下文和责任一起交接。</p></article><article><b>确认交付</b><p>在关键节点留下可追溯的决定。</p></article></div></section><section><h2>为团队连接人与 Agent</h2><p>协作地图 · 共享成果 · 自动交接</p></section><footer>乐搭 · 团队协作与智能执行</footer>';
    if(revision){var m=revision.reason.match(/(?:按钮|CTA).{0,8}(?:改为|改成|改用)[「“"：:\s]*([^」”"，。\n]+)/i);if(m)html=html.replace(/(data-web-cta[^>]*>)[\s\S]*?(<\/a>)/,'$1'+esc(m[1])+'$2');}
    if(t.collaboration&&t.collaboration.feedbackRevision){
      var base=(p.assets||[]).filter(function(a){return a.sourceTodoId==='demo-design'&&a.webpage;}).slice(-1)[0];
      if(!revision&&base)html=base.webpage;
      var doc=new DOMParser().parseFromString(html,'text/html'),mobile=t.collaboration.feedbackRevision==='mobile',rows=feedbackItems(p,t);
      rows.forEach(function(r){
        if(r.id==='F-01'){var cta=doc.querySelector('[data-web-cta]'),hero=doc.querySelector('.execution-web-hero');if(cta&&hero){cta.textContent='预约体验';hero.insertBefore(cta,hero.querySelector('img'));cta.style.display='inline-flex';cta.style.minHeight='44px';}}
        if(r.id==='F-02'){var section=doc.createElement('section');section.innerHTML='<h2>人来决定，Agent 来执行</h2><p>人类成员确认目标、优先级与验收结果；Agent 完成页面制作、资料整理和自动交接。关键结果仍由负责人确认。</p>';doc.body.insertBefore(section,doc.querySelector('footer'));}
        if(r.id==='F-03'){var toggle=doc.createElement('button');toggle.type='button';toggle.setAttribute('data-web-theme','');toggle.textContent='切换深色模式';doc.querySelector('header').appendChild(toggle);}
        if(r.id==='F-04'){var video=doc.createElement('section');video.innerHTML='<h2>产品演示</h2><p>演示视频按需播放，不自动加载，避免影响首屏速度。</p>';doc.body.insertBefore(video,doc.querySelector('footer'));}
      });
      if(mobile){var hero=doc.querySelector('.execution-web-hero');if(hero){hero.style.padding='20px 16px';var img=hero.querySelector('img');if(img)img.style.maxHeight='110px';var h1=hero.querySelector('h1');if(h1)h1.style.fontSize='24px';}}
      html=doc.body.innerHTML;
      if(revision){var change=revision.reason.match(/(?:按钮|CTA).{0,8}(?:改为|改成|改用)[「“"：:\s]*([^」”"，。\n]+)/i);if(change)html=html.replace(/(data-web-cta[^>]*>)[\s\S]*?(<\/a>)/,'$1'+esc(change[1])+'$2');}
    }
    return applyWebComments(html,revision);
  }
  function feedbackItems(p,t){
    var source=window.ProjectExecution.todos(p).find(function(x){return x.id==='demo-data';}),version=source&&source.delivery&&source.delivery.versions.find(function(v){return v.number===source.delivery.acceptedVersion;}),asset=version&&(p.assets||[]).find(function(a){return a.id===version.assetId;});
    var rows=asset&&asset.structuredData?asset.structuredData.rows:[];
    return rows.filter(function(r){return r.decision==='current'&&(t.collaboration.feedbackRevision==='mobile'?r.id!=='F-02':r.id!=='F-01');});
  }
  function createArtifact(p,t,v){
    var kind=t.collaboration&&t.collaboration.outputType;
    if(!kind)return null;
    var id='execution-result-'+p.id+'-'+t.id+'-v'+v.number;
    if(kind==='feedback-report'){
      var review=window.ProjectExecution.todos(p).find(function(x){return x.id==='demo-data';}),rows=JSON.parse(JSON.stringify(review.collaboration.rows));
      var data={feedbackRows:rows,participants:12,simulation:true,pageVersions:['demo-design','demo-mobile'].map(function(id){var up=window.ProjectExecution.todos(p).find(function(x){return x.id===id;});return {todoId:id,version:up.delivery.acceptedVersion,assetId:up.delivery.versions.slice(-1)[0].assetId};})};
      return {id:id,name:'官网试用反馈报告.json',kind:'sheet',type:'gen',sourceTodoId:t.id,deliveryVersion:v.number,author:'测试 Agent',executionResult:true,structuredData:data,content:JSON.stringify(data,null,2)};
    }
    var html=kind==='webpage'?webpage(p,t,v):null;
    var revision=t.pendingRevision;
    var content='# 发布范围与核对清单\n\n本次发布：首页与移动端。定价页、案例页进入下一版。\n\n## 交付要求\n\n主按钮指向 /experience，点击能够到达。标题、描述与分享图片保持一致。\n\n## 负责人交接\n\n'+v.summary;
    var asset={id:id,name:kind==='webpage'?'官网首页.html':t.title+'.md',kind:kind==='webpage'?'html':'doc',type:'gen',time:'刚刚',size:'3 KB',executionResult:true,deliveryVersion:v.number,sourceTodoId:t.id,author:(p.members||[]).concat(p.agents||[]).find(function(m){return m.id===t.assignee;})?.name||'负责人',webpage:html,content:html||content,text:html||content,previewLines:content.split('\n').filter(Boolean).map(function(line){return {t:line.startsWith('#')?'h4':'p',v:line.replace(/^#+\s*/,'')};}),revisionNote:t.pendingRevision&&t.pendingRevision.reason};
    if(html){
      if(t.collaboration.feedbackRevision){asset.name=(t.collaboration.feedbackRevision==='mobile'?'移动端':'桌面')+'反馈修改.html';asset.viewport=t.collaboration.feedbackRevision==='mobile'?390:null;asset.feedbackChanges=feedbackItems(p,t).map(function(r){return {id:r.id,name:r.name,note:r.note};});asset.revisionNote=asset.feedbackChanges.length?asset.feedbackChanges.map(function(r){return r.name+'：'+r.note;}).join('；'):'当前端无本次修改项，保留原页面供联合验收。';}
      var doc=new DOMParser().parseFromString(html,'text/html');
      asset.browserTitle=(doc.querySelector('h1')?.textContent||p.selectedTitleText||p.name)+' | 乐搭';
      asset.description='乐搭连接人与 Agent，以协作地图、共享成果和自动交接推进项目从想法到交付。';
      asset.content='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(asset.browserTitle)+'</title><meta name="description" content="'+esc(asset.description)+'"><link rel="stylesheet" href="./assets/project-execution.css"></head><body style="margin:0"><main class="execution-webpage">'+html+'</main></body></html>';
      asset.text=asset.content;
      if(t.id==='demo-design'||t.collaboration.feedbackRevision==='desktop')asset.relatedOutputs=[shareImage(p,t,v,doc.querySelector('h1')?.textContent||p.selectedTitleText||p.name)];
      if(t.collaboration.viewport){asset.viewport=t.collaboration.viewport;asset.name='移动端首页.html';}
    }
    if(!html&&revision&&revision.html){asset.__deHtml=revision.html;asset.__deKind='markdown';asset.content=revision.html.replace(/<[^>]*>/g,'');}
    t.pendingRevision=null;return asset;
  }
  function shareImage(p,t,v,title){
    var canvas=document.createElement('canvas');canvas.width=1200;canvas.height=630;var g=canvas.getContext('2d');
    g.fillStyle='#f6f7fa';g.fillRect(0,0,1200,630);g.fillStyle='#ed4038';g.fillRect(64,60,8,42);g.font='bold 34px Microsoft YaHei, sans-serif';g.fillText('乐搭',88,94);
    g.fillStyle='#24262b';g.font='bold 48px Microsoft YaHei, sans-serif';var lines=[],line='';Array.from(title).forEach(function(ch){if(g.measureText(line+ch).width>1000){lines.push(line);line=ch;}else line+=ch;});if(line)lines.push(line);lines.slice(0,3).forEach(function(l,i){g.fillText(l,64,182+i*66);});
    g.font='26px Microsoft YaHei, sans-serif';g.fillStyle='#626772';g.fillText('从一个想法，到一次完整交付',64,180+Math.min(lines.length,3)*66);
    var labels=['确定目标','人和 Agent 执行','审阅成果','交付接续'];labels.forEach(function(label,i){var x=64+i*282;g.fillStyle=['#edf8f3','#f0edff','#fff1ed','#eef4fa'][i];g.fillRect(x,430,248,110);g.strokeStyle=['#70b39a','#8b7fe7','#e8a191','#91b1cf'][i];g.strokeRect(x,430,248,110);g.font='bold 24px Microsoft YaHei, sans-serif';g.fillStyle='#32363e';g.fillText(label,x+18,493);if(i<3){g.beginPath();g.moveTo(x+250,485);g.lineTo(x+278,485);g.stroke();}});
    return {id:'execution-share-'+p.id+'-'+t.id+'-v'+v.number,name:'首页分享图.png',type:'gen',kind:'image',artifactRole:'share-image',previewUrl:canvas.toDataURL('image/png'),imageTitle:title,size:'1200 × 630',time:'刚刚',executionResult:true,deliveryVersion:v.number,sourceTodoId:t.id,author:'页面设计 Agent'};
  }
  function outputs(p,t){if(t.collaboration&&t.collaboration.type==='decision')return [];if(t.collaboration&&t.collaboration.reviewKind){var source=window.ProjectExecution.todos(p).find(function(s){return s.id===t.collaboration.artifactSource;});return source&&source.delivery?(p.assets||[]).filter(function(a){return a.artifactRole===t.collaboration.reviewKind&&a.sourceTodoId===source.id&&a.deliveryVersion===source.delivery.acceptedVersion;}):[];}return window.ProjectExecution.deps(p,t).filter(Boolean).flatMap(function(up){var v=up.delivery&&up.delivery.versions.find(function(v){return v.number===up.delivery.acceptedVersion;});return v&&v.assetId?(p.assets||[]).filter(function(a){return a.id===v.assetId&&a.sourceTodoId;}):[];});}
  function attach(ctx){
    var t=window.leBuddyResolveLinkedTodo(ctx.project,ctx.task.todoId);if(!t)return;
    var list=outputs(ctx.project,t),existing=ctx.thread.outputs||[];
    ctx.thread.outputs=existing.filter(function(a){return !a.executionResult||!a.sourceTodoId;}).concat(list.map(function(a){return existing.find(function(o){return o.id===a.id;})||Object.assign({},a);}));
  }
  function cards(ctx){
    attach(ctx);var list=(ctx.thread.outputs||[]).filter(function(a){return a.sourceTodoId;});
    return list.length?'<div class="tv-gen"><div class="tv-gen__grid">'+list.map(function(a){return '<button type="button" class="tv-file" data-tv-file="'+esc(a.id)+'"><span class="tv-file__icon"><img src="./assets/icons/'+(a.kind==='image'?'files-file-image-36.svg':a.webpage?'files-file-html-36.svg':a.kind==='sheet'?'files-file-spreadsheet-36.svg':'files-file-txt-36.svg')+'" width="36" height="36" alt=""></span><span class="tv-file__body"><span class="tv-file__name">'+esc(a.name)+'</span><span class="tv-file__meta">'+esc(a.author)+' · 上游交付 · v'+a.deliveryVersion+'</span></span></button>';}).join('')+'</div></div>':'';
  }
  function preview(a,ver){
    if(a.previewUrl)return '<figure class="execution-image-preview" data-de-root data-de-kind="doc" data-de-editable="0">'+(a.__deHtml||'<img src="'+a.previewUrl+'" alt="'+esc(a.imageTitle||a.name)+'"><figcaption>'+esc(a.imageTitle||a.name.replace(/\s*[·_-]\s*v\d+\.[^.]+$/i,''))+'</figcaption>')+'</figure>';
    var html=ver&&ver.webpage||a.webpage;if(!html)return null;
    return '<div class="execution-webpage" '+(a.viewport?'style="max-width:390px;margin:0 auto"':'')+' data-de-root data-de-kind="markdown" data-de-editable="'+(ver?'0':'1')+'"'+(ver?'':' contenteditable="true" spellcheck="false"')+'>'+(!ver&&a.__deHtml||html)+'</div>';
  }
  function feedback(ctx,a,kind,text,comment){
    var t=window.leBuddyResolveLinkedTodo(ctx.project,ctx.task.todoId);if(!t||t.assignee!==ctx.project.currentUserId)return;
    t.reviewFeedback=t.reviewFeedback||[];t.reviewFeedback.push({assetId:a.id,version:a.deliveryVersion,kind:kind,text:text,anchor:comment&&comment.anchor,quote:comment&&comment.quote,commentText:comment&&comment.text});
    if(kind==='comment'){var stored=(ctx.project.assets||[]).find(function(x){return x.id===a.id;});if(stored){stored.__deComments=JSON.parse(JSON.stringify(a.__deComments||[]));stored.__deCommentsOpen=true;stored.__deHtml=a.__deHtml;stored.__deKind=a.__deKind;}}
  }
  window.ExecutionCollaboration={initialBlocks:initialBlocks,handle:handle,resolveCustom:resolveCustom,createArtifact:createArtifact,cards:cards,attach:attach,preview:preview,feedback:feedback};
  document.addEventListener('click',function(e){var button=e.target.closest('[data-web-theme]');if(button){var page=button.closest('.execution-webpage');if(page)page.classList.toggle('is-dark');}});
})();
