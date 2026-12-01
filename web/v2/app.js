/* Baker Street Casebook v2 — the map is the desk; the casebook, people, paper, notes and solution sit around it. */
(function () {
  'use strict';

  // ================================================================== helpers
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'html') e.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    (kids || []).forEach(function (c) { if (c !== null && c !== undefined && c !== false) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var ICONS = {
    back: '<path d="M15 5l-7 7 7 7"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
    send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',
    stop: '<rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" stroke="none"/>',
    skip: '<path d="M6 6l8 6-8 6z" fill="currentColor" stroke="none"/><path d="M17 6v12"/>',
    repeat: '<path d="M4 11V9a3 3 0 0 1 3-3h12l-3-3M20 13v2a3 3 0 0 1-3 3H5l3 3"/>',
    speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    scroll: '<path d="M7 4h10a2 2 0 0 1 2 2v11"/><path d="M7 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-1h-9v1a2 2 0 0 1-2 2"/><path d="M9 9h6M9 12.5h6"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.6M12 17h.01"/>',
    more: '<circle cx="5.5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor"/>',
    map: '<path d="M3.5 6.5L9 4l6 2.5L20.5 4v13.5L15 20l-6-2.5L3.5 20z"/><path d="M9 4v13.5M15 6.5V20"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/><path d="M8.5 7.5h7"/>',
    people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19.5c.6-3.3 3-5.2 6-5.2s5.4 1.9 6 5.2"/><path d="M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.6c1.8.6 3.1 2.2 3.5 4.9"/>',
    paper: '<path d="M4 5h13v13a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v9a2 2 0 0 1-2 2M7.5 8.5h6M7.5 12h6M7.5 15.5h4"/>',
    quill: '<path d="M20 4c-7 1-11.5 5.5-13 13"/><path d="M20 4c.5 6-4 10.5-10 11.5"/><path d="M4 20l3-3"/>',
    solve: '<circle cx="10" cy="10" r="5.5"/><path d="M14 14l6.5 6.5"/><path d="M8 10h4M10 8v4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    pause: '<rect x="7" y="5.5" width="3.2" height="13" rx="1" fill="currentColor" stroke="none"/><rect x="13.8" y="5.5" width="3.2" height="13" rx="1" fill="currentColor" stroke="none"/>',
    replay: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4h4"/><path d="M10.5 9.5v5l4-2.5z" fill="currentColor" stroke="none"/>',
    minus: '<path d="M5 12h14"/>',
    fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    layers: '<path d="M12 4l9 5-9 5-9-5z"/><path d="M3 14l9 5 9-5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    pass: '<path d="M4 12h14M13 6l6 6-6 6"/>',
    note: '<path d="M12 8v5M12 16.5h.01"/><circle cx="12" cy="12" r="9"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    fold: '<path d="M7 14l5-5 5 5"/>',
    unfold: '<path d="M7 10l5 5 5-5"/>',
    pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    tv: '<rect x="3" y="5" width="18" height="12" rx="1.5"/><path d="M8 21h8M12 17v4"/>',
    user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/>',
    lens: '<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5L20 20"/><path d="M7.5 9a2.8 2.8 0 0 1 2.5-2"/>',
    accuse: '<path d="M5 20h14M7 20V9l5-4 5 4v11"/><path d="M10 20v-5h4v5"/>',
    reset: '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5"/>',
    directory: '<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z"/><path d="M5 18a2 2 0 0 1 2-2h12"/><path d="M9 8h6M9 11h4"/>',
    cases: '<path d="M3.5 7.5h6l2 2h9v9.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M3.5 7.5V5.5A1.5 1.5 0 0 1 5 4h4.5l2 2H18"/>'
  };
  function icon(name, cls) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i' + (cls ? ' ' + cls : '')); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICONS[name] || ''; return s;
  }
  function crestSvg() {
    return '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.3"><circle cx="20" cy="20" r="12"/><circle cx="20" cy="20" r="8.5" stroke-dasharray="1.5 2.5"/>' +
      '<path d="M29 29l12 12" stroke-width="3" stroke-linecap="round"/><path d="M14.5 17.5a6 6 0 0 1 4-3.5"/></svg>';
  }
  // a wax seal with an irregular rim; the glyph is a small magnifying glass pressed into the wax
  function sealSvg(color) {
    var pts = [], n = 22;
    for (var i = 0; i < n; i++) {
      var a = i / n * Math.PI * 2, r = 15 + (i % 2 ? 1.6 : 0) + Math.sin(i * 2.7) * .8;
      pts.push((20 + Math.cos(a) * r).toFixed(1) + ',' + (20 + Math.sin(a) * r).toFixed(1));
    }
    var c = color || '#8f2c22';
    return '<svg viewBox="0 0 40 40"><defs><radialGradient id="wx" cx="38%" cy="32%" r="70%"><stop offset="0" stop-color="#c4574a"/><stop offset=".55" stop-color="' + c + '"/><stop offset="1" stop-color="#4f140f"/></radialGradient></defs>' +
      '<polygon points="' + pts.join(' ') + '" fill="url(#wx)"/><circle cx="20" cy="20" r="10.5" fill="none" stroke="rgba(40,6,4,.55)" stroke-width="1.4"/>' +
      '<circle cx="20" cy="20" r="10.5" fill="none" stroke="rgba(255,190,170,.25)" stroke-width=".8" transform="translate(.6 .6)"/>' +
      '<circle cx="18.6" cy="18.6" r="4" fill="none" stroke="rgba(40,6,4,.7)" stroke-width="1.6"/><path d="M21.6 21.6l4 4" stroke="rgba(40,6,4,.7)" stroke-width="2" stroke-linecap="round"/></svg>';
  }
  function toast(msg, ms, color) {
    var t = $('#toast'); t.innerHTML = '';
    if (color) t.appendChild(el('span', { class: 'pdot', style: { background: color } }));
    t.appendChild(el('span', { text: msg })); t.hidden = false;
    t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
    clearTimeout(toast.h); toast.h = setTimeout(function () { t.hidden = true; }, ms || 3800);
  }
  function hhmm(t) { if (!t) return ''; var d = new Date(t * 1000); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function prettyCode(code) { var m = /^(\d+)\s*([A-Z]+)$/i.exec((code || '').replace(/\s+/g, '')); return m ? m[1] + ' ' + m[2].toUpperCase() : code; }
  function normCode(code) { return (code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  var DISTRICTS = { NW: 'North West', WC: 'West Central', EC: 'East Central', SW: 'South West', SE: 'South East', E: 'East', S: 'South', QP: "Queen's Park" };

  // ================================================================== state
  var Q = new URLSearchParams(location.search);
  var TABLE = Q.has('table');
  var S = { caseId: null, st: null, tab: 'map', who: null, focus: null, sheet: null, rev: undefined, logSeen: 0, online: [], room: null, roomAt: 0, roomVer: 0, roomWatch: [] };
  var saved = store('casebook') || {};
  S.caseId = Q.get('case') || saved.caseId || null; S.tab = saved.v2tab || 'map'; S.who = saved.who || null;
  function keep() { var o = store('casebook') || {}; o.caseId = S.caseId; o.v2tab = S.tab; o.who = S.who; store('casebook', o); }
  var ME = store('casebook-player') || null;     // {name, color}
  var SET = Object.assign({ out: 'room', rate: 1, noKids: false, sfx: false }, store('casebook-v2-settings') || {});   // separate from v1's settings
  function keepSet() { store('casebook-v2-settings', SET); }
  var wide = window.matchMedia('(min-width: 960px)');
  var COLORS = ['#c9a14f', '#b5473b', '#4f8f86', '#7c6bb0', '#5f86b8', '#6f9a5a', '#c4713a', '#a55a86'];

  // ================================================================== server
  function withMe(body) {
    body = body || {};
    if (ME && !TABLE) { body.by = ME.name; body.color = ME.color; }
    return body;
  }
  async function post(path, body, opts) {
    var r = await fetch('/api' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(withMe(body)), signal: opts && opts.signal });
    var j = await r.json();
    if (j.error) throw new Error(j.error);
    return j;
  }
  async function postAudio(path, params, blob) {
    params = withMe(params);
    var qs = Object.keys(params).map(function (k) { return k + '=' + encodeURIComponent(params[k] == null ? '' : params[k]); }).join('&');
    var r = await fetch('/api/voice' + path + '?' + qs, { method: 'POST', headers: { 'Content-Type': blob.type || 'audio/mp4' }, body: blob });
    return r.json();
  }

  // ================================================================== characters
  var CCOL = ['#a4782c', '#a5523b', '#4f7a52', '#4d7294', '#7d5b93', '#8a6d48', '#9b4f3c', '#5d7f72'];
  function charOf(key) { if (key === 'narrator') return { name: 'Narrator' }; return (S.st && S.st.characters[key]) || { name: key }; }
  function colorOf(key) {
    var c = charOf(key); if (c.color) return c.color;
    var h = 0; for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    return CCOL[h % CCOL.length];
  }
  function initials(name) {
    return (name || '?').replace(/^(Mr|Mrs|Miss|Dr|Inspector|Sgt|Lady|Lord|Sir|Signor|Madame|Captain|Colonel|Professor|Constable)\.?\s+/i, '')
      .split(/\s+/).map(function (w) { return w[0] || ''; }).join('').slice(0, 2).toUpperCase();
  }
  function face(key, cls) {
    var c = charOf(key), f = el('div', { class: 'face' + (cls ? ' ' + cls : '') });
    f.style.backgroundColor = colorOf(key);
    if (c.portrait) f.style.backgroundImage = 'url(/case-files/' + S.caseId + '/' + c.portrait + ')';
    else f.textContent = initials(c.name);
    return f;
  }
  function playerColor(name) {
    var all = (S.online || []).concat((S.st && S.st.players) || []);
    for (var i = 0; i < all.length; i++) if (all[i].name === name && all[i].color) return all[i].color;
    if (ME && name === ME.name) return ME.color;
    return '#8f9583';
  }
  function pdot(name) { return el('span', { class: 'pdot', style: { background: playerColor(name) } }); }

  // ================================================================== reading aloud
  // Two outputs. "room": one shared player on the laptop casts to the Nest; every phone sees it and can control it.
  // "phone": this phone plays clips itself with its own private settings.
  var audio = new Audio();
  var reader = { token: 0, segEl: null, lastItems: null, lastOpts: null, local: null };
  var primed = false;
  // unlocks audio on iPhone with a silent clip; it can never make a sound
  function prime() {
    if (primed) return; primed = true;
    try { audio.muted = true; audio.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='; var p = audio.play();
      if (p && p.then) p.then(function () { audio.pause(); audio.muted = false; }, function () { audio.muted = false; }); else audio.muted = false; } catch (e) { audio.muted = false; }
    sfxInit();
  }
  function roomMode() { return SET.out !== 'phone'; }
  function roomSet() { return (S.room && S.room.settings) || { speaker: 'bedroom', rate: 1, no_children: false }; }
  function noKids() { return roomMode() ? !!roomSet().no_children : !!SET.noKids; }
  function rate() { return roomMode() ? (roomSet().rate || 1) : SET.rate; }
  function speakerName() { return roomMode() ? ((S.room && S.room.speaker_name) || 'speaker') : 'this phone'; }
  function roomBusy() { return !!(S.room && (S.room.current || (S.room.queue || []).length)); }

  function stopLocal() {
    reader.token++; audio.pause(); audio.removeAttribute('src');
    if (reader.segEl) reader.segEl.classList.remove('now');
    reader.local = null; nowPlaying();
  }
  function stopAll() { if (reader.local) stopLocal(); if (roomMode() && roomBusy()) roomCmd('stop'); }

  // items: [{who, text, el}]; opts: {label, mode: 'now'|'queue'|undefined (ask if busy), onDone}
  function speak(items, opts) {
    opts = opts || {};
    if (!items || !items.length) return;
    reader.lastItems = items; reader.lastOpts = opts;
    if (!roomMode()) return speakLocal(items, opts);
    if (!opts.mode && roomBusy()) return chooseMode(function (mode) { speak(items, Object.assign({}, opts, { mode: mode })); });
    sendToRoom(items, opts);
  }
  async function sendToRoom(items, opts) {
    try {
      S.room = await post('/room_add', { case: S.caseId, title: opts.label || charOf(items[0].who).name, mode: opts.mode || 'now',
        items: items.map(function (x) { return { who: x.who, text: x.text }; }) });
      S.roomAt = Date.now();
      watchRoomDone(opts);
      nowPlaying(); if (!wide.matches && opts.mode !== 'queue') NP.open = NP.open;
      toast(opts.mode === 'queue' && (S.room.current) ? 'Added to the queue on the ' + speakerName() + '.' : 'Preparing on the ' + speakerName() + '…', 2500);
    } catch (e) { toast('Speaker: ' + e.message, 6000); }
  }
  // mark an entry read when the room finishes it (matched by title, as ids are assigned on the laptop)
  function watchRoomDone(opts) { if (opts.onDone) S.roomWatch.push({ title: opts.label, onDone: opts.onDone, t: Date.now() }); }
  function chooseMode(fn) {
    var cur = S.room && S.room.current;
    var body = el('div', null, [
      el('p', { text: cur ? 'The ' + speakerName() + ' is reading “' + (cur.title || charOf(cur.who).name) + '”' + (cur.by ? ', started by ' + cur.by : '') + '.' : 'Something is waiting in the queue.' }),
      el('div', { style: { display: 'flex', gap: '10px', marginTop: '16px' } }, [
        tapBtn({ class: 'btn brass', style: { flex: 1 } }, ['Play now'], function () { d.close(); fn('now'); }),
        tapBtn({ class: 'btn', style: { flex: 1 } }, ['Add to queue'], function () { d.close(); fn('queue'); })])]);
    var d = dialog('Already playing', body);
  }
  function roomCmd(what, extra) {
    return post('/room_' + what, Object.assign({ case: S.caseId }, extra || {})).then(function (r) { S.room = r; S.roomAt = Date.now(); nowPlaying(); return r; })
      .catch(function (e) { toast(e.message); });
  }

  function playClip(name, tok) {
    return new Promise(function (res) {
      if (tok !== reader.token) return res(false);
      audio.onended = function () { res(true); };
      audio.onerror = function () { res(true); };
      audio.muted = false;
      audio.src = '/audio/' + name;
      audio.defaultPlaybackRate = audio.playbackRate = SET.rate;
      var p = audio.play(); if (p && p.catch) p.catch(function () { res(true); });
      reader.skip = function () { res(true); };
    });
  }
  async function speakLocal(items, opts) {
    stopLocal();
    var tok = reader.token;
    reader.local = { items: items, i: 0, label: opts.label || charOf(items[0].who).name, paused: false, opts: opts };
    nowPlaying();
    var pending = items.map(function () { return null; });
    function fetchClips(i) {
      if (i < items.length && !pending[i]) pending[i] = post('/speak', { case: S.caseId, who: items[i].who, text: items[i].text, no_children: !!SET.noKids })
        .then(function (j) { return j.clips; }, function (e) { toast('Voice failed: ' + e.message); return []; });
      return pending[i];
    }
    fetchClips(0); fetchClips(1);
    for (var i = 0; i < items.length; i++) {
      if (tok !== reader.token) return;
      var it = items[i];
      var clips = await fetchClips(i);
      fetchClips(i + 1); fetchClips(i + 2);
      if (tok !== reader.token) return;
      if (reader.segEl) reader.segEl.classList.remove('now');
      reader.segEl = it.el && it.el.isConnected ? it.el : null;
      if (reader.segEl) { reader.segEl.classList.add('now'); scrollToVisible(reader.segEl); }
      reader.local.i = i; reader.local.playing = true; nowPlaying();
      reader.skipSeg = false;
      for (var k = 0; k < clips.length; k++) {
        if (tok !== reader.token || reader.skipSeg) break;
        await playClip(clips[k], tok);
      }
    }
    if (tok === reader.token) { stopLocal(); if (opts.onDone) opts.onDone(); }
  }
  function repeatLast() {
    if (roomMode()) { if (S.room && (S.room.current || S.room.last)) return roomCmd('replay'); }
    if (reader.lastItems) speak(reader.lastItems, Object.assign({}, reader.lastOpts, { mode: 'now' }));
    else toast('Nothing has been read aloud yet.');
  }

  // ---------------------------------------------------------------- Now Playing (both phones see the room player)
  var NP = { open: false, timer: null };
  function npModel() {
    if (reader.local) {
      var L0 = reader.local, it = L0.items[L0.i] || L0.items[0];
      return { kind: 'phone', title: L0.label, who: it.who, by: ME && ME.name, where: 'This phone', status: audio.paused && L0.playing ? 'paused' : 'playing',
        marks: L0.items.map(function (x) { return { who: x.who, text: x.text }; }), at: L0.i, frac: (L0.i + 1) / L0.items.length, queue: [] };
    }
    var r = S.room; if (!r || !(r.current || (r.queue || []).length)) return null;
    var c = r.current || r.queue[0];
    var pos = c.pos || 0;
    if (c.status === 'playing' && S.roomAt) pos += (Date.now() - S.roomAt) / 1000;
    var marks = c.marks || [], at = -1;
    for (var i = 0; i < marks.length; i++) if (marks[i].t <= pos) at = i;
    return { kind: 'room', title: c.title || charOf(c.who).name, who: at >= 0 ? marks[at].who : c.who, by: c.by, where: r.speaker_name || 'speaker',
      status: r.current ? (c.status || 'preparing') : 'preparing', marks: marks.length ? marks : [{ who: c.who, text: c.excerpt || '' }], at: at,
      frac: c.dur ? Math.min(1, pos / c.dur) : 0, pos: pos, dur: c.dur, queue: (r.queue || []).slice(r.current ? 0 : 1), rate: c.rate };
  }
  function fmt(s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function nowPlaying() {
    var bar = G.player; if (!bar) return;
    var m = npModel();
    if (!m) { bar.hidden = true; bar.innerHTML = ''; NP.open = false; clearInterval(NP.timer); NP.timer = null; G.game && G.game.classList.remove('np-open'); return; }
    if (!NP.timer) NP.timer = setInterval(function () { if (!NP.busyRender) nowPlaying(); }, 700);
    bar.hidden = false;
    bar.className = 'player' + (NP.open ? ' open' : '');
    G.game.classList.toggle('np-open', NP.open);
    var sig = JSON.stringify([m.kind, m.title, m.status, m.at, m.queue.length, NP.open, m.by, m.where, roomSet().rate, m.rate]);
    if (bar._sig === sig) { var pr = bar.querySelector('.np-prog i'); if (pr) pr.style.width = (m.frac * 100).toFixed(1) + '%'; var tm = bar.querySelector('.np-time'); if (tm && m.dur) tm.textContent = fmt(m.pos) + ' / ' + fmt(m.dur); return; }
    bar._sig = sig; bar.innerHTML = '';
    var playing = m.status === 'playing', preparing = m.status === 'preparing';
    var head = el('div', { class: 'np-head' }, [
      el('span', { class: 'bars' + (playing ? '' : ' still'), 'aria-hidden': 'true' }, [el('i'), el('i'), el('i'), el('i')]),
      el('button', { class: 'what', 'aria-label': NP.open ? 'Collapse player' : 'Open player', onclick: function () { NP.open = !NP.open; nowPlaying(); } }, [
        el('b', { text: (preparing ? 'Preparing · ' : '') + m.title }),
        el('span', { text: m.where.replace(/^./, function (x) { return x.toUpperCase(); }) + (m.by ? ' · started by ' + m.by : '') })]),
      tapBtn({ class: 'iconbtn', 'aria-label': playing ? 'Pause' : 'Play' }, [icon(playing ? 'pause' : 'play', 'sm')], function () { npToggle(m); }),
      tapBtn({ class: 'iconbtn', 'aria-label': 'Stop' }, [icon('stop', 'sm')], function () { if (m.kind === 'phone') stopLocal(); else roomCmd('stop'); })]);
    bar.appendChild(head);
    bar.appendChild(el('div', { class: 'np-prog' }, [el('i', { style: { width: (m.frac * 100).toFixed(1) + '%' } })]));
    if (!NP.open) return;
    var txt = el('div', { class: 'np-text' });
    m.marks.forEach(function (k, i) {
      var p = el('span', { class: 'np-s' + (i === m.at ? ' now' : '') + (i < m.at ? ' done' : '') }, [k.who !== 'narrator' && (i === 0 || m.marks[i - 1].who !== k.who) ? el('b', { text: charOf(k.who).name + ' ' , style: { color: colorOf(k.who) } }) : null, k.text + ' ']);
      txt.appendChild(p);
    });
    bar.appendChild(txt);
    setTimeout(function () { var n = txt.querySelector('.now'); if (n) txt.scrollTop = n.offsetTop - txt.offsetTop - 30; }, 0);
    bar.appendChild(el('div', { class: 'np-time-row' }, [el('span', { class: 'np-time', text: m.dur ? fmt(m.pos) + ' / ' + fmt(m.dur) : (m.kind === 'phone' ? 'Paragraph ' + (m.at + 1) + ' of ' + m.marks.length : '') }),
      el('span', { text: m.kind === 'room' && noKids() ? "Children's voices off" : '' })]));
    bar.appendChild(el('div', { class: 'np-ctl' }, [
      tapBtn({ class: 'iconbtn', 'aria-label': 'Replay from the start' }, [icon('replay')], function () { if (m.kind === 'phone') speakLocal(reader.local.items, reader.local.opts); else roomCmd('replay'); }),
      tapBtn({ class: 'iconbtn big', 'aria-label': playing ? 'Pause' : 'Play' }, [icon(playing ? 'pause' : 'play', 'lg')], function () { npToggle(m); }),
      tapBtn({ class: 'iconbtn', 'aria-label': 'Skip' }, [icon('skip')], function () { if (m.kind === 'phone') { reader.skipSeg = true; audio.pause(); if (reader.skip) reader.skip(); } else roomCmd('skip'); })]));
    var r0 = m.kind === 'room' ? roomSet().rate : SET.rate;
    var lab = el('span', { text: 'Speed ' + Number(r0).toFixed(2) + '×' });
    var rng = el('input', { type: 'range', min: '0.6', max: '2', step: '0.05', value: String(r0), 'aria-label': 'Speed' });
    var restart = el('div');
    rng.onpointerdown = function () { NP.busyRender = true; };
    rng.oninput = function () { lab.textContent = 'Speed ' + Number(rng.value).toFixed(2) + '×'; };
    rng.onchange = function () {
      NP.busyRender = false; var v = parseFloat(rng.value);
      if (m.kind === 'phone') { SET.rate = v; keepSet(); audio.playbackRate = v; return; }
      roomCmd('settings', { rate: v }).then(function () {
        if (S.room && S.room.current && Math.abs((S.room.current.rate || 1) - v) > .01) {
          restart.innerHTML = ''; restart.appendChild(tapBtn({ class: 'btn sm' }, [icon('replay', 'sm'), 'Restart at new speed'], function () { roomCmd('restart'); }));
        }
      });
    };
    bar.appendChild(el('div', { class: 'np-speed' }, [lab, rng]));
    if (m.kind === 'room' && m.rate && Math.abs(m.rate - roomSet().rate) > .01) restart.appendChild(tapBtn({ class: 'btn sm' }, [icon('replay', 'sm'), 'Restart at ' + Number(roomSet().rate).toFixed(2) + '×'], function () { roomCmd('restart'); }));
    else if (m.kind === 'room') restart.appendChild(el('span', { class: 'np-note', text: 'A new speed applies from the next reading.' }));
    bar.appendChild(restart);
    if (m.queue.length) {
      var ql = el('ol', { class: 'np-queue' });
      m.queue.forEach(function (q) { ql.appendChild(el('li', null, [el('span', { text: (q.title || charOf(q.who).name) + (q.by ? ' · ' + q.by : '') }),
        tapBtn({ class: 'iconbtn', 'aria-label': 'Remove from queue' }, [icon('close', 'sm')], function () { roomCmd('remove', { id: q.id }); })])); });
      bar.appendChild(el('div', { class: 'np-ql', text: 'Up next' })); bar.appendChild(ql);
    }
  }
  function npToggle(m) {
    if (m.kind === 'phone') { if (audio.paused) { var p = audio.play(); if (p && p.catch) p.catch(function () {}); } else audio.pause(); bar0(); return; }
    roomCmd(m.status === 'playing' ? 'pause' : 'resume');
    function bar0() { G.player._sig = null; nowPlaying(); }
  }
  audio.addEventListener('pause', function () { if (reader.local) { G.player._sig = null; nowPlaying(); } });
  audio.addEventListener('play', function () { if (reader.local) { G.player._sig = null; nowPlaying(); } });

  // ---------------------------------------------------------------- taps that are really taps (not the end of a scroll)
  function safeTap(node, fn) {
    var sx = 0, sy = 0, moved = false;
    node.addEventListener('pointerdown', function (e) { sx = e.clientX; sy = e.clientY; moved = false; });
    node.addEventListener('pointermove', function (e) { if (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10) moved = true; });
    node.addEventListener('pointercancel', function () { moved = true; });
    node.addEventListener('touchmove', function (e) { var t = e.touches[0]; if (t && (Math.abs(t.clientX - sx) > 10 || Math.abs(t.clientY - sy) > 10)) moved = true; }, { passive: true });
    node.addEventListener('click', function (e) { if (moved) { moved = false; e.preventDefault(); return; } fn(e); });
    return node;
  }
  function tapBtn(attrs, kids, fn) { return safeTap(el('button', Object.assign({ type: 'button' }, attrs), kids), fn); }

  // ---------------------------------------------------------------- small sounds (off by default)
  var AC = null;
  function sfxInit() { if (!SET.sfx || AC) return; try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
  function sfx(kind) {
    if (!SET.sfx) return; sfxInit(); if (!AC) return;
    if (AC.state === 'suspended') AC.resume();
    var t = AC.currentTime, sr = AC.sampleRate;
    function noise(dur) { var b = AC.createBuffer(1, Math.floor(sr * dur), sr), d = b.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; var s = AC.createBufferSource(); s.buffer = b; return s; }
    if (kind === 'stamp') {
      var o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + .18);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.5, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .25);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + .3);
      var n = noise(.08), f = AC.createBiquadFilter(), g2 = AC.createGain(); f.type = 'lowpass'; f.frequency.value = 900; g2.gain.setValueAtTime(.25, t); g2.gain.exponentialRampToValueAtTime(.0001, t + .08);
      n.connect(f).connect(g2).connect(AC.destination); n.start(t);
    } else if (kind === 'page') {
      var n2 = noise(.35), bp = AC.createBiquadFilter(), g3 = AC.createGain(); bp.type = 'bandpass'; bp.Q.value = .7;
      bp.frequency.setValueAtTime(600, t); bp.frequency.exponentialRampToValueAtTime(3800, t + .3);
      g3.gain.setValueAtTime(.0001, t); g3.gain.exponentialRampToValueAtTime(.12, t + .06); g3.gain.exponentialRampToValueAtTime(.0001, t + .34);
      n2.connect(bp).connect(g3).connect(AC.destination); n2.start(t);
    }
  }

  // ================================================================== recording
  function recorder(button, labels, onBlob) {
    var stream = null, rec = null, chunks = [], phase = 'idle', timer = null;
    function set(p) {
      phase = p; button.classList.toggle('rec', p === 'rec'); button.classList.toggle('busy', p === 'work'); button.disabled = p === 'work';
      button.innerHTML = ''; button.appendChild(icon(p === 'rec' ? 'send' : 'mic'));
      if (labels && labels[p]) button.appendChild(el('span', { text: labels[p] }));
      button.setAttribute('aria-label', p === 'rec' ? 'Stop and send' : p === 'work' ? 'Working' : 'Speak');
    }
    set('idle');
    if (!navigator.mediaDevices || !window.MediaRecorder) { button.disabled = true; button.title = 'The microphone needs the https address'; return; }
    button.addEventListener('click', async function () {
      if (phase === 'rec') { clearTimeout(timer); set('work'); try { rec.stop(); } catch (e) { set('idle'); } return; }
      if (phase !== 'idle') return;
      prime(); if (reader.local) stopLocal();
      try { if (!stream || !stream.active) stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch (e) { toast('Microphone permission was denied.'); return; }
      var mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(function (m) { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }) || '';
      rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunks = [];
      rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
      rec.onstop = async function () {
        var blob = new Blob(chunks, { type: rec.mimeType || mime || 'audio/mp4' });
        try { await onBlob(blob); } catch (e) { toast(e.message); }
        set('idle');
      };
      rec.start(); set('rec');
      timer = setTimeout(function () { if (phase === 'rec') button.click(); }, 45000);
    });
  }

  // ================================================================== dialogs
  function dialog(title, body, opts) {
    var scrim = el('div', { class: 'scrim' });
    var close = function () { scrim.remove(); if (opts && opts.onClose) opts.onClose(); };
    var box = el('div', { class: 'dialog', role: 'dialog', 'aria-label': title }, [
      el('div', { class: 'dialog-head' }, [el('h3', { text: title }), (opts && opts.noClose) ? null : el('button', { class: 'iconbtn', 'aria-label': 'Close', onclick: close }, [icon('close')])]),
      body]);
    scrim.appendChild(box);
    if (!(opts && opts.noClose)) scrim.addEventListener('click', function (e) { if (e.target === scrim) close(); });
    document.body.appendChild(scrim);
    scrim.close = close;
    return scrim;
  }

  function whoDialog(after) {
    var color = (ME && ME.color) || COLORS[Math.floor(Math.random() * COLORS.length)];
    var name = el('input', { class: 'textin', type: 'text', placeholder: 'Your first name', autocomplete: 'given-name', maxlength: '24', value: (ME && ME.name) || '' });
    var sw = el('div', { class: 'swatches' });
    COLORS.forEach(function (c) {
      sw.appendChild(el('button', { class: c === color ? 'on' : '', style: { background: c }, 'aria-label': 'Colour', onclick: function () {
        color = c; Array.prototype.forEach.call(sw.children, function (b) { b.classList.remove('on'); }); this.classList.add('on'); } }));
    });
    var err = el('p', { class: 'err' });
    var body = el('div', null, [
      el('p', { text: 'Everyone at the table plays on their own phone. Your name shows the others who read which lead and who asked what.' }),
      el('div', { class: 'label', text: 'Name' }), name,
      el('div', { class: 'label', text: 'Colour' }), sw, err,
      el('div', { style: { marginTop: '18px' } }, [el('button', { class: 'btn brass block', text: 'Join the investigation', onclick: function () {
        var n = name.value.trim();
        if (!n) { err.textContent = 'Type a name first.'; return; }
        ME = { name: n.slice(0, 24), color: color }; store('casebook-player', ME); d.close(); if (after) after();
      } })])]);
    var d = dialog("Who's playing?", body, { noClose: !ME });
    setTimeout(function () { if (!ME) name.focus(); }, 300);
  }

  function soundDialog() {
    var body = el('div'), rs = roomSet();
    body.appendChild(el('div', { class: 'label', text: 'Voices play on' }));
    var seg = el('div', { class: 'seg3' });
    var cur = SET.out === 'phone' ? 'phone' : rs.speaker;
    [['bedroom', 'Bedroom'], ['living', 'Living room'], ['phone', 'This phone']].forEach(function (o) {
      seg.appendChild(tapBtn({ class: cur === o[0] ? 'on' : '' }, [o[1]], function () {
        if (o[0] === 'phone') { SET.out = 'phone'; keepSet(); }
        else { if (reader.local) stopLocal(); SET.out = 'room'; keepSet(); if (rs.speaker !== o[0]) roomCmd('settings', { speaker: o[0] }); }
        d.close(); setTimeout(soundDialog, 250); renderTop();
      }));
    });
    body.appendChild(seg);
    var room = SET.out !== 'phone';
    body.appendChild(el('p', { class: 'hint', text: room ? 'The speaker is shared by the whole table: anyone can pause, skip or stop it, and these settings change for everyone.' : 'Only this phone reads aloud, with its own settings.' }));
    var r0 = room ? (rs.rate || 1) : SET.rate;
    var rl = el('div', { class: 'label', text: 'Speech speed · ' + Number(r0).toFixed(2) + '×' });
    var rate = el('input', { type: 'range', min: '0.6', max: '2', step: '0.05', value: String(r0), 'aria-label': 'Speech speed' });
    rate.oninput = function () { rl.textContent = 'Speech speed · ' + Number(rate.value).toFixed(2) + '×'; if (!room) { SET.rate = parseFloat(rate.value); audio.playbackRate = SET.rate; keepSet(); } };
    rate.onchange = function () { if (room) roomCmd('settings', { rate: parseFloat(rate.value) }); };
    body.appendChild(rl); body.appendChild(rate);
    body.appendChild(el('div', { class: 'label', text: "Children's voices" }));
    var kids = el('div', { class: 'seg3', style: { gridTemplateColumns: '1fr 1fr' } });
    var nk = room ? !!rs.no_children : !!SET.noKids;
    [[false, 'On'], [true, 'Off · narrator reads']].forEach(function (o) {
      kids.appendChild(tapBtn({ class: nk === o[0] ? 'on' : '' }, [o[1]], function () {
        if (room) roomCmd('settings', { no_children: o[0] }); else { SET.noKids = o[0]; keepSet(); }
        Array.prototype.forEach.call(kids.children, function (b) { b.classList.remove('on'); }); this.classList.add('on');
      }));
    });
    body.appendChild(kids);
    if (room) {
      var vl = el('div', { class: 'label', text: 'Speaker volume' + (rs.volume != null ? ' · ' + Math.round(rs.volume * 100) + '%' : '') });
      var vol = el('input', { type: 'range', min: '0', max: '100', step: '5', value: String(rs.volume != null ? Math.round(rs.volume * 100) : 50), 'aria-label': 'Speaker volume' });
      vol.oninput = function () { vl.textContent = 'Speaker volume · ' + vol.value + '%'; };
      vol.onchange = function () { roomCmd('settings', { volume: vol.value / 100 }); };
      if (rs.volume == null) post('/cast_status', { case: S.caseId, speaker: rs.speaker }).then(function (j) {
        if (typeof j.volume === 'number') { vol.value = Math.round(j.volume * 100); vl.textContent = 'Speaker volume · ' + vol.value + '%'; }
        else if (j.error) vl.textContent = 'Speaker volume (speaker not reachable)';
      }).catch(function () {});
      body.appendChild(vl); body.appendChild(vol);
    }
    body.appendChild(el('div', { class: 'label', text: 'Sound effects on this phone' }));
    var fx = el('div', { class: 'seg3', style: { gridTemplateColumns: '1fr 1fr' } });
    [[false, 'Off'], [true, 'Stamp and page sounds']].forEach(function (o) {
      fx.appendChild(tapBtn({ class: !!SET.sfx === o[0] ? 'on' : '' }, [o[1]], function () {
        SET.sfx = o[0]; keepSet(); Array.prototype.forEach.call(fx.children, function (b) { b.classList.remove('on'); }); this.classList.add('on'); if (o[0]) { sfxInit(); sfx('stamp'); }
      }));
    });
    body.appendChild(fx);
    body.appendChild(el('div', { style: { display: 'flex', gap: '10px', marginTop: '18px', flexWrap: 'wrap' } }, [
      tapBtn({ class: 'btn ink' }, [icon('play', 'sm'), 'Test voice'], function () { prime(); speak([{ who: 'narrator', text: 'The fog rolls in over Baker Street. The game is afoot.' }], { label: 'Test voice' }); }),
      tapBtn({ class: 'btn' }, [icon('repeat', 'sm'), 'Repeat last'], function () { prime(); repeatLast(); })]));
    var d = dialog('Sound', body);
  }

  var RULES = [
    'Everyone cooperates. Take turns as lead investigator: pick a lead, find its address in the London Directory (search on the map), and read it. One entry per turn; the casebook then passes to the next player.',
    'Rereading a visited lead, the newspaper and the directory are always free. Rereading a lead after earning the circled letter it asked for is also free.',
    'Addresses in the E, S and QP districts cannot be visited unless a case says so.',
    'Stuck? Visit Sherlock Holmes at 42 NW, or read the questions in Solve: you are probably closer than you think.',
    'When you stop, answer both series of questions, then close the case to read the solution. Score: question points, +5 for each lead fewer than Holmes, −5 for each lead more. Holmes always scores 100.',
    'Cases 1 to 4 stand alone. Cases 5 to 9 lead into case 10, which must be played last; from case 6, earlier 1889 newspapers may help.'
  ];
  var APP_TIPS = [
    'Search a name, shop or street in the bar over the map, or tap the microphone and say it. Tap a block on the map to see who lives there, then Visit.',
    'Each entry you read is read aloud; once it has been read through (or you tap Done reading) it folds into its key facts. Show full text brings it back.',
    'People: question anyone you have met, by voice or by typing. Start with their name and the question goes to them.',
    'Summary writes up everything you know so far. It never spends a lead.',
    'Open /v2/?table on the laptop or a television for a big read-only view of the table.'
  ];
  function helpDialog() {
    var ol = el('ol'); RULES.forEach(function (t) { ol.appendChild(el('li', { text: t })); });
    var ol2 = el('ol'); APP_TIPS.forEach(function (t) { ol2.appendChild(el('li', { text: t })); });
    dialog('How to play', el('div', null, [el('div', { class: 'label', text: 'The rulebook' }), ol, el('div', { class: 'label', text: 'This casebook' }), ol2]));
  }

  // ----- summary: background job on the laptop, polled; last one cached per case so reopening is instant
  function summaryDialog() {
    var key = 'casebook-v2-summary:' + S.caseId;
    var cached = store(key);
    var textEl = el('div', { class: 'summary-text' });
    var meta = el('div', { class: 'stale' });
    var status = el('div');
    var actions = el('div', { style: { display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '16px' } });
    var body = el('div', null, [status, textEl, meta, actions,
      el('p', { class: 'hint', text: 'Built only from the entries you have read, your conversations and your notes. It never costs a lead.' })]);
    var alive = true, ctl = null;
    var d = dialog('Case summary', body, { onClose: function () { alive = false; if (ctl) ctl.abort(); } });
    function show(text, t, note) {
      textEl.innerHTML = '';
      var HEADS = /^(What we're doing here|What we’re doing here|What happened so far|People in the case|Key facts|Still to work out):?$/i;
      text.split(/\r?\n/).forEach(function (line) { if (HEADS.test(line.trim())) textEl.appendChild(el('h4', { text: line.trim().replace(/:$/, '') })); else if (line.trim()) textEl.appendChild(el('p', { text: line })); }); meta.textContent = (t ? 'Written at ' + hhmm(t) : '') + (note ? ' · ' + note : '');
      actions.innerHTML = '';
      actions.appendChild(tapBtn({ class: 'btn ink' }, [icon('play', 'sm'), 'Read aloud'], function () { prime(); speak([{ who: 'narrator', text: text }], { label: 'Case summary' }); }));
      actions.appendChild(tapBtn({ class: 'btn' }, [icon('repeat', 'sm'), 'Write afresh'], function () { run(true); }));
    }
    function progress(started) {
      status.innerHTML = '';
      var bar = el('i'); var secs = el('span', { text: '0 s' });
      status.appendChild(el('p', { class: 'hint' }, ['The casebook clerk is writing up what you know… ', secs, ' (usually 15 to 30 s)']));
      status.appendChild(el('div', { class: 'progress' }, [bar]));
      var tick = setInterval(function () {
        if (!alive || !bar.isConnected) return clearInterval(tick);
        var s = Math.round((Date.now() - started) / 1000); secs.textContent = s + ' s';
        bar.style.width = Math.min(96, s / 30 * 80 + (s > 30 ? (s - 30) / 60 * 16 : 0)) + '%';
      }, 500);
    }
    async function run(fresh) {
      var started = Date.now(), deadline = started + 90000;
      progress(started);
      var first = true;
      while (alive) {
        if (Date.now() > deadline) return fail('No answer after 90 seconds. The laptop may be busy or asleep.');
        ctl = new AbortController();
        var to = setTimeout(function () { ctl.abort(); }, 20000);
        var j;
        try { j = await post('/summary_job', { case: S.caseId, fresh: fresh && first }, { signal: ctl.signal }); }
        catch (e) { clearTimeout(to); if (!alive) return; if (e.name === 'AbortError') { first = false; continue; } return fail(e.message); }
        clearTimeout(to); first = false;
        if (j.text) { status.innerHTML = ''; store(key, { text: j.text, t: j.t }); show(j.text, j.t); return; }
        if (j.last && !textEl.textContent) show(j.last, j.last_t, 'an update is being written');
        await new Promise(function (r) { setTimeout(r, 2000); });
      }
    }
    function fail(msg) {
      status.innerHTML = '';
      status.appendChild(el('p', { class: 'err', text: msg }));
      status.appendChild(el('button', { class: 'btn brass', onclick: function () { run(false); } }, [icon('repeat', 'sm'), 'Try again']));
    }
    if (cached && cached.text) show(cached.text, cached.t, 'checking for anything newer');
    run(false);
  }

  function menuDialog() {
    var list = el('div', { class: 'menu-list' });
    function item(ic, label, sub, fn) { list.appendChild(el('button', { onclick: function () { d.close(); fn(); } }, [icon(ic), el('span', null, [label, sub ? el('small', { text: sub }) : null])])); }
    item('scroll', 'Case summary', 'What you know so far, written up', summaryDialog);
    item('repeat', 'Repeat', 'Read the last thing again', function () { prime(); repeatLast(); });
    item('speaker', 'Sound', 'Output: ' + speakerName() + (noKids() ? " · children's voices off" : ''), soundDialog);
    item('pass', 'Pass the casebook', 'Hand the lead investigator role on', passTurn);
    item('user', 'Playing as ' + (ME ? ME.name : '…'), 'Change your name or colour', function () { whoDialog(function () { renderTop(); }); });
    item('help', 'How to play', 'The rulebook and this casebook', helpDialog);
    item('tv', 'Table view', 'Big screen for the laptop or a television', function () { location.href = '/v2/?table&case=' + encodeURIComponent(S.caseId); });
    item('cases', 'All cases', 'Back to the case shelf', function () { S.caseId = null; keep(); home(); });
    var d = dialog('Casebook', list);
  }

  async function passTurn() {
    try { S.st = await post('/pass', { case: S.caseId }); toast('The casebook passes to ' + ((S.st.turn && S.st.turn.lead) || 'the next player') + '.'); render(); }
    catch (e) { toast(e.message); }
  }

  // ================================================================== home (case shelf)
  async function home() {
    if (reader.local) stopLocal(); teardownMap();
    var root = $('#root'); root.innerHTML = ''; document.body.classList.remove('table-mode');
    var inner = el('div', { class: 'home-inner' });
    root.appendChild(el('div', { class: 'home' }, [inner]));
    var crest = el('div', { class: 'crest' }); crest.innerHTML = crestSvg();
    crest.appendChild(el('h1', { text: 'Baker Street Casebook' }));
    inner.appendChild(crest);
    inner.appendChild(el('p', { class: 'lede', text: 'A companion for Consulting Detective. The Irregulars gather under the arch; Mr Holmes has work for you.' }));
    var sk = el('div', null, [el('div', { class: 'skel', style: { height: '14px', width: '30%', margin: '26px 0 12px' } }), el('div', { class: 'skel paperish', style: { height: '86px', marginBottom: '12px' } }), el('div', { class: 'skel paperish', style: { height: '86px' } })]);
    inner.appendChild(sk);
    var j; try { j = await post('/cases'); } catch (e) { sk.remove(); inner.appendChild(el('p', { class: 'err', text: 'The laptop is not answering: ' + e.message })); inner.appendChild(tapBtn({ class: 'btn brass' }, ['Try again'], home)); return; }
    sk.remove();
    var lastCamp = null;
    j.cases.forEach(function (c) {
      if (c.campaign !== lastCamp) { inner.appendChild(el('div', { class: 'shelf-label', text: c.campaign || 'Cases' })); lastCamp = c.campaign; }
      inner.appendChild(el('button', { class: 'dossier', onclick: function () {
        S.caseId = c.id; S.tab = wide.matches ? 'book' : 'map'; keep();
        if (TABLE) { history.replaceState(null, '', '/v2/?table&case=' + encodeURIComponent(c.id)); }
        openCase();
      } }, [el('b', { text: c.title }), el('small', { text: c.subtitle }), c.campaign === 'Practice' ? el('span', { class: 'tag', text: 'Practice case · try everything here' }) : null, el('span', { class: 'chev' }, [icon('back')])]));
    });
    $('.dossier .chev svg') && Array.prototype.forEach.call(inner.querySelectorAll('.chev svg'), function (s) { s.style.transform = 'scaleX(-1)'; });
    if (!j.cases.length) inner.appendChild(el('p', { class: 'hint', text: 'No cases yet. Add one under cases/.' }));
    var foot = el('div', { class: 'home-foot' });
    if (!TABLE) foot.appendChild(el('button', { class: 'chipbtn', onclick: function () { whoDialog(home); } }, ME ? [el('span', { class: 'dot', style: { background: ME.color } }), 'Playing as ' + ME.name] : [icon('user', 'sm'), "Who's playing?"]));
    foot.appendChild(el('button', { class: 'chipbtn', onclick: helpDialog }, [icon('help', 'sm'), 'How to play']));
    if (!TABLE) foot.appendChild(el('a', { class: 'chipbtn', href: '/v2/?table', style: { textDecoration: 'none' } }, [icon('tv', 'sm'), 'Table view']));
    foot.appendChild(el('a', { class: 'chipbtn', href: '/', style: { textDecoration: 'none' } }, ['Classic casebook']));
    inner.appendChild(foot);
    if (!ME && !TABLE) whoDialog(home);
  }

  // ================================================================== game shell
  var G = {};   // DOM of the game screen
  async function openCase() {
    var root = $('#root'); root.innerHTML = '';
    root.appendChild(el('div', { class: 'game' }, [el('div', { class: 'topbar' }, [el('div', { class: 'skel', style: { height: '22px', width: '55%', marginLeft: '50px' } })]),
      el('div', { class: 'panel', style: { display: 'block' } }, [el('div', { class: 'panel-inner' }, [el('div', { class: 'skel', style: { height: '30px', width: '60%', marginBottom: '18px' } }), el('div', { class: 'skel paperish', style: { height: '220px', marginBottom: '16px' } }), el('div', { class: 'skel paperish', style: { height: '160px' } })])])]));
    try { S.st = await post('/state', { case: S.caseId }); }
    catch (e) { S.caseId = null; keep(); return home(); }
    S.rev = undefined; S.logSeen = lastLogT(S.st);
    S.dir = S.dir || null;
    buildShell();
    if (!ME && !TABLE) whoDialog(function () { renderTop(); });
  }
  function lastLogT(st) { var l = (st && st.log) || []; return l.length ? l[l.length - 1].t : 0; }

  function buildShell() {
    var root = $('#root'); root.innerHTML = '';
    document.body.classList.toggle('table-mode', TABLE);
    if (wide.matches && S.tab === 'map') S.tab = 'book';
    if (TABLE) S.tab = 'table';
    G.game = el('div', { class: 'game' });
    G.map = el('div', { id: 'map' });
    G.top = el('header', { class: 'topbar' });
    G.search = el('div', { class: 'search' });
    G.ctl = el('div', { class: 'mapctl' });
    G.panel = el('section', { class: 'panel', 'aria-live': 'off' });
    G.sheet = el('section', { class: 'sheet away', 'aria-label': 'Block' });
    G.player = el('div', { class: 'player', id: 'player', hidden: 'hidden' });
    G.tabs = el('nav', { class: 'tabs', 'aria-label': 'Sections' });
    G.hint = el('div', { class: 'maphint', hidden: 'hidden' });
    [G.map, el('div', { class: 'map-vignette' }), G.search, G.ctl, G.hint, G.sheet, G.panel, G.player, G.tabs, G.top].forEach(function (x) { G.game.appendChild(x); });
    root.appendChild(G.game);
    buildSearch(); buildMapCtl();
    initMap();
    render();
  }

  function render() {
    if (!S.st || !G.game) return;
    renderTop(); renderTabs(); renderPanel(); renderMarkers(); if (S.sheet) renderSheet(S.sheet, true); nowPlaying();
  }

  // ---------------------------------------------------------------- top bar
  function renderTop() {
    if (!G.top) return;
    var st = S.st, t = G.top; t.innerHTML = '';
    if (!TABLE) t.appendChild(el('button', { class: 'iconbtn', 'aria-label': 'All cases', onclick: function () { S.caseId = null; keep(); home(); } }, [icon('back')]));
    var letters = el('span', { class: 'letters' });
    (st.letters || []).forEach(function (L) { letters.appendChild(el('span', { class: 'circ', text: L, title: 'Circled letter ' + L })); });
    var turn = st.turn && st.turn.lead;
    var m = el('div', { class: 'm' }, [
      el('span', { class: 'leads' }, [el('b', { text: String(st.leads) }), ' lead' + (st.leads === 1 ? '' : 's')]),
      st.penalty ? el('span', { text: '· −' + st.penalty }) : null,
      (st.letters || []).length ? letters : null,
      turn ? el('span', { text: '· ' + turn + (ME && turn === ME.name ? ' (you)' : '') + ' leads' }) : null]);
    t.appendChild(el('div', { class: 'titleblock' }, [el('div', { class: 't', text: st.title }), m]));
    var av = el('div', { class: 'avatars', title: 'At the table' });
    var on = (S.online || []).slice();
    if (ME && !TABLE && !on.some(function (p) { return p.name === ME.name; })) on.unshift(ME);
    on.slice(0, 5).forEach(function (p) {
      av.appendChild(el('span', { class: 'av' + (ME && p.name === ME.name ? ' me' : '') + (turn === p.name ? ' lead' : ''), style: { background: p.color || '#8f9583' }, title: p.name + (turn === p.name ? ' (lead investigator)' : ''), text: initials(p.name).slice(0, 1) }));
    });
    t.appendChild(av);
    if (TABLE) return;
    t.appendChild(el('button', { class: 'iconbtn top-desk', 'aria-label': 'Case summary', title: 'Case summary', onclick: summaryDialog }, [icon('scroll')]));
    t.appendChild(el('button', { class: 'iconbtn', 'aria-label': 'Repeat', title: 'Repeat the last reading', onclick: function () { prime(); repeatLast(); } }, [icon('repeat')]));
    t.appendChild(el('button', { class: 'iconbtn', 'aria-label': 'Sound', title: 'Sound: ' + speakerName(), onclick: soundDialog }, [icon('speaker')]));
    t.appendChild(el('button', { class: 'iconbtn top-desk', 'aria-label': 'How to play', title: 'How to play', onclick: helpDialog }, [icon('help')]));
    t.appendChild(el('button', { class: 'iconbtn', 'aria-label': 'More', title: 'More', onclick: menuDialog }, [icon('more')]));
  }

  // ---------------------------------------------------------------- tabs
  function tabList() {
    var st = S.st;
    return [['map', 'Map', 'map'], ['book', 'Casebook', 'book'], ['people', 'People', 'people']]
      .concat(st.newspaper && st.newspaper.length ? [['paper', 'Paper', 'paper']] : [])
      .concat([['dir', 'Directory', 'directory'], ['notes', 'Notes', 'quill'], ['solve', st.closed ? 'Solution' : 'Solve', 'solve']]);
  }
  function renderTabs() {
    if (TABLE) { G.tabs.hidden = true; return; }
    G.tabs.innerHTML = '';
    var unread = unreadCount();
    tabList().forEach(function (t) {
      var b = el('button', { class: 'tab' + (S.tab === t[0] ? ' on' : ''), 'data-tab': t[0], 'aria-current': S.tab === t[0] ? 'page' : null, onclick: function () { setTab(t[0]); } }, [icon(t[2]), el('span', { text: t[1] })]);
      if (t[0] === 'book' && unread) b.appendChild(el('span', { class: 'badge', text: String(unread) }));
      G.tabs.appendChild(b);
    });
  }
  function setTab(tab, keepScroll) {
    if (wide.matches && tab === 'map') tab = 'book';
    var changed = S.tab !== tab;
    S.tab = tab; keep(); renderTabs(); renderPanel(!keepScroll && changed);
    if (changed && !wide.matches) G.panel.classList.add('enter');
    if (tab === 'map' && MAP.map) setTimeout(function () { MAP.map.invalidateSize(); }, 50);
  }

  // ---------------------------------------------------------------- panel
  function renderPanel(scrollTop) {
    var showMap = S.tab === 'map' && !wide.matches;
    G.panel.hidden = showMap;
    G.search.hidden = !showMap && !wide.matches;
    G.ctl.hidden = !showMap && !wide.matches;
    if (!showMap && !wide.matches) closeSheet(true);
    G.panel.classList.remove('enter');
    // remember each tab's scroll position, so leaving the newspaper (or any tab) and coming back lands where you were
    S.pos = S.pos || {};
    if (!G.panel._posWatch) {
      G.panel._posWatch = true;
      G.panel.addEventListener('scroll', function () { if (!G.panel._building && S.tab !== 'map') S.pos[S.caseId + '|' + S.tab] = G.panel.scrollTop; }, { passive: true });
    }
    if (showMap) { G.panel.innerHTML = ''; return; }
    var y = G.panel.scrollTop;
    G.panel._building = true;
    G.panel.innerHTML = '';
    var inner = el('div', { class: 'panel-inner' });
    G.panel.appendChild(inner);
    ({ book: bookPanel, people: peoplePanel, paper: paperPanel, dir: dirPanel, notes: notesPanel, solve: solvePanel, table: tablePanel })[S.tab](inner);
    G.panel.scrollTop = scrollTop ? (S.pos[S.caseId + '|' + S.tab] || 0) : y;
    G.panel._building = false;
  }
  function panelHead(title, sub, right) {
    return el('div', { class: 'ph' }, [el('div', null, [el('h2', { text: title }), sub ? el('p', { text: sub }) : null]), right || null]);
  }
  function sec(text) { return el('div', { class: 'sec', text: text }); }

  // ================================================================== casebook entries
  var READ = {};
  function readStore() { return 'casebook-v2-read:' + S.caseId; }
  function loadRead() { READ = store(readStore()) || {}; }
  function entryKey(v) { return v ? v.code + '|' + (v.opt || '') : 'intro'; }
  function entrySig(segs, facts) { return (segs || []).length + ':' + (facts || []).length + ':' + (segs || []).map(function (s) { return (s.text || '').length; }).reduce(function (a, b) { return a + b; }, 0); }
  function isRead(key, sig) { return READ[key] === sig; }
  function markRead(key, sig) { loadRead(); READ[key] = sig; store(readStore(), READ); }
  function unreadCount() {
    if (!S.st) return 0; loadRead();
    return S.st.visited.filter(function (v) { return (v.facts || []).length && !isRead(entryKey(v), entrySig(v.segments, v.facts)); }).length;
  }
  var EXPANDED = {};

  // segments -> paragraphs, with a list of speakable items (one paragraph may hold narration and a character's words)
  // paragraphs are never tap-to-play (iOS fires a click when a scroll ends); each has a small explicit play-from-here button
  function fromHere(items, i) {
    return tapBtn({ class: 'pplay', 'aria-label': 'Read aloud from here', title: 'Read aloud from here' }, [icon('play', 'sm')],
      function (e) { e.stopPropagation(); prime(); speak(items.slice(i), items.opts); });
  }
  function segBody(segs, items) {
    var body = el('div', { class: 'entry-body' });
    var cur = null, curP = null;
    segs.forEach(function (s) {
      if (s.kind === 'note') { body.appendChild(el('div', { class: 'gnote' }, [icon('note', 'sm'), el('span', { text: s.text })])); cur = null; return; }
      if (s.kind === 'img') { body.appendChild(el('img', { class: 'pic', src: '/case-files/' + S.caseId + '/' + s.text, alt: '' })); cur = null; return; }
      if (s.kind === 'doc') {
        var d0 = el('div', { class: 'seg doc', text: s.text }); body.appendChild(d0);
        if (!TABLE) d0.appendChild(fromHere(items, items.length));
        items.push({ who: 'narrator', text: s.text, el: d0 });
        cur = null; return;
      }
      if (!cur || s.p !== curP) {
        cur = el('div', { class: 'seg' }); curP = s.p; body.appendChild(cur);
        if (!TABLE) cur.appendChild(fromHere(items, items.length));
      }
      if (s.who !== 'narrator') {
        cur.classList.add('said'); cur.style.setProperty('--c', colorOf(s.who));
        if (!cur._who) { cur.insertBefore(el('span', { class: 'who', text: charOf(s.who).name + (charOf(s.who).child && noKids() ? ' · read by the narrator' : '') }), cur.firstChild); cur._who = true; }
      }
      if (cur._n) cur.appendChild(document.createTextNode(' '));
      cur.appendChild(el('span', { class: s.who === 'narrator' && cur._who ? 'narr' : '', text: s.text }));
      cur._n = (cur._n || 0) + 1;
      items.push({ who: s.who, text: s.text, el: cur });
    });
    return body;
  }
  function factList(facts) {
    var ul = el('ul', { class: 'facts' });
    facts.forEach(function (f) {
      var li = el('li', null, [f.t]);
      if (f.who && f.who.length) {
        var w = el('span', { class: 'whos' });
        f.who.slice(0, 3).forEach(function (k) { if (S.st.characters[k]) w.appendChild(el('span', { class: 'pdot', title: charOf(k).name, style: { background: colorOf(k), marginRight: '0' } })); });
        li.appendChild(w);
      }
      ul.appendChild(li);
    });
    return ul;
  }
  var DIST_SPOKEN = { NW: 'North West', WC: 'West Central', EC: 'East Central', SW: 'South West', SE: 'South East', E: 'East', S: 'South', QP: "Queen's Park" };
  function spokenCode(code) { var m = /^(\d+)([A-Z]+)$/.exec(code || ''); return m ? m[1] + ' ' + (DIST_SPOKEN[m[2]] || m[2]) : code; }
  // the key facts of one page, as one narrator reading
  function factsText(v) {
    var facts = (v ? v.facts : S.st.intro_facts) || [];
    var head = v ? spokenCode(v.code) + ', ' + (v.name || '') + (v.label ? ', ' + v.label : '') + '.' : 'How the case began.';
    return head + ' ' + facts.map(function (f) { var t = f.t.trim(); return /[.!?]$/.test(t) ? t : t + '.'; }).join(' ');
  }
  function readSummaryOf(list, label) {
    var items = list.filter(function (v) { return ((v ? v.facts : S.st.intro_facts) || []).length; }).map(function (v) { return { who: 'narrator', text: factsText(v) }; });
    if (!items.length) return toast('No key facts yet: they appear once the laptop has them for the pages you have read.');
    prime(); speak(items, { label: label });
  }

  // one casebook page: a visited entry (v) or the intro (v = null)
  function entryCard(v, opts) {
    opts = opts || {};
    var segs = v ? v.segments : S.st.intro, facts = (v ? v.facts : S.st.intro_facts) || [];
    var key = entryKey(v), sig = entrySig(segs, facts);
    var hasFacts = facts.length > 0 && !opts.full;
    var read = hasFacts && isRead(key, sig);
    var folded = read && !EXPANDED[key];
    var card = el('article', { class: 'paper entry' + (read ? ' read' : '') + (folded ? ' folded' : ''), 'data-key': key });
    var items = []; var title = v ? ((v.name || prettyCode(v.code)) + (v.label ? ' — ' + v.label : '')) : 'The case begins';
    var label = v ? prettyCode(v.code) + ' · ' + (v.name || '') : 'The case begins';
    items.opts = { label: label, onDone: hasFacts ? function () { markRead(key, sig); var c = G.panel && G.panel.querySelector('[data-key="' + key + '"]'); if (c) refreshCard(c, v, opts); renderTabs(); } : null };
    var badge;
    if (v) { var m = /^(\d+)([A-Z]+)$/.exec(v.code); badge = el('div', { class: 'code' }, m ? [m[1], el('small', { text: m[2] })] : [v.code]); }
    else { badge = el('div', { class: 'code intro' }); badge.innerHTML = crestSvg(); }
    var meta = el('div', { class: 'meta' });
    if (v && v.by) meta.appendChild(el('span', null, [pdot(v.by), 'Read by ' + v.by + (v.t ? ' · ' + hhmm(v.t) : '')]));
    else if (v && v.t) meta.appendChild(el('span', { text: 'Read at ' + hhmm(v.t) }));
    if (!v && S.st.subtitle) meta.appendChild(el('span', { text: S.st.subtitle }));
    if (read) meta.appendChild(el('span', { class: 'readmark' }, [icon('check', 'sm'), 'Read']));
    var play = folded
      ? tapBtn({ class: 'playbtn', 'aria-label': 'Read the key facts aloud', title: 'Read the key facts aloud' }, [icon('play', 'sm')], function () { readSummaryOf([v], label + ' · key facts'); })
      : tapBtn({ class: 'playbtn', 'aria-label': 'Read aloud', title: 'Read aloud' }, [icon('play', 'sm')], function () { prime(); speak(items, items.opts); });
    card.appendChild(el('div', { class: 'entry-head' }, [badge, el('div', { class: 'entry-title' }, [el('h3', { text: title }), meta]), TABLE ? null : play]));
    var foot = el('div', { class: 'entry-foot' });
    if (folded) {
      card.appendChild(factList(facts));
      foot.appendChild(tapBtn({ class: 'btn ghost sm' }, [icon('unfold', 'sm'), 'Show full text'], function () { EXPANDED[key] = true; refreshCard(card, v, opts); }));
      if (!TABLE) foot.appendChild(tapBtn({ class: 'btn ghost sm' }, [icon('play', 'sm'), 'Read summary'], function () { readSummaryOf([v], label + ' · key facts'); }));
    } else {
      card.appendChild(segBody(segs, items));
      if (hasFacts && !read && !TABLE) foot.appendChild(tapBtn({ class: 'btn sm' }, [icon('check', 'sm'), 'Done reading'], function () {
        if (reader.local && reader.lastItems === items) stopLocal();
        markRead(key, sig); EXPANDED[key] = false; refreshCard(card, v, opts); renderTabs(); }));
      if (read) foot.appendChild(tapBtn({ class: 'btn ghost sm' }, [icon('fold', 'sm'), 'Fold to key facts'], function () { EXPANDED[key] = false; refreshCard(card, v, opts); }));
    }
    if (v && v.options && v.options.length) {
      var o = el('div', { class: 'opts' });
      v.options.forEach(function (op) {
        var done = S.st.visited.some(function (x) { return x.code === v.code && x.opt === op.key; });
        o.appendChild(tapBtn({ class: 'btn' + (done ? '' : ' brass'), disabled: TABLE ? 'disabled' : null },
          [el('span', { text: op.label }), done ? icon('check', 'sm') : el('span', { text: '1 lead', style: { fontWeight: 500, opacity: .75 } })], function () { go(v.code, op.key); }));
      });
      card.appendChild(o);
    }
    if (foot.children.length) card.appendChild(foot);
    card._items = items;
    if (S.focus === key) card.classList.add('focus');
    return card;
  }
  function refreshCard(card, v, opts) {
    if (!card.isConnected) return;
    var n = entryCard(v, opts); card.replaceWith(n);
    var pr = G.panel && G.panel.getBoundingClientRect(), r = n.getBoundingClientRect();
    if (pr && r.top < pr.top) scrollToTop(n);
    return n;
  }
  // vertical scrolling inside the panel only (never sideways, never the page)
  function scrollToTop(node) {
    var pnl = G.panel; if (!pnl || !node) return;
    pnl.scrollTop += node.getBoundingClientRect().top - pnl.getBoundingClientRect().top - 12;
  }
  function scrollToVisible(node) {
    var pnl = node.closest('.panel'); if (!pnl) return;
    var r = node.getBoundingClientRect(), pr = pnl.getBoundingClientRect();
    var bottomGap = 110;
    if (r.top < pr.top + 10) pnl.scrollTo({ top: pnl.scrollTop + r.top - pr.top - 20, behavior: 'smooth' });
    else if (r.bottom > pr.bottom - bottomGap) pnl.scrollTo({ top: pnl.scrollTop + Math.min(r.top - pr.top - 20, r.bottom - pr.bottom + bottomGap), behavior: 'smooth' });
  }

  function feedLine(a) {
    var who = a.who || 'Someone', txt;
    if (a.what === 'read') txt = who + ' read ' + prettyCode(a.code) + (a.name ? ' · ' + a.name : '') + (a.label ? ' (' + a.label + ')' : '');
    else if (a.what === 'talk') txt = who + ' questioned ' + (a.name || a.char);
    else if (a.what === 'accuse') txt = who + ' accused ' + a.name + (a.ok ? ', correctly' : ', wrongly (−10)');
    else if (a.what === 'pass') txt = who + ' passed the casebook to ' + a.to;
    else if (a.what === 'close') txt = who + ' closed the case';
    else txt = who + ' ' + a.what;
    return txt;
  }
  function feed(n) {
    var log = (S.st.log || []).slice().reverse();
    var ul = el('ul', { class: 'feed' });
    log.slice(0, n).forEach(function (a) {
      ul.appendChild(el('li', null, [el('time', { text: hhmm(a.t) }), pdot(a.who), el('span', { text: feedLine(a) })]));
    });
    return log.length ? ul : null;
  }

  function turnPlate() {
    var lead = S.st.turn && S.st.turn.lead;
    if (!lead && (S.online || []).length < 2) return null;
    var mine = ME && lead === ME.name;
    return el('div', { class: 'turn' }, [
      el('span', { class: 'av', style: { background: lead ? playerColor(lead) : '#555', width: '34px', height: '34px', fontSize: '15px' }, text: lead ? initials(lead).slice(0, 1) : '?' }),
      el('div', { class: 'who' }, [el('small', { text: 'Lead investigator' }), el('b', { text: lead ? (mine ? 'You, ' + lead : lead) : 'Nobody yet' })]),
      TABLE ? null : el('button', { class: 'btn sm', onclick: passTurn }, [icon('pass', 'sm'), lead ? 'Pass' : 'Take it'])]);
  }

  function bookPanel(b) {
    var st = S.st;
    loadRead();
    b.appendChild(panelHead(st.title, st.subtitle));
    var tp = turnPlate(); if (tp) b.appendChild(tp);
    var f = feed(4);
    if (f) {
      b.appendChild(sec('At the table'));
      b.appendChild(f);
      if ((st.log || []).length > 4) b.appendChild(el('button', { class: 'btn ghost sm feed-more', onclick: function () {
        var all = feed(50); dialog('Activity', el('div', null, [all])); } }, ['All activity']));
    }
    var vis = st.visited.slice().reverse();
    b.appendChild(sec(vis.length ? 'Leads followed' : 'Your first lead'));
    if (vis.some(function (v) { return (v.facts || []).length; }) && !TABLE) {
      var chron = st.visited.slice();
      b.appendChild(el('div', { class: 'booktools' }, [
        tapBtn({ class: 'btn sm ink' }, [icon('play', 'sm'), 'Read the summary'], function () { readSummaryOf([null].concat(chron), 'Summary of the leads'); }),
        tapBtn({ class: 'btn sm' }, [icon('fold', 'sm'), 'Collapse all'], function () {
          [null].concat(chron).forEach(function (v) { var f = (v ? v.facts : st.intro_facts) || []; if (f.length) { markRead(entryKey(v), entrySig(v ? v.segments : st.intro, f)); EXPANDED[entryKey(v)] = false; } });
          renderPanel(); renderTabs(); }),
        tapBtn({ class: 'btn sm' }, [icon('unfold', 'sm'), 'Expand all'], function () { [null].concat(chron).forEach(function (v) { EXPANDED[entryKey(v)] = true; }); renderPanel(); })]));
    }
    if (!vis.length) b.appendChild(el('p', { class: 'hint', text: 'Read how the case begins below, then search a name or tap a block on the map and visit it.' }));
    vis.forEach(function (v) { b.appendChild(entryCard(v)); });
    b.appendChild(sec('The case begins'));
    b.appendChild(entryCard(null));
  }

  // ================================================================== people
  function peoplePanel(b) {
    var st = S.st, met = st.met;
    b.appendChild(panelHead('People', 'Question anyone you have met, by voice or by typing.'));
    if (!met.length) { b.appendChild(el('p', { class: 'hint', text: 'You have not met anyone yet. Follow a lead first.' })); return; }
    if (met.indexOf(S.who) === -1) S.who = met[met.length - 1];
    var strip = el('div', { class: 'cast-strip', role: 'tablist' });
    met.forEach(function (k) {
      strip.appendChild(el('button', { class: 'person' + (k === S.who ? ' on' : ''), role: 'tab', 'aria-selected': k === S.who ? 'true' : 'false', onclick: function () { S.who = k; keep(); renderPanel(); } },
        [face(k), el('span', { text: charOf(k).name })]));
    });
    b.appendChild(strip);
    setTimeout(function () { var on = strip.querySelector('.on'); if (on && on.scrollIntoView) strip.scrollLeft = on.offsetLeft - 20; }, 0);
    var who = S.who, ch = charOf(who);
    var card = el('div', { class: 'paper' });
    var talks = st.talks[who] || [];
    var lastReply = talks.filter(function (m) { return m.from !== 'you'; }).pop();
    card.appendChild(el('div', { class: 'profile' }, [face(who, 'lg'), el('div', { style: { flex: 1, minWidth: 0 } }, [el('h3', { text: ch.name }), ch.role ? el('p', { text: ch.role }) : null]),
      lastReply ? tapBtn({ class: 'playbtn', 'aria-label': 'Repeat ' + ch.name, title: 'Repeat the last answer' }, [icon('repeat', 'sm')], function () { prime(); speak([{ who: who, text: lastReply.text }], { label: ch.name }); }) : null]));
    if (ch.child) card.querySelector('.profile p, .profile h3').after(el('p', { style: { font: '13px var(--f-ui)', color: 'var(--text-dim)', margin: '4px 0 0' }, text: noKids() ? "Child · children's voices are off, the narrator reads for them" : 'Child' }));
    var pf = (st.people_facts || {})[who] || [];
    if (pf.length) {
      card.appendChild(el('div', { class: 'label', style: { font: '600 13px var(--f-ui)', color: '#6b5025', margin: '16px 0 0' }, text: 'What we know' }));
      var ul = el('ul', { class: 'facts' });
      pf.forEach(function (f) { ul.appendChild(el('li', null, [f.t, el('span', { class: 'src', text: f.code === 'intro' ? 'intro' : prettyCode(f.code) })])); });
      card.appendChild(ul);
    }
    b.appendChild(card);
    var chat = el('div', { class: 'chat' });
    function bubble(m) {
      var mine = m.from === 'you';
      var d = el('div', { class: 'bub ' + (mine ? 'you' : 'them') + (m.thinking ? ' thinking' : '') });
      if (mine) d.appendChild(el('span', { class: 't' }, [m.by ? pdot(m.by) : null, (m.by ? m.by : 'The Irregulars') + ' asked']));
      else { d.style.setProperty('--c', colorOf(m.from)); d.appendChild(el('span', { class: 't' }, [charOf(m.from).name, m.thinking ? null : tapBtn({ class: 'bplay', 'aria-label': 'Hear this again' }, [icon('play', 'sm')], function () { prime(); speak([{ who: m.from, text: m.text }], { label: charOf(m.from).name }); })])); }
      d.appendChild(document.createTextNode(m.text));
      chat.appendChild(d); return d;
    }
    talks.slice(-40).forEach(bubble);
    if (!talks.length) chat.appendChild(el('p', { class: 'hint', text: 'No questions yet. Ask ' + ch.name.split(' ')[0] + ' anything; tap an answer to hear it again.' }));
    b.appendChild(chat);

    function got(j, typed) {
      if (j.error && !j.reply) { toast(j.error); return; }
      var t = st.talks; (t[j.who] = t[j.who] || []).push({ from: 'you', text: j.heard || typed, by: ME && ME.name }, { from: j.who, text: j.reply });
      if (j.who !== S.who) { S.who = j.who; keep(); }
      renderPanel(); G.panel.scrollTop = G.panel.scrollHeight;
      speak([{ who: j.who, text: j.reply }], { label: charOf(j.who).name, mode: 'queue' });
    }
    var mic = el('button', { class: 'bigmic', type: 'button' });
    recorder(mic, { idle: 'Ask', rec: 'Send', work: 'Thinking' }, async function (blob) {
      got(await postAudio('/talk', { case: S.caseId, who: S.who }, blob));
    });
    var ti = el('input', { type: 'text', placeholder: 'Or type a question for ' + ch.name.split(' ')[0] + '…', enterkeyhint: 'send', 'aria-label': 'Question' });
    var form = el('form', { class: 'field', onsubmit: async function (e) {
      e.preventDefault(); var text = ti.value.trim(); if (!text) return; ti.value = ''; ti.blur(); prime();
      var p = chat.querySelector('p.hint'); if (p) p.remove();
      bubble({ from: 'you', text: text, by: ME && ME.name }); var think = bubble({ from: who, text: ch.name.split(' ')[0] + ' is thinking', thinking: true }); think.classList.add('dots');
      G.panel.scrollTop = G.panel.scrollHeight;
      try { var j = await post('/talk', { case: S.caseId, who: who, text: text }); got(j, text); }
      catch (err) { think.remove(); toast(err.message); }
    } }, [ti, el('button', { class: 'iconbtn', type: 'submit', 'aria-label': 'Ask', style: { color: 'var(--brass-hi)' } }, [icon('send')])]);
    b.appendChild(el('div', { class: 'askbar' }, [el('div', { class: 'askrow' }, [mic, form]),
      el('p', { class: 'hint', style: { margin: '10px 4px 0', fontSize: '14px' }, text: 'Start with a name ("Maggie, did you…") and the question goes to that person.' })]));
  }

  // ================================================================== newspaper
  function paperPanel(b) {
    b.appendChild(panelHead('Newspaper', 'Free to read at any time.'));
    var items = [];
    var page = el('div', { class: 'news' }, [el('div', { class: 'mast' }, [el('h3', { text: S.st.newspaper_title || 'Newspaper' }), el('small', { text: 'London' })]), segBody(S.st.newspaper, items)]);
    b.appendChild(el('div', { style: { display: 'flex', justifyContent: 'flex-end', margin: '-4px 0 10px' } }, [
      tapBtn({ class: 'btn sm' }, [icon('play', 'sm'), 'Read aloud'], function () { prime(); speak(items, { label: S.st.newspaper_title }); })]));
    b.appendChild(page);
  }

  // ================================================================== notes
  function notesPanel(b) {
    var st = S.st;
    b.appendChild(panelHead('Notes', st.notes_by ? 'Last written by ' + st.notes_by.by + ' at ' + hhmm(st.notes_by.t) + '. Shared with everyone.' : 'Shared with everyone at the table; saved on the laptop as you type.'));
    var ta = el('textarea', { class: 'ledger', placeholder: 'Clues, names, times, suspicions…', 'aria-label': 'Notes' }); ta.value = st.notes || '';
    var t; ta.oninput = function () { clearTimeout(t); t = setTimeout(function () { S.st.notes = ta.value; post('/notes', { case: S.caseId, notes: ta.value }).catch(function () {}); }, 600); };
    b.appendChild(ta);
    b.appendChild(sec('Start over'));
    b.appendChild(el('p', { class: 'hint', text: 'Forget every lead, conversation and answer for this case. A backup is kept on the laptop.' }));
    b.appendChild(el('button', { class: 'btn', onclick: async function () {
      if (!confirm('Reset "' + st.title + '" for everyone? (A backup is kept.)')) return;
      S.st = await post('/reset', { case: S.caseId }); localStorage.removeItem(readStore()); localStorage.removeItem('casebook-v2-summary:' + S.caseId); setTab('book', false); render();
    } }, [icon('reset', 'sm'), 'Reset this case']));
  }

  // ================================================================== solve
  function solvePanel(b) {
    var st = S.st;
    if (st.closed) return solvedPanel(b);
    b.appendChild(panelHead('Solve', 'When you think you have it, answer the questions and close the case.'));
    if (st.accuse_rule) {
      b.appendChild(sec('Accuse'));
      var ac = el('div', { class: 'paper' });
      ac.appendChild(el('p', { style: { font: '17px/1.5 var(--f-text)', margin: '0 0 12px' }, text: st.accuse_rule }));
      var who = el('input', { type: 'text', placeholder: 'First name of the culprit', 'aria-label': 'First name', autocomplete: 'off' });
      ac.appendChild(el('form', { style: { display: 'flex', gap: '8px' }, onsubmit: async function (e) {
        e.preventDefault(); prime();
        var n = who.value.trim();
        if (!n || !confirm('Accuse "' + n + '"? A wrong accusation costs 10 points.')) return;
        try {
          var j = await post('/accuse', { case: S.caseId, name: n });
          S.st = j.state;
          if (j.ok) { S.focus = j.code + '|'; setTab('book', true); render(); toast('Correct! ' + j.how + ' → ' + j.code, 6000); readFocused(); }
          else { render(); toast('Wrong: ' + j.how + ' → ' + j.code + ' is not it. −10 points.', 7000); }
        } catch (err) { toast(err.message); }
      } }, [el('div', { class: 'field' }, [who]), el('button', { class: 'btn wax', type: 'submit' }, [icon('accuse', 'sm'), 'Accuse'])]));
      (st.accusations || []).forEach(function (a) {
        ac.appendChild(el('div', { class: 'mark ' + (a.ok ? 'ok' : 'no'), text: (a.ok ? 'Right: ' : 'Wrong: ') + a.name + ' (' + a.how + ' → ' + a.code + ')' + (a.by ? ' · ' + a.by : '') }));
      });
      b.appendChild(ac);
    }
    b.appendChild(sec('Questions'));
    if (!st.questions.length) { b.appendChild(el('p', { class: 'hint', text: st.questions_note || 'No questions are unlocked yet.' })); return; }
    var card = el('div', { class: 'paper' }), lastPart = null;
    st.questions.forEach(function (q) {
      if (q.part && q.part !== lastPart) { card.appendChild(el('div', { class: 'label', style: { font: '600 14px var(--f-ui)', color: '#6b5025', margin: '14px 0 0' }, text: (st.part_titles && st.part_titles[q.part]) || ('Part ' + q.part) })); lastPart = q.part; }
      var ta = el('input', { type: 'text', placeholder: 'Your answer…', 'aria-label': 'Answer' }); ta.value = st.answers[q.i] || '';
      var by = el('div', { class: 'by' });
      var ab = (st.answer_by || {})[q.i]; if (ab) by.append(pdot(ab.by), 'Answered by ' + ab.by);
      ta.onchange = function () { st.answers[q.i] = ta.value; post('/answer', { case: S.caseId, i: q.i, text: ta.value }).catch(function () {}); };
      var mic = el('button', { class: 'micbtn', type: 'button' });
      recorder(mic, null, async function (blob) { var j = await postAudio('/answer', { case: S.caseId, i: q.i }, blob); ta.value = st.answers[q.i] = j.text || ''; });
      card.appendChild(el('div', { class: 'q' }, [el('div', { class: 'qq' }, [q.q, q.points ? el('span', { class: 'pts', text: q.points + ' pts' }) : null]),
        el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, [el('div', { class: 'field' }, [ta]), mic]), by]));
    });
    b.appendChild(card);
    if (st.questions_note) b.appendChild(el('p', { class: 'hint', text: st.questions_note }));
    var close = el('button', { class: 'btn brass block', style: { marginTop: '8px' }, onclick: async function () {
      if (!confirm('Close the case for everyone? Answers are locked and the solution is shown.')) return;
      close.disabled = true; close.textContent = 'Mr Holmes is reading your answers…';
      try { S.st = await post('/close', { case: S.caseId }); render(); } catch (e) { toast(e.message); close.disabled = false; close.textContent = 'Close the case'; }
    } }, ['Close the case and reveal the solution']);
    b.appendChild(close);
  }
  function solvedPanel(b) {
    var st = S.st, marks = st.closed.marks || {}, total = 0, got = 0;
    function awarded(q) { var m = marks[q.i] || {}; return typeof m.points === 'number' ? m.points : (m.correct ? q.points : 0); }
    st.questions.forEach(function (q) { total += q.points; got += awarded(q); });
    var holmes = st.holmes_leads, leads = st.closed.leads, pen = st.penalty || 0, sc = st.scoring || { under: 5, over: 5 };
    var diff = holmes ? (holmes - leads) * (holmes > leads ? sc.under : sc.over) : 0;
    var final = got - pen + diff;
    var verdict = final >= 100 ? 'You are one of the very few to have surpassed the master in his field. Maybe tales of your investigative feats will be passed on to the generations to come…'
      : final >= 70 ? 'Congratulations! Only Sherlock Holmes could find fault with your performance, but you have proven yourself an excellent investigator!'
      : final >= 35 ? 'You solved most of the case. Holmes thinks you’re clearly ready to take on more!'
      : 'Sometimes, even good investigators fail. Review the game tips, and maybe you’ll do better next time!';
    b.appendChild(panelHead('Solution', 'The case is closed.'));
    var tbl = el('table');
    [['Questions', got + ' / ' + total], ['Leads', leads + ' vs Holmes ' + (holmes || '?') + (diff ? (diff > 0 ? '  (+' : '  (−') + Math.abs(diff) + ')' : '  (±0)')]]
      .concat(pen ? [['Wrong accusations', '−' + pen]] : []).forEach(function (l) { tbl.appendChild(el('tr', null, [el('td', { text: l[0] }), el('td', { text: l[1] })])); });
    b.appendChild(el('div', { class: 'paper score' }, [el('div', { class: 'hint', text: 'Final score' }), el('div', { class: 'big', text: String(final) }), el('div', { class: 'hint', text: 'Holmes scores 100' }), tbl, el('p', { class: 'verdict', text: verdict })]));
    b.appendChild(sec('Your answers'));
    var card = el('div', { class: 'paper' });
    st.questions.forEach(function (q) {
      var m = marks[q.i] || {};
      card.appendChild(el('div', { class: 'q' }, [el('div', { class: 'qq', text: q.q }),
        el('div', { style: { font: '16px var(--f-ui)' } }, ['You said: ', el('i', { text: st.answers[q.i] || '(blank)' })]),
        el('div', { style: { font: '16px var(--f-ui)', marginTop: '4px' } }, ['Answer: ', el('b', { text: st.official[q.i] || '' })]),
        el('div', { class: 'mark ' + (awarded(q) > 0 ? 'ok' : m.correct === false || typeof m.points === 'number' ? 'no' : ''), text: (awarded(q) > 0 || m.correct === false || typeof m.points === 'number' ? awarded(q) + ' of ' + (q.points || 0) + ' pts · ' : '') + (m.why || '') })]));
    });
    b.appendChild(card);
    if (st.solution && st.solution.length) {
      b.appendChild(sec('Holmes explains'));
      var items = [];
      var sol = el('div', { class: 'paper' }, [el('div', { class: 'entry-head' }, [el('div', { class: 'entry-title' }, [el('h3', { text: 'The solution' })]),
        tapBtn({ class: 'playbtn', 'aria-label': 'Read aloud' }, [icon('play', 'sm')], function () { prime(); speak(items, { label: 'The solution' }); })]), segBody(st.solution, items)]);
      b.appendChild(sol);
    }
  }

  // ================================================================== table mode panel (read only)
  function tablePanel(b) {
    var st = S.st;
    var tp = turnPlate(); if (tp) b.appendChild(tp);
    var latest = null, lastRead = (st.log || []).filter(function (a) { return a.what === 'read'; }).pop();
    if (lastRead) latest = st.visited.filter(function (v) { return v.code === lastRead.code && (v.opt || null) === (lastRead.opt || null); })[0];
    if (!latest && st.visited.length) latest = st.visited[st.visited.length - 1];
    b.appendChild(sec(latest ? 'Now reading' : 'The case begins'));
    b.appendChild(entryCard(latest, { full: true }));
    var f = feed(10);
    if (f) { b.appendChild(sec('At the table')); b.appendChild(f); }
  }

  // ================================================================== visiting
  async function go(code, opt) {
    prime();
    try {
      var j = await post('/visit', { case: S.caseId, code: code, opt: opt || null });
      S.st = j.state; S.logSeen = lastLogT(S.st);
      S.focus = j.code + '|' + (j.opt || '');
      closeSheet(); setTab('book', true); render();
      if (j.new) sfx('stamp');
      if (!j.new) toast('Already read, and nothing new here: no lead spent.');
      else if (S.st.turn && S.st.turn.lead && ME && S.st.turn.lead !== ME.name) toast('The casebook passes to ' + S.st.turn.lead + '.', 3500, playerColor(S.st.turn.lead));
      sealNew(j.code);
      readFocused(j.new);
    } catch (e) { toast(e.message, 6000); }
  }
  function readFocused(aloud) {
    var card = G.panel && G.panel.querySelector('.entry.focus');
    if (!card) return;
    var key = card.getAttribute('data-key');
    EXPANDED[key] = true;
    card = G.panel.querySelector('.entry.focus');
    var v = S.st.visited.filter(function (x) { return entryKey(x) === key; })[0];
    if (v) { var n = entryCard(v); card.replaceWith(n); card = n; }
    scrollToTop(card);
    card.classList.add('opening'); setTimeout(function () { sfx('page'); }, aloud === false ? 0 : 450);
    if (aloud !== false) speak(card._items, card._items.opts);
  }

  // ================================================================== search (directory + streets)
  function allDirectory() { return (S.st.directory || []).concat(S.dir || []); }
  function buildSearch() {
    var input = el('input', { type: 'search', placeholder: 'Search a name, shop, street… or 8 NW', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Search the London Directory', enterkeyhint: 'search' });
    var clear = el('button', { class: 'clearbtn', type: 'button', 'aria-label': 'Clear', hidden: 'hidden', onclick: function () { input.value = ''; results(null); clear.hidden = true; input.focus(); } }, [icon('close', 'sm')]);
    var mic = el('button', { class: 'micbtn', type: 'button' });
    var plate = el('form', { class: 'search-plate', role: 'search', onsubmit: function (e) { e.preventDefault(); var f = G.res.querySelector('.res'); if (f) f.click(); } }, [icon('search'), input, clear, mic]);
    G.res = el('div', { class: 'results', hidden: 'hidden' });
    G.search.appendChild(plate); G.search.appendChild(G.res);
    G.searchInput = input;
    if (!S.dir) post('/directory', { case: S.caseId }).then(function (j) { S.dir = j.entries; }).catch(function () {});
    var t; input.oninput = function () { clear.hidden = !input.value; clearTimeout(t); t = setTimeout(function () { results(filter(input.value)); }, 80); };
    input.onfocus = function () { if (input.value) results(filter(input.value)); };
    document.addEventListener('pointerdown', function (e) { if (G.search && !G.search.contains(e.target)) G.res.hidden = true; });
    recorder(mic, null, async function (blob) {
      var j = await postAudio('/find', { case: S.caseId }, blob);
      input.value = ''; clear.hidden = true;
      results(j.matches || [], j.heard ? 'Heard: “' + j.heard + '”' : 'Nothing heard.');
    });
  }
  function filter(text) {
    var norm = function (x) { return x.toLowerCase().replace(/[^a-z0-9 ]/g, ' '); };
    var q = norm(text).trim().split(/\s+/).filter(Boolean);
    if (!q.length) return null;
    var out = [];
    var m = /^\s*(\d{1,3})\s*(nw|wc|ec|sw|se|e|s|qp)\s*$/i.exec(text);
    if (m) out.push({ go: true, code: m[1] + ' ' + m[2].toUpperCase(), name: 'Go to block ' + m[1] + ' ' + m[2].toUpperCase() });
    var hits = allDirectory().filter(function (d) { var hay = norm(d.name + ' ' + (d.category || '') + ' ' + (d.note || '') + ' ' + d.code); return q.every(function (w) { return hay.indexOf(w) !== -1; }); });
    hits.sort(function (a, b) { var an = norm(a.name).indexOf(q[0]) === 0 ? 0 : 1, bn = norm(b.name).indexOf(q[0]) === 0 ? 0 : 1; return an - bn; });
    return out.concat(hits.slice(0, 40));
  }
  function results(list, heard) {
    var r = G.res; r.innerHTML = '';
    if (!list) { r.hidden = true; return; }
    if (heard) r.appendChild(el('div', { class: 'heard', text: heard }));
    list.forEach(function (d) {
      var off = /\b(E|S|QP)$/.test(d.code.trim());
      var sub = [d.category, d.note, off ? 'district not used in this game' : ''].filter(Boolean).join(' · ');
      r.appendChild(el('button', { class: 'res' + (d.go ? ' go' : ''), type: 'button', onclick: function () {
        r.hidden = true; G.searchInput.blur(); selectBlock(d.code, true, d.go ? null : d.name);
      } }, [d.go ? icon('pin', 'sm') : null, el('span', { class: 'nm' }, [d.name, sub ? el('small', { class: off ? 'off' : '', text: sub }) : null]), el('span', { class: 'cd', text: prettyCode(d.code) })]));
    });
    if (!list.length) r.appendChild(el('div', { class: 'heard', text: 'No match in the directory. Try part of the name, or a block like 8 NW.' }));
    r.hidden = false;
  }

  // ================================================================== directory (phone book) tab
  function dirPanel(b) {
    b.appendChild(panelHead('London Directory', 'Tap an entry to see it on the map. Reading it there costs a lead.'));
    if (!S.dir || !S.informants) {
      b.appendChild(el('p', { class: 'hint', text: 'Opening the directory…' }));
      post('/directory', { case: S.caseId }).then(function (j) { S.dir = j.entries; S.informants = j.informants || []; if (S.tab === 'dir') renderPanel(false); }).catch(function () {});
      return;
    }
    var D = S.dirView = S.dirView || { mode: 'az', letter: 'A', q: '' };
    var norm = function (x) { return String(x || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' '); };
    var people = S.dir.filter(function (d) { return !/^Map:/.test(d.category || ''); });
    var streets = S.dir.filter(function (d) { return /^Map:/.test(d.category || ''); });
    var off = function (code) { return /\b(E|S|QP)$/.test(String(code).trim()); };
    function row(d, sub) {
      var o = off(d.code);
      return el('button', { class: 'dir-row' + (o ? ' off' : ''), type: 'button', onclick: function () { selectBlock(d.code, true, d.name); } }, [
        el('span', { class: 'nm' }, [d.name, sub ? el('small', { text: sub }) : null]),
        el('span', { class: 'cd', text: prettyCode(d.code) })]);
    }
    // filter box
    var box = el('input', { type: 'search', class: 'dir-q', placeholder: 'Filter the directory…', value: D.q, autocomplete: 'off', autocorrect: 'off', spellcheck: 'false' });
    var list = el('div', { class: 'dir-list' });
    b.appendChild(el('div', { class: 'dir-bar' }, [box]));
    // informants: the box's informant sheet, the same in every case
    var inf = S.informants || [];
    if (inf.length) {
      b.appendChild(sec('Informants'));
      var grid = el('div', { class: 'informants' });
      inf.forEach(function (d) {
        var m = /^(.*?)\s*\((.*)\)\s*$/.exec(d.name), nm = m ? m[1] : d.name, role = m ? m[2] : '';
        grid.appendChild(el('button', { class: 'inf', type: 'button', onclick: function () { selectBlock(d.code, true, d.name); } }, [
          el('span', { class: 'cd', text: prettyCode(d.code) }), el('b', { text: nm }), role ? el('em', { text: role }) : null,
          d.note ? el('small', { text: d.note }) : null]));
      });
      b.appendChild(grid);
    }
    // addresses this case's own booklet adds (some cases list extra places)
    var own = (S.st.directory || []).filter(function (d) { return !inf.some(function (i) { return normCode(i.code) === normCode(d.code) && i.name === d.name; }); });
    if (own.length) {
      b.appendChild(sec('Also in this case'));
      own.forEach(function (d) { b.appendChild(row(d, d.note)); });
    }
    // view switch
    var modes = [['az', 'A to Z'], ['cat', 'By category'], ['streets', 'Streets & places']];
    var seg = el('div', { class: 'dir-seg' });
    modes.forEach(function (m) { seg.appendChild(el('button', { type: 'button', class: D.mode === m[0] ? 'on' : '', onclick: function () { D.mode = m[0]; D.q = ''; renderPanel(false); } }, [m[1]])); });
    b.appendChild(sec('Phone book'));
    b.appendChild(seg);
    var letters = el('div', { class: 'dir-letters' });
    b.appendChild(letters);
    b.appendChild(list);
    function fill() {
      list.innerHTML = ''; letters.innerHTML = '';
      var q = norm(D.q).trim().split(/\s+/).filter(Boolean);
      var match = function (d) { var hay = norm(d.name + ' ' + (d.category || '') + ' ' + (d.note || '') + ' ' + d.code); return q.every(function (w) { return hay.indexOf(w) !== -1; }); };
      if (q.length) {
        var hits = S.dir.filter(match).slice(0, 200);
        if (!hits.length) list.appendChild(el('p', { class: 'hint', text: 'No match. Try part of a surname or a block like 8 NW.' }));
        hits.forEach(function (d) { list.appendChild(row(d, d.category ? d.category.replace(/^Map: /, 'Map · ') : d.note)); });
        return;
      }
      if (D.mode === 'az') {
        var first = function (d) { var c = d.name.replace(/^[^A-Za-z]+/, '').charAt(0).toUpperCase(); return /[A-Z]/.test(c) ? c : '#'; };
        var byL = {}; people.filter(function (d) { return !d.category; }).forEach(function (d) { (byL[first(d)] = byL[first(d)] || []).push(d); });
        Object.keys(byL).sort().forEach(function (L) {
          letters.appendChild(el('button', { type: 'button', class: L === D.letter ? 'on' : '', onclick: function () { D.letter = L; fill(); } }, [L]));
        });
        (byL[D.letter] || []).slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (d) { list.appendChild(row(d, d.note)); });
      } else if (D.mode === 'cat') {
        var cats = {}; people.filter(function (d) { return d.category; }).forEach(function (d) { (cats[d.category] = cats[d.category] || []).push(d); });
        Object.keys(cats).sort().forEach(function (c) {
          var det = el('details', { class: 'dir-cat' }, [el('summary', null, [c, el('span', { text: String(cats[c].length) })])]);
          cats[c].forEach(function (d) { det.appendChild(row(d)); });
          list.appendChild(det);
        });
      } else {
        streets.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).forEach(function (d) { list.appendChild(row(d, (d.note || '').replace(/^near blocks /, 'Near ') )); });
      }
    }
    var t; box.oninput = function () { clearTimeout(t); t = setTimeout(function () { D.q = box.value; fill(); }, 120); };
    fill();
  }

  // ================================================================== map
  var MAP = { map: null, spots: {}, list: [], seals: {}, ring: null, hover: null, districts: null, showDistricts: false, h: 0, w: 0 };
  function teardownMap() { if (MAP.map) { try { MAP.map.remove(); } catch (e) {} } MAP.map = null; MAP.seals = {}; MAP.ring = null; MAP.hover = null; MAP.districts = null; }
  function ll(x, y) { return L.latLng(-y, x); }
  function loadImage(srcs) {
    return new Promise(function (res) {
      var i = 0;
      (function next() {
        if (i >= srcs.length) return res(null);
        var src = srcs[i++], im = new Image();
        im.onload = function () { res({ src: src, w: im.naturalWidth, h: im.naturalHeight }); };
        im.onerror = next; im.src = src;
      })();
    });
  }
  async function initMap() {
    teardownMap();
    if (typeof L === 'undefined') { G.map.appendChild(el('div', { class: 'map-empty', text: 'The map could not be loaded.' })); return; }
    var hot = {};
    try { hot = await (await fetch('/api/map')).json(); } catch (e) {}
    MAP.hot = hot || {};
    var srcs = ['/case-files/_map_hd.jpg'];
    if (S.st.map_url) srcs.push('/case-files/' + S.st.map_url);
    srcs.push('/case-files/_map.jpg');
    var img = await loadImage(srcs);
    if (!img) { G.map.appendChild(el('div', { class: 'map-empty', text: 'No map for this case.' })); return; }
    var w = hot.width || img.w, h = hot.height || img.h;
    MAP.w = w; MAP.h = h;
    var map = L.map(G.map, { crs: L.CRS.Simple, minZoom: -5, maxZoom: 2.5, zoomSnap: 0.25, zoomDelta: 0.5, wheelPxPerZoomLevel: 90, zoomControl: false, attributionControl: false,
      maxBoundsViscosity: 0.85, bounceAtZoomLimits: false, tapTolerance: 12 });
    MAP.map = map;
    var bounds = L.latLngBounds(ll(0, h), ll(w, 0));
    L.imageOverlay(img.src, bounds, { className: 'map-img' }).addTo(map);
    map.setMaxBounds(bounds.pad(0.15));
    fitMap(false);
    map.setMinZoom(map.getBoundsZoom(bounds.pad(0.1), false) - 0.75);
    MAP.spots = {}; MAP.list = [];
    (hot.spots || []).forEach(function (s) {
      var code = normCode(s.block + s.district);
      MAP.spots[code] = s; MAP.list.push(s);
    });
    openingView();
    if (hot.districts) {
      MAP.districts = L.layerGroup();
      var tints = { NW: '#5f86b8', WC: '#c9a14f', EC: '#b5473b', SW: '#6f9a5a', SE: '#7c6bb0', E: '#8f9583', S: '#8f9583', QP: '#8f9583' };
      Object.keys(hot.districts).forEach(function (d) {
        var poly = hot.districts[d]; if (!poly || poly.length < 3) return;
        var lp = poly.map(function (p) { return ll(p[0], p[1]); });
        var pg = L.polygon(lp, { color: tints[d] || '#c9a14f', weight: 2, opacity: .7, fillOpacity: .13, interactive: false });
        MAP.districts.addLayer(pg);
        MAP.districts.addLayer(L.tooltip({ permanent: true, direction: 'center', className: 'dist-label', interactive: false }).setLatLng(pg.getBounds().getCenter()).setContent(d));
      });
      if (MAP.showDistricts) MAP.districts.addTo(map);
    }
    G.ctl.querySelector('[data-k=districts]').hidden = !MAP.districts;
    map.on('click', function (e) {
      if (TABLE) return;
      if (S.sheet) { closeSheet(); return; }       // first tap on the map just closes an open block card
      var s = nearest(e.latlng);
      if (s) selectBlock(s.block + ' ' + s.district, false);
      else if (!MAP.list.length) mapHint('Search a name or type a block like 8 NW above.');
      else closeSheet();
    });
    if (window.matchMedia('(hover: hover)').matches) {
      map.on('mousemove', function (e) {
        var s = nearest(e.latlng);
        if (!s) { if (MAP.hover) { MAP.hover.remove(); MAP.hover = null; } G.map.style.cursor = ''; return; }
        G.map.style.cursor = 'pointer';
        var lbl = s.block + ' ' + s.district + (s.label || s.landmark ? ' · ' + (s.label || s.landmark) : '');
        if (!MAP.hover) MAP.hover = L.marker(ll(s.x, s.y), { icon: L.divIcon({ className: '', html: '<div class="hover-ring"></div>', iconSize: [44, 44], iconAnchor: [22, 22] }), interactive: false, keyboard: false })
          .bindTooltip(lbl, { direction: 'top', offset: [0, -20], className: 'hover-label' }).addTo(map).openTooltip();
        else { MAP.hover.setLatLng(ll(s.x, s.y)); MAP.hover.setTooltipContent(lbl); }
      });
      map.on('mouseout', function () { if (MAP.hover) { MAP.hover.remove(); MAP.hover = null; } });
    }
    if (!MAP.list.length && !TABLE) mapHint('Block positions are not marked yet: search a name or a block like 8 NW.');
    renderMarkers();
    if (S.sheet && MAP.spots[normCode(S.sheet)]) showRing(normCode(S.sheet), false);
  }
  function fitMap(animate) {
    if (!MAP.map) return;
    var b = L.latLngBounds(ll(0, MAP.h), ll(MAP.w, 0));
    var top = wide.matches ? 70 : (TABLE ? 70 : 130), bottom = wide.matches ? 20 : 80;
    MAP.map.fitBounds(b, { paddingTopLeft: [10, top], paddingBottomRight: [10, bottom], animate: animate });
  }
  // phones open on a map that fills the screen, around Baker Street; the whole-map button shows all of London
  function openingView() {
    if (!MAP.map) return;
    if (TABLE) return fitMap(false);
    var size = MAP.map.getSize();
    var z = Math.log2(Math.max(size.x / MAP.w, (size.y - (wide.matches ? 60 : 120)) / MAP.h)) + (wide.matches ? 0.1 : 0.35);
    var home = MAP.spots['42NW'];
    var c = home && !wide.matches ? ll(home.x + MAP.w * 0.12, home.y + MAP.h * 0.05) : ll(MAP.w * 0.5, MAP.h * 0.45);
    MAP.map.setView(c, z, { animate: false });
  }
  function mapHint(text) {
    G.hint.textContent = text; G.hint.hidden = false;
    clearTimeout(mapHint.t); mapHint.t = setTimeout(function () { G.hint.hidden = true; }, 5000);
  }
  function nearest(latlng) {
    var x = latlng.lng, y = -latlng.lat, best = null, bd = 1e9;
    var z = MAP.map.getZoom(), scale = Math.pow(2, z);         // map units per screen pixel = 1/scale
    MAP.list.forEach(function (s) {
      var d = Math.hypot(s.x - x, s.y - y);
      var reach = Math.max((s.r || 20) * 1.15, 18 / scale);   // at least 18 screen pixels when zoomed out
      if (d < reach && d < bd) { bd = d; best = s; }
    });
    return best;
  }
  function visitedCodes() {
    var out = {};
    (S.st.visited || []).forEach(function (v) { out[normCode(v.code)] = v; });
    return out;
  }
  function renderMarkers() {
    if (!MAP.map) return;
    var vc = visitedCodes();
    Object.keys(MAP.seals).forEach(function (c) { if (!vc[c]) { MAP.seals[c].remove(); delete MAP.seals[c]; } });
    Object.keys(vc).forEach(function (c) {
      if (MAP.seals[c] || !MAP.spots[c]) return;
      var s = MAP.spots[c];
      var v = vc[c];
      var m = L.marker(ll(s.x, s.y), { icon: L.divIcon({ className: '', html: '<div class="seal" data-code="' + c + '">' + sealSvg() + '</div>', iconSize: [34, 34], iconAnchor: [17, 17] }),
        keyboard: false, title: prettyCode(c) + (v.name ? ' · ' + v.name : ''), riseOnHover: true });
      m.on('click', function () { if (!TABLE) selectBlock(c, false); });
      m.addTo(MAP.map); MAP.seals[c] = m;
    });
  }
  function sealNew(code) {
    var c = normCode(code);
    setTimeout(function () { var m = MAP.seals[c]; if (m && m.getElement()) { var s = m.getElement().querySelector('.seal'); if (s) s.classList.add('new'); } }, 60);
  }
  function showRing(code, pulse) {
    if (!MAP.map) return;
    var s = MAP.spots[code]; if (!s) return;
    if (MAP.ring) MAP.ring.remove();
    MAP.ring = L.marker(ll(s.x, s.y), { icon: L.divIcon({ className: '', html: '<div class="ring' + (pulse ? ' pulse' : '') + '" style="position:relative"></div>', iconSize: [64, 64], iconAnchor: [32, 32] }), interactive: false, keyboard: false, zIndexOffset: -100 }).addTo(MAP.map);
  }
  function buildMapCtl() {
    function b(k, ic, label, fn) { return el('button', { 'data-k': k, 'aria-label': label, title: label, onclick: fn }, [icon(ic)]); }
    G.ctl.appendChild(b('in', 'plus', 'Zoom in', function () { MAP.map && MAP.map.zoomIn(0.75); }));
    G.ctl.appendChild(b('out', 'minus', 'Zoom out', function () { MAP.map && MAP.map.zoomOut(0.75); }));
    G.ctl.appendChild(b('fit', 'fit', 'Whole map', function () { fitMap(true); }));
    var dbtn = b('districts', 'layers', 'Show districts', function () {
      if (!MAP.districts) return;
      MAP.showDistricts = !MAP.showDistricts; dbtn.classList.toggle('on', MAP.showDistricts);
      if (MAP.showDistricts) MAP.districts.addTo(MAP.map); else MAP.districts.remove();
    });
    dbtn.hidden = true;
    G.ctl.appendChild(dbtn);
  }

  // ================================================================== block sheet
  function selectBlock(code, fly, picked) {
    var c = normCode(code);
    S.picked = picked || null;                    // the name searched for: headlines the card
    if (!wide.matches && S.tab !== 'map') setTab('map');
    var s = MAP.spots[c];
    if (s && MAP.map) {
      showRing(c, true);
      var z = Math.max(MAP.map.getZoom(), wide.matches ? 0 : -0.5);
      var target = ll(s.x, s.y);
      // keep the block in the clear part of the screen, above the sheet on a phone, right of it on a laptop
      var dy = wide.matches ? 0 : Math.round(G.game.clientHeight * 0.2), dx = wide.matches ? -Math.round(Math.min(220, G.map.clientWidth * 0.2)) : 0;
      var centre = MAP.map.unproject(MAP.map.project(target, z).add([dx, dy]), z);
      var size = MAP.map.getSize(), pt = MAP.map.latLngToContainerPoint(target);
      var clear = pt.x > 40 + (wide.matches ? 440 : 0) && pt.x < size.x - 60 && pt.y > 140 && pt.y < size.y * (wide.matches ? 0.85 : 0.42);
      if (fly) MAP.map.flyTo(centre, z, { duration: 0.8 });
      else if (!clear) MAP.map.panTo(MAP.map.unproject(MAP.map.project(target, MAP.map.getZoom()).add([dx, dy]), MAP.map.getZoom()));
    } else if (MAP.ring) { MAP.ring.remove(); MAP.ring = null; }
    S.sheet = c;
    renderSheet(c);
  }
  function closeSheet(quiet) {
    S.sheet = null; if (G.sheet) G.sheet.classList.add('away');
    if (MAP.ring) { MAP.ring.remove(); MAP.ring = null; }
  }
  function renderSheet(c, refresh) {
    var m = /^(\d+)([A-Z]+)$/.exec(c); if (!m) return;
    var num = m[1], dist = m[2], spot = MAP.spots[c];
    var listings = allDirectory().filter(function (d) { return normCode(d.code) === c; });
    var picked = S.picked && listings.some(function (d) { return d.name === S.picked; }) ? S.picked : null;
    if (picked) listings.sort(function (a, b) { return (b.name === picked) - (a.name === picked); });
    var vis = S.st.visited.filter(function (v) { return normCode(v.code) === c; });
    var off = /^(E|S|QP)$/.test(dist);
    var sh = G.sheet; sh.innerHTML = '';
    sh.appendChild(el('div', { class: 'grab' }));
    sh.appendChild(el('div', { class: 'x' }, [el('button', { class: 'iconbtn', 'aria-label': 'Close', onclick: function () { closeSheet(); } }, [icon('close')])]));
    var scroll = el('div', { class: 'sheet-scroll' });
    var label = spot && (spot.label || spot.landmark);
    scroll.appendChild(el('div', { class: 'sheet-head' }, [
      el('div', { class: 'bigcode' }, [num, el('span', { text: dist })]),
      el('div', { class: 'where' }, [el('b', { text: picked || label || (listings[0] && listings[0].name) || 'Block ' + num }), (DISTRICTS[dist] || dist) + ' district' + (spot && spot.uncertain ? ' · position approximate' : '')])]));
    if (vis.length) {
      var who = vis[vis.length - 1].by;
      var st = el('div', { class: 'status done' }); st.innerHTML = '<span class="mini-seal">' + sealSvg() + '</span>';
      st.appendChild(el('span', { text: 'Visited' + (who ? ' · read by ' + who : '') + (vis[0].name ? ' · ' + vis[0].name : '') }));
      scroll.appendChild(st);
    } else if (off) scroll.appendChild(el('div', { class: 'status', text: 'The ' + (DISTRICTS[dist] || dist) + ' district is not used in this game unless the case says so.' }));
    if (listings.length) {
      var ul = el('ul', { class: 'listing' });
      listings.slice(0, 30).forEach(function (d) { ul.appendChild(el('li', { style: d.name === picked ? { fontWeight: 600, color: '#6d2018' } : null }, [d.name, (d.category || d.note) ? el('small', { text: [d.category, d.note].filter(Boolean).join(' · ') }) : null])); });
      scroll.appendChild(el('div', { class: 'sec', style: { color: '#7a5a22', margin: '16px 0 0' }, text: 'In the London Directory' }));
      scroll.appendChild(ul);
    } else scroll.appendChild(el('p', { class: 'hint', style: { marginTop: '12px' }, text: 'Nobody is listed at this block in the directory.' }));
    sh.appendChild(scroll);
    var acts = el('div', { class: 'sheet-actions' });
    if (vis.length) {
      acts.appendChild(el('button', { class: 'btn ink', onclick: function () { S.focus = entryKey(vis[vis.length - 1]); closeSheet(); setTab('book', true); readFocused(false); } }, [icon('book', 'sm'), 'Open in casebook']));
      acts.appendChild(el('button', { class: 'btn', onclick: function () { go(prettyCode(c)); } }, ['Read again']));
    } else if (off) {
      acts.appendChild(el('button', { class: 'btn', onclick: function () { go(prettyCode(c)); } }, ['Check anyway', el('span', { style: { opacity: .75, fontWeight: 500 }, text: '· free if nothing is there' })]));
    } else {
      acts.appendChild(el('button', { class: 'btn wax', onclick: function () { go(prettyCode(c)); } }, ['Visit', el('span', { style: { opacity: .8, fontWeight: 500 }, text: '· 1 lead' })]));
    }
    sh.appendChild(acts);
    // swipe the sheet down by its top (grab bar or heading) to close it
    var y0 = null, top = sh.querySelector('.grab'), head = scroll.firstChild;
    [top, head].forEach(function (h) {
      if (!h) return;
      h.addEventListener('pointerdown', function (e) { y0 = e.clientY; sh.style.transition = 'none'; });
    });
    sh.onpointermove = function (e) { if (y0 === null) return; var dy = Math.max(0, e.clientY - y0); sh.style.transform = 'translateY(' + dy + 'px)'; };
    sh.onpointerup = sh.onpointercancel = function (e) {
      if (y0 === null) return; var dy = e.clientY - y0; y0 = null; sh.style.transition = ''; sh.style.transform = '';
      if (dy > 70) closeSheet();
    };
    if (!refresh) { sh.classList.add('away'); void sh.offsetWidth; }
    sh.classList.remove('away');
  }

  // ================================================================== live sync between phones
  function sig(st) {
    return JSON.stringify([st.visited.map(function (v) { return v.code + '|' + (v.opt || '') + '|' + v.segments.length + '|' + (v.facts || []).length; }),
      st.letters, st.notes, st.answers, Object.keys(st.talks || {}).map(function (k) { return k + st.talks[k].length; }),
      !!st.closed, (st.accusations || []).length, st.turn && st.turn.lead, (st.log || []).length, (st.people_facts ? 1 : 0)]);
  }
  function busy() {
    var a = document.activeElement;
    return (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) || document.querySelector('.rec, .busy, .scrim') ||
      (SET.out === 'phone' && !audio.paused && S.tab !== 'map');
  }
  function applyPending() {
    if (!S.pending) return;
    if (busy()) { // keep the map and top bar live even while someone is typing or listening
      S.st = S.pending; renderTop(); renderMarkers(); renderTabs(); S.dirtyPanel = true; S.pending = null; return;
    }
    S.st = S.pending; S.pending = null; S.dirtyPanel = false; render();
  }
  // the shared speaker: same Now Playing on every phone, toasts when someone else changes it
  function roomUpdate(r) {
    var first = !S.room;
    S.room = r; S.roomAt = Date.now();
    var ev = r.event;
    if (!first && ev && ev.ver > S.roomVer && !(ME && ev.by === ME.name)) {
      var who = ev.by || 'Someone';
      if (ev.what === 'settings' && ev.text) toast(who + ' ' + ev.text + '.', 4500, playerColor(who));
      else if (ev.what === 'play' && ev.by) toast(who + ' started ' + (ev.text || 'a reading') + ' on the ' + (r.speaker_name || 'speaker') + '.', 3500, playerColor(who));
      else if (ev.what === 'queue' && ev.by) toast(who + ' queued ' + (ev.text || 'a reading') + '.', 3000, playerColor(who));
      else if (ev.what === 'stop' && ev.by) toast(who + ' stopped the speaker.', 3000, playerColor(who));
      else if (ev.what === 'error') toast(ev.text, 6000);
    }
    if (first && ev && ev.what === 'error' && Date.now() / 1000 - ev.t < 10) toast(ev.text, 6000);
    S.roomVer = r.ver;
    var lastId = r.last && r.last.id;
    if (!first && lastId && lastId !== S.lastDoneId) {
      var w = S.roomWatch.filter(function (x) { return x.title === r.last.title; })[0];
      if (w) { S.roomWatch.splice(S.roomWatch.indexOf(w), 1); try { w.onDone(); } catch (e) {} }
    }
    S.lastDoneId = lastId;
    nowPlaying();
  }
  async function poll() {
    if (!S.caseId || !S.st || document.hidden || !G.game || !G.game.isConnected) return;
    if (S.dirtyPanel && !busy()) { S.dirtyPanel = false; renderPanel(); }
    applyPending();
    var r; try { r = await post('/rev', { case: S.caseId }); } catch (e) { return; }
    var onlineSig = JSON.stringify(r.online || []);
    if (onlineSig !== S.onlineSig) { S.online = r.online || []; S.onlineSig = onlineSig; renderTop(); }
    if (r.room) roomUpdate(r.room);
    if (r.rev === S.rev) return;
    var first = S.rev === undefined; S.rev = r.rev; if (first) return;
    var st; try { st = await post('/state', { case: S.caseId }); } catch (e) { return; }
    var base = S.pending || S.st;
    if (sig(st) === sig(base)) return;
    var news = (st.log || []).filter(function (a) { return a.t > S.logSeen && !(ME && a.who === ME.name); });
    S.logSeen = lastLogT(st);
    if (news.length) { var a = news[news.length - 1]; toast(feedLine(a) + (a.what === 'read' && st.turn && ME && st.turn.lead === ME.name ? '. Your turn to lead.' : ''), 6000, playerColor(a.who)); }
    else if (st.closed && !base.closed) toast('The case was closed.', 6000);
    S.pending = st; applyPending();
  }
  setInterval(poll, 1500);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) poll(); });
  wide.addEventListener && wide.addEventListener('change', function () { if (G.game && G.game.isConnected) { if (wide.matches && S.tab === 'map') S.tab = 'book'; render(); setTimeout(function () { MAP.map && MAP.map.invalidateSize(); }, 100); } });

  document.addEventListener('touchend', function once() { prime(); document.removeEventListener('touchend', once); }, { once: true });

  // ================================================================== start
  if (S.caseId) openCase(); else home();
  window.__casebook = { S: S, MAP: MAP };
})();
