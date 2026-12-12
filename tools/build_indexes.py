#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""仓库索引的唯一生成器。

由 CI（.github/workflows/ai-review.yml）调用。**扩展不再生成任何 .md。**

派生产物（禁止手改，首行带 AUTO-GENERATED 标记）：
  README.md                      根目录进度看板
  docs/by-topic.md               按题型分类索引
  docs/blind-75.md               Blind 75 清单
  solutions/<题目>/README.md      每题遥测页（遥测 + AI 评审 + 手写笔记）

用法：
  python3 tools/build_indexes.py                 生成
  python3 tools/build_indexes.py --check         只校验工作区是否已最新（CI 幂等自检，有差异则退出码 1）
  python3 tools/build_indexes.py --allow-regress 允许 AC 总数下降（默认禁止，防止误删数据）
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from tools.catalog import (  # noqa: E402
    HINT_DEFAULT,
    PUBLIC_MARKER,
    TOPIC_ORDER,
    load_catalog,
)
from tools.solutions import Solution, labelled_ac_events, review_block_text, scan_solutions  # noqa: E402

GEN_HINT = "<!-- generator: tools/build_indexes.py -->"
DASH = "—"
TOTAL_RE = re.compile(r"\|\s*\*\*全仓库累计 AC 题目\*\*\s*\|\s*\*\*(\d+)\*\*")


# ----------------------------------------------------------------------
# 渲染
# ----------------------------------------------------------------------
def _pct1(done: int, total: int) -> str:
    return f"{done * 100 / total:.1f}" if total else "0.0"


def _pct_round(done: int, total: int) -> int:
    return int(done * 100 / total + 0.5) if total else 0


def _qid_disp(qid: int) -> str:
    return str(qid) if qid > 0 else DASH


def _mins_cell(s: Solution) -> str:
    m = s.minutes
    return DASH if m == "-" else f"{m} 分钟"


_RUNTIME_RE = re.compile(r"([\d.]+)\s*(ms|s)", re.I)
_MEM_RE = re.compile(r"([\d.]+)\s*(MB|KB|GB)", re.I)


def _parse_rt_ms(text) -> float | None:
    m = _RUNTIME_RE.search(str(text or ""))
    if not m:
        return None
    val = float(m.group(1))
    return val * 1000 if m.group(2).lower() == "s" else val


def _parse_mem_mb(text) -> float | None:
    m = _MEM_RE.search(str(text or ""))
    if not m:
        return None
    val = float(m.group(1))
    unit = m.group(2).lower()
    return val * 1024 if unit == "gb" else val / 1024 if unit == "kb" else val


def _event_delta(prev, cur) -> str:
    """相对上一条 AC 事件的变化：用时降幅（绝对值优先）+ Beats 变化。无可比数据时返回 —。"""
    parts = []
    p_ms, c_ms = _parse_rt_ms(prev.get("rt")), _parse_rt_ms(cur.get("rt"))
    if p_ms is not None and c_ms is not None and p_ms > 0:
        diff = c_ms - p_ms
        if diff == 0:
            parts.append("用时持平")
        elif diff < 0 and p_ms >= 10:
            parts.append(f"用时 ↓{abs(diff):.0f}ms ({abs(diff) * 100 / p_ms:.0f}%)")
        elif diff < 0:
            parts.append(f"用时 ↓{abs(diff):.0f}ms")
        else:
            parts.append(f"用时 ↑{diff:.0f}ms")
    p_pct, c_pct = prev.get("rtPct"), cur.get("rtPct")
    if isinstance(p_pct, (int, float)) and isinstance(c_pct, (int, float)) and c_pct != p_pct:
        parts.append(f"Beats {p_pct:.0f}%→{c_pct:.0f}%")
    p_mb, c_mb = _parse_mem_mb(prev.get("mem")), _parse_mem_mb(cur.get("mem"))
    if p_mb is not None and c_mb is not None and p_mb > 0 and abs(p_mb - c_mb) >= 1:
        parts.append(f"内存 {'↓' if c_mb < p_mb else '↑'}{abs(p_mb - c_mb):.1f}MB")
    return "；".join(parts) if parts else DASH


def _rounds_label(s: Solution) -> str:
    """根目录总表的轮次列：刷次取 AC 事件编号，优化单独计数（同轮优化不虚增刷次）。"""
    events = labelled_ac_events(s)
    if not events:
        return f"第{s.rounds_count}刷"
    brush = events[-1]["brush"]
    opts = sum(1 for e in events if e["kind"] == "opt")
    return f"第{brush}刷（+{opts}优化）" if opts else f"第{brush}刷"


