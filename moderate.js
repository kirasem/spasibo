(function () {
  var $ = function (id) { return document.getElementById(id); };
  var KEY = location.hash.slice(1), photos = {}, queue = [], loading = false;
  var busy = {}, undoTimer, last = '', tick = 0;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }
  function button(cls, text, run) {
    var b = el('button', cls, text);
    b.onclick = run;
    return b;
  }
  function get(what) {
    return fetch(STB.server + '?do=' + what + '&key=' + encodeURIComponent(KEY) + '&t=' + Date.now()).then(function (r) { return r.json(); });
  }
  // Фото грузим по одному: у таблицы предел на одновременные запросы.
  function showPhoto(img, id) {
    if (photos[id]) img.src = photos[id];
    else {
      queue.push([img, id]);
      setTimeout(nextPhoto, 0); // после того как строка попадёт на страницу
    }
  }
  function nextPhoto() {
    if (loading || !queue.length) return;
    var job = queue.shift();
    if (photos[job[1]]) job[0].src = photos[job[1]];
    if (photos[job[1]] || !document.contains(job[0])) return nextPhoto();
    loading = true;
    get('photo&id=' + job[1]).then(function (r) {
      if (r.photo) job[0].src = photos[job[1]] = r.photo;
    }).catch(function () {}).then(function () { loading = false; nextPhoto(); });
  }
  function row(m, waiting) {
    var li = el('li'), box = el('div', 'msg'), body = el('div');
    if (m.photo) {
      var img = el('img');
      img.alt = 'Фото автора';
      showPhoto(img, m.id);
      box.appendChild(img);
    }
    body.appendChild(el('p', '', m.text));
    if (m.name) body.appendChild(el('p', 'who', m.name));
    box.appendChild(body);
    li.appendChild(box);
    if (waiting) {
      var acts = el('div', 'acts');
      acts.appendChild(button('btn quiet', 'Не показывать', function () { mark(m.id, 'hidden', 'pending', 'Не показываем'); }));
      acts.appendChild(button('btn', 'Показать', function () { mark(m.id, 'approved', 'pending', 'Отправлено на экран'); }));
      li.appendChild(acts);
    } else {
      box.appendChild(button('link', 'Убрать', function () { mark(m.id, 'hidden', 'approved', 'Убрано с экрана'); }));
    }
    return li;
  }
  function fill(list, items, waiting) {
    list.textContent = '';
    items.forEach(function (m) { list.appendChild(row(m, waiting)); });
  }
  function load() {
    var mine = ++tick;
    return get('queue').then(function (r) {
      if (mine !== tick) return;
      if (!r.ok) throw { shown: r.error };
      var n = r.pending.length;
      $('state').textContent = n ? 'Ждут проверки: ' + n : 'Все сообщения проверены. Новые появятся здесь сами.';
      document.title = (n ? '(' + n + ') ' : '') + 'Проверка благодарностей';
      var now = JSON.stringify([r.pending, r.approved]);
      if (now === last) return; // не перерисовываем список под пальцем
      last = now;
      fill($('pending'), r.pending, true);
      fill($('approved'), r.approved, false);
      $('shown-title').hidden = !r.approved.length;
    }).catch(function (e) {
      if (mine === tick) $('state').textContent = e && e.shown ? e.shown : 'Нет связи, пробуем снова…';
    });
  }
  function mark(id, status, before, text) {
    if (busy[id]) return;
    busy[id] = true;
    fetch(STB.server, { method: 'POST', body: JSON.stringify({ do: 'mark', key: KEY, id: id, status: status }) }).then(function (r) { return r.json(); }).then(function (r) {
      if (!r.ok) throw { shown: r.error };
      clearTimeout(undoTimer);
      $('undo').hidden = !before;
      if (before) {
        $('undo-text').textContent = text;
        $('undo-btn').onclick = function () { mark(id, before, '', ''); };
        undoTimer = setTimeout(function () { $('undo').hidden = true; }, 8000);
      }
      return load();
    }).catch(function (e) {
      $('state').textContent = e && e.shown ? e.shown : 'Нет связи. Нажмите ещё раз.';
    }).then(function () { delete busy[id]; });
  }
  if (!STB.server) $('state').textContent = 'Сайт ещё не подключён к таблице.';
  else if (!KEY) $('state').textContent = 'Откройте ссылку для проверки целиком, она лежит в таблице на листе «Настройки».';
  else {
    load();
    setInterval(load, 8000);
  }
})();
