importScripts('nc150-catalog.js');

const WORKFLOW_YAML = "name: AI Review & Repository Index Sync\n\non:\n  push:\n    paths:\n      - 'solutions/**/solution.*'\n      - 'solutions/**/README.md'\n\npermissions:\n  contents: write\n\n# 一次 AC 会连续产生多个 push（feat -> telemetry -> ...），每个 push 都会触发本工作流。\n# 多个 runner 同时重建并回写同一批 .md 索引时，git pull --rebase 必然产生冲突，\n# 因此按分支串行排队，保证同一时刻只有一个 runner 在改写索引文件。\nconcurrency:\n  group: lc-index-sync-${{ github.ref }}\n  cancel-in-progress: false\n\njobs:\n  review-and-index:\n    if: github.actor != 'github-actions[bot]'\n    runs-on: ubuntu-latest\n    env:\n      GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}\n      GEMINI_MODEL: ${{ vars.GEMINI_MODEL != '' && vars.GEMINI_MODEL || 'gemini-3.5-flash-lite' }}\n      OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}\n      DEEPSEEK_API_KEY: ${{ secrets.DEEPSEEK_API_KEY }}\n      GLM_API_KEY: ${{ secrets.GLM_API_KEY }}\n      GLM_MODEL: ${{ vars.GLM_MODEL != '' && vars.GLM_MODEL || 'glm-5.3-flashx' }}\n      GLM_BASE_URL: ${{ vars.GLM_BASE_URL }}\n      EVENT_BEFORE: ${{ github.event.before }}\n      EVENT_SHA: ${{ github.sha }}\n    steps:\n      - name: Checkout repository\n        uses: actions/checkout@v6\n        with:\n          # 完整历史：保证事件区间 diff（github.event.before..github.sha）与快进重置都可靠\n          fetch-depth: 0\n\n      # 排队等到前一个同步 run 结束后，先快进到远端最新 head 再重建索引，\n      # 避免基于过期快照生成 README / docs 造成互相覆盖。\n      - name: Fast-forward to latest remote head\n        run: |\n          git config user.name \"github-actions[bot]\"\n          git config user.email \"41898282+github-actions[bot]@users.noreply.github.com\"\n          git fetch origin \"${GITHUB_REF_NAME}\"\n          git reset --hard \"origin/${GITHUB_REF_NAME}\"\n\n      # 索引重建 + AI 评审脚本落盘，供提交步骤在 push 失败时的重试循环里反复执行\n      - name: Write sync script\n        run: |\n          cat > sync_indexes.py << 'PY'\n          import os, re, subprocess, json, urllib.request, urllib.error\n\n          # ------------------------------------------------------------------\n          # 1. NeetCode 150 & Blind 75 Metadata Catalog\n          #    单一来源: extension/nc150-catalog.js (与扩展共用, 保持课程顺序)。\n          #    条目结构: [qid, title, diff, topic, slug, is_b75(1/0)]\n          # ------------------------------------------------------------------\n          with open(\"extension/nc150-catalog.js\", \"r\", encoding=\"utf-8\") as _cat_fh:\n              _cat_text = _cat_fh.read()\n          _cat_body = _cat_text[_cat_text.index(\"self.LC_NC150_CATALOG\"):]\n          _catalog = json.loads(_cat_body.split(\"=\", 1)[1].strip().rstrip(\";\"))\n          NC150 = {row[0]: (row[1], row[2], row[3], row[4], row[5]) for row in _catalog}\n          SLUG_TO_ID = {v[3]: k for k, v in NC150.items()}\n\n          # ------------------------------------------------------------------\n          # 2. Optional AI Complexity Review for Newly Pushed Solution Files\n          # ------------------------------------------------------------------\n          before = os.environ.get(\"EVENT_BEFORE\", \"\").strip()\n          event_sha = os.environ.get(\"EVENT_SHA\", \"\").strip()\n          try:\n              if before and event_sha and len(before) == 40 and before.strip(\"0\"):\n                  changed = subprocess.check_output(\n                      [\"git\", \"diff\", \"--name-only\", before, event_sha]\n                  ).decode(\"utf-8\", \"replace\").splitlines()\n              else:\n                  changed = subprocess.check_output(\n                      [\"git\", \"diff\", \"--name-only\", \"HEAD~1\", \"HEAD\"]\n                  ).decode(\"utf-8\", \"replace\").splitlines()\n          except Exception as diff_exc:\n              print(f\"changed-files diff failed ({diff_exc}), fallback to empty\")\n              changed = []\n\n          sol_files = []\n          seen = set()\n          for f in changed:\n              f = f.strip()\n              if f.startswith(\"solutions/\") and \"/solution.\" in f and os.path.exists(f) and f not in seen:\n                  sol_files.append(f)\n                  seen.add(f)\n\n          # 兜底补齐：任何缺少 AI 评审块的 solution 目录都补一次评审。\n          # 覆盖两类场景：run 排队/快进后丢失了前序评审；后续 telemetry push 覆盖了已生成的评审块。\n          if os.path.isdir(\"solutions\"):\n              for dname in sorted(os.listdir(\"solutions\")):\n                  dpath = os.path.join(\"solutions\", dname)\n                  if not os.path.isdir(dpath):\n                      continue\n                  cand = None\n                  for fn in sorted(os.listdir(dpath)):\n                      if fn.startswith(\"solution.\"):\n                          cand = os.path.join(dpath, fn)\n                          break\n                  if not cand or cand in seen:\n                      continue\n                  rm_path = os.path.join(dpath, \"README.md\")\n                  has_block = False\n                  if os.path.exists(rm_path):\n                      try:\n                          with open(rm_path, \"r\", encoding=\"utf-8\") as f:\n                              rm_txt = f.read()\n                          has_block = \"<!-- AI-REVIEW-START -->\" in rm_txt and \"<!-- AI-REVIEW-END -->\" in rm_txt\n                      except Exception:\n                          has_block = False\n                  if not has_block:\n                      sol_files.append(cand)\n                      seen.add(cand)\n          gemini_key = os.environ.get(\"GEMINI_API_KEY\", \"\").strip()\n          gemini_model = os.environ.get(\"GEMINI_MODEL\", \"\").strip() or \"gemini-3.5-flash-lite\"\n          openai_key = os.environ.get(\"OPENAI_API_KEY\", \"\").strip()\n          deepseek_key = os.environ.get(\"DEEPSEEK_API_KEY\", \"\").strip()\n          glm_key = os.environ.get(\"GLM_API_KEY\", \"\").strip()\n          glm_model = os.environ.get(\"GLM_MODEL\", \"\").strip() or \"glm-5.3-flashx\"\n          glm_base_url = os.environ.get(\"GLM_BASE_URL\", \"\").strip()\n\n          # ---- 诊断输出：定位“为什么没有 AI review” ----\n          print(f\"event diff range: {(before or '(empty)')} .. {(event_sha or '(empty)')}, changed files: {len(changed)}\")\n          for f in changed:\n              print(f\"  changed: {f}\")\n          print(f\"AI review targets: {', '.join(sol_files) if sol_files else '(none)'}\")\n          print(\n              \"AI provider keys detected (present/length): \"\n              f\"GEMINI={bool(gemini_key)}/{len(gemini_key)} OPENAI={bool(openai_key)}/{len(openai_key)} \"\n              f\"DEEPSEEK={bool(deepseek_key)}/{len(deepseek_key)} GLM={bool(glm_key)}/{len(glm_key)} glm_model={glm_model!r}\"\n          )\n          if sol_files and not (gemini_key or openai_key or deepseek_key or glm_key):\n              print(\n                  \"::error::AI review skipped - no provider API key visible to the workflow. \"\n                  \"Add a repo-level secret (Settings > Secrets and variables > Actions > Secrets, NOT Variables, \"\n                  \"NOT an environment-scoped secret) named exactly one of: \"\n                  \"GEMINI_API_KEY / OPENAI_API_KEY / DEEPSEEK_API_KEY / GLM_API_KEY.\"\n              )\n\n          def http_error_detail(exc):\n              try:\n                  body = exc.read().decode(\"utf-8\", \"replace\")[:400]\n                  body = body.replace(\"\\n\", \" \")\n              except Exception:\n                  body = \"\"\n              return f\"{exc} body={body!r}\"\n\n          def call_llm(prompt_text):\n              if gemini_key:\n                  url = f\"https://generativelanguage.googleapis.com/v1beta/models/{gemini_model}:generateContent?key={gemini_key}\"\n                  body = json.dumps({\"contents\": [{\"parts\": [{\"text\": prompt_text}]}]}).encode(\"utf-8\")\n                  req = urllib.request.Request(url, data=body, headers={\"Content-Type\": \"application/json\"})\n                  try:\n                      with urllib.request.urlopen(req, timeout=45) as resp:\n                          data = json.loads(resp.read().decode(\"utf-8\"))\n                          return data[\"candidates\"][0][\"content\"][\"parts\"][0][\"text\"]\n                  except Exception as exc:\n                      print(f\"Gemini call failed (model={gemini_model}): {http_error_detail(exc)}\")\n                      if \"404\" in str(exc) or \"Not Found\" in str(exc):\n                          print(\"::error::Gemini model '\" + gemini_model + \"' not found. \"\n                                \"Set repo VARIABLE GEMINI_MODEL (Settings > Secrets and variables > Actions > Variables) \"\n                                \"to a valid ID from the list below.\")\n                          try:\n                              list_req = urllib.request.Request(f\"https://generativelanguage.googleapis.com/v1beta/models?key={gemini_key}\")\n                              with urllib.request.urlopen(list_req, timeout=30) as lresp:\n                                  ldata = json.loads(lresp.read().decode(\"utf-8\"))\n                              usable = [m.get(\"name\", \"?\") for m in ldata.get(\"models\", []) if \"generateContent\" in (m.get(\"supportedGenerationMethods\") or [])]\n                              print(\"Gemini models supporting generateContent: \" + \", \".join(usable))\n                          except Exception as list_exc:\n                              print(f\"Could not list Gemini models: {http_error_detail(list_exc)}\")\n                      raise\n              elif glm_key:\n                  glm_headers = {\n                      \"Content-Type\": \"application/json\",\n                      \"Authorization\": f\"Bearer {glm_key}\"\n                  }\n                  glm_url_candidates = ([glm_base_url] if glm_base_url else []) + [\n                      \"https://open.bigmodel.cn/api/paas/v4/chat/completions\",\n                      \"https://open.bigmodel.cn/api/coding/paas/v4/chat/completions\",\n                      \"https://api.z.ai/api/paas/v4/chat/completions\",\n                      \"https://api.z.ai/api/coding/paas/v4/chat/completions\"\n                  ]\n                  glm_url_candidates = list(dict.fromkeys(glm_url_candidates))\n                  for glm_url in glm_url_candidates:\n                      try:\n                          body = json.dumps({\n                              \"model\": glm_model,\n                              \"messages\": [{\"role\": \"user\", \"content\": prompt_text}],\n                              \"temperature\": 0.2\n                          }).encode(\"utf-8\")\n                          req = urllib.request.Request(glm_url, data=body, headers=glm_headers)\n                          with urllib.request.urlopen(req, timeout=45) as resp:\n                              data = json.loads(resp.read().decode(\"utf-8\"))\n                              print(f\"GLM call succeeded via {glm_url}\")\n                              return data[\"choices\"][0][\"message\"][\"content\"]\n                      except Exception as glm_exc:\n                          print(f\"GLM endpoint failed ({glm_url}): {http_error_detail(glm_exc)}\")\n                  raise RuntimeError(\"all GLM endpoints failed (standard paas + coding paas)\")\n              elif deepseek_key or openai_key:\n                  is_ds = bool(deepseek_key)\n                  url = \"https://api.deepseek.com/chat/completions\" if is_ds else \"https://api.openai.com/v1/chat/completions\"\n                  key = deepseek_key if is_ds else openai_key\n                  model = \"deepseek-chat\" if is_ds else \"gpt-4o-mini\"\n                  body = json.dumps({\n                      \"model\": model,\n                      \"messages\": [{\"role\": \"user\", \"content\": prompt_text}],\n                      \"temperature\": 0.2\n                  }).encode(\"utf-8\")\n                  req = urllib.request.Request(url, data=body, headers={\n                      \"Content-Type\": \"application/json\",\n                      \"Authorization\": f\"Bearer {key}\"\n                  })\n                  try:\n                      with urllib.request.urlopen(req, timeout=45) as resp:\n                          data = json.loads(resp.read().decode(\"utf-8\"))\n                          return data[\"choices\"][0][\"message\"][\"content\"]\n                  except Exception as exc:\n                      print(f\"{'DeepSeek' if is_ds else 'OpenAI'} call failed: {http_error_detail(exc)}\")\n                      raise\n              return None\n\n          review_failures = []\n          review_written = []\n          for sol_path in sol_files:\n              if not (gemini_key or openai_key or deepseek_key or glm_key):\n                  break\n              folder = os.path.dirname(sol_path)\n              readme_path = os.path.join(folder, \"README.md\")\n              with open(sol_path, \"r\", encoding=\"utf-8\") as f:\n                  code = f.read()\n\n              prompt = f\"\"\"请作为资深算法面试官，对以下 LeetCode AC 代码进行精炼分析（用中文 Markdown 输出，控制在 300 字以内）：\n          1. **时间复杂度**：给出 Big-O 及一句话推导；\n          2. **空间复杂度**：给出 Big-O（区分额外辅助空间与输出空间）；\n          3. **最优性判断**：是否已达理论最优？若非最优请指出更优解思路；\n          4. **工程与常数项体检**：检查引用传参(&)防深拷贝、容器选型、整数溢出或极端边界；\n          5. **30秒面试口述话术**：提炼核心不变量与复杂度结论。\n\n          文件路径: {sol_path}\n          ```\n          {code}\n          ```\"\"\"\n              try:\n                  review = call_llm(prompt)\n              except Exception as exc:\n                  review = None\n                  review_failures.append(f\"{sol_path}: {exc}\")\n                  print(f\"LLM review failed for {sol_path}: {exc}\")\n              if review:\n                  marker = \"<!-- AI-REVIEW-START -->\"\n                  end_marker = \"<!-- AI-REVIEW-END -->\"\n                  block = f\"{marker}\\n## 🤖 AI 复杂度与工程评审\\n\\n{review.strip()}\\n{end_marker}\"\n                  existing = \"\"\n                  if os.path.exists(readme_path):\n                      with open(readme_path, \"r\", encoding=\"utf-8\") as f:\n                          existing = f.read()\n                  if marker in existing and end_marker in existing:\n                      updated = existing.split(marker)[0] + block + existing.split(end_marker)[1]\n                  else:\n                      updated = existing.rstrip() + \"\\n\\n\" + block + \"\\n\"\n                  with open(readme_path, \"w\", encoding=\"utf-8\") as f:\n                      f.write(updated)\n                  review_written.append(sol_path)\n\n          if review_failures:\n              print(\n                  \"::error::AI review FAILED for \"\n                  + str(len(review_failures))\n                  + \" file(s): \"\n                  + \" | \".join(fail.replace(\"\\n\", \" \") for fail in review_failures)\n              )\n\n          # ------------------------------------------------------------------\n          # 3. Scan All solutions/* Folders & Generate Master README + Views\n          # ------------------------------------------------------------------\n          solved = {}\n          if os.path.isdir(\"solutions\"):\n              for dname in sorted(os.listdir(\"solutions\")):\n                  dpath = os.path.join(\"solutions\", dname)\n                  if not os.path.isdir(dpath):\n                      continue\n                  m = re.match(r\"^(\\d+)-(.+)$\", dname)\n                  if m:\n                      qid = int(m.group(1))\n                      slug = m.group(2)\n                  else:\n                      slug = dname\n                      qid = SLUG_TO_ID.get(slug, 0)\n\n                  sol_file = None\n                  for fn in sorted(os.listdir(dpath)):\n                      if fn.startswith(\"solution.\"):\n                          sol_file = fn\n                          break\n\n                  meta = NC150.get(qid)\n                  title = meta[0] if meta else slug.replace(\"-\", \" \").title()\n                  diff = meta[1] if meta else \"-\"\n                  topic = meta[2] if meta else \"Extra / Company\"\n                  is_b75 = meta[4] if meta else False\n                  is_nc150 = qid in NC150\n\n                  date_str, hint_str, rt_str, mem_str, mins_str = \"-\", \"-\", \"-\", \"-\", \"-\"\n                  rm_path = os.path.join(dpath, \"README.md\")\n                  if os.path.exists(rm_path):\n                      with open(rm_path, \"r\", encoding=\"utf-8\") as f:\n                          rm_txt = f.read()\n                      m_title = re.search(r\"^#\\s*\\[(?:\\d+\\.\\s*)?([^\\]]+)\\]\", rm_txt, re.M)\n                      if m_title and not meta:\n                          title = m_title.group(1).strip()\n                      m_hint = re.search(r\"\\*\\*独立程度\\*\\*:\\s*(.+)\", rm_txt)\n                      if m_hint:\n                          hint_str = m_hint.group(1).strip()\n                      m_perf = re.search(r\"运行用时\\s*\\*\\*([^*]+)\\*\\*\\s*\\|\\s*内存消耗\\s*\\*\\*([^*]+)\\*\\*\", rm_txt)\n                      if m_perf:\n                          rt_str, mem_str = m_perf.group(1).strip(), m_perf.group(2).strip()\n                      m_mins = re.search(r\"\\*\\*本轮净耗时\\*\\*:\\s*\\*\\*([^*]+)\\*\\*\", rm_txt)\n                      if m_mins:\n                          mins_str = m_mins.group(1).strip()\n                      tbl_rows = re.findall(r\"^\\|\\s*第\\d+刷\\s*\\|\\s*([^|]+)\\|\", rm_txt, re.M)\n                      if tbl_rows:\n                          date_str = tbl_rows[-1].strip()\n\n                  key = qid if qid > 0 else (100000 + len(solved))\n                  solved[key] = {\n                      \"qid\": qid,\n                      \"slug\": slug,\n                      \"folder\": f\"solutions/{dname}\",\n                      \"sol_file\": sol_file,\n                      \"title\": title,\n                      \"diff\": diff,\n                      \"topic\": topic,\n                      \"is_b75\": is_b75,\n                      \"is_nc150\": is_nc150,\n                      \"date\": date_str,\n                      \"hint\": hint_str,\n                      \"rt\": rt_str,\n                      \"mem\": mem_str,\n                      \"mins\": mins_str,\n                  }\n\n          os.makedirs(\"docs\", exist_ok=True)\n          b75_total = sum(1 for v in NC150.values() if v[4])\n          b75_done = sum(1 for k, v in solved.items() if v[\"is_b75\"])\n          nc_done = sum(1 for k, v in solved.items() if v[\"is_nc150\"])\n          total_done = len(solved)\n\n          # Topic order\n          topic_order = [\n              \"Arrays & Hashing\", \"Two Pointers\", \"Sliding Window\", \"Stack\",\n              \"Binary Search\", \"Linked List\", \"Trees\", \"Tries\",\n              \"Heap / Priority Queue\", \"Backtracking\", \"Graphs\", \"Advanced Graphs\",\n              \"1-D DP\", \"2-D DP\", \"Greedy\", \"Intervals\",\n              \"Math & Geometry\", \"Bit Manipulation\"\n          ]\n\n          # Build docs/by-topic.md\n          topic_lines = [\n              \"# 📚 按题型分类刷题索引 (NeetCode 150 & 扩展题库)\",\n              \"\",\n              f\"- **总计已 AC**: **{total_done}** 题 | **NeetCode 150**: **{nc_done}/150** | **Blind 75**: **{b75_done}/{b75_total}**\",\n              \"- **返回仓库首页**: [README.md](../README.md) | **Blind 75 专属清单**: [blind-75.md](./blind-75.md)\",\n              \"\"\n          ]\n\n          for tp in topic_order:\n              tp_ids = [qid for qid, meta in NC150.items() if meta[2] == tp]\n              tp_done = sum(1 for qid in tp_ids if qid in solved)\n              topic_lines.append(f\"## {tp} ({tp_done}/{len(tp_ids)})\")\n              topic_lines.append(\"\")\n              topic_lines.append(\"| 状态 | 题号 | 题目名称 | 难度 | 题单标签 | 独立程度 | AC 性能 | 源码与解析 |\")\n              topic_lines.append(\"| :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: |\")\n              for qid in tp_ids:\n                  t_name, t_diff, _, t_slug, t_b75 = NC150[qid]\n                  list_badge = \"`Blind 75` `NC 150`\" if t_b75 else \"`NC 150`\"\n                  if qid in solved:\n                      s = solved[qid]\n                      code_link = f\"[Code](../{s['folder']}/{s['sol_file']}) · [详情](../{s['folder']}/README.md)\" if s[\"sol_file\"] else f\"[详情](../{s['folder']}/README.md)\"\n                      topic_lines.append(f\"| ✅ | {qid} | [{t_name}](https://leetcode.com/problems/{t_slug}/) | {t_diff} | {list_badge} | {s['hint']} | {s['rt']} | {code_link} |\")\n                  else:\n                      topic_lines.append(f\"| ⬜ | {qid} | [{t_name}](https://leetcode.com/problems/{t_slug}/) | {t_diff} | {list_badge} | — | — | — |\")\n              topic_lines.append(\"\")\n\n          extra_items = [v for v in solved.values() if not v[\"is_nc150\"]]\n          if extra_items:\n              topic_lines.append(f\"## Extra / Company High-Frequency ({len(extra_items)})\")\n              topic_lines.append(\"\")\n              topic_lines.append(\"| 状态 | 题号 | 题目名称 | 独立程度 | AC 性能 | 源码与解析 |\")\n              topic_lines.append(\"| :---: | :---: | :--- | :---: | :---: | :---: |\")\n              for s in extra_items:\n                  qid_disp = s[\"qid\"] if s[\"qid\"] > 0 else \"—\"\n                  code_link = f\"[Code](../{s['folder']}/{s['sol_file']}) · [详情](../{s['folder']}/README.md)\" if s[\"sol_file\"] else f\"[详情](../{s['folder']}/README.md)\"\n                  topic_lines.append(f\"| ✅ | {qid_disp} | [{s['title']}](https://leetcode.com/problems/{s['slug']}/) | {s['hint']} | {s['rt']} | {code_link} |\")\n              topic_lines.append(\"\")\n\n          with open(\"docs/by-topic.md\", \"w\", encoding=\"utf-8\") as f:\n              f.write(\"\\n\".join(topic_lines))\n\n          # Build docs/blind-75.md\n          b75_lines = [\n              \"# 🎯 Blind 75 核心通关进度清单\",\n              \"\",\n              f\"- **当前进度**: **{b75_done} / {b75_total}** ({round(b75_done * 100 / b75_total, 1)}%)\",\n              \"- **返回仓库首页**: [README.md](../README.md) | **按 18 大题型分类**: [by-topic.md](./by-topic.md)\",\n              \"\",\n              \"| 状态 | 题号 | 题目名称 | 所属题型 | 难度 | 独立程度 | 净耗时 | AC 性能 | 源码与解析 |\",\n              \"| :---: | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: |\"\n          ]\n          for qid, meta in NC150.items():\n              if not meta[4]:\n                  continue\n              t_name, t_diff, t_topic, t_slug, _ = meta\n              if qid in solved:\n                  s = solved[qid]\n                  code_link = f\"[Code](../{s['folder']}/{s['sol_file']}) · [详情](../{s['folder']}/README.md)\" if s[\"sol_file\"] else f\"[详情](../{s['folder']}/README.md)\"\n                  b75_lines.append(f\"| ✅ | {qid} | [{t_name}](https://leetcode.com/problems/{t_slug}/) | {t_topic} | {t_diff} | {s['hint']} | {s['mins']} | {s['rt']} | {code_link} |\")\n              else:\n                  b75_lines.append(f\"| ⬜ | {qid} | [{t_name}](https://leetcode.com/problems/{t_slug}/) | {t_topic} | {t_diff} | — | — | — | — |\")\n\n          with open(\"docs/blind-75.md\", \"w\", encoding=\"utf-8\") as f:\n              f.write(\"\\n\".join(b75_lines) + \"\\n\")\n\n          # Build Root README.md\n          root_lines = [\n              \"# 🚀 LeetCode Solutions & Telemetry Archive\",\n              \"\",\n              \"> 由 **LC Auto Tracker** 全自动同步归档：每次 AC 自动推送源码、判题性能 Beats、报错轨迹与 AI 复杂度评审。\",\n              \"\",\n              \"## 📊 刷题总进度看板\",\n              \"\",\n              \"| 题单维度 | 已完成 | 总题数 | 完成率 | 快捷导航 |\",\n              \"| :--- | :---: | :---: | :---: | :--- |\",\n              f\"| **Blind 75 核心题单** | **{b75_done}** | {b75_total} | **{round(b75_done * 100 / b75_total, 1)}%** | [查看 Blind 75 专属清单 →](docs/blind-75.md) |\",\n              f\"| **NeetCode 150 完整题单** | **{nc_done}** | 150 | **{round(nc_done * 100 / 150, 1)}%** | [按 18 大题型分类浏览 →](docs/by-topic.md) |\",\n              f\"| **全仓库累计 AC 题目** | **{total_done}** | — | — | 包含题单外每日一题 / 公司高频题 |\",\n              \"\",\n              \"## 🧩 各题型完成度速览\",\n              \"\",\n              \"| 所属题型 (Pattern) | 进度 | 完成率 | 所属题型 (Pattern) | 进度 | 完成率 |\",\n              \"| :--- | :---: | :---: | :--- | :---: | :---: |\"\n          ]\n\n          for idx in range(0, len(topic_order), 2):\n              tp1 = topic_order[idx]\n              ids1 = [q for q, m in NC150.items() if m[2] == tp1]\n              d1 = sum(1 for q in ids1 if q in solved)\n              p1 = f\"{int(d1 * 100 / len(ids1) + 0.5)}%\"\n\n              if idx + 1 < len(topic_order):\n                  tp2 = topic_order[idx + 1]\n                  ids2 = [q for q, m in NC150.items() if m[2] == tp2]\n                  d2 = sum(1 for q in ids2 if q in solved)\n                  p2 = f\"{int(d2 * 100 / len(ids2) + 0.5)}%\"\n                  root_lines.append(f\"| [{tp1}](docs/by-topic.md) | {d1}/{len(ids1)} | {p1} | [{tp2}](docs/by-topic.md) | {d2}/{len(ids2)} | {p2} |\")\n              else:\n                  root_lines.append(f\"| [{tp1}](docs/by-topic.md) | {d1}/{len(ids1)} | {p1} | — | — | — |\")\n\n          root_lines.extend([\n              \"\",\n              \"## 🗂️ 已通过题目总目录（按题号排序）\",\n              \"\",\n              \"| 题号 | 题目名称 | 所属题型 | 题单 | 独立程度 | 最近日期 | AC 性能 (用时 / 内存) | 代码与评审 |\",\n              \"| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: |\"\n          ])\n\n          for k in sorted(solved.keys()):\n              s = solved[k]\n              qid_disp = s[\"qid\"] if s[\"qid\"] > 0 else \"—\"\n              badges = []\n              if s[\"is_b75\"]:\n                  badges.append(\"`B75`\")\n              if s[\"is_nc150\"]:\n                  badges.append(\"`NC150`\")\n              badge_str = \" \".join(badges) if badges else \"`Extra`\"\n              perf = f\"{s['rt']} / {s['mem']}\" if s[\"rt\"] != \"-\" else \"-\"\n              links = f\"[Code]({s['folder']}/{s['sol_file']}) · [README]({s['folder']}/README.md)\" if s[\"sol_file\"] else f\"[README]({s['folder']}/README.md)\"\n              root_lines.append(f\"| {qid_disp} | [{s['title']}](https://leetcode.com/problems/{s['slug']}/) | {s['topic']} | {badge_str} | {s['hint']} | {s['date']} | {perf} | {links} |\")\n\n          with open(\"README.md\", \"w\", encoding=\"utf-8\") as f:\n              f.write(\"\\n\".join(root_lines) + \"\\n\")\n\n          summary_path = os.environ.get(\"GITHUB_STEP_SUMMARY\")\n          if summary_path:\n              with open(summary_path, \"a\", encoding=\"utf-8\") as sf:\n                  sf.write(\"## 🤖 AI Review Sync Report\\n\\n\")\n                  sf.write(f\"- Targets: **{len(sol_files)}** | Written: **{len(review_written)}** | Failed: **{len(review_failures)}**\\n\")\n                  gemini_disp = f\" (model: {gemini_model})\" if gemini_key else \"\"\n                  sf.write(\n                      f\"- Keys detected: GEMINI={bool(gemini_key)}{gemini_disp} OPENAI={bool(openai_key)} \"\n                      f\"DEEPSEEK={bool(deepseek_key)} GLM={bool(glm_key)} (model: {glm_model})\\n\"\n                  )\n                  if review_written:\n                      sf.write(\"- ✅ Reviewed: \" + \", \".join(review_written) + \"\\n\")\n                  if review_failures:\n                      sf.write(\"- ❌ Failed:\\n\")\n                      for fail in review_failures:\n                          sf.write(\"  - \" + fail.replace(\"\\n\", \" \") + \"\\n\")\n                  if sol_files and not review_written and not review_failures and not (gemini_key or openai_key or deepseek_key or glm_key):\n                      sf.write(\n                          \"- ⚠️ No provider key detected, review skipped. Check repo-level \"\n                          \"Secrets (GEMINI_API_KEY / OPENAI_API_KEY / DEEPSEEK_API_KEY / GLM_API_KEY).\\n\"\n                      )\n          PY\n\n      - name: Commit & Push Indexes (with retry on race)\n        run: |\n          git config user.name \"github-actions[bot]\"\n          git config user.email \"41898282+github-actions[bot]@users.noreply.github.com\"\n          ok=0\n          for attempt in 1 2 3; do\n            echo \"::group::Rebuild indexes (attempt ${attempt})\"\n            python3 sync_indexes.py || { echo \"::error::index rebuild script failed\"; exit 1; }\n            echo \"::endgroup::\"\n\n            git add README.md docs solutions\n            if git diff --cached --quiet; then\n              echo \"No index changes detected (attempt ${attempt})\"\n            else\n              git commit -m \"docs(sync): update root README, topic indexes & AI review\"\n            fi\n\n            if git push origin \"HEAD:${GITHUB_REF_NAME}\"; then\n              echo \"✅ Push succeeded (attempt ${attempt})\"\n              ok=1\n              break\n            fi\n\n            # push 被拒（与其他 run / 本地推送产生竞态）：丢弃本地可重建的同步提交，\n            # 快进到远端最新 head 后重新生成索引再推，直到收敛。\n            echo \"⚠️ Push rejected (attempt ${attempt}) — resetting to remote head and retrying\"\n            git fetch origin \"${GITHUB_REF_NAME}\"\n            git reset --hard \"origin/${GITHUB_REF_NAME}\"\n          done\n\n          rm -f sync_indexes.py\n          if [ \"${ok}\" != \"1\" ]; then\n            echo \"::error::failed to push index sync after 3 attempts (persistent write contention)\"\n            exit 1\n          fi";

