"""올림픽공원 누리집 일정의 공연 시각 문구(tm)에서 날짜별 시작 시각을 읽는다.

예) '2026년 11월 27일(금) 오후 7시 2026년 11월 28일(토) 오후 6시'
    '금 오후 7시 / 토 오후 6시 / 일 오후 5시'
    '12.24(목) 8PM 12.25(금) 5PM'
    '수목금 19시 30분 / 토 15시, 19시 / 일 14시'
읽지 못하면 빈 목록을 돌려주고, 화면에서는 추정값으로 표시한다.
"""
import datetime as dt
import re

WD_KO = '월화수목금토일'
WD_EN = {'MON': 0, 'TUE': 1, 'WED': 2, 'THU': 3, 'FRI': 4, 'SAT': 5, 'SUN': 6}

TIME = re.compile(
    r'(?P<ampm>오전|오후|AM|PM)?\s*'
    r'(?:(?P<h1>\d{1,2})\s*:\s*(?P<m1>\d{2})(?::\d{2})?\s*(?P<ap2>AM|PM)?'
    r'|(?P<h2>\d{1,2})\s*시\s*(?:(?P<m2>\d{1,2})\s*분|(?P<half>반))?'
    r'|(?P<h3>\d{1,2})\s*(?P<ap3>AM|PM))',
    re.I)

DATE_PATS = [
    re.compile(r'(?:(?P<y>20\d\d)\s*[년.\-/]\s*)?(?P<m>\d{1,2})\s*월\s*(?P<d>\d{1,2})\s*일?'),
    re.compile(r'(?:(?P<y>20\d\d)\s*[.\-/]\s*)?(?P<m>\d{1,2})\s*[./]\s*(?P<d>\d{1,2})(?=\s*[.(（]|\s+[A-Za-z월화수목금토일])'),
]


def _times(text):
    out = []
    for m in TIME.finditer(text):
        ampm = (m.group('ampm') or m.group('ap2') or m.group('ap3') or '').upper()
        if m.group('h1'):
            h, mi = int(m.group('h1')), int(m.group('m1'))
        elif m.group('h2'):
            h = int(m.group('h2'))
            mi = int(m.group('m2')) if m.group('m2') else (30 if m.group('half') else 0)
        else:
            h, mi = int(m.group('h3')), 0
        if h > 24 or mi > 59:
            continue
        if ampm in ('오후', 'PM') and h < 12:
            h += 12
        elif not ampm and 1 <= h <= 9:
            h += 12  # '6시' 처럼 오전 오후 표기가 없는 공연 시각은 저녁 공연으로 본다
        if 9 <= h <= 23:
            out.append(h * 60 + mi)
    return out


def _date_segments(text, year):
    """날짜 표기 위치로 문구를 나눈다: [(date, segment_text)]"""
    hits = []
    for pat in DATE_PATS:
        for m in pat.finditer(text):
            try:
                y = int(m.group('y')) if m.group('y') else year
                d = dt.date(y, int(m.group('m')), int(m.group('d')))
            except ValueError:
                continue
            if any(a <= m.start() < b for a, b, _ in hits):
                continue
            hits.append((m.start(), m.end(), d))
    hits.sort()
    segs = []
    for i, (a, b, d) in enumerate(hits):
        end = hits[i + 1][0] if i + 1 < len(hits) else len(text)
        segs.append((d, text[b:end]))
    return segs


WD_TOKEN = re.compile(r'(평일|주말|공휴일|MON|TUE|WED|THU|FRI|SAT|SUN|[월화수목금토일](?:요일)?(?:\s*[,~·]\s*[월화수목금토일](?:요일)?)*|[월화수목금토일]{2,})', re.I)


def _weekday_segments(text):
    """요일 표기 위치로 문구를 나눈다: [(set(weekday), segment_text)]"""
    clean = re.sub(r'\d{1,2}\s*월\s*\d{1,2}\s*일', ' ', text)
    hits = []
    for m in WD_TOKEN.finditer(clean):
        tok = m.group(0).upper()
        days = set()
        if tok == '평일':
            days = {0, 1, 2, 3, 4}
        elif tok in ('주말', '공휴일'):
            days = {5, 6}
        elif tok in WD_EN:
            days = {WD_EN[tok]}
        else:
            if '~' in tok:
                a, b = WD_KO.index(tok[0]), WD_KO.index(tok.replace('요일', '')[-1])
                days = set(range(a, b + 1))
            else:
                days = {WD_KO.index(c) for c in tok if c in WD_KO}
        # '일'은 날짜 단위와 헷갈리므로 바로 앞이 숫자면 버린다
        if tok == '일' and m.start() > 0 and clean[m.start() - 1].isdigit():
            continue
        if days:
            hits.append((m.start(), m.end(), days))
    segs = []
    for i, (a, b, days) in enumerate(hits):
        end = hits[i + 1][0] if i + 1 < len(hits) else len(clean)
        seg = clean[b:end]
        if _times(seg):
            segs.append((days, seg))
        elif i + 1 < len(hits):
            # '토, 일 오후 5시' 처럼 다음 요일과 시각을 공유하는 경우
            hits[i + 1] = (hits[i + 1][0], hits[i + 1][1], hits[i + 1][2] | days)
    return segs


def starts_for(tm, date):
    """date(datetime.date)의 시작 시각 목록(분)과 근거 문구를 돌려준다."""
    if not tm:
        return [], 'none'
    text = re.sub(r'\s+', ' ', tm.replace('（', '(').replace('）', ')'))
    segs = _date_segments(text, date.year)
    if segs:
        same = [s for d, s in segs if d == date]
        if same:
            t = _times(same[0])
            if t:
                return t, 'date'
        listed = {d for d, s in segs if _times(s)}
        if len(listed) >= 2 and '~' not in text and date not in {d for d, _ in segs}:
            return [], 'absent'  # 공연일을 나열한 문구에 없는 날 = 공연 없는 날
    wsegs = _weekday_segments(text)
    for days, seg in wsegs:
        if date.weekday() in days:
            t = _times(seg)
            if t:
                return sorted(set(t))[:3], 'weekday'
    if wsegs and not segs and all(date.weekday() not in days for days, _ in wsegs):
        return [], 'absent'  # 공연 요일에 들지 않는 날
    if not segs and not wsegs:
        t = _times(text)
        if len(set(t)) == 1:
            return t[:1], 'single'
    return [], 'none'


def duration_min(nd):
    if not nd:
        return None
    m = re.search(r'(\d+)\s*시간\s*(?:(\d+)\s*분)?', nd)
    if m:
        return int(m.group(1)) * 60 + int(m.group(2) or 0)
    m = re.search(r'(\d{2,3})\s*분', nd)
    if m:
        return int(m.group(1))
    return None
