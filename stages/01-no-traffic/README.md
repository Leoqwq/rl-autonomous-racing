# 阶段 01：无车流固定赛道

Stage 01 contains the archived traffic-free PPO baseline and its evaluation data. The course report is submitted separately.

## 最重要的结果

- 三个历史最佳模型都达到 114.266667 s；历史12、13离轨为0，历史11离轨0.116667 s。
- 最终模型不一定成功：历史长训练11、新基准12的 final 均失败，best 成功。
- 短 PPO seed3 在393,216步曾成功，最终失败；不能把它描述成始终学不会。
- 默认赛道允许全程加速，已经达到当前协议的离散时间下限。
- 浏览器为实时推理；逐物理步绘制后，状态更新由约10次/秒恢复至约60次/秒。

## 找文件

| 位置 | 内容 |
|---|---|
| `archive/feasibility/` | 原始Q/PPO代码、日志、原游戏快照、可用模型；原文件字节保持不变 |
| `models/` | 历史best 11/12/13的使用副本，与archive同名权重哈希相同 |
| `runs/baseline-seed12/` | 新基准的配置、完整日志、best/final及重载结果 |
| `runs/smoke-seed42/` | 4096步训练更新验证，不能作为成功驾驶证据 |
| `verification/` | 模型完整评估轨迹、浏览器验收、帧率测量和截图 |
| `tests/` | 绑定本阶段协议的环境/模型/浏览器检查 |
| `reports/evaluation-records.csv` | 全部268条训练评估，保留失败和优化前后同一步数记录 |
| `reports/run-summary.json` | 14次运行的首次成功、best、final与耗时 |
| `reports/artifact-manifest.json` | 关键模型、日志、源代码快照等文件SHA-256 |
| `docs/migration-manifest.json` | 旧路径→新路径及迁移前哈希 |
| `source-snapshot.zip` | 整理后的共用实现、入口、锁定依赖和阶段测试代码快照 |

## 哪个模型可以作为阶段最佳？

圈速上并列。展示默认使用 `models/ppo-best-12.zip`，历史13也同样无离轨。
新实现从零训练的best是 `runs/baseline-seed12/best.zip`，重载也达到相同时间下限。
不能把 `final.zip` 自动当作最优；它在本次新训练中失败。
浏览器JSON来源以其内置sha256与ZIP核对。

## 数据完整性与限制

原始日志没有逐步训练transition或完整loss/KL诊断，也缺少绝对时间戳。
Q表文件及短PPO最佳权重不在存档中，不能事后补造；对应成绩以日志为证。
日志中有14次训练运行，但包含不同算法/预算/种子和一次冒烟测试，不能当作14个同分布独立样本。
同一模型固定条件重复三次仅为可重复性检查。
早期Q学习评估400s，PPO评估240s，不构成公平算法对照。

## 复现和冻结

所有当前命令从项目根执行，见根 README。原档脚本保持原始相对路径，可直接独立运行，
但训练原档脚本会覆盖其旁边的结果，因此不要在证据存档里重新训练；如确需复现，应复制到临时目录。
新运行使用新的目录。后续修改 common/ 前可参考 source-snapshot.zip；把快照解压到独立工作目录，
再按清单放入本阶段models、runs、verification、archive以运行依赖这些数据的验收。

报告是阶段技术记录，尚不是课程规定4/6页的最终双栏报告。未来英文报告应从中选取必要证据，
保留训练退化、任务简单和评估范围等局限。原课程要求位于根 course/。
