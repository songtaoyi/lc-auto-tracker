#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""仓库索引的唯一生成器。

由 CI（.github/workflows/ai-review.yml）调用。**扩展不再生成任何 .md。**

派生产物（禁止手改，首行带 AUTO-GENERATED 标记）：
  docs/dashboard.md              刷题总进度看板（根 README.md 是手写项目介绍，不由此生成）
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
    SQL50_TOPIC_ORDER,
    load_catalog,
    load_sql50_catalog,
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
    return DASH if m == "-" else f"{m} min"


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


def _sec_num(v) -> float | None:
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _event_duration(prev, cur) -> str:
    """事件净耗时：该轮从开始到这次 AC 的累计秒数折算 min（与轮次表口径一致，至少 1 min）。
    同一轮内的后续事件（如第一刷优化）再标注相对上一条多了多少 min——优化必然发生在
    首刷 AC 之后，累计耗时只会更长。复刷是新轮次、秒数重新计起，不标增量。"""
    sec = _sec_num(cur.get("sec"))
    if sec is None:
        return DASH
    cell = f"{max(1, round(sec / 60))} min"
    if prev is not None and cur.get("roundId") and prev.get("roundId") == cur.get("roundId"):
        p_sec = _sec_num(prev.get("sec"))
        if p_sec is not None and sec >= p_sec:
            d_mins = round((sec - p_sec) / 60)
            if d_mins >= 1:
                cell += f"（+{d_mins}）"
    return cell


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
    # 内存绝对值按一位小数显示：0.7MB 这类差值虽 <1MB，但判题内存本身就只精确到 0.1MB，
    # 门槛放到 0.05（浮点差值如 10.0-9.9=0.0999…），任何可显示的差都标出来，另加内存 Beats 变化兜底。
    if p_mb is not None and c_mb is not None and p_mb > 0 and abs(p_mb - c_mb) >= 0.05:
        parts.append(f"内存 {'↓' if c_mb < p_mb else '↑'}{abs(p_mb - c_mb):.1f}MB")
    p_mp, c_mp = prev.get("memPct"), cur.get("memPct")
    if isinstance(p_mp, (int, float)) and isinstance(c_mp, (int, float)) and c_mp != p_mp:
        parts.append(f"内存Beats {p_mp:.0f}%→{c_mp:.0f}%")
    return "；".join(parts) if parts else DASH


def _event_pushed_code(s: Solution, e: dict) -> bool:
    """该事件的对应代码是否已推送到仓库（snapshot 文件存在）。
    只在本地测过、没有点推送的 AC 不计入（678 的第1刷优化即此类：事件进了 meta 但代码从未推）。
    无存储事件的存量合成事件例外：它们来自只会随代码一同推送的旧 meta，有代码文件即视为已推。"""
    snap = e.get("snapshot") or ""
    if snap:
        return (s.dir_path / snap).is_file()
    if e.get("_synthesized"):
        return s.code_file is not None
    return False


def _displayed_events(s: Solution, events: list | None = None) -> list:
    """实际在 README 显示的 AC 事件（编号仍按完整序列计算，过滤不改变已有标签）。"""
    evs = labelled_ac_events(s) if events is None else events
    return [e for e in evs if _event_pushed_code(s, e)]


def _rounds_label(s: Solution) -> str:
    """总看板的轮次列：刷次取已显示 AC 事件编号，优化单独计数（同轮优化不虚增刷次）。"""
    events = _displayed_events(s)
    if not events:
        return f"第{s.rounds_count}刷"
    brush = events[-1]["brush"]
    opts = sum(1 for e in events if e["kind"] == "opt")
    return f"第{brush}刷（+{opts}优化）" if opts else f"第{brush}刷"