def render_root_readme(solved: list, by_id: dict) -> str:
    b75_total = sum(1 for m in by_id.values() if m["b75"])
    b75_done = sum(1 for s in solved if s.is_b75)
    nc_done = sum(1 for s in solved if s.is_nc150)
    nc_total = len(by_id)
    solved_qids = {s.qid for s in solved if s.qid > 0}

    # 文章开头：标题区
    lines = [
        PUBLIC_MARKER,
        GEN_HINT,
        "# 🚀 LeetCode Solutions & Telemetry Archive",
        "",
        "> 由 **LC Auto Tracker** 全自动同步归档：每次 AC 自动推送源码、判题性能 Beats、"
        "报错轨迹与 AI 复杂度评审。",
        "",
        "## 📊 刷题总进度看板",
        "",
        "| 题单维度 | 已完成 | 总题数 | 完成率 | 快捷导航 |",
        "| :--- | :---: | :---: | :---: | :--- |",
        f"| **Blind 75 核心题单** | **{b75_done}** | {b75_total} | "
        f"**{_pct1(b75_done, b75_total)}%** | [查看 Blind 75 专属清单 →](docs/blind-75.md) |",
        f"| **NeetCode 150 完整题单** | **{nc_done}** | {nc_total} | "
        f"**{_pct1(nc_done, nc_total)}%** | [按 18 大题型分类浏览 →](docs/by-topic.md) |",
        f"| **全仓库累计 AC 题目** | **{len(solved)}** | — | — | 包含题单外每日一题 / 公司高频题 |",
        "",
        "## 🧩 各题型完成度速览",
        "",
        "| 所属题型 (Pattern) | 进度 | 完成率 | 所属题型 (Pattern) | 进度 | 完成率 |",
        "| :--- | :---: | :---: | :--- | :---: | :---: |",
    ]

    # 双列速览：按 TOPIC_ORDER 成对输出（固定顺序 → 输出稳定）
    for i in range(0, len(TOPIC_ORDER), 2):
        cells = []
        for j in (i, i + 1):
            if j >= len(TOPIC_ORDER):
                cells.append("— | — | —")
                continue
            tp = TOPIC_ORDER[j]
            ids = [q for q, m in by_id.items() if m["topic"] == tp]
            done = sum(1 for q in ids if q in solved_qids)
            cells.append(f"[{tp}](docs/by-topic.md) | {done}/{len(ids)} | {_pct_round(done, len(ids))}%")
        lines.append(f"| {cells[0]} | {cells[1]} |")

    # 总目录
    lines += [
        "",
        "## 🗂️ 已通过题目总目录（按题号排序）",
        "",
        "| 题号 | 题目名称 | 所属题型 | 题单 | 独立程度 | 轮次 | 最近日期 | AC 性能 (用时 / 内存) | 代码与评审 |",
        "| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |",
    ]
    for s in solved:
        badges = []
        if s.is_b75:
            badges.append("`B75`")
        if s.is_nc150:
            badges.append("`NC150`")
        badge_str = " ".join(badges) if badges else "`Extra`"
        perf = "-" if s.rt == "-" else f"{s.rt} / {s.mem}"
        lines.append(
            f"| {_qid_disp(s.qid)} | [{s.title}](https://leetcode.com/problems/{s.slug}/) "
            f"| {s.topic} | {badge_str} | {s.hint} | {_rounds_label(s)} | {s.date} "
            f"| {perf} | {s.code_link('')} |"
        )
    return "\n".join(lines) + "\n"


def render_by_topic(solved: list, by_id: dict) -> str:
    b75_total = sum(1 for m in by_id.values() if m["b75"])
    b75_done = sum(1 for s in solved if s.is_b75)
    nc_done = sum(1 for s in solved if s.is_nc150)
    nc_total = len(by_id)
    qid_map = {s.qid: s for s in solved if s.qid > 0}

    lines = [
        PUBLIC_MARKER,
        GEN_HINT,
        "# 📚 按题型分类刷题索引 (NeetCode 150 & 扩展题库)",
        "",
        f"- **总计已 AC**: **{len(solved)}** 题 | **NeetCode 150**: **{nc_done}/{nc_total}** "
        f"| **Blind 75**: **{b75_done}/{b75_total}**",
        "- **返回仓库首页**: [README.md](../README.md) | **Blind 75 专属清单**: [blind-75.md](./blind-75.md)",
        "",
    ]

    for tp in TOPIC_ORDER:
        ids = [q for q, m in by_id.items() if m["topic"] == tp]
        done = sum(1 for q in ids if q in qid_map)
        lines.append(f"## {tp} ({done}/{len(ids)})")
        lines.append("")
        lines.append("| 状态 | 题号 | 题目名称 | 难度 | 题单标签 | 独立程度 | AC 性能 | 源码与解析 |")
        lines.append("| :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: |")
        for qid in ids:
            meta = by_id[qid]
            badge = "`Blind 75` `NC 150`" if meta["b75"] else "`NC 150`"
            s = qid_map.get(qid)
            if s:
                lines.append(
                    f"| ✅ | {qid} | [{meta['title']}](https://leetcode.com/problems/{meta['slug']}/) "
                    f"| {meta['diff']} | {badge} | {s.hint} | {s.rt} | {s.code_link('../')} |"
                )
            else:
                lines.append(
                    f"| ⬜ | {qid} | [{meta['title']}](https://leetcode.com/problems/{meta['slug']}/) "
                    f"| {meta['diff']} | {badge} | — | — | — |"
                )
        lines.append("")

    extras = [s for s in solved if not s.is_nc150]
    if extras:
        lines.append(f"## Extra / Company High-Frequency ({len(extras)})")
        lines.append("")
        lines.append("| 状态 | 题号 | 题目名称 | 独立程度 | AC 性能 | 源码与解析 |")
        lines.append("| :---: | :---: | :--- | :---: | :---: | :---: |")
        for s in extras:
            lines.append(
                f"| ✅ | {_qid_disp(s.qid)} | [{s.title}](https://leetcode.com/problems/{s.slug}/) "
                f"| {s.hint} | {s.rt} | {s.code_link('../')} |"
            )
        lines.append("")

    return "\n".join(lines)


