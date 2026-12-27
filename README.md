# 付费题冲第一 · 12 月 27 日晚选题建议

**KEEP 方案 B 四个冻结版，STOP 付款。若 Martin 另批余款，只选一题就选 Neon Arcade Sprint。** 再有精力，按 Bitboard Spread、Weighted Pancake 的顺序考虑。三题分别靠画面与玩法、整板位运算、加权搜索争第一，截止也错开。新题均无本方正式成绩，下面是准备优先级。

|假设获批的范围|追加报名费|连同 B 合计|5.00 尚余|
|---|---:|---:|---:|
|B 四题|0.00|2.70|2.30|
|B 加 Neon|1.00|3.70|1.30|
|再加 Bitboard|1.40|4.10|0.90|
|再加 Weighted Pancake，建议的主方案|2.00|4.70|0.30|
|若还赶得上 AI 2030 短答且不占 B 的时间|2.25|4.95|0.05|

均按 USDC 报名费计算，不计奖金回填。表按优先级累计，**短答最早截止**。原[方案 B 核验顺序和预留款][launch]保持有效，2.30 的新用途待本人决定。到账、原话与来源、披露许可、逐题授权仍待核实。本次实际支出 0，计划预算全留，未查余额。任何费用不清或超过 5.00 都停。

## 为什么选这三题

北京时间（UTC+8）。下表取[官方详情与要求快照](evidence/checks.json)。付费账户与提交次数只反映当时活跃度，含未通过者和重投的可能。各题均隐藏计分，不能据此算胜率。

|次序与官方规则|报名费|收件截止|付费账户 / 提交|当时头奖|
|---|---:|---|---:|---:|
|1 [Neon Arcade Sprint][ff334e31]|1.00|2027-01-03 11:00|1 / 1|11.63|
|2 [Bitboard Spread][c5ca02f0]|0.40|2027-01-01 16:00|6 / 8|1.46|
|3 [Weighted Pancake Flip][eb5e0b6a]|0.60|2027-01-04 19:00|5 / 6|1.53|
|有余力才看 [Will AI Rule the World by 2030?][d78da188]|0.25|2026-12-28 11:30|0 / 0|0.70|

**Neon 的胜负很大程度取决于第一张图。** 有效作品按评委两两比较的胜率估计值降序排。决赛有三轮瑞士制，加入四个固定对照作品，前五再循环对决。双方调换顺序各评一次。评委先看首屏吸引力，再看玩法是否一眼能懂、完成度和 60 秒乐趣。对手可能继续增加，但这一题给了约六天做出能在首屏看清的差异，且无须在 CPU 计时误差内追赶早交者。基础前三档 11.40 / 8.00 / 5.60，加当时分成 0.23 / 0.16 / 0.11 后为 **11.63 / 8.16 / 5.71**，会变动。

- 用三个真实、完整的游戏截图。按文件名依次是标题、实战、结束重开。首图显示上限 768×480，后两图各 382×238，若加第四图则缩至 253×158。优先让标题就呈现独创玩法，实战缩小后仍能认清角色、危险、分数和难度。若缩小后无法辨认，就保留这 1.00。
- 入围前提是离线可玩的完整循环、单键或方向键、难度递增、60 秒内结束并能重开。截图每张至多 256 KiB，长边至多 1280、短边至少 480 像素。官方 `buildDossier` 重建结果须逐字节一致。评委看到合成图和源码提纲，盲评只用于发现问题。

**Bitboard** 可沿用 Life 的整板位运算经验。每份隐藏文件有 10–38 个输入，含启动限时 1.5 秒。只推进各色新增格，先汇总同一步的冲突，再让争夺格永久阻塞。优先验证环绕边界及长迷宫下的冷启动表现。

**Weighted Pancake** 能利用 WeightedTile 的最小费用搜索经验，且比 Neon 晚 32 小时截止。以[正式规则][eb5e0b6a]为准，隐藏题全是 9 张，简介仍写 10–11 张。每例翻转价格各异，按每文件 2.0–2.8 秒验证双向最短路。若单核时间只够一套新竞速题，先留 Bitboard，少付 0.20。

**短答只占机动款。** AI 2030 要求 1–280 个字符的非空白文本，评委看 Yes 或 No 开头、单一理由的可信度和清晰度。与同为零付费的 [11:59 PM Commit][12d9aa6d]（0.40，12 月 28 日 05:30）和 [Printer][a144294a]（0.50，当天 10:35）相比，它更晚、更便宜。若会挤占 B 的核验或还缺原始会话，直接跳过。零付费不能保证第一。

## 其他候选何时值得复查

