"""올팍 세이프웨이 데이터 전처리 스크립트 (2판, 2025년 실데이터 기준).

입력
  tools/derived/parking_2025.json   2025 입출차정보(전체구역) 집계 (tools/agg_inout.py)
  tools/raw/api/kcisa_link.json     2025 차량입출차, 공연, 날씨정보 등 연계 데이터 (시간대별 공연명과 관람객 수)
  tools/raw/api/kcisa_perf.json     올림픽공원 공연정보
  tools/raw/api/kcisa_rent.json     올림픽공원 대관정보
  tools/raw/api/kcisa_lost.json     올림픽공원 유실물정보
  tools/raw/eventinfo/YYYYMM.json   올림픽공원 누리집 공연/행사 일정 (tools/fetch_live.py events)
  tools/raw/*.csv                   기관 파일데이터 (영문 공연정보, 공연 포스터 정보, 주차장 혼잡도 정보, 자주 묻는 질문정보)
  tools/seed/team_settings.json     팀 설정
출력
  data/site.json

사용법 (웹서비스 폴더에서):
    python -I tools/build_data.py tools/raw tools/seed data
"""
import collections
import csv
import datetime as dt
import glob
import html
import io
import json
import os
import re
import statistics
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from showtime import duration_min, starts_for  # noqa: E402

RAW, SEED, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
TOOLS = os.path.dirname(os.path.abspath(__file__))
os.makedirs(OUT, exist_ok=True)
KST = dt.timezone(dt.timedelta(hours=9))
TODAY = dt.datetime.now(KST).date()


def rp(*a):
    return os.path.join(RAW, *a)


def read_text(path):
    b = open(path, 'rb').read()
    for enc in ('utf-8-sig', 'cp949'):
        try:
            return b.decode(enc)
        except UnicodeDecodeError:
            pass
    return b.decode('cp949', 'replace')


def api_items(name):
    d = json.load(open(rp('api', 'kcisa_%s.json' % name), encoding='utf-8'))
    body = d['response']['body']
    it = body['items']['item'] if body.get('items') else []
    return int(body['totalCount']), (it if isinstance(it, list) else [it])


def norm(s):
    return re.sub(r'[^0-9a-z가-힣]', '', html.unescape(s or '').lower())


settings = json.load(open(os.path.join(SEED, 'team_settings.json'), encoding='utf-8'))
G = settings['grade_rule']
BIG = set(settings['overlap_venues'])

# ---------------------------------------------------------------- 1. 2025 입출차 집계 (15159093)
PK = json.load(open(os.path.join(TOOLS, 'derived', 'parking_2025.json'), encoding='utf-8'))
DAYS = sorted(PK['days'])
OCC = np.array([PK['days'][d]['occ'] for d in DAYS])
CORE = np.array([PK['days'][d]['occ_core'] for d in DAYS])
EXI = np.array([PK['days'][d]['exit'] for d in DAYS])
ENT = np.array([sum(PK['days'][d]['entry']) for d in DAYS])
DI = {d: i for i, d in enumerate(DAYS)}

# 자료가 온전한 날만 쓴다. 오픈API가 월 65,534건까지만 내주는 달(8, 9, 11, 12월)이 있어
#   전체가 들어온 달: 입차 기록이 있는 날 모두 사용
#   앞쪽 며칠만 들어온 달(11, 12월): 마지막 기록일을 뺀 날만 사용
#   한 달 전체에서 일부만 뽑혀 들어온 달(8, 9월): 사용하지 않음
MONTH_CAP = 70000
month_rows = collections.Counter()
month_days = collections.defaultdict(list)
for i, d in enumerate(DAYS):
    month_rows[d[:7]] += int(ENT[i])
    if ENT[i] > 0:
        month_days[d[:7]].append(d)
