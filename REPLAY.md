# KenKen 本地盲测复现

本目录只用于交接实验。官方评分只指向五文件的求解器仓库。不要把实验或证据目录作为参赛仓。

在项目根目录下新建两级目录，把本目录的 Python 文件复制到第二级。脚本会在同级的 lab 下建立独立的实验仓、输入输出、匿名映射和临时目录。新实验使用空目录，保留原来的所有记录。需要现有的同级项目资料。

- kt-freeze-final 是 687c4963244f418ee133fd211b1a93f9d654c125。该仓 evidence/kenkencage.json 记录五文件散列，evidence/cases.json 记录 30 份输入及答案散列。
- kt-freeze-final/kenkencage 是 5dbb7e493063e9f7e5fa08bb61a157bfbe792e64。其 main.py 对应 Git 对象 16838d122d081931a0b0d0f662965be581ac93fc。
- kt-freeze-final/cases 使用冻结时的本地输入和输出。原始字节另存于 2fd41ef24e4e5f3953c9ac209fa950088f9f4f41 的 evidence/blind/cases。对每个名称 X，分别将 X.in 与 X.out 放在 cases/X/input 和 cases/X/output。
- kenkencage-build-20261227/kit 是开发包。另需 kenkencage-astra-20261226/bin 的 python3.13.exe 和本机 Node。执行脚本的解释器为 64 位 Windows Python 3.13，绑定逻辑核 15，其他机器可换成任一单比特掩码。

以下命令从第二级目录执行。先确认轮到本任务且可用内存至少 1536 MiB，每次运行前脚本还会检查内存。代号每次重新打乱。每个测量标签只使用一次。脚本不使用报名、费用、钱包、上传或打包命令。

~~~powershell
$p = 'C:\Users\chunq\AppData\Roaming\uv\python\cpython-3.13.16-windows-x86_64-none\python.exe'
& $p -B -P -s runner.py setup
& $p -B -P -s runner.py exact exact1 all
& $p -B -P -s runner.py exact exact2 all
& $p -B -P -s runner.py shuffle permuted all
& $p -B -P -s runner.py warm screen all 4 6
& $p -B -P -s runner.py cold trial all 1 30
& $p -B -P -s analyse.py exact exact1
& $p -B -P -s analyse.py exact exact2
& $p -B -P -s analyse.py warm screen
& $p -B -P -s analyse.py cold trial
& $p -B -P -s runner.py reveal mapping all
& $p -B -P -s runner.py grade public all
~~~

决定是否进入复测前读 REVIEW.md。初筛看十份合成的热 CPU，再看三十份合计和冷启动读数。本次 E 热测最快，D 合成冷测领先，F 是冻结版。重跑会重新分配标签，须根据实际映射替换示例中的标签。audit.py 用于本次保存的标签和数据。

~~~powershell
& $p -B -P -s runner.py cold final EF 12 30
& $p -B -P -s analyse.py cold final
& $p -B -P -s runner.py cold secondary DF 12 30
& $p -B -P -s analyse.py cold secondary
& $p -B -P -s collect.py
& $p -B -P -s audit.py
~~~

## 记录定义

- exact 日志每行给文件名、题数和代号对应的计量。cold 日志每行给块号、轮号和按执行先后排列的各程序逐文件计量。文件顺序同冻结清单。逐次计量按 CPU 纳秒、墙钟纳秒、进程周期、峰值工作集字节、运行前可用 KiB 排列。零读数保留，退出码、唯一输出文件、完整参考字节和 1.3 秒墙钟上限逐次断言。
- warm 预热后轮换代号，每臂每组重复四次，按合成、公开、压力、边界、留出分别记录每次的进程 CPU 和墙钟纳秒。每次 solve 自行重新加载表，循环外逐字节复核。热测不含解释器启动，只作筛选。
- cold 各臂按块中同一文件集汇总每轮 CPU，舍预热，分别取接下来的五轮和六轮。扣空程序对应轮数的中位数，去掉一个最高和最低值后平均。CPU 是 Windows GetProcessTimes 的用户态与内核态之和。计时分辨率有限，周期仅供诊断。汇总的三列为净 CPU 毫秒、墙钟毫秒和净百万周期。两臂报告按字母在前的值减去后一臂的值。95% 单侧界由固定种子对配对块重采样一万次估计。
- 534 道合成题的各阶数量与披露分布一致，题目本身、等号笼数量、组合方式均与隐藏测试不同。其余 590 题次涵盖公开例、压力、边界和此前的留出集。不能把 1124 题次解读为 1124 道互不相同的题。
