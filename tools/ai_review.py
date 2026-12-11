#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""为 solutions/<题目>/ 里新增或代码有改动的题解生成 AI 复杂度评审。

输出：solutions/<题目>/ai-review.md
文件头带 `<!-- ai-review-meta: source-sha256:... -->`，源码未变则跳过，
因此重试循环 / 重复触发都不会重复调用 LLM（幂等，不重复计费）。

手写笔记不受影响（notes.md），本脚本只写 ai-review.md。
"""
from __future__ import annotations

import json
import os
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from tools.solutions import (  # noqa: E402
    AI_REVIEW_FILE,
    META_FILE,
    pick_code_file,
    read_meta,
    sha256_text,
)
from tools.catalog import AI_META_PREFIX, solutions_root  # noqa: E402

PROMPT = """请作为资深算法面试官，对以下 LeetCode AC 代码进行精炼分析（用中文 Markdown 输出）：
1. **时间复杂度**：给出 Big-O 及一句话推导；
2. **空间复杂度**：给出 Big-O（区分额外辅助空间与输出空间）；
3. **最优性判断**：是否已达理论最优？若非最优请指出更优解思路；
4. **工程与常数项体检**：检查引用传参(&)防深拷贝、容器选型、整数溢出或极端边界；
5. **30秒面试口述话术**：提炼核心不变量与复杂度结论。

文件路径: {path}
```
{code}
```"""


def sha_of(code: str) -> str:
    return sha256_text(code)[:16]


def existing_sha(review_path: Path) -> str | None:
    if not review_path.exists():
        return None
    try:
        first = review_path.read_text(encoding="utf-8").splitlines()[:3]
    except Exception:
        return None
    for line in first:
        if line.startswith(AI_META_PREFIX):
            body = line[len(AI_META_PREFIX):]
            for part in body.split():
                if part.startswith("source-sha256:"):
                    return part.split(":", 1)[1].strip()
    return None


def http_detail(exc) -> str:
    try:
        body = exc.read().decode("utf-8", "replace")[:400].replace("\n", " ")
    except Exception:
        body = ""
    return f"{exc} body={body!r}"


def call_llm(prompt: str, env: dict) -> str:
    gemini_key = env.get("GEMINI_API_KEY", "").strip()
    openai_key = env.get("OPENAI_API_KEY", "").strip()
    deepseek_key = env.get("DEEPSEEK_API_KEY", "").strip()
    glm_key = env.get("GLM_API_KEY", "").strip()

    if gemini_key:
        model = env.get("GEMINI_MODEL", "").strip() or "gemini-3.5-flash-lite"
        body = json.dumps({"contents": [{"parts": [{"text": prompt}]}]}).encode()
        req = urllib.request.Request(
            f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
            data=body,
            headers={"Content-Type": "application/json", "x-goog-api-key": gemini_key},
        )
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = json.loads(resp.read().decode())
        return data["candidates"][0]["content"]["parts"][0]["text"]

    if glm_key:
        model = env.get("GLM_MODEL", "").strip() or "glm-5.3-flashx"
        urls = [u for u in [env.get("GLM_BASE_URL", "").strip()] if u] + [
            "https://open.bigmodel.cn/api/paas/v4/chat/completions",
            "https://api.z.ai/api/paas/v4/chat/completions",
        ]
        payload = json.dumps(
            {"model": model, "messages": [{"role": "user", "content": prompt}], "temperature": 0.2}
        ).encode()
        last = "unknown"
        for url in dict.fromkeys(urls):
            req = urllib.request.Request(
                url, data=payload,
                headers={"Content-Type": "application/json", "Authorization": f"Bearer {glm_key}"},
            )
            try:
                with urllib.request.urlopen(req, timeout=60) as resp:
                    return json.loads(resp.read().decode())["choices"][0]["message"]["content"]
            except Exception as exc:  # noqa: BLE001
                last = http_detail(exc)
        raise RuntimeError(f"all GLM endpoints failed: {last}")

    if deepseek_key or openai_key:
        is_ds = bool(deepseek_key)
        url = "https://api.deepseek.com/chat/completions" if is_ds else "https://api.openai.com/v1/chat/completions"
        key = deepseek_key or openai_key
        model = "deepseek-chat" if is_ds else "gpt-4o-mini"
        payload = json.dumps(
            {"model": model, "messages": [{"role": "user", "content": prompt}], "temperature": 0.2}
        ).encode()
        req = urllib.request.Request(
            url, data=payload,
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
        )
        with urllib.request.urlopen(req, timeout=60) as resp:
            return json.loads(resp.read().decode())["choices"][0]["message"]["content"]

    return ""


def main() -> int:
    env_keys = ("GEMINI_API_KEY", "OPENAI_API_KEY", "DEEPSEEK_API_KEY", "GLM_API_KEY")
    has_key = any(os.environ.get(k, "").strip() for k in env_keys)

    root = solutions_root()
    if not root.is_dir():
        print("no solutions directory, nothing to review")
        return 0

    targets = []
    for dpath in sorted(p for p in root.iterdir() if p.is_dir()):
        rounds = read_meta(dpath)
        if not rounds:
            continue
        picked = pick_code_file(dpath, rounds[-1].get("lang"))
        if not picked:
            continue
        code_file = dpath / picked
        try:
            code = code_file.read_text(encoding="utf-8")
        except Exception:
            continue
        cur = sha_of(code)
        prev = existing_sha(dpath / AI_REVIEW_FILE)
        if prev == cur:
            print(f"skip (unchanged): {dpath.name}")
            continue
        targets.append((dpath, code_file, code, cur))

    print(f"AI review targets: {', '.join(t[0].name for t in targets) if targets else '(none)'}")
    if not targets:
        return 0

    if not has_key:
        print(
            "::warning::AI review skipped (no provider key) - indexes will still be rebuilt. "
            "Add a repo Secret named one of: GEMINI_API_KEY / OPENAI_API_KEY / DEEPSEEK_API_KEY / GLM_API_KEY"
        )
        return 0

    written, failed = [], []
    for dpath, code_file, code, cur in targets:
        try:
            review = call_llm(PROMPT.format(path=code_file.as_posix(), code=code), os.environ).strip()
        except Exception as exc:  # noqa: BLE001
            failed.append(f"{code_file.as_posix()}: {exc}")
            print(f"LLM review failed for {code_file}: {exc}")
            continue
        if not review:
            continue
        out = dpath / AI_REVIEW_FILE
        out.write_text(f"{AI_META_PREFIX} source-sha256:{cur} -->\n{review}\n", encoding="utf-8")
        written.append(out.as_posix())
        print(f"reviewed: {out}")

    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as fh:
            fh.write("## 🤖 AI Review\n\n")
            fh.write(f"- Targets: **{len(targets)}** | Written: **{len(written)}** | Failed: **{len(failed)}**\n")
            for path in written:
                fh.write(f"- ✅ {path}\n")
            for fail in failed:
                fh.write(f"- ❌ {fail}\n")

    if failed:
        print("::error::AI review FAILED for: " + " | ".join(f.replace("\n", " ") for f in failed))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
