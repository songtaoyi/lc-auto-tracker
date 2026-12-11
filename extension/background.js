importScripts('nc150-catalog.js');

const WORKFLOW_YAML = "name: AI Review & Repository Index Sync\n\non:\n  push:\n    paths:\n      - 'solutions/**/solution.*'\n      - 'solutions/**/meta.json'\n      - 'solutions/**/ai-review.md'\n      - 'solutions/**/notes.md'\n      - 'tools/**'\n      - 'extension/nc150-catalog.js'\n      - '.github/workflows/ai-review.yml'\n  workflow_dispatch:\n\npermissions:\n  contents: write\n\n# 索引与 AI 评审由 tools/ 单一生成（tools/build_indexes.py + tools/ai_review.py），\n# 本工作流只负责调用它们并提交派生产物，不再内嵌第二份生成逻辑。\n# 一次 AC 会连续产生多个 push；每个 run 都基于远端最新 head 全量重建，\n# 因此取消被取代的中间 run 是安全的（cancel-in-progress: true）。\n# 触发路径只包含结构化数据源，不包含 README.md / docs/*.md 等派生索引，\n# 再叠加下方的 bot actor 守卫，避免生成提交自触发形成循环。\nconcurrency:\n  group: lc-index-sync-${{ github.ref }}\n  cancel-in-progress: true\n\njobs:\n  review-and-index:\n    if: github.actor != 'github-actions[bot]'\n    runs-on: ubuntu-latest\n    env:\n      GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}\n      GEMINI_MODEL: ${{ vars.GEMINI_MODEL != '' && vars.GEMINI_MODEL || 'gemini-3.5-flash-lite' }}\n      OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}\n      DEEPSEEK_API_KEY: ${{ secrets.DEEPSEEK_API_KEY }}\n      GLM_API_KEY: ${{ secrets.GLM_API_KEY }}\n      GLM_MODEL: ${{ vars.GLM_MODEL != '' && vars.GLM_MODEL || 'glm-5.3-flashx' }}\n      GLM_BASE_URL: ${{ vars.GLM_BASE_URL }}\n    steps:\n      - name: Checkout repository\n        uses: actions/checkout@v6\n        with:\n          fetch-depth: 0\n\n      - name: Fast-forward to latest remote head\n        run: |\n          git config user.name \"github-actions[bot]\"\n          git config user.email \"41898282+github-actions[bot]@users.noreply.github.com\"\n          git fetch origin \"${GITHUB_REF_NAME}\"\n          git reset --hard \"origin/${GITHUB_REF_NAME}\"\n\n      - name: Commit & Push Indexes (with retry on race)\n        run: |\n          git config user.name \"github-actions[bot]\"\n          git config user.email \"41898282+github-actions[bot]@users.noreply.github.com\"\n          ok=0\n          for attempt in 1 2 3; do\n            echo \"::group::Rebuild indexes (attempt ${attempt})\"\n            python3 tools/ai_review.py || echo \"::warning::AI review failed - continuing to rebuild indexes (already-written reviews are still committed below)\"\n            python3 tools/build_indexes.py || { echo \"::error::index rebuild script failed\"; exit 1; }\n            python3 tools/build_indexes.py --check || { echo \"::error::generated indexes are not idempotent\"; exit 1; }\n            echo \"::endgroup::\"\n\n            git add README.md docs solutions\n            if git diff --cached --quiet; then\n              echo \"No index changes detected (attempt ${attempt})\"\n            else\n              git commit -m \"docs(sync): update root README, topic indexes & AI review\"\n            fi\n\n            if git push origin \"HEAD:${GITHUB_REF_NAME}\"; then\n              echo \"✅ Push succeeded (attempt ${attempt})\"\n              ok=1\n              break\n            fi\n\n            # push 被拒（与其他推送产生竞态）：丢弃本地可重建的同步提交，\n            # 快进到远端最新 head 后重新生成索引再推，直到收敛。\n            echo \"⚠️ Push rejected (attempt ${attempt}) — resetting to remote head and retrying\"\n            git fetch origin \"${GITHUB_REF_NAME}\"\n            git reset --hard \"origin/${GITHUB_REF_NAME}\"\n          done\n\n          if [ \"${ok}\" != \"1\" ]; then\n            echo \"::error::failed to push index sync after 3 attempts (persistent write contention)\"\n            exit 1\n          fi\n";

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
  let existingContent = null;
  const getResp = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { method: 'GET', headers });
  if (getResp.ok) {
    const info = await getResp.json();
    existingSha = info.sha || null;
    // Keep the remote text so callers can preserve CI-generated sections (e.g. AI review block)
    try {
      if (info.encoding === 'base64' && info.content) {
        existingContent = new TextDecoder().decode(Uint8Array.from(atob(info.content), (c) => c.charCodeAt(0)));
      }
    } catch (e) {}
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
  return { data: await putResp.json(), existingContent };
}

