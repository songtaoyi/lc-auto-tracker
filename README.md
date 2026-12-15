# 🚀 LC Auto Tracker

> 在 LeetCode 上刷题，AC 之后手动点一次推送，源码版本、判题性能、报错轨迹和 AI 评审就自动归档成仓库里的长期记录——不用再手动整理题解文件夹，也不用回头猜自己当时是怎么写出来的。

📊 **当前进度请看 [刷题总进度看板](docs/dashboard.md)**（含 NeetCode 150 / Blind 75 完成率与全部已归档题目）

## ✨ 它解决什么问题

自己刷的题，过两周就只剩 LeetCode 的提交记录：当时是独立想出来的还是看的题解？第一版用了多少时间、卡在哪一步？后来那个"优化了"的版本又改了什么？这个仓库把这些过程本身存下来：

- **每次 AC 留痕**：用时、内存、Beats、编译/报错/提交次数、完整轨迹（CE/RE/WA/OK/AC 序列）、净耗时（自动剔除失焦与无操作空闲）
- **每份代码单独存档**：每次推送的代码存为新文件，永不覆盖；文件名直接写明是第几刷、是优化还是复刷、当时独立程度如何
- **每道题一页总结**：谁独立谁看题解、哪次优化提升明显（★）、命令轨迹在哪一段——打开题目页就能复盘
- **AI 评审自动生成**：复杂度、最优性、工程体检与 30 秒面试口述话术；残缺截断的回答不会被缓存，会自动重试和重生成

## 🧩 系统架构

![系统架构图](docs/assets/architecture.svg)

数据只往一个方向流：扩展采集 → 手动推送到 GitHub → CI 单一生成所有页面。仓库里只有结构化数据源是"真的"，一切 `.md` 视图都是派生产物（首行带 AUTO-GENERATED 标记，禁止手改）。

| 层 | 组件 | 职责 |
| :--- | :--- | :--- |
| 采集 | `extension/tracker.js` | 题目页 HUD：计时、独立程度切换、捕获每次提交的源码与判题结果 |
| 同步 | `extension/bridge.js` + `popup.js` | 与 `chrome.storage` 双向同步；弹窗里看记录、复制 16 列明细到 Excel、导入导出备份 |
| 推送 | `extension/background.js` | **手动点「GH」才推送**；合并轮次、分配版本号、只新增代码文件 |
| 存储 | GitHub 仓库 `solutions/<题目>/` | 版本源码、`meta.json`（轮次 + AC 事件）、`ai-review.md`、手写 `notes.md` |
| 生成 | CI：`tools/ai_review.py` + `tools/build_indexes.py` | AI 评审（带完整性校验）与全部索引的唯一生成器，含防误删回退保护 |

## 🔁 一次刷题的日常流程

![一道题的生命周期示意](docs/assets/lifecycle.svg)

*示意图（性能数字取自 695，未推事件情形取自 678）。*

1. **开题**：HUD 开始计时；先独立想，卡住就切独立程度（🧠 独立 → 💡 看 Tag/思路 → 📖 看题解），这个标记会跟代码一起存档。
2. **提交**：每次 Run/Submit 的结果都进轨迹；AC 时捕获这次提交的源码原样（抓不到就拒绝推送，绝不拿旧代码冒充）。
3. **优化（可选）**：24 小时内的再次 AC 算同刷优化，超过 24 小时算复刷；性能明显提升（Beats +5 或用时降 ≥10% 或内存降 ≥5%）的那次标 ★。
4. **合适的时候手动点「GH」推送**：未推送的本地测试 AC 不进仓库、也不显示，只推过的版本留档。
5. **CI 自动补齐**：生成 AI 评审、刷新总看板与每题页面；你只需要在仓库里看结果。

## 🗂️ 仓库结构