VALID = set()
month_status = {}
for m, rows in sorted(month_rows.items()):
    ds = month_days[m]
    if rows > MONTH_CAP:
        VALID.update(ds)
        month_status[m] = {'rows': rows, 'status': 'full', 'valid_days': len(ds)}
    elif ds and len(ds) < 15:
        VALID.update(ds[:-1])
        month_status[m] = {'rows': rows, 'status': 'head', 'valid_days': len(ds) - 1, 'until': ds[-2] if len(ds) > 1 else None}
    else:
        month_status[m] = {'rows': rows, 'status': 'sampled', 'valid_days': 0}
V = [i for i, d in enumerate(DAYS) if d in VALID]
s0 = int(G['window'][0][:2]) * 2 + (1 if G['window'][0].endswith('30') else 0)
s1 = int(G['window'][1][:2]) * 2 + (1 if G['window'][1].endswith('30') else 0)
h0 = s0 // 2
fit = [i for i in V if G['fit_from'] <= DAYS[i] <= G['fit_until']]
test = [i for i in V if DAYS[i] > G['fit_until']]
# 등급 경계: 같은 시각 분포의 상위 백분위 (30분 단위 동시 주차, 시간당 출차)
TO = np.percentile(OCC[fit], [G['busy_pct'], G['very_pct']], axis=0)
TE = np.percentile(EXI[fit], [G['busy_pct'], G['very_pct']], axis=0)
TH = {
    'occ_busy': [int(round(v)) for v in TO[0]], 'occ_very': [int(round(v)) for v in TO[1]],
    'exit_busy': [int(round(v)) for v in TE[0]], 'exit_very': [int(round(v)) for v in TE[1]],
    's0': s0, 's1': s1,
}


def slot_grades(occ, ex):
    out = []
    for s in range(48):
        if not (s0 <= s <= s1):
            out.append(-1)
            continue
        a = 2 if occ[s] >= TH['occ_very'][s] else 1 if occ[s] >= TH['occ_busy'][s] else 0
        h = s // 2
        b = 2 if ex[h] >= TH['exit_very'][h] else 1 if ex[h] >= TH['exit_busy'][h] else 0
        out.append(max(a, b))
    return out


def gstr(g):
    return ''.join('-' if x < 0 else str(x) for x in g)


mean_occ = OCC[V].mean(0)
mean_exit = EXI[V].mean(0)
days_out = {}
for i in V:
    d = DAYS[i]
    g = slot_grades(OCC[i], EXI[i])
    ps = int(np.argmax(OCC[i, s0:s1 + 1])) + s0
    ph = int(np.argmax(EXI[i, h0:24])) + h0
    days_out[d] = {'occ': OCC[i].tolist(), 'exit': EXI[i].tolist(), 'g': gstr(g), 'grade': max(g),
                   'peak': {'v': int(OCC[i, ps]), 's': ps}, 'peak_exit': {'v': int(EXI[i, ph]), 'h': ph}}

# ---------------------------------------------------------------- 2. 2025 연계 데이터 (15164822): 시간대별 공연명, 관람객 수
link_total, link_items = api_items('link')
linked = collections.defaultdict(lambda: {'hours': {}, 'texts': set()})
for x in link_items:
    m = re.match(r'공연명:(.*),공연관람객수:(\d+)$', x['TITLE'], re.S)
    if not m or not m.group(1).strip():
        continue
    d, h = x['ISSUED_DATE'][:10], int(x['ISSUED_DATE'][11:13])
    linked[d]['hours'][h] = int(m.group(2))
    linked[d]['texts'].add(m.group(1))
link_days = sorted(linked)

# ---------------------------------------------------------------- 3. 공연/행사 일정 (올림픽공원 누리집 일정안내)
VN = [(r'KSPO\s*DOME|체조', 'KSPO DOME'), (r'핸드볼|티켓링크', '티켓링크 라이브 아레나'), (r'올림픽홀', '올림픽홀'),
      (r'우리금융아트홀', '우리금융아트홀'), (r'88잔디', '88잔디마당'), (r'뮤즈라이브', '뮤즈라이브')]


def norm_venue(v):
    for p, n in VN:
        if re.search(p, v or '', re.I):
            return n
    return None


