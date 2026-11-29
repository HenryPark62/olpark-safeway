"""문화 공공데이터광장(api.kcisa.kr)에서 한국체육산업개발 오픈API 데이터를 내려받는다.

서비스키는 코드에 넣지 않고 환경변수로만 받는다.
    KCISA_KEY_PERF     올림픽공원 공연정보 (공공데이터포털 3037877)
    KCISA_KEY_RENT     올림픽공원 대관정보 (15015212)
    KCISA_KEY_LINK     올림픽공원 2025 차량입출차, 공연, 날씨정보 등 연계 데이터 (15164822)
    KCISA_KEY_LOST     올림픽공원 유실물정보 (15038496)
    KCISA_KEY_INOUT    올림픽공원 2025 입출차정보(전체구역) (15159093)

사용법 (웹서비스 폴더에서):
    python -I tools/fetch_kcisa.py perf rent link lost      -> tools/raw/api/kcisa_<이름>.json
    python -I tools/fetch_kcisa.py inout <저장 폴더>          -> 페이지별 csv.gz (약 241만 건, 이어받기 가능)

호출 제한: 키당 5초에 1회, 개발계정 하루 1,000회.
"""
import gzip
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

API = {
    'perf': ('service/rest/meta/KSCperf', 'KCISA_KEY_PERF'),
    'rent': ('service/rest/meta12/getKSCD0803', 'KCISA_KEY_RENT'),
    'link': ('API_CPM_009/request', 'KCISA_KEY_LINK'),
    'lost': ('service/rest/meta/KSClost', 'KCISA_KEY_LOST'),
    'inout': ('API_CPM_008/request', 'KCISA_KEY_INOUT'),
}
BASE = 'https://api.kcisa.kr/openapi/'
HERE = os.path.dirname(os.path.abspath(__file__))


def call(name, page, rows):
    path, env = API[name]
    key = os.environ.get(env)
    if not key:
        raise SystemExit(env + ' 환경변수가 없습니다')
    url = BASE + path + '?' + urllib.parse.urlencode({'serviceKey': key, 'numOfRows': rows, 'pageNo': page})
    for a in range(6):
        try:
            req = urllib.request.Request(url, headers={'Accept': 'application/json'})
            d = json.loads(urllib.request.urlopen(req, timeout=300).read())
            if 'response' not in d:
                raise RuntimeError(str(d)[:200])
            body = d['response']['body']
            it = body['items']['item'] if body.get('items') else []
            return int(body['totalCount']), (it if isinstance(it, list) else [it])
        except Exception as e:  # 429(호출 제한) 포함
            print(name, 'page', page, 'retry', a, str(e)[:120], flush=True)
            time.sleep(15 + 15 * a)
    raise SystemExit('실패: %s page %d' % (name, page))


def fetch_all(name, rows=10000):
    total, items = call(name, 1, rows)
    page = 1
    while len(items) < total:
        time.sleep(6)
        page += 1
        _, more = call(name, page, rows)
        if not more:
            break
        items += more
    out = os.path.join(HERE, 'raw', 'api', 'kcisa_%s.json' % name)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'w', encoding='utf-8') as f:
        json.dump({'response': {'body': {'totalCount': str(total), 'items': {'item': items}}}}, f, ensure_ascii=False)
    print(name, total, len(items), out)


RX = re.compile(r'입구:([^,]*), 입차시간:([^,]*), 출구:([^,]*), 출차시간:(.*)$')


def fetch_inout(folder, rows=10000):
    os.makedirs(folder, exist_ok=True)
    page, total = 1, None
    while True:
        fn = os.path.join(folder, 'p%04d.csv.gz' % page)
        if os.path.exists(fn):
            page += 1
            continue
        total, it = call('inout', page, rows)
        lines = []
        for x in it:
            m = RX.match(x.get('DESCRIPTION') or '')
            if m:
                lines.append('%s,%s,%s,%s,%s' % (x['LOCAL_ID'], m.group(2), m.group(4).strip(), m.group(1), m.group(3)))
        if it:
            with gzip.open(fn + '.tmp', 'wt', encoding='utf-8') as f:
                f.write(chr(10).join(lines) + chr(10))
            os.replace(fn + '.tmp', fn)
        print('inout page', page, len(it), 'of', total, flush=True)
        if not it or page * rows >= total:
            break
        page += 1
        time.sleep(6)


if __name__ == '__main__':
    args = sys.argv[1:]
    if args and args[0] == 'inout':
        fetch_inout(args[1])
    else:
        for n in args:
            fetch_all(n)
            time.sleep(6)