// NeetCode 150 & Blind 75 catalog — single source of truth (extension/nc150-catalog.js).
// NC150_CATALOG: ordered rows [qid, title, diff, topic, slug, isBlind75(1/0)]; iterate this when order matters.
// NC150_META: id -> [title, diff, topic, slug, isBlind75] lookup map (legacy shape kept).
const NC150_CATALOG = self.LC_NC150_CATALOG;
const NC150_META = {};
for (const item of NC150_CATALOG) {
  NC150_META[item[0]] = [item[1], item[2], item[3], item[4], item[5]];
}

const SETTINGS_KEY = 'lc_tracker_settings_v2';
const STORE_KEY = 'lc_tracker_v2_store';

const DEFAULT_SETTINGS = {
  ghEnabled: false,
  ghUpdateIndex: true,
  ghToken: '',
  ghOwner: '',
  ghRepo: 'lc-auto-tracker',
  ghBranch: 'main',
  ghDir: 'solutions',
  aiProvider: 'none',
  aiApiKey: '',
  aiModel: ''
};

const TOPIC_ORDER = [
  'Arrays & Hashing', 'Two Pointers', 'Sliding Window', 'Stack',
  'Binary Search', 'Linked List', 'Trees', 'Tries',
  'Heap / Priority Queue', 'Backtracking', 'Graphs', 'Advanced Graphs',
  '1-D DP', '2-D DP', 'Greedy', 'Intervals',
  'Math & Geometry', 'Bit Manipulation'
];