VENUE = {'01': '올림픽홀', '02': 'KSPO DOME', '03': '티켓링크 라이브 아레나', '04': '우리금융아트홀', '05': 'K-아트홀', '06': '옥외/기타', '07': '뮤즈라이브'}
catalog = {}
for f in sorted(glob.glob(rp('eventinfo', '*.json'))):
    d = json.load(open(f, encoding='utf-8'))
    for it in d[0] + d[1]:
        catalog[it['evtSeq']] = it


def venue_of(it):
    # 공연장 이름 문구를 먼저 보고(여러 곳이면 첫 번째), 없으면 공연장 코드로 정한다
    v = norm_venue(it.get('plc'))
    if v:
        return v
    return VENUE.get((it.get('plcCd') or '').strip(), '옥외/기타')


events, sessions_n, parse_stat = [], 0, collections.Counter()
for seq, it in sorted(catalog.items(), key=lambda kv: kv[1]['beginDt']):
    b, e = dt.date.fromisoformat(it['beginDt']), dt.date.fromisoformat(it['endDt'])
    if e < dt.date(2025, 1, 1):
        continue
    venue = venue_of(it)
    dur = duration_min(it.get('ndTm'))
    long_run = (e - b).days > 14
    ev = {'id': 'k%s' % seq, 'title_ko': html.unescape(it['title']).strip(), 'venue': venue, 'venue_raw': (it.get('plc') or '').strip(),
          'big': venue in BIG, 'long_run': long_run, 'tm': (it.get('tm') or '').strip(),
          'dur_min': dur, 'dur_basis': '누리집 관람시간 %s' % it['ndTm'].strip() if dur else None,
          'source': {'label': '올림픽공원 누리집 일정안내', 'url': 'https://www.ksponco.or.kr/olympicpark/eventInfo/eventInfoView.es?mid=a20301010100&evtSeq=%s' % seq},
          'sessions': []}
    day = max(b, dt.date(2025, 1, 1))
    while day <= e:
        t, how = starts_for(it.get('tm'), day)
        parse_stat[how] += 1
        if how != 'absent':
            ev['sessions'].append({'date': day.isoformat(), 'starts': [('%02d:%02d' % divmod(x, 60)) for x in t], 'start_basis': how})
        day += dt.timedelta(days=1)
    sessions_n += len(ev['sessions'])
    events.append(ev)

# 2025 연계 데이터와 대조: 같은 날 연계 데이터 공연명 문구에 일정 제목이 들어 있으면 확인됨
linked_match = collections.defaultdict(set)
for ev in events:
    key = norm(ev['title_ko'])[:12]
    for s in ev['sessions']:
        L = linked.get(s['date'])
        if not L or len(key) < 4:
            continue
        hrs = [h for h in L['hours'] if any(key in norm(t) for t in L['texts'])]
        hit = [t for t in L['texts'] if key in norm(t)]
        if hit:
            hh = sorted({h for h, v in L['hours'].items()})
            s['linked'] = True
            linked_match[s['date']].add(ev['id'])
# 연계 데이터에만 있고 일정 목록에 없는 공연명
link_unmatched = {}
for d in link_days:
    texts = linked[d]['texts']
    names = set()
    for t in texts:
        for piece in re.split(r'\n?,\s(?=\S)', t):
            piece = piece.strip()
            if len(norm(piece)) >= 4:
                names.add(piece)
    known = [norm(ev['title_ko'])[:12] for ev in events if ev['id'] in linked_match[d]]
    rest = sorted(n for n in names if not any(k and (k in norm(n) or norm(n)[:12] in norm(ev_t)) for k in known for ev_t in [k]))
    if rest:
        link_unmatched[d] = rest

linked_out = {d: {'aud_max': max(linked[d]['hours'].values()), 'hours': {str(h): v for h, v in sorted(linked[d]['hours'].items())},
                  'n_titles_hour_max': max(len(re.split(r'\n?,\s(?=\S)', t)) for t in linked[d]['texts']),
                  'matched': sorted(linked_match[d]), 'unmatched': link_unmatched.get(d, [])}
              for d in link_days}
