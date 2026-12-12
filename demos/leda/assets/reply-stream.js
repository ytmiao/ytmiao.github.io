(function () {
  'use strict';
  var mounts=new WeakMap(),seen=new Map();
  var resultSelector='.tv-prose,.change-recommendation-card,.change-people,.change-recommendation > details,.change-timeline,.change-decision,.tv-gen,.tv-meeting,.tv-msg__footer';
  function textParts(element){
    var walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT),parts=[],node;
    while((node=walker.nextNode())){
      if(!node.textContent.trim()||node.parentElement.closest('button,summary,details:not([open]),script,style,[data-reply-stream-skip]'))continue;
      parts.push({node:node,text:node.textContent,chars:Array.from(node.textContent)});
    }
    return parts;
  }
  function latestReply(container){
    var replies=container.querySelectorAll('.tv-msg--ai');
    return replies[replies.length-1]||null;
  }
  function finish(state){
    var job=state.job;if(!job)return;
    clearTimeout(job.timer);
    job.groups.forEach(function(group){
      group.element.classList.remove('reply-stream-pending','reply-stream-current');
      group.parts.forEach(function(part){part.node.textContent=part.text;});
    });
    job.reply.removeAttribute('data-reply-streaming');job.reply.removeAttribute('aria-busy');state.job=null;
  }
  function scan(container,state){
    if(!container.isConnected)return;
    var reply=latestReply(container);
    if(state.job){if(state.job.reply===reply&&reply.isConnected)return;finish(state);}
    if(!reply||reply.matches('[data-reply-stream-skip]')||reply.querySelector('.change-progress'))return;
    var elements=Array.from(reply.querySelectorAll(resultSelector)).filter(function(element){
      return element.textContent.trim()&&!element.parentElement.closest(resultSelector);
    });
    if(!elements.length)return;
    var cache=seen.get(state.key)||new Set();seen.set(state.key,cache);
    var messageId=(reply.getAttribute('data-od-id')||'result').replace(/^pv-/,'');
    elements=elements.filter(function(element,index){
      var signature=JSON.stringify([messageId,index,element.textContent]);
      if(cache.has(signature))return false;cache.add(signature);return true;
    });
    if(!elements.length)return;
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    var groups=elements.map(function(element){
      var prose=element.matches('.tv-prose')&&!element.querySelector('table,pre,input,textarea');
      return {element:element,parts:prose?textParts(element):[],length:0};
    });
    var total=0;
    groups.forEach(function(group){group.length=group.parts.reduce(function(sum,part){return sum+part.chars.length;},0);total+=group.length;});
    var speed=Math.max(45,total/4.5),job={reply:reply,groups:groups,timer:null,index:0,started:0};
    state.job=job;reply.setAttribute('data-reply-streaming','true');reply.setAttribute('aria-busy','true');
    groups.forEach(function(group){group.element.classList.add('reply-stream-pending');group.parts.forEach(function(part){part.node.textContent='';});});
    function tick(){
      if(state.job!==job)return;
      if(!reply.isConnected||container.hidden){finish(state);return;}
      var group=groups[job.index];
      if(!group){finish(state);scan(container,state);return;}
      var main=reply.hasAttribute('data-stream-follow')&&reply.closest('.tv__main');
      var follow=main&&main.scrollHeight-main.scrollTop-main.clientHeight<96;
      if(!job.started){
        group.element.classList.remove('reply-stream-pending');group.element.classList.add('reply-stream-reveal');
        job.started=performance.now();
        if(group.length)group.element.classList.add('reply-stream-current');
      }
      var count=Math.min(group.length,Math.floor((performance.now()-job.started)/1000*speed)),remaining=count;
      group.parts.forEach(function(part){var take=Math.min(remaining,part.chars.length);part.node.textContent=part.chars.slice(0,take).join('');remaining-=take;});
      if(follow)main.scrollTop=main.scrollHeight;
      if(group.length?count>=group.length:performance.now()-job.started>=180){
        group.element.classList.remove('reply-stream-current');job.index++;job.started=0;
      }
      job.timer=setTimeout(tick,30);
    }
    tick();
  }
  function mount(container,key){
    if(!container)return;
    var state=mounts.get(container);
    if(!state){
      state={key:key,job:null,queued:false,observer:null};mounts.set(container,state);
      state.observer=new MutationObserver(function(){
        if(state.queued)return;state.queued=true;
        requestAnimationFrame(function(){state.queued=false;scan(container,state);});
      });
      state.observer.observe(container,{childList:true,subtree:true});
    }
    if(state.key!==key){finish(state);state.key=key;}
    scan(container,state);
  }
  window.ReplyStream={mount:mount,stop:function(container){var state=mounts.get(container);if(state){state.observer.disconnect();finish(state);mounts.delete(container);}},reset:function(key){seen.delete(key);}};
})();
