(function () {
  'use strict';

  var openButton = document.getElementById('globalSearchOpen');
  if (!openButton) return;

  var overlay = document.createElement('div');
  overlay.className = 'global-search';
  overlay.hidden = true;
  overlay.setAttribute('data-od-id', 'global-search');

  var dialog = document.createElement('div');
  dialog.className = 'global-search__dialog';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', '搜索项目或任务');

  var field = document.createElement('div');
  field.className = 'global-search__field';
  var searchIcon = document.createElement('img');
  searchIcon.src = './assets/icons/basic-search-16.svg';
  searchIcon.width = 24;
  searchIcon.height = 24;
  searchIcon.alt = '';

  var input = document.createElement('input');
  input.className = 'global-search__input';
  input.type = 'search';
  input.placeholder = '搜索项目或任务…';
  input.autocomplete = 'off';
  input.setAttribute('aria-label', '搜索项目或任务');

  var closeButton = document.createElement('button');
  closeButton.className = 'global-search__close';
  closeButton.type = 'button';
  closeButton.setAttribute('aria-label', '关闭搜索');
  closeButton.innerHTML = '<img src="./assets/icons/basic-close-16.svg" width="20" height="20" alt="">';

  var results = document.createElement('div');
  results.className = 'global-search__results';
  results.hidden = true;
  results.setAttribute('role', 'listbox');
  results.setAttribute('aria-live', 'polite');

  field.appendChild(searchIcon);
  field.appendChild(input);
  field.appendChild(closeButton);
  dialog.appendChild(field);
  dialog.appendChild(results);
  overlay.appendChild(dialog);
  document.body.appendChild(overlay);

  function renderResults() {
    var query = input.value.trim();
    results.innerHTML = '';
    results.hidden = !query;
    if (!query) return;
    var items = window.leBuddySearchIndex ? window.leBuddySearchIndex(query) : [];
    if (!items.length) {
      var empty = document.createElement('p');
      empty.className = 'global-search__empty';
      empty.textContent = '没有找到相关项目或任务';
      results.appendChild(empty);
      return;
    }
    items.forEach(function (item) {
      var button = document.createElement('button');
      button.className = 'global-search__result';
      button.type = 'button';
      button.setAttribute('role', 'option');
      var type = document.createElement('span');
      type.className = 'global-search__type';
      type.textContent = item.type;
      var copy = document.createElement('span');
      copy.className = 'global-search__copy';
      var title = document.createElement('strong');
      title.textContent = item.title;
      var context = document.createElement('span');
      context.textContent = item.context || '';
      copy.appendChild(title);
      copy.appendChild(context);
      button.appendChild(type);
      button.appendChild(copy);
      button.addEventListener('click', function () {
        closeSearch(false);
        if (window.leBuddyOpenSearchResult) window.leBuddyOpenSearchResult(item.key);
      });
      results.appendChild(button);
    });
  }

  function openSearch() {
    overlay.hidden = false;
    document.body.classList.add('is-search-open');
    input.value = '';
    renderResults();
    requestAnimationFrame(function () { input.focus(); });
  }

  function closeSearch(restoreFocus) {
    overlay.hidden = true;
    document.body.classList.remove('is-search-open');
    if (restoreFocus !== false) openButton.focus();
  }

  openButton.addEventListener('click', openSearch);
  closeButton.addEventListener('click', function () { closeSearch(true); });
  input.addEventListener('input', renderResults);
  overlay.addEventListener('mousedown', function (event) {
    if (event.target === overlay) closeSearch(true);
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !overlay.hidden) {
      event.preventDefault();
      closeSearch(true);
    }
  });
})();
