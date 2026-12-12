(function(){
  'use strict';
  var records=[], owners=new WeakMap();
  function running(owner){return Array.isArray(owner)?owner.some(function(s){return s.state==='running';}):owner.stage==='running';}
  function sample(r){var now=Date.now(),active=(!r.steps||r.owner.steps===r.steps)&&running(r.owner);if(r.active)r.elapsed+=now-r.last;r.last=now;r.active=active;if(active)r.known=true;}
  function label(r){if(!r.known)return '—';var seconds=Math.floor(r.elapsed/1000);return seconds<60?seconds+' 秒':Math.floor(seconds/60)+' 分 '+seconds%60+' 秒';}
  window.LeBuddyExecution={time:function(owner){
    var key=Array.isArray(owner)?owner:owner.steps||owner,r=owners.get(key);
    if(!r){r={id:records.length,owner:owner,steps:Array.isArray(owner)?null:owner.steps,elapsed:0,last:Date.now(),active:false,known:false};owners.set(key,r);records.push(r);}
    sample(r);
    return '<span class="execution-duration" data-execution-clock="'+r.id+'" title="'+(r.known?'本次执行耗时，不含暂停等待':'未记录历史耗时')+'">'+label(r)+'</span>';
  }};
  setInterval(function(){
    records.forEach(sample);
    document.querySelectorAll('[data-execution-clock]').forEach(function(el){var r=records[Number(el.dataset.executionClock)];if(r){el.textContent=label(r);el.title=r.known?'本次执行耗时，不含暂停等待':'未记录历史耗时';}});
  },1000);
})();
