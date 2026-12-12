(function(root){
'use strict';
const esc=ReportComponents.esc;
const ink=hex=>'#'+hex.slice(1).match(/../g).map(c=>Math.round(parseInt(c,16)*.6).toString(16).padStart(2,'0')).join('');
const tint=(hex,white)=>'#'+hex.slice(1).match(/../g).map(c=>Math.round(parseInt(c,16)*(1-white)+255*white).toString(16).padStart(2,'0')).join('');
// Squarified layout: sibling area is proportional to the same additive measure.
function layout(items,x,y,w,h){
 const total=items.reduce((n,r)=>n+r.sizeMB,0),pending=items.map(r=>({...r,area:r.sizeMB/total*w*h})).sort((a,b)=>b.area-a.area);let row=[],out=[];
 const worst=(a,side)=>{if(!a.length)return Infinity;const sum=a.reduce((n,r)=>n+r.area,0);return Math.max(side*side*a[0].area/(sum*sum),sum*sum/(side*side*a.at(-1).area));};
 function place(){const sum=row.reduce((n,r)=>n+r.area,0);if(w>=h){const width=sum/h;let top=y;for(const r of row){const height=r.area/width;out.push({...r,x,y:top,w:width,h:height});top+=height;}x+=width;w=Math.max(0,w-width);}else{const height=sum/w;let left=x;for(const r of row){const width=r.area/height;out.push({...r,x:left,y,w:width,h:height});left+=width;}y+=height;h=Math.max(0,h-height);}row=[];}
 while(pending.length){const candidate=pending[0],side=Math.min(w,h);if(!row.length||worst([...row,candidate],side)<=worst(row,side)){row.push(pending.shift());}else place();}if(row.length)place();return out;
}
function render(host){
 const rows=IntelligentUIConfig.capabilityScenario.data.rows,nodes=new Map(),palette=IntelligentUIConfig.visualizationPolicy.presentation.palette.categorical;
 const rootNode={id:'root',title:'全部文件',children:[],sizeMB:0,path:[]};nodes.set('root',rootNode);
 rows.forEach(r=>{let parent=rootNode;r.path.forEach((part,i)=>{const path=r.path.slice(0,i+1),id=path.join('/');if(!nodes.has(id)){const node={id,title:part,parent:parent.id,path,children:[],sizeMB:0};nodes.set(id,node);parent.children.push(node);}parent=nodes.get(id);});const file={...r,parent:parent.id,children:null};parent.children.push(file);nodes.set(file.id,file);});
 const sum=node=>{if(node.children)node.sizeMB=Math.round(node.children.reduce((n,c)=>n+sum(c),0)*100)/100;return node.sizeMB;};sum(rootNode);
 let directory='root',view='chart',renderVersion=0;
 const number=n=>Number(n.toFixed(2)).toLocaleString('en-US'),percent=(n,total)=>n/total*100<.1?'<0.1':(n/total*100).toFixed(1).replace(/\.0$/,'');
 const descendants=node=>node.children?node.children.flatMap(descendants):[node];
 function update(focusId){
  const current=nodes.get(directory),narrow=matchMedia('(max-width:600px)').matches,W=narrow?340:900,H=narrow?360:390,scope=descendants(current);let hiddenLabels=0,clipIndex=0;renderVersion++;
  function draw(list,bounds,depth,colorIndex){return layout(list,...bounds).map((r,i)=>{const group=Boolean(r.children),index=depth===0?(r.path?.length?rootNode.children.findIndex(n=>n.title===r.path[0]):i):colorIndex,color=palette[(index+palette.length)%palette.length],pad=10,titleHeight=group?32:0,clip='tree-clip-'+renderVersion+'-'+clipIndex++,canLabel=r.w>=56&&r.h>=30,canDetail=r.w>=96&&r.h>=(group?48:54),maxChars=Math.max(1,Math.floor((r.w-pad*2)/(narrow?12:13))),fullLabel=r.title+(group&&r.w>180?' · '+number(r.sizeMB)+' MB':''),label=[...fullLabel].length>maxChars?[...fullLabel].slice(0,Math.max(1,maxChars-1)).join('')+'…':fullLabel;
   if(!canLabel)hiddenLabels++;
   const attr='data-tree-'+(group?'directory':'file')+'="'+esc(r.id)+'"',description=r.title+' · '+number(r.sizeMB)+' MB · '+percent(r.sizeMB,current.sizeMB)+'% 当前目录 · '+(group?descendants(r).length+' 份文件，点击下钻':'点击打开文件');
   const body='<g role="button" tabindex="0" '+attr+' data-tree-info="'+esc(description)+'" aria-label="'+esc(description)+'"><title>'+esc(description)+'</title><rect class="tree-tile '+(group?'is-directory':'is-file')+'" x="'+r.x+'" y="'+r.y+'" width="'+r.w+'" height="'+r.h+'" data-size="'+r.sizeMB+'" data-depth="'+depth+'" rx="'+Math.min(group?8:5,r.w/4,r.h/4)+'" fill="'+(group?tint(color,.94):tint(color,[.62,.72,.8,.67][i%4]))+'"/><clipPath id="'+clip+'"><rect x="'+(r.x+4)+'" y="'+(r.y+3)+'" width="'+Math.max(0,r.w-8)+'" height="'+Math.max(0,(group?titleHeight:r.h)-6)+'"/></clipPath><g clip-path="url(#'+clip+')">'+(canLabel?'<text x="'+(r.x+pad)+'" y="'+(r.y+21)+'"'+(group?' class="tree-directory-label" style="fill:'+ink(color)+'"':'')+'>'+esc(label)+(group&&r.w>160?'  ›':'')+'</text>':'')+(!group&&canDetail?'<text class="tree-value" x="'+(r.x+pad)+'" y="'+(r.y+41)+'">'+number(r.sizeMB)+' MB · '+percent(r.sizeMB,current.sizeMB)+'%</text>':'')+'</g></g>';
   // Reveal nested files wherever space allows; compact branches remain drillable.
   const inner=group&&depth<2&&r.w>90&&r.h>75?draw(r.children,[r.x+6,r.y+titleHeight,r.w-12,r.h-titleHeight-6],depth+1,index):'';
   return '<g class="tree-branch">'+body+inner+'</g>';
  }).join('');}
  const chart=draw(current.children,[0,0,W,H],0,0),ancestors=[rootNode,...current.path.map((_,i)=>nodes.get(current.path.slice(0,i+1).join('/')))];
  host.innerHTML='<div class="generated-tree-head"><div><b>项目文件空间分布</b><small>'+number(current.sizeMB)+' MB · '+scope.length+' 份文件 · 面积表示大小</small></div><div class="ae-view-switch" role="group" aria-label="树图展示方式">'+[['chart','树图'],['table','数值']].map(([id,name])=>'<button type="button" data-tree-view="'+id+'" aria-pressed="'+(view===id)+'">'+name+'</button>').join('')+'</div></div><div class="generated-tree-path" aria-label="目录路径">'+(directory!=='root'?'<button type="button" data-tree-back="'+esc(current.parent)+'" aria-label="返回上一级">‹ 返回</button>':'')+ancestors.map((n,i)=>(i?'<span aria-hidden="true">/</span>':'')+'<button type="button" data-tree-root="'+esc(n.id)+'" '+(n.id===directory?'disabled aria-current="location"':'')+'>'+esc(n.title)+'</button>').join('')+'</div>'+(view==='chart'?'<svg class="generated-treemap" viewBox="0 0 '+W+' '+H+'" role="group" aria-label="'+esc(current.title)+'体积分布">'+chart+'</svg><div class="generated-tree-legend">'+current.children.map(r=>'<span><i style="background:'+palette[Math.max(0,rootNode.children.findIndex(n=>n.title===r.path[0]))%palette.length]+'"></i>'+esc(r.title)+' <b>'+number(r.sizeMB)+' MB</b></span>').join('')+'</div><p class="generated-tree-hint">'+(hiddenLabels?'小面积节点省略文字，悬停或键盘聚焦查看完整信息；也可切换数值。':'点击目录下钻，点击文件打开详情；占比按当前目录计算。')+'</p><div class="generated-tree-inspector" role="status" aria-live="polite">点击目录标题逐层查看；悬停或聚焦节点，查看完整信息。</div>':ReportComponents.render('DataTable',{heads:['文件','目录','体积','占当前目录'],rows:scope.map(r=>['<button type="button" class="data-event-link" data-tree-file="'+r.id+'">'+esc(r.title)+'</button>',esc(r.directory),r.size,percent(r.sizeMB,current.sizeMB)+'%'])}));
  if(focusId)host.querySelector('[data-tree-directory="'+CSS.escape(focusId)+'"], [data-tree-root="'+CSS.escape(focusId)+'"]:not(:disabled), [data-tree-view="'+view+'"]')?.focus({preventScroll:true});
 }
 function inspect(target){const node=target.closest('[data-tree-info]'),info=host.querySelector('.generated-tree-inspector');if(node&&info)info.textContent=node.dataset.treeInfo;}
 host.addEventListener('pointerover',e=>inspect(e.target));host.addEventListener('focusin',e=>inspect(e.target));
 host.addEventListener('click',e=>{const d=e.target.closest('[data-tree-directory]'),f=e.target.closest('[data-tree-file]'),v=e.target.closest('[data-tree-view]'),back=e.target.closest('[data-tree-back]'),crumb=e.target.closest('[data-tree-root]');if(d){directory=d.dataset.treeDirectory;update(directory);}else if(f){const row=nodes.get(f.dataset.treeFile),bridge=document.createElement('button');bridge.hidden=true;bridge.dataset.reportNav='文件详情 · '+row.title+'（'+row.version+'）';host.append(bridge);bridge.click();bridge.remove();}else if(v){view=v.dataset.treeView;update(directory);}else if(back||crumb){const previous=directory;directory=back?back.dataset.treeBack:crumb.dataset.treeRoot;update(previous);}});
 host.addEventListener('keydown',e=>{if(e.target.matches('g[role=button]')&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));}});
 let narrowMode=matchMedia('(max-width:600px)').matches;window.addEventListener('resize',()=>{const next=matchMedia('(max-width:600px)').matches;if(next!==narrowMode){narrowMode=next;update();}});
 update();
}
root.ReportGeneratedTree={render,layout};
})(window);