// ---------------------------------------------------------------------------
// 阶段二：扩展不再生成任何 .md 视图。
// 扩展只负责写结构化数据（solution.* / meta.json / ai-review.md），
// 所有 README.md 与 docs/*.md 由 CI 的 tools/build_indexes.py 单一生成。
// ---------------------------------------------------------------------------

// 仅用于把历史 README 里的 AI 评审块迁移成 ai-review.md，保留既有数据。
function extractAiReviewBlock(remoteReadme) {
  if (!remoteReadme) return '';
  const start = remoteReadme.indexOf('<!-- AI-REVIEW-START -->');
  const end = remoteReadme.indexOf('<!-- AI-REVIEW-END -->');
  if (start === -1 || end === -1 || end < start) return '';
  return remoteReadme
    .slice(start, end + '<!-- AI-REVIEW-END -->'.length)
    .replace('<!-- AI-REVIEW-START -->', '')
    .replace('<!-- AI-REVIEW-END -->', '')
    .replace(/^<!--\s*ai-review-meta:[^>]*-->\s*$/gm, '')
    .trim();
}

function latestHasAiAnalysis(payload) {
  const r = payload && payload.current;
  return Boolean(r && r.aiAnalysis && String(r.aiAnalysis).trim());
}

// 轮次身份规范化：真实 roundId（uuid）原样保留；缺失或旧格式 legacy id 一律重算为
// 内容派生 id（slug+date+sec+hist）。旧格式的 id 带位置段（a0/current），同一轮在
// attempts 里和在 current 里 id 不同、远端存量又常常没有 id —— 不规范化时三份副本
// 各算一轮，重复入账。规范化后三者收敛为同一 id，去重只用这一个键即可。
// 注意与 tracker.js 的 legacyRoundId 保持同一公式（两处必须一致，不要单边修改）。
function canonicalLegacyId(slug, r) {
  return `legacy:${slug || '?'}:${(r && r.date) || ''}:${(r && r.sec) || 0}:${(((r && r.hist) || []).join(','))}`;
}

function canonicalRoundId(slug, r) {
  if (r && typeof r.roundId === 'string' && r.roundId && !r.roundId.startsWith('legacy:')) return r.roundId;
  return canonicalLegacyId(slug, r);
}

function collectRounds(payload) {
  const { current, attempts } = payload || {};
  const all = [];
  if (Array.isArray(attempts)) {
    attempts.forEach((a) => {
      if ((a.runs || 0) > 0 || (a.submits || 0) > 0 || (a.sec || 0) >= 15) all.push(a);
    });
  }
  if (current) all.push(current);
  return all;
}

function roundRecord(r, slug) {
  return {
    roundId: canonicalRoundId(slug, r),
    date: r.date || '',
    hint: r.hint || '',
    lang: r.lang || 'cpp',
    runs: r.runs || 0,
    ce: r.ce || 0,
    re: r.re || 0,
    wa: r.wa || 0,
    submits: r.submits || 0,
    sec: r.sec || 0,
    rt: r.rt || '',
    mem: r.mem || '',
    hist: Array.isArray(r.hist) ? r.hist.slice() : []
  };
}

// 合并远端已有轮次（可能来自另一台设备）+ 本地轮次，按规范化 roundId 去重。
// 远端旧轮次（无 id / 旧格式 legacy id）在此顺带规范化写回，之后不再长重复。
// 顺序保持「远端原有 → 本地新增」，不做重排序，保证生成结果稳定可 diff。
function buildMetaJson(payload, remoteText) {
  const rounds = [];
  const seen = new Set();
  const push = (rec) => {
    if (!rec) return;
    const { roundId: _oldId, ...rest } = rec;
    const normalized = { roundId: canonicalRoundId(payload.slug, rec), ...rest };
    const k = `id:${normalized.roundId}`;
    if (seen.has(k)) return;
    seen.add(k);
    rounds.push(normalized);
  };

  if (remoteText) {
    try {
      const parsed = JSON.parse(remoteText);
      const prev = Array.isArray(parsed) ? parsed : parsed && parsed.rounds;
      if (Array.isArray(prev)) prev.filter((x) => x && typeof x === 'object').forEach(push);
    } catch (e) {
      // 远端 meta.json 损坏时不阻断推送，按本地数据重建
    }
  }
  collectRounds(payload).map((r) => roundRecord(r, payload.slug)).forEach(push);

  const qidNum = payload.qid ? Number(String(payload.qid).replace(/\D/g, '')) : 0;
  return JSON.stringify({
    slug: payload.slug,
    qid: qidNum > 0 ? qidNum : '',
    title: payload.title || payload.slug,
    rounds
  }, null, 2) + '\n';
}

