"""Post-replay audit of the supplied anonymous logs. No use of version mapping."""
import ast
import json
import sys
from pathlib import Path
import statistics as st
from collections import Counter
sys.path.insert(0,str(Path(__file__).resolve().parent))
from review import pin,save,sha,sp,BUILD,DATA,WORK,GROUPS
from analyse import score

def extract(repo):
    def blob(file):
        return sp.check_output(["git","-C",repo,"show",BUILD+":evidence/blind/"+file])
    digests={}
    def read(file):
        data=blob(file+".json")
        digests[file]=sha(data)
        return json.loads(data)
    def report(v):
        deltas=[a-b for a,b in v]
        return dict(pairs=v,delta=deltas,mean=st.mean(deltas),median=st.median(deltas),B_wins_ties_losses=[sum(d>0 for d in deltas),deltas.count(0),sum(d<0 for d in deltas)])
    rep,warm=read("warm")
    prior_hot=report([(r["0"][0],r["1"][0]) for r in warm])
    prior_stress={k:report([(r["0"][0],r["1"][0]) for r in rows]) for k,rows in read("stress").items() if k!="empty_ms"}
    cold={}
    for i in range(10):
        _,_,count,block=read("block"+str(i))
        assert len(block)==7 and all(len(round_[a])==count*10 for round_ in block for a in "012")
        for rounds in (5,6):
            v={a:[sum(row[1] for row in r[str(j)])/count for r in block[1:rounds+1]] for j,a in enumerate("ABN")}
            cold.setdefault(f"{rounds}rounds_x{count}",[]).append(score(v))
    prior_cold={key:report(v) for key,v in cold.items()}
    checks=read("checks")
    assert all(set(r)==set(GROUPS["all"]) for r in checks)
    qual=read("qualification")
    qual_wall={a:st.mean(sample[0] for r in qual for sample in r[str(i)]) for i,a in enumerate("AB")}
    prior_checks={a:dict(max_wall_ms_file=max([row[n][i][0],n] for row in checks for n in row),
                         max_ws_file=max([row[n][i][2],n] for row in checks for n in row)) for i,a in enumerate("AB")}
    sizes={}
    for a in "AB":
        data=blob(a+".py")
        assert data==(WORK/a/"main.py").read_bytes()
        tree=ast.parse(data)
        sizes[a]=dict(bytes=len(data),lines=len(data.splitlines()),nodes=sum(1 for _ in ast.walk(tree)),
                      control_nodes=sum(isinstance(node,(ast.If,ast.IfExp,ast.While,ast.For,ast.BoolOp)) for node in ast.walk(tree)))
    proof=json.loads((DATA/"proof.json").read_bytes())
    ids={k:{h for name in names for h,_ in proof["files"][name]["grids"]} for k,names in GROUPS.items()}
    overlaps={k+"_"+j:len(ids[k]&ids[j]) for k,j in (("fixed","boundary"),("fixed","holdout"),("boundary","holdout"))}
    tree=sp.check_output(["git","-C",repo,"ls-tree","-rl",BUILD]).splitlines()
    total=sum(int(row.split()[3]) for row in tree)
    result=dict(prior_hot=prior_hot,hot_repeats=rep,prior_cold=prior_cold,prior_stress=prior_stress,
                prior_qual_wall=qual_wall,prior_checks=prior_checks,digests=digests,sizes=sizes,
                transfer_tree_bytes=total,overlaps=overlaps)
    save("crosscheck.json",result)
    print(prior_hot,prior_cold,prior_checks,qual_wall,sizes,overlaps,total)
if __name__=="__main__":
    pin()
    extract(sys.argv[1])
