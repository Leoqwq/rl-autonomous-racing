# 共用系统

## 数据流

训练：Python PPO → JSON-lines 批量动作 → Node 模拟 → 状态/奖励/结束信息 → PPO 更新。
演示：浏览器 MLP → 同一 JS 模拟 → Canvas。画面不参与策略输入。

`tools/build_engine.py` 校验 `game/upstream/` 的原始文件，提取 Util、常量、物理和渲染，
加入 `simulation/episode.js`，生成 `web/engine.js`。不要直接改生成文件。
两份原始快照在无车流 archive 中也有副本：共用副本供构建，原档用于历史证据。

## 无车流阶段接口约定

- `createEnvironment({seed:777})`：固定路边布局，无交通。
- `reset(start=0)`：清除速度、动作、累计进度、计时、离轨统计与视觉偏移，返回 7 维观察。
- `step(action)`：一决策，最多六个 1/60 s 物理步；返回 observation/reward/terminated/truncated/info。
- `stepFrame(action)`：单个物理步，中间返回 null；第六步或回合结束返回同样的 transition。
- `observe()` 给模型；`info()` 给评估；`render(canvas, images)` 只绘图。
- 部分动作进行中不能换动作或混用批量 step；reset 可清除部分动作。

观察：横向位置/3、速度/最高速度、当前及前方 0.2/0.5/1/2 个最高速度秒数距离的曲率/4。
动作：`floor(a/3)-1` 对应左/不转/右；`a%3` 的 0/1/2 对应加速/滑行/刹车。
奖励：净位移/1200 − 0.15 + 完赛10分。6,705 路段，一圈1,341,000游戏单位。
结束：累计净位移达到一圈；240 s 超时独立标记 truncated；碰撞不直接结束。
`collisions` 记录的是位移损失的物理步，不是独立碰撞次数。

Python `training/racer_env.py` 实现 SB3 VecEnv；回合结束自动重置，
在 info 中保留 `terminal_observation` 和 `TimeLimit.truncated`。
训练随机起点，评估固定起点；均为零初速。视觉随机数不消耗布局随机数。

## 浏览器策略与时序

`tools/export_policy.py` 导出两层64单元 tanh actor；JSON 包含来源 ZIP 哈希。
`web/policy.js` 使用 float32 输入、JS 数值运算和确定性 argmax。
导出后必须做逐动作对照，不能仅认为数值格式兼容就等价。
网页 `models/` 是演示用派生权重，原训练权重在阶段目录，不以网页文件代替原始模型。

物理60 Hz，模型10 Hz，屏幕刷新由 requestAnimationFrame 驱动。
动作保持六步但中间状态每步显示；时间余量保留，避免浮点边界产生交替重复帧。
浏览器后台时不积累需要补跑的长时间；倍速通过执行更多相同小步实现。

## 车流阶段

Stage 02 通过 `createEnvironment({trafficCount: 48})` 启用车流。
`reset(start, trafficSeed)` 重建周车及路段索引。23 维观测保留原 7 维，追加最多 4 辆周车的信息。
训练端通过 `RacerVec(..., traffic_count=48)` 使用车流配置。
`trafficCollisionSteps` 与 `roadsideCollisionSteps` 统计原碰撞分支触发的物理步数。
车流碰撞产生的前向位置校正不计为额外进度。具体奖励、种子划分和模型见 Stage 02 README。
无车流数据与旧实现仍在 Stage 01 的存档及代码快照中。