def render_dashboard(solved: list, by_id: dict, sql50_by_id: dict | None = None) -> str:
    """刷题总进度看板（docs/dashboard.md；根 README.md 为手写项目介绍，本生成器不再写它）。"""
    b75_total = sum(1 for m in by_id.values() if m["b75"])
    b75_done = sum(1 for s in solved if s.is_b75)
    nc_done = sum(1 for s in solved if s.is_nc150)
    nc_total = len(by_id)
    solved_qids = {s.qid for s in solved if s.qid > 0}

    # SQL 50 进度
    sql50_done = 0
    sql50_total = 0
    if sql50_by_id:
        sql50_total = len(sql50_by_id)
        sql50_done = sum(1 for s in solved if s.qid in sql50_by_id)

    # 文章开头：标题区
    lines = [
        PUBLIC_MARKER,
        GEN_HINT,
        "# 📊 LC Auto Tracker · 进度总看板",
        "",
        "> [← 项目介绍](../README.md) ｜ 由 **LC Auto Tracker** 同步归档：手动推送后 CI 自动生成本看板、"
        "源码版本、判题性能 Beats、报错轨迹与 AI 复杂度评审。",
        "",
        "## 📊 刷题总进度看板",
        "",
        "| 题单维度 | 已完成 | 总题数 | 完成率 | 快捷导航 |",
        "| :--- | :---: | :---: | :---: | :--- |",
        f"| **Blind 75 核心题单** | **{b75_done}** | {b75_total} | "
        f"**{_pct1(b75_done, b75_total)}%** | [查看 Blind 75 专属清单 →](blind-75.md) |",
        f"| **NeetCode 150 完整题单** | **{nc_done}** | {nc_total} | "
        f"**{_pct1(nc_done, nc_total)}%** | [按 18 大题型分类浏览 →](by-topic.md) |",
        f"| **LeetCode SQL 50** | **{sql50_done}** | {sql50_total} | "
        f"**{_pct1(sql50_done, sql50_total)}%** | [查看 SQL 50 进度 →](sql-50.md) |",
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
            cells.append(f"[{tp}](by-topic.md) | {done}/{len(ids)} | {_pct_round(done, len(ids))}%")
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
            f"| {perf} | {s.code_link('../')} |"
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
        "- **项目介绍**: [README.md](../README.md) | **总看板**: [dashboard.md](./dashboard.md) | **Blind 75 专属清单**: [blind-75.md](./blind-75.md)",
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
        "- **项目介绍**: [README.md](../README.md) | **总看板**: [dashboard.md](./dashboard.md) | **按 18 大题型分类**: [by-topic.md](./by-topic.md)",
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


def render_sql50(solved: list, sql50_by_id: dict) -> str:
    """LeetCode SQL 50 学习计划进度清单"""
    qid_map = {s.qid: s for s in solved if s.qid > 0}
    sql50_items = [(q, m) for q, m in sql50_by_id.items()]
    sql50_done = sum(1 for q, _ in sql50_items if q in qid_map)

    lines = [
        PUBLIC_MARKER,
        GEN_HINT,
        "# 🗄️ LeetCode SQL 50 学习计划进度清单",
        "",
        f"- **当前进度**: **{sql50_done} / {len(sql50_items)}** ({_pct1(sql50_done, len(sql50_items))}%)",
        "- **项目介绍**: [README.md](../README.md) | **总看板**: [dashboard.md](./dashboard.md) | **SQL 50 进度**: [sql-50.md](./sql-50.md)",
        "",
    ]

    # 按专题分组显示
    for tp in SQL50_TOPIC_ORDER:
        ids = [q for q, m in sql50_by_id.items() if m["topic"] == tp]
        if not ids:
            continue
        done = sum(1 for q in ids if q in qid_map)
        lines.append(f"## {tp} ({done}/{len(ids)})")
        lines.append("")
        lines.append("| 状态 | 题号 | 题目名称 | 难度 | 独立程度 | 净耗时 | AC 性能 | 源码与解析 |")
        lines.append("| :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: |")
        for qid in ids:
            meta = sql50_by_id[qid]
            s = qid_map.get(qid)
            if s:
                lines.append(
                    f"| ✅ | {qid} | [{meta['title']}](https://leetcode.com/problems/{meta['slug']}/) "
                    f"| {meta['diff']} | {s.hint} | {_mins_cell(s)} | {s.rt} | {s.code_link('../')} |"
                )
            else:
                lines.append(
                    f"| ⬜ | {qid} | [{meta['title']}](https://leetcode.com/problems/{meta['slug']}/) "
                    f"| {meta['diff']} | — | — | — | — |"
                )
        lines.append("")

    return "\n".join(lines)


def _round_segments(r: dict, evs: list) -> list:
    """把一轮的 hist 按 AC 事件切成若干段，返回 [(事件|None, 该段轨迹切片), ...]。

    切分点优先用事件的 histLen（tracker 在每次 AC 时记录的 1-based 结束位置，精确）；
    存量事件没有 histLen 时推断：AC 出现次数与事件数相等就按顺序对齐（695 等已推数据正是如此），
    否则在 AC 位置中均匀选取；最后一个切点强制到轨迹末尾，保证各段拼起来不缺步。
    """
    hist = list(r.get("hist") or [])
    if not evs:
        return [(None, hist)]
    n = len(hist)
    ac_pos = [i + 1 for i, t in enumerate(hist) if t == "AC"]
    bounds: list = []
    for e in evs:
        hl = e.get("histLen")
        bounds.append(hl if isinstance(hl, int) and not isinstance(hl, bool) and 1 <= hl <= n else None)
    if any(b is None for b in bounds):
        if len(ac_pos) == len(evs):
            filled = list(ac_pos)
        elif ac_pos:
            if len(evs) == 1:
                filled = [ac_pos[-1]]
            else:
                filled = []
                start = 0
                for i in range(len(evs)):
                    want = round(i * (len(ac_pos) - 1) / (len(evs) - 1))
                    ai = max(start, min(want, len(ac_pos) - 1))
                    filled.append(ac_pos[ai])
                    start = ai
        else:
            filled = [n] * len(evs)
        bounds = [b if b is not None else f for b, f in zip(bounds, filled)]
    segs = []
    prev = 0
    for i, (e, b) in enumerate(zip(evs, bounds)):
        end = n if i == len(evs) - 1 else max(prev, min(b, n))
        segs.append((e, hist[prev:end]))
        prev = end
    return segs


def _group_events_by_round(s: Solution, events: list) -> list:
    """把标注后的 AC 事件按 roundId 分配到各轮；无 roundId 的合成事件按顺序填入尚无事件的轮次。"""
    groups: list = [[] for _ in s.rounds]
    if not groups:
        return groups
    by_rid = {}
    for idx, r in enumerate(s.rounds):
        rid = r.get("roundId")
        if rid and rid not in by_rid:
            by_rid[rid] = idx
    for e in events:
        rid = e.get("roundId")
        if rid and rid in by_rid:
            groups[by_rid[rid]].append(e)
        else:
            target = next((i for i, g in enumerate(groups) if not g), len(groups) - 1)
            groups[target].append(e)
    return groups


def _slice_counts(slice_: list) -> tuple:
    """轨迹切片的计数：OK≈编译运行，其余结果≈提交；CE/RE/WA(含 TLE/MLE) 逐项数。"""
    runs = sum(1 for t in slice_ if t == "OK")
    ce = sum(1 for t in slice_ if t == "CE")
    re_ = sum(1 for t in slice_ if t == "RE")
    wa = sum(1 for t in slice_ if t.startswith("WA") or t in ("TLE", "MLE"))
    submits = len(slice_) - runs
    return runs, ce, re_, wa, submits


_SEG_COUNT_KEYS = ("runs", "ce", "re", "wa", "submits")


def _segment_counts(prev_ev, ev, slice_: list) -> tuple:
    """分段行的计数：优先用事件存的累计计数快照之差（精确）；存量事件无快照时从轨迹切片反推。"""
    def _vals(e):
        if e and all(isinstance(e.get(k), (int, float)) and not isinstance(e.get(k), bool) for k in _SEG_COUNT_KEYS):
            return [e[k] for k in _SEG_COUNT_KEYS]
        return None

    cur_vals = _vals(ev)
    if cur_vals is not None:
        prev_vals = _vals(prev_ev) or [0] * len(_SEG_COUNT_KEYS)
        diffs = [int(c - p) for c, p in zip(cur_vals, prev_vals)]
        if all(d >= 0 for d in diffs):
            return tuple(diffs)
    return _slice_counts(slice_)


def render_solution_readme(s: Solution) -> str:
    latest = s.latest
    total_rounds = s.rounds_count
    mins = s.minutes
    # 显示口径：只展示代码已推送的 AC 事件；未推代码的本地测试 AC 不进累加表/分段轨迹，
    # 但其轨迹切片会并入下一个已显示事件的段内（分段切分只按显示事件切）。
    events = _displayed_events(s)
    groups = _group_events_by_round(s, events)
    # 摘要轨迹按事件分段标记（同一轮内的优化能看出从哪里开始）；只有一段时保持原样。
    if s.rounds and groups:
        segs = _round_segments(s.rounds[-1], groups[-1])
        if len(segs) > 1:
            traj = " ｜ ".join(
                f"【{ev['label']}】" + ("->".join(slice_) or "-") for ev, slice_ in segs if ev
            )
        else:
            traj = " -> ".join(latest.get("hist") or []) or "AC"
    else:
        traj = " -> ".join(latest.get("hist") or []) or "AC"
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
        f"- **本轮净耗时**: **{mins} min**（自动过滤失焦与 60s 无操作空闲时间）",
        f"- **AC 累加记录**: {events_summary}",
        f"- **过程轨迹**: `{traj}`",
        "",
        "## 🪜 每一刷 AC 累加记录（第一刷 → 第一刷优化 → 第二刷 …）",
        "",
        "> 每次推上去的不同源码版本累加一行，带独立日期、净耗时（本轮累计到这次 AC 的时长）、"
        "独立程度与源码版本文件（文件名含版本号、刷次与独立程度）；"
        "性能明显提升的那次标 ★。没有推送对应代码的 AC 不在此显示（只在本地测试过的提交不算）；"
        "同源码重复推送不新增行。",
        "",
        "| 标签 | 日期时间 | 类型 | 独立程度 | 净耗时 | 运行用时 | 内存 | 较上一条 AC 的变化 | 代码 |",
        "| :--- | :--- | :--- | :--- | :---: | :---: | :---: | :--- | :---: |",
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
        dur = _event_duration(events[i - 1] if i > 0 else None, e)
        lines.append(
            f"| {e['label']} | {when} | {kind_disp.get(e['kind'], e['kind'])}{' ★显著' if e.get('improved') else ''} "
            f"| {e.get('hint') or '-'} | {dur} | {e.get('rt') or '-'} | {e.get('mem') or '-'} | {delta} | {code_cell} |"
        )
    if not events:
        lines.append(f"| {DASH} | {DASH} | {DASH} | {DASH} | {DASH} | {DASH} | {DASH} | {DASH} | {DASH} |")

    lines += [
        "",
        "## 🔄 多轮刷题历史记录",
        "",
        "| 轮次 | 日期 | 独立程度 | 编译次数 | 报错 (CE/RE/WA) | 提交次数 | 净耗时 | 过程轨迹 | 运行用时 | 内存消耗 |",
        "| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :---: | :---: |",
    ]

    # 多轮历史：一轮有多个 AC 事件（首刷 + 几次优化）时按事件切分轨迹分行列出，
    # 每行显示该段的轨迹切片与段内耗时（事件累计秒数之差）；只有一段的轮次保持原样整行。
    any_segmented = any(len(_round_segments(r, groups[i] if i < len(groups) else [])) > 1
                          for i, r in enumerate(s.rounds))
    for idx, r in enumerate(s.rounds, start=1):
        evs = groups[idx - 1] if idx - 1 < len(groups) else []
        segs = _round_segments(r, evs)
        if len(segs) == 1:
            ev = segs[0][0]
            r_sec = r.get("sec")
            try:
                r_mins = max(1, round(float(r_sec) / 60)) if r_sec is not None else r.get("mins", "-")
            except (TypeError, ValueError):
                r_mins = "-"
            r_traj = "->".join(r.get("hist") or []) or "-"
            label = ev["label"] if ev else f"第{idx}刷"
            r_dur = "-" if r_mins == "-" else f"{r_mins} min"
            lines.append(
                f"| {label} | {r.get('date') or '-'} | {r.get('hint') or HINT_DEFAULT} "
                f"| {r.get('runs') or 0} | {r.get('ce') or 0}/{r.get('re') or 0}/{r.get('wa') or 0} "
                f"| {r.get('submits') or 0} | {r_dur} | `{r_traj}` "
                f"| {r.get('rt') or '-'} | {r.get('mem') or '-'} |"
            )
            continue
        # 分段行净耗时与累加表同口径：本轮累计时长（括号内为本段增量，如 47 min（+15））。
        prev_ev = None
        for ev, slice_ in segs:
            runs_c, ce_c, re_c, wa_c, submits_c = _segment_counts(prev_ev, ev, slice_)
            seg_dur = _event_duration(prev_ev, ev)
            prev_ev = ev
            seg_traj = "->".join(slice_) or "-"
            lines.append(
                f"| {ev['label']} | {ev.get('date') or r.get('date') or '-'} "
                f"| {ev.get('hint') or r.get('hint') or HINT_DEFAULT} "
                f"| {runs_c} | {ce_c}/{re_c}/{wa_c} | {submits_c} | {seg_dur} | `{seg_traj}` "
                f"| {ev.get('rt') or '-'} | {ev.get('mem') or '-'} |"
            )

    if any_segmented:
        lines += ["", "> 同一轮内按每次 AC 事件分行：轨迹为该段切片、净耗时为本轮累计时长（括号内为本段增量）；编译/提交次数优先用事件存的累计计数之差，存量记录无此快照时按轨迹切片统计。"]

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
            "确系故意清空重来：本地加 --allow-regress 重跑；CI 中手动触发工作流并勾选 allow_regress 输入；"
            "或删除 docs/dashboard.md 后再推送/触发（看板缺失时不做回退检查，CI 会以新总数重建）。",
            file=sys.stderr,
        )
        raise SystemExit(2)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="只校验是否有待生成改动")
    ap.add_argument("--allow-regress", action="store_true", help="允许 AC 总数下降")
    args = ap.parse_args()

    # 总看板已迁到 docs/dashboard.md；根 README.md 是手写项目介绍，不再由本生成器写，
    # AC 总数回退保护改从看板读取旧总数（首次迁移时看板尚不存在，old_total 为 None 不拦截）。
    dashboard = ROOT / "docs" / "dashboard.md"
    old_total = None
    if dashboard.exists():
        m = TOTAL_RE.search(dashboard.read_text(encoding="utf-8"))
        if m:
            old_total = int(m.group(1))

    _, nc150_by_id = load_catalog()
    _, sql50_by_id = load_sql50_catalog()
    solved = scan_solutions()
    guard_regression(old_total, len(solved), args.allow_regress)

    diffs: list = []
    _write(dashboard, render_dashboard(solved, nc150_by_id, sql50_by_id), args.check, diffs)
    _write(ROOT / "docs" / "by-topic.md", render_by_topic(solved, nc150_by_id), args.check, diffs)
    _write(ROOT / "docs" / "blind-75.md", render_blind75(solved, nc150_by_id), args.check, diffs)
    _write(ROOT / "docs" / "sql-50.md", render_sql50(solved, sql50_by_id), args.check, diffs)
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