const SLUG_TO_QID = {};
for (const [idStr, arr] of Object.entries(NC150_META)) {
  SLUG_TO_QID[arr[3]] = Number(idStr);
}

const LANG_EXT_MAP = {
  cpp: 'cpp',
  'c++': 'cpp',
  c: 'c',
  python3: 'py',
  python: 'py',
  java: 'java',
  javascript: 'js',
  typescript: 'ts',
  golang: 'go',
  go: 'go',
  rust: 'rs',
  csharp: 'cs',
  kotlin: 'kt',
  swift: 'swift',
  ruby: 'rb',
  scala: 'scala'
};

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function encodeRepoPath(path) {
  return path.split('/').map((seg) => encodeURIComponent(seg)).join('/');
}

async function getSettings() {
  return new Promise((resolve) => {
    chrome.storage.local.get([SETTINGS_KEY], (res) => {
      resolve({ ...DEFAULT_SETTINGS, ...(res && res[SETTINGS_KEY] ? res[SETTINGS_KEY] : {}) });
    });
  });
}

async function getStoredRecords() {
  return new Promise((resolve) => {
    chrome.storage.local.get([STORE_KEY], (res) => {
      resolve((res && res[STORE_KEY]) || {});
    });
  });
}

async function upsertGitHubFile(settings, filePath, content, commitMessage) {
  const { ghToken, ghOwner, ghRepo, ghBranch } = settings;
  const branch = (ghBranch || 'main').trim();
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(ghOwner.trim())}/${encodeURIComponent(ghRepo.trim())}/contents/${encodeRepoPath(filePath)}`;
  const headers = {
    'Authorization': `Bearer ${ghToken.trim()}`,
    'Accept': 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28'
  };

  let existingSha = null;
  const getResp = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { method: 'GET', headers });
  if (getResp.ok) {
    const info = await getResp.json();
    existingSha = info.sha || null;
  } else if (getResp.status !== 404) {
    const errText = await getResp.text();
    throw new Error(`GitHub GET ${getResp.status}: ${errText.slice(0, 120)}`);
  }

  const bodyObj = {
    message: commitMessage,
    content: utf8ToBase64(content),
    branch
  };
  if (existingSha) bodyObj.sha = existingSha;

  const putResp = await fetch(apiUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify(bodyObj)
  });

  if (!putResp.ok) {
    const errText = await putResp.text();
    throw new Error(`GitHub PUT ${putResp.status}: ${errText.slice(0, 140)}`);
  }
  return await putResp.json();
}

function buildTelemetryReadme(payload) {
  const { slug, qid, title, roundNum, current, attempts } = payload;
  const displayTitle = qid ? `${qid}. ${title}` : title;
  const lcUrl = `https://leetcode.com/problems/${slug}/`;
  const allRounds = [];
  if (Array.isArray(attempts)) {
    attempts.forEach((a) => {
      if ((a.runs || 0) > 0 || (a.submits || 0) > 0 || (a.sec || 0) >= 15) allRounds.push(a);
    });
  }
  if (current) allRounds.push(current);

  const latest = current || allRounds[allRounds.length - 1] || {};
  const mins = Math.max(1, Math.round((latest.sec || 0) / 60));
  const traj = (latest.hist && latest.hist.length) ? latest.hist.join(' -> ') : 'AC';

  let rowsMd = '';
  allRounds.forEach((r, idx) => {
    const rMins = Math.max(1, Math.round((r.sec || 0) / 60));
    const rTraj = (r.hist && r.hist.length) ? r.hist.join('->') : '-';
    rowsMd += `| 第${idx + 1}刷 | ${r.date || '-'} | ${r.hint || '🧠 独立无提示'} | ${r.runs || 0} | ${r.ce || 0}/${r.re || 0}/${r.wa || 0} | ${r.submits || 0} | ${rMins} min | \`${rTraj}\` | ${r.rt || '-'} | ${r.mem || '-'} |\n`;
  });

  let aiSection = '';
  if (latest.aiAnalysis) {
    aiSection = `\n<!-- AI-REVIEW-START -->\n## 🤖 AI 复杂度与工程评审\n\n${latest.aiAnalysis.trim()}\n<!-- AI-REVIEW-END -->\n`;
  }

  return `# [${displayTitle}](${lcUrl})

## 📊 刷题遥测摘要（最新：第 ${roundNum || allRounds.length} 刷）

- **题目 Slug**: \`${slug}\`
- **独立程度**: ${latest.hint || '🧠 独立无提示'}
- **语言**: \`${latest.lang || 'cpp'}\`
- **AC 性能**: 运行用时 **${latest.rt || '-'}** | 内存消耗 **${latest.mem || '-'}**
- **本轮净耗时**: **${mins} 分钟**（自动过滤失焦与 60s 无操作空闲时间）
- **过程轨迹**: \`${traj}\`

## 🔄 多轮刷题历史记录

| 轮次 | 日期 | 独立程度 | 编译次数 | 报错 (CE/RE/WA) | 提交次数 | 净耗时 | 过程轨迹 | 运行用时 | 内存消耗 |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :---: | :---: |
${rowsMd}${aiSection}`;
}

