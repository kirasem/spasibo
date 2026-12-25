(function () {
  var $ = function (id) { return document.getElementById(id); };
  var MAX = 90, SIDE = 480, PHOTO_LIMIT = 44000; // в ячейку таблицы помещается 50 000 знаков
  var photo = '', sending = false;

  function device() {
    try {
      var id = localStorage.getItem('stb_device');
      if (!id) localStorage.setItem('stb_device', id = Math.random().toString(36).slice(2) + Date.now().toString(36));
      return id;
    } catch (e) { return ''; }
  }

  function left() {
    $('left').textContent = 'Осталось знаков: ' + (MAX - $('text').value.length);
  }
  // Овал сверху сразу показывает, как благодарность будет выглядеть на экране.
  function draw() {
    var t = $('text').value.trim(), size = 23, said = $('said'), words = $('words');
    said.textContent = t || 'Благодарю Бога за…';
    said.className = t ? '' : 'empty';
    $('who').textContent = $('name').value.trim();
    $('who').hidden = !$('name').value.trim();
    do {
      said.style.fontSize = size + 'px';
      size -= 0.5;
    } while (size > 9 && (words.scrollHeight > words.clientHeight + 1 || said.scrollWidth > said.clientWidth + 1));
  }
  function error(text) {
    $('error').textContent = text || '';
    $('error').hidden = !text;
  }
  function setPhoto(data) {
    photo = data;
    $('preview').hidden = !data;
    if (data) $('preview').src = data; else $('preview').removeAttribute('src');
    $('drop').hidden = !data;
    $('shoot-label').textContent = data ? 'Переснять' : 'Сделать селфи';
  }

  // Снимок с телефона весит 3–8 МБ. Обрезаем до квадрата и сжимаем до отправки.
  function shrink(file) {
    return new Promise(function (ok, fail) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onerror = function () { URL.revokeObjectURL(url); fail(); };
      img.onload = function () {
        var s = Math.min(img.naturalWidth, img.naturalHeight), side = Math.min(s, SIDE), quality = 0.84;
        var c = document.createElement('canvas'), data;
        // У вертикального кадра лицо обычно выше середины.
        var tall = img.naturalHeight > img.naturalWidth;
        do {
          c.width = c.height = Math.round(side);
          c.getContext('2d').drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) * (tall ? 0.4 : 0.5), s, s, 0, 0, c.width, c.height);
          data = c.toDataURL('image/jpeg', quality);
          if (quality > 0.6) quality -= 0.08; else side *= 0.85;
        } while (data.length > PHOTO_LIMIT && side > 120);
        URL.revokeObjectURL(url);
        data.indexOf('data:image/jpeg') === 0 && data.length <= PHOTO_LIMIT ? ok(data) : fail();
      };
      img.src = url;
    });
  }
  function picked(e) {
    var file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    error('');
    shrink(file).then(setPhoto, function () {
      error('Это фото не открылось. Попробуйте сделать снимок ещё раз.');
    });
  }
  $('camera').onchange = picked;
  $('gallery').onchange = picked;
  $('drop').onclick = function () { setPhoto(''); };
  $('text').oninput = function () { left(); draw(); error(''); };
  $('name').oninput = draw;
  window.addEventListener('resize', draw);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);

  $('form').onsubmit = function (e) {
    e.preventDefault();
    if (sending) return;
    if ($('text').value.trim().length < 3) {
      error('Напишите, за что вы благодарите Бога.');
      $('text').focus();
      return;
    }
    if (!STB.server) {
      error('Сайт ещё не подключён к таблице, отправить сообщение пока нельзя.');
      return;
    }
    sending = true;
    error('');
    $('send').disabled = true;
    $('send').textContent = 'Отправляем…';
    // Тело уходит как простой текст: на JSON Google отвечает отказом браузеру.
    fetch(STB.server, {
      method: 'POST',
      body: JSON.stringify({ do: 'send', text: $('text').value, name: $('name').value, website: $('website').value, photo: photo, device: device() })
    })
      .then(function (r) { return r.json(); })
      .then(function (r) {
        if (!r.ok) throw { shown: r.error };
        $('done-text').textContent = r.status === 'approved'
          ? 'Ваша благодарность появится на экране через несколько секунд.'
          : 'Ваша благодарность появится на экране, как только её проверят.';
        $('form').hidden = true;
        $('done').hidden = false;
        $('done').focus();
        window.scrollTo(0, 0);
        document.body.className = 'sent';
      })
      .catch(function (e) {
        error(e && e.shown ? e.shown : 'Нет связи. Текст сохранился, попробуйте отправить ещё раз.');
      })
      .then(function () {
        sending = false;
        $('send').disabled = false;
        $('send').textContent = 'Отправить на экран';
      });
  };
  $('again').onclick = function () {
    document.body.className = '';
    $('text').value = '';
    setPhoto('');
    left();
    draw();
    $('done').hidden = true;
    $('form').hidden = false;
    $('text').focus();
  };
  left();
  draw();
})();