def render_blind75(solved: list, by_id: dict) -> str:
    qid_map = {s.qid: s for s in solved if s.qid > 0}
    b75_items = [(q, m) for q, m in by_id.items() if m["b75"]]
    b75_done = sum(1 for q, _ in b75_items if q in qid_map)

    lines = [
        PUBLIC_MARKER,
        GEN_HINT,
        "# 🎯 Blind 75 核心通关进度清单",
        "",
        f"- **当前进度**: **{b75_done} / {len(b75_items)}** ({_pct1(b75_done, len(b75_items))}%)",
        "- **返回仓库首页**: [README.md](../README.md) | **按 18 大题型分类**: [by-topic.md](./by-topic.md)",
        "",
        "| 状态 | 题号 | 题目名称 | 所属题型 | 难度 | 独立程度 | 净耗时 | AC 性能 | 源码与解析 |",
        "| :---: | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: |",
    ]
    for qid, meta in b75_items:
        s = qid_map.get(qid)
        if s:
            lines.append(
                f"| ✅ | {qid} | [{meta['title']}](https://leetcode.com/problems/{meta['slug']}/) "
                f"| {meta['topic']} | {meta['diff']} | {s.hint} | {_mins_cell(s)} | {s.rt} "
                f"| {s.code_link('../')} |"
            )
        else:
            lines.append(
                f"| ⬜ | {qid} | [{meta['title']}](https://leetcode.com/problems/{meta['slug']}/) "
                f"| {meta['topic']} | {meta['diff']} | — | — | — | — |"
            )
    return "\n".join(lines) + "\n"