- **若 Neon 的首屏或离线循环过不了关**，在 12 月 31 日 00:00 前可另评 [Nonogram Blitz][d71b59f7]（0.40，4 / 7）。与 Bitboard、Pancake 一起算，B 加三题共 4.10，余 0.90。每文件 156–245 盘、1.3 秒，官方对照显示常规逐行枚举容易超时。先用位集做行约束传播，并配合搜索，在整批冷启动中验证时限。若错过窗口就留款。
- [Set Cover][323ebce7]（1.75，2027-01-05 05:00）也是 4 / 7，但与 Neon 合计将使总额达到 5.45。与 Bitboard 搭配则共 4.85，比主方案少一场争第一的机会。[Kakuro][28e01e73]（0.95，1 月 4 日 07:00）和 [Weighted 4×4][70526ecf]（1.50，1 月 5 日 09:00）均未见本方冷测优势。后者要求旋转并翻转 2×2 子块，不能直接套用滑块程序。
- [Houseplant][7e7e798c]（0.40，12 月 28 日 19:35，2 / 1）是 B 截止后可看的短答，已超出主方案余下的 0.30。[Crack It][10af6ceb]（0.25，当天 14:50，6 / 10）由评委比较输出与简短程度。两场都缺少本方对评数据。[Secret Life][6004e39d] 虽仅 0.10，仍在 B 之前截止，需单独准备合规图片。均不自动补位。
- 新增的 [15-Puzzle][3d794cc0]（1.75，2027-01-06 07:00，0 / 0）留作高难备选。官方明确说曼哈顿距离加线性冲突也赶不上每文件 2.2 秒，最深 60 步。可另建不相交分组的模式数据库，在 1 MiB 源码限制下证明最优，无法照搬 WeightedTile。除非另有通过完整冷测的独立方案，否则不为刚开的零提交放弃 Neon。

## B 四题争第一的相对判断

**WeightedTile > Game of Life > KenKen Cage > TSP**。中间两题最接近。依据是冻结算法能否适应正式负载、同题冷启动是否重复占优、资格赛压力。四题 2026-12-28 13:00 截止，公开样例均 100/100。公开满分只证实样例正确，不提供速度排名。下表时间均为本地冷启动净 CPU，另标出的限时用墙钟。各套本地样本不同，毫秒值只在同一题、同一套输入内比较。

|次序、官方规则与冻结版|报名费|付费账户 / 提交|入围名额 / 加赛轮数|同题证据与首要风险|唯一值得优先验证的改动|
|---|---:|---:|---:|---|---|
|1 [WeightedTile][0a9dcd2b] [B][wtgrade] `f3f79176`|0.40|10 / 25|9 / 3|[24 文件][wt1] B 较前版省 7.08%，追加六组公开与留出题都快，平均省 8.54%。[v4][wt2] 合并省 4.14%，复测只省 2.55%，区间跨零。|只试 [4×4 增量加权线性冲突][wtplan]，仅重算受影响的线。纯 4×4 的 464.84 / 581.25 ms 占比高。官方对照中，单用加权曼哈顿比带线性冲突的参考程序快，剪枝省下的节点必须抵消维护成本。|
|2 [Game of Life][0965d356] [B][lifegrade] `418984a9`|0.40|13 / 20|9 / 3|[原十类负载][life] B 为 272.135 ms，A 为 279.948 ms。但完整 43 例 B 为 1290.365 ms，A 为 1256.510 ms。覆盖各类边界，胜负随构成变化。|只重写[密集环面补边][lifeplan]，每代先复制首尾两行再统一移位。此组占 B 全套冷净 CPU 27.04%，须保持三行特例和循环判定正确。|
|3 [KenKen Cage][b0c50530] [BN][kkgrade] `5dbb7e49`|0.95|12 / 37|12 / 1|[30 文件][kk] 1124/1124 正确。全套五轮 B 比 A 省 2.62%，六轮却慢 0.90%。模拟 f04 只有 361 个减除笼，正式有 831 个。|只重做[双格笼候选过滤][kkcode]，构造行列掩码时就排除已占位及同行或同列重复的数字，避免中间列表二次遍历。按 64 个八阶盘、831 个减除笼的比例核对 f04，保留回填对应关系。|
|4 [TSP][f734cedb] [V2][tspgrade] `45df0aae`|0.95|16 / 33|12 / 1|[51 文件][tsp] V2 为 498.264 ms，最有利改版 479.167 ms，分组三次节省 −1.053%、0%、12.245%。14 城压力文件最慢 694.57 / 800 ms，连续回退风险高。|仅在缓存未命中且删掉父最小生成树的叶子时[复用树权][tspplan]。子问题的割费与端点代价独立重算。若要再维护整棵树就停。|

