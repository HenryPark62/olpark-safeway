"""매일 갱신하는 입력을 내려받는다 (GitHub Actions 예약 작업에서 실행).

1. 올림픽공원 공연/행사 일정: 올림픽공원 누리집 일정안내 월별 목록(키 불필요)
   이번 달부터 3개월치를 tools/raw/eventinfo/YYYYMM.json 으로 저장
3. 실시간 주차현황(공공데이터포털 15168686): 기관이 누리집에 공개한 조회 주소로 현재 주차 대수를 읽어
   data/parking_log.json 에 시각과 함께 쌓는다(최근 21일 보관). 장기 주차 차량이 합계에 남는 한계가 있어
   화면에서는 2025년 값이 아니라 최근 며칠의 같은 시각 기록과 비교한다.
2. 기상청 단기예보(공공데이터포털 15084084): 올림픽공원 격자(nx 62, ny 126) 예보를
   data/weather.json 으로 저장. 서비스키는 환경변수 KMA_KEY(일반 인증키 Decoding)로만 받는다.

사용법 (웹서비스 폴더에서):
    python -I tools/fetch_live.py events weather parking
"""
import datetime as dt
import json
import os
import sys
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
KST = dt.timezone(dt.timedelta(hours=9))
EVENT_URL = 'https://www.ksponco.or.kr/olympicpark/eventInfo/eventInfoListAjax.es'
KMA_URL = 'https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst'
PARKING_URL = 'https://www.ksponco.or.kr/online/main/parkingorsApi.do?apiKey=PARKING21803504'  # 기관 공개 조회 주소
NX, NY = 62, 126  # 서울 송파구 방이2동(올림픽공원) 단기예보 격자


def get(url, data=None, headers=None):
    for a in range(4):
        try:
            req = urllib.request.Request(url, data=data, headers=headers or {})
            return urllib.request.urlopen(req, timeout=60).read()
        except Exception as e:
            print('retry', a, url[:80], e, flush=True)
            time.sleep(10 * (a + 1))
    raise SystemExit('실패: ' + url[:80])


def events(months=3):
    now = dt.datetime.now(KST)
    y, m = now.year, now.month
    os.makedirs(os.path.join(HERE, 'raw', 'eventinfo'), exist_ok=True)
    for _ in range(months):
        ym = '%04d%02d' % (y, m)
        raw = get(EVENT_URL, json.dumps({'nowYM': ym, 'plcCd': ''}).encode(),
                  {'Content-Type': 'application/json;charset=UTF-8'})
        d = json.loads(raw)
        with open(os.path.join(HERE, 'raw', 'eventinfo', ym + '.json'), 'w', encoding='utf-8') as f:
            json.dump(d, f, ensure_ascii=False)
        print('events', ym, [len(x) for x in d])
        m += 1
        if m == 13:
            y, m = y + 1, 1
        time.sleep(1)


def weather():
    key = os.environ.get('KMA_KEY')
    if not key:
        raise SystemExit('KMA_KEY 환경변수가 없습니다')
    now = dt.datetime.now(KST) - dt.timedelta(minutes=15)
    base_hours = [2, 5, 8, 11, 14, 17, 20, 23]
    h = max([x for x in base_hours if x <= now.hour] or [23])
    base = now if now.hour >= 2 else now - dt.timedelta(days=1)
    q = {'serviceKey': key, 'pageNo': 1, 'numOfRows': 1200, 'dataType': 'JSON',
         'base_date': base.strftime('%Y%m%d'), 'base_time': '%02d00' % h, 'nx': NX, 'ny': NY}
    d = json.loads(get(KMA_URL + '?' + urllib.parse.urlencode(q)))
    if d['response']['header']['resultCode'] != '00':
        raise SystemExit('기상청 응답 오류: ' + d['response']['header']['resultMsg'])
    items = d['response']['body']['items']['item']
    by = {}
    for it in items:
        k = it['fcstDate'][:4] + '-' + it['fcstDate'][4:6] + '-' + it['fcstDate'][6:]
        by.setdefault(k, {}).setdefault(it['fcstTime'][:2], {})[it['category']] = it['fcstValue']
    days = {}
    for day, hours in sorted(by.items()):
        tmps = [float(v['TMP']) for v in hours.values() if 'TMP' in v]
        pops = [int(v['POP']) for v in hours.values() if 'POP' in v]
        ptys = [int(v['PTY']) for v in hours.values() if 'PTY' in v]
        days[day] = {
            'tmin': min(tmps) if tmps else None, 'tmax': max(tmps) if tmps else None,
            'pop_max': max(pops) if pops else None,
            'rain_or_snow': any(p > 0 for p in ptys),
            'hours': {hh: {k: v[k] for k in ('TMP', 'POP', 'PTY', 'SKY', 'WSD') if k in v} for hh, v in sorted(hours.items())},
        }
    out = {'source': '기상청_단기예보 조회서비스(15084084), 격자 nx %d ny %d' % (NX, NY),
           'base': q['base_date'] + ' ' + q['base_time'], 'fetched_at': dt.datetime.now(KST).strftime('%Y-%m-%d %H:%M'),
           'days': days}
    with open(os.path.join(ROOT, 'data', 'weather.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    print('weather', out['base'], list(days))


def parking():
    d = json.loads(get(PARKING_URL))
    v = int(d[0]['parking_sum'])
    fn = os.path.join(ROOT, 'data', 'parking_log.json')
    log = json.load(open(fn, encoding='utf-8')) if os.path.exists(fn) else {'source': '한국체육산업개발주식회사_실시간 주차현황(15168686), 동2문 남2문 북2문 합계', 'rows': []}
    now = dt.datetime.now(KST)
    cut = (now - dt.timedelta(days=21)).strftime('%Y-%m-%d %H:%M')
    log['rows'] = [r for r in log['rows'] if r[0] >= cut] + [[now.strftime('%Y-%m-%d %H:%M'), v]]
    with open(fn, 'w', encoding='utf-8') as f:
        json.dump(log, f, ensure_ascii=False, separators=(',', ':'))
    print('parking', v, len(log['rows']))


if __name__ == '__main__':
    for a in sys.argv[1:]:
        {'events': events, 'weather': weather, 'parking': parking}[a]()
