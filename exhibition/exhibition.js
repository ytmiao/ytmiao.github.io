(function(){
'use strict';
const {projects,categories,timeline}=window.PORTFOLIO_DATA;
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dialog=$('#projectDialog'),content=$('#projectContent'),imageDialog=$('#imageDialog'),about=$('#aboutDialog');
let mode='theme',category='all',selected=null,current=null,previousFocus=null,imageList=[],imageIndex=0,lastImageTrigger=null;
try{const saved=JSON.parse(sessionStorage.getItem('yating-collection')||'{}');if(['theme','time'].includes(saved.mode))mode=saved.mode;if(categories.some(c=>c.id===saved.category))category=saved.category;selected=saved.selected||null;}catch{}
const narrow=matchMedia('(max-width:620px)'),reduced=matchMedia('(prefers-reduced-motion:reduce)');
function save(){try{sessionStorage.setItem('yating-collection',JSON.stringify({mode,category,selected}));}catch{}}
function projectById(id){return projects.find(p=>p.id===id);}
function cover(p){
 const variants={
  leda:'<span>Le</span><span>da.</span>',companion:'想帮帮',fde:'FDE',xr:'SPACE',selection:'Point<br>of view.',immersive:'万物<br>互联',agent:'GOAL<br>MODE',workflow:'WORK<br>FLOW',experiments:'日 常',devices:'CONNECT<br>& CONTINUE',patents:'Ideas<br>to impact.',publications:'Field<br>notes.',continuity:'Stay<br>with it.'
 };
 let art='';
 if(p.motif==='xr'||p.motif==='immersive')art='<div class="cover-art"><img src="'+esc(p.gallery[0].src)+'" alt="" draggable="false"></div>';
 else if(p.motif==='companion')art='<div class="cover-art"><span class="orb-art"></span></div>';
 else if(p.motif==='selection')art='<div class="cover-art"><span class="target-art"></span></div>';
 else if(p.motif==='agent')art='<div class="cover-art"><span class="agent-art"></span></div>';
 else if(p.motif==='workflow')art='<div class="cover-art"><span class="workflow-art">5 / 14 / 6</span></div>';
 else if(p.motif==='devices')art='<div class="cover-art"><span class="devices-art"></span></div>';
 else if(p.motif==='continuity')art='<div class="cover-art"><span class="continuity-art"></span></div>';
 else if(p.motif==='patents'||p.motif==='publications')art='<div class="cover-art"><span class="research-art">'+(p.motif==='patents'?'19':'03')+'</span></div>';
 else art='<div class="cover-art"></div>';
 return '<span class="cover cover--'+p.motif+'">'+art+'<span class="cover-topline"><span>YATING YUE</span><span>'+esc(p.code.split('/').pop().trim())+'</span></span><span class="cover-title">'+variants[p.motif]+'</span><span class="cover-footer">'+esc(p.english)+'<br>'+esc(p.organization)+'</span></span>';
}
function filtered(){const list=projects.filter(p=>category==='all'||p.category===category);return mode==='time'?list.sort((a,b)=>b.timeOrder-a.timeOrder):list;}
function renderFilters(){
 const items=[{id:'all',name:'全部作品'},...categories];
 $('#categoryFilters').innerHTML=items.map(c=>{const count=c.id==='all'?projects.length:projects.filter(p=>p.category===c.id).length;return '<button class="filter-button" data-category="'+c.id+'" aria-pressed="'+(category===c.id)+'"><span>'+esc(c.name)+'</span><span>'+String(count).padStart(2,'0')+'</span></button>';}).join('');
}
function render(){
 const visible=filtered();let groups=[];
 if(mode==='theme')groups=categories.map(c=>({name:c.name,en:c.english,items:visible.filter(p=>p.category===c.id)}));
 else groups=timeline.map((t,i)=>({name:t,en:['RECENT WORK','CONNECTED EXPERIENCE','PERSONAL EXPLORATIONS','FOUNDATIONS','ACADEMIC RESEARCH'][i],items:visible.filter(p=>p.timeline===t)}));
 const max=narrow.matches?2:4;let markup='';
 groups.filter(g=>g.items.length).forEach(g=>{
  for(let i=0;i<g.items.length;i+=max){const chunk=g.items.slice(i,i+max);
   markup+='<section class="shelf" aria-label="'+esc(g.name)+(i?'，续':'')+'"><div class="shelf-heading"><h2>'+esc(g.name)+(i?' · 续':'')+'<small>'+esc(g.en)+'</small></h2><span>'+String(g.items.length).padStart(2,'0')+' 件收藏</span></div><div class="shelf-bay"><div class="album-grid" style="--columns:'+chunk.length+'">';
   chunk.forEach(p=>{markup+='<div class="album-cell"><button class="album-button'+(selected===p.id?' is-selected':'')+'" data-project="'+p.id+'" style="--cover:'+p.color+';--cover-ink:'+p.ink+'" aria-label="展开'+esc(p.title)+'：'+esc(p.subtitle)+'" aria-haspopup="dialog"><span class="record" aria-hidden="true"></span><span class="jacket" aria-hidden="true">'+cover(p)+'</span></button><div class="album-caption"><b>'+esc(p.title)+'</b><span>'+esc(p.period)+'</span></div></div>';});
   markup+='</div><div class="shelf-plank" aria-hidden="true"></div></div></section>';
  }
 });
 $('#shelves').innerHTML=markup||'<p class="empty-shelf">这个分区暂时没有作品。</p>';
 $('#collectionCount').textContent=visible.length+' 件收藏 · 点击封面展开';
 document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===mode)));
 renderFilters();save();
 $('#collectionStatus').textContent='已按'+(mode==='theme'?'主题':'经历阶段')+'展示'+visible.length+'件作品'+(selected?'，保留已查看作品的选择。':'。');
}
function linksMarkup(p){return (p.links||[]).map(l=>'<a '+(l.primary?'class="primary-link" ':'')+'href="'+esc(l.href)+'" target="_blank" rel="noopener">'+esc(l.label)+(l.external?' ↗':'')+'</a>').join('');}
function sectionMarkup(s){
 let result='<section class="case-section"><h3>'+esc(s.heading)+'</h3>';
 if(s.body)result+='<p>'+esc(s.body)+'</p>';
 if(s.points)result+='<ul class="contribution-list">'+s.points.map(point=>'<li>'+(Array.isArray(point)?'<strong>'+esc(point[0])+'：</strong>'+esc(point[1]):esc(point))+'</li>').join('')+'</ul>';
 if(s.steps)result+='<ol class="workflow-steps">'+s.steps.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ol>';
 if(s.table)result+='<div class="case-table-wrap" tabindex="0" role="region" aria-label="'+esc(s.heading)+'，可横向滚动"><table class="case-table"><thead><tr>'+s.table.headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+s.table.rows.map(r=>'<tr>'+r.map((v,i)=>i===0?'<th scope="row">'+esc(v)+'</th>':'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 if(s.journeys)result+='<div class="journey-board">'+s.journeys.map(j=>'<article class="journey-row"><div class="journey-phase"><span>'+esc(j.phase)+'</span><small>'+esc(j.id)+'</small></div><div class="journey-body"><h4>'+esc(j.title)+'</h4><div class="journey-rail" tabindex="0" role="region" aria-label="'+esc(j.title)+'，横向浏览完整流程">'+j.steps.map((st,i)=>'<div class="journey-step"><p><span>'+String(i+1).padStart(2,'0')+'</span>'+esc(st.title)+'</p><button class="journey-frame" data-expand-src="'+esc(st.image)+'" data-expand-caption="'+esc(j.id+' / '+st.title)+'" aria-label="放大'+esc(j.id+' '+st.title)+'原型截图"><img src="'+esc(st.image)+'" alt="'+esc(j.title+'：'+st.title)+'" loading="lazy"></button><small>'+esc(st.text)+'</small></div>').join('')+'</div></div></article>').join('')+'</div>';
 if(s.patents)result+='<ol class="patent-archive">'+s.patents.map(p=>'<li><a href="'+esc(p.href)+'" target="_blank" rel="noopener"><span class="patent-code">'+esc(p.number)+'</span><span class="patent-title">'+esc(p.title)+'</span><span class="archive-arrow" aria-hidden="true">↗</span></a></li>').join('')+'</ol>';
 if(s.publications)result+='<div class="publication-archive">'+s.publications.map(p=>'<article class="publication-entry"><div class="publication-topline"><span>'+esc(p.venue)+'</span><a href="'+esc(p.href)+'" target="_blank" rel="noopener">出版页 ↗</a></div><h4>'+esc(p.name)+'</h4><p class="publication-title">'+esc(p.title)+'</p><p class="publication-authors">'+esc(p.authors)+'</p><div class="publication-topics">'+p.topics.map(t=>'<span>'+esc(t)+'</span>').join('')+'</div><p class="publication-doi">DOI: '+esc(p.href.split('/doi/')[1])+'</p></article>').join('')+'</div>';
 if(s.related)result+='<div class="related-collection">'+s.related.map(id=>{const p=projectById(id);return p?'<button data-related-project="'+p.id+'"><span>'+esc(p.title)+'</span><span aria-hidden="true">↗</span></button>':'';}).join('')+'</div>';
 if(s.cards)result+='<div class="case-card-grid">'+s.cards.map(c=>'<article class="case-small-card">'+(c.image?'<img src="'+esc(c.image)+'" alt="'+esc(c.title)+'" loading="lazy">':'')+'<h4>'+esc(c.title)+'</h4><p>'+esc(c.text)+'</p>'+(c.href?'<a href="'+esc(c.href)+'" target="_blank" rel="noopener">产品资料 ↗</a>':'')+'</article>').join('')+'</div>';
 return result+'</section>';
}
function displayProject(p,scroll=true){
 current=p;selected=p.id;save();
 $('#dialogCategory').textContent=(categories.find(c=>c.id===p.category)?.name||'作品')+' / '+p.organization;
 content.innerHTML='<div class="detail-hero"><div><p class="detail-overline">'+esc(p.english)+'</p><h2 id="projectTitle">'+esc(p.title)+'</h2><p class="detail-subtitle">'+esc(p.subtitle)+'</p><p class="detail-lead">'+esc(p.lead)+'</p><div class="detail-facts">'+p.facts.map(f=>'<span>'+esc(f)+'</span>').join('')+'</div></div><div class="detail-cover" style="--cover:'+p.color+';--cover-ink:'+p.ink+';color:'+p.ink+'" aria-hidden="true">'+cover(p)+'</div></div><dl class="detail-metadata"><div><dt>时间 / 阶段</dt><dd>'+esc(p.period)+'</dd></div><div><dt>我的角色</dt><dd>'+esc(p.role)+'</dd></div><div><dt>项目状态</dt><dd>'+esc(p.status)+'</dd></div></dl>'+(p.links.length?'<nav class="resource-links" aria-label="项目演示与资料">'+linksMarkup(p)+'</nav>':'')+(p.notice?'<p class="prototype-note">'+esc(p.notice)+'</p>':'')+p.sections.map(sectionMarkup).join('')+(p.gallery.length?'<section class="case-section"><h3>画面与设计细节</h3><p>点击图片，可查看完整画面。</p><div class="gallery-grid">'+p.gallery.map((im,i)=>'<figure class="gallery-figure"><button data-image="'+i+'" aria-label="放大：'+esc(im.caption)+'"><img src="'+esc(im.src)+'" alt="'+esc(im.caption)+'" loading="lazy"></button><figcaption>'+esc(im.caption)+'</figcaption></figure>').join('')+'</div></section>':'')+(p.videos?.length?'<section class="case-section"><h3>视频记录</h3>'+p.videos.map(v=>'<figure class="case-video"><video controls playsinline preload="metadata" src="'+esc(v.src)+'" poster="'+esc(v.poster)+'" aria-label="'+esc(v.title)+'"></video><figcaption>'+esc(v.title)+' · 本地视频</figcaption></figure>').join('')+'</section>':'')+'<footer class="case-end"><span>'+esc(p.code)+'</span><span>YATING YUE / SELECTED WORKS</span></footer>';
 imageList=p.gallery;
 if(scroll)content.scrollTop=0;
 updateNavigation();
 document.querySelectorAll('[data-project]').forEach(b=>b.classList.toggle('is-selected',b.dataset.project===p.id));
}
function updateNavigation(){const list=filtered();const index=list.findIndex(p=>p.id===current?.id);$('#previousProject').disabled=index<=0;$('#nextProject').disabled=index===-1||index>=list.length-1;}
function setProjectHash(id,push){const url=location.pathname+location.search+'#project='+encodeURIComponent(id);history[push?'pushState':'replaceState']({project:id},'',url);}
function openProject(id,trigger,push=true){
 const p=projectById(id);if(!p)return;
 previousFocus=trigger||document.activeElement;
 if(trigger)trigger.classList.add('opening');
 const show=()=>{displayProject(p);if(!dialog.open)dialog.showModal();content.scrollTo({top:0,behavior:'instant'});$('#closeProject').focus({preventScroll:true});requestAnimationFrame(()=>content.scrollTo({top:0,behavior:'instant'}));if(push)setProjectHash(id,true);trigger?.classList.remove('opening');};
 if(trigger&&!reduced.matches)setTimeout(show,155);else show();
}
function closeProject(clearHash=true){
 if(imageDialog.open)imageDialog.close();
 content.querySelectorAll('video').forEach(v=>v.pause());
 if(dialog.open)dialog.close();
 if(clearHash&&location.hash.startsWith('#project='))history.replaceState(null,'',location.pathname+location.search);
 const target=document.querySelector('[data-project="'+selected+'"]')||previousFocus;
 if(target?.isConnected)target.focus({preventScroll:true});
}
function navigateProject(direction){if(!current)return;const list=filtered(),index=list.findIndex(p=>p.id===current.id),next=list[index+direction];if(next){content.querySelectorAll('video').forEach(v=>v.pause());displayProject(next);setProjectHash(next.id,false);$('#closeProject').focus({preventScroll:true});}}
function openImage(index){imageIndex=index;const im=imageList[index];if(!im)return;$('#fullImage').src=im.src;$('#fullImage').alt=im.caption;$('#imageCaption').textContent=im.caption+' · '+(index+1)+' / '+imageList.length;if(!imageDialog.open)imageDialog.showModal();$('#closeImage').focus({preventScroll:true});}
$('#categoryFilters').addEventListener('click',e=>{const b=e.target.closest('[data-category]');if(!b)return;category=b.dataset.category;render();document.querySelector('[data-category="'+category+'"]').focus({preventScroll:true});});
document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{if(mode===b.dataset.view)return;mode=b.dataset.view;render();b.focus({preventScroll:true});}));
$('#shelves').addEventListener('click',e=>{const b=e.target.closest('[data-project]');if(b)openProject(b.dataset.project,b);});
content.addEventListener('click',e=>{const b=e.target.closest('[data-image]');if(b){imageList=current.gallery;lastImageTrigger=b;openImage(Number(b.dataset.image));}const frame=e.target.closest('[data-expand-src]');if(frame){imageList=current.sections.flatMap(s=>(s.journeys||[]).flatMap(j=>j.steps.map(st=>({src:st.image,caption:j.id+' / '+st.title}))));lastImageTrigger=frame;openImage(imageList.findIndex(im=>im.src===frame.dataset.expandSrc));}const related=e.target.closest('[data-related-project]');if(related)openProject(related.dataset.relatedProject,null);});
$('#closeProject').addEventListener('click',()=>closeProject());
$('#previousProject').addEventListener('click',()=>navigateProject(-1));$('#nextProject').addEventListener('click',()=>navigateProject(1));
dialog.addEventListener('cancel',e=>{e.preventDefault();closeProject();});
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeProject();}});
$('#closeImage').addEventListener('click',()=>imageDialog.close());
imageDialog.addEventListener('close',()=>{if(lastImageTrigger?.isConnected)lastImageTrigger.focus({preventScroll:true});});
$('#aboutButton').addEventListener('click',()=>about.showModal());$('#closeAbout').addEventListener('click',()=>about.close());
$('#researchButton').addEventListener('click',()=>{category='research';render();$('#cabinet').scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'start'});$('#shelves [data-project]')?.focus({preventScroll:true});});
document.addEventListener('keydown',e=>{if(imageDialog.open){if(e.key==='ArrowRight'&&imageIndex<imageList.length-1){e.preventDefault();openImage(imageIndex+1);}if(e.key==='ArrowLeft'&&imageIndex>0){e.preventDefault();openImage(imageIndex-1);}return;}if(dialog.open&&!/INPUT|TEXTAREA/.test(e.target.tagName)){if(e.key==='ArrowRight'){e.preventDefault();navigateProject(1);}if(e.key==='ArrowLeft'){e.preventDefault();navigateProject(-1);}}});
function readRoute(){if(location.hash.startsWith('#project=')){const id=decodeURIComponent(location.hash.slice(9));if(projectById(id))openProject(id,null,false);}else if(dialog.open)closeProject(false);}
window.addEventListener('popstate',readRoute);window.addEventListener('hashchange',readRoute);narrow.addEventListener('change',()=>render());
render();readRoute();
})();
