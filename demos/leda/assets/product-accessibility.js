/* Responsive navigation; existing application routing stays in charge. */
(function () {
  'use strict';
  var sidebar=document.querySelector('.app > .sidebar');
  var topbar=document.querySelector('.topbar');
  if(!sidebar||!topbar)return;
  var button=document.createElement('button');
  button.type='button'; button.className='product-menu-button od-touch';
  button.setAttribute('aria-label','打开主导航');
  sidebar.id=sidebar.id||'product-navigation';
  button.setAttribute('aria-controls',sidebar.id);
  button.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
  topbar.prepend(button);
  var narrow=window.matchMedia('(max-width:768px)');
  var main=document.querySelector('.app > .main'),backdrop=document.createElement('button');backdrop.type='button';backdrop.className='mobile-nav-backdrop';backdrop.setAttribute('aria-label','关闭主导航');backdrop.hidden=true;document.body.appendChild(backdrop);
  function setOpen(open,returnFocus){
    document.body.classList.toggle('product-nav-open',open);
    button.setAttribute('aria-expanded',String(open));
    button.setAttribute('aria-label',open?'关闭主导航':'打开主导航');
    sidebar.inert=narrow.matches&&!open;
    backdrop.hidden=!open;
    if(main)main.inert=narrow.matches&&open;
    if(open){sidebar.setAttribute('role','dialog');sidebar.setAttribute('aria-modal','true');sidebar.setAttribute('aria-label','项目与任务');var first=sidebar.querySelector('button,a');if(first)first.focus();}else{sidebar.removeAttribute('role');sidebar.removeAttribute('aria-modal');}
    if(returnFocus)button.focus();
  }
  button.addEventListener('click',function(){setOpen(!document.body.classList.contains('product-nav-open'));});
  backdrop.addEventListener('click',function(){setOpen(false,true);});
  sidebar.addEventListener('keydown',function(e){if(e.key!=='Tab'||!document.body.classList.contains('product-nav-open'))return;var items=Array.from(sidebar.querySelectorAll('button,a,[tabindex="0"]')).filter(function(n){return n.getClientRects().length&&!n.disabled;});if(!items.length)return;if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items.at(-1).focus();}else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0].focus();}});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&document.body.classList.contains('product-nav-open')&&!document.querySelector('#navMoreMenu:popover-open'))setOpen(false,true);});
  document.addEventListener('click',function(e){if(narrow.matches&&!sidebar.contains(e.target)&&!button.contains(e.target))setOpen(false);});
  sidebar.addEventListener('click',function(e){if(narrow.matches&&e.target.closest('.nav__item:not(#navMore),.project__name,.task__name'))setOpen(false,true);});
  narrow.addEventListener('change',function(){setOpen(false);});
  setOpen(false);
})();
