# WeightedTile 冻结复核 · 2026-12-27 06:52 北京时间

**KEEP B。解除 WeightedTile 的源码疑点。晚间预检用 `weightedtile-prov/entry`，HEAD 必须为 `f3f79176e1054db55bf61be0a636e854e2595341`。** 这是盲审 B 直接增加 README 的版本。[晚间手册](https://github.com/fenghu-163/makefun-entries/blob/e080e5c2da2a800d39adef4c8a23a6e9b3233042/RUNBOOK.md)及 [PROV2](https://github.com/fenghu-163/makefun-entries/blob/962d3e3e877ad70fc3835b177c9ccdd7f16f5ae7/PROV2.md) 均保留这一入口。正式参赛仍暂停。

| 用途 | 本地目录与完整提交 | 本次复测 |
|---|---|---|
| 原冻结清单和盲审 B，保持原 pin | `weightedtile-build2-base` · `1ef7615ae10a02eae17c5dafa1261fd01428e729` | [100/100，2/2](evidence/1ef7615a.json) |
| 晚间预检，B 加 README | `weightedtile-prov/entry` · `f3f79176e1054db55bf61be0a636e854e2595341` | [100/100，2/2](evidence/f3f79176.json) |
| 禁用旧路径默认 HEAD，实际是 A | `weightedtile-build-20261227/entry` · `47cad9d05266459307f7129f375402f398dbde55` | 只核身份 |

[原冻结脚本](https://github.com/fenghu-163/makefun-entries/blob/ce917318c59ac83c797a552dc910dd9820edca2d/verify.py) 在评分前要求旧目录 HEAD 等于 B。实际 A 在 B 的第一父链上早五次提交，A → B 仅改 `main.py`，+17/−6 行。旧脚本原样重跑仍会停。**B 对象完好，误用旧 HEAD 则阻断启动。** 复核原清单时只换读取目录，保留 B 的完整提交号。晚间检查独立核对上表第二行。任一目录与指定提交不符、有未提交文件或树哈希不符即停。三个工作树前后均干净，未移动任何 pin。未发现 freeze2 远端分支或相关本地分支。

## 证据

- B 的 `main.py` 为 4,056 字节，Git blob `ca94d5e9dfb47aa0100936d4b90f12ff725023b4`，SHA-256 `987233beb03a3d57a09c825601f496fcf7d1025a7f9626bcc9171ec24de379f6`。与 [首审](https://github.com/fenghu-163/makefun-entries/blob/cc5492ac51fe69b6ef7da91e6ba5af22919f2985/REVIEW.md) 对应的 `42b82148:evidence/blind/B.py` 和 [复审](https://github.com/fenghu-163/makefun-entries/blob/38b88c14c16350676932a112897086434854e9bb/evidence/blobs.json) 对应的 `885cc300:blind/B/main.py` 相同。两个施工报告提交的直接父提交均为 B。可从 `962d3e3e~2` 定位晚间版本。报告分支本身不可用作入口。
- 两版的 `LICENSE` 与 `main.py` 均逐字节相同，晚间版仅多 1,266 字节的 `README.md`。[核验清单](evidence/verification.json) 列出树、全部文件的 Git 对象及 SHA-256、两份原始评分输出的 SHA-256。两版快照和结果哈希各自与 `4cb07e4f:evidence/{base-grade,grade}.out` 相符，动作日志哈希相同。
- [复核脚本](verify.py) 按官方 dev kit 清单核过 15/15 个文件的长度和 SHA-256，再串行执行 `grade-local --commit <完整提交号> --driver process --json`。两次均退出 0，`dirty=false`、`valid=true`、`l1.reproduced=true`，两份公开样例各 50 分。仅覆盖本地公开题。单核，起始可用 2,493 MiB，两次评分前分别为 1,751、1,750 MiB。本机 Node 24.19.0、Python 3.13.16 与服务端标注的 26.13.1、3.13.17 不同。

**参赛仍有独立阻碍。** 既有 [裸检](https://github.com/fenghu-163/makefun-entries/blob/4cb07e4fbde618faaee4ce31a7404ffa6d492d96/evidence/recheck.out) 只在交接仓通过 README，缺会话。当前徽章仍指向 `fenghu-163/makefun-entries`。正式仓名、徽章若有变化，需记录修订并按新完整提交重验。两份本地评分都显示 `no_transcripts` 和 `cost_unpriced`。获授权提交时仍须用 Martin 完整发起原话、原始会话及真实发起链走官方 `--prompt-origin other` 流程并核验运行记录。本次未打包、操作钱包、报名、支付或提交参赛。
