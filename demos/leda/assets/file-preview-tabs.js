(function () {
  'use strict';

  var tabs = [];
  var activeKey = null;

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
    });
  }

  function labelOf(tab) {
    return typeof tab.label === 'function' ? tab.label() : tab.label;
  }

  function markup() {
    return tabs.map(function (tab) {
      var selected = tab.key === activeKey;
      var key = escapeHtml(tab.key);
      var name = escapeHtml(labelOf(tab));
      return '<div class="file-preview-tab' + (selected ? ' is-active' : '') + '" role="presentation">' +
        '<button class="file-preview-tab__select" type="button" role="tab" data-preview-tab="' + key + '"' +
        ' aria-selected="' + selected + '" tabindex="' + (selected ? '0' : '-1') + '" title="' + name + '">' +
        '<span>' + name + '</span></button>' +
        '<button class="file-preview-tab__close" type="button" data-preview-tab-close="' + key + '"' +
        ' aria-label="关闭 ' + name + '" title="关闭 ' + name + '">' +
        '<img src="./assets/icons/basic-close-16.svg" width="12" height="12" alt=""></button></div>';
    }).join('');
  }

  function refresh() {
    document.querySelectorAll('[data-file-preview-tabs]').forEach(function (rail) {
      rail.innerHTML = markup();
      var selected = rail.querySelector('[aria-selected="true"]');
      if (selected) {
        if (selected.offsetLeft < rail.scrollLeft) rail.scrollLeft = selected.offsetLeft;
        else if (selected.offsetLeft + selected.offsetWidth > rail.scrollLeft + rail.clientWidth) {
          rail.scrollLeft = selected.offsetLeft + selected.offsetWidth - rail.clientWidth;
        }
      }
    });
  }

  function open(tab) {
    var existing = tabs.filter(function (item) { return item.key === tab.key; })[0];
    if (existing) {
      existing.label = tab.label;
      existing.activate = tab.activate;
      existing.close = tab.close;
    } else tabs.push(tab);
    activeKey = tab.key;
    refresh();
  }

  function activate(key) {
    var tab = tabs.filter(function (item) { return item.key === key; })[0];
    if (!tab) return;
    activeKey = key;
    tab.activate();
    refresh();
  }

  function close(key) {
    var index = tabs.findIndex(function (tab) { return tab.key === key; });
    if (index < 0) return;
    var removed = tabs.splice(index, 1)[0];
    if (activeKey === key) {
      if (tabs.length) {
        activate(tabs[Math.min(index, tabs.length - 1)].key);
        var selected = document.querySelector('[data-file-preview-tabs] [aria-selected="true"]');
        if (selected) selected.focus();
      }
      else {
        activeKey = null;
        removed.close();
      }
    } else refresh();
  }

  function closeAll() {
    var current = tabs.filter(function (tab) { return tab.key === activeKey; })[0];
    tabs = [];
    activeKey = null;
    if (current) current.close();
  }

  document.addEventListener('click', function (event) {
    var closeButton = event.target.closest('[data-preview-tab-close]');
    if (closeButton) {
      event.preventDefault();
      close(closeButton.getAttribute('data-preview-tab-close'));
      return;
    }
    var selectButton = event.target.closest('[data-preview-tab]');
    if (selectButton) {
      event.preventDefault();
      activate(selectButton.getAttribute('data-preview-tab'));
    }
  });

  document.addEventListener('keydown', function (event) {
    var button = event.target.closest('[data-preview-tab]');
    if (!button || !/^(ArrowLeft|ArrowRight|Home|End)$/.test(event.key)) return;
    var index = tabs.findIndex(function (tab) { return tab.key === button.getAttribute('data-preview-tab'); });
    if (index < 0) return;
    event.preventDefault();
    var next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 :
      (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    activate(tabs[next].key);
    var selected = document.querySelector('[data-file-preview-tabs] [aria-selected="true"]');
    if (selected) selected.focus();
  });

  window.FilePreviewTabs = {
    open: open,
    activate: activate,
    close: close,
    closeAll: closeAll,
    markup: markup,
    refresh: refresh,
    activeKey: function () { return activeKey; }
  };
})();
