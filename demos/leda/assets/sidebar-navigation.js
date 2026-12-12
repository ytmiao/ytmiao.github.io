(function () {
  'use strict';
  document.querySelectorAll('.sidebar-section-toggle').forEach(function (button) {
    button.addEventListener('click', function () {
      var panel = document.getElementById(button.getAttribute('aria-controls'));
      panel.hidden = !panel.hidden;
      button.setAttribute('aria-expanded', String(!panel.hidden));
    });
  });

  var trigger = document.getElementById('navMore'), menu = document.getElementById('navMoreMenu');
  function isOpen() { return menu.matches(':popover-open'); }
  function position() {
    var rect = trigger.getBoundingClientRect(), width = menu.offsetWidth;
    menu.style.left = Math.max(8, Math.min(rect.right + 8, window.innerWidth - width - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(rect.top, window.innerHeight - menu.offsetHeight - 8)) + 'px';
  }
  function open(focus) {
    menu.showPopover();position();trigger.setAttribute('aria-expanded','true');
    if(focus)menu.querySelector('[role=menuitem]').focus();
  }
  function close(focus) {
    menu.hidePopover();trigger.setAttribute('aria-expanded','false');
    if(focus)trigger.focus();
  }
  trigger.addEventListener('click',function(){if(isOpen())close(false);else open(false);});
  trigger.addEventListener('keydown',function(e){if(e.key==='ArrowDown'||e.key==='ArrowRight'){e.preventDefault();open(true);}});
  menu.addEventListener('toggle',function(){trigger.setAttribute('aria-expanded',String(isOpen()));});
  menu.addEventListener('click',function(e){if(e.target.closest('[role=menuitem]'))close(false);});
  menu.addEventListener('keydown',function(e){
    var items=Array.from(menu.querySelectorAll('[role=menuitem]')),index=items.indexOf(document.activeElement);
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();items[(index+(e.key==='ArrowDown'?1:items.length-1))%items.length].focus();}
    if(e.key==='Home'||e.key==='End'){e.preventDefault();items[e.key==='Home'?0:items.length-1].focus();}
    if(e.key==='Escape'||e.key==='ArrowLeft'){e.preventDefault();e.stopPropagation();close(true);}
    if(e.key==='Tab')close(false);
  });
  window.addEventListener('resize',function(){if(isOpen())position();});
  document.querySelector('.sidebar__scroll').addEventListener('scroll',function(){if(isOpen())close(false);},{passive:true});
})();
