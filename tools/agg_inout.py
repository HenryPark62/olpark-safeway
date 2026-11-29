"""올림픽공원 2025 입출차정보(전체구역) 집계 스크립트.

입력: tools/fetch_kcisa.py inout 이 저장한 페이지 파일(p0001.csv.gz ...)이 든 폴더
      각 행 = 고유번호, 입차시각, 출차시각, 입구, 출구
출력: tools/derived/parking_2025.json
      날짜별 30분 단위 동시 주차 대수(전체 구역, 동2문 남2문 북2문 구역), 시간당 출차 대수

사용법 (웹서비스 폴더에서):
    python -I tools/agg_inout.py <페이지 폴더> tools/derived
"""
import collections
import datetime as dt
import glob
import gzip
import json
import os
import sys

import numpy as np

SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
CORE = ('동2문', '남2문', '북2문')  # 실시간 주차현황(15168686)이 집계하는 구역

rows = []
for f in sorted(glob.glob(os.path.join(SRC, 'p*.csv.gz'))):
    with gzip.open(f, 'rt', encoding='utf-8') as fh:
        for line in fh:
            p = line.rstrip('\n').split(',')
            if len(p) == 5 and p[1] and p[2]:
                rows.append(p)
n_raw = len(rows)
ids = set()
uniq = []
n_dup_id = 0
for r in rows:
    if r[0] in ids:
        n_dup_id += 1
        continue
    ids.add(r[0])
    uniq.append(r)
seen = set()
clean = []
n_dup_full = n_neg = 0
for r in uniq:
    k = (r[1], r[2], r[3], r[4])
    if k in seen:
        n_dup_full += 1
        continue
    seen.add(k)
    if r[2] < r[1]:
        n_neg += 1
        continue
    clean.append(r)


def to_min(s):
    return np.datetime64(s.replace(' ', 'T'), 'm').astype(np.int64)


ins = np.array([to_min(r[1]) for r in clean])
outs = np.array([to_min(r[2]) for r in clean])
core = np.array([r[3][:3] in CORE for r in clean])
gate_in = collections.Counter(r[3].split('입구')[0] for r in clean)

DAYS = [dt.date(2025, 1, 1) + dt.timedelta(days=i) for i in range(365)]
T = np.array([[np.datetime64(d, 'm').astype(np.int64) + 30 * s for s in range(48)] for d in DAYS])


def occupancy(mask):
    a = np.sort(ins[mask])
    b = np.sort(outs[mask])
    return np.searchsorted(a, T, 'right') - np.searchsorted(b, T, 'right')


occ_all = occupancy(np.ones(len(clean), bool))
occ_core = occupancy(core)
eh = (outs // 60)  # 출차 시각(시 단위)
day0 = np.datetime64(DAYS[0], 'm').astype(np.int64) // 60
idx = eh - day0
ok = (idx >= 0) & (idx < 365 * 24)
exit_all = np.bincount(idx[ok], minlength=365 * 24).reshape(365, 24)
ent = (ins // 60) - day0
ok2 = (ent >= 0) & (ent < 365 * 24)
entry_all = np.bincount(ent[ok2], minlength=365 * 24).reshape(365, 24)

out = {
    'source': '한국체육산업개발주식회사_올림픽공원 입출차정보(전체구역) 2025 (문화 공공데이터광장 API_CPM_008, 공공데이터포털 15159093)',
    'built_at': dt.datetime.now().strftime('%Y-%m-%d %H:%M'),
    'n_raw': n_raw, 'n_dup_id': n_dup_id, 'n_dup_full': n_dup_full, 'n_negative_stay': n_neg, 'n_used': len(clean),
    'n_core': int(core.sum()),
    'gate_in': dict(gate_in.most_common()),
    'first_in': min(r[1] for r in clean), 'last_in': max(r[1] for r in clean),
    'days': {d.isoformat(): {'occ': occ_all[i].tolist(), 'occ_core': occ_core[i].tolist(),
                             'exit': exit_all[i].tolist(), 'entry': entry_all[i].tolist()}
             for i, d in enumerate(DAYS)},
}
fn = os.path.join(OUT, 'parking_2025.json')
with open(fn, 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
print('saved', fn, os.path.getsize(fn), 'rows', n_raw, 'used', len(clean), 'dup_id', n_dup_id, 'dup_full', n_dup_full, 'neg', n_neg)
print('range', out['first_in'], out['last_in'])
mx = occ_all.max(1)
top = np.argsort(-mx)[:10]
print('top days', [(DAYS[i].isoformat(), int(mx[i])) for i in top])