venue_link_cov = collections.Counter()
for ev in events:
    for s in ev['sessions']:
        if '2025-01-01' <= s['date'] <= '2025-12-31':
            venue_link_cov[(ev['venue'], bool(s.get('linked')))] += 1

# ---------------------------------------------------------------- 4. 날짜 유형별 프로필 (예상 등급용)
big_on = collections.defaultdict(set)
for ev in events:
    if ev['big']:
        for s in ev['sessions']:
            big_on[s['date']].add(ev['venue'])


def day_class(d):
    w = dt.date.fromisoformat(d).weekday()
    n = len(big_on.get(d, ()))
    return ('weekend' if w >= 5 else 'weekday') + '_' + ('0' if n == 0 else '1' if n == 1 else '2')


profiles = {}
q = settings['profile_quantile']
for cls in ['weekday_0', 'weekday_1', 'weekday_2', 'weekend_0', 'weekend_1', 'weekend_2']:
    idx = [i for i in V if day_class(DAYS[i]) == cls]
    if len(idx) < 5:
        continue
    o, c, x = np.percentile(OCC[idx], q, axis=0), np.percentile(CORE[idx], q, axis=0), np.percentile(EXI[idx], q, axis=0)
    grades = [days_out[DAYS[i]]['grade'] for i in idx]
    profiles[cls] = {'n': len(idx), 'q': q, 'occ': [round(float(v)) for v in o],
                     'occ_core': [round(float(v)) for v in c], 'exit': [round(float(v)) for v in x],
                     'g': gstr(slot_grades(o, x)),
                     'busy_rate': round(sum(1 for g in grades if g >= 1) / len(idx), 3),
                     'very_rate': round(sum(1 for g in grades if g >= 2) / len(idx), 3)}

# ---------------------------------------------------------------- 5. 기준 검증 (산정에 쓰지 않은 기간)
def share(idx, th):
    k = sum(1 for i in idx if days_out[DAYS[i]]['grade'] >= th)
    return {'n': len(idx), 'k': int(k), 'rate': round(k / max(len(idx), 1), 3)}


perf_days = set(link_days)
is_perf = lambda i: DAYS[i] in perf_days  # noqa: E731
is_ovl = lambda i: DAYS[i] in perf_days and len(big_on.get(DAYS[i], ())) >= 2  # noqa: E731
valid = {
    'fit_period': [DAYS[fit[0]], DAYS[fit[-1]]], 'fit_days': len(fit),
    'period': [DAYS[test[0]], DAYS[test[-1]]] if test else None, 'test_days': len(test),
    'perf_days_busy': share([i for i in test if is_perf(i)], 1),
    'nonperf_days_busy': share([i for i in test if not is_perf(i)], 1),
    'overlap_days_busy': share([i for i in test if is_ovl(i)], 1),
    'overlap_days_very': share([i for i in test if is_ovl(i)], 2),
    'fit_perf_days_busy': share([i for i in fit if is_perf(i)], 1),
    'fit_nonperf_days_busy': share([i for i in fit if not is_perf(i)], 1),
    'fit_overlap_days_very': share([i for i in fit if is_ovl(i)], 2),
}
# 공연일 관람객 수(시간대 최대)와 판정 시간대 최고 동시 주차의 관계
aud = [(linked_out[DAYS[i]]['aud_max'], days_out[DAYS[i]]['peak']['v']) for i in V if is_perf(i)]
corr = float(np.corrcoef([a for a, _ in aud], [b for _, b in aud])[0, 1]) if len(aud) > 2 else None

# 2025년 행사 중첩 사례 (자료가 온전한 날, 관람객 수 상위)
overlap_cases = []
for i in V:
    d = DAYS[i]
    if is_ovl(i):
        overlap_cases.append({'date': d, 'venues': sorted(big_on[d]), 'aud_max': linked_out[d]['aud_max'],
                              'peak': days_out[d]['peak'], 'peak_exit': days_out[d]['peak_exit'], 'grade': days_out[d]['grade']})