def render_solution_readme(s: Solution) -> str:
    latest = s.latest
    total_rounds = s.rounds_count
    traj = " -> ".join(latest.get("hist") or []) or "AC"
    mins = s.minutes
    events = labelled_ac_events(s)
    last_label = events[-1]["label"] if events else f"第{total_rounds}刷"
    opt_count = sum(1 for e in events if e["kind"] == "opt")
    events_summary = (
        f"共 {len(events)} 次有记录的 AC（{events[-1]['brush']} 刷"
        + (f" + {opt_count} 次优化" if opt_count else "")
        + f"，最新：{last_label}）"
        if events else DASH
    )

    lines = [
        PUBLIC_MARKER,
        GEN_HINT,
        f"# [{_qid_disp(s.qid) + '. ' if s.qid > 0 else ''}{s.title}](https://leetcode.com/problems/{s.slug}/)",
        "",
        f"## 📊 刷题遥测摘要（最新：{last_label}）",
        "",
        f"- **题目 Slug**: `{s.slug}`",
        f"- **独立程度**: {s.hint}",
        f"- **语言**: `{latest.get('lang') or 'cpp'}`",
        f"- **AC 性能**: 运行用时 **{s.rt}** | 内存消耗 **{s.mem}**",
        f"- **本轮净耗时**: **{mins} 分钟**（自动过滤失焦与 60s 无操作空闲时间）",
        f"- **AC 累加记录**: {events_summary}",
        f"- **过程轨迹**: `{traj}`",
        "",
        "## 🪜 每一刷 AC 累加记录（第一刷 → 第一刷优化 → 第二刷 …）",
        "",
        "> 每次推上去的不同源码版本累加一行，带独立日期、独立程度与源码快照（文件名含刷次与独立程度）；"
        "性能明显提升的那次标 ★。同源码重复推送不新增行。",
        "",
        "| 标签 | 日期时间 | 类型 | 独立程度 | 运行用时 | 内存 | 较上一条 AC 的变化 | 代码 |",
        "| :--- | :--- | :--- | :--- | :---: | :---: | :--- | :---: |",
    ]
    kind_disp = {"first": "首次AC", "opt": "优化", "review": "复刷"}
    for i, e in enumerate(events):
        when = e.get("at") or e.get("date") or DASH
        snap = e.get("snapshot") or ""
        code_cell = DASH
        if snap and (s.dir_path / snap).is_file():
            code_cell = f"[快照]({snap})"
        elif i == len(events) - 1 and s.code_file:
            code_cell = f"[Code]({s.code_file})"
        delta = _event_delta(events[i - 1], e) if i > 0 else "—（首条）"
        lines.append(
            f"| {e['label']} | {when} | {kind_disp.get(e['kind'], e['kind'])}{' ★显著' if e.get('improved') else ''} "
            f"| {e.get('hint') or '-'} | {e.get('rt') or '-'} | {e.get('mem') or '-'} | {delta} | {code_cell} |"
        )
    if not events:
        lines.append(f"| {DASH} | {DASH} | {DASH} | {DASH} | {DASH} | {DASH} | {DASH} | {DASH} |")

    lines += [
        "",
        "## 🔄 多轮刷题历史记录",
        "",
        "| 轮次 | 日期 | 独立程度 | 编译次数 | 报错 (CE/RE/WA) | 提交次数 | 净耗时 | 过程轨迹 | 运行用时 | 内存消耗 |",
        "| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :---: | :---: |",
    ]

    for idx, r in enumerate(s.rounds, start=1):
        r_sec = r.get("sec")
        try:
            r_mins = max(1, round(float(r_sec) / 60)) if r_sec is not None else r.get("mins", "-")
        except (TypeError, ValueError):
            r_mins = "-"
        r_traj = "->".join(r.get("hist") or []) or "-"
        lines.append(
            f"| 第{idx}刷 | {r.get('date') or '-'} | {r.get('hint') or HINT_DEFAULT} "
            f"| {r.get('runs') or 0} | {r.get('ce') or 0}/{r.get('re') or 0}/{r.get('wa') or 0} "
            f"| {r.get('submits') or 0} | {r_mins} min | `{r_traj}` "
            f"| {r.get('rt') or '-'} | {r.get('mem') or '-'} |"
        )

    block = review_block_text(s)
    if block:
        lines += ["", block]

    if s.notes:
        lines += ["", "## 📝 手写笔记", "", s.notes]

    return "\n".join(lines) + "\n"


# ----------------------------------------------------------------------
# 落盘 / 校验
# ----------------------------------------------------------------------
def _write(path: Path, content: str, check: bool, diffs: list) -> None:
    old = path.read_text(encoding="utf-8") if path.exists() else None
    if old == content:
        return
    diffs.append(str(path.relative_to(ROOT)) if path.is_relative_to(ROOT) else str(path))
    if not check:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")


def guard_regression(old_total: int | None, new_total: int, allow: bool) -> None:
    """AC 总数下降通常意味着数据源丢失（换设备/本地存储不全/误删目录）。"""
    if allow or old_total is None:
        return
    if new_total < old_total:
        print(
            f"::error::AC 总数将从 {old_total} 降到 {new_total}，疑似数据源丢失。"
            "确认无误请加 --allow-regress 重跑。",
            file=sys.stderr,
        )
        raise SystemExit(2)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="只校验是否有待生成改动")
    ap.add_argument("--allow-regress", action="store_true", help="允许 AC 总数下降")
    args = ap.parse_args()

    root_readme = ROOT / "README.md"
    old_total = None
    if root_readme.exists():
        m = TOTAL_RE.search(root_readme.read_text(encoding="utf-8"))
        if m:
            old_total = int(m.group(1))

    _, by_id = load_catalog()
    solved = scan_solutions()
    guard_regression(old_total, len(solved), args.allow_regress)

    diffs: list = []
    _write(root_readme, render_root_readme(solved, by_id), args.check, diffs)
    _write(ROOT / "docs" / "by-topic.md", render_by_topic(solved, by_id), args.check, diffs)
    _write(ROOT / "docs" / "blind-75.md", render_blind75(solved, by_id), args.check, diffs)
    for s in solved:
        _write(ROOT / s.folder / "README.md", render_solution_readme(s), args.check, diffs)

    if args.check:
        if diffs:
            print("::error::生成结果与工作区不一致：\n  " + "\n  ".join(diffs), file=sys.stderr)
            return 1
        print("✅ 索引已是最新（幂等自检通过）")
        return 0

    print(f"✅ 已更新 {len(diffs)} 个文件（AC {len(solved)} 题）")
    for d in diffs:
        print(f"  - {d}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