function collectSolvedMap(storeObj, latestPayload) {
  const merged = { ...(storeObj || {}) };
  if (latestPayload && latestPayload.slug) {
    const prev = merged[latestPayload.slug] || {};
    merged[latestPayload.slug] = {
      qid: latestPayload.qid || prev.qid || '',
      title: latestPayload.title || prev.title || latestPayload.slug,
      attempts: Array.isArray(latestPayload.attempts) ? latestPayload.attempts : (prev.attempts || []),
      current: latestPayload.current || prev.current || {}
    };
  }

  const solvedById = {};
  const extraSolved = [];

  for (const [slug, entry] of Object.entries(merged)) {
    if (!slug || slug === 'default' || !entry) continue;
    const rounds = [];
    if (Array.isArray(entry.attempts)) rounds.push(...entry.attempts);
    if (entry.current) rounds.push(entry.current);

    const acRounds = rounds.filter((r) => r && (r.last === 'AC' || (Array.isArray(r.hist) && r.hist.includes('AC')) || Boolean(r.code)));
    if (!acRounds.length) continue;

    const latest = acRounds[acRounds.length - 1];
    const rawQid = entry.qid ? Number(String(entry.qid).replace(/\D/g, '')) : (SLUG_TO_QID[slug] || 0);
    const meta = rawQid && NC150_META[rawQid] ? NC150_META[rawQid] : null;
    const folderName = rawQid ? `${String(rawQid).padStart(4, '0')}-${slug}` : slug;
    const langKey = String(latest.lang || 'cpp').toLowerCase();
    const ext = LANG_EXT_MAP[langKey] || langKey || 'cpp';

    const item = {
      qid: rawQid,
      slug,
      folder: folderName,
      solFile: `solution.${ext}`,
      title: meta ? meta[0] : (entry.title || slug),
      diff: meta ? meta[1] : '-',
      topic: meta ? meta[2] : 'Extra / Company',
      isB75: Boolean(meta && meta[4] === 1),
      isNc150: Boolean(meta),
      roundsCount: acRounds.length,
      date: latest.date || '-',
      hint: latest.hint || '🧠 独立无提示',
      mins: Math.max(1, Math.round((latest.sec || 0) / 60)),
      rt: latest.rt || '-',
      mem: latest.mem || '-'
    };

    if (rawQid > 0 && !solvedById[rawQid]) {
      solvedById[rawQid] = item;
    } else {
      extraSolved.push(item);
    }
  }
  return { solvedById, extraSolved };
}

