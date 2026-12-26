# WeightedTile 独立复测 2026-12-27 07:09 CST

KEEP B。晚间预检使用 weightedtile-prov/entry，必须匹配完整提交 f3f79176e1054db55bf61be0a636e854e2595341。原冻结 B 保留 1ef7615ae10a02eae17c5dafa1261fd01428e729。两者 main.py 的 Git blob 均为 ca94d5e9dfb47aa0100936d4b90f12ff725023b4，SHA-256 为 987233beb03a3d57a09c825601f496fcf7d1025a7f9626bcc9171ec24de379f6。仅晚间版新增 README.md。拒用旧目录默认 HEAD 或报告分支。

从 freeze3 的 714b28fab9ef8db1b260b9d2877783721fbc97d8 继承检查，在本目录 work/base 和 work/launch 分别以 detached HEAD 检出上述原 B 和晚间提交，从项目根目录运行 python weightedtile-pincheck/verify.py。详见 [独立复测清单](pincheck.json)，其中输出文件名指本次本地运行目录，evidence 仍为原 freeze3 记录。

单核，首次可用 2299 MiB，脚本启动 1770 MiB，两次评分前 1711、1732 MiB。工具包 15/15，原 B 与晚间版各 100/100、2/2，均退出 0、工作树干净、有效且 L1 复现。快照、动作日志、结果哈希及样例与历史记录吻合。仅验证本地公开样例，未变更固定版本，未打包或参赛。
