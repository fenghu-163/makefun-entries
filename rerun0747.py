import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import check
check.EV = check.ROOT / "final0747"
kit = (check.ROOT.parent / "gameoflife-astra-20261226/kit").resolve()
check.grade(kit)
check.check(kit)
import runpy
runpy.run_path(str(check.ROOT / "extra.py"),run_name="__main__")
