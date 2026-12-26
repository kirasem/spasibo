/* Экран работает часами без присмотра и часто в браузере телевизора, поэтому код без новинок языка. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var card = $('card'), face = $('face'), text = $('text'), name = $('name'), words = $('words');
  var items = [], total = 0, fresh = [], current = null, cursor = -1, loaded = false, timer, switching = false;
  var STORE = 'stb_screen';

  var DEMO = [
    { id: 1, name: 'Марина', text: 'Благодарю Бога за сына: он вернулся домой живым и здоровым.', photo: '' },
    { id: 2, name: 'Андрей', text: 'Спасибо, Господь, за новую работу. Я искал её полгода.', photo: '' },
    { id: 3, name: '', text: 'За то, что я больше не одна.', photo: '' },
    { id: 4, name: 'Семья Орловых', text: 'За дочку, которая родилась в эту среду! За врачей и за молитвы друзей. Бог верен.', photo: '' },
    { id: 5, name: 'Павел', text: 'За маму. За её молитвы.', photo: '' },
    { id: 6, name: 'Ольга', text: 'За исцеление брата после операции.', photo: '' },
    { id: 7, name: 'Илья', text: 'Спасибо за нашу домашнюю группу.', photo: '' },
    { id: 8, name: 'Наталья', text: 'За мир в нашей семье.', photo: '' },
    { id: 9, name: 'Сергей', text: 'Благодарю Бога за прощение и новую жизнь.', photo: '' }
  ];
  var EMPTY = { id: 0, name: '', text: 'За что вы благодарите Бога сегодня? Напишите первым.', photo: '' };

  if (!STB.server) STB.demo = true;

  /* QR-код ведёт на главную страницу сайта */
  STB.form = location.href.split(/[?#]/)[0].replace(/tv(\.html)?$/, '');
  var qr = qrcode(0, 'M');
  qr.addData(STB.form);
  qr.make();
  // Рисуем код каплями: соседние точки сливаются, как жидкость. Уголки — скруглённые рамки.
  $('qr').innerHTML = (function () {
    var n = qr.getModuleCount(), d = '', eyes = '', x, y;
    function eye(x, y) { return (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7); }
    function dark(x, y) { return x >= 0 && y >= 0 && x < n && y < n && !eye(x, y) && qr.isDark(y, x); }
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
      if (!dark(x, y)) continue;
      var u = dark(x, y - 1), v = dark(x, y + 1), l = dark(x - 1, y), g = dark(x + 1, y), q = 0.5;
      var a = u || l ? 0 : q, b = u || g ? 0 : q, c = v || g ? 0 : q, e = v || l ? 0 : q;
      d += 'M' + (x + a) + ' ' + y + 'H' + (x + 1 - b) + (b ? 'a.5 .5 0 0 1 .5 .5' : '') + 'V' + (y + 1 - c) + (c ? 'a.5 .5 0 0 1 -.5 .5' : '') +
        'H' + (x + e) + (e ? 'a.5 .5 0 0 1 -.5 -.5' : '') + 'V' + (y + a) + (a ? 'a.5 .5 0 0 1 .5 -.5' : '') + 'z';
    }
    [[0, 0], [n - 7, 0], [0, n - 7]].forEach(function (p) {
      eyes += '<rect x="' + (p[0] + 0.5) + '" y="' + (p[1] + 0.5) + '" width="6" height="6" rx="1.7" fill="none" stroke="url(#ink)"/>' +
        '<rect x="' + (p[0] + 2) + '" y="' + (p[1] + 2) + '" width="3" height="3" rx="1" fill="url(#ink)"/>';
    });
    return '<svg viewBox="0 0 ' + n + ' ' + n + '"><defs><linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="' + n + '" y2="' + n + '">' +
      '<stop offset="0" stop-color="#1b1f8f"/><stop offset=".55" stop-color="#43108f"/><stop offset="1" stop-color="#7a0a72"/></linearGradient></defs>' +
      '<path fill="url(#ink)" d="' + d + '"/>' + eyes + '</svg>';
  })();

  /* Последние благодарности летают маленькими овалами, остальные светят огоньками. */
  var canvas = $('lights'), ctx = canvas.getContext('2d'), W, H, unit, lights = {}, sprite, cardW, cardH, cardX, cardY;
  var minis = {}, spots = [], oval = $('oval');
  /* Сцена — готовая картинка. Координаты ниже даны в её точках: где дом, дверь и места маленьких овалов. */
  var WIDE = { w: 2112, h: 1080, home: 1056, door: [1027, 817], base: 905, near: 1.04, drop: 918, small: 436,
    spots: [[334, 388], [1774, 384], [446, 497], [1690, 488], [334, 606], [446, 715], [334, 824]] };
  var TALL = { w: 1080, h: 1920, home: 540, door: [507, 1285], base: 1385, near: 1.04, drop: 1392, small: 482,
    spots: [[272, 490], [808, 490], [272, 610], [808, 610], [272, 730], [808, 722], [272, 850]] };
  var scene = $('scene'), plan, cam = null, camFrom, camTo, camStart = 0, camTime = 2000, sparks = [], fontsReady = false;
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function rnd(seed) {
    var x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }
  function size() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
    unit = H > W ? Math.min(W / 62.5, H / 105) : Math.min(W / 100, H / 56.25);
    document.documentElement.style.setProperty('--u', unit + 'px');
    var tall = H > W;
    plan = tall ? TALL : WIDE;
    spots = plan.spots;
    var pic = tall ? 'oval-vert.webp' : 'oval.webp';
    if (oval.getAttribute('src') !== pic) oval.src = pic;
    scene.className = tall ? 'tall' : 'wide';
    scene.style.width = plan.w + 'px';
    scene.style.height = plan.h + 'px';
    cardW = tall ? Math.min(W * 0.9, H * 0.52) : Math.min(W * 0.69, H * 1.23);
    cardH = cardW * (tall ? 400 / 1029 : 400 / 1569);
    cardX = (W - cardW) / 2;
    cardY = H * (tall ? 0.03 : 0.012);
    document.documentElement.style.setProperty('--h', cardH + 'px');
    document.documentElement.style.setProperty('--a', cardW + 'px');
    document.documentElement.style.setProperty('--ax', cardX + 'px');
    document.documentElement.style.setProperty('--ay', cardY + 'px');
    cam = camTo = pose(!current);
    camStart = 0;
    place();
    fit();
  }
  /* Камера чуть приближает здание, когда из дверей вылетает новая благодарность, и отъезжает, пока её читают. */
  function pose(close) {
    var fit = Math.max(H / plan.h, W / plan.w), k = fit * (close ? plan.near : 1);
    var x = W * 0.5 - plan.home * k, y = (close ? plan.drop : plan.base) * H / plan.h - plan.base * k;
    return { k: k, x: Math.min(0, Math.max(W - plan.w * k, x)), y: Math.min(0, Math.max(H - plan.h * k, y)) };
  }
  function place() {
    scene.style.transform = 'translate3d(' + cam.x + 'px,' + cam.y + 'px,0) scale(' + cam.k + ')';
  }
  function moveCam(close, time) {
    camFrom = cam;
    camTo = pose(close);
    camTime = still ? 1 : time;
    camStart = performance.now();
  }
  function stepCam(now) {
    if (!camStart) return;
    var t = Math.max(0, Math.min(1, (now - camStart) / camTime)), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2;
    cam = { k: camFrom.k + (camTo.k - camFrom.k) * e, x: camFrom.x + (camTo.x - camFrom.x) * e, y: camFrom.y + (camTo.y - camFrom.y) * e };
    if (t === 1) camStart = 0;
    place();
  }
  function on(p, c) {
    return { x: c.x + p[0] * c.k, y: c.y + p[1] * c.k };
  }
  function makeSprite() {
    sprite = document.createElement('canvas');
    sprite.width = sprite.height = 96;
    var c = sprite.getContext('2d'), g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.08, 'rgba(255,255,255,.9)');
    g.addColorStop(0.22, 'rgba(255,240,255,.2)');
    g.addColorStop(1, 'rgba(255,240,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 96, 96);
    // Лучики, как у блёстки
    c.fillStyle = 'rgba(255,255,255,.95)';
    c.beginPath();
    c.moveTo(48, 6);
    c.quadraticCurveTo(49.5, 46.5, 90, 48);
    c.quadraticCurveTo(49.5, 49.5, 48, 90);
    c.quadraticCurveTo(46.5, 49.5, 6, 48);
    c.quadraticCurveTo(46.5, 46.5, 48, 6);
    c.fill();
  }
  function light(seed) {
    lights[seed] = {
      x: 0.02 + 0.96 * rnd(seed), y: 0.03 + 0.8 * Math.pow(rnd(seed + 0.37), 1.2),
      r: 0.005 + 0.011 * Math.pow(rnd(seed + 0.71), 3), p: rnd(seed + 0.13) * 6.28
    };
  }
  function isCurrent(m) {
    return current && current.id === m.id;
  }
  function syncMinis() {
    var used = {}, id;
    for (id in minis) {
      if (!alive({ id: +id }) || isCurrent({ id: +id })) delete minis[id];
      else used[minis[id].spot] = 1;
    }
    items.forEach(function (m) {
      if (minis[m.id] || isCurrent(m) || fresh.indexOf(m) >= 0) return;
      var spot = 0;
      while (used[spot]) spot++;
      if (spot >= spots.length) return;
      used[spot] = 1;
      addMini(m, spot, 0);
    });
  }
  function addMini(m, spot, delay) {
    minis[m.id] = { spot: spot, p: rnd(m.id) * 6.28, born: performance.now() + delay, pic: null };
    miniSprite(m, null);
    if (m.photo) loadMini(m);
  }
  function loadMini(m) {
    getPhoto(m.id).then(function (src) {
      var img = new Image();
      img.onload = function () { miniSprite(m, img); };
      img.src = src;
    }).catch(function () {});
  }
  // Овал, лицо и имя складываем в одну картинку, чтобы телевизору было легко рисовать.
  function miniSprite(m, img) {
    var mini = minis[m.id];
    if (!mini) return;
    if (!oval.naturalWidth || !fontsReady) {
      setTimeout(function () { miniSprite(m, img); }, 300);
      return;
    }
    if (!img && mini.pic) return;
    var c = document.createElement('canvas'), x = c.getContext('2d'), left = m.photo ? 172 : 60, room = 656 - left;
    c.width = 700;
    c.height = 178;
    x.drawImage(oval, 0, 0, 700, 178);
    if (m.photo) {
      x.save();
      x.beginPath();
      x.arc(90, 89, 60, 0, 6.3);
      x.fillStyle = 'rgba(255,255,255,.35)';
      x.fill();
      x.clip();
      if (img) x.drawImage(img, 30, 29, 120, 120);
      x.restore();
      x.beginPath();
      x.arc(90, 89, 60, 0, 6.3);
      x.lineWidth = 5;
      x.strokeStyle = 'rgba(255,255,255,.9)';
      x.stroke();
    }
    x.fillStyle = '#fff';
    x.shadowColor = 'rgba(60,0,110,.5)';
    x.shadowBlur = 4;
    var said = m.text.replace(/\s+/g, ' ').trim(), high = m.name ? 92 : 124, px = 42, lines;
    // Подбираем самый крупный шрифт, при котором благодарность видна целиком.
    do {
      px -= 1;
      x.font = '700 ' + px + 'px Montserrat, sans-serif';
      lines = wrap(x, said, room);
    } while (px > 23 && (lines.length * px * 1.16 > high || lines.some(function (t) { return x.measureText(t).width > room; })));
    lines = lines.slice(0, Math.max(1, Math.floor(high / (px * 1.16))));
    var y = 89 - (lines.length * px * 1.16 + (m.name ? 34 : 0)) / 2 + px * 0.9;
    lines.forEach(function (t) {
      x.fillText(t, left, y, room);
      y += px * 1.16;
    });
    if (m.name) {
      x.font = '700 26px Montserrat, sans-serif';
      x.fillStyle = '#ffe2a6';
      x.fillText(m.name, left, y + 4, room);
    }
    mini.pic = c;
  }
  function wrap(x, t, room) {
    var out = [], row = '';
    t.split(' ').forEach(function (w) {
      if (row && x.measureText(row + ' ' + w).width > room) {
        out.push(row);
        row = w;
      } else row += (row ? ' ' : '') + w;
    });
    return out.concat(row);
  }
  function miniPlace(spot, c) {
    var at = on(spots[spot % spots.length], c);
    at.w = plan.small * c.k;
    return at;
  }
  function drawMinis(now) {
    for (var id in minis) {
      if (!minis[id].pic) continue;
      var m = minis[id], at = miniPlace(m.spot, cam), t = Math.max(0, Math.min(1, (now - m.born) / 700));
      var x = at.x, y = at.y, tilt = 0;
      if (!still) {
        x += Math.sin(now / 5200 + m.p) * unit * 0.6;
        y += Math.sin(now / 3100 + m.p * 2) * unit * 0.35;
        tilt = Math.sin(now / 4300 + m.p) * 0.015;
      }
      ctx.globalAlpha = t;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt);
      ctx.drawImage(m.pic, -at.w / 2, -at.w * 0.127, at.w, at.w * 0.254);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function syncLights() {
    var want = {}, i;
    syncMinis();
    items.forEach(function (m) { if (!minis[m.id] && !isCurrent(m) && fresh.indexOf(m) < 0) want[m.id] = 1; });
    // Старые сообщения, которых уже нет в списке, тоже светят, но не больше 140 огоньков.
    for (i = 0; i < Math.min(140, total - items.length); i++) want[-1 - i] = 1;
    for (i in lights) if (!want[i]) delete lights[i];
    for (i in want) if (!lights[i]) light(+i);
  }
  var lastFrame = 0;
  function draw(now) {
    requestAnimationFrame(draw);
    if (now - lastFrame < (camStart || sparks.length ? 14 : 32)) return; // в покое 30 кадров, в полёте 60
    lastFrame = now;
    stepCam(now);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    for (var k in lights) {
      var l = lights[k], x = l.x * W, y = l.y * H, r = l.r * Math.max(W, H), a = 0.62;
      if (!still) {
        a += 0.22 * Math.sin(now / 1300 + l.p) + 0.1 * Math.sin(now / 370 + l.p * 3);
        x += Math.sin(now / 9000 + l.p) * W * 0.006;
        y += Math.cos(now / 11000 + l.p) * H * 0.008;
      }
      ctx.globalAlpha = Math.max(0, a);
      ctx.drawImage(sprite, x - r, y - r, r * 2, r * 2);
    }
    drawSparks(now);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    drawMinis(now);
  }

  // Блёстки, которые летят за овалом от двери.
  function burst() {
    var d = on(plan.door, cam), i, now = performance.now();
    for (i = 0; i < 26; i++) {
      var a = -Math.PI * (0.1 + 0.85 * Math.random()), v = (0.5 + Math.random()) * unit * 13;
      sparks.push({ x: d.x, y: d.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: (0.4 + Math.random()) * unit, born: now + i * 28 });
    }
  }
  function drawSparks(now) {
    sparks = sparks.filter(function (s) { return now - s.born < 1700; });
    sparks.forEach(function (s) {
      var t = (now - s.born) / 1700;
      if (t <= 0) return;
      var e = 1 - Math.pow(1 - t, 3);
      ctx.globalAlpha = 1 - t * t;
      ctx.drawImage(sprite, s.x + s.vx * e - s.r, s.y + s.vy * e - s.r, s.r * 2, s.r * 2);
    });
  }

  /* Сообщение */
  function fit() {
    // Короткая благодарность звучит крупно, длинная помещается целиком.
    if (!current) return;
    var s = cardH * (H > W ? 0.17 : 0.2), min = cardH * 0.06, room = words.clientHeight;
    text.style.fontSize = s + 'px';
    while (s > min && (text.offsetHeight + (name.hidden ? 0 : name.offsetHeight * 1.4) > room || text.scrollWidth > text.clientWidth + 1)) {
      s *= 0.95;
      text.style.fontSize = s + 'px';
    }
  }
  var photos = {};
  function getPhoto(id) {
    if (!photos[id]) {
      photos[id] = fetch(STB.server + '?do=photo&id=' + id).then(function (r) { return r.json(); }).then(function (r) {
        if (!r.photo) throw 0;
        return r.photo;
      });
      photos[id].catch(function () { delete photos[id]; });
    }
    return photos[id];
  }
  function put(m, done) {
    current = m;
    text.textContent = m.text;
    name.textContent = m.name;
    name.hidden = !m.name;
    card.setAttribute('data-photo', m.photo ? 'yes' : 'no');
    var ready = false;
    function go() {
      if (ready) return;
      ready = true;
      fit();
      done();
    }
    face.onload = go;
    face.onerror = function () { face.hidden = true; card.setAttribute('data-photo', 'no'); go(); };
    if (m.photo) {
      face.hidden = false;
      getPhoto(m.id).then(function (src) { face.src = src; }).catch(face.onerror);
      setTimeout(function () {
        if (!ready) face.onerror(); // фото не пришло вовремя: показываем текст без него
      }, 12000);
    } else {
      face.hidden = true;
      face.removeAttribute('src');
      go();
    }
  }
  // Большой овал уменьшается и улетает туда, где дальше будет летать маленьким.
  function flyAway(old) {
    var spot = 0, used = {}, id, oldest = null;
    for (id in minis) {
      used[minis[id].spot] = 1;
      if (oldest === null || minis[id].born < minis[oldest].born) oldest = id;
    }
    while (used[spot]) spot++;
    if (spot >= spots.length) {
      spot = minis[oldest].spot;
      delete minis[oldest];
    }
    var at = miniPlace(spot, pose(true)), k = at.w / cardW;
    card.style.transform = 'translate(' + (at.x - cardX - cardW / 2) + 'px,' + (at.y - cardY - cardH / 2) + 'px) scale(' + k + ')';
    addMini(old, spot, 1100);
  }
  // Новый овал вылетает из дверей: сначала крошечный, потом поднимается и подлетает к зрителю.
  function flyOut() {
    var d = on(plan.door, cam), cx = cardX + cardW / 2, cy = cardY + cardH / 2;
    var st = document.documentElement.style, dx = d.x - cx, dy = d.y - cy;
    st.setProperty('--dx', dx + 'px');
    st.setProperty('--dy', dy + 'px');
    st.setProperty('--mx', dx * 0.8 + 'px');
    st.setProperty('--my', dy * 0.72 - 3 * unit + 'px');
    card.className = 'fly';
    burst();
    moveCam(false, 2600);
  }
  function alive(m) {
    return items.some(function (x) { return x.id === m.id; });
  }
  function next() {
    var m;
    while (fresh.length && !m) {
      m = fresh.shift();
      if (!alive(m)) m = null;
    }
    if (!m && items.length) {
      cursor = (cursor + 1) % items.length;
      if (items.length > 1 && current && items[cursor].id === current.id) cursor = (cursor + 1) % items.length;
      m = items[cursor];
    }
    return m || EMPTY;
  }
  function turn() {
    if (switching) return;
    clearTimeout(timer);
    var m = next(), old = current;
    if (old && old.id === m.id && old.text === m.text) {
      timer = setTimeout(turn, 5000);
      return;
    }
    switching = true;
    if (m.photo) getPhoto(m.id); // пока старое сообщение гаснет, фото уже едет
    if (old && old.id && alive(old) && !still) flyAway(old);
    card.className = old ? 'gone' : 'off';
    moveCam(true, 1700);
    setTimeout(function () {
      card.className = 'off';
      card.style.transform = '';
      put(m, function () {
        syncLights();
        void card.offsetWidth;
        if (still) {
          card.className = '';
          moveCam(false, 1);
        } else {
          flyOut();
        }
        switching = false;
        timer = setTimeout(turn, m.id ? 11500 + m.text.length * 45 : 9000);
      });
    }, still ? 50 : old ? 2100 : 1200);
  }

  function accept(r) {
    var known = {};
    items.forEach(function (m) { known[m.id] = 1; });
    // Очередь продолжается с того же места, даже если сверху добавились новые, а какие-то сняли с показа.
    var was = items, at = cursor;
    items = r.items;
    cursor = -1;
    while (at >= 0 && cursor < 0) {
      for (var i = 0; i < items.length; i++) if (items[i].id === was[at].id) cursor = i;
      at--;
    }
    total = r.total;
    if (loaded) {
      // Список приходит от новых к старым, а показывать новые надо по очереди.
      items.slice().reverse().forEach(function (m) { if (!known[m.id]) fresh.push(m); });
    }
    loaded = true;
    if (current && current.id && !alive(current)) {
      turn(); // сняли с показа: убираем сразу
    } else if (!current || (!current.id && items.length)) {
      turn();
    }
    if (!switching) syncLights();
  }
  function poll() {
    if (STB.demo) {
      accept({ items: DEMO, total: 60 });
      return;
    }
    var abort = window.AbortController ? new AbortController() : null;
    var stop = setTimeout(function () { if (abort) abort.abort(); }, 20000);
    fetch(STB.server + '?do=list&t=' + Date.now(), { signal: abort ? abort.signal : undefined })
      .then(function (r) { return r.json(); })
      .then(function (r) {
        if (!r.ok) return;
        try { localStorage.setItem(STORE, JSON.stringify({ items: r.items, total: r.total })); } catch (e) {}
        accept(r);
      })
      .catch(function () {
        // Пропал интернет: продолжаем показывать то, что уже получили.
        if (loaded) return;
        var saved = null;
        try { saved = JSON.parse(localStorage.getItem(STORE)); } catch (e) {}
        accept(saved || { items: [], total: 0 });
      })
      .then(function () {
        clearTimeout(stop);
        setTimeout(poll, 8000);
      });
  }

  function keepAwake() {
    if (navigator.wakeLock && document.visibilityState === 'visible') navigator.wakeLock.request('screen').catch(function () {});
  }
  document.addEventListener('visibilitychange', keepAwake);
  document.addEventListener('click', function () {
    var d = document.documentElement;
    if (!document.fullscreenElement && d.requestFullscreen) d.requestFullscreen().catch(function () {});
  });
  window.addEventListener('resize', size);

  // Раз в шесть часов обновляем страницу, если есть связь: подхватит новую версию и освободит память телевизора.
  setInterval(function () {
    fetch('config.js?t=' + Date.now()).then(function (r) { if (r.ok) location.reload(); }).catch(function () {});
  }, 6 * 3600 * 1000);

  makeSprite();
  size();
  keepAwake();
  requestAnimationFrame(draw);
  function fontsDone() {
    fontsReady = true;
    fit();
  }
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load('700 20px Montserrat', 'Бог'), document.fonts.load('800 20px Montserrat', 'Бог')]).then(fontsDone, fontsDone);
  } else fontsDone();
  poll();
})();