function buildRepoIndexes(storeObj, latestPayload, baseDir) {
  const dirPrefix = baseDir ? `${baseDir}/` : '';
  const { solvedById, extraSolved } = collectSolvedMap(storeObj, latestPayload);

  const allSolvedList = [
    ...Object.values(solvedById),
    ...extraSolved
  ].sort((a, b) => (a.qid || 999999) - (b.qid || 999999));

  const b75Total = NC150_CATALOG.filter((row) => row[5] === 1).length;
  const b75Done = Object.values(solvedById).filter((s) => s.isB75).length;
  const ncDone = Object.values(solvedById).filter((s) => s.isNc150).length;
  const totalDone = allSolvedList.length;

  const b75Pct = ((b75Done * 100) / b75Total).toFixed(1);
  const ncPct = ((ncDone * 100) / 150).toFixed(1);

  // 1. Root README.md
  const rootLines = [
    '# 🚀 LeetCode Solutions & Telemetry Archive',
    '',
    '> 由 **LC Auto Tracker** 全自动同步归档：每次 AC 自动推送源码、判题性能 Beats、报错轨迹与 AI 复杂度评审。',
    '',
    '## 📊 刷题总进度看板',
    '',
    '| 题单维度 | 已完成 | 总题数 | 完成率 | 快捷导航 |',
    '| :--- | :---: | :---: | :---: | :--- |',
    `| **Blind 75 核心题单** | **${b75Done}** | ${b75Total} | **${b75Pct}%** | [查看 Blind 75 专属清单 →](docs/blind-75.md) |`,
    `| **NeetCode 150 完整题单** | **${ncDone}** | 150 | **${ncPct}%** | [按 18 大题型分类浏览 →](docs/by-topic.md) |`,
    `| **全仓库累计 AC 题目** | **${totalDone}** | — | — | 包含题单外每日一题 / 公司高频题 |`,
    '',
    '## 🧩 各题型完成度速览',
    '',
    '| 所属题型 (Pattern) | 进度 | 完成率 | 所属题型 (Pattern) | 进度 | 完成率 |',
    '| :--- | :---: | :---: | :--- | :---: | :---: |'
  ];

  for (let i = 0; i < TOPIC_ORDER.length; i += 2) {
    const tp1 = TOPIC_ORDER[i];
    const ids1 = NC150_CATALOG.filter((row) => row[3] === tp1).map((row) => row[0]);
    const d1 = ids1.filter((id) => Boolean(solvedById[id])).length;
    const p1 = `${Math.round((d1 * 100) / ids1.length)}%`;

    if (i + 1 < TOPIC_ORDER.length) {
      const tp2 = TOPIC_ORDER[i + 1];
      const ids2 = NC150_CATALOG.filter((row) => row[3] === tp2).map((row) => row[0]);
      const d2 = ids2.filter((id) => Boolean(solvedById[id])).length;
      const p2 = `${Math.round((d2 * 100) / ids2.length)}%`;
      rootLines.push(`| [${tp1}](docs/by-topic.md) | ${d1}/${ids1.length} | ${p1} | [${tp2}](docs/by-topic.md) | ${d2}/${ids2.length} | ${p2} |`);
    } else {
      rootLines.push(`| [${tp1}](docs/by-topic.md) | ${d1}/${ids1.length} | ${p1} | — | — | — |`);
    }
  }

  rootLines.push(...[
    '',
    '## 🗂️ 已通过题目总目录（按题号排序）',
    '',
    '| 题号 | 题目名称 | 所属题型 | 题单 | 独立程度 | 最近日期 | AC 性能 (用时 / 内存) | 代码与评审 |',
    '| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: |'
  ]);

  for (const s of allSolvedList) {
    const qidDisp = s.qid > 0 ? String(s.qid) : '—';
    const badges = [];
    if (s.isB75) badges.push('`B75`');
    if (s.isNc150) badges.push('`NC150`');
    const badgeStr = badges.length ? badges.join(' ') : '`Extra`';
    const perf = s.rt !== '-' ? `${s.rt} / ${s.mem}` : '-';
    const fPath = `${dirPrefix}${s.folder}`;
    const links = `[Code](${fPath}/${s.solFile}) · [README](${fPath}/README.md)`;
    rootLines.push(`| ${qidDisp} | [${s.title}](https://leetcode.com/problems/${s.slug}/) | ${s.topic} | ${badgeStr} | ${s.hint} | ${s.date} | ${perf} | ${links} |`);
  }

  // 2. docs/by-topic.md
  const topicLines = [
    '# 📚 按题型分类刷题索引 (NeetCode 150 & 扩展题库)',
    '',
    `- **总计已 AC**: **${totalDone}** 题 | **NeetCode 150**: **${ncDone}/150** | **Blind 75**: **${b75Done}/${b75Total}**`,
    '- **返回仓库首页**: [README.md](../README.md) | **Blind 75 专属清单**: [blind-75.md](./blind-75.md)',
    ''
  ];

  for (const tp of TOPIC_ORDER) {
    const tpIds = NC150_CATALOG.filter((row) => row[3] === tp).map((row) => row[0]);
    const tpDone = tpIds.filter((id) => Boolean(solvedById[id])).length;
    topicLines.push(`## ${tp} (${tpDone}/${tpIds.length})`);
    topicLines.push('');
    topicLines.push('| 状态 | 题号 | 题目名称 | 难度 | 题单标签 | 独立程度 | AC 性能 | 源码与解析 |');
    topicLines.push('| :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: |');

    for (const qid of tpIds) {
      const [tName, tDiff, , tSlug, tB75] = NC150_META[qid];
      const listBadge = tB75 === 1 ? '`Blind 75` `NC 150`' : '`NC 150`';
      const s = solvedById[qid];
      if (s) {
        const fPath = `../${dirPrefix}${s.folder}`;
        const links = `[Code](${fPath}/${s.solFile}) · [详情](${fPath}/README.md)`;
        topicLines.push(`| ✅ | ${qid} | [${tName}](https://leetcode.com/problems/${tSlug}/) | ${tDiff} | ${listBadge} | ${s.hint} | ${s.rt} | ${links} |`);
      } else {
        topicLines.push(`| ⬜ | ${qid} | [${tName}](https://leetcode.com/problems/${tSlug}/) | ${tDiff} | ${listBadge} | — | — | — |`);
      }
    }
    topicLines.push('');
  }

  const extras = allSolvedList.filter((s) => !s.isNc150);
  if (extras.length) {
    topicLines.push(`## Extra / Company High-Frequency (${extras.length})`);
    topicLines.push('');
    topicLines.push('| 状态 | 题号 | 题目名称 | 独立程度 | AC 性能 | 源码与解析 |');
    topicLines.push('| :---: | :---: | :--- | :---: | :---: | :---: |');
    for (const s of extras) {
      const qidDisp = s.qid > 0 ? String(s.qid) : '—';
      const fPath = `../${dirPrefix}${s.folder}`;
      const links = `[Code](${fPath}/${s.solFile}) · [详情](${fPath}/README.md)`;
      topicLines.push(`| ✅ | ${qidDisp} | [${s.title}](https://leetcode.com/problems/${s.slug}/) | ${s.hint} | ${s.rt} | ${links} |`);
    }
    topicLines.push('');
  }

  // 3. docs/blind-75.md
  const b75Lines = [
    '# 🎯 Blind 75 核心通关进度清单',
    '',
    `- **当前进度**: **${b75Done} / ${b75Total}** (${b75Pct}%)`,
    '- **返回仓库首页**: [README.md](../README.md) | **按 18 大题型分类**: [by-topic.md](./by-topic.md)',
    '',
    '| 状态 | 题号 | 题目名称 | 所属题型 | 难度 | 独立程度 | 净耗时 | AC 性能 | 源码与解析 |',
    '| :---: | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: |'
  ];

  for (const row of NC150_CATALOG) {
    if (row[5] !== 1) continue;
    const qid = row[0];
    const tName = row[1];
    const tDiff = row[2];
    const tTopic = row[3];
    const tSlug = row[4];
    const s = solvedById[qid];
    if (s) {
      const fPath = `../${dirPrefix}${s.folder}`;
      const links = `[Code](${fPath}/${s.solFile}) · [详情](${fPath}/README.md)`;
      b75Lines.push(`| ✅ | ${qid} | [${tName}](https://leetcode.com/problems/${tSlug}/) | ${tTopic} | ${tDiff} | ${s.hint} | ${s.mins} 分钟 | ${s.rt} | ${links} |`);
    } else {
      b75Lines.push(`| ⬜ | ${qid} | [${tName}](https://leetcode.com/problems/${tSlug}/) | ${tTopic} | ${tDiff} | — | — | — | — |`);
    }
  }

  return {
    rootReadme: rootLines.join('\n') + '\n',
    byTopicMd: topicLines.join('\n'),
    blind75Md: b75Lines.join('\n') + '\n'
  };
}