overlap_cases.sort(key=lambda c: -c['aud_max'])
n_overlap_valid = len(overlap_cases)

# ---------------------------------------------------------------- 6. 기관 파일데이터
# 영문 공연정보 (15149169)
en_rows = list(csv.DictReader(io.StringIO(read_text(rp('15149169_perf_en.csv')))))
perf_en = []
for r in en_rows:
    t = html.unescape(html.unescape(r['공연제목'].strip()))
    perf_en.append({'id': r['일련번호'].strip(), 'title': '' if t.startswith('http') else t, 'date': r['공연일자'].strip()})
for ev in events:
    if re.search(r'[가-힣]', ev['title_ko']):
        toks = {w.lower() for w in re.findall(r'[A-Za-z]{4,}', ev['title_ko'])}
        d0 = ev['sessions'][0]['date'] if ev['sessions'] else None
        cand = [p for p in perf_en if p['title'] and d0 and abs((dt.date.fromisoformat(p['date']) - dt.date.fromisoformat(d0)).days) <= 45
                and toks and len(toks & {w.lower() for w in re.findall(r'[A-Za-z]{4,}', p['title'])}) >= min(2, len(toks))]
        ev['title_en'] = cand[0]['title'] if cand else None
        ev['title_en_basis'] = '영문 공연정보(15149169) 대조' if cand else None
    else:
        ev['title_en'] = ev['title_ko']
        ev['title_en_basis'] = '누리집 일정 제목(영문 표기)'

# 공연 포스터 정보 (15099006): 공연장별 통상 시작 시각 (시각을 읽지 못한 일정의 추정값)
starts = {}
pat = re.compile(r'(\d{4})\s*-\s*(\d{1,2})\s*-\s*(\d{1,2})\s*(?:\([^)]*\)?)?\s*,?\s*(?:오후\s*)?(\d{1,2})\s*:+\s*(\d{2})')
for r in list(csv.reader(io.StringIO(read_text(rp('15099006_perf_poster.csv')))))[1:]:
    v = norm_venue(r[4])
    if not v:
        continue
    for m in pat.finditer(r[3]):
        y, mo, da, h, mi = map(int, m.groups())
        try:
            day = dt.date(y, mo, da)
        except ValueError:
            continue
        h = h + 12 if h < 12 else h
        if 13 <= h <= 21:
            k = 'sat' if day.weekday() == 5 else 'sun' if day.weekday() == 6 else 'weekday'
            starts.setdefault(v, {}).setdefault(k, []).append(h * 60 + mi)
poster_start = {v: {k: {'median': '%02d:%02d' % divmod(int(statistics.median(x)), 60), 'n': len(x)} for k, x in ks.items()} for v, ks in starts.items()}

# 주차장 혼잡도 정보 (15164156): 2025년 기록일과 서비스 등급 대조
cg_rows = list(csv.DictReader(io.StringIO(read_text(rp('15164156_parking_congestion.csv')))))
cong = {}
for r in cg_rows:
    d = r['등록일'].strip()
    c = cong.setdefault(d, {'원활': 0, '혼잡': 0, '만차': 0, 'zones': {}})
    lv = r['혼잡도'].strip()
    c[lv] = c.get(lv, 0) + 1
    c['zones'].setdefault(r['주차구역'].strip(), []).append([r['등록시간'].strip()[:2], lv])
cong_dates = sorted(cong)
full_days = [d for d in cong_dates if d in days_out and cong[d]['만차'] > 0]
cong_check = {'full_days_2025': len(full_days), 'our_busy': sum(1 for d in full_days if days_out[d]['grade'] >= 1),
              'our_very': sum(1 for d in full_days if days_out[d]['grade'] >= 2)}

