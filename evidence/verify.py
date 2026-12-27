"""Offline arithmetic and table checks only. No network, credentials or entry tools."""
from datetime import datetime, timedelta
from decimal import Decimal
from itertools import product
import json
from pathlib import Path

if not __debug__:
    raise SystemExit("Run without -O so the assertions are active.")

here = Path(__file__).resolve().parent
data = json.loads((here / "replay.json").read_bytes())
doc = (here.parent / "REHEARSAL.md").read_text(encoding="utf-8")
rows = [line.strip("|").replace("**", "").split("|")
        for line in doc.splitlines() if line.startswith("|")]
cases = data["queue"]
assert list(cases) == ["WeightedTile", "GameOfLife", "KenKen", "TSP"]
close = datetime.fromisoformat(data["entriesClose"])
stop = datetime.fromisoformat(data["internalStopNewPayments"])
minute = timedelta(minutes=1)
assert close.isoformat() == "2026-12-28T13:00:00+08:00" and close-stop == 120*minute
assert data["slotMinutes"] == 90 and data["commonBlock"] == "--prompt-file"
assert data["payableOfOriginalFive"] == 0
assert [cases["TSP"][k] for k in ("priorSubmissions", "blindSubmissions", "blindPayers")] == [29, 30, 14]

def units(value):
    total = Decimal(value) * 1_000_000
    assert total == int(total)
    return int(total)

funds, cap, reserve = map(units, (data["openingUSDC"], data["maxEntryFeesUSDC"], data["minBalanceUSDC"]))
assert (funds, cap, reserve) == (5_000_000, 2_700_000, 2_300_000)
fees = [units(c["fee"]) for c in cases.values()]
assert fees == [400_000, 400_000, 950_000, 950_000]
clock = [r for r in rows if r[0].startswith("+")]
assert [int(r[0]) for r in clock] == [0,5,15,25,35,45,55,60,65,70,75,80,85,90]
start = close - 18*60*minute
for i, (name, c) in enumerate(cases.items()):
    end = start + 90*minute
    assert start == datetime.fromisoformat(c["slotStart"]) and end == datetime.fromisoformat(c["slotEnd"])
    row, = [r for r in rows if len(r)==7 and c["page"] in r[2]]
    assert row[0] == start.strftime("%H:%M") + " → " + ("次日 " if end.day != start.day else "") + end.strftime("%H:%M")
    assert name in row[2] and c["candidate"][:8] in row[2] and c["reference"]["url"] in doc
    assert row[1] == "%02d:%02d" % divmod((close-start)//minute, 60)
    assert c["minutesToClose"] == (close-start)//minute
    assert c["provenance"] == "NO-GO" and c["diagnostic"]["fail"]
    tests = [2,2,3,2][i]
    assert c["previousGrade"]["scores"] == dict(passed=1,score=100,tests_passed=tests,tests_total=tests)
    assert row[3] == f"{tests}/{tests}"
    assert row[4:] == [c["fee"], c["cumulative"], c["remaining"]]
    cost = sum(fees[:i+1])
    assert [units(v) for v in row[4:]] == [fees[i], cost, funds-cost]
    for checkpoint in clock:
        assert checkpoint[i+1] == (start + int(checkpoint[0])*minute).strftime("%H:%M")
    start = end
assert close-start == 12*60*minute
assert [r[:2] for r in rows if r[1].startswith("+")] == [
    [(close-(18*60-m)*minute).strftime("%H:%M"), f"+{m}"] for m in range(55,61)]

def slots(ready):
    return max(0, min(4, (stop-ready)//(90*minute)))

late = [r for r in rows if len(r)==5 and r[2].isdigit()]
assert len(late) == 5
for i, r in enumerate(late):
    count = 4-i
    cost = sum(fees[:count])
    assert int(r[2]) == count
    assert [units(v) for v in r[4].removeprefix("从零支出 ").split(" / ")] == [cost, funds-cost]
    if count:
        edge = stop-count*90*minute
        assert edge.strftime("%H:%M") in r[0] and (edge+minute).strftime("%H:%M") in late[i+1][0]
        assert slots(edge) == count and slots(edge+timedelta(seconds=1)) == slots(edge+minute) == count-1
assert slots(stop) == slots(close) == slots(close+6*60*minute) == 0
for mask in product([False, True], repeat=4):
    queue = [fee for fee, keep in zip(fees, mask) if keep]
    for count in range(5):
        total = sum(queue[:count])
        assert total <= cap and funds-total >= reserve
assert sum(fees[1:3]) == 1_350_000 and funds-sum(fees[1:3]) == 3_650_000
assert sum(fees) == cap and funds-sum(fees) == reserve
assert funds-sum(fees)-units("0.01") == 2_290_000 < reserve
assert sum(fees)+1 > cap
print("OK: 4 historical rows, 56 clock cells, 6 pre-payment minutes, 5 windows, 80 subset/slot totals and fee boundaries.")