async function handleGitHubPush(payload, force = false) {
  const settings = await getSettings();
  if (!force && !settings.ghEnabled) {
    return { ok: false, skipped: true, reason: 'GitHub 自动推送未开启' };
  }
  if (!settings.ghToken || !settings.ghOwner || !settings.ghRepo) {
    return { ok: false, error: '请先在扩展弹窗「GitHub & AI」页填写 Token、用户名和仓库名' };
  }
  const { slug, qid, title, current } = payload || {};
  if (!slug || !current || !current.code) {
    return { ok: false, error: '未捕获到 AC 源码，请先在 LeetCode 点击 Submit 并通过后再推送' };
  }

  const baseDir = (settings.ghDir || 'solutions').replace(/^\/+|\/+$/g, '');
  const cleanQid = qid ? String(qid).replace(/\D/g, '') : (SLUG_TO_QID[slug] ? String(SLUG_TO_QID[slug]) : '');
  const folderName = cleanQid ? `${cleanQid.padStart(4, '0')}-${slug}` : slug;
  const folderPath = baseDir ? `${baseDir}/${folderName}` : folderName;
  const langKey = String(current.lang || 'cpp').toLowerCase();
  const ext = LANG_EXT_MAP[langKey] || langKey || 'txt';

  const solPath = `${folderPath}/solution.${ext}`;
  const readmePath = `${folderPath}/README.md`;
  const dispName = cleanQid ? `${cleanQid}. ${title || slug}` : (title || slug);

  await upsertGitHubFile(
    settings,
    solPath,
    current.code,
    `feat(lc): ${dispName} (${current.rt || 'AC'})`
  );

  const readmeMd = buildTelemetryReadme({ ...payload, qid: cleanQid });
  await upsertGitHubFile(
    settings,
    readmePath,
    readmeMd,
    `docs(lc): update telemetry for ${dispName}`
  );

  let readmeUpdated = false;
  if (settings.ghUpdateIndex !== false) {
    const storeSnapshot = (payload && payload.fullStore) ? payload.fullStore : await getStoredRecords();
    const { rootReadme, byTopicMd, blind75Md } = buildRepoIndexes(storeSnapshot, { ...payload, qid: cleanQid }, baseDir);
    await upsertGitHubFile(settings, 'README.md', rootReadme, `docs(index): update progress dashboard after ${dispName}`);
    await upsertGitHubFile(settings, 'docs/by-topic.md', byTopicMd, `docs(index): update by-topic catalog after ${dispName}`);
    await upsertGitHubFile(settings, 'docs/blind-75.md', blind75Md, `docs(index): update Blind 75 checklist after ${dispName}`);
    readmeUpdated = true;
  }

  return { ok: true, path: folderPath, readmeUpdated };
}

