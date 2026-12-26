param([string]$candidate,[int]$first,[int]$last)
$p='../knight-astra-20261226/bin/python3.13.exe'
foreach($i in $first..$last){
 & $p -B speed.py A $candidate "cold$i"
 if($LASTEXITCODE){throw "batch $i failed"}
 & $p -B stats.py "cold$i"
}
