/* 올팍 세이프웨이 시범 버전 – 정적 웹 화면 스크립트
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
    { no: 10, name: '한국체육산업개발주식회사_자주 묻는 질문정보', id: '15089962', type: '파일데이터', use: '방문 카드 질문 요약, 대체 역 출입문', now: '사용 중' },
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

  function windowGrade(prof, fromMin, toMin) {
    var g = 0;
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
          o.startBasis = ps ? '추정: 공연 포스터 정보(15099006)의 ' + ev.venue + ' ' + KIND_KO[venueKind(s.date)] + ' 공연 시작 시각 중앙값(' + ps.n + '건)' : '추정: 팀 설정 기본값 19:00';
        }
        var dur = ev.dur_min || settings().duration_min[ev.venue] || settings().duration_min['기타'];
        var lastStart = s.starts && s.starts.length > 1 ? toMin(s.starts[s.starts.length - 1]) : o.startMin;
        o.durMin = dur;
        o.endMin = lastStart + dur;
        o.endBasis = ev.dur_min ? '시작 시각 + ' + ev.dur_basis : '추정: 시작 시각 + ' + ev.venue + ' 평균 소요 시간 ' + dur + '분(팀 설정)';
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

  // 행사 중첩 판정: 중첩 판정 대상 공연장(팀 설정) 2곳 이상에서 같은 날 공연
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
    if (nv >= 2) return { level: 2, n: nv, text: '공연장 ' + nv + '곳 행사 중첩' + (timeOverlap ? ', 공연 시간대 겹침' : '') };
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
    [].forEach.call(document.querySelectorAll('.steps a'), function (a) {
      if (a.getAttribute('data-view') === r.view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    var dl = $('.data-link'); if (r.view === 'data') dl.setAttribute('aria-current', 'page'); else dl.removeAttribute('aria-current');
    hideTip();
    fn(r.params);
    // 단계 탭 링크에 현재 선택 유지
    var st = S.state;
    $('.steps a[data-view="calendar"]').href = '#/calendar' + qs({ d: st.date });
    $('.steps a[data-view="route"]').href = '#/route' + qs(st.session ? { s: st.session } : { d: st.date });
    $('.steps a[data-view="card"]').href = '#/card' + qs({ s: st.session, lang: st.lang });
    $('.steps a[data-view="ops"]').href = '#/ops' + qs({ base: st.opsBase });
    var hdr = $('#howto');
    if (hdr && r.view !== 'calendar' && !S._howtoTouched) hdr.open = false;
    if (S._rendered) { var m = $('#main'); if (m && window.scrollY > 120) m.focus({ preventScroll: false }); }
    S._rendered = true;
  }

  // ------------------------------------------------------------------ view 1: calendar
  function viewCalendar(p) {
    var d = p.d || S.state.date || DEMO_DATE;
    S.state.date = d;
    var months = monthsAvailable();
    var month = p.m || d.slice(0, 7);
    if (months.indexOf(month) < 0) month = d.slice(0, 7) <= months[0] ? months[0] : months[months.length - 1];
    var mi = months.indexOf(month);
    var y = +month.slice(0, 4), mo = +month.slice(5, 7);
    var first = new Date(y, mo - 1, 1).getDay();
    var nd = new Date(y, mo, 0).getDate();
    var td = today();
    var cells = '';
    DOW.forEach(function (w, i) { cells += '<div class="dow' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '') + '" aria-hidden="true">' + w + '</div>'; });
    for (var i = 0; i < first; i++) cells += '<div class="day empty" aria-hidden="true"></div>';
    for (var k = 1; k <= nd; k++) {
      var ds = month + '-' + pd(k);
      var w = (first + k - 1) % 7;
      var rec = dayRec(ds), big = bigVenuesOn(ds), small = sessionsOn(ds).length - bigSessionsOn(ds).length, ov = overlapOn(ds), wx = weatherOn(ds);
      var chips = '';
      big.forEach(function (v) { chips += '<span class="chip ev" title="' + esc(v) + '">' + esc(VENUE_SHORT[v] || v) + '</span>'; });
      if (small) chips += '<span class="chip en" title="중소 공연장 공연">+' + small + '</span>';
      if (ov.level === 2) chips += '<span class="chip ov">중첩</span>';
      if (wx && (wx.rain_or_snow || wx.pop_max >= 60)) chips += '<span class="chip cg" title="기상청 단기예보 강수확률 ' + wx.pop_max + '%">비·눈</span>';
      var gl = '', label = fmtDate(ds);
      if (rec) { gl = '<span class="gl g' + rec.grade + '">' + GRADE[rec.grade] + '</span><span class="bar g' + rec.grade + '"></span>'; label += ', 2025년 실측 혼잡 위험 등급 ' + GRADE[rec.grade]; }
      else if (big.length) { var pf = dayProfile(ds); gl = '<span class="gl g' + pf.grade + ' est">예상 ' + GRADE[pf.grade] + '</span><span class="bar g' + pf.grade + ' est"></span>'; label += ', 예상 혼잡 위험 등급 ' + GRADE[pf.grade]; }
      label += (big.length ? ', 공연장 ' + big.join(', ') : '') + (small ? ', 중소 공연장 공연 ' + small + '건' : '') + (ov.level ? ', ' + ov.text : '');
      cells += '<button type="button" class="day' + (w === 0 ? ' sun' : w === 6 ? ' sat' : '') + (ds === td ? ' today' : '') + '" data-d="' + ds + '" aria-pressed="' + (ds === d) + '" aria-label="' + esc(label) + '"><span class="dn">' + k + '</span>' + chips + gl + '</button>';
    }
    var is2025 = month <= '2025-12';
    var html = '' +
      '<div class="view-head"><div><h1>행사 중첩 위험 캘린더</h1><p>기능 1 · 날짜를 누르면 그날의 공연, 행사 중첩 판정, 혼잡 위험 등급을 봅니다. 2025년은 실측 등급, 그 밖의 날짜는 2025년 같은 유형 날짜로 낸 예상 등급입니다.</p></div>' +
      '<div class="btn-row"><button type="button" class="btn small" id="goToday">오늘</button><button type="button" class="btn small" id="goDemo">2025년 중첩 사례</button></div></div>' +
      '<div class="grid-2"><div class="panel">' +
      '<div class="cal-nav"><button type="button" id="prevM" aria-label="이전 달"' + (mi <= 0 ? ' disabled' : '') + '>‹</button><h2>' + y + '년 ' + mo + '월</h2><button type="button" id="nextM" aria-label="다음 달"' + (mi >= months.length - 1 ? ' disabled' : '') + '>›</button>' +
      '<select id="monthSel" aria-label="달 선택">' + months.map(function (m) { return '<option value="' + m + '"' + (m === month ? ' selected' : '') + '>' + m.replace('-', '년 ') + '월' + (m <= '2025-12' ? ' (실측)' : '') + '</option>'; }).join('') + '</select></div>' +
      '<div class="cal" role="group" aria-label="' + y + '년 ' + mo + '월 날짜">' + cells + '</div>' +
      '<div class="legend"><span><span class="sw" style="background:var(--g0)"></span>보통</span><span><span class="sw" style="background:var(--g1)"></span>혼잡</span><span><span class="sw" style="background:var(--g2)"></span>매우 혼잡</span><span class="chip ev" style="display:inline-block">KSPO</span> 공연장 <span class="chip ov" style="display:inline-block">중첩</span> 2곳 이상 <span class="chip en" style="display:inline-block">+2</span> 중소 공연장 <span class="chip cg" style="display:inline-block">비·눈</span> 기상청 예보</div>' +
      (is2025 ? '' : '<div class="callout">이 달의 등급은 <b>예상</b>입니다. 2025년 입출차 기록에서 같은 유형(평일 또는 주말, 큰 공연장 공연 수) 날짜의 상위 25% 수준으로 냈습니다. 큰 공연장 공연이 없는 날은 등급을 표시하지 않습니다.</div>') +
      '</div><div id="dayDetail"></div></div>' +
      periodPanel();
    $('#view').innerHTML = html;
    $('#view').querySelectorAll('.day[data-d]').forEach(function (b) { b.addEventListener('click', function () { go('calendar', { d: b.getAttribute('data-d') }); }); });
    $('#prevM') && $('#prevM').addEventListener('click', function () { go('calendar', { d: d, m: months[mi - 1] }); });
    $('#nextM') && $('#nextM').addEventListener('click', function () { go('calendar', { d: d, m: months[mi + 1] }); });
    $('#monthSel').addEventListener('change', function (e) { go('calendar', { d: d, m: e.target.value }); });
    $('#goToday').addEventListener('click', function () { go('calendar', { d: today() }); });
    $('#goDemo').addEventListener('click', function () { go('calendar', { d: DEMO_DATE }); });
    renderDayDetail(d);
  }

  function fmtTemp(v) { return (Math.round(v * 10) / 10) + '℃'; }
  function weatherHtml(d) {
    var wx = weatherOn(d);
    if (!wx) return '';
    return '<h3>날씨 예보 ' + tag('real', '기상청 단기예보') + '</h3><p>' + (wx.tmin != null ? fmtTemp(wx.tmin) + ' ~ ' + fmtTemp(wx.tmax) + ' · ' : '') + '강수확률 최대 ' + wx.pop_max + '%' + (wx.rain_or_snow ? ' · <b>비 또는 눈 예보</b>' : '') + '</p><p class="meta">발표 ' + esc(S.weather.base) + ', 올림픽공원 격자 기준. 비나 눈이 오면 역 출입구와 실내 대기 공간으로 인파가 몰릴 수 있어 점검 항목에 반영합니다.</p>';
  }

  function liveBox(id) { return '<div id="' + id + '" class="live-box"><p class="meta">실시간 주차현황을 불러오는 중입니다…</p></div>'; }
  // 최근 기록(Actions 정기 실행이 쌓는 data/parking_log.json)에서 같은 시각(±30분) 값 평균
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
  function fillLive(id, d) {
    loadLive(function (L) {
      var box = document.getElementById(id); if (!box) return;
      if (!L.ok) { box.innerHTML = '<p class="meta">실시간 주차현황(15168686)을 불러오지 못했습니다. 잠시 후 다시 확인해 주세요.</p>'; return; }
      var now = new Date(), bl = logBaseline(now);
      var diff = bl ? L.v - bl.avg : null;
      box.innerHTML = '<p><b class="big-num">' + fmtN(L.v) + '대</b> 현재 주차 ' + tag('real', '실시간 주차현황') + '</p>' +
        (bl ? '<p class="meta">최근 며칠 같은 시각(±30분) 기록 ' + bl.n + '회 평균 ' + fmtN(Math.round(bl.avg)) + '대보다 <b>' + (diff >= 0 ? '+' : '') + fmtN(Math.round(diff)) + '대</b>' + (diff >= settings().live_alert_delta ? '. 평소보다 빠르게 차고 있어 혼잡 위험이 높아지고 있습니다.' : '.') + '</p>'
          : '<p class="meta">비교 기록을 쌓는 중입니다. 정기적으로 수집한 값이 하루 이상 쌓이면 같은 시각과 비교해 보여 줍니다.</p>') +
        '<p class="meta">동2문, 남2문, 북2문 주차장 합계 · 조회 ' + pd(now.getHours()) + ':' + pd(now.getMinutes()) + '. 기관 안내대로 장기 주차 차량이 합계에 남을 수 있어 절대값보다 평소 대비 증가 폭을 봅니다.</p>';
    });
  }

  function renderDayDetail(d) {
    var rec = dayRec(d), ss = sessionsOn(d), ov = overlapOn(d), cg = congOn(d), L = linkedOn(d);
    var P = S.data.parking;
    var h = '<div class="panel"><h2>' + fmtDate(d) + (d === today() ? ' ' + tag('real', '오늘') : '') + '</h2>';
    h += '<h3>혼잡 위험 등급 ' + tag('team', '등급 산정 규칙 팀 설정') + '</h3>';
    if (rec) {
      var ratio = rec.peak.v / Math.max(P.mean_occ[rec.peak.s], 1);
      h += '<p>' + badge(rec.grade, null, true) + ' ' + tag('real', '2025년 실측') + '</p>' +
        '<dl class="kv"><dt>최고 동시 주차</dt><dd><b>' + fmtN(rec.peak.v) + '대</b> (' + slotLabel(rec.peak.s) + ') · 2025년 같은 시각 평균 ' + fmtN(Math.round(P.mean_occ[rec.peak.s])) + '대의 ' + ratio.toFixed(1) + '배</dd>' +
        '<dt>최대 시간당 출차</dt><dd><b>' + fmtN(rec.peak_exit.v) + '대</b> (' + rec.peak_exit.h + '시대) · 2025년 같은 시간대 평균 ' + fmtN(Math.round(P.mean_exit[rec.peak_exit.h])) + '대</dd>' +
        (L ? '<dt>공연 관람객 수</dt><dd><b>' + fmtN(L.aud_max) + '명</b> (시간대 최대) ' + tag('real', '연계 데이터') + '</dd>' : '') + '</dl>' +
        '<p class="meta">올림픽공원 입출차정보(전체구역, 15159093) 2025년 기록, 중복 제외. 관람객 수는 연계 데이터(15164822)의 시간대별 값</p>';
    } else {
      var pf = dayProfile(d);
      h += '<p>' + badge(pf.grade, '예상 ' + GRADE[pf.grade], true) + ' ' + tag('est', '예상') + '</p><p class="meta">2025년 입출차 기록에서 같은 유형(' + esc(CLASS_KO[pf.type] || pf.type) + ') 날짜 ' + pf.n + '일의 30분 단위 값 상위 25% 수준으로 낸 예상 등급입니다. 이 유형 날짜 중 혼잡 이상이었던 날 ' + Math.round(pf.busy_rate * 100) + '%, 매우 혼잡이었던 날 ' + Math.round(pf.very_rate * 100) + '%.</p>';
    }
    if (d === today()) h += '<h3>지금 주차 상황 ' + tag('real', '실시간') + '</h3>' + liveBox('liveDay');
    h += weatherHtml(d);
    h += '<h3>행사 중첩 판정 ' + tag('team', '판정 대상 공연장 팀 설정') + '</h3><p>' + (ov.level === 2 ? badge(2, '중첩') : badge(-1, '중첩 없음')) + ' <span class="meta">' + esc(ov.text) + '</span></p>';
    h += '<h3>공연 일정 ' + tag('real', '누리집 일정안내') + '</h3>';
    if (ss.length) {
      h += '<ul class="list-plain">' + ss.map(function (s) {
        return '<li' + (s.ev.big ? '' : ' class="minor"') + '><div class="event-title">' + esc(s.ev.title_ko) + '</div>' +
          '<div class="meta">' + esc(s.venue) + (s.ev.big ? '' : ' (중소 공연장, 중첩 판정 제외)') + ' · 시작 ' + hhmm(s.startMin) + ' ' + (s.startEst ? tag('est', '추정') : tag('real', '일정 확인')) + ' · 종료 ' + hhmm(s.endMin) + ' ' + tag('est', '추정') + (s.linked ? ' ' + tag('real', '연계 데이터 확인') : '') + '</div>' +
          '<div class="meta">출처: <a href="' + esc(s.ev.source.url) + '" target="_blank" rel="noopener">' + esc(s.ev.source.label) + '</a></div>' +
          (s.ev.big ? '<div class="btn-row"><a class="btn primary small" href="#/route' + qs({ s: s.key }) + '">시간대별 등급과 대체 역 보기 →</a></div>' : '') + '</li>';
      }).join('') + '</ul>';
    } else {
      h += '<p class="meta">올림픽공원 누리집 일정안내에 등록된 공연이 없습니다.</p>';
      h += '<div class="btn-row"><a class="btn small" href="#/route' + qs({ d: d }) + '">이 날짜 시간대별 등급 보기 →</a></div>';
    }
    if (L && L.unmatched && L.unmatched.length) {
      h += '<p class="meta">연계 데이터에는 있으나 일정안내 목록에서 찾지 못한 공연명: ' + L.unmatched.map(esc).join(', ') + '</p>';
    }
    if (cg) {
      var z = Object.keys(cg.zones).sort();
      h += '<h3>기관 주차장 혼잡도 기록 ' + tag('real', '15164156') + '</h3><p class="meta">만차 ' + cg['만차'] + '건 · 혼잡 ' + cg['혼잡'] + '건 · 원활 ' + cg['원활'] + '건</p><p class="meta">' + z.map(function (k) { return esc(k) + ' ' + cg.zones[k].map(function (r) { return r[0] + '시 ' + r[1]; }).join(', '); }).join(' · ') + '</p>';
    }
    h += '</div>';
    $('#dayDetail').innerHTML = h;
    if (d === today()) fillLive('liveDay', d);
  }

  function periodPanel() {
    var P = S.data.parking, C = S.data.congestion, Lk = S.data.linked;
    var ev = allSessions(), first = ev.length ? ev[0].date : '-', last = ev.length ? ev[ev.length - 1].date : '-';
    var wd = S.weather ? Object.keys(S.weather.days) : [];
    return '<div class="panel"><h2>데이터 기간 안내</h2><div class="table-scroll"><table><thead><tr><th>데이터</th><th>기간</th><th>캘린더 표시</th></tr></thead><tbody>' +
      '<tr><td>입출차정보(전체구역, 15159093)</td><td>' + P.period[0] + ' ~ ' + P.period[1] + ' (' + fmtN(P.n_used) + '대)</td><td>2025년 실측 등급, 이후 날짜 예상 등급의 바탕</td></tr>' +
      '<tr><td>연계 데이터(15164822)</td><td>2025년 ' + fmtN(Lk.total) + '시간, 공연일 ' + Object.keys(Lk.days).length + '일</td><td>공연 확인과 관람객 수</td></tr>' +
      '<tr><td>올림픽공원 누리집 일정안내</td><td>' + first + ' ~ ' + last + ' (매일 갱신)</td><td>공연장, 공연 시각, 중첩 판정</td></tr>' +
      '<tr><td>기상청 단기예보(15084084)</td><td>' + (wd.length ? wd[0] + ' ~ ' + wd[wd.length - 1] : '불러오지 못함') + '</td><td>비·눈 표시</td></tr>' +
      '<tr><td>실시간 주차현황(15168686)</td><td>지금</td><td>오늘 날짜 상세</td></tr>' +
      '<tr><td>주차장 혼잡도 정보(15164156)</td><td>' + C.first + ' ~ ' + C.last + ' (' + fmtN(C.n) + '건)</td><td>날짜 상세의 기관 기록</td></tr>' +
      '</tbody></table></div></div>';
  }

  // ------------------------------------------------------------------ view 2: route
  function viewRoute(p) {
    var ses = p.s ? sessionByKey(p.s) : null;
    if (!ses && !p.d) ses = sessionByKey(S.state.session) || bigSessionsOn(S.state.date)[0] || sessionsOn(S.state.date)[0] || null;
    var d = ses ? ses.date : (p.d || S.state.date || DEMO_DATE);
    S.state.date = d;
    if (ses) S.state.session = ses.key;
    var prof = dayProfile(d);
    var same = sessionsOn(d);
    var opts = same.map(function (s) { return '<option value="s:' + s.key + '"' + (ses && ses.key === s.key ? ' selected' : '') + '>' + esc(s.ev.title_ko) + ' (' + esc(s.venue) + ' ' + hhmm(s.startMin) + ')</option>'; }).join('');
    opts = '<option value="d:' + d + '"' + (ses ? '' : ' selected') + '>' + fmtDate(d) + ' 날짜 전체</option>' + opts;

    var h = '<div class="view-head"><div><h1>시간대별 혼잡 위험 등급과 대체 역</h1><p>기능 2 · 공연을 고르면 시작 전과 종료 후의 30분 단위 등급과 귀가 대체 역을 안내합니다.</p></div></div>';
    h += '<div class="panel"><div class="ops-controls"><label for="routeDate">날짜</label><input type="date" id="routeDate" value="' + d + '"><label for="sesSel">공연</label><select id="sesSel" style="flex:1;min-width:220px;padding:9px 10px;border-radius:10px;border:1px solid var(--line-2);background:var(--surface)">' + opts + '</select></div>' +
      '<p class="meta" style="margin-top:6px">공연 목록은 올림픽공원 누리집 일정안내에서 매일 가져옵니다. ' + fmtDate(d) + ' 공연 ' + same.length + '건.</p></div>';

    var fromMin, toMin, pre, mid, post;
    if (ses) {
      fromMin = ses.startMin - settings().pre_window_h * 60;
      toMin = ses.endMin + settings().post_window_h * 60;
      pre = windowGrade(prof, fromMin, ses.startMin);
      mid = windowGrade(prof, ses.startMin, ses.endMin);
      post = windowGrade(prof, ses.endMin, toMin);
    } else { fromMin = 12 * 60; toMin = 24 * 60; }
    var basisTxt = prof.kind === 'history' ? tag('real', '2025년 실측') + ' 이 날짜의 입출차 기록' : tag('est', '예상') + ' 2025년 ' + esc(CLASS_KO[prof.type] || prof.type) + ' 날짜 ' + prof.n + '일 상위 25% 수준';

    h += '<div class="grid-2"><div>';
    h += '<div class="panel">';
    if (ses) {
      var ov = overlapOn(d);
      h += '<h2>' + esc(ses.ev.title_ko) + '</h2><dl class="kv">' +
        '<dt>일시</dt><dd>' + fmtDate(ses.date) + '</dd>' +
        '<dt>공연장</dt><dd>' + esc(ses.venue) + (ov.level === 2 ? ' ' + badge(2, '중첩') + ' <span class="meta">' + esc(bigVenuesOn(d).join(', ')) + '</span>' : '') + '</dd>' +
        '<dt>시작</dt><dd>' + hhmm(ses.startMin) + ' ' + (ses.startEst ? tag('est', '추정') : tag('real', '일정 확인')) + '<div class="meta">' + esc(ses.startBasis) + '</div></dd>' +
        '<dt>종료</dt><dd>' + hhmm(ses.endMin) + ' ' + tag('est', '추정') + '<div class="meta">' + esc(ses.endBasis) + '</div></dd>' +
        '<dt>등급 근거</dt><dd>' + basisTxt + '</dd></dl>';
      h += '<div class="phase-row">' +
        phaseBox('공연 시작 전', hhmm(fromMin) + '~' + hhmm(ses.startMin), pre) +
        phaseBox('공연 중', hhmm(ses.startMin) + '~' + hhmm(ses.endMin), mid) +
        phaseBox('종료 후 귀가', hhmm(ses.endMin) + '~' + hhmm(toMin), post) + '</div>';
    } else {
      h += '<h2>' + fmtDate(d) + ' 날짜 전체</h2><p>' + badge(prof.grade, prof.kind === 'history' ? null : '예상 ' + GRADE[prof.grade], true) + ' <span class="meta">' + basisTxt + '</span></p>';
    }
    h += '<h3>30분 단위 혼잡 위험 등급</h3>' + timelineHtml(prof, fromMin, toMin, ses);
    h += '<p class="meta">시간대 등급 = 30분 단위 동시 주차 대수 등급과 그 시간대 시간당 출차 대수 등급 중 높은 쪽 ' + tag('team', '팀 설정') + '</p></div>';

    var G = GR();
    h += '<div class="panel"><h2>동시 주차 대수 (30분 단위)</h2><div class="chart-legend"><span><i style="border-color:var(--series-1)"></i>' + (prof.kind === 'history' ? fmtDate(d, false) + ' 실측' : '같은 유형 상위 25%(예상)') + '</span><span><i class="dash" style="border-color:var(--ref)"></i>2025년 일평균</span><span><i class="dash" style="border-color:var(--g1)"></i>혼잡 경계(같은 시각 상위 ' + (100 - G.rule.busy_pct) + '%)</span><span><i class="dash" style="border-color:var(--g2)"></i>매우 혼잡 경계(상위 ' + (100 - G.rule.very_pct) + '%)</span></div><div class="chart" id="chOcc"></div>' +
      '<h2 style="margin-top:14px">시간당 출차 대수</h2><div class="chart-legend"><span><i class="box" style="background:var(--series-1)"></i>' + (prof.kind === 'history' ? fmtDate(d, false) : '같은 유형 상위 25%') + '</span><span><i class="box" style="background:var(--ref)"></i>2025년 일평균</span><span><i class="dash" style="border-color:var(--g1)"></i>혼잡 경계</span><span><i class="dash" style="border-color:var(--g2)"></i>매우 혼잡 경계</span></div><div class="chart" id="chExit"></div>' +
      chartTable(prof) + '</div>';
    h += '</div><div>';

    var busy = ses ? post >= 1 : prof.grade >= 1;
    h += '<div class="panel"><h2>귀가 대체 역 안내</h2>';
    if (ses) {
      h += busy ? '<div class="callout warn"><b>종료 후 ' + GRADE[post] + '</b> · ' + hhmm(ses.endMin) + '(추정) 이후 출차와 귀가 인파가 몰립니다. 병목 구간으로 지적된 올림픽공원역 3번 출구 대신 아래 대체 역 이용을 권합니다.</div>'
        : '<div class="callout">종료 후 ' + GRADE[post] + ' · 올림픽공원역 이용이 가능하나, 혼잡하면 아래 대체 역을 이용하세요.</div>';
    }
    h += '<div class="stations">' + settings().stations.map(stationHtml).join('') + '</div>';
    h += '<p class="meta">' + tag('team', '팀 설정') + ' 대체 역 목록. 역, 출구, 출입문은 자주 묻는 질문정보(15089962)의 대중교통 안내 기준입니다. ' + esc(settings().walk_time_status) + '. 역별 혼잡은 반영하지 않습니다.</p></div>';

    h += '<div class="panel"><h2>당일 보정과 날씨</h2>';
    if (d === today()) h += '<h3>실시간 주차현황</h3>' + liveBox('liveRoute');
    else h += '<p class="meta">실시간 주차현황(15168686)은 공연 당일(오늘 날짜)에 표시합니다.</p>';
    h += weatherHtml(d) || '<p class="meta">기상청 단기예보는 오늘부터 약 4일 뒤까지 제공되어, 그 기간의 날짜에만 표시합니다.</p>';
    h += '<p class="meta">등급은 차량 기록 기반 간접 지표이며 대중교통, 도보 방문객 규모를 직접 나타내지 않습니다. 안전 판단 기준이 아닙니다.</p></div>';

    if (ses) h += '<div class="panel"><h2>다음 단계</h2><p class="meta">이 공연의 외국어 방문 카드를 만들고 링크와 QR 코드로 공유합니다.</p><div class="btn-row"><a class="btn primary" href="#/card' + qs({ s: ses.key, lang: S.state.lang || 'en' }) + '">3. 방문 카드 보기 →</a></div></div>';
    h += '</div></div>';
    $('#view').innerHTML = h;
    $('#sesSel').addEventListener('change', function (e) {
      var v = e.target.value; if (v.indexOf('s:') === 0) go('route', { s: v.slice(2) }); else go('route', { d: v.slice(2) });
    });
    $('#routeDate').addEventListener('change', function (e) {
      if (!e.target.value) return;
      var b = bigSessionsOn(e.target.value)[0];
      if (b) go('route', { s: b.key }); else go('route', { d: e.target.value });
    });
    drawOccChart($('#chOcc'), prof, ses);
    drawExitChart($('#chExit'), prof, ses);
    if (d === today()) fillLive('liveRoute', d);
  }

  function phaseBox(label, time, g) {
    return '<div class="phase"><div class="ph-label">' + label + '</div><div class="ph-time">' + time + '</div>' + badge(g) + '</div>';
  }

  function timelineHtml(prof, fromMin, toMin, ses) {
    var s0 = Math.max(0, Math.floor(fromMin / 30)), s1 = Math.min(47, Math.ceil(toMin / 30) - 1);
    var n = s1 - s0 + 1;
    var cols = 'grid-template-columns:repeat(' + n + ',minmax(0,1fr))';
    var cells = '', axis = '';
    for (var s = s0; s <= s1; s++) {
      var g = prof.g[s];
      var inShow = ses && s * 30 + 30 > ses.startMin && s * 30 < ses.endMin;
      var tip = slotLabel(s) + '~' + slotLabel(s + 1) + ' ' + (g < 0 ? '판정 시간 외' : GRADE[g]) + ' · 동시 주차 ' + fmtN(Math.round(prof.occ[s])) + '대 · ' + (s >> 1) + '시대 출차 ' + fmtN(Math.round(prof.exit[s >> 1])) + '대';
      cells += '<div class="cell ' + (g < 0 ? 'gn' : 'g' + g) + (inShow ? ' show' : '') + '" data-tip="' + esc(tip) + '" tabindex="0" aria-label="' + esc(tip) + '">' + (g === 2 ? '◆' : g === 1 ? '▲' : g === 0 ? '●' : '·') + '</div>';
      axis += '<span>' + (s % 2 === 0 ? (s / 2) + '시' : '') + '</span>';
    }
    return '<div class="timeline" style="' + cols + '">' + cells + '</div><div class="tl-axis" style="' + cols + '">' + axis + '</div>' +
      '<div class="legend">' + badge(0) + badge(1) + badge(2) + '<span class="meta">판정 시간대 ' + fmtRule() + '</span>' + (ses ? '<span class="meta">아래 굵은 선 = 공연 시간(추정 포함)</span>' : '') + '</div>';
  }

  function stationHtml(st) {
    var lines = st.lines.map(function (l) { var n = l.replace('호선', ''); return '<span class="line-badge l' + n + '" aria-label="' + l + '">' + n + '</span>'; }).join('');
    return '<div class="station' + (st.role === '기본 역' ? ' main' : '') + '"><div class="ln">' + lines + '</div>' +
      '<div class="nm">' + esc(st.name) + ' ' + tag(st.role === '기본 역' ? 'pending' : 'team', st.role) + '</div>' +
      '<div class="ds">' + (st.exit ? esc(st.exit) + ' · ' : '') + (st.gate ? esc(st.gate) : '출입문 확인 후 확정 예정') + (st.note ? '<br><span class="meta">' + esc(st.note) + '</span>' : '') + '</div></div>';
  }

  function chartTable(prof) {
    var rows = '';
    for (var h = 12; h < 24; h++) {
      rows += '<tr><td>' + h + ':00 / ' + h + ':30</td><td class="num">' + fmtN(Math.round(prof.occ[h * 2])) + ' / ' + fmtN(Math.round(prof.occ[h * 2 + 1])) + '</td><td class="num">' + fmtN(Math.round(S.data.parking.mean_occ[h * 2])) + ' / ' + fmtN(Math.round(S.data.parking.mean_occ[h * 2 + 1])) + '</td><td class="num">' + fmtN(Math.round(prof.exit[h])) + '</td><td class="num">' + fmtN(Math.round(S.data.parking.mean_exit[h])) + '</td><td>' + (Math.max(prof.g[h * 2], prof.g[h * 2 + 1]) < 0 ? '-' : GRADE[Math.max(prof.g[h * 2], prof.g[h * 2 + 1])]) + '</td></tr>';
    }
    return '<details style="margin-top:10px"><summary>표로 보기 (12시~23시)</summary><div class="table-scroll"><table><thead><tr><th>시각</th><th class="num">동시 주차</th><th class="num">2025년 평균</th><th class="num">시간당 출차</th><th class="num">2025년 평균</th><th>최고 등급</th></tr></thead><tbody>' + rows + '</tbody></table></div></details>';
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
  function viewCard(p) {
    var ses = sessionByKey(p.s) || sessionByKey(S.state.session) || bigSessionsOn(S.state.date)[0] || sessionsOn(S.state.date)[0] || upcomingBig()[0] || allSessions()[0];
    S.state.session = ses.key; S.state.date = ses.date;
    var langs = S.i18n.languages;
    var lang = langs[p.lang] ? p.lang : (S.state.lang || 'en');
    S.state.lang = lang;
    var solo = p.solo === '1';
    var L = langs[lang];
    var reviewed = L.status === 'reviewed';
    var fb = S.i18n.fallback_language;
    var publicLang = reviewed ? lang : fb; // 운영 규칙: 검수 전 언어는 영어 카드로 대체 (팀 설정)
    var shareUrl = location.href.split('#')[0] + '#/card' + qs({ s: ses.key, lang: publicLang, solo: 1 });

    if (solo) {
      // 공유 링크로 연 화면: 운영 규칙을 그대로 적용
      var shown = reviewed ? lang : fb;
      var h0 = '<div style="max-width:560px;margin:0 auto">' + cardHtml(ses, shown, false) +
        (shown !== lang ? '<p class="meta" style="margin-top:8px">' + esc(L.native) + ' card is under review. Showing the English card.</p>' : '') +
        '<p class="meta" style="margin-top:10px"><a href="#/card' + qs({ s: ses.key, lang: lang }) + '">올팍 세이프웨이에서 열기</a></p></div>';
      $('#view').innerHTML = h0;
      return;
    }

    var tabs = Object.keys(langs).map(function (k) { return '<button type="button" data-lang="' + k + '" aria-pressed="' + (k === lang) + '">' + esc(langs[k].native) + '</button>'; }).join('');
    var list = sessionsOn(ses.date).concat(upcomingBig().filter(function (s) { return s.date !== ses.date; }));
    var opts = list.map(function (s) { return '<option value="' + s.key + '"' + (s.key === ses.key ? ' selected' : '') + '>' + fmtDate(s.date, s.date.slice(0, 4) !== today().slice(0, 4)) + ' ' + esc(s.ev.title_ko) + ' (' + esc(s.venue) + ')</option>'; }).join('');
    var h = '<div class="view-head"><div><h1>다국어 방문 카드</h1><p>기능 3 · 언어를 고르면 공연별 방문 카드를 보여 주고 링크와 QR 코드로 공유합니다.</p></div></div>';
    h += '<div class="grid-2"><div>';
    h += '<div class="panel"><label class="meta" for="cardSes">공연</label><br><select id="cardSes" style="width:100%;padding:9px 10px;border-radius:10px;border:1px solid var(--line-2);background:var(--surface);margin:4px 0 12px">' + opts + '</select>' +
      '<div class="meta" style="margin-bottom:6px">언어 선택 ' + tag('team', '언어 선정 팀 설정') + '</div><div class="lang-tabs" role="group" aria-label="카드 언어">' + tabs + '</div>' +
      '<p class="meta" style="margin:10px 0 0">' + esc(L.name) + ' 상태: ' + (reviewed ? tag('real', '검수 완료') : tag('est', 'AI 초벌 번역 · 팀 검수 전')) + '</p></div>';
    h += cardHtml(ses, lang, !reviewed);
    h += '<div class="panel" style="margin-top:16px"><h2>링크와 QR 코드로 공유</h2><div class="share"><div class="qr" id="qrBox" aria-label="방문 카드 QR 코드"></div><div>' +
      '<label class="meta" for="shareUrl">공유 링크</label><input id="shareUrl" readonly value="' + esc(shareUrl) + '">' +
      '<div class="btn-row"><button type="button" class="btn small" id="copyBtn">링크 복사</button><a class="btn small" href="' + esc('#/card' + qs({ s: ses.key, lang: publicLang, solo: 1 })) + '">공유 화면 미리 보기</a></div>' +
      (publicLang !== lang ? '<p class="meta">운영 규칙 ' + tag('team', '팀 설정') + ': 검수가 끝나지 않은 언어는 영어 카드로 대체합니다. 그래서 지금 ' + esc(L.name) + ' 공유 링크와 QR은 영어 카드로 연결됩니다.</p>' : '') +
      '</div></div></div>';
    h += '</div><div>';
    h += cardAnnot(ses, lang);
    h += '</div></div>';
    $('#view').innerHTML = h;
    $('#view').querySelectorAll('.lang-tabs button').forEach(function (b) { b.addEventListener('click', function () { go('card', { s: ses.key, lang: b.getAttribute('data-lang') }); }); });
    $('#cardSes').addEventListener('change', function (e) { go('card', { s: e.target.value, lang: lang }); });
    $('#copyBtn').addEventListener('click', function () {
      var inp = $('#shareUrl'); inp.select();
      var done = function () { $('#copyBtn').textContent = '복사됨'; };
      if (navigator.clipboard) navigator.clipboard.writeText(inp.value).then(done, function () { document.execCommand('copy'); done(); });
      else { document.execCommand('copy'); done(); }
    });
    try {
      var qr = qrcode(0, 'M'); qr.addData(shareUrl); qr.make();
      $('#qrBox').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    } catch (e) { $('#qrBox').textContent = 'QR 생성 실패'; }
  }

  function tr(lang, key, vars) {
    var s = (S.i18n.strings[lang] || {})[key];
    if (s == null) s = S.i18n.strings.en[key] || key;
    if (vars) for (var k in vars) s = s.split('{' + k + '}').join(vars[k]);
    return s;
  }

  function cardHtml(ses, lang, preview) {
    var L = S.i18n.languages[lang];
    var prof = dayProfile(ses.date);
    var post = windowGrade(prof, ses.endMin, ses.endMin + settings().post_window_h * 60);
    var arr = settings().arrival_before_min;
    var dateStr;
    try { dateStr = new Intl.DateTimeFormat(L.locale, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }).format(dObj(ses.date)); }
    catch (e) { dateStr = ses.date; }
    var venueKey = 'venue_' + ses.venue;
    var venue = S.i18n.strings[lang][venueKey] ? tr(lang, venueKey) : tr(lang, 'venue_unknown');
    var title = ses.ev.title_en || ses.ev.title_ko;
    var wx = weatherOn(ses.date);
    var h = '<article class="visit-card" lang="' + esc(lang === 'zh' ? 'zh-Hans' : lang) + '">' +
      (preview ? '<div class="preview-ribbon" lang="ko">' + (lang === S.i18n.fallback_language ? '영어 카드 · 팀 검수 전(대체 기준 언어로 공유)' : '검수 전 미리보기 · 공유 링크와 QR은 검수 완료 전까지 영어 카드로 연결') + '</div>' : '') +
      '<div class="vc-head"><small>' + esc(tr(lang, 'card_title')) + '</small><h2>' + esc(title) + '</h2></div><div class="vc-body">' +
      '<div class="vc-sec"><h3>' + esc(tr(lang, 'when')) + '</h3><p><b>' + esc(dateStr) + '</b> · ' + esc(tr(lang, 'starts', { time: hhmm(ses.startMin) })) + '</p>' +
      (ses.startEst ? '<p class="meta">' + esc(tr(lang, 'start_estimated', { time: hhmm(ses.startMin) })) + '</p>' : '') +
      '<p class="meta">' + esc(tr(lang, 'ends_estimated', { time: hhmm(ses.endMin) })) + '</p></div>' +
      '<div class="vc-sec"><h3>' + esc(tr(lang, 'venue')) + '</h3><p>' + esc(venue) + '</p></div>' +
      (wx ? '<div class="vc-sec"><h3>' + esc(tr(lang, 'weather')) + '</h3><p>' + esc(tr(lang, 'weather_text', { tmin: Math.round(wx.tmin), tmax: Math.round(wx.tmax), pop: wx.pop_max })) + '</p></div>' : '') +
      '<div class="vc-sec"><h3>' + esc(tr(lang, 'arrival')) + '</h3><p><b>' + esc(tr(lang, 'arrival_text', { from: hhmm(ses.startMin - arr[0]), to: hhmm(ses.startMin - arr[1]) })) + '</b></p><p class="meta">' + esc(tr(lang, 'arrival_basis')) + '</p></div>' +
      '<div class="vc-sec"><h3>' + esc(tr(lang, 'gate')) + '</h3><p class="meta">' + esc(tr(lang, 'gate_pending')) + '</p></div>' +
      '<div class="vc-sec"><h3>' + esc(tr(lang, 'after')) + '</h3><p>' + badge(post, tr(lang, 'grade_' + post)) + '</p><p>' + esc(tr(lang, post >= 1 ? 'after_busy' : 'after_normal', { grade: tr(lang, 'grade_' + post) })) + '</p>' +
      '<p class="meta">' + esc(tr(lang, 'main_station')) + '</p>' +
      '<p style="margin-top:6px"><b>' + esc(tr(lang, 'alt_stations')) + '</b></p><ul><li>' + esc(tr(lang, 'st_mongchon')) + '</li><li>' + esc(tr(lang, 'st_hanseong')) + '</li><li>' + esc(tr(lang, 'st_bangi')) + '</li></ul><p class="meta">' + esc(tr(lang, 'walk_pending')) + '</p></div>' +
      '<div class="vc-sec"><h3>' + esc(tr(lang, 'faq')) + '</h3><ul><li>' + esc(tr(lang, 'faq_hours')) + '</li><li>' + esc(tr(lang, 'faq_parking')) + '</li><li>' + esc(tr(lang, 'faq_rules')) + '</li></ul></div>' +
      '<div class="vc-sec"><h3>' + esc(tr(lang, 'lost')) + '</h3><p>' + esc(tr(lang, 'lost_text')) + '</p></div>' +
      '</div><div class="vc-foot">' + esc(tr(lang, 'grade_basis')) + '<br>' + esc(tr(lang, 'source')) + '</div></article>';
    return h;
  }

  function cardAnnot(ses, lang) {
    var ev = ses.ev, F = S.data.faq, langs = S.i18n.languages;
    var rows = Object.keys(langs).map(function (k) { var L = langs[k]; return '<tr><td>' + esc(L.name) + '</td><td>' + (L.status === 'reviewed' ? '검수 완료' : 'AI 초벌 번역, 팀 검수 전') + '</td><td>' + (k === S.i18n.fallback_language ? '영어 카드(대체 기준 언어)' : L.status === 'reviewed' ? esc(L.native) + ' 카드' : '영어 카드로 대체') + '</td></tr>'; }).join('');
    function faqRef(k) { var f = F[k]; return f ? '자주 묻는 질문정보 ' + f.id + '번 "' + esc(f.title) + '"(' + f.date + ')' : ''; }
    return '<div class="panel"><h2>카드 구성과 데이터 출처</h2><ul class="annot">' +
      '<li><b>공연 제목</b> ' + (ev.title_en ? esc(ev.title_en_basis) : '영문 제목을 찾지 못해 국문 제목 그대로 표시') + '</li>' +
      '<li><b>공연 일시, 장소</b> <a href="' + esc(ev.source.url) + '" target="_blank" rel="noopener">' + esc(ev.source.label) + '</a>(매일 갱신)' + (ses.linked ? ', 2025년 연계 데이터(15164822)로 공연일 확인' : '') + '</li>' +
      '<li><b>시작·종료 시각</b> ' + esc(ses.startBasis) + ' / ' + esc(ses.endBasis) + '</li>' +
      '<li><b>권장 도착 시간대</b> 시작 ' + settings().arrival_before_min[0] + '~' + settings().arrival_before_min[1] + '분 전 ' + tag('team', '팀 설정') + ' · 근거: ' + faqRef('parking_time') + '</li>' +
      '<li><b>가까운 출입문</b> 공연장별 출입문은 현장 확인 후 표시 ' + tag('pending', '준비 중') + '</li>' +
      '<li><b>종료 후 등급</b> 종료 추정 시각부터 ' + settings().post_window_h + '시간 동안의 최고 등급(2025년 주차 기록, 실측 또는 같은 유형 평균) · <b>대체 역</b> ' + faqRef('transit') + ' 기준 ' + tag('team', '팀 설정') + '</li>' +
      '<li><b>자주 묻는 질문 요약</b> ' + faqRef('hours') + ', ' + faqRef('parking_fee') + ', ' + faqRef('smoking') + ', ' + faqRef('drone') + '</li>' +
      '<li><b>유실물 문의 방법</b> ' + faqRef('lost') + '. 유실물 정보(15038496) 공지 ' + fmtN(S.data.archive.lost_total) + '건 중 최근 공지: ' + S.data.archive.lost_recent.slice(0, 2).map(function (x) { return esc(x.title) + '(' + x.date + ')'; }).join(', ') + '</li>' +
      (weatherOn(ses.date) ? '<li><b>날씨</b> 기상청 단기예보(15084084), 발표 ' + esc(S.weather.base) + '</li>' : '') +
      '</ul><p class="meta">고정 문구 틀에 공연별 변동 항목(제목, 일시, 장소, 도착 시간대, 종료 후 등급)만 넣어 검수 분량을 줄였습니다. 문구는 생성형 AI로 사전 번역했으며 팀 검수 후 게시합니다.</p>' +
      '<h3>언어별 검수 상태 ' + tag('team', '팀 설정 규칙') + '</h3><div class="table-scroll"><table><thead><tr><th>언어</th><th>상태</th><th>공유 링크·QR</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="meta">영어 카드도 팀 검수 전이며, 대체 기준 언어로 쓰입니다. 검수가 끝나면 data/i18n.json의 상태 값을 바꿔 게시합니다.</p></div>';
  }

  // ------------------------------------------------------------------ view 4: ops
  var OPS_DEMO_BASE = '2025-05-12';
  function viewOps(p) {
    var base = p.base || S.state.opsBase || today();
    S.state.opsBase = base;
    var showAll = p.all === '1';
    var rows = '', nFlag = 0, nAny = 0;
    var CL = settings().checklist;
    for (var i = 0; i < 14; i++) {
      var d = addDays(base, i);
      var rec = dayRec(d), big = bigSessionsOn(d), ss = sessionsOn(d), ov = overlapOn(d), wx = weatherOn(d);
      var prof = rec ? null : dayProfile(d);
      var g = rec ? rec.grade : (big.length ? prof.grade : -1);
      var wet = wx && (wx.rain_or_snow || wx.pop_max >= 60);
      if (!ss.length && !rec && !wx) continue;
      nAny++;
      var flag = g >= 1 || ov.level >= 2 || (wet && big.length > 0);
      if (flag) nFlag++;
      if (!flag && !showAll) continue;
      var items = [];
      if (g >= 1) items = items.concat(CL['혼잡']);
      if (g >= 2) items = items.concat(CL['매우 혼잡']);
      if (ov.level >= 2) items = items.concat(CL['중첩']);
      if (wet && big.length) items = items.concat(CL['비·눈'] || []);
      var evTxt = big.map(function (s) { return esc(s.ev.title_ko) + ' <span class="meta">(' + esc(s.venue) + ' ' + hhmm(s.startMin) + (s.startEst ? ' 추정' : '') + ')</span>'; }).join('<br>');
      var small = ss.length - big.length;
      if (small) evTxt += (evTxt ? '<br>' : '') + '<span class="meta">중소 공연장 공연 ' + small + '건</span>';
      if (!evTxt) evTxt = '<span class="meta">공연 일정 없음</span>';
      var basis = rec ? '실측 최고 ' + fmtN(rec.peak.v) + '대(' + slotLabel(rec.peak.s) + ') · 출차 ' + fmtN(rec.peak_exit.v) + '대(' + rec.peak_exit.h + '시대)' : (big.length ? '예상: 2025년 ' + esc(CLASS_KO[prof.type] || prof.type) + ' ' + prof.n + '일 중 혼잡 이상 ' + Math.round(prof.busy_rate * 100) + '%' : '큰 공연 없음');
      var wxTxt = wx ? (wx.tmin != null ? Math.round(wx.tmin) + '~' + Math.round(wx.tmax) + '℃ ' : '') + '강수 ' + wx.pop_max + '%' + (wx.rain_or_snow ? ' 비·눈' : '') : '<span class="meta">-</span>';
      rows += '<tr' + (flag ? ' class="ops-row-flag"' : '') + '><td>' + '<a href="#/calendar' + qs({ d: d }) + '">' + fmtDate(d, false) + '</a></td><td data-label="행사">' + evTxt + '</td><td data-label="중첩 판정">' + (ov.level === 2 ? badge(2, '중첩') : '<span class="meta">없음</span>') + '</td><td data-label="혼잡 위험 등급">' + badge(g, g < 0 ? '해당 없음' : (rec ? null : '예상 ' + GRADE[g])) + '<div class="meta">' + basis + '</div></td><td data-label="날씨">' + wxTxt + '</td><td data-label="사전 점검 항목(팀 설정)">' + (items.length ? '<ul class="checklist">' + items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '<span class="meta">-</span>') + '</td></tr>';
    }
    var h = '<div class="view-head"><div><h1>운영자 점검 화면</h1><p>기능 4 · 기준일부터 2주간 행사 중첩일, 혼잡 위험 등급, 날씨, 사전 점검 항목을 봅니다.</p></div></div>';
    h += '<div class="callout warn"><b>참고 정보입니다.</b> 서비스 등급은 차량 기록 기반 간접 지표이며, 안전요원 배치 등 최종 판단은 기관 운영 담당자가 현장 정보로 결정합니다.</div>';
    h += '<div class="panel"><div class="ops-controls"><label for="baseDate">기준일</label><input type="date" id="baseDate" value="' + base + '"><button type="button" class="btn small" id="todayBase">오늘 기준</button><button type="button" class="btn small" id="demoBase">2025년 사례 (5.12 기준)</button><label class="ops-filter"><input type="checkbox" id="showAll"' + (showAll ? ' checked' : '') + '> 모든 날짜 보기</label></div>' +
      '<p class="meta" style="margin:8px 0 0">' + fmtDate(base) + ' ~ ' + fmtDate(addDays(base, 13)) + ' · 일정이나 기록이 있는 날 ' + nAny + '일 중 점검 대상(혼잡 이상, 행사 중첩, 공연일 비·눈 예보) ' + nFlag + '일' + (showAll ? '' : ' · 점검 대상일만 표시') + '</p>';
    if (base === today()) h += '<div style="margin-top:10px"><b>지금 주차 상황</b> ' + liveBox('liveOps') + '</div>';
    if (rows) h += '<div class="table-scroll" style="margin-top:10px"><table class="resp"><thead><tr><th>날짜</th><th>행사</th><th>중첩 판정</th><th>혼잡 위험 등급</th><th>날씨</th><th>사전 점검 항목 ' + tag('team', '팀 설정') + '</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    else if (nAny) h += '<div class="callout">이 기간에는 점검 대상일이 없습니다. ‘모든 날짜 보기’로 전체 목록을 볼 수 있습니다.</div>';
    else h += '<div class="callout">이 기간에는 표시할 일정과 기록이 없습니다.</div>';
    h += '</div>';

    var OC = S.data.overlap_cases;
    h += '<div class="grid-2"><div class="panel"><h2>2025년 행사 중첩 사례 (관람객 수 상위)</h2><div class="table-scroll"><table><thead><tr><th>날짜</th><th>공연장</th><th class="num">관람객 수</th><th class="num">최고 동시 주차</th><th>등급</th></tr></thead><tbody>' +
      OC.map(function (c) {
        return '<tr><td><a href="#/calendar' + qs({ d: c.date }) + '">' + fmtDate(c.date, false) + '</a></td><td>' + c.venues.map(function (v) { return esc(VENUE_SHORT[v] || v); }).join(', ') + '</td><td class="num">' + fmtN(c.aud_max) + '</td><td class="num">' + fmtN(c.peak.v) + ' <span class="meta">' + slotLabel(c.peak.s) + '</span></td><td>' + badge(c.grade) + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="meta">관람객 수: 연계 데이터(15164822)의 시간대별 값 중 최대. 공연장: 누리집 일정안내. 최고 동시 주차: 입출차정보(전체구역, 15159093)</p></div>';

    var C = S.data.congestion.dates, byM = {}, CC = S.data.validation.congestion;
    Object.keys(C).forEach(function (d) { var m = d.slice(0, 7); byM[m] = byM[m] || { days: 0, full: 0, busy: 0 }; byM[m].days++; byM[m].full += C[d]['만차']; byM[m].busy += C[d]['혼잡']; });
    h += '<div class="panel"><h2>기관 주차장 혼잡도 기록과 서비스 등급 대조</h2><p>2025년 기관 기록에 만차가 있는 날 <b>' + CC.full_days_2025 + '일</b> 중 서비스 등급이 혼잡 이상인 날 <b>' + CC.our_busy + '일</b>, 매우 혼잡인 날 <b>' + CC.our_very + '일</b></p><p class="meta">주차장 혼잡도 정보(15164156) ' + S.data.congestion.first + ' ~ ' + S.data.congestion.last + '. 기관 기록은 구역별 만차 여부이고 서비스 등급은 공원 전체 동시 주차 대수 기준이라 단위가 다릅니다.</p><div class="table-scroll"><table><thead><tr><th>월</th><th class="num">기록일</th><th class="num">만차 기록</th><th class="num">혼잡 기록</th></tr></thead><tbody>' +
      Object.keys(byM).sort().reverse().map(function (m) { return '<tr><td><a href="#/calendar' + qs({ m: m, d: m + '-01' }) + '">' + m + '</a></td><td class="num">' + byM[m].days + '</td><td class="num">' + byM[m].full + '</td><td class="num">' + byM[m].busy + '</td></tr>'; }).join('') +
      '</tbody></table></div></div></div>';

    h += '<div class="panel"><h2>정부 예방 중심 4단계 인파 관리 지원 ' + tag('team', '단계별 대응 팀 설정') + '</h2><div class="table-scroll"><table class="stage-table"><thead><tr><th>단계</th><th>서비스 지원 내용</th><th>현재 상태</th></tr></thead><tbody>' +
      '<tr><td>현황조사</td><td>행사 중첩일과 일자별 혼잡 위험 등급 목록</td><td>2025년 실측 등급, 2025년 중첩 사례 목록</td></tr>' +
      '<tr><td>계획수립</td><td>혼잡 위험 등급이 높은 날의 사전 점검 항목</td><td>동작(점검 항목은 팀 설정)</td></tr>' +
      '<tr><td>사전점검</td><td>향후 2주 점검 대상일 목록</td><td>누리집 일정 매일 갱신, 기상청 예보 반영</td></tr>' +
      '<tr><td>모니터링 및 대응</td><td>공연 당일 현재 주차 대수와 평소 대비 비교</td><td>실시간 주차현황 화면 조회</td></tr>' +
      '</tbody></table></div><p class="meta">이 화면은 주소 끝에 #/ops 를 붙여 단독으로 열 수 있어, 기관 예상 이용률 서비스 화면의 별도 탭으로 연결할 수 있는 구조입니다(실제 연계는 기관 협의 후).</p></div>';
    $('#view').innerHTML = h;
    $('#baseDate').addEventListener('change', function (e) { if (e.target.value) go('ops', { base: e.target.value, all: showAll ? 1 : '' }); });
    $('#showAll').addEventListener('change', function (e) { go('ops', { base: base, all: e.target.checked ? 1 : '' }); });
    $('#demoBase').addEventListener('click', function () { go('ops', { base: OPS_DEMO_BASE }); });
    $('#todayBase').addEventListener('click', function () { go('ops', { base: today() }); });
    if (base === today()) fillLive('liveOps', today());
  }

  // ------------------------------------------------------------------ data & method view
  function viewData() {
    var P = S.data.parking, G = GR(), V = S.data.validation, A = S.data.archive, Lk = S.data.linked;
    function pctTxt(o) { return o.k + '/' + o.n + '일 (' + Math.round(o.rate * 100) + '%)'; }
    var h = '<div class="view-head"><div><h1>데이터와 기준</h1><p>사용 데이터, 등급 산정 방법과 검증 결과, 데이터 한계를 공개합니다.</p></div></div>';
    h += '<div class="panel"><h2>공공데이터 사용 현황</h2><div class="table-scroll"><table><thead><tr><th>번호</th><th>데이터명 (데이터 번호)</th><th>형태</th><th>서비스 용도</th><th>사용 방식</th></tr></thead><tbody>' +
      SOURCES.map(function (s) { return '<tr><td>' + s.no + '</td><td>' + esc(s.name) + ' (' + s.id + ')</td><td>' + s.type + '</td><td>' + esc(s.use) + '</td><td>' + tag('real', '사용 중') + ' ' + esc(s.now) + '</td></tr>'; }).join('') +
      '</tbody></table></div><p class="meta">오픈API 서비스키는 공개 코드에 넣지 않고 GitHub Actions 비밀값으로만 씁니다. 실시간 주차현황은 기관이 공개한 조회 주소를 화면에서 직접 부릅니다.</p></div>';
    var MS = P.month_status, msTxt = Object.keys(MS).map(function (m) { var o = MS[m]; return +m.slice(5) + '월 ' + (o.status === 'full' ? '전체' : o.status === 'head' ? '앞쪽 ' + o.valid_days + '일' : '제외'); }).join(', ');
    var thRow = function (s) { return '<tr><td>' + slotLabel(s) + '</td><td class="num">' + fmtN(G.occ_busy[s]) + '대</td><td class="num">' + fmtN(G.occ_very[s]) + '대</td><td class="num">' + fmtN(G.exit_busy[s >> 1]) + '대</td><td class="num">' + fmtN(G.exit_very[s >> 1]) + '대</td></tr>'; };
    h += '<div class="grid-2"><div class="panel"><h2>혼잡 위험 등급 기준 ' + tag('team', '산정 규칙 팀 설정') + '</h2>' +
      '<p>2025년 ' + G.rule.fit_from.slice(5).replace('-', '.') + '~' + G.rule.fit_until.slice(5).replace('-', '.') + ' 중 자료가 온전한 ' + V.fit_days + '일에서 <b>같은 시각</b>의 값끼리 모아 상위 ' + (100 - G.rule.busy_pct) + '% 경계를 혼잡, 상위 ' + (100 - G.rule.very_pct) + '% 경계를 매우 혼잡으로 정했습니다. 30분 단위 동시 주차 대수와 시간당 출차 대수 중 높은 쪽 등급을 씁니다. 판정 시간대 ' + fmtRule() + '.</p>' +
      '<div class="table-scroll"><table><thead><tr><th>시각</th><th class="num">동시 주차 혼잡</th><th class="num">매우 혼잡</th><th class="num">시간당 출차 혼잡</th><th class="num">매우 혼잡</th></tr></thead><tbody>' + [32, 36, 38, 40, 42, 44].map(thRow).join('') + '</tbody></table></div>' +
      '<h3>검증 (산정에 쓰지 않은 ' + V.test_days + '일, ' + V.period[0].slice(5).replace('-', '.') + '~' + V.period[1].slice(5).replace('-', '.') + ')</h3><table><thead><tr><th>구분</th><th class="num">혼잡 이상인 날</th></tr></thead><tbody>' +
      '<tr><td>공연일(연계 데이터 기준)</td><td class="num">' + pctTxt(V.perf_days_busy) + '</td></tr>' +
      '<tr><td>공연 없는 날</td><td class="num">' + pctTxt(V.nonperf_days_busy) + '</td></tr>' +
      '<tr><td>공연장 2곳 이상 중첩일</td><td class="num">' + pctTxt(V.overlap_days_busy) + '</td></tr>' +
      '<tr><td>중첩일 중 매우 혼잡</td><td class="num">' + pctTxt(V.overlap_days_very) + '</td></tr>' +
      '<tr><td>(참고) 산정 기간 공연일 / 공연 없는 날</td><td class="num">' + pctTxt(V.fit_perf_days_busy) + ' / ' + pctTxt(V.fit_nonperf_days_busy) + '</td></tr></tbody></table>' +
      '<p class="meta">기관 주차장 혼잡도 정보(15164156)에 만차 기록이 있는 2025년 날 ' + V.congestion.full_days_2025 + '일 중 ' + V.congestion.our_busy + '일이 혼잡 이상. 공연일 관람객 수(시간대 최대)와 최고 동시 주차의 상관계수 ' + (V.aud_peak_corr == null ? '-' : V.aud_peak_corr) + '(' + V.n_aud_days + '일).</p></div>';
    h += '<div class="panel"><h2>2025년 데이터 처리</h2><dl class="kv stack">' +
      '<dt>자료가 온전한 날</dt><dd>' + P.n_valid_days + '일. 입출차정보 오픈API가 일부 달은 한 달 65,534건까지만 내주어, 그 달은 앞쪽 날만 쓰거나 제외함(' + msTxt + '). 제외한 날은 캘린더에 같은 유형 예상 등급으로 표시</dd>' +
      '<dt>입출차정보(전체구역)</dt><dd>원자료 ' + fmtN(P.n_raw) + '건, 중복 ' + fmtN(P.n_dup) + '건과 출차 시각이 입차보다 이른 ' + fmtN(P.n_negative_stay) + '건 제외, ' + fmtN(P.n_used) + '건 사용. 동시 주차 = 해당 시각까지 입차 누계 - 출차 누계(30분 단위). 2024년에 들어온 차량은 자료에 없어 1월 1일 오전 값이 낮게 잡힐 수 있음</dd>' +
      '<dt>연계 데이터</dt><dd>2025년 ' + fmtN(Lk.total) + '시간 중 공연이 있는 시간대로 공연일 ' + Object.keys(Lk.days).length + '일 확인. 공연 시작 약 1시간 전부터 종료 약 1시간 뒤까지 공연명과 관람객 수가 기록됨. 차량 대수와 날씨 값은 오픈API 응답에 없어 입출차정보와 기상청 예보로 대신함</dd>' +
      '<dt>공연 일정</dt><dd>올림픽공원 누리집 일정안내의 공연장, 기간, 공연 시각 문구에서 날짜별 시작 시각을 읽음. 공연 시각 문구 해석 결과: ' + Object.keys(S.data.parse_stat).map(function (k) { return ({ date: '날짜 지정', weekday: '요일 지정', single: '단일 시각', none: '읽지 못함(추정)', absent: '공연 없는 날 제외' })[k] + ' ' + S.data.parse_stat[k]; }).join(', ') + '</dd>' +
      '<dt>공연정보, 대관정보</dt><dd>공연정보 ' + fmtN(A.perf_total) + '건, 대관정보 ' + fmtN(A.rent_total) + '건(' + Object.keys(A.rent_years)[0] + '~' + Object.keys(A.rent_years).slice(-1)[0] + '년 제목). 두 오픈API에는 앞으로의 일정 날짜가 없어 공연장 이력 통계로만 사용</dd>' +
      '<dt>날짜 유형별 예상</dt><dd>' + Object.keys(P.profiles).map(function (k) { return esc(CLASS_KO[k]) + ' ' + P.profiles[k].n + '일'; }).join(', ') + '</dd></dl></div></div>';
    h += '<div class="panel"><h2>데이터 한계</h2><ul>' +
      '<li>주차 데이터는 차량 방문객만 반영하므로 대중교통, 도보 방문객 규모를 직접 나타내지 않습니다. 등급은 인파 밀도의 간접 지표입니다.</li>' +
      '<li>2026년 이후 등급은 2025년 같은 유형 날짜의 30분 단위 값 상위 25% 수준으로 낸 예상값입니다. 공연 규모(관람객 수)는 앞으로의 일정에 없어 반영하지 못합니다.</li>' +
      '<li>공연 종료 시각은 누리집 관람시간이 있으면 시작 시각에 더하고, 없으면 공연장별 평균 소요 시간(팀 설정)을 더한 추정값입니다.</li>' +
      '<li>실시간 주차현황은 동2문, 남2문, 북2문 주차장 합계이고 장기 주차 차량이 남을 수 있어, 등급에 직접 넣지 않고 최근 며칠 같은 시각 기록 대비 증가 폭으로 보여 줍니다.</li>' +
      '<li>대체 역 도보 경로와 소요 시간, 방이역 방면 출입문, 공연장별 가까운 출입문은 아직 탑재하지 않았습니다.</li>' +
      '<li>방문 카드 번역문은 생성형 AI 초벌 번역이며 팀 검수 전입니다. 운영 규칙에 따라 공유 링크와 QR은 영어 카드로 연결됩니다.</li>' +
      '</ul><p class="meta">데이터 생성 시각: ' + esc(S.data.built_at) + (S.weather ? ' · 날씨 수집 ' + esc(S.weather.fetched_at) : '') + ' · 재생성: python -I tools/build_data.py tools/raw tools/seed data</p></div>';
    $('#view').innerHTML = h;
  }

  // ------------------------------------------------------------------ boot
  function footer() {
    $('#srcList').innerHTML = SOURCES.map(function (s) { return '<li>' + esc(s.name) + ' (' + s.id + ')</li>'; }).join('');
    $('#buildInfo').textContent = '데이터 생성 ' + S.data.built_at + (S.weather ? ' · 날씨 ' + S.weather.fetched_at : '');
  }

  function delegatedTips() {
    document.addEventListener('pointerover', function (e) {
      var t = e.target.closest && e.target.closest('[data-tip]');
      if (t) { var r = t.getBoundingClientRect(); showTip(esc(t.getAttribute('data-tip')), r.left + r.width / 2, r.top); }
    });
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
      S.state.date = firstDate();
      S.state.opsBase = today();
      footer();
      delegatedTips();
      var ht = $('#howto'); if (ht) ht.addEventListener('toggle', function () { S._howtoTouched = true; });
      window.addEventListener('hashchange', route);
      var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (parseHash().view === 'route') route(); }, 200); });
      route();
    }).catch(function (e) {
      $('#view').innerHTML = '<div class="panel"><h2>데이터를 불러오지 못했습니다</h2><p class="meta">' + esc(e.message) + '. 웹 서버(예: GitHub Pages, python -m http.server)로 열어 주세요. 파일을 직접 열면(file://) 브라우저가 데이터 읽기를 막습니다.</p></div>';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