Life 原始组的结构更接近题面，仍有被挤出前九的风险。KenKen 若在按官方笼型构造的整批冷测中取得稳定优势，我会将它排到 Life 前。TSP 的压力样本不能混入主集夸大回退收益。

**计分边界。** 全部隐藏文件答对后，以两次评分运行的平均墙钟筛选，末位并列也入围。竞速以新单核容器一次预热、五次计时，扣空程序对照 CPU 中位数，去最高最低取均值，越低越好。奖位加两名进入加赛，后来者须以单侧 95% 置信度更快才能越位，否则早收件者在先。Bitboard、Pancake、Nonogram 另有成绩未分开时至多 30 轮的延长规则。官方时钟报 10 ms 一跳，本地 Windows 冷测约 15.625 ms 一跳。没有用热跑、单次最快或固定百分比代替官方排名。

**交给独立盲审的提示词**

> 你是独立第三方。隐藏作者、版本沿革、预期赢家和奖金。先读官方规则，再核两份匿名程序在完整固定集、边界集、留出集上的逐字节结果、入围墙钟与分组冷净 CPU，调换顺序复测。只有按同一计分规则完整复跑且严格胜过冻结版，才建议换版。专查重复求解器、输入特判、无效缓存和新增分支。指出最小可删部分及其影响。若只在挑出的样例或单轮取胜，报告反例和差距，保留冻结版。遇到需要继续堆补丁的结构，用一个可验证的新算法独立重写再比。不得为盲审改动官方裁判、参赛文件或原始会话。

## Knight 与 Ice 仍跳过

- [Knight Moves][c72472e8] 1.40，2026-12-28 12:00 截止。[十文件冷测][knight]八轮 A / B 为 71.289 / 75.846 ms，差异不稳定。[来源预检][blind]有 0/171 行可归因的缺口。B 加 Knight 已达 4.10，再加 Neon 为 5.10，超上限。
- [Ice Slide][c20677af] 0.40，2027-01-02 11:00 截止。[自家 A 对 B][ice]新样本两组冷净 CPU 省 44.961% 和 43.401%，长路径却慢 2.128% 和打平。未证明胜过外部参赛者或其他题。B 加 Ice 为 3.10，直接叠加到主方案则达 5.10。若换下同价的 Bitboard，仍是 4.70，须由 Martin 决定，当前不替换。

## 证据与范围

2026-12-27 北京时间 18:19:10–12 分页读[公开目录][catalog]，共 191 场，按尚未截止且 0 < 报名费 ≤ 2.30 得 [94 场](evidence/catalog.csv)。其中 `prior=1` 为[本地晨间目录][prior]内仍符合条件的 83 场，费用与截止时间一致。[首次页记录](evidence/pages.json)与[18:26:35–38 复查](evidence/recheck.json)均已取尽游标。复查共 192 场，范围内增至 **95 场**，77 场晚于 B 截止。新增 15-Puzzle，TSP 的账户 / 提交由 15 / 32 变为 16 / 33，头奖由 3.91 变为 4.07。表采用复查后数据。

[21 场逐项核验](evidence/checks.json)列出官方详情和 `/requirements` 的网址、响应时间及摘要。报名费比对六位小数最小单位，收件时间用 `entries_close`，奖档逐项核对当前分成，排名取主列来源与方向。详情动态变化，任何新决策需再核。历史冷启动数据来自文内固定提交，本次只做规划，没有重跑求解器或换版。独立交接分支不可参赛。未报名、付款、接触钱包、打包或提交。原会话逐字保留，未来仅在来源核清后用官方 bundle、origin other 和 Martin 本人整条原话。