async function fetchRemoteText(settings, filePath) {
  const branch = (settings.ghBranch || 'main').trim();
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(settings.ghOwner.trim())}/${encodeURIComponent(settings.ghRepo.trim())}/contents/${encodeRepoPath(filePath)}`;
  const resp = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${settings.ghToken.trim()}`,
      'Accept': 'application/vnd.github+json'
    }
  });
  if (resp.status === 404) return null;
  if (!resp.ok) {
    throw new Error(`GitHub GET ${filePath} ${resp.status}: ${(await resp.text()).slice(0, 120)}`);
  }
  const info = await resp.json();
  if (info.encoding !== 'base64' || !info.content) return null;
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(info.content.replace(/\n/g, '')), (c) => c.charCodeAt(0)));
  } catch (e) {
    return null;
  }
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
  // 兜底拒绝：tracker 已判定本次源码未捕获，或代码与当前轮次对不上时，宁可报错也不推旧代码。
  if (current.codeCaptureFailed) {
    return { ok: false, error: '本次提交源码未被捕获，已拒绝推送以防误推旧代码；请重新 Submit 通过后确认捕获到源码再手动推送' };
  }
  if (current.roundId && current.codeRoundId && current.codeRoundId !== current.roundId) {
    return { ok: false, error: '当前源码与当前轮次不匹配（疑似上一轮旧代码），已拒绝推送；请重新 Submit 通过后再推送' };
  }

  const baseDir = (settings.ghDir || 'solutions').replace(/^\/+|\/+$/g, '');
  const cleanQid = qid ? String(qid).replace(/\D/g, '') : (SLUG_TO_QID[slug] ? String(SLUG_TO_QID[slug]) : '');
  const folderName = cleanQid ? `${cleanQid.padStart(4, '0')}-${slug}` : slug;
  const folderPath = baseDir ? `${baseDir}/${folderName}` : folderName;
  const langKey = String(current.lang || 'cpp').toLowerCase();
  const ext = LANG_EXT_MAP[langKey] || langKey || 'txt';
  const dispName = cleanQid ? `${cleanQid}. ${title || slug}` : (title || slug);

  // 扩展只推送结构化数据源；README.md / docs/*.md 等派生索引一律不写，
  // 由 CI 的 tools/build_indexes.py 单一生成（见 ai-review.yml 的触发路径）。
  await upsertGitHubFile(
    settings,
    `${folderPath}/solution.${ext}`,
    current.code,
    `feat(lc): ${dispName} (${current.rt || 'AC'})`
  );

  // meta.json：合并远端已有轮次 + 本地轮次（按 roundKey 去重）
  const remoteMeta = await fetchRemoteText(settings, `${folderPath}/meta.json`);
  const metaContent = buildMetaJson({ ...payload, qid: cleanQid }, remoteMeta);
  await upsertGitHubFile(
    settings,
    `${folderPath}/meta.json`,
    metaContent,
    `docs(lc): update telemetry meta for ${dispName}`
  );

  // ai-review.md：仅在确有评审文本时写入；否则把历史 README 里的评审块
  // 一次性迁移过来（远端尚无 ai-review.md 时），迁移后扩展不再碰 README。
  if (latestHasAiAnalysis(payload)) {
    await upsertGitHubFile(
      settings,
      `${folderPath}/ai-review.md`,
      `${String(current.aiAnalysis).trim()}\n`,
      `docs(lc): update AI review for ${dispName}`
    );
  } else {
    const remoteReview = await fetchRemoteText(settings, `${folderPath}/ai-review.md`);
    if (!remoteReview) {
      const remoteReadme = await fetchRemoteText(settings, `${folderPath}/README.md`);
      const migrated = extractAiReviewBlock(remoteReadme);
      if (migrated) {
        await upsertGitHubFile(
          settings,
          `${folderPath}/ai-review.md`,
          `${migrated}\n`,
          `docs(lc): migrate AI review for ${dispName}`
        );
      }
    }
  }

  return { ok: true, path: folderPath, readmeUpdated: false, indexGeneratedBy: 'ci' };
}

async function handleRebuildIndexOnly() {
  return {
    ok: false,
    skipped: true,
    message: '仓库索引由 CI 的 tools/build_indexes.py 单一生成，扩展不再刷新 README/docs。推送 solution/meta 后 GitHub Actions 会自动重建。'
  };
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
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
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
      // Bootstrap-only: if the workflow already exists in the repo, keep the
      // remote version (it is the source of truth). The embedded copy is only
      // for first-time setup, so the two copies can't drift apart.
      const check = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(settings.ghOwner.trim())}/${encodeURIComponent(settings.ghRepo.trim())}/contents/.github/workflows/ai-review.yml?ref=${encodeURIComponent((settings.ghBranch || 'main').trim())}`,
        { headers: { 'Authorization': `Bearer ${settings.ghToken.trim()}`, 'Accept': 'application/vnd.github+json' } }
      );
      if (check.ok) {
        sendResponse({ ok: true, skipped: true, message: '工作流已存在于仓库，保留远端版本（避免覆盖较新的 CI 配置）' });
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