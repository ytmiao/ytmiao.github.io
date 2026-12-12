(function () {
  'use strict';

  var app = document.querySelector('.app');
  var root = document.documentElement;
  if (!app || !root) return;

  var STORAGE_LEFT = 'lebuddy:layout:sidebar-width';
  var STORAGE_RIGHT = 'lebuddy:layout:dock-width';
  var MIN_LEFT = 224;
  var MAX_LEFT = 420;
  var MIN_RIGHT = 320;
  var MAX_RIGHT = 720;
  var MIN_MAIN = 420;
  var SHELL_PADDING = 16;
  var COLUMN_GAP = 8;

  function reservedWidth() {
    return SHELL_PADDING + COLUMN_GAP * (rightPanel() ? 2 : 1);
  }

  function readStored(key, fallback) {
    try {
      var value = parseInt(localStorage.getItem(key), 10);
      return Number.isFinite(value) ? value : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function storeValue(key, value) {
    try { localStorage.setItem(key, String(Math.round(value))); } catch (_) {}
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  var leftWidth = clamp(readStored(STORAGE_LEFT, 272), MIN_LEFT, MAX_LEFT);
  var rightWidth = clamp(readStored(STORAGE_RIGHT, 480), MIN_RIGHT, MAX_RIGHT);

  function rightPanel() {
    if (app.classList.contains('app-dock-open')) {
      return app.querySelector(':scope > .app-dock-panel');
    }
    if (app.classList.contains('home-panel-open')) {
      return app.querySelector(':scope > #homePanel.hp-panel');
    }
    if (app.classList.contains('st-history-panel-open')) {
      return app.querySelector(':scope > #stHistoryPanel.st-history-panel');
    }
    return null;
  }

  function availableLeftMax() {
    var reserveRight = rightPanel() ? rightWidth : 0;
    return Math.max(MIN_LEFT, Math.min(MAX_LEFT, app.clientWidth - reserveRight - MIN_MAIN - reservedWidth()));
  }

  function availableRightMax() {
    return Math.max(MIN_RIGHT, Math.min(MAX_RIGHT, app.clientWidth - leftWidth - MIN_MAIN - SHELL_PADDING - COLUMN_GAP * 2));
  }

  function applyWidths() {
    if(window.innerWidth<=768)return;
    leftWidth = clamp(leftWidth, MIN_LEFT, availableLeftMax());
    rightWidth = clamp(rightWidth, MIN_RIGHT, availableRightMax());
    root.style.setProperty('--app-sidebar-width', Math.round(leftWidth) + 'px');
    root.style.setProperty('--app-dock-width', Math.round(rightWidth) + 'px');
    root.style.setProperty('--hp-width', Math.round(rightWidth) + 'px');
    leftHandle.setAttribute('aria-valuenow', String(Math.round(leftWidth)));
    rightHandle.setAttribute('aria-valuenow', String(Math.round(rightWidth)));
  }

  function makeHandle(side, label, min, max) {
    var handle = document.createElement('div');
    handle.className = 'app-column-resizer app-column-resizer--' + side;
    handle.setAttribute('role', 'separator');
    handle.setAttribute('tabindex', '0');
    handle.setAttribute('aria-orientation', 'vertical');
    handle.setAttribute('aria-label', label);
    handle.setAttribute('aria-valuemin', String(min));
    handle.setAttribute('aria-valuemax', String(max));
    return handle;
  }

  var leftHandle = makeHandle('left', '调整左侧导航宽度', MIN_LEFT, MAX_LEFT);
  var rightHandle = makeHandle('right', '调整右侧面板宽度', MIN_RIGHT, MAX_RIGHT);
  rightHandle.hidden = true;

  function placeHandles() {
    var sidebar = app.querySelector(':scope > .sidebar');
    var main = app.querySelector(':scope > .main');
    var panel = rightPanel();
    if (sidebar && sidebar.nextElementSibling !== leftHandle) sidebar.after(leftHandle);
    if (panel) {
      rightHandle.hidden = false;
      if (panel.previousElementSibling !== rightHandle) panel.before(rightHandle);
    } else {
      rightHandle.hidden = true;
      if (main && main.nextElementSibling !== rightHandle) main.after(rightHandle);
    }
    applyWidths();
  }

  function bindDrag(handle, side) {
    handle.addEventListener('pointerdown', function (event) {
      if (event.button !== 0 || window.innerWidth <= 1024) return;
      event.preventDefault();
      var startX = event.clientX;
      var startWidth = side === 'left' ? leftWidth : rightWidth;
      handle.classList.add('is-dragging');
      handle.setPointerCapture(event.pointerId);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';

      function move(moveEvent) {
        var delta = moveEvent.clientX - startX;
        if (side === 'left') leftWidth = clamp(startWidth + delta, MIN_LEFT, availableLeftMax());
        else rightWidth = clamp(startWidth - delta, MIN_RIGHT, availableRightMax());
        applyWidths();
      }

      function finish() {
        handle.classList.remove('is-dragging');
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        if (side === 'left') storeValue(STORAGE_LEFT, leftWidth);
        else storeValue(STORAGE_RIGHT, rightWidth);
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', finish);
        handle.removeEventListener('pointercancel', finish);
      }

      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', finish);
      handle.addEventListener('pointercancel', finish);
    });

    handle.addEventListener('keydown', function (event) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      var delta = event.key === 'ArrowRight' ? 16 : -16;
      if (side === 'left') leftWidth = clamp(leftWidth + delta, MIN_LEFT, availableLeftMax());
      else rightWidth = clamp(rightWidth - delta, MIN_RIGHT, availableRightMax());
      applyWidths();
      storeValue(side === 'left' ? STORAGE_LEFT : STORAGE_RIGHT, side === 'left' ? leftWidth : rightWidth);
    });

    handle.addEventListener('dblclick', function () {
      if (side === 'left') leftWidth = 272;
      else rightWidth = 480;
      applyWidths();
      storeValue(side === 'left' ? STORAGE_LEFT : STORAGE_RIGHT, side === 'left' ? leftWidth : rightWidth);
    });
  }

  bindDrag(leftHandle, 'left');
  bindDrag(rightHandle, 'right');
  placeHandles();

  var observer = new MutationObserver(placeHandles);
  observer.observe(app, { childList: true, attributes: true, attributeFilter: ['class'] });
  window.addEventListener('resize', applyWidths);
})();