# 자주 묻는 질문정보 (15089962)
faq_by_id = {r['일련번호'].strip(): r for r in csv.DictReader(io.StringIO(read_text(rp('15089962_faq.csv'))))}
faq = {k: {'id': fid, 'title': faq_by_id[fid]['제목'].strip(), 'content': html.unescape(faq_by_id[fid]['내용'].strip()), 'date': faq_by_id[fid]['등록일'].strip()}
       for k, fid in settings['faq_ids'].items() if fid in faq_by_id}

# ---------------------------------------------------------------- 7. 공연정보, 대관정보, 유실물 오픈API
perf_total, perf_items = api_items('perf')
rent_total, rent_items = api_items('rent')
lost_total, lost_items = api_items('lost')
rent_by_venue = collections.Counter((x.get('spatial') or '미기재').strip() for x in rent_items)
rent_years = collections.Counter(m.group(0) for x in rent_items for m in [re.search(r'20[12]\d', x.get('title') or '')] if m)
perf_by_venue = collections.Counter(norm_venue(x.get('spatial')) or '기타' for x in perf_items)
lost_recent = sorted(({'title': html.unescape(x['title']).strip(), 'date': (x.get('regDate') or '')[:10]} for x in lost_items),
                     key=lambda x: x['date'], reverse=True)[:5]

site = {
    'built_at': dt.datetime.now(KST).strftime('%Y-%m-%d %H:%M'),
    'today': TODAY.isoformat(),
    'grade': dict(TH, rule=G),
    'parking': {
        'period': [DAYS[0], DAYS[-1]], 'n_raw': PK['n_raw'], 'n_used': PK['n_used'],
        'n_dup': PK['n_dup_id'] + PK['n_dup_full'], 'n_negative_stay': PK['n_negative_stay'], 'n_core': PK['n_core'],
        'gate_in': PK['gate_in'], 'days': days_out,
        'mean_occ': [round(float(v), 1) for v in mean_occ], 'mean_exit': [round(float(v), 1) for v in mean_exit],
        'profiles': profiles, 'month_status': month_status, 'n_valid_days': len(V),
    },
    'validation': dict(valid, aud_peak_corr=round(corr, 2) if corr is not None else None, n_aud_days=len(aud), congestion=cong_check),
    'linked': {'total': link_total, 'days': linked_out},
    'overlap_cases': overlap_cases[:12], 'n_overlap_valid': n_overlap_valid,
    'events': events,
    'parse_stat': dict(parse_stat),
    'venue_link_cov': {'%s|%s' % k: v for k, v in venue_link_cov.items()},
    'poster_start': poster_start,
    'congestion': {'dates': cong, 'first': cong_dates[0], 'last': cong_dates[-1], 'n': len(cg_rows)},
    'faq': faq,
    'archive': {'perf_total': perf_total, 'perf_by_venue': dict(perf_by_venue.most_common()),
                'rent_total': rent_total, 'rent_by_venue': dict(rent_by_venue.most_common(8)), 'rent_years': dict(sorted(rent_years.items())),
                'lost_total': lost_total, 'lost_recent': lost_recent},
    'settings': settings,
}
out = os.path.join(OUT, 'site.json')
with open(out, 'w', encoding='utf-8') as f:
    json.dump(site, f, ensure_ascii=False, separators=(',', ':'))
print('saved', out, os.path.getsize(out), 'bytes')
print('thresholds 18:00/20:00/22:00 occ', [(TH['occ_busy'][s], TH['occ_very'][s]) for s in (36, 40, 44)], 'exit 21h', TH['exit_busy'][21], TH['exit_very'][21])
print('month status', month_status)
print('events', len(events), 'sessions', sessions_n, 'parse', dict(parse_stat))
print('linked days', len(link_days), 'unmatched days', len(link_unmatched))
print('venue x linked', dict(venue_link_cov))
print('validation', json.dumps(site['validation'], ensure_ascii=False))
print('profiles', {k: (v['n'], max(v['occ'])) for k, v in profiles.items()})
print('overlap cases', [(c['date'], c['venues'], c['aud_max'], c['peak']['v'], c['grade']) for c in overlap_cases[:8]])
