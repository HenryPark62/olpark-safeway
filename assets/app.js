/* 올팍 세이프웨이 – 정적 웹 화면 스크립트
 * 데이터: data/site.json (tools/build_data.py로 생성), data/i18n.json (방문 카드 문구 틀)
 */
(function () {
  'use strict';

  var S = { data: null, i18n: null, weather: null, live: null };
  var DEMO_DATE = '2025-05-17';
  var GRADE = ['보통', '혼잡', '매우 혼잡'];
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  var VENUE_SHORT = { 'KSPO DOME': 'KSPO', '올림픽홀': '올림픽홀', '티켓링크 라이브 아레나': '핸드볼', '88잔디마당': '88잔디', '우리금융아트홀': '아트홀', '뮤즈라이브': '뮤즈', 'K-아트홀': 'K아트', '옥외/기타': '옥외' };
  var PARKING_API = 'https://www.ksponco.or.kr/online/main/parkingorsApi.do?apiKey=PARKING21803504';

  var SOURCES = [
    { no: 1, name: '한국체육산업개발주식회사_올림픽공원 차량입출차, 공연, 날씨정보 등 연계 데이터', id: '15164822', type: '오픈API', use: '2025년 공연일과 시간대별 관람객 수, 행사 중첩 사례', now: '2025년 7,803시간 전체 수집' },
    { no: 2, name: '한국체육산업개발주식회사_올림픽공원 입출차정보(전체구역)', id: '15159093', type: '오픈API', use: '혼잡 위험 등급 기준 산정과 검증, 날짜 유형별 예상 등급', now: '2025년 전체 수집 후 30분 단위 집계' },
    { no: 3, name: '한국체육산업개발주식회사_실시간 주차현황', id: '15168686', type: '오픈API', use: '공연 당일 현재 주차 대수와 평소 대비 비교', now: '화면에서 직접 조회(동2문, 남2문, 북2문 합계)' },
    { no: 4, name: '기상청_단기예보 조회서비스', id: '15084084', type: '오픈API', use: '공연일 날씨 예보 표시와 점검 항목', now: '매일 자동 수집(올림픽공원 격자)' },
    { no: 5, name: '한국체육산업개발주식회사_올림픽공원 공연정보', id: '3037877', type: '오픈API', use: '공연장별 공연 이력 참고', now: '전체 수집. 일정 날짜가 없는 이력 자료라 공연장 이력 통계에만 사용' },
    { no: 6, name: '한국체육산업개발주식회사_올림픽공원 대관정보', id: '15015212', type: '오픈API', use: '공연장별 대관 이력 참고', now: '전체 수집. 날짜 항목이 없어 공연장 이력 통계에만 사용' },
    { no: 7, name: '한국체육산업개발주식회사_올림픽공원 및 미사경정공원 유실물 정보', id: '15038496', type: '오픈API', use: '방문 카드 유실물 문의 안내', now: '전체 수집, 최근 공지 표시' },
    { no: 8, name: '한국체육산업개발주식회사_영문 공연정보', id: '15149169', type: '파일데이터', use: '방문 카드 영문 제목', now: '제목 대조' },
    { no: 9, name: '한국체육산업개발주식회사_주차장 혼잡도 정보', id: '15164156', type: '파일데이터', use: '등급 기준 대조', now: '2025년 만차 기록일과 서비스 등급 대조' },
    { no: 10, name: '한국체육산업개발주식회사_자주 묻는 질문정보', id: '15089962', type: '파일데이터', use: '방문 카드 질문 요약, 인근 역 출입문', now: '사용 중' },
    { no: 11, name: '한국체육산업개발주식회사_공연 포스터 정보', id: '15099006', type: '파일데이터', use: '시작 시각을 읽지 못한 공연의 추정 시작 시각', now: '공연장, 요일별 시작 시각 중앙값' },
    { no: '일정', name: '올림픽공원 누리집 공연/행사 일정안내', id: '기관 누리집', type: '웹 목록', use: '앞으로의 공연 일정, 공연장, 시작 시각', now: '매일 자동 수집(2025년 1월 이후)' }
  ];

  // ------------------------------------------------------------------ utils
  function $(sel, root) { return (root || document).querySelector(sel); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmtN(n) { return Number(n).toLocaleString('ko-KR'); }
  function pd(n) { return (n < 10 ? '0' : '') + n; }
  function hhmm(min) { min = ((min % 1440) + 1440) % 1440; return pd(Math.floor(min / 60)) + ':' + pd(min % 60); }
  function toMin(t) { var p = t.split(':'); return +p[0] * 60 + +p[1]; }
  function slotLabel(s) { return hhmm(s * 30); }
  function dObj(d) { var p = d.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
  function dow(d) { return dObj(d).getDay(); }
  function fmtDate(d, withYear) {
    var o = dObj(d);
    return (withYear === false ? '' : o.getFullYear() + '년 ') + (o.getMonth() + 1) + '월 ' + o.getDate() + '일(' + DOW[o.getDay()] + ')';
  }
  function addDays(d, n) { var o = dObj(d); o.setDate(o.getDate() + n); return o.getFullYear() + '-' + pd(o.getMonth() + 1) + '-' + pd(o.getDate()); }
  function todayStr() { var o = new Date(); return o.getFullYear() + '-' + pd(o.getMonth() + 1) + '-' + pd(o.getDate()); }
  function badge(g, txt, lg) {
    if (g == null || g < 0) return '<span class="grade gn' + (lg ? ' lg' : '') + '">' + esc(txt || '등급 없음') + '</span>';
    return '<span class="grade g' + g + (lg ? ' lg' : '') + '">' + esc(txt || GRADE[g]) + '</span>';
  }
  function tag(cls, txt) { return '<span class="tag ' + cls + '">' + esc(txt) + '</span>'; }
  function qs(obj) { var a = []; for (var k in obj) if (obj[k] != null && obj[k] !== '') a.push(k + '=' + encodeURIComponent(obj[k])); return a.length ? '?' + a.join('&') : ''; }

  // ------------------------------------------------------------------ data model
  function settings() { return S.data.settings; }
  function GR() { return S.data.grade; }
  function dayRec(d) { return S.data.parking.days[d] || null; }
  function linkedOn(d) { return S.data.linked.days[d] || null; }
  function weatherOn(d) { return S.weather && S.weather.days[d] || null; }
  function today() { return todayStr(); }

  function parseG(str) { return str.split('').map(function (c) { return c === '-' ? -1 : +c; }); }
  function fmtRule() { var r = GR().rule; return r.window[0] + '~' + r.window[1]; }

  function bigVenuesOn(d) {
    var v = {};
    sessionsOn(d).forEach(function (s) { if (s.ev.big) v[s.venue] = true; });
    return Object.keys(v);
  }
  function classOf(d) {
    var w = dow(d), n = bigVenuesOn(d).length;
    return ((w === 0 || w === 6) ? 'weekend' : 'weekday') + '_' + (n >= 2 ? 2 : n);
  }
  var CLASS_KO = { weekday_0: '평일, 큰 공연 없음', weekday_1: '평일, 공연장 1곳', weekday_2: '평일, 공연장 2곳 이상', weekend_0: '주말, 큰 공연 없음', weekend_1: '주말, 공연장 1곳', weekend_2: '주말, 공연장 2곳 이상 중첩' };

  // 날짜별 30분 단위 값: 2025년 실측 또는 2025년 같은 유형 날짜 평균(예상)
  function dayProfile(d) {
    var r = dayRec(d);
    if (r) return { kind: 'history', occ: r.occ, exit: r.exit, g: parseG(r.g), grade: r.grade, rec: r };
    var P = S.data.parking.profiles, cls = classOf(d);
    var p = P[cls] || P[cls.replace(/_\d$/, '_1')] || P[cls.replace(/^\w+_/, 'weekday_')] || P.weekday_0;
    var g = parseG(p.g);
    return { kind: 'profile', type: cls, occ: p.occ, occ_core: p.occ_core, exit: p.exit, g: g, grade: Math.max.apply(null, g), n: p.n, busy_rate: p.busy_rate, very_rate: p.very_rate };
  }

  // 판정 시간대와 겹치는 구간이 없으면 -1(판정 시간 외)
  function windowGrade(prof, fromMin, toMin) {
    var g = -1;
    for (var s = 0; s < 48; s++) { var m = s * 30; if (m + 30 > fromMin && m < toMin) g = Math.max(g, prof.g[s]); }
    return g;
  }

  function venueKind(d) { var w = dow(d); return w === 6 ? 'sat' : w === 0 ? 'sun' : 'weekday'; }
  var KIND_KO = { sat: '토요일', sun: '일요일', weekday: '평일' };

  function allSessions() {
    if (S._sessions) return S._sessions;
    var out = [], byDate = {};
    S.data.events.forEach(function (ev) {
      ev.sessions.forEach(function (s) {
        var o = { key: ev.id + '@' + s.date, ev: ev, date: s.date, venue: ev.venue, linked: !!s.linked, starts: s.starts };
        if (s.starts && s.starts.length) {
          o.startMin = toMin(s.starts[0]); o.startEst = false;
          o.startBasis = '누리집 일정안내 공연 시각' + (s.starts.length > 1 ? ' (이날 ' + s.starts.length + '회: ' + s.starts.join(', ') + ')' : '');
        } else {
          var ps = (S.data.poster_start[ev.venue] || {})[venueKind(s.date)];
          o.startMin = ps ? toMin(ps.median) : 19 * 60;
          o.startEst = true;
          o.startBasis = ps ? '추정: 공연 포스터 정보(15099006)의 ' + ev.venue + ' ' + KIND_KO[venueKind(s.date)] + ' 공연 시작 시각 중앙값(' + ps.n + '건)' : '추정: 기본값 19:00';
        }
        var dur = ev.dur_min || settings().duration_min[ev.venue] || settings().duration_min['기타'];
        var lastStart = s.starts && s.starts.length > 1 ? toMin(s.starts[s.starts.length - 1]) : o.startMin;
        o.durMin = dur;
        o.endMin = lastStart + dur;
        o.endBasis = ev.dur_min ? '시작 시각 + ' + ev.dur_basis : '추정: 시작 시각 + ' + ev.venue + ' 평균 소요 시간 ' + dur + '분';
        out.push(o);
      });
    });
    out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (b.ev.big - a.ev.big) || (a.startMin - b.startMin); });
    out.forEach(function (o) { (byDate[o.date] = byDate[o.date] || []).push(o); });
    S._sessions = out; S._byDate = byDate;
    return out;
  }
  function sessionsOn(d) { allSessions(); return S._byDate[d] || []; }
  function bigSessionsOn(d) { return sessionsOn(d).filter(function (s) { return s.ev.big; }); }
  function upcomingBig() { var td = today(); return allSessions().filter(function (s) { return s.ev.big && s.date >= td; }).slice(0, 40); }
  function sessionByKey(k) { allSessions(); for (var i = 0; i < S._sessions.length; i++) if (S._sessions[i].key === k) return S._sessions[i]; return null; }

  // 행사 중첩 판정: 중첩 판정 대상 공연장 2곳 이상에서 같은 날 공연
  function overlapOn(d) {
    var ss = bigSessionsOn(d);
    var venues = {};
    ss.forEach(function (s) { venues[s.venue] = true; });
    var nv = Object.keys(venues).length;
    var timeOverlap = false;
    for (var i = 0; i < ss.length; i++) for (var j = i + 1; j < ss.length; j++) {
      if (ss[i].venue !== ss[j].venue && ss[i].startMin < ss[j].endMin && ss[j].startMin < ss[i].endMin) timeOverlap = true;
    }
    var small = sessionsOn(d).filter(function (s) { return !s.ev.big; }).length;
    if (nv >= 2) return { level: 2, n: nv, time: timeOverlap, text: '공연장 ' + nv + '곳 행사 중첩' + (timeOverlap ? ', 공연 시간대 겹침' : '') };
    if (nv === 1) return { level: 0, n: 1, text: '공연장 1곳' + (small ? ' (중소 공연장 공연 ' + small + '건 별도)' : '') };
    return { level: 0, n: 0, text: small ? '중소 공연장 공연만 있음' : '공연 일정 없음' };
  }

  function congOn(d) { return S.data.congestion.dates[d] || null; }

  function monthsAvailable() {
    var set = {};
    Object.keys(S.data.parking.days).forEach(function (d) { set[d.slice(0, 7)] = true; });
    allSessions().forEach(function (s) { set[s.date.slice(0, 7)] = true; });
    return Object.keys(set).sort();
  }

  // 실시간 주차현황(15168686): 동2문, 남2문, 북2문 주차 대수 합계
  function loadLive(cb) {
    if (S.live && Date.now() - S.live.at < 5 * 60 * 1000) { cb(S.live); return; }
    fetch(PARKING_API, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      var v = j && j[0] && j[0].parking_sum;
      S.live = { at: Date.now(), ok: typeof v === 'number', v: v };
      cb(S.live);
    }).catch(function (e) { S.live = { at: Date.now(), ok: false, err: String(e) }; cb(S.live); });
  }



  // ------------------------------------------------------------------ small UI helpers
  var ICON = {
    rain: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.2C6 5 4.5 6.9 4.5 9a3.5 3.5 0 0 0 7 0C11.5 6.9 10 5 8 2.2z"/></svg>',
    arrow: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    info: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.3" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 7.2v4M8 4.8v.1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'
  };
  function gradeWord(g, est) { return g == null || g < 0 ? '등급 없음' : (est ? '예상 ' : '') + GRADE[g]; }
  function dot(g, est) { return '<i class="dot g' + (g == null || g < 0 ? 'n' : g) + (est ? ' est' : '') + '" aria-hidden="true"></i>'; }
  function dayGrade(d) {
    var rec = dayRec(d);
    if (rec) return { g: rec.grade, est: false };
    if (bigSessionsOn(d).length) return { g: dayProfile(d).grade, est: true };
    return { g: -1, est: false };
  }
  function isWet(d) { var wx = weatherOn(d); return !!(wx && (wx.rain_or_snow || wx.pop_max >= 60)); }
  function shortDate(d) { var o = dObj(d); return (o.getMonth() + 1) + '.' + o.getDate() + ' ' + DOW[o.getDay()]; }
  function setActiveNav(view) {
    [].forEach.call(document.querySelectorAll('.tabs a, .bottombar a'), function (a) {
      if (a.getAttribute('data-view') === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var dl = $('.data-link'); if (view === 'data') dl.setAttribute('aria-current', 'page'); else dl.removeAttribute('aria-current');
    document.body.setAttribute('data-view', view);
  }

  // ------------------------------------------------------------------ router
  function parseHash() {
    var h = location.hash.replace(/^#\/?/, '');
    var q = h.indexOf('?');
    var view = (q >= 0 ? h.slice(0, q) : h) || 'calendar';
    var params = {};
    if (q >= 0) h.slice(q + 1).split('&').forEach(function (kv) { if (!kv) return; var p = kv.split('='); params[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); });
    return { view: view, params: params };
  }
  function go(view, params) { location.hash = '#/' + view + qs(params || {}); }
  function route() {
    var r = parseHash();
    var views = { calendar: viewCalendar, route: viewRoute, card: viewCard, ops: viewOps, data: viewData };
    var fn = views[r.view] || viewCalendar;
    document.body.classList.toggle('solo', r.view === 'card' && r.params.solo === '1');
    setActiveNav(views[r.view] ? r.view : 'calendar');
    hideTip();
    fn(r.params);
    var st = S.state;
    [].forEach.call(document.querySelectorAll('a[data-view="route"]'), function (a) { a.href = '#/route' + qs(st.session ? { s: st.session } : { d: st.date }); });
    [].forEach.call(document.querySelectorAll('a[data-view="card"]'), function (a) { a.href = '#/card' + qs({ s: st.session, lang: st.lang }); });
    if (S._rendered) window.scrollTo(0, 0);
    S._rendered = true;
  }

  // ------------------------------------------------------------------ view 1: calendar
  var VOICES = [
    { pain: '조기 만차', q: '걱정대로 공연 시작 약 2시간 전에 도착했는데도 체조경기장 P5는 이미 만차였고', src: '관람 후기, 2026.11.4' },
    { pain: '긴 출차', q: '올림픽공원 수영장 주차장을 이용했다가 출차만 1시간 가까이 걸렸던 기억이 있어서', src: '관람 후기, 2026.4.2' },
    { pain: '귀가 혼잡', q: '공연이 끝난 후 귀갓길의 지하철은 완전 지옥철', src: '관람 후기, 2026.11.28' },
    { pain: '한국어 위주 안내', q: '안내가 한국어 위주라... 다들 어리둥절하심..', src: '관람 후기, 2025.3.1' }
  ];
  function heroHtml() {
    var P = S.data.parking, rec = dayRec(DEMO_DATE), L = linkedOn(DEMO_DATE);
    var ratio = rec ? (rec.peak.v / P.mean_occ[rec.peak.s]).toFixed(1) : '';
    return '<section class="hero">' +
      '<div class="hero-main"><h1>공연이 겹치는 날,<br>언제 붐비고 어디로 돌아갈지 먼저 알려 드려요</h1>' +
      '<p class="lede">올림픽공원 공연 일정과 2025년 입출차 241만 건으로 붐비는 날과 시간, 귀갓길 인근 역을 안내합니다.</p>' +
      '<ol class="how"><li><b>1</b>날짜 고르기</li><li><b>2</b>몇 시에 붐비는지 확인</li><li><b>3</b>귀가 역과 외국어 카드</li></ol>' +
      (rec ? '<a class="case" href="#/calendar' + qs({ d: DEMO_DATE }) + '"><span class="case-k">2025년 5월 17일 공연장 3곳 동시 공연</span>' +
        '<span class="case-v"><b>' + fmtN(rec.peak.v) + '대</b><small>최고 동시 주차 · 같은 시각 평균의 ' + ratio + '배</small></span>' +
        (L ? '<span class="case-v"><b>' + fmtN(L.aud_max) + '명</b><small>시간대 최대 관람객</small></span>' : '') + '</a>' : '') +
      '</div>' +
      '<div class="hero-voices"><p class="voices-head">관람객이 겪은 불편</p><ul class="voices">' +
      VOICES.map(function (v) { return '<li><span class="pain">' + esc(v.pain) + '</span><q>' + esc(v.q) + '</q><cite>' + esc(v.src) + ', 네이버 블로그</cite></li>'; }).join('') +
      '</ul></div></section>';
  }

  function upcomingStrip(sel) {
    var td = today(), h = '';
    for (var i = 0; i < 14; i++) {
      var d = addDays(td, i), dg = dayGrade(d), ov = overlapOn(d), nb = bigVenuesOn(d).length;
      h += '<button type="button" class="dchip' + (d === sel ? ' on' : '') + (nb ? '' : ' quiet') + '" data-d="' + d + '" aria-pressed="' + (d === sel) + '">' +
        '<span class="dw' + (dow(d) === 0 ? ' sun' : dow(d) === 6 ? ' sat' : '') + '">' + (i === 0 ? '오늘' : DOW[dow(d)]) + '</span>' +
        '<span class="dd">' + dObj(d).getDate() + '</span>' +
        '<span class="dg">' + (nb ? dot(dg.g, dg.est) + '<em class="g' + dg.g + '">' + GRADE[dg.g] + '</em>' : '<em>공연 없음</em>') + '</span>' +
        (ov.level === 2 ? '<span class="ovb">겹침</span>' : '') + (isWet(d) ? '<span class="wet" title="비·눈 예보">' + ICON.rain + '</span>' : '') +
        '</button>';
    }
    return '<div class="strip-wrap"><div class="sec-head"><h2>앞으로 2주</h2><span class="muted small">공연장 2곳 이상 공연이 겹치는 날을 표시합니다</span></div><div class="strip" role="group" aria-label="앞으로 2주 날짜">' + h + '</div></div>';
  }

  function viewCalendar(p) {
    var d = p.d || S.state.date || DEMO_DATE;
    S.state.date = d;
    var months = monthsAvailable();
    var month = p.m || d.slice(0, 7);
    if (months.indexOf(month) < 0) month = d.slice(0, 7) <= months[0] ? months[0] : months[months.length - 1];
    var mi = months.indexOf(month);
    var y = +month.slice(0, 4), mo = +month.slice(5, 7);
    var first = new Date(y, mo - 1, 1).getDay(), nd = new Date(y, mo, 0).getDate(), td = today();
    var cells = '';
    DOW.forEach(function (w, i) { cells += '<div class="dow' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '') + '" aria-hidden="true">' + w + '</div>'; });
    for (var i = 0; i < first; i++) cells += '<div class="day empty" aria-hidden="true"></div>';
    for (var k = 1; k <= nd; k++) {
      var ds = month + '-' + pd(k), w = (first + k - 1) % 7;
      var nb = bigVenuesOn(ds).length, ns = sessionsOn(ds).length, ov = overlapOn(ds), dg = dayGrade(ds);
      var label = fmtDate(ds) + (nb ? ', ' + gradeWord(dg.g, dg.est) : '') + (ns ? ', 공연 ' + ns + '건' : '') + (ov.level === 2 ? ', ' + ov.text : '');
      cells += '<button type="button" class="day' + (w === 0 ? ' sun' : w === 6 ? ' sat' : '') + (ds === td ? ' today' : '') + (ov.level === 2 ? ' ov' : '') + '" data-d="' + ds + '" aria-pressed="' + (ds === d) + '" aria-label="' + esc(label) + '">' +
        '<span class="dn">' + k + '</span>' +
        (nb ? '<span class="dgl g' + dg.g + (dg.est ? ' est' : '') + '">' + dot(dg.g, dg.est) + '<span class="gt">' + GRADE[dg.g] + '</span></span>' : '') +
        (ov.level === 2 ? '<span class="ovt">겹침<span class="ovn"> ' + ov.n + '곳</span></span>' : ns ? '<span class="nst">공연 ' + ns + '</span>' : '') +
        (isWet(ds) ? '<span class="wet">' + ICON.rain + '</span>' : '') + '</button>';
    }
    var html = heroHtml() + upcomingStrip(d) +
      '<div class="cal-layout"><section class="card cal-card">' +
      '<div class="cal-nav"><button type="button" class="icon-btn" id="prevM" aria-label="이전 달"' + (mi <= 0 ? ' disabled' : '') + '>‹</button><h2>' + y + '년 ' + mo + '월</h2><button type="button" class="icon-btn" id="nextM" aria-label="다음 달"' + (mi >= months.length - 1 ? ' disabled' : '') + '>›</button>' +
      '<div class="cal-jump"><button type="button" class="pill" id="goToday">오늘</button><button type="button" class="pill" id="goDemo">2025년 사례</button></div></div>' +
      '<div class="cal" role="group" aria-label="' + y + '년 ' + mo + '월 날짜">' + cells + '</div>' +
      '<div class="legend">' + dot(0) + '보통 ' + dot(1) + '혼잡 ' + dot(2) + '매우 혼잡 <span class="sep"></span>' + dot(2, true) + '예상(2025년 같은 유형 날 기준) <span class="sep"></span><span class="ovt inline">겹침</span>공연장 2곳 이상 <span class="wet">' + ICON.rain + '</span>비·눈 예보</div>' +
      '</section><aside id="dayDetail" class="detail"></aside></div>';
    $('#view').innerHTML = html;
    $('#view').querySelectorAll('.day[data-d], .dchip[data-d]').forEach(function (b) { b.addEventListener('click', function () { go('calendar', { d: b.getAttribute('data-d') }); }); });
    $('#prevM') && $('#prevM').addEventListener('click', function () { go('calendar', { d: d, m: months[mi - 1] }); });
    $('#nextM') && $('#nextM').addEventListener('click', function () { go('calendar', { d: d, m: months[mi + 1] }); });
    $('#goToday').addEventListener('click', function () { go('calendar', { d: today() }); });
    $('#goDemo').addEventListener('click', function () { go('calendar', { d: DEMO_DATE }); });
    renderDayDetail(d);
    var on = $('.dchip.on'); if (on && on.offsetLeft + on.offsetWidth > on.parentNode.clientWidth) on.parentNode.scrollLeft = on.offsetLeft - 16;
  }

  function weatherLine(d) {
    var wx = weatherOn(d);
    if (!wx) return '';
    return '<div class="wx' + (wx.rain_or_snow ? ' wet-on' : '') + '">' + (wx.rain_or_snow ? ICON.rain : '') + '<span>' + (wx.tmin != null ? Math.round(wx.tmin) + '~' + Math.round(wx.tmax) + '℃ · ' : '') + '강수확률 ' + wx.pop_max + '%' + (wx.rain_or_snow ? ' · 비 또는 눈 예보' : '') + '</span><small>기상청 단기예보</small></div>';
  }

  function liveBox(id) { return '<div id="' + id + '" class="live"><p class="muted small">실시간 주차현황을 불러오는 중…</p></div>'; }
  function logBaseline(now) {
    var rows = (S.plog && S.plog.rows) || [], m = now.getHours() * 60 + now.getMinutes(), td = today(), vals = [];
    rows.forEach(function (r) {
      if (r[0].slice(0, 10) >= td) return;
      var mm = +r[0].slice(11, 13) * 60 + +r[0].slice(14, 16);
      var diff = Math.min(Math.abs(mm - m), 1440 - Math.abs(mm - m));
      if (diff <= 30) vals.push(r[1]);
    });
    if (!vals.length) return null;
    var s = 0; vals.forEach(function (v) { s += v; });
    return { avg: s / vals.length, n: vals.length };
  }
  function fillLive(id) {
    loadLive(function (L) {
      var box = document.getElementById(id); if (!box) return;
      if (!L.ok) { box.innerHTML = '<p class="muted small">실시간 주차현황을 불러오지 못했습니다. 잠시 후 다시 확인해 주세요.</p>'; return; }
      var now = new Date(), bl = logBaseline(now), diff = bl ? L.v - bl.avg : null;
      var hot = diff != null && diff >= settings().live_alert_delta;
      box.innerHTML = '<div class="live-row"><span class="live-dot" aria-hidden="true"></span><span class="live-k">지금 주차</span><b class="live-v">' + fmtN(L.v) + '대</b>' +
        (bl ? '<span class="live-d' + (hot ? ' hot' : '') + '">평소 같은 시각보다 ' + (diff >= 0 ? '+' : '') + fmtN(Math.round(diff)) + '대</span>' : '') + '</div>' +
        '<p class="muted small">동2문, 남2문, 북2문 주차장 합계 · ' + pd(now.getHours()) + ':' + pd(now.getMinutes()) + ' 조회' + (bl ? ' · 비교: 최근 같은 시각(±30분) 기록 ' + bl.n + '회 평균' : ' · 같은 시각 비교 기록을 쌓는 중') + (hot ? ' · 평소보다 빠르게 차고 있습니다' : '') + '</p>';
    });
  }

  function renderDayDetail(d) {
    var rec = dayRec(d), ss = sessionsOn(d), ov = overlapOn(d), L = linkedOn(d), dg = dayGrade(d);
    var P = S.data.parking, big = ss.filter(function (s) { return s.ev.big; }), small = ss.filter(function (s) { return !s.ev.big; });
    var h = '<div class="card"><div class="detail-date">' + fmtDate(d) + (d === today() ? ' <span class="today-t">오늘</span>' : '') + '</div>';
    if (big.length || rec) {
      h += '<div class="status g' + dg.g + '"><span class="status-k">' + (dg.est ? '예상 혼잡도' : '2025년 실제 혼잡도') + '</span><span class="status-v">' + dot(dg.g, dg.est) + GRADE[dg.g] + '</span>' +
        '<span class="status-s">' + (ov.level === 2 ? '공연장 ' + ov.n + '곳 공연이 겹치는 날' + (ov.time ? ', 공연 시간대도 겹침' : '') : big.length ? '공연장 1곳 공연' : '큰 공연 없음') + '</span></div>';
      if (rec) {
        var ratio = rec.peak.v / Math.max(P.mean_occ[rec.peak.s], 1);
        h += '<div class="kpis"><div><b>' + fmtN(rec.peak.v) + '대</b><span>최고 동시 주차 ' + slotLabel(rec.peak.s) + '</span></div><div><b>' + ratio.toFixed(1) + '배</b><span>같은 시각 평균 대비</span></div>' + (L ? '<div><b>' + fmtN(L.aud_max) + '명</b><span>시간대 최대 관람객</span></div>' : '<div><b>' + fmtN(rec.peak_exit.v) + '대</b><span>최대 시간당 출차</span></div>') + '</div>';
      } else {
        var pf = dayProfile(d);
        h += '<p class="muted small">2025년 ' + esc(CLASS_KO[pf.type] || pf.type) + ' ' + pf.n + '일 기록 기준 · 그중 혼잡 이상이던 날 ' + Math.round(pf.busy_rate * 100) + '%</p>';
      }
    } else {
      h += '<div class="status gn"><span class="status-k">혼잡도</span><span class="status-v">' + dot(-1) + '표시 안 함</span><span class="status-s">큰 공연장 공연이 없는 날</span></div>';
    }
    if (d === today()) h += liveBox('liveDay');
    h += weatherLine(d);
    h += '<div class="shows-h">공연 ' + ss.length + '건</div>';
    if (ss.length) {
      h += '<ul class="shows">' + big.map(function (s) {
        return '<li><a class="show" href="#/route' + qs({ s: s.key }) + '"><span class="show-time">' + hhmm(s.startMin) + (s.startEst ? '<small>추정</small>' : '') + '</span><span class="show-body"><span class="show-t">' + esc(s.ev.title_ko) + '</span><span class="show-v">' + esc(s.venue) + ' · 종료 ' + hhmm(s.endMin) + ' 추정</span></span><span class="show-go">혼잡·귀가' + ICON.arrow + '</span></a></li>';
      }).join('') + small.map(function (s) {
        return '<li><div class="show minor"><span class="show-time">' + hhmm(s.startMin) + '</span><span class="show-body"><span class="show-t">' + esc(s.ev.title_ko) + '</span><span class="show-v">' + esc(s.venue) + ' · 중소 공연장(중첩 판정 제외)</span></span></div></li>';
      }).join('') + '</ul>';
    } else h += '<p class="muted small">올림픽공원 누리집 일정안내에 등록된 공연이 없습니다.</p>';
    h += '<p class="src">공연 일정: 올림픽공원 누리집 일정안내(매일 갱신)' + (rec ? ' · 주차: 입출차정보(전체구역) 2025년 기록' : ' · 예상: 2025년 입출차정보') + (L ? ' · 관람객: 연계 데이터' : '') + '</p></div>';
    $('#dayDetail').innerHTML = h;
    if (d === today()) fillLive('liveDay');
  }

  // ------------------------------------------------------------------ view 2: route
  function popChart(prof, ses, fromMin, toMin) {
    var s0 = 24, s1 = 47; // 12:00 ~ 24:00
    var G = GR(), vmax = 1;
    for (var s = s0; s <= s1; s++) vmax = Math.max(vmax, prof.occ[s], G.occ_very[s] || 0);
    var arr = settings().arrival_before_min, nowS = null;
    if (ses && ses.date === today()) { var n = new Date(); nowS = Math.floor((n.getHours() * 60 + n.getMinutes()) / 30); }
    var bars = '', axis = '', band = '';
    for (s = s0; s <= s1; s++) {
      var g = prof.g[s], m = s * 30;
      var hgt = Math.max(4, Math.round(prof.occ[s] / vmax * 100));
      var inShow = ses && m + 30 > ses.startMin && m < ses.endMin;
      var inArr = ses && m + 30 > ses.startMin - arr[0] && m < ses.startMin - arr[1];
      var tip = slotLabel(s) + ' ' + (g < 0 ? '판정 시간 외' : GRADE[g]) + ' · 동시 주차 ' + fmtN(Math.round(prof.occ[s])) + '대';
      bars += '<div class="pb' + (nowS === s ? ' now' : '') + '" data-tip="' + esc(tip) + '" tabindex="0" aria-label="' + esc(tip) + '"><i class="g' + (g < 0 ? 'n' : g) + '" style="height:' + hgt + '%"></i></div>';
      band += '<span class="' + (inShow ? 'b-show' : inArr ? 'b-arr' : '') + '"></span>';
      axis += '<span>' + (s % 4 === 0 ? (s / 2) + '시' : '') + '</span>';
    }
    return '<div class="pop"><div class="pop-bars">' + bars + '</div><div class="pop-band">' + band + '</div><div class="pop-axis">' + axis + '</div></div>' +
      '<div class="legend small">' + dot(0) + '보통 ' + dot(1) + '혼잡 ' + dot(2) + '매우 혼잡' + (ses ? '<span class="sep"></span><span class="lg-arr"></span>권장 도착 <span class="lg-show"></span>공연(종료는 추정)' : '') + '</div>';
  }

  function stationRow(st) {
    var lines = st.lines.map(function (l) { var n = l.replace('호선', ''); return '<span class="line-badge l' + n + '" aria-label="' + l + '">' + n + '</span>'; }).join('');
    var main = st.role === '기본 역';
    return '<li class="st' + (main ? ' st-main' : '') + '"><span class="st-ln">' + lines + '</span><span class="st-b"><span class="st-n">' + esc(st.name) + (main ? '<em class="warn">혼잡 구간</em>' : '') + '</span>' +
      '<span class="st-d">' + (st.exit ? esc(st.exit) : '출구 확인 예정') + (st.gate ? ' · ' + esc(st.gate) : st.exit ? '' : ' · 출입문 현장 확인 후 표시') + '</span></span></li>';
  }

  function viewRoute(p) {
    var ses = p.s ? sessionByKey(p.s) : null;
    if (!ses && !p.d) ses = sessionByKey(S.state.session) || bigSessionsOn(S.state.date)[0] || sessionsOn(S.state.date)[0] || null;
    var d = ses ? ses.date : (p.d || S.state.date || DEMO_DATE);
    S.state.date = d; if (ses) S.state.session = ses.key;
    var prof = dayProfile(d), same = sessionsOn(d), est = prof.kind !== 'history';
    var opts = '<option value="d:' + d + '"' + (ses ? '' : ' selected') + '>날짜 전체</option>' + same.map(function (s) { return '<option value="s:' + s.key + '"' + (ses && ses.key === s.key ? ' selected' : '') + '>' + hhmm(s.startMin) + ' ' + esc(s.ev.title_ko) + ' · ' + esc(s.venue) + '</option>'; }).join('');
    var h = '<div class="page-head"><h1>시간대별 혼잡과 인근 역</h1><p>공연 전후 몇 시에 붐비는지, 끝나고 어느 역으로 가면 좋은지 확인하세요.</p></div>';
    h += '<div class="toolbar card"><label class="fld"><span>날짜</span><input type="date" id="routeDate" value="' + d + '"></label><label class="fld grow"><span>공연</span><select id="sesSel">' + opts + '</select></label></div>';
    var fromMin, toMin, pre, mid, post;
    if (ses) {
      fromMin = ses.startMin - settings().pre_window_h * 60; toMin = ses.endMin + settings().post_window_h * 60;
      pre = windowGrade(prof, fromMin, ses.startMin); mid = windowGrade(prof, ses.startMin, ses.endMin); post = windowGrade(prof, ses.endMin, toMin);
    }
    var arr = settings().arrival_before_min;
    h += '<div class="route-layout"><div>';
    h += '<section class="card">';
    if (ses) {
      var ov = overlapOn(d);
      h += '<div class="show-head"><div class="sh-date">' + fmtDate(d) + (ov.level === 2 ? ' <span class="ovt inline">겹침 ' + ov.n + '곳</span>' : '') + '</div><h2>' + esc(ses.ev.title_ko) + '</h2><div class="sh-meta">' + esc(ses.venue) + ' · 시작 ' + hhmm(ses.startMin) + (ses.startEst ? '(추정)' : '') + ' · 종료 ' + hhmm(ses.endMin) + '(추정)</div></div>';
      h += '<div class="phases">' +
        '<div class="ph"><span class="ph-k">공연 전</span><span class="ph-t">' + hhmm(fromMin) + '~' + hhmm(ses.startMin) + '</span><span class="ph-g g' + (pre < 0 ? 'n' : pre) + '">' + dot(pre, est) + (pre < 0 ? '판정 시간 외' : GRADE[pre]) + '</span></div>' +
        '<div class="ph"><span class="ph-k">공연 중</span><span class="ph-t">' + hhmm(ses.startMin) + '~' + hhmm(ses.endMin) + '</span><span class="ph-g g' + (mid < 0 ? 'n' : mid) + '">' + dot(mid, est) + (mid < 0 ? '판정 시간 외' : GRADE[mid]) + '</span></div>' +
        '<div class="ph"><span class="ph-k">끝난 뒤 귀가</span><span class="ph-t">' + hhmm(ses.endMin) + '~' + hhmm(toMin) + '</span><span class="ph-g g' + (post < 0 ? 'n' : post) + '">' + dot(post, est) + (post < 0 ? '판정 시간 외' : GRADE[post]) + '</span></div></div>';
      h += '<div class="arrive"><span>권장 도착</span><b>' + hhmm(ses.startMin - arr[0]) + '~' + hhmm(ses.startMin - arr[1]) + '</b><small>시작 ' + arr[1] + '~' + arr[0] + '분 전</small></div>';
    } else {
      h += '<div class="show-head"><div class="sh-date">' + fmtDate(d) + '</div><h2>날짜 전체</h2></div><div class="status g' + prof.grade + '"><span class="status-k">' + (est ? '예상 혼잡도' : '2025년 실제 혼잡도') + '</span><span class="status-v">' + dot(prof.grade, est) + GRADE[prof.grade] + '</span></div>';
    }
    h += '<div class="sec-head"><h3>시간대별 혼잡</h3><span class="muted small">' + (est ? '2025년 ' + esc(CLASS_KO[prof.type] || prof.type) + ' ' + prof.n + '일 기준 예상' : '2025년 이날 실제 기록') + '</span></div>' + popChart(prof, ses, fromMin, toMin);
    h += '<details class="more" id="moreCharts"><summary>자세한 수치 보기</summary><div class="chart-legend"><span><i style="border-color:var(--series-1)"></i>' + (est ? '같은 유형 상위 25%' : fmtDate(d, false) + ' 실제') + '</span><span><i class="dash" style="border-color:var(--ref)"></i>2025년 평균</span><span><i class="dash" style="border-color:var(--g1)"></i>혼잡 경계</span><span><i class="dash" style="border-color:var(--g2)"></i>매우 혼잡 경계</span></div><div class="chart" id="chOcc"></div>' +
      '<p class="muted small" style="margin:10px 0 2px">시간당 출차 대수</p><div class="chart" id="chExit"></div>' + chartTable(prof) +
      '<p class="muted small">시간대 등급은 30분 단위 동시 주차 대수 등급과 시간당 출차 대수 등급 중 높은 쪽입니다. 판정 시간대 ' + fmtRule() + '.</p></details>';
    h += '<p class="note">' + ICON.info + '차량 기록으로 낸 참고 정보입니다. 대중교통과 도보 방문객은 직접 반영하지 않으며 안전 판단 기준이 아닙니다.</p></section>';
    h += '</div><div>';
    h += '<section class="card"><div class="sec-head"><h3>끝나고 이 역으로</h3></div>';
    if (ses) h += post >= 1 ? '<p class="alert g' + post + '">종료 후 ' + GRADE[post] + '. 병목 구간으로 지적된 올림픽공원역 3번 출구 대신 인근 역을 이용하세요.</p>' : post === 0 ? '<p class="alert g0">종료 후 보통 등급입니다. 현장이 붐비면 아래 인근 역을 이용하세요.</p>' : '<p class="muted small">종료 후는 판정 시간대(' + fmtRule() + ') 밖이라 등급을 표시하지 않습니다.</p>';
    h += '<ul class="stations">' + settings().stations.map(stationRow).join('') + '</ul>';
    h += '<p class="src">역, 출구, 출입문: 자주 묻는 질문정보 대중교통 안내 · 도보 경로와 소요 시간은 현장 확인 후 추가 예정</p></section>';
    h += '<section class="card"><div class="sec-head"><h3>당일 상황</h3></div>' + (d === today() ? liveBox('liveRoute') : '<p class="muted small">실시간 주차현황은 공연 당일에 표시됩니다.</p>') + (weatherLine(d) || '<p class="muted small">날씨는 단기예보 기간(약 4일)에 표시됩니다.</p>') + '</section>';
    if (ses) h += '<a class="cta" href="#/card' + qs({ s: ses.key, lang: S.state.lang || 'en' }) + '">이 공연 외국어 방문 카드 만들기' + ICON.arrow + '</a>';
    h += '</div></div>';
    $('#view').innerHTML = h;
    $('#sesSel').addEventListener('change', function (e) { var v = e.target.value; if (v.indexOf('s:') === 0) go('route', { s: v.slice(2) }); else go('route', { d: v.slice(2) }); });
    $('#routeDate').addEventListener('change', function (e) { if (!e.target.value) return; var b = bigSessionsOn(e.target.value)[0]; if (b) go('route', { s: b.key }); else go('route', { d: e.target.value }); });
    $('#moreCharts').addEventListener('toggle', function () { if (this.open) { drawOccChart($('#chOcc'), prof, ses); drawExitChart($('#chExit'), prof, ses); } });
    if (d === today()) fillLive('liveRoute');
  }

  function chartTable(prof) {
    var rows = '';
    for (var h = 12; h < 24; h++) {
      var g = Math.max(prof.g[h * 2], prof.g[h * 2 + 1]);
      rows += '<tr><td>' + h + '시</td><td class="num">' + fmtN(Math.round(prof.occ[h * 2])) + ' / ' + fmtN(Math.round(prof.occ[h * 2 + 1])) + '</td><td class="num">' + fmtN(Math.round(S.data.parking.mean_occ[h * 2])) + ' / ' + fmtN(Math.round(S.data.parking.mean_occ[h * 2 + 1])) + '</td><td class="num">' + fmtN(Math.round(prof.exit[h])) + '</td><td>' + (g < 0 ? '-' : GRADE[g]) + '</td></tr>';
    }
    return '<div class="table-scroll"><table><thead><tr><th>시각</th><th class="num">동시 주차(정각 / 30분)</th><th class="num">2025년 평균</th><th class="num">시간당 출차</th><th>등급</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  // ------------------------------------------------------------------ charts (inline SVG)
  var NS = 'http://www.w3.org/2000/svg';
  function el(name, attrs, parent) { var e = document.createElementNS(NS, name); for (var k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }

  function chartFrame(box, height) {
    var W = Math.max(280, box.clientWidth || 600), H = height;
    var m = { l: 44, r: 10, t: 10, b: 24 };
    box.innerHTML = '';
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, role: 'img' }, box);
    return { svg: svg, W: W, H: H, m: m, iw: W - m.l - m.r, ih: H - m.t - m.b };
  }

  function yAxis(f, ymax, step) {
    var g = el('g', { 'class': 'grid' }, f.svg), a = el('g', { 'class': 'axis' }, f.svg);
    for (var v = 0; v <= ymax; v += step) {
      var y = f.m.t + f.ih - v / ymax * f.ih;
      el('line', { x1: f.m.l, x2: f.m.l + f.iw, y1: y, y2: y, 'stroke-width': 1 }, g);
      var t = el('text', { x: f.m.l - 6, y: y + 4, 'text-anchor': 'end' }, a); t.textContent = fmtN(v);
    }
  }

  function thresholdLine(f, v, ymax, color) {
    var y = f.m.t + f.ih - v / ymax * f.ih;
    el('line', { x1: f.m.l, x2: f.m.l + f.iw, y1: y, y2: y, stroke: color, 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }, f.svg);
  }

  function drawOccChart(box, prof, ses) {
    if (!box) return;
    var s0 = 12, s1 = 47;
    var f = chartFrame(box, 230);
    var G = GR();
    var mean = S.data.parking.mean_occ;
    var ymax = Math.max(3000, Math.ceil(Math.max(Math.max.apply(null, prof.occ), Math.max.apply(null, G.occ_very.slice(G.s0, G.s1 + 1))) / 500) * 500);
    var x = function (s) { return f.m.l + (s - s0) / (s1 - s0) * f.iw; };
    var y = function (v) { return f.m.t + f.ih - v / ymax * f.ih; };
    if (ses) {
      var xa = x(Math.max(s0, ses.startMin / 30)), xb = x(Math.min(s1, ses.endMin / 30));
      el('rect', { x: xa, y: f.m.t, width: Math.max(0, xb - xa), height: f.ih, fill: 'var(--accent-soft)' }, f.svg);
      var lt = el('text', { x: xa + 4, y: f.m.t + f.ih - 6, fill: 'var(--accent)', 'font-size': 11 }, f.svg); lt.textContent = '공연(추정 포함)';
    }
    yAxis(f, ymax, 500);
    var ax = el('g', { 'class': 'axis' }, f.svg);
    for (var s = s0; s <= s1; s += 6) { var t = el('text', { x: x(s), y: f.H - 6, 'text-anchor': 'middle' }, ax); t.textContent = (s / 2) + '시'; }
    var tpath = function (arr) { var dd = ''; for (var k = Math.max(s0, G.s0); k <= Math.min(s1, G.s1); k++) dd += (dd ? 'L' : 'M') + x(k).toFixed(1) + ',' + y(Math.min(arr[k], ymax)).toFixed(1); return dd; };
    el('path', { d: tpath(G.occ_busy), fill: 'none', stroke: 'var(--g1)', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }, f.svg);
    el('path', { d: tpath(G.occ_very), fill: 'none', stroke: 'var(--g2)', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }, f.svg);
    function path(vals) { var d = ''; for (var s = s0; s <= s1; s++) d += (s === s0 ? 'M' : 'L') + x(s).toFixed(1) + ',' + y(vals[s]).toFixed(1); return d; }
    el('path', { d: path(mean), fill: 'none', stroke: 'var(--ref)', 'stroke-width': 2, 'stroke-dasharray': '4 3' }, f.svg);
    el('path', { d: path(prof.occ), fill: 'none', stroke: 'var(--series-1)', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, f.svg);
    // peak label
    var pk = s0; for (s = s0; s <= s1; s++) if (prof.occ[s] > prof.occ[pk]) pk = s;
    el('circle', { cx: x(pk), cy: y(prof.occ[pk]), r: 4.5, fill: 'var(--series-1)', stroke: 'var(--surface)', 'stroke-width': 2 }, f.svg);
    var pl = el('text', { x: Math.min(x(pk) + 8, f.W - 90), y: y(prof.occ[pk]) - 6, fill: 'var(--ink)', 'font-size': 12, 'font-weight': 700 }, f.svg);
    pl.textContent = slotLabel(pk) + ' ' + fmtN(Math.round(prof.occ[pk])) + '대';
    hover(f, box, s0, s1, x, function (s) {
      return '<b>' + slotLabel(s) + '</b><br>' + (prof.kind === 'history' ? '실측' : '같은 유형 상위 25%') + ' ' + fmtN(Math.round(prof.occ[s])) + '대<br>2025년 평균 ' + fmtN(Math.round(mean[s])) + '대<br>' + (prof.g[s] < 0 ? '판정 시간 외' : '혼잡 경계 ' + fmtN(G.occ_busy[s]) + '대 · 등급 ' + GRADE[prof.g[s]]);
    });
  }

  function drawExitChart(box, prof, ses) {
    if (!box) return;
    var h0 = 12, h1 = 23;
    var f = chartFrame(box, 200);
    var G = GR(), mean = S.data.parking.mean_exit;
    var vmax = 0; for (var h = h0; h <= h1; h++) vmax = Math.max(vmax, prof.exit[h], mean[h]);
    for (var hh2 = G.s0 >> 1; hh2 <= h1; hh2++) vmax = Math.max(vmax, G.exit_very[hh2]);
    var ymax = Math.max(1000, Math.ceil(vmax / 250) * 250);
    var n = h1 - h0 + 1, bw = f.iw / n;
    var y = function (v) { return f.m.t + f.ih - v / ymax * f.ih; };
    yAxis(f, ymax, 250);
    var ax = el('g', { 'class': 'axis' }, f.svg);
    for (h = h0; h <= h1; h++) {
      var cx = f.m.l + (h - h0) * bw;
      var w = Math.max(3, (bw - 8) / 2);
      var a = prof.exit[h], b = mean[h];
      el('rect', { x: cx + bw / 2 - w - 1, y: y(a), width: w, height: Math.max(0, f.m.t + f.ih - y(a)), fill: 'var(--series-1)', rx: 2 }, f.svg);
      el('rect', { x: cx + bw / 2 + 1, y: y(b), width: w, height: Math.max(0, f.m.t + f.ih - y(b)), fill: 'var(--ref)', rx: 2 }, f.svg);
      if (h % 2 === 0 || bw > 34) { var t = el('text', { x: cx + bw / 2, y: f.H - 6, 'text-anchor': 'middle' }, ax); t.textContent = h + '시'; }
    }
    for (h = Math.max(h0, G.s0 >> 1); h <= h1; h++) {
      var cx2 = f.m.l + (h - h0) * bw;
      [[G.exit_busy[h], 'var(--g1)'], [G.exit_very[h], 'var(--g2)']].forEach(function (pr) { if (pr[0] <= ymax) el('line', { x1: cx2 + 2, x2: cx2 + bw - 2, y1: y(pr[0]), y2: y(pr[0]), stroke: pr[1], 'stroke-width': 1.5, 'stroke-dasharray': '4 3' }, f.svg); });
    }
    var pk = h0; for (h = h0; h <= h1; h++) if (prof.exit[h] > prof.exit[pk]) pk = h;
    var lbl = el('text', { x: Math.min(f.m.l + (pk - h0) * bw + bw / 2, f.W - 50), y: y(prof.exit[pk]) - 6, 'text-anchor': 'middle', fill: 'var(--ink)', 'font-size': 12, 'font-weight': 700 }, f.svg);
    lbl.textContent = fmtN(Math.round(prof.exit[pk])) + '대';
    hover(f, box, h0, h1 + 0.999, function (v) { return f.m.l + (v - h0) * bw; }, function (s) {
      var hh = Math.floor(s);
      return '<b>' + hh + '시대</b><br>' + (prof.kind === 'history' ? '실측' : '같은 유형 상위 25%') + ' ' + fmtN(Math.round(prof.exit[hh])) + '대<br>2025년 평균 ' + fmtN(Math.round(mean[hh])) + '대' + (hh >= (G.s0 >> 1) ? '<br>혼잡 경계 ' + fmtN(G.exit_busy[hh]) + '대' : '');
    }, true);
  }

  function hover(f, box, s0, s1, x, html, isBar) {
    var guide = el('line', { y1: f.m.t, y2: f.m.t + f.ih, stroke: 'var(--muted)', 'stroke-width': 1, opacity: 0 }, f.svg);
    var hit = el('rect', { x: f.m.l, y: f.m.t, width: f.iw, height: f.ih, fill: 'transparent' }, f.svg);
    function move(ev) {
      var r = f.svg.getBoundingClientRect();
      var px = (ev.clientX - r.left) * (f.W / r.width);
      var t = s0 + (px - f.m.l) / f.iw * (s1 - s0);
      var s = isBar ? Math.floor(Math.max(s0, Math.min(s1, t))) : Math.round(Math.max(s0, Math.min(s1, t)));
      var gx = isBar ? x(s) + (x(s + 1) - x(s)) / 2 : x(s);
      guide.setAttribute('x1', gx); guide.setAttribute('x2', gx); guide.setAttribute('opacity', 0.6);
      showTip(html(s), ev.clientX, ev.clientY);
    }
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerdown', move);
    hit.addEventListener('pointerleave', function () { guide.setAttribute('opacity', 0); hideTip(); });
  }

  function showTip(html, cx, cy) {
    var t = $('#tooltip'); t.innerHTML = html; t.hidden = false;
    var w = t.offsetWidth, h = t.offsetHeight;
    var left = cx + 14, top = cy - h - 10;
    if (left + w > window.innerWidth - 8) left = cx - w - 14;
    if (top < 8) top = cy + 16;
    t.style.left = Math.max(8, left) + 'px'; t.style.top = top + 'px';
  }
  function hideTip() { var t = $('#tooltip'); if (t) t.hidden = true; }


  // ------------------------------------------------------------------ view 3: card
  function tr(lang, key, vars) {
    var s = (S.i18n.strings[lang] || {})[key];
    if (s == null) s = S.i18n.strings.en[key] || key;
    if (vars) for (var k in vars) s = s.split('{' + k + '}').join(vars[k]);
    return s;
  }

  function viewCard(p) {
    var ses = sessionByKey(p.s) || sessionByKey(S.state.session) || bigSessionsOn(S.state.date)[0] || sessionsOn(S.state.date)[0] || upcomingBig()[0] || allSessions()[0];
    S.state.session = ses.key; S.state.date = ses.date;
    var langs = S.i18n.languages;
    var lang = langs[p.lang] ? p.lang : (S.state.lang || 'en');
    S.state.lang = lang;
    var L = langs[lang], reviewed = L.status === 'reviewed', fb = S.i18n.fallback_language;
    var publicLang = reviewed ? lang : fb; // 운영 규칙: 검수 전 언어는 영어 카드로 대체
    var shareHash = '#/card' + qs({ s: ses.key, lang: publicLang, solo: 1 });
    var shareUrl = location.href.split('#')[0] + shareHash;

    if (p.solo === '1') {
      var shown = reviewed ? lang : fb;
      $('#view').innerHTML = '<div class="solo-wrap">' + cardHtml(ses, shown, false) +
        (shown !== lang ? '<p class="muted small">' + esc(L.native) + ' card is under review. Showing the English card.</p>' : '') +
        '<p class="muted small"><a href="#/card' + qs({ s: ses.key, lang: lang }) + '">OlPark SafeWay</a></p></div>';
      return;
    }
    var tabs = Object.keys(langs).map(function (k) { return '<button type="button" data-lang="' + k + '" aria-pressed="' + (k === lang) + '">' + esc(langs[k].native) + '</button>'; }).join('');
    var list = sessionsOn(ses.date).concat(upcomingBig().filter(function (s) { return s.date !== ses.date; }));
    var opts = list.map(function (s) { return '<option value="' + s.key + '"' + (s.key === ses.key ? ' selected' : '') + '>' + shortDate(s.date) + ' ' + esc(s.ev.title_ko) + '</option>'; }).join('');
    var h = '<div class="page-head"><h1>외국어 방문 카드</h1><p>공연 일시, 권장 도착 시간, 끝난 뒤 인근 역을 한 장에 담아 링크와 QR로 보냅니다.</p></div>';
    h += '<div class="card-layout"><div class="card-side">';
    h += '<section class="card"><label class="fld"><span>공연</span><select id="cardSes">' + opts + '</select></label>' +
      '<div class="fld"><span>언어</span><div class="seg" role="group" aria-label="카드 언어">' + tabs + '</div></div>' +
      '<p class="muted small">' + (reviewed ? '검수 완료' : '생성형 AI 사전 번역, 팀 검수 전 · 공유 링크와 QR은 검수 전까지 영어 카드로 연결') + '</p></section>';
    h += '<section class="card share"><div class="qr" id="qrBox" aria-label="방문 카드 QR 코드"></div><div class="share-b"><b>링크와 QR로 공유</b><input id="shareUrl" readonly value="' + esc(shareUrl) + '" aria-label="공유 링크"><div class="btns"><button type="button" class="btn" id="copyBtn">링크 복사</button><a class="btn ghost" href="' + esc(shareHash) + '">공유 화면 보기</a></div></div></section>';
    h += '<details class="more card"><summary>카드에 들어간 데이터</summary>' + cardAnnot(ses) + '</details>';
    h += '</div><div class="card-main">' + cardHtml(ses, lang, !reviewed) + '</div></div>';
    $('#view').innerHTML = h;
    $('#view').querySelectorAll('.seg button').forEach(function (b) { b.addEventListener('click', function () { go('card', { s: ses.key, lang: b.getAttribute('data-lang') }); }); });
    $('#cardSes').addEventListener('change', function (e) { go('card', { s: e.target.value, lang: lang }); });
    $('#copyBtn').addEventListener('click', function () {
      var inp = $('#shareUrl'); inp.select();
      var done = function () { $('#copyBtn').textContent = '복사됨'; };
      if (navigator.clipboard) navigator.clipboard.writeText(inp.value).then(done, function () { document.execCommand('copy'); done(); });
      else { document.execCommand('copy'); done(); }
    });
    try { var qr = qrcode(0, 'M'); qr.addData(shareUrl); qr.make(); $('#qrBox').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 1, scalable: true }); }
    catch (e) { $('#qrBox').textContent = 'QR 오류'; }
  }

  function cardHtml(ses, lang, preview) {
    var L = S.i18n.languages[lang];
    var prof = dayProfile(ses.date);
    var post = windowGrade(prof, ses.endMin, ses.endMin + settings().post_window_h * 60);
    var arr = settings().arrival_before_min, dateStr;
    try { dateStr = new Intl.DateTimeFormat(L.locale, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }).format(dObj(ses.date)); } catch (e) { dateStr = ses.date; }
    var venue = S.i18n.strings[lang]['venue_' + ses.venue] ? tr(lang, 'venue_' + ses.venue) : tr(lang, 'venue_unknown');
    var title = ses.ev.title_en || ses.ev.title_ko, wx = weatherOn(ses.date);
    return '<article class="ticket" lang="' + esc(lang === 'zh' ? 'zh-Hans' : lang) + '">' +
      (preview ? '<div class="ribbon" lang="ko">검수 전 미리보기</div>' : '') +
      '<header class="tk-head"><small>' + esc(tr(lang, 'card_title')) + '</small><h2>' + esc(title) + '</h2><p>' + esc(venue) + '</p></header>' +
      '<div class="tk-grid">' +
      '<div><span>' + esc(tr(lang, 'when')) + '</span><b>' + esc(dateStr) + '</b><em>' + esc(tr(lang, 'starts', { time: hhmm(ses.startMin) })) + '</em></div>' +
      '<div><span>' + esc(tr(lang, 'arrival')) + '</span><b>' + hhmm(ses.startMin - arr[0]) + '–' + hhmm(ses.startMin - arr[1]) + '</b><em>' + esc(tr(lang, 'arrival_basis')) + '</em></div>' +
      '</div><div class="tk-cut" aria-hidden="true"></div>' +
      '<div class="tk-body">' +
      '<div class="tk-sec"><span class="tk-k">' + esc(tr(lang, 'after')) + '</span>' + (post < 0 ? '' : '<p><span class="ph-g g' + post + '">' + dot(post) + esc(tr(lang, 'grade_' + post)) + '</span></p><p>' + esc(tr(lang, post >= 1 ? 'after_busy' : 'after_normal', { grade: tr(lang, 'grade_' + post) })) + '</p>') +
      '<p class="tk-sub">' + esc(tr(lang, 'main_station')) + '</p><p class="tk-k2">' + esc(tr(lang, 'alt_stations')) + '</p><ul><li>' + esc(tr(lang, 'st_mongchon')) + '</li><li>' + esc(tr(lang, 'st_hanseong')) + '</li><li>' + esc(tr(lang, 'st_bangi')) + '</li></ul><p class="tk-sub">' + esc(tr(lang, 'walk_pending')) + '</p></div>' +
      (wx ? '<div class="tk-sec"><span class="tk-k">' + esc(tr(lang, 'weather')) + '</span><p>' + esc(tr(lang, 'weather_text', { tmin: Math.round(wx.tmin), tmax: Math.round(wx.tmax), pop: wx.pop_max })) + '</p></div>' : '') +
      '<div class="tk-sec"><span class="tk-k">' + esc(tr(lang, 'faq')) + '</span><ul><li>' + esc(tr(lang, 'faq_hours')) + '</li><li>' + esc(tr(lang, 'faq_parking')) + '</li><li>' + esc(tr(lang, 'faq_rules')) + '</li></ul></div>' +
      '<div class="tk-sec"><span class="tk-k">' + esc(tr(lang, 'lost')) + '</span><p>' + esc(tr(lang, 'lost_text')) + '</p></div>' +
      '<p class="tk-sub">' + esc(tr(lang, 'ends_estimated', { time: hhmm(ses.endMin) })) + (ses.startEst ? ' · ' + esc(tr(lang, 'start_estimated', { time: hhmm(ses.startMin) })) : '') + '</p><p class="tk-sub">' + esc(tr(lang, 'gate')) + ': ' + esc(tr(lang, 'gate_pending')) + '</p>' +
      '</div><footer class="tk-foot">' + esc(tr(lang, 'grade_basis')) + ' ' + esc(tr(lang, 'source')) + '</footer></article>';
  }

  function cardAnnot(ses) {
    var ev = ses.ev, F = S.data.faq;
    function faqRef(k) { var f = F[k]; return f ? '자주 묻는 질문정보 "' + esc(f.title) + '"' : ''; }
    return '<ul class="annot">' +
      '<li><b>공연 제목</b> ' + (ev.title_en ? esc(ev.title_en_basis) : '영문 제목을 찾지 못해 국문 제목 표시') + '</li>' +
      '<li><b>일시, 장소</b> <a href="' + esc(ev.source.url) + '" target="_blank" rel="noopener">' + esc(ev.source.label) + '</a></li>' +
      '<li><b>시작, 종료</b> ' + esc(ses.startBasis) + ' / ' + esc(ses.endBasis) + '</li>' +
      '<li><b>권장 도착</b> 시작 ' + settings().arrival_before_min[1] + '~' + settings().arrival_before_min[0] + '분 전 · 근거 ' + faqRef('parking_time') + '</li>' +
      '<li><b>종료 후 등급</b> 종료 추정 시각부터 ' + settings().post_window_h + '시간의 최고 등급(2025년 주차 기록) · 인근 역 ' + faqRef('transit') + '</li>' +
      '<li><b>질문 요약, 유실물</b> ' + faqRef('hours') + ', ' + faqRef('parking_fee') + ', ' + faqRef('lost') + ' · 유실물 정보 공지 ' + fmtN(S.data.archive.lost_total) + '건</li>' +
      (weatherOn(ses.date) ? '<li><b>날씨</b> 기상청 단기예보, 발표 ' + esc(S.weather.base) + '</li>' : '') +
      '<li><b>번역</b> 고정 문구 틀에 공연별 항목만 넣음. 생성형 AI 사전 번역 후 팀 검수, 검수 전 언어는 영어 카드로 공유</li></ul>';
  }

  // ------------------------------------------------------------------ view 4: ops
  var OPS_DEMO_BASE = '2025-05-12';
  function viewOps(p) {
    var base = p.base || S.state.opsBase || today();
    S.state.opsBase = base;
    var showAll = p.all === '1', CL = settings().checklist;
    var items = [], nFlag = 0, nOv = 0, nVery = 0, nWet = 0;
    for (var i = 0; i < 14; i++) {
      var d = addDays(base, i), rec = dayRec(d), big = bigSessionsOn(d), ss = sessionsOn(d), ov = overlapOn(d), wx = weatherOn(d);
      if (!ss.length && !rec && !wx) continue;
      var dg = dayGrade(d), g = dg.g, wet = isWet(d) && big.length > 0;
      var flag = g >= 1 || ov.level >= 2 || wet;
      if (flag) nFlag++; if (ov.level >= 2) nOv++; if (g >= 2) nVery++; if (wet) nWet++;
      if (!flag && !showAll) continue;
      var cl = [];
      if (g >= 1) cl = cl.concat(CL['혼잡']);
      if (g >= 2) cl = cl.concat(CL['매우 혼잡']);
      if (ov.level >= 2) cl = cl.concat(CL['중첩']);
      if (wet) cl = cl.concat(CL['비·눈'] || []);
      items.push({ d: d, g: g, est: dg.est, ov: ov, big: big, small: ss.length - big.length, wx: wx, wet: wet, cl: cl, flag: flag });
    }
    var h = '<div class="page-head"><h1>운영자 점검</h1><p>앞으로 2주 중 미리 점검할 날과 점검 항목을 보여 줍니다.</p></div>';
    h += '<div class="toolbar card"><label class="fld"><span>기준일</span><input type="date" id="baseDate" value="' + base + '"></label><button type="button" class="pill" id="todayBase">오늘</button><button type="button" class="pill" id="demoBase">2025년 5월 사례</button><label class="chk"><input type="checkbox" id="showAll"' + (showAll ? ' checked' : '') + '> 모든 날짜</label></div>';
    h += '<div class="stats"><div><b>' + nFlag + '</b><span>점검 대상일</span></div><div><b>' + nOv + '</b><span>공연 겹침</span></div><div><b>' + nVery + '</b><span>매우 혼잡</span></div><div><b>' + nWet + '</b><span>공연일 비·눈</span></div></div>';
    h += '<p class="period muted small">' + fmtDate(base) + ' ~ ' + fmtDate(addDays(base, 13)) + '</p>';
    if (base === today()) h += '<section class="card">' + liveBox('liveOps') + '</section>';
    if (items.length) {
      h += '<ul class="ops-list">' + items.map(function (it, idx) {
        var ev = it.big.map(function (s) { return '<li><span class="t">' + hhmm(s.startMin) + '</span>' + esc(s.ev.title_ko) + ' <span class="muted">' + esc(s.venue) + '</span></li>'; }).join('') + (it.small ? '<li class="muted">중소 공연장 공연 ' + it.small + '건</li>' : '');
        return '<li class="ops-item' + (it.flag ? ' flag' : '') + '"><div class="oi-head"><a class="oi-date" href="#/calendar' + qs({ d: it.d }) + '">' + shortDate(it.d) + '</a>' +
          (it.g >= 0 ? '<span class="ph-g g' + it.g + '">' + dot(it.g, it.est) + gradeWord(it.g, it.est) + '</span>' : '<span class="ph-g gn">공연 없음</span>') +
          (it.ov.level === 2 ? '<span class="ovt inline">겹침 ' + it.ov.n + '곳</span>' : '') +
          (it.wx ? '<span class="oi-wx">' + (it.wet ? ICON.rain : '') + (it.wx.tmin != null ? Math.round(it.wx.tmin) + '~' + Math.round(it.wx.tmax) + '℃ ' : '') + '강수 ' + it.wx.pop_max + '%</span>' : '') + '</div>' +
          (ev ? '<ul class="oi-ev">' + ev + '</ul>' : '') +
          (it.cl.length ? '<details class="oi-cl"' + (idx === 0 ? ' open' : '') + '><summary>사전 점검 항목 ' + it.cl.length + '개</summary><ul>' + it.cl.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul></details>' : '') + '</li>';
      }).join('') + '</ul>';
    } else h += '<p class="empty card">이 기간에는 점검 대상일이 없습니다. ‘모든 날짜’를 켜면 전체 목록을 볼 수 있습니다.</p>';
    h += '<p class="note">' + ICON.info + '서비스 등급은 차량 기록 기반 참고 정보입니다. 안전요원 배치 등 최종 판단은 기관 운영 담당자가 현장 정보로 결정합니다.</p>';
    h += '<details class="more card"><summary>정부 예방 중심 4단계 인파 관리와 연결</summary><div class="table-scroll"><table><thead><tr><th>단계</th><th>이 화면에서 쓰는 정보</th></tr></thead><tbody>' +
      '<tr><td>현황조사</td><td>행사 중첩일과 일자별 혼잡 위험 등급 목록</td></tr><tr><td>계획수립</td><td>앞으로 2주 점검 대상일 목록</td></tr><tr><td>사전점검</td><td>점검 대상일의 사전 점검 항목과 단기예보 날씨</td></tr><tr><td>모니터링 및 대응</td><td>공연 당일 실시간 주차현황과 최근 같은 시각 기록 비교</td></tr></tbody></table></div>' +
      '<p class="muted small">이 화면은 주소 끝 #/ops 로 단독으로 열 수 있어 기관 서비스의 별도 탭으로 연결할 수 있습니다(실제 연계는 기관 협의 후).</p></details>';
    $('#view').innerHTML = h;
    $('#baseDate').addEventListener('change', function (e) { if (e.target.value) go('ops', { base: e.target.value, all: showAll ? 1 : '' }); });
    $('#showAll').addEventListener('change', function (e) { go('ops', { base: base, all: e.target.checked ? 1 : '' }); });
    $('#demoBase').addEventListener('click', function () { go('ops', { base: OPS_DEMO_BASE }); });
    $('#todayBase').addEventListener('click', function () { go('ops', { base: today() }); });
    if (base === today()) fillLive('liveOps');
  }

  // ------------------------------------------------------------------ data & method view
  function viewData() {
    var P = S.data.parking, G = GR(), V = S.data.validation, A = S.data.archive, Lk = S.data.linked, C = S.data.congestion;
    function pct(o) { return Math.round(o.rate * 100) + '%'; }
    var h = '<div class="page-head"><h1>데이터와 기준</h1><p>등급을 어떻게 정했고, 얼마나 맞았는지 공개합니다.</p></div>';
    h += '<div class="stats big"><div><b>' + pct(V.perf_days_busy) + '</b><span>공연일 중 혼잡 이상 판정<br>' + V.perf_days_busy.k + '/' + V.perf_days_busy.n + '일</span></div><div><b>' + pct(V.nonperf_days_busy) + '</b><span>공연 없는 날 중 혼잡 이상<br>' + V.nonperf_days_busy.k + '/' + V.nonperf_days_busy.n + '일</span></div><div><b>' + V.overlap_days_busy.k + '/' + V.overlap_days_busy.n + '</b><span>공연장 2곳 이상 겹친 날<br>혼잡 이상</span></div><div><b>' + V.congestion.our_busy + '/' + V.congestion.full_days_2025 + '</b><span>기관 만차 기록일 중<br>혼잡 이상(산정 기간 포함)</span></div></div>';
    h += '<p class="period muted small">검증: 등급 산정에 쓰지 않은 2025년 ' + V.period[0].slice(5).replace('-', '.') + '~' + V.period[1].slice(5).replace('-', '.') + ' 중 자료가 온전한 ' + V.test_days + '일</p>';
    var thRow = function (s) { return '<tr><td>' + slotLabel(s) + '</td><td class="num">' + fmtN(G.occ_busy[s]) + '</td><td class="num">' + fmtN(G.occ_very[s]) + '</td><td class="num">' + fmtN(G.exit_busy[s >> 1]) + '</td><td class="num">' + fmtN(G.exit_very[s >> 1]) + '</td></tr>'; };
    h += '<div class="two"><section class="card"><h2>등급은 이렇게 정했습니다</h2><ol class="steps-ol">' +
      '<li>2025년 입출차 ' + fmtN(P.n_used) + '건으로 30분마다 공원 전체 <b>동시 주차 대수</b>와 <b>시간당 출차 대수</b>를 계산</li>' +
      '<li>1~7월 중 자료가 온전한 ' + V.fit_days + '일의 <b>같은 시각</b> 값 중 상위 10%를 혼잡, 상위 3%를 매우 혼잡 경계로 설정</li>' +
      '<li>두 지표 중 높은 등급을 그 시간대 등급으로 사용(' + fmtRule() + ')</li>' +
      '<li>2026년 이후는 평일 또는 주말, 큰 공연장 공연 수가 같은 2025년 날의 상위 25% 수준으로 예상</li></ol>' +
      '<div class="table-scroll"><table><thead><tr><th>시각</th><th class="num">동시 주차 혼잡</th><th class="num">매우 혼잡</th><th class="num">시간당 출차 혼잡</th><th class="num">매우 혼잡</th></tr></thead><tbody>' + [32, 36, 38, 40, 42, 44].map(thRow).join('') + '</tbody></table></div></section>';
    h += '<section class="card"><h2>한계</h2><ul class="lim">' +
      '<li>차량 기록이라 대중교통, 도보 방문객 규모는 직접 나타내지 않습니다.</li>' +
      '<li>앞으로의 공연 규모(관람객 수)는 일정에 없어 예상 등급에 반영하지 못합니다.</li>' +
      '<li>종료 시각은 누리집 관람시간 또는 공연장별 평균 소요 시간을 더한 추정값입니다.</li>' +
      '<li>실시간 주차현황은 장기 주차 차량이 남을 수 있어 등급에 넣지 않고 평소 대비 증가 폭만 보여 줍니다.</li>' +
      '<li>인근 역 도보 경로와 소요 시간, 방이역 방면 출입문, 공연장별 가까운 출입문은 현장 확인 후 추가합니다.</li>' +
      '<li>방문 카드 번역은 팀 검수 전이며, 공유 링크와 QR은 영어 카드로 연결됩니다.</li></ul>' +
      '<h2 style="margin-top:18px">처리 내역</h2><dl class="kv">' +
      '<dt>입출차정보</dt><dd>원자료 ' + fmtN(P.n_raw) + '건 중 중복 ' + fmtN(P.n_dup) + '건, 출차가 입차보다 이른 ' + fmtN(P.n_negative_stay) + '건 제외</dd>' +
      '<dt>자료가 온전한 날</dt><dd>' + P.n_valid_days + '일(일부 달은 오픈API가 월 65,534건까지만 제공)</dd>' +
      '<dt>연계 데이터</dt><dd>2025년 ' + fmtN(Lk.total) + '시간, 공연일 ' + Object.keys(Lk.days).length + '일</dd>' +
      '<dt>주차장 혼잡도</dt><dd>' + C.first + ' ~ ' + C.last + ', ' + fmtN(C.n) + '건</dd>' +
      '<dt>공연정보, 대관정보</dt><dd>' + fmtN(A.perf_total) + '건, ' + fmtN(A.rent_total) + '건(일정 날짜가 없어 이력 통계로만 사용)</dd></dl></section></div>';
    h += '<section class="card"><h2>사용한 공공데이터</h2><div class="table-scroll"><table><thead><tr><th>데이터 (번호)</th><th>형태</th><th>쓰는 곳</th></tr></thead><tbody>' +
      SOURCES.map(function (s) { return '<tr><td>' + esc(s.name.replace('한국체육산업개발주식회사_', '')) + ' <span class="muted">(' + s.id + ')</span></td><td>' + s.type + '</td><td>' + esc(s.use) + '</td></tr>'; }).join('') +
      '</tbody></table></div><p class="muted small">오픈API 서비스키는 공개 코드에 넣지 않고 GitHub Actions 비밀값으로만 씁니다. 데이터 생성 ' + esc(S.data.built_at) + (S.weather ? ' · 날씨 수집 ' + esc(S.weather.fetched_at) : '') + '</p></section>';
    $('#view').innerHTML = h;
  }

  // ------------------------------------------------------------------ boot
  function footer() {
    $('#srcList').innerHTML = SOURCES.map(function (s) { return '<li>' + esc(s.name) + ' (' + s.id + ')</li>'; }).join('');
    $('#buildInfo').textContent = '데이터 갱신 ' + S.data.built_at + (S.weather ? ' · 날씨 ' + S.weather.fetched_at : '') + ' · 수집이 실패하면 마지막 정상 데이터와 이 시각을 표시합니다.';
  }
  function delegatedTips() {
    document.addEventListener('pointerover', function (e) { var t = e.target.closest && e.target.closest('[data-tip]'); if (t) { var r = t.getBoundingClientRect(); showTip(esc(t.getAttribute('data-tip')), r.left + r.width / 2, r.top); } });
    document.addEventListener('pointerout', function (e) { if (e.target.closest && e.target.closest('[data-tip]')) hideTip(); });
    document.addEventListener('focusin', function (e) { var t = e.target.closest && e.target.closest('[data-tip]'); if (t) { var r = t.getBoundingClientRect(); showTip(esc(t.getAttribute('data-tip')), r.left + r.width / 2, r.top); } });
    document.addEventListener('focusout', hideTip);
    window.addEventListener('scroll', hideTip, { passive: true });
  }
  // 처음 화면 날짜: 오늘부터 2주 안의 행사 중첩일, 없으면 가장 가까운 큰 공연일, 없으면 2025년 사례
  function firstDate() {
    var td = today(), up = allSessions().filter(function (s) { return s.ev.big && s.date >= td; });
    for (var i = 0; i < up.length && up[i].date <= addDays(td, 14); i++) if (overlapOn(up[i].date).level === 2) return up[i].date;
    return up.length ? up[0].date : DEMO_DATE;
  }
  function boot() {
    S.state = { date: null, session: null, lang: 'en', opsBase: null };
    Promise.all([
      fetch('data/site.json').then(function (r) { if (!r.ok) throw new Error('site.json ' + r.status); return r.json(); }),
      fetch('data/i18n.json').then(function (r) { if (!r.ok) throw new Error('i18n.json ' + r.status); return r.json(); }),
      fetch('data/weather.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
      fetch('data/parking_log.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
    ]).then(function (res) {
      S.data = res[0]; S.i18n = res[1]; S.weather = res[2]; S.plog = res[3];
      S.state.date = firstDate(); S.state.opsBase = today();
      footer(); delegatedTips();
      window.addEventListener('hashchange', route);
      route();
    }).catch(function (e) {
      $('#view').innerHTML = '<div class="card"><h2>데이터를 불러오지 못했습니다</h2><p class="muted">' + esc(e.message) + '. 웹 서버(예: GitHub Pages, python -m http.server)로 열어 주세요.</p></div>';
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
