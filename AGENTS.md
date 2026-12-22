# AGENTS.md

写给 AI 助手看的项目说明书。

## 项目是什么

注意力游戏「清醒挑战」：纯前端小游戏，无构建工具、无依赖，双击 `index.html` 即可在浏览器运行（必须兼容 `file://` 直接打开，所以不要用 ES module、不要用 fetch 加载本地文件）。

## 文件分工

- `index.html`：页面结构，四个屏幕（首页 / 答题 / 舒尔特 / 结算）靠 `.hidden` 切换
- `style.css`：全部样式，霓虹深色风；注意 `prefers-reduced-motion` 时关掉震屏动画
- `game.js`：全部玩法逻辑，普通脚本（非 module），全局变量集中在 `state` 对象

## 玩法要点（改动时不要破坏）

- 主玩法「清醒挑战」= 颜色干扰（Stroop）+ 极速心算随机混搭，限时、3 条命、连击加分、越答越快
- 颜色题必须保证字义与墨水颜色不一致，且正确答案一定出现在选项里
- 心算题答案不能为负，干扰项不能与正确答案重复
- 每局结算给出「清醒指数」；战绩存 localStorage（键 `attentionGameRecordsV1`），读取失败要静默降级
- 刺激感来自限时、震屏、扣命，不要加高频闪烁（光敏风险）

## 改完怎么验证

- `node --check game.js` 检查语法
- 浏览器打开 `index.html`，完整打一局清醒挑战和一局舒尔特方格，确认结算和战绩正常

## 发布

改完一个阶段 commit 一次，push 到 GitHub 仓库 `zhutaoz78-cmd/play-sleep-game`（桌面文件夹名用 `attention-game`）。