async function handleRebuildIndexOnly() {
  const settings = await getSettings();
  if (!settings.ghToken || !settings.ghOwner || !settings.ghRepo) {
    return { ok: false, error: '请先保存 GitHub Token、用户名和仓库名' };
  }
  const baseDir = (settings.ghDir || 'solutions').replace(/^\/+|\/+$/g, '');
  const storeSnapshot = await getStoredRecords();
  const { rootReadme, byTopicMd, blind75Md } = buildRepoIndexes(storeSnapshot, null, baseDir);
  await upsertGitHubFile(settings, 'README.md', rootReadme, 'docs(index): rebuild root README master index');
  await upsertGitHubFile(settings, 'docs/by-topic.md', byTopicMd, 'docs(index): rebuild by-topic classification index');
  await upsertGitHubFile(settings, 'docs/blind-75.md', blind75Md, 'docs(index): rebuild Blind 75 checklist');
  return { ok: true };
}

function buildAiPrompt(payload) {
  const { slug, qid, title, current } = payload || {};
  const r = current || {};
  const dispName = qid ? `${qid}. ${title || slug}` : (title || slug);
  const traj = (r.hist && r.hist.length) ? r.hist.join(' -> ') : '-';
  const codeBlock = r.code
    ? `\n\`\`\`${r.lang || 'cpp'}\n${r.code}\n\`\`\``
    : '\n（注：当前尚未捕获到提交源码，请结合题名分析最优解复杂度）';

  return `请作为资深技术面试官，分析以下 LeetCode 题目与我的 AC 代码（请用中文精炼输出）：

1. **实际时间复杂度**：给出标准 Big-O（如 O(N)、O(N log N)、O(N^2)）与简明推导；
2. **实际空间复杂度**：给出标准 Big-O（区分额外辅助空间）；
3. **最优性诊断**：是否已达理论最优？若非最优请说明优化方向；
4. **C++ 工程与常数项体检**：检查是否存在值传递深拷贝（漏写 &）、容器选型低效、整型溢出或边界隐患；
5. **30 秒面试口述话术**：用一段精炼的话总结算法核心不变量与复杂度结论。

- **题目**: ${dispName} (\`${slug}\`)
- **独立程度**: ${r.hint || '🧠 独立无提示'}
- **判题成绩**: 用时 ${r.rt || '-'} | 内存 ${r.mem || '-'}
- **过程轨迹**: ${traj}
${codeBlock}`;
}

