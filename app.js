(function () {
  'use strict';

  /* ---------- yardımcılar ---------- */
  var $ = function (s) { return document.querySelector(s); };
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v, d) { v = Number(v); return isFinite(v) ? v : (d || 0); }
  function load(k, d) { try { var s = localStorage.getItem(k); return s ? JSON.parse(s) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function now() { return Math.floor(Date.now() / 1000); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hm(ts) { var d = new Date(ts * 1000); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function ago(ts) {
    var s = Math.max(0, now() - ts);
    if (s < 60) return 'şimdi';
    if (s < 3600) return Math.floor(s / 60) + ' dk önce';
    if (s < 86400) return Math.floor(s / 3600) + ' sa önce';
    return Math.floor(s / 86400) + ' gün önce';
  }
  function dur(s) {
    s = Math.max(0, s);
    if (s < 60) return s + ' sn';
    if (s < 3600) return Math.floor(s / 60) + ' dk';
    return Math.floor(s / 3600) + ' sa ' + Math.floor((s % 3600) / 60) + ' dk';
  }
  var DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  var DAYS_LONG = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  function dayKey(ts) { var d = new Date(ts * 1000); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function dayLabel(ts) {
    var k = dayKey(ts);
    if (k === dayKey(now())) return 'Bugün';
    if (k === dayKey(now() - 86400)) return 'Dün';
    var d = new Date(ts * 1000);
    return DAYS_LONG[d.getDay()] + ' ' + d.getDate() + '.' + pad(d.getMonth() + 1);
  }

  var ICON = {
    smoke: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9c2.5-2.5 4 2.5 6.5 0S13.5 11.5 16 9s4 2.5 5 1"/><path d="M3 16c2.5-2.5 4 2.5 6.5 0s4 2.5 6.5 0 4 2.5 5 1"/></svg>',
    ok: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    warn: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4l9 16H3z"/><path d="M12 10v4"/><path d="M12 17.2v.1"/></svg>',
    off: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18"/><path d="M8.5 16.5a5 5 0 017 0"/><path d="M5 12.5a10 10 0 014-2.6"/><path d="M12 20v.1"/></svg>',
    back: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>'
  };

  /* ---------- durum ---------- */
  var settings = load('dg-settings', {});
  settings = {
    source: settings.source === 'live' ? 'live' : 'demo',
    dbUrl: typeof settings.dbUrl === 'string' ? settings.dbUrl : '',
    sound: settings.sound !== false,
    vibrate: settings.vibrate !== false
  };
  var acked = load('dg-acked', {});        // { "<devId>:<since>": true }
  var falseAl = load('dg-false', {});      // { "<devId>:<since>": true }
  var snooze = load('dg-snooze', {});      // { devId: untilEpoch }
  var devices = {};                        // id -> device
  var events = [];                         // [{id,dev,name,verdict,conf,ts,dur,pm}]
  var status = { ok: false, err: '', loaded: false };
  var filter = 'all';
  var testMsg = null;
  var timer = null;

  function persistSettings() { save('dg-settings', settings); }

  /* ---------- demo veri ---------- */
  var demo = null;
  function makeHist(base, n, bump) {
    var a = [], i, v;
    for (i = 0; i < n; i++) {
      v = base + Math.sin(i / 3) * 1.5;
      if (bump && i > n - 14) v += (i - (n - 14)) * bump;
      a.push(Math.round(v * 10) / 10);
    }
    return a;
  }
  function initDemo() {
    var t = now();
    demo = {
      'dg-01': { name: 'Zemin Kat Tuvalet', verdict: 'NORMAL', score: 0, conf: 0, why: '', pm1: 3, pm25: 5, pm10: 6, mq2: 120, mq135: 90, temp: 22.1, hum: 48, since: 0, rssi: -52, hist: makeHist(5, 30) },
      'dg-02': { name: '2. Kat Tuvalet', verdict: 'SMOKE', score: 6, conf: 75, why: 'ince-partikül(+2) hızlı-artış(+2) uzun-süre(+1) MQ2(+1) ', pm1: 48, pm25: 52, pm10: 55, mq2: 420, mq135: 180, temp: 23.4, hum: 45, since: t - 260, rssi: -48, hist: makeHist(9, 30, 3.2) },
      'dg-03': { name: 'Spor Salonu Soyunma', verdict: 'SUSPECT', score: 4, conf: 45, why: 'ince-partikül(+1) hızlı-artış(+1) MQ135(+1) nem-artışı(-3) ', pm1: 19, pm25: 27, pm10: 36, mq2: 210, mq135: 150, temp: 25.2, hum: 62, since: t - 90, rssi: -66, hist: makeHist(8, 30, 1.3) },
      'dg-04': { name: '1. Kat Tuvalet', verdict: 'NORMAL', score: 0, conf: 0, why: '', pm1: 4, pm25: 6, pm10: 7, mq2: 130, mq135: 95, temp: 22.8, hum: 47, since: 0, rssi: -58, hist: makeHist(6, 30) },
      'dg-05': { name: 'Öğretmenler Odası', verdict: 'NORMAL', score: 0, conf: 0, why: '', pm1: 2, pm25: 3, pm10: 4, mq2: 110, mq135: 85, temp: 21.6, hum: 44, since: 0, rssi: -61, hist: makeHist(3, 30) },
      'dg-06': { name: 'Kantin Arkası', verdict: 'NORMAL', score: 0, conf: 0, why: '', pm1: 3, pm25: 5, pm10: 6, mq2: 125, mq135: 92, temp: 20.9, hum: 50, since: 0, rssi: -80, hist: makeHist(5, 30), _off: true }
    };
    var ev = [
      ['dg-02', 'SMOKE', 75, 0, 260, 52], ['dg-03', 'SUSPECT', 45, 0, 90, 27],
      ['dg-01', 'SMOKE', 83, 3600 * 5, 410, 61], ['dg-04', 'SMOKE', 77, 86400 + 3600, 300, 49],
      ['dg-02', 'SUSPECT', 50, 86400 + 7200, 120, 31], ['dg-05', 'GENERIC', 90, 86400 * 2 + 4000, 900, 188],
      ['dg-03', 'SMOKE', 80, 86400 * 3 + 2000, 350, 58], ['dg-02', 'SMOKE', 78, 86400 * 4 + 9000, 280, 55],
      ['dg-04', 'SUSPECT', 42, 86400 * 5 + 500, 100, 24], ['dg-01', 'SMOKE', 74, 86400 * 5 + 20000, 240, 47],
      ['dg-02', 'SMOKE', 81, 86400 * 6 + 15000, 330, 57]
    ];
    demo._events = ev.map(function (e, i) {
      return { id: 'e' + i, dev: e[0], name: demo[e[0]].name, verdict: e[1], conf: e[2], ts: t - e[3] - 180, dur: e[4], pm: e[5] };
    });
    demo._events[0].ts = t - 260; demo._events[1].ts = t - 90;
  }
  function tickDemo() {
    var t = now();
    Object.keys(demo).forEach(function (id) {
      if (id.charAt(0) === '_') return;
      var d = demo[id];
      if (d._off) { d.ts = t - 900; return; }
      d.ts = t;
      var j = function (v, a, min) { return Math.max(min || 0, Math.round((v + (Math.random() - .5) * a) * 10) / 10); };
      if (d.verdict === 'NORMAL') {
        d.pm25 = j(d.pm25, 1); d.pm1 = Math.min(d.pm1, d.pm25); d.pm10 = Math.max(d.pm10, d.pm25);
      } else {
        d.pm25 = j(d.pm25, 4, 10); d.pm1 = Math.round(d.pm25 * .9); d.pm10 = Math.round(d.pm25 * 1.1);
        d.mq2 = Math.round(j(d.mq2, 20));
      }
      d.hist.push(d.pm25); if (d.hist.length > 30) d.hist.shift();
    });
    devices = {};
    Object.keys(demo).forEach(function (id) { if (id.charAt(0) !== '_') devices[id] = Object.assign({ id: id }, demo[id]); });
    events = demo._events.slice();
    status = { ok: true, err: '', loaded: true };
  }

  /* ---------- canlı veri (Firebase RTDB REST) ---------- */
  function normUrl(u) { return String(u || '').trim().replace(/\/+$/, ''); }
  function validUrl(u) { return /^http:\/\/(127\.0\.0\.1|localhost):\d+(\/[A-Za-z0-9_\-\/]*)?$/.test(u) || /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[A-Za-z0-9_\-\/]*)?$/i.test(u); }
  function fetchJson(url) {
    var c = new AbortController();
    var to = setTimeout(function () { c.abort(); }, 8000);
    return fetch(url, { signal: c.signal, cache: 'no-store' }).then(function (r) {
      clearTimeout(to);
      if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Veritabanı okumaya izin vermiyor (kurallar)' : 'Sunucu hatası ' + r.status);
      return r.json();
    }, function (e) { clearTimeout(to); throw new Error(e && e.name === 'AbortError' ? 'Zaman aşımı' : 'Bağlantı kurulamadı'); });
  }
  function loadLive() {
    var base = normUrl(settings.dbUrl);
    if (!validUrl(base)) { status = { ok: false, err: 'Veritabanı adresi geçersiz', loaded: true }; devices = {}; events = []; return Promise.resolve(); }
    return Promise.all([
      fetchJson(base + '/devices.json'),
      fetchJson(base + '/events.json?orderBy=%22$key%22&limitToLast=50')
    ]).then(function (r) {
      var dv = r[0] && typeof r[0] === 'object' ? r[0] : {};
      var ev = r[1] && typeof r[1] === 'object' ? r[1] : {};
      devices = {};
      Object.keys(dv).forEach(function (id) {
        var d = dv[id]; if (!d || typeof d !== 'object') return;
        devices[id] = Object.assign({ id: id }, d);
      });
      events = Object.keys(ev).map(function (k) {
        var e = ev[k] || {};
        return { id: k, dev: e.dev || '', name: e.name || (devices[e.dev] && devices[e.dev].name) || e.dev || '?', verdict: e.verdict, conf: e.conf, ts: num(e.ts), dur: num(e.dur), pm: e.pm };
      }).sort(function (a, b) { return b.ts - a.ts; });
      status = { ok: true, err: '', loaded: true };
    }).catch(function (e) { status = { ok: false, err: e.message, loaded: true }; });
  }

  /* ---------- türetilmiş durum ---------- */
  function view(d) {
    var age = now() - num(d.ts);
    var off = !d.ts || age > 180;
    var v = String(d.verdict || 'NORMAL').toUpperCase();
    if (['NORMAL', 'SUSPECT', 'SMOKE', 'GENERIC', 'GAS'].indexOf(v) < 0) v = 'NORMAL';
    var key = d.id + ':' + num(d.since);
    var st = off ? 'off' : v === 'SMOKE' ? 'bad' : (v === 'GENERIC' || v === 'GAS') ? 'bad2' : v === 'SUSPECT' ? 'warn' : 'ok';
    var snoozed = num(snooze[d.id]) > now();
    return {
      d: d, off: off, v: v, st: st, key: key, snoozed: snoozed,
      alarm: !off && (v === 'SMOKE' || v === 'GENERIC' || v === 'GAS'),
      acked: !!acked[key], fa: !!falseAl[key],
      name: d.name || d.id, age: age
    };
  }
  function label(vv) {
    if (vv.off) return 'Çevrimdışı';
    return { SMOKE: 'Sigara dumanı', GENERIC: 'Yoğun duman', GAS: 'Gaz veya sigara dumanı', SUSPECT: 'Şüpheli duman', NORMAL: 'Normal' }[vv.v];
  }
  function allViews() {
    return Object.keys(devices).map(function (id) { return view(devices[id]); }).sort(function (a, b) {
      var o = { bad: 0, bad2: 0, warn: 1, off: 2, ok: 3 };
      return (o[a.st] - o[b.st]) || a.name.localeCompare(b.name, 'tr');
    });
  }
  function active() { return allViews().filter(function (x) { return x.alarm && !x.acked && !x.snoozed; }); }

  /* ---------- görünümler ---------- */
  function chip() {
    if (settings.source === 'demo') return '<span class="chip demo">Demo verisi</span>';
    if (status.ok) return '<span class="chip live">Canlı</span>';
    return '<span class="chip err">Bağlantı yok</span>';
  }
  function head(title) {
    return '<header class="top"><div><div class="eyebrow">Duman Guard</div><h1>' + esc(title) + '</h1></div>' + chip() + '</header>';
  }
  function roomRow(x) {
    var d = x.d, ico = x.off ? ICON.off : x.st === 'ok' ? ICON.ok : x.st === 'warn' ? ICON.warn : ICON.smoke;
    var sub = x.off ? 'Veri yok · ' + (d.ts ? ago(d.ts) : 'hiç bağlanmadı')
      : x.st === 'ok' ? 'Normal'
      : x.st === 'warn' ? 'Doğrulanıyor'
      : label(x) + ' · güven %' + num(d.conf);
    return '<a class="room ' + x.st + '" href="#/room/' + encodeURIComponent(d.id) + '">' +
      '<span class="ic ' + x.st + '">' + ico + '</span>' +
      '<span class="tx"><span class="nm">' + esc(x.name) + '</span><span class="st">' + esc(sub) + '</span></span>' +
      (x.off ? '' : '<span class="pm">' + esc(num(d.pm25)) + '<small>PM2.5</small></span>') + '</a>';
  }
  function vRooms() {
    var vs = allViews();
    var c = { bad: 0, warn: 0, ok: 0, off: 0 };
    vs.forEach(function (x) { c[x.st === 'bad2' ? 'bad' : x.st]++; });
    var h = head('Odalar');
    if (!status.loaded) return h + '<p class="empty">Yükleniyor…</p>';
    if (!status.ok) h += '<p class="note">' + esc(status.err || 'Veri alınamadı') + '. <a href="#/settings">Ayarlar</a></p>';
    if (!vs.length) return h + '<p class="empty">Henüz cihaz yok.' + (settings.source === 'live' ? ' Cihazlar veri gönderince burada görünür.' : '') + '</p>';
    h += '<div class="tiles">' +
      '<div class="tile t-bad"><b>' + c.bad + '</b><span>Alarm</span></div>' +
      '<div class="tile t-warn"><b>' + c.warn + '</b><span>Şüpheli</span></div>' +
      '<div class="tile t-ok"><b>' + c.ok + '</b><span>Normal</span></div>' +
      '<div class="tile t-off"><b>' + c.off + '</b><span>Çevrimdışı</span></div></div>';
    h += '<div class="list">' + vs.map(roomRow).join('') + '</div>';
    return h;
  }

  function chartSvg(hist, color) {
    var a = (Array.isArray(hist) ? hist : []).map(function (v) { return num(v); }).slice(-60);
    var max = 75; a.forEach(function (v) { if (v > max) max = Math.ceil(v / 25) * 25; });
    var X0 = 30, X1 = 312, Y0 = 8, Y1 = 128, s = '<svg class="chart" viewBox="0 0 318 152" role="img" aria-label="PM2.5 grafiği">';
    [0, .5, 1].forEach(function (f) {
      var y = Y1 - (Y1 - Y0) * f;
      s += '<line x1="' + X0 + '" x2="' + X1 + '" y1="' + y + '" y2="' + y + '" stroke="currentColor" stroke-opacity=".15"/>' +
        '<text x="26" y="' + (y + 4) + '" text-anchor="end" font-size="10" fill="currentColor" fill-opacity=".6" font-family="ui-monospace,monospace">' + Math.round(max * f) + '</text>';
    });
    if (a.length > 1) {
      var pts = a.map(function (v, i) {
        return (X0 + (X1 - X0) * i / (a.length - 1)).toFixed(1) + ',' + (Y1 - (Y1 - Y0) * Math.min(v, max) / max).toFixed(1);
      });
      s += '<polygon points="' + X0 + ',' + Y1 + ' ' + pts.join(' ') + ' ' + X1 + ',' + Y1 + '" fill="' + color + '" fill-opacity=".12"/>' +
        '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + color + '" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>';
      var l = pts[pts.length - 1].split(',');
      s += '<circle cx="' + l[0] + '" cy="' + l[1] + '" r="4" fill="' + color + '"/>';
    }
    s += '<text x="' + X0 + '" y="146" font-size="10" fill="currentColor" fill-opacity=".6">Geçmiş</text><text x="' + X1 + '" y="146" text-anchor="end" font-size="10" fill="currentColor" fill-opacity=".6">Şimdi</text></svg>';
    return s;
  }
  var WHY = { 'ince-partikül': 'İnce partikül oranı', 'hızlı-artış': 'Hızlı artış', 'uzun-süre': 'Uzun süreli yükseklik', 'MQ2': 'MQ-2 gaz sensörü', 'MQ135': 'MQ-135 hava kalitesi', 'nem-artışı': 'Nem artışı (buhar)', 'iri-partikül': 'İri partikül (toz)' };
  function whyRows(why) {
    var re = /(\S+?)\(([+-]\d+)\)/g, m, rows = '', tot = 0;
    while ((m = re.exec(String(why || '')))) {
      var n = parseInt(m[2], 10); tot += n;
      rows += '<div class="r"><span class="p ' + (n >= 0 ? 'pos' : 'neg') + '">' + (n > 0 ? '+' : '') + n + '</span><b>' + esc(WHY[m[1]] || m[1]) + '</b></div>';
    }
    if (!rows) return '<p class="sub">Şu an puan veren bir işaret yok.</p>';
    return '<div class="why">' + rows + '</div><div class="total"><b>Toplam puan</b><b>' + tot + ' / 8</b></div>';
  }
  function vRoom(id) {
    var d = devices[id];
    if (!d) return '<a class="back" href="#/">' + ICON.back + 'Odalar</a><p class="empty">Cihaz bulunamadı.</p>';
    var x = view(d), color = x.st === 'ok' ? '#15703F' : x.st === 'warn' ? '#8F5600' : x.st === 'off' ? '#54635F' : '#B52B20';
    var h = '<div class="rowtop"><a class="back" href="#/">' + ICON.back + 'Odalar</a>' + chip() + '</div>';
    h += '<h1>' + esc(x.name) + '</h1><div class="sub">' + esc(id.toUpperCase()) + ' · ' + (x.off ? 'son veri ' + (d.ts ? ago(d.ts) : 'yok') : 'Wi-Fi ' + esc(num(d.rssi) > -60 ? 'güçlü' : num(d.rssi) > -72 ? 'orta' : 'zayıf')) + '</div>';
    var l2 = label(x), l1 = x.off ? 'Durum' : x.alarm ? 'Alarm' : 'Durum';
    h += '<section class="hero ' + x.st + '"><div class="hd"><div><div class="l1">' + l1 + '</div><div class="l2">' + esc(l2) + '</div></div>' +
      (x.off || x.v === 'NORMAL' ? '' : '<div class="cf"><b>%' + num(d.conf) + '</b><span>güven</span></div>') + '</div>';
    if (!x.off && x.v !== 'NORMAL') {
      var sc = Math.max(0, Math.min(8, num(d.score)));
      h += '<div><div class="bar" aria-hidden="true">';
      for (var i = 0; i < 8; i++) h += '<i' + (i < sc ? ' class="on"' : '') + '></i>';
      h += '</div><div class="l3">Puan ' + sc + ' / 8' + (num(d.since) ? ' · ' + dur(now() - num(d.since)) + ' önce başladı' : '') + '</div></div>';
    }
    h += '</section>';
    if (x.fa) h += '<p class="note">Bu alarm “yanlış alarm” olarak işaretlendi (yalnızca bu telefonda).</p>';
    if (x.alarm) {
      h += '<div class="btns">';
      if (!x.acked) h += '<button class="btn" data-act="ack" data-k="' + esc(x.key) + '">Gördüm</button>';
      h += '<div class="btn2"><button class="btn o" data-act="snooze" data-id="' + esc(id) + '">' + (x.snoozed ? 'Susturuldu' : '5 dk sustur') + '</button>' +
        '<button class="btn g" data-act="false" data-k="' + esc(x.key) + '">' + (x.fa ? 'İşareti kaldır' : 'Yanlış alarm') + '</button></div></div>';
    }
    h += '<section class="card"><div class="ch"><h2>PM2.5 (µg/m³)</h2><span class="v">' + esc(num(d.pm25)) + ' <small>şu an</small></span></div>' + chartSvg(d.hist, color) + '</section>';
    h += '<section class="card"><h2>Neden bu karar?</h2>' + whyRows(d.why) + '</section>';
    h += '<div class="grid3">' +
      gv('PM1', num(d.pm1), 'µg/m³') + gv('PM2.5', num(d.pm25), 'µg/m³') + gv('PM10', num(d.pm10), 'µg/m³') +
      gv('MQ-2', (num(d.mq2) > 0 ? '+' : '') + num(d.mq2), 'referansa göre') + gv('MQ-135', (num(d.mq135) > 0 ? '+' : '') + num(d.mq135), 'referansa göre') + gv('Sıcak/Nem', num(d.temp).toFixed(1) + '° / %' + Math.round(num(d.hum)), '') + '</div>';
    h += '<p class="note">Bu sistem sigara dumanını kesin olarak ayırt edemez; yanıltıcı sonuç verebilir. Sertifikalı yangın alarmı yerine geçmez.</p>';
    return h;
  }
  function gv(l, v, u) { return '<div class="gv"><span>' + esc(l) + '</span><b>' + esc(v) + '</b>' + (u ? '<small>' + esc(u) + '</small>' : '') + '</div>'; }

  function tagFor(e) {
    var v = String(e.verdict || '').toUpperCase();
    return v === 'SMOKE' ? ['bad', 'Sigara'] : v === 'GENERIC' ? ['bad2', 'Yoğun'] : v === 'GAS' ? ['bad2', 'Gaz'] : v === 'SUSPECT' ? ['warn', 'Şüpheli'] : ['off', '—'];
  }
  function vHistory() {
    var h = head('Geçmiş');
    var ev = events.filter(function (e) { return ['SMOKE', 'SUSPECT', 'GENERIC', 'GAS'].indexOf(String(e.verdict).toUpperCase()) >= 0; });
    // haftalık grafik (sigara)
    var cnt = [0, 0, 0, 0, 0, 0, 0], labels = [], today = new Date(); today.setHours(0, 0, 0, 0);
    var i, total = 0;
    for (i = 6; i >= 0; i--) { var dd = new Date(today.getTime() - i * 86400000); labels.push(DAYS[dd.getDay()]); }
    ev.forEach(function (e) {
      if (String(e.verdict).toUpperCase() !== 'SMOKE') return;
      var diff = Math.floor((today.getTime() - new Date(e.ts * 1000).setHours(0, 0, 0, 0)) / 86400000);
      if (diff >= 0 && diff < 7) { cnt[6 - diff]++; total++; }
    });
    var mx = Math.max.apply(null, cnt.concat([1]));
    h += '<section class="card week"><h2>Son 7 gün</h2><div class="big"><b>' + total + '</b><span>sigara dumanı olayı</span></div><div class="bars">' +
      cnt.map(function (c) { return '<div' + (c === mx && c > 0 ? ' class="mx"' : '') + '><em>' + c + '</em><i style="height:' + Math.round(c / mx * 70 + 4) + 'px"></i></div>'; }).join('') +
      '</div><div class="days">' + labels.map(function (l) { return '<span>' + l + '</span>'; }).join('') + '</div></section>';
    var fl = [['all', 'Tümü'], ['SMOKE', 'Sigara'], ['SUSPECT', 'Şüpheli'], ['GENERIC', 'Yoğun duman'], ['GAS', 'Gaz']];
    h += '<div class="filters" role="group" aria-label="Filtre">' + fl.map(function (f) {
      return '<button class="fl' + (filter === f[0] ? ' on' : '') + '" data-act="filter" data-f="' + f[0] + '" aria-pressed="' + (filter === f[0]) + '">' + f[1] + '</button>';
    }).join('') + '</div>';
    var list = ev.filter(function (e) { return filter === 'all' || String(e.verdict).toUpperCase() === filter; });
    if (!list.length) return h + '<p class="empty">' + (status.ok || settings.source === 'demo' ? 'Kayıt yok.' : esc(status.err || 'Veri alınamadı')) + '</p>';
    var groups = [], last = '';
    list.forEach(function (e) {
      var k = dayKey(e.ts);
      if (k !== last) { groups.push({ t: dayLabel(e.ts), items: [] }); last = k; }
      groups[groups.length - 1].items.push(e);
    });
    groups.forEach(function (g) {
      h += '<div class="sec">' + esc(g.t) + '</div><div class="grp">' + g.items.map(function (e) {
        var t = tagFor(e);
        return '<a class="ev" href="#/room/' + encodeURIComponent(e.dev) + '"><span class="tm">' + hm(e.ts) + '</span><span class="tx"><b>' + esc(e.name) + '</b><span>' +
          (e.dur ? dur(num(e.dur)) + ' sürdü' : '') + (e.pm ? (e.dur ? ' · ' : '') + 'PM2.5 ' + esc(num(e.pm)) : '') + '</span></span><span class="tag ' + t[0] + '">' + t[1] + '</span></a>';
      }).join('') + '</div>';
    });
    return h;
  }

  var canInstall = null;
  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function standalone() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone; }
  function sw(id, title, sub, on, dis) {
    return '<label class="srow"><span class="tx"><b>' + title + '</b><span>' + sub + '</span></span><span class="tg"><input type="checkbox" data-set="' + id + '"' + (on ? ' checked' : '') + (dis ? ' disabled' : '') + '><i></i></span></label>';
  }
  function vSettings() {
    var h = head('Ayarlar');
    h += '<div class="sec">Veri kaynağı</div><div class="set"><div class="fld"><div class="sg" role="radiogroup" aria-label="Veri kaynağı" style="grid-template-columns:repeat(2,minmax(0,1fr))">' +
      '<label><input type="radio" name="src" value="demo"' + (settings.source === 'demo' ? ' checked' : '') + '><span>Demo</span></label>' +
      '<label><input type="radio" name="src" value="live"' + (settings.source === 'live' ? ' checked' : '') + '><span>Canlı</span></label></div>' +
      '<p class="sub" style="margin:0">Demo, örnek verilerle uygulamayı gösterir. Canlı için aşağıya veritabanı adresini yaz.</p></div>' +
      '<div class="fld" style="border-top:1px solid var(--line2)"><label for="dburl">Firebase veritabanı adresi</label>' +
      '<input id="dburl" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://proje-adi-default-rtdb.firebaseio.com" value="' + esc(settings.dbUrl) + '">' +
      '<div class="btn2"><button class="btn o" data-act="savedb">Kaydet</button><button class="btn o" data-act="testdb">Test et</button></div>' +
      '<div class="msg' + (testMsg ? (testMsg.ok ? ' ok' : ' err') : '') + '" role="status">' + (testMsg ? esc(testMsg.t) : '') + '</div></div></div>';
    h += '<div class="sec">Uygulama içi uyarı</div><div class="set">' +
      sw('sound', 'Alarm sesi', 'Uygulama açıkken bip sesi', settings.sound) +
      sw('vibrate', 'Titreşim', 'Telefon destekliyorsa', settings.vibrate) + '</div>';
    h += '<p class="note">Uygulama kapalıyken bildirim için Telegram kullanılır (cihazdaki ayara göre). Bu uygulama yalnızca açıkken uyarır.</p>';
    h += '<div class="sec">Telefona yükle</div><div class="set">';
    if (standalone()) h += '<div class="dev"><span class="tx"><b>Yüklü</b><span>Uygulama olarak açık</span></span></div>';
    else if (canInstall) h += '<div class="fld"><button class="btn" data-act="install">Uygulamayı yükle</button></div>';
    else if (isIOS()) h += '<div class="dev"><span class="tx"><b>iPhone</b><span>Safari’de Paylaş düğmesi → Ana Ekrana Ekle</span></span></div>';
    else h += '<div class="dev"><span class="tx"><b>Android</b><span>Chrome menüsü (⋮) → Uygulamayı yükle / Ana ekrana ekle</span></span></div>';
    h += '</div>';
    var ds = allViews();
    if (ds.length) {
      h += '<div class="sec">Cihazlar</div><div class="set">' + ds.map(function (x) {
        return '<a class="dev" href="#/room/' + encodeURIComponent(x.d.id) + '"><span class="tx"><b>' + esc(x.name) + '</b><span>' + esc(x.d.id.toUpperCase()) + ' · ' + (x.off ? 'çevrimdışı' : 'çevrimiçi') + '</span></span></a>';
      }).join('') + '</div>';
    }
    return h;
  }

  /* ---------- yönlendirme ve çizim ---------- */
  function route() {
    var h = location.hash || '#/';
    var m = h.match(/^#\/room\/(.+)$/);
    if (m) { var id; try { id = decodeURIComponent(m[1]); } catch (e) { id = m[1]; } return { n: 'room', id: id }; }
    if (h === '#/history') return { n: 'history' };
    if (h === '#/settings') return { n: 'settings' };
    return { n: 'rooms' };
  }
  function render(keepScroll) {
    var r = route(), el = $('#view');
    // ayar ekranında yazı yazarken yeniden çizme
    if (r.n === 'settings' && document.activeElement && document.activeElement.id === 'dburl') return;
    var y = window.scrollY;
    el.innerHTML = r.n === 'room' ? vRoom(r.id) : r.n === 'history' ? vHistory() : r.n === 'settings' ? vSettings() : vRooms();
    document.querySelectorAll('#tabs a').forEach(function (a) {
      var on = a.getAttribute('data-tab') === (r.n === 'room' ? 'rooms' : r.n);
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (keepScroll) window.scrollTo(0, y);
    updateBanner();
  }

  /* ---------- alarm: banner, ses, titreşim ---------- */
  var beeped = {};
  var actx = null;
  function beep() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      for (var i = 0; i < 3; i++) {
        var o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * 0.32;
        o.type = 'square'; o.frequency.value = 880; g.gain.value = 0.12;
        o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.18);
      }
    } catch (e) {}
  }
  function updateBanner() {
    var b = $('#banner'), a = active();
    if (!a.length) { b.hidden = true; document.title = 'Duman Guard'; return; }
    var first = a[0];
    b.hidden = false;
    b.setAttribute('href', '#/room/' + encodeURIComponent(first.d.id));
    b.innerHTML = ICON.smoke + '<span>' + (a.length > 1 ? a.length + ' odada alarm' : esc(label(first) + ' · ' + first.name)) + '</span>';
    document.title = '⚠ Duman Guard';
    var fresh = a.filter(function (x) { return !beeped[x.key]; });
    if (fresh.length) {
      fresh.forEach(function (x) { beeped[x.key] = true; });
      if (document.visibilityState === 'visible') {
        if (settings.sound) beep();
        if (settings.vibrate && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) { try { navigator.vibrate([300, 150, 300, 150, 300]); } catch (e) {} }
      }
    }
  }

  /* ---------- olaylar ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]'); if (!t) return;
    var a = t.getAttribute('data-act');
    if (a === 'ack') { acked[t.getAttribute('data-k')] = true; save('dg-acked', acked); render(true); }
    else if (a === 'snooze') {
      var id = t.getAttribute('data-id');
      if (num(snooze[id]) > now()) delete snooze[id]; else snooze[id] = now() + 300;
      save('dg-snooze', snooze); render(true);
    } else if (a === 'false') {
      var k = t.getAttribute('data-k');
      if (falseAl[k]) delete falseAl[k]; else { falseAl[k] = true; acked[k] = true; save('dg-acked', acked); }
      save('dg-false', falseAl); render(true);
    } else if (a === 'filter') { filter = t.getAttribute('data-f'); render(true); }
    else if (a === 'savedb') { settings.dbUrl = normUrl($('#dburl').value); persistSettings(); testMsg = { ok: validUrl(settings.dbUrl), t: validUrl(settings.dbUrl) ? 'Kaydedildi.' : 'Adres geçersiz. https:// ile başlamalı.' }; restart(); }
    else if (a === 'testdb') {
      var u = normUrl($('#dburl').value);
      if (!validUrl(u)) { testMsg = { ok: false, t: 'Adres geçersiz. https:// ile başlamalı.' }; render(true); return; }
      testMsg = { ok: true, t: 'Deneniyor…' }; render(true);
      fetchJson(u + '/devices.json').then(function (r) {
        var n = r && typeof r === 'object' ? Object.keys(r).length : 0;
        testMsg = { ok: true, t: 'Bağlandı. ' + n + ' cihaz bulundu.' };
      }, function (er) { testMsg = { ok: false, t: er.message }; }).then(function () { render(true); });
    } else if (a === 'install' && canInstall) {
      canInstall.prompt(); canInstall = null; render(true);
    }
  });
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'src') { settings.source = t.value === 'live' ? 'live' : 'demo'; if (settings.source === 'live') settings.dbUrl = normUrl($('#dburl').value) || settings.dbUrl; persistSettings(); testMsg = null; restart(); }
    else if (t.getAttribute && t.getAttribute('data-set')) {
      settings[t.getAttribute('data-set')] = t.checked; persistSettings();
      if (t.checked && t.getAttribute('data-set') === 'sound') beep();
    }
  });
  window.addEventListener('hashchange', function () { render(false); window.scrollTo(0, 0); });
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); canInstall = e; if (route().n === 'settings') render(true); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') refresh(); });

  /* ---------- döngü ---------- */
  var busy = false;
  function refresh() {
    if (busy) return;
    busy = true;
    var p;
    if (settings.source === 'demo') { if (!demo) initDemo(); tickDemo(); p = Promise.resolve(); }
    else p = loadLive();
    p.then(function () { busy = false; render(true); }, function () { busy = false; });
  }
  function restart() {
    clearInterval(timer);
    devices = {}; events = []; status = { ok: false, err: '', loaded: settings.source === 'demo' };
    render(true);
    refresh();
    timer = setInterval(function () { if (document.visibilityState === 'visible') refresh(); }, settings.source === 'demo' ? 3000 : 5000);
  }

  restart();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
  }
})();