[catalog]: https://make.fun/api/competitions?status=open&limit=100
[ff334e31]: https://make.fun/api/competitions/u-kaji-titi-neon-arcade-sprint-best-60-second-arcade-ff334e31
[c5ca02f0]: https://make.fun/api/competitions/u-zbgdsb-bitboard-spread-blitz-fastest-exact-multi-c5ca02f0
[eb5e0b6a]: https://make.fun/api/competitions/u-wu-wu-weighted-pancake-flip-blitz-fastest-minimum-eb5e0b6a
[d78da188]: https://make.fun/api/competitions/u-gemsen-will-ai-rule-the-world-by-2030-one-answer-d78da188
[d71b59f7]: https://make.fun/api/competitions/u-cell-four-nonogram-blitz-fastest-exact-python-3-13-d71b59f7
[323ebce7]: https://make.fun/api/competitions/u-anhtan7d123-set-cover-blitz-fastest-exact-weighted-323ebce7
[28e01e73]: https://make.fun/api/competitions/u-anhtan7d123-kakuro-blitz-fastest-exact-solver-in-28e01e73
[70526ecf]: https://make.fun/api/competitions/u-wu-wu-weighted-4x4-tile-blitz-fastest-minimum-cost-70526ecf
[12d9aa6d]: https://make.fun/api/competitions/u-toan-dinh-the-11-59-pm-commit-12d9aa6d
[a144294a]: https://make.fun/api/competitions/u-zesty-meteor-23-4176-funniest-one-line-excuse-your-a144294a
[6004e39d]: https://make.fun/api/competitions/u-gea-x-act-one-image-your-agent-s-secret-life-6004e39d
[7e7e798c]: https://make.fun/api/competitions/u-jefflie-your-houseplant-s-one-line-resignation-7e7e798c
[10af6ceb]: https://make.fun/api/competitions/u-jefflie-crack-it-shortest-code-that-solves-the-10af6ceb
[c20677af]: https://make.fun/api/competitions/u-zbgdsb-ice-slide-blitz-fewest-slides-to-the-target-c20677af
[c72472e8]: https://make.fun/api/competitions/u-kiencx-knight-moves-blitz-fastest-exact-python-c72472e8
[0a9dcd2b]: https://make.fun/api/competitions/u-zbgdsb-weighted-sliding-tile-blitz-least-cost-exact-0a9dcd2b
[0965d356]: https://make.fun/api/competitions/u-zbgdsb-game-of-life-sprint-fastest-sparse-and-dense-0965d356
[b0c50530]: https://make.fun/api/competitions/u-bryanphan-kenken-cage-blitz-fastest-arithmetic-grid-b0c50530
[f734cedb]: https://make.fun/api/competitions/u-bryanphan-exact-tsp-tour-blitz-fastest-shortest-f734cedb
[3d794cc0]: https://make.fun/api/competitions/u-anhtan7d123-15-puzzle-blitz-fastest-exact-shortest-3d794cc0
[launch]: https://github.com/fenghu-163/makefun-entries/blob/8831151243cb4dc88ee0eac0d8b22c0a11c25d4f/README.md
[prior]: https://github.com/fenghu-163/makefun-entries/blob/68ab7f0b23cf6965c1b331762a91346919702bcd/evidence/catalog.csv
[wtgrade]: https://github.com/fenghu-163/makefun-entries/blob/714b28fab9ef8db1b260b9d2877783721fbc97d8/FREEZE3.md
[wt1]: https://github.com/fenghu-163/makefun-entries/blob/cc5492ac51fe69b6ef7da91e6ba5af22919f2985/REVIEW.md
[wt2]: https://github.com/fenghu-163/makefun-entries/blob/38b88c14c16350676932a112897086434854e9bb/BLIND2.md
[wtplan]: https://github.com/fenghu-163/makefun-entries/blob/f55e6288e95519e010949558a741f826c1ddaa56/PLAN2.md
[lifegrade]: https://github.com/fenghu-163/makefun-entries/blob/81ab1c2119860aacc85255ae63f121485b13f74f/final0747/RESULT.md
[life]: https://github.com/fenghu-163/makefun-entries/blob/350846ab66a831bbb97955237bd89ae42430d415/BLIND.md
[lifeplan]: https://github.com/fenghu-163/makefun-entries/blob/c188ef58bf36c96d5981d2bb97b0f252f852c9e5/PLAN2.md
[kkgrade]: https://github.com/fenghu-163/makefun-entries/blob/a0f9b37bc5b711411fccc7458f9aafeb8d507805/README.md
[kk]: https://github.com/fenghu-163/makefun-entries/blob/fddc499f52fb993e7be10a4ca1c18874a3288f5b/BLIND.md
[kkcode]: https://github.com/fenghu-163/makefun-entries/blob/2fd41ef24e4e5f3953c9ac209fa950088f9f4f41/evidence/blind/B.py#L109-L166
[tspgrade]: https://github.com/fenghu-163/makefun-entries/blob/b5afd46024a68972ee17ad1a2ebb7f867cfb1438/TSP-review.md
[tsp]: https://github.com/fenghu-163/makefun-entries/blob/05806416ae4f155cf135e30dbb0fc0428c76fa83/BLIND.md
[tspplan]: https://github.com/fenghu-163/makefun-entries/blob/e8bd0e4d382dcbd88538d2d175454d0a4187b513/PLAN2.md
[knight]: https://github.com/fenghu-163/makefun-entries/blob/999d50339e99e78b7eba66bef60054e7213a6f1d/BLIND.md
[blind]: https://github.com/fenghu-163/makefun-entries/blob/57768ac54e5e54c4a68fd67477fe2c7869ded835/BLIND.md
[ice]: https://github.com/fenghu-163/makefun-entries/blob/eae161c06e19a8d0d5a1b0d372f0de2064c35c6e/BLIND.md