```
lc-auto-tracker/
├── README.md                  # ← 本页（手写项目介绍）
├── docs/
│   ├── dashboard.md           # 刷题总进度看板（CI 生成）
│   ├── by-topic.md            # 按 18 大题型分类索引（CI 生成）
│   ├── blind-75.md            # Blind 75 清单（CI 生成）
│   └── assets/                # 本页配图
├── solutions/
│   └── 0695-max-area-of-island/
│       ├── solution-v1-r1-opt2-independent.cpp   # 代码版本（只新增）
│       ├── solution-v2-r1-opt3-independent.cpp
│       ├── meta.json          # 轮次遥测 + AC 事件累加
│       ├── ai-review.md       # AI 复杂度评审
│       └── README.md          # 每题页（CI 生成）
├── extension/                 # Chrome 扩展（tracker / bridge / popup / background）
├── tools/                     # build_indexes.py / ai_review.py / catalog.py
└── .github/workflows/ai-review.yml
```

## 📁 代码版本命名

每次推送一个不同版本，就新增一个文件，旧文件原样保留：

```
solution-v<N>-r<brush>[-opt<k>]-<独立程度>.<ext>
例：solution-v1-r1-independent.cpp          第 1 刷，独立无提示
    solution-v2-r1-opt1-independent.cpp     第 1 刷优化，自己改的
    solution-v3-r1-opt2-from-editorial.cpp  第 1 刷优化 2，看题解复现
```

`<N>` 是题目内全局递增的版本号；独立程度三档为 `independent` / `with-hint` / `from-editorial`。同一份代码重复推送不会新增文件（按内容指纹认领），远端已有同内容文件（如旧命名的 `solution.cpp`，计为 v1）也不会重复上传。

## 📊 每题页面里有什么

以 [695. Max Area of Island](solutions/0695-max-area-of-island/README.md) 为例，题目页由三部分组成：

1. **遥测摘要**：最新轮次、累计 AC 事件次数、净耗时、分段标记的过程轨迹，如 `【第1刷】…AC ｜ 【第1刷优化2】…AC`；
2. **每一刷 AC 累加记录**：每次已推送代码的 AC 一行，含独立日期、净耗时（本轮累计，如 `47 min（+15）`）、独立程度、与上一条的性能变化、对应版本源码链接——没推代码的 AC 不显示；
3. **多轮刷题历史记录**：同一轮内的每次优化分行显示各自的轨迹切片与段内数据；单事件轮次保持整行。

## 🛠️ 本地开发

- **扩展**：在 `chrome://extensions` 开启开发者模式，加载 `extension/` 目录；填好 GitHub Token/仓库与 AI 配置后，在题目页用 HUD 的「⬆️ GH」按钮手动推送。
- **索引生成**（与 CI 相同）：

  ```bash
  python3 tools/build_indexes.py           # 生成 docs/dashboard.md、docs 索引与每题 README
  python3 tools/build_indexes.py --check   # 幂等自检（CI 里跑，有差异即失败）
  ```

- **AI 评审**：CI 通过任一密钥调用 LLM（优先级 Gemini → GLM → DeepSeek/OpenAI），仓库 Secrets 需配置其一：`GEMINI_API_KEY` / `GLM_API_KEY` / `DEEPSEEK_API_KEY` / `OPENAI_API_KEY`。无密钥时只跳过评审、索引照常生成。
- **触发规则**：推送 `solutions/**/solution-v*.*`、`meta.json`、`ai-review.md`、`tools/**` 等数据源后自动运行；生成提交带 bot 标识且不会自触发成环。
- **故意清空重来时**：防误删保护会拦下"AC 总数下降"的构建。二选一：删除 `docs/dashboard.md` 后再触发（看板缺失则不检查、CI 以新总数重建），或在 Actions 里手动运行工作流并勾选 `allow_regress` 输入。fork 后第一次启用 Actions 也会遇到总看板旧总数与自己题目数不一致的问题，同样按此处理。

## 🔗 快速导航

- 📊 [刷题总进度看板](docs/dashboard.md)
- 📚 [按题型分类索引](docs/by-topic.md) ｜ 🎯 [Blind 75 清单](docs/blind-75.md)
- 🧩 示例题目页：[695 Max Area of Island](solutions/0695-max-area-of-island/README.md) ｜ [703 Kth Largest Element in a Stream](solutions/0703-kth-largest-element-in-a-stream/README.md)
