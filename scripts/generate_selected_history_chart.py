"""Generate a cumulative realised-P&L chart from selected strategy close rows."""
import csv
import glob
import argparse
from collections import OrderedDict
from datetime import datetime
from decimal import Decimal
from pathlib import Path

STRATEGIES = OrderedDict([
    ("mt5_codex1 Gold", (r"C:\vscode\mt5_codex1\results\GOLD#", "GOLD#_cusbox2_2m_1700", "#38bdf8")),
    ("mt5_rust1 Gold", (r"C:\vscode\mt5_rust1\results\GOLD#", "GOLD#_crs_2m_0900_trend_a", "#f59e0b")),
])
CUTOFF = datetime.fromisoformat("2026-12-05T05:00:00+09:00")

def parse_stamp(value):
    head, _, offset = value.partition("+")
    if "." in head:
        base, fraction = head.split(".", 1)
        head = f"{base}.{fraction[:6]}"
    return datetime.fromisoformat(head + (f"+{offset}" if offset else ""))

def closes(root, name, cutoff=CUTOFF):
    rows = {}
    for path in glob.glob(root + "\\*.csv"):
        with open(path, encoding="utf-8-sig", newline="") as stream:
            for row in csv.DictReader(stream):
                if row.get("strategy") != name or row.get("kind") != "청산":
                    continue
                stamp = parse_stamp(row["time"])
                if stamp > cutoff:
                    continue
                key = (row["time"], row.get("price"), row.get("profit_krw"), row.get("reason"))
                rows[key] = (stamp, Decimal(row["profit_krw"]))
    return sorted(rows.values())

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--cutoff", default=CUTOFF.isoformat())
    parser.add_argument("--output", default="selected-history-2026-12-05.svg")
    args = parser.parse_args()
    cutoff = datetime.fromisoformat(args.cutoff)
    series = OrderedDict((label, closes(root, name, cutoff)) for label, (root, name, _) in STRATEGIES.items())
    all_events = [event for events in series.values() for event in events]
    if not all_events:
        raise SystemExit("no close events")
    start = min(event[0] for event in all_events)
    end = max(event[0] for event in all_events)
    width, height, left, right, top, bottom = 1200, 660, 150, 1060, 170, 480
    totals = [sum((p for _, p in events), Decimal(0)) for events in series.values()]
    values = [Decimal(0)] + totals
    low, high = min(values), max(values)
    span = max(high - low, Decimal(1)); low -= span * Decimal(".08"); high += span * Decimal(".08")
    def x(stamp): return left + (right-left) * ((stamp-start).total_seconds() / max(1, (end-start).total_seconds()))
    def y(value): return bottom - float((value-low)/(high-low))*(bottom-top)
    paths=[]; legend=[]; checks=[]
    for (label,(root,name,color)), events, total in zip(STRATEGIES.items(), series.values(), totals):
        running=Decimal(0); points=[(x(start), y(running))]
        for stamp, profit in events:
            running += profit; points.append((x(stamp), y(running)))
        path=" ".join(("M" if i==0 else "L")+f"{px:.1f} {py:.1f}" for i,(px,py) in enumerate(points))
        paths.append(f'<path d="{path}" fill="none" stroke="{color}" stroke-width="3"/>')
        legend.append(f'<line x1="170" y1="{535+len(legend)*28}" x2="205" y2="{535+len(legend)*28}" stroke="{color}" stroke-width="4"/><text x="215" y="{540+len(legend)*28}">{label}: {total:+,.0f}원 ({len(events)}건)</text>')
        checks.append(f"{label}\t{len(events)}\t{total}")
    grid=[]
    for fraction in (0,.25,.5,.75,1):
        value=high-(high-low)*Decimal(str(fraction)); yy=top+(bottom-top)*fraction
        grid.append(f'<line x1="{left}" y1="{yy:.1f}" x2="{right}" y2="{yy:.1f}"/><text x="{left-12}" y="{yy+5:.1f}" text-anchor="end">{value:+,.0f}원</text>')
    svg=f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" role="img" aria-labelledby="t d"><title id="t">선택 전략별 전체 가상 거래 누적손익</title><desc id="d">{start:%Y-%m-%d %H:%M}부터 {end:%Y-%m-%d %H:%M} KST까지 모든 확정 청산 손익을 시간순으로 누적한 그래프</desc><rect width="100%" height="100%" fill="#0b1220"/><rect x="36" y="36" width="1128" height="588" rx="20" fill="#111c2e" stroke="#263852"/><text x="78" y="88" fill="#f8fafc" font-family="Arial,sans-serif" font-size="27" font-weight="700">선택 전략별 전체 가상 거래 누적손익</text><text x="78" y="132" fill="#94a3b8" font-family="Arial,sans-serif" font-size="15">{start:%Y-%m-%d %H:%M} ~ {end:%Y-%m-%d %H:%M} KST · 일별 합계가 아니라 모든 확정 청산을 누적 · 원화</text><g stroke="#263852" stroke-width="1" fill="#94a3b8" font-family="Arial,sans-serif" font-size="12">{"".join(grid)}</g><line x1="{left}" y1="{top}" x2="{left}" y2="{bottom}" stroke="#64748b" stroke-width="2"/>{"".join(paths)}<g fill="#cbd5e1" font-family="Arial,sans-serif" font-size="14">{"".join(legend)}</g><text x="78" y="610" fill="#94a3b8" font-family="Arial,sans-serif" font-size="12">원자료 CSV의 kind=청산 행만 사용 · 미청산·평가손익·US100Cash(선택 확인 없음)는 제외</text></svg>'''
    out=Path(__file__).resolve().parent.parent/f"site/public/assets/research-charts/{args.output}"
    out.write_text(svg, encoding="utf-8")
    print("\n".join(checks)); print("common_start",start,"last_close",end,"output",out)

if __name__ == "__main__": main()