async function handleAiAnalyze(payload) {
  const settings = await getSettings();
  const prompt = buildAiPrompt(payload);

  if (!settings.aiProvider || settings.aiProvider === 'none' || !settings.aiApiKey) {
    return { ok: true, mode: 'prompt', text: prompt };
  }

  const key = settings.aiApiKey.trim();
  const provider = settings.aiProvider;

  if (provider === 'gemini') {
    const model = (settings.aiModel || 'gemini-3.5-flash-lite').trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }]
      })
    });
    if (!resp.ok) {
      const t = await resp.text();
      throw new Error(`Gemini API ${resp.status}: ${t.slice(0, 120)}`);
    }
    const data = await resp.json();
    const out = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!out) throw new Error('Gemini 未返回有效文本');
    return { ok: true, mode: 'api', text: out.trim() };
  }

  if (provider === 'openai' || provider === 'deepseek' || provider === 'glm') {
    const isDs = provider === 'deepseek';
    const isGlm = provider === 'glm';
    const glmUrls = ['https://open.bigmodel.cn/api/paas/v4/chat/completions', 'https://open.bigmodel.cn/api/coding/paas/v4/chat/completions', 'https://api.z.ai/api/paas/v4/chat/completions', 'https://api.z.ai/api/coding/paas/v4/chat/completions'];
    const url = isDs ? 'https://api.deepseek.com/chat/completions' : (isGlm ? glmUrls[0] : 'https://api.openai.com/v1/chat/completions');
    const model = (settings.aiModel || (isDs ? 'deepseek-chat' : (isGlm ? 'glm-5.3-flashx' : 'gpt-4o-mini'))).trim();
    const requestInit = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${key}`
      },
      body: JSON.stringify({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0.2
      })
    };
    let resp;
    if (isGlm) {
      let lastErr = 'unknown error';
      resp = null;
      for (const u of glmUrls) {
        const r = await fetch(u, requestInit);
        if (r.ok) { resp = r; break; }
        lastErr = `HTTP ${r.status} at ${u}: ${(await r.text().catch(() => '')).slice(0, 120)}`;
      }
      if (!resp) throw new Error(`glm API failed: ${lastErr}`);
    } else {
      resp = await fetch(url, requestInit);
      if (!resp.ok) {
        const t = await resp.text();
        throw new Error(`${provider} API ${resp.status}: ${t.slice(0, 120)}`);
      }
    }
    const data = await resp.json();
    const out = data?.choices?.[0]?.message?.content;
    if (!out) throw new Error(`${provider} 未返回有效文本`);
    return { ok: true, mode: 'api', text: out.trim() };
  }

  return { ok: true, mode: 'prompt', text: prompt };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'LC_GITHUB_PUSH') {
    handleGitHubPush(msg.payload, Boolean(msg.force))
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
    return true;
  }

  if (msg.type === 'LC_REBUILD_INDEX') {
    handleRebuildIndexOnly()
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
    return true;
  }

  if (msg.type === 'LC_AI_ANALYZE') {
    handleAiAnalyze(msg.payload)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));
    return true;
  }

  if (msg.type === 'LC_TEST_GITHUB') {
    getSettings().then(async (settings) => {
      if (!settings.ghToken || !settings.ghOwner || !settings.ghRepo) {
        sendResponse({ ok: false, error: '请填写完整的 Token、用户名和仓库名' });
        return;
      }
      const url = `https://api.github.com/repos/${encodeURIComponent(settings.ghOwner.trim())}/${encodeURIComponent(settings.ghRepo.trim())}`;
      const resp = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${settings.ghToken.trim()}`,
          'Accept': 'application/vnd.github+json'
        }
      });
      if (resp.ok) {
        const repoData = await resp.json();
        sendResponse({ ok: true, fullName: repoData.full_name, defaultBranch: repoData.default_branch });
      } else {
        sendResponse({ ok: false, error: `连接失败 (${resp.status})，请检查仓库名或 Token 权限` });
      }
    }).catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg.type === 'LC_DEPLOY_WORKFLOW') {
    getSettings().then(async (settings) => {
      if (!settings.ghToken || !settings.ghOwner || !settings.ghRepo) {
        sendResponse({ ok: false, error: '请先保存 GitHub Token、用户名和仓库名' });
        return;
      }
      await upsertGitHubFile(
        settings,
        '.github/workflows/ai-review.yml',
        WORKFLOW_YAML,
        'ci: add automated AI complexity review & multi-view index builder'
      );
      sendResponse({ ok: true });
    }).catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});