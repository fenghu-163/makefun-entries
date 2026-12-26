# B 方案冻结核验暂停

首次可用内存 2563 MiB。只读核对后为 2608 MiB。四项 grade-local 均未启动，没有新成绩。没有改动源仓库、打包、报名或提交。

WeightedTile 的源目录 weightedtile-build-20261227/entry 当前 HEAD 为 47cad9d05266459307f7129f375402f398dbde55。它是盲审 B 提交 1ef7615ae10a02eae17c5dafa1261fd01428e729 的祖先。由 B 到 HEAD，main.py 增 6 行、删 17 行。B 对象仍在，main.py 与盲审记录 ca94d5e9dfb47aa0100936d4b90f12ff725023b4 一致。差异限于当前检出版本，不能据此认定 B 对象变化。按发现差异即停的指令，等待协调方裁定是否只按指定提交在独立目录复测。

基准来自 five-provenance 的 db55bd21c0b07433640c83b08d538f4656c9502d，KenKen 用 blindB，其余用 fixplan。evidence 下四个 trees.json 分列指定版本与当前 HEAD 的完整提交、文件、Git 对象和字节数。Game of Life 418984a9、KenKen BN 5dbb7e49、TSP V2 45df0aae 的 HEAD 均符合指定提交。verify.py 在首项 HEAD 断言处停止，后续套件和评分检查未执行。

orca.json 是本次 orca agent read --limit 100 --json 输出原件。导出后的操作不在其中，接口可能截断历史，仅作交接。
