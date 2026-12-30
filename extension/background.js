importScripts('nc150-catalog.js');
importScripts('sql50-catalog.js');
importScripts('neetcode-slug-alias.js');

const WORKFLOW_YAML = "name: AI Review & Repository Index Sync\n\non:\n  push:\n    paths:\n      - 'solutions/**/solution.*'\n      - 'solutions/**/solution-v*.*'\n      - 'solutions/**/meta.json'\n      - 'solutions/**/ai-review.md'\n      - 'solutions/**/notes.md'\n      - 'tools/**'\n      - 'extension/nc150-catalog.js'\n      - 'extension/sql50-catalog.js'\n      - '.github/workflows/ai-review.yml'\n  workflow_dispatch:\n    inputs:\n      allow_regress:\n        description: 'Allow AC total to drop (intentional reset: cleared solutions/ on purpose)'\n        type: boolean\n        default: false\n\npermissions:\n  contents: write\n\n# 索引与 AI 评审由 tools/ 单一生成（tools/build_indexes.py + tools/ai_review.py），\n# 本工作流只负责调用它们并提交派生产物，不再内嵌第二份生成逻辑。\n# 一次 AC 会连续产生多个 push；每个 run 都基于远端最新 head 全量重建，\n# 因此取消被取代的中间 run 是安全的（cancel-in-progress: true）。\n# 触发路径只包含结构化数据源，不包含 README.md / docs/*.md 等派生索引，\n# 再叠加下方的 bot actor 守卫，避免生成提交自触发形成循环。\nconcurrency:\n  group: lc-index-sync-${{ github.ref }}\n  cancel-in-progress: true\n\njobs:\n  review-and-index:\n    if: github.actor != 'github-actions[bot]'\n    runs-on: ubuntu-latest\n    env:\n      GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}\n      GEMINI_MODEL: ${{ vars.GEMINI_MODEL != '' && vars.GEMINI_MODEL || 'gemini-3.5-flash-lite' }}\n      OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}\n      DEEPSEEK_API_KEY: ${{ secrets.DEEPSEEK_API_KEY }}\n      GLM_API_KEY: ${{ secrets.GLM_API_KEY }}\n      GLM_MODEL: ${{ vars.GLM_MODEL != '' && vars.GLM_MODEL || 'glm-5.3-flashx' }}\n      GLM_BASE_URL: ${{ vars.GLM_BASE_URL }}\n    steps:\n      - name: Checkout repository\n        uses: actions/checkout@v6\n        with:\n          fetch-depth: 0\n\n      - name: Fast-forward to latest remote head\n        run: |\n          git config user.name \"github-actions[bot]\"\n          git config user.email \"41898282+github-actions[bot]@users.noreply.github.com\"\n          git fetch origin \"${GITHUB_REF_NAME}\"\n          git reset --hard \"origin/${GITHUB_REF_NAME}\"\n\n      - name: Commit & Push Indexes (with retry on race)\n        run: |\n          git config user.name \"github-actions[bot]\"\n          git config user.email \"41898282+github-actions[bot]@users.noreply.github.com\"\n          ok=0\n          for attempt in 1 2 3; do\n            echo \"::group::Rebuild indexes (attempt ${attempt})\"\n            python3 tools/ai_review.py || echo \"::warning::AI review failed - continuing to rebuild indexes (already-written reviews are still committed below)\"\n            python3 tools/build_indexes.py ${{ inputs.allow_regress && '--allow-regress' || '' }} || { echo \"::error::index rebuild script failed\"; exit 1; }\n            python3 tools/build_indexes.py --check || { echo \"::error::generated indexes are not idempotent\"; exit 1; }\n            echo \"::endgroup::\"\n\n            git add README.md docs solutions\n            if git diff --cached --quiet; then\n              echo \"No index changes detected (attempt ${attempt})\"\n            else\n              git commit -m \"docs(sync): update root README, topic indexes & AI review\"\n            fi\n\n            if git push origin \"HEAD:${GITHUB_REF_NAME}\"; then\n              echo \"✅ Push succeeded (attempt ${attempt})\"\n              ok=1\n              break\n            fi\n\n            # push 被拒（与其他推送产生竞态）：丢弃本地可重建的同步提交，\n            # 快进到远端最新 head 后重新生成索引再推，直到收敛。\n            echo \"⚠️ Push rejected (attempt ${attempt}) — resetting to remote head and retrying\"\n            git fetch origin \"${GITHUB_REF_NAME}\"\n            git reset --hard \"origin/${GITHUB_REF_NAME}\"\n          done\n\n          if [ \"${ok}\" != \"1\" ]; then\n            echo \"::error::failed to push index sync after 3 attempts (persistent write contention)\"\n            exit 1\n          fi\n";

// NeetCode 150 & Blind 75 catalog — single source of truth (extension/nc150-catalog.js).
// NC150_CATALOG: ordered rows [qid, title, diff, topic, slug, isBlind75(1/0)]; iterate this when order matters.
// NC150_META: id -> [title, diff, topic, slug, isBlind75] lookup map (legacy shape kept).
const NC150_CATALOG = self.LC_NC150_CATALOG;
const NC150_META = {};
for (const item of NC150_CATALOG) {
  NC150_META[item[0]] = [item[1], item[2], item[3], item[4], item[5]];
}

// LeetCode SQL 50 catalog — single source of truth (extension/sql50-catalog.js).
// SQL50_CATALOG: ordered rows [qid, title, diff, topic, slug]; iterate this when order matters.
// SQL50_META: id -> [title, diff, topic, slug] lookup map.
const SQL50_CATALOG = self.LC_SQL50_CATALOG;
const SQL50_META = {};
for (const item of SQL50_CATALOG) {
  SQL50_META[item[0]] = [item[1], item[2], item[3], item[4]];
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

// NeetCode 特有 slug -> LeetCode qid/title/slug 的别名（NeetCode 上的 slug 可能与 LeetCode 不同，
// 例如 islands-and-treasure 对应 LeetCode 的 walls-and-gates / 286）。
// 定义在 neetcode-slug-alias.js 中，此处由 importScripts 引入。
// 与 LC_GET_NC_CATALOG 处理器里的 alias 保持同步。

const SLUG_TO_QID = {};
for (const [idStr, arr] of Object.entries(NC150_META)) {
  SLUG_TO_QID[arr[3]] = Number(idStr);
}
for (const [idStr, arr] of Object.entries(SQL50_META)) {
  SLUG_TO_QID[arr[3]] = Number(idStr);
}
for (const [slug, info] of Object.entries(NEETCODE_SLUG_ALIAS)) {
  SLUG_TO_QID[slug] = info.qid;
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
  scala: 'scala',
  sql: 'sql',
  mysql: 'sql',
  postgresql: 'sql',
  sqlite: 'sql',
  mssql: 'sql',
  oracle: 'sql',
  plsql: 'sql',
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
  const rec = {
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
  // 性能百分比 / 本轮分类 / AC 累加事件：有才写（存量 meta 无这些字段时不产生噪音 diff）。
  if (typeof r.rtPct === 'number') rec.rtPct = r.rtPct;
  if (typeof r.memPct === 'number') rec.memPct = r.memPct;
  if (r.acMode) rec.acMode = r.acMode;
  if (typeof r.updatedAt === 'number') rec.updatedAt = r.updatedAt;
  if (Array.isArray(r.acEvents) && r.acEvents.length) {
    rec.acEvents = r.acEvents.filter((e) => e && typeof e === 'object').map((e) => ({ ...e }));
  }
  return rec;
}

// 与 tracker.js 的 fnv1aHex 同公式（两处必须一致，不要单边修改）。
function fnv1aHex(text) {
  let h = 0x811c9dc5;
  const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

async function sha256Hex(text) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text || ''));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
  } catch (e) {
    return '';
  }
}

// 独立程度 -> 文件名片段：看题解复现 / 看提示 / 独立无提示（含默认兜底）。
function hintSlugOf(hint) {
  const h = String(hint || '');
  if (h.includes('题解')) return 'from-editorial';
  // 注意：「独立无提示」也含「提示」二字，必须先判独立。
  if (h.includes('独立')) return 'independent';
  if (h.includes('提示') || h.includes('Tag')) return 'with-hint';
  return 'independent';
}

// hist 中最后一个 AC 的结束位置（1-based）；无 AC 时退回轨迹总长。供合成事件的 histLen 使用，
// 让 README 能把轨迹按事件切分显示（与 tracker 事件的 histLen 同义）。
function lastAcHistLen(hist) {
  const h = Array.isArray(hist) ? hist : [];
  let last = 0;
  h.forEach((t, i) => { if (t === 'AC') last = i + 1; });
  return last || h.length;
}

function isAcRound(r) {
  return Boolean(r && (r.last === 'AC' || (Array.isArray(r.hist) && r.hist.includes('AC'))));
}

// 与 tools/solutions.py 的 labelled_ac_events 保持同一编号规则（两处必须一致，不要单边修改）：
// first/review 开启新的一刷，opt 记为当前刷的第 k 次优化（第一次写作「第N刷优化」）。
function labelAcEvents(events) {
  let brush = 0;
  let optSeq = 0;
  return (events || []).map((ev) => {
    const kind = ev.kind || 'first';
    if (kind === 'opt') {
      if (brush === 0) brush = 1;
      optSeq += 1;
      return { ...ev, kind, brush, optSeq, label: `第${brush}刷优化${optSeq > 1 ? optSeq : ''}` };
    }
    brush += 1;
    optSeq = 0;
    return { ...ev, kind, brush, optSeq: 0, label: `第${brush}刷` };
  });
}

// 合并远端已有轮次（可能来自另一台设备）+ 本地轮次，按规范化 roundId 去重。
// 关键修复：同一 roundId 远端已存在时，本地新记录必须**替换**远端旧记录（原位、保持顺序），
// 而不是丢弃——否则第一刷推上 GitHub 后，同轮优化（新 rt/mem/sec/hist、同一 roundId）
// 永远推不上去，只剩 solution.cpp 被静默覆盖、遥测还是第一刷那一版。
// 显著优化的留痕靠独立的 acEvents 累加表：事件不可变、按 id 去重追加，
// 每条带自己的时间戳与源码版本文件：solution-v<全局版本号>-r<刷次>[-opt<序号>]-<独立程度>.<ext>，
// 如 solution-v1-r1-independent.cpp / solution-v3-r1-opt2-with-hint.cpp。
// 版本文件只新增、永不覆盖；远端已有的同内容文件（旧 solution.<ext>、已迁移的版本文件）
// 经指纹核对后直接认领为该事件的 snapshot，不重复上传。
// 顺序保持「远端原有 → 本地新增」，不做重排序，保证生成结果稳定可 diff。
// 返回 { content, snapshots }：snapshots 是 meta 落盘前需先推送的源码快照
// （先推快照后推 meta：中途失败重试时事件尚未入远端，不会留下「有事件无代码」的半成品）。
// existing：{ names: 远端题目目录现有文件名[], unclaimedContents: {文件名: 内容} }
// unclaimedContents 只含「远端事件尚未认领」的文件内容（旧 solution.<ext>、迁移后的版本文件等）。
async function buildMeta(payload, remoteText, existing = {}) {
  const rounds = [];
  const indexByKey = new Map();
  const putRound = (rec, replace) => {
    if (!rec) return;
    const { roundId: _oldId, ...rest } = rec;
    const normalized = { roundId: canonicalRoundId(payload.slug, rec), ...rest };
    const k = normalized.roundId;
    if (indexByKey.has(k)) {
      if (replace) rounds[indexByKey.get(k)] = normalized;
      return;
    }
    indexByKey.set(k, rounds.length);
    rounds.push(normalized);
  };

  let remoteEvents = [];
  if (remoteText) {
    try {
      const parsed = JSON.parse(remoteText);
      const prev = Array.isArray(parsed) ? parsed : parsed && parsed.rounds;
      if (Array.isArray(prev)) prev.filter((x) => x && typeof x === 'object').forEach((r) => putRound(r, false));
      if (parsed && Array.isArray(parsed.acEvents)) {
        remoteEvents = parsed.acEvents.filter((e) => e && typeof e === 'object' && e.id);
      }
    } catch (e) {
      // 远端 meta.json 损坏时不阻断推送，按本地数据重建
    }
  }
  const localRawRounds = collectRounds(payload);
  const localRounds = localRawRounds.map((r) => roundRecord(r, payload.slug));
  localRounds.forEach((r) => putRound(r, true));

  // 代码来源表：canonical roundId -> 本地原始轮次（attempts/current 里带捕获的 code）。
  const codeByRoundId = new Map();
  localRawRounds.forEach((r) => {
    if (r && r.code) codeByRoundId.set(canonicalRoundId(payload.slug, r), r);
  });

  // acEvents 合并：远端事件优先（不可变），本地新事件按 id 追加；同轮事件在本地被截断（如超 200 条）不回删远端。
  const events = [];
  const seenEventIds = new Set();
  const pushEvent = (ev) => {
    if (!ev || !ev.id || seenEventIds.has(ev.id)) return false;
    seenEventIds.add(ev.id);
    events.push({ ...ev });
    return true;
  };
  remoteEvents.forEach(pushEvent);
  localRounds.forEach((r) => (r.acEvents || []).forEach(pushEvent));

  // 存量补录：本地轮次若没有任何事件（加 acEvents 功能前已推过一版），
  // 按该轮当时性能合成一条事件，使下一次推送（同轮优化) 起就能累加，而不是从优化开始记。
  const roundIdToIndex = new Map(rounds.map((r, i) => [r.roundId, i]));
  localRounds.forEach((r) => {
    if (!isAcRound(r) && !(Array.isArray(r.hist) && r.hist.includes('AC'))) return;
    if (events.some((e) => e.roundId === r.roundId)) return;
    const idx = roundIdToIndex.get(r.roundId) ?? 0;
    let kind = 'review';
    if (r.acMode && r.acMode.startsWith('优化')) kind = 'opt';
    else if (idx === 0) kind = 'first';
    pushEvent({
      id: `${r.roundId}:ac:synced`,
      roundId: r.roundId,
      kind,
      at: '',
      atMs: r.updatedAt || 0,
      date: r.date || '',
      rt: r.rt || '-',
      mem: r.mem || '-',
      ...(typeof r.rtPct === 'number' ? { rtPct: r.rtPct } : {}),
      ...(typeof r.memPct === 'number' ? { memPct: r.memPct } : {}),
      sec: r.sec || 0,
      runs: r.runs || 0, ce: r.ce || 0, re: r.re || 0, wa: r.wa || 0, submits: r.submits || 0,
      histLen: lastAcHistLen(r.hist),
      hint: r.hint || '',
      lang: r.lang || 'cpp',
      codeHash: (() => { const src = codeByRoundId.get(r.roundId); return src && src.code ? fnv1aHex(src.code) : ''; })(),
      improved: []
    });
  });

  // 版本累加：tracker 只记显著 AC 事件；但每次推上去的**不同源码版本**都值得留一份快照，
  // 否则非显著的小优化会覆盖 solution.cpp 后无迹可查。本地某轮现存源码若与该轮已有事件
  // 的 codeHash 都不同（新版本），就在推送时合成一条版本事件（improved 为空＝非显著提升，
  // README 仍会算出它相对上一条的用时变化）；同源码重复推则按 codeHash 去重、不新增。
  localRawRounds.forEach((raw) => {
    if (!raw || !raw.code) return;
    const rid = canonicalRoundId(payload.slug, raw);
    const r = localRounds.find((x) => x.roundId === rid);
    if (!r || !isAcRound(r) && raw.last !== 'AC') return;
    const hash = fnv1aHex(raw.code);
    if (events.some((e) => e.roundId === rid && e.codeHash && e.codeHash === hash)) return;
    const hasEventsForRound = events.some((e) => e.roundId === rid);
    const idx = roundIdToIndex.get(rid) ?? 0;
    let kind;
    if (r.acMode && r.acMode.startsWith('复刷')) kind = 'review';
    else if (!hasEventsForRound) kind = idx === 0 ? 'first' : 'review';
    else kind = 'opt';
    pushEvent({
      id: `${rid}:ac:v:${hash}`,
      roundId: rid,
      kind,
      at: '',
      atMs: raw.updatedAt || r.updatedAt || 0,
      date: r.date || '',
      rt: r.rt || '-',
      mem: r.mem || '-',
      ...(typeof r.rtPct === 'number' ? { rtPct: r.rtPct } : {}),
      ...(typeof r.memPct === 'number' ? { memPct: r.memPct } : {}),
      sec: r.sec || 0,
      runs: r.runs || 0, ce: r.ce || 0, re: r.re || 0, wa: r.wa || 0, submits: r.submits || 0,
      histLen: lastAcHistLen(r.hist),
      hint: r.hint || raw.hint || '',
      lang: r.lang || raw.lang || 'cpp',
      codeHash: hash,
      improved: []
    });
  });

  // 按事件时间稳定排序（补录事件 atMs=updatedAt 可能早于已有事件），无时间者保持插入顺序在最前。
  const sortedEvents = events
    .map((e, i) => ({ e, i }))
    .sort((a, b) => ((a.e.atMs || 0) - (b.e.atMs || 0)) || (a.i - b.i))
    .map((x) => x.e);

  // 新事件（远端还没有的）补源码指纹 + 版本文件路径；有本地源码才生成新版本文件。
  // 版本号 v<N> 在题目内全局递增、永不复用：从远端已有文件名与事件 snapshot 路径取最大值，
  // 旧式 solution.<ext> 计为 v1（其后第一个新版本是 v2）。
  const labelled = labelAcEvents(sortedEvents);
  const existingNames = Array.isArray(existing.names) ? existing.names : [];
  const unclaimedContents = existing.unclaimedContents || {};
  const claimedNames = new Set();
  let versionCounter = 0;
  const bumpVersionFromName = (name) => {
    const m = String(name || '').match(/solution-v(\d+)-/);
    if (m) versionCounter = Math.max(versionCounter, Number(m[1]));
  };
  existingNames.forEach(bumpVersionFromName);
  remoteEvents.forEach((e) => bumpVersionFromName((e.snapshot || '').split('/').pop()));
  const hasLegacySolutionFile = existingNames.some((n) => /^solution\.[^/]+$/.test(n));
  if (versionCounter === 0 && hasLegacySolutionFile) versionCounter = 1;

  const snapshots = [];
  const finalEvents = [];
  for (const ev of labelled) {
    const out = { ...ev };
    delete out.brush;
    delete out.optSeq;
    // label 是按当次合并序列算出的展示标签，写入 meta 仅作参考，读取端会重算（补录插入可能改编号）。
    out.label = ev.label;
    if (!remoteEvents.some((re) => re.id === ev.id)) {
      const srcRound = codeByRoundId.get(ev.roundId);
      // 事件带 codeHash 时，必须与本地现存源码同源才生成快照，否则宁缺毋滥
      // （补录的第一刷事件配上优化后的代码会误导复盘）。无指纹的存量事件按现存源码处理。
      const hashOk = !ev.codeHash || !srcRound || !srcRound.code || ev.codeHash === fnv1aHex(srcRound.code);
      // 优先认领远端已有文件：内容指纹与本事件相同（如旧 solution.<ext>、迁移后已改名的版本文件）就直接引用，不重复上传。
      const wantHash = ev.codeHash || (srcRound && srcRound.code ? fnv1aHex(srcRound.code) : '');
      let claimedName = '';
      if (wantHash) {
        for (const [name, content] of Object.entries(unclaimedContents)) {
          if (claimedNames.has(name) || !content) continue;
          if (fnv1aHex(content) === wantHash) { claimedName = name; break; }
        }
      }
      if (claimedName) {
        claimedNames.add(claimedName);
        out.snapshot = claimedName;
        if (!out.codeSha256) out.codeSha256 = await sha256Hex(unclaimedContents[claimedName]);
      } else if (srcRound && srcRound.code && hashOk) {
        const ext = LANG_EXT_MAP[String(ev.lang || srcRound.lang || 'cpp').toLowerCase()] || 'txt';
        versionCounter += 1;
        const fname = `solution-v${versionCounter}-r${ev.brush}${ev.optSeq ? `-opt${ev.optSeq}` : ''}-${hintSlugOf(ev.hint)}.${ext}`;
        out.snapshot = fname;
        out.codeSha256 = await sha256Hex(srcRound.code);
        snapshots.push({ eventId: ev.id, pathTail: out.snapshot, code: srcRound.code });
      }
    }
    finalEvents.push(out);
  }

  const qidNum = payload.qid ? Number(String(payload.qid).replace(/\D/g, '')) : 0;
  return {
    snapshots,
    content: JSON.stringify({
      slug: payload.slug,
      qid: qidNum > 0 ? qidNum : '',
      title: payload.title || payload.slug,
      rounds,
      ...(finalEvents.length ? { acEvents: finalEvents } : {})
    }, null, 2) + '\n'
  };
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

// 列出远端题目目录下的文件（只取文件名）。目录不存在按空处理；其他错误直接抛出——
// 版本号是从这里取最大值来分配的，列不准就可能撞名覆盖，所以宁可失败也不盲推。
async function fetchFolderFileNames(settings, folderPath) {
  const branch = (settings.ghBranch || 'main').trim();
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(settings.ghOwner.trim())}/${encodeURIComponent(settings.ghRepo.trim())}/contents/${encodeRepoPath(folderPath)}`;
  const resp = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${settings.ghToken.trim()}`,
      'Accept': 'application/vnd.github+json'
    }
  });
  if (resp.status === 404) return [];
  if (!resp.ok) {
    throw new Error(`GitHub GET ${folderPath} ${resp.status}: ${(await resp.text()).slice(0, 120)}`);
  }
  const info = await resp.json();
  if (!Array.isArray(info)) return [];
  return info.filter((x) => x && x.type === 'file' && typeof x.name === 'string').map((x) => x.name);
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
  const alias = NEETCODE_SLUG_ALIAS[slug];

  // 步骤 1：确定 LeetCode 标准 slug (effectiveSlug)
  // 优先级：别名里的 leetcodeSlug > payload 传来的 slug（如果它在 catalog 里）> 别名里的 slug > payload slug
  let effectiveSlug = alias?.leetcodeSlug;
  if (!effectiveSlug) {
    // 如果 payload slug 在 catalog 里，它本身就是 LeetCode slug
    if (SLUG_TO_QID[slug]) {
      effectiveSlug = slug;
    } else if (alias) {
      // 别名里的 slug（NeetCode slug）对应的 LeetCode slug 需要通过 qid 反查
      const aliasQid = alias.qid;
      effectiveSlug = aliasQid ? (NC150_META[aliasQid]?.[3] || slug) : slug;
    } else {
      effectiveSlug = slug;
    }
  }

  // 步骤 2：从 effectiveSlug 反查 qid（最可靠）
  // 先试 catalog 直接映射，再试别名，最后试 payload qid
  let resolvedQid = SLUG_TO_QID[effectiveSlug] ? String(SLUG_TO_QID[effectiveSlug]) : '';
  if (!resolvedQid && alias) {
    resolvedQid = String(alias.qid);
  }
  if (!resolvedQid && qid) {
    resolvedQid = String(qid).replace(/\D/g, '');
  }

  const folderName = resolvedQid ? `${resolvedQid.padStart(4, '0')}-${effectiveSlug}` : effectiveSlug;
  const folderPath = baseDir ? `${baseDir}/${folderName}` : folderName;
  const dispName = resolvedQid ? `${resolvedQid}. ${alias?.title || title || effectiveSlug}` : (title || effectiveSlug);

  // 扩展只推送结构化数据源；README.md / docs/*.md 等派生索引一律不写，
  // 由 CI 的 tools/build_indexes.py 单一生成（见 ai-review.yml 的触发路径）。
  // 源码一律存为新的版本文件（solution-v<N>-...），永不覆盖已有文件——「最新版」由 meta 的
  // acEvents 与 tools 的 pick_code_file（取最大版本号）判定，不再靠覆盖单个 solution.<ext>。
  const remoteMeta = await fetchRemoteText(settings, `${folderPath}/meta.json`);
  const existingNames = await fetchFolderFileNames(settings, folderPath);
  // 未被远端事件认领的既有代码文件（旧 solution.<ext>、迁移后的版本文件）逐个取内容，
  // 供 buildMeta 按指纹认领，避免同内容重复上传为新版本。
  const claimedRemoteNames = new Set();
  try {
    const parsedRemote = remoteMeta ? JSON.parse(remoteMeta) : null;
    const evs = parsedRemote && Array.isArray(parsedRemote.acEvents) ? parsedRemote.acEvents : [];
    evs.forEach((e) => { if (e && e.snapshot) claimedRemoteNames.add(String(e.snapshot).split('/').pop()); });
  } catch (e) { /* meta 损坏时按无认领处理，走指纹生成新版本 */ }
  const unclaimedContents = {};
  for (const name of existingNames) {
    if (claimedRemoteNames.has(name)) continue;
    if (!/^solution[^/]*\.[^/]+$/.test(name)) continue;
    try {
      const content = await fetchRemoteText(settings, `${folderPath}/${name}`);
      if (content) unclaimedContents[name] = content;
    } catch (e) { /* 取不到内容就当不存在该候选，宁可生成新版本文件也不冒认 */ }
  }
  const meta = await buildMeta({ ...payload, qid: resolvedQid }, remoteMeta, { names: existingNames, unclaimedContents });
  // 新版本文件必须先于 meta 推送：失败重试时事件尚未入远端，版本号不会被跳号占用，也不会出现「有事件无代码」。
  let snapshotCount = 0;
  for (const snap of meta.snapshots) {
    await upsertGitHubFile(
      settings,
      `${folderPath}/${snap.pathTail}`,
      snap.code,
      `feat(lc): snapshot ${snap.pathTail.split('/').pop()} for ${dispName}`
    );
    snapshotCount += 1;
  }
  await upsertGitHubFile(
    settings,
    `${folderPath}/meta.json`,
    meta.content,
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

  return { ok: true, path: folderPath, readmeUpdated: false, indexGeneratedBy: 'ci', snapshots: snapshotCount };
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
      if (!settings.ghToken || !settings.ghOwner || settings.ghRepo) {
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

  if (msg.type === 'LC_GET_NC_CATALOG') {
    // 向 content script 提供 NeetCode 的 slug -> {qid, title} 映射，
    // 用于在 NeetCode 题目页上显示 LeetCode 题号与题名（1-1 匹配）。
    //
    // NeetCode 上的 slug 可能与 LeetCode 不同（例如 NeetCode 的
    // islands-and-treasure 对应 LeetCode 的 walls-and-gates / 286），
    // 通过 NEETCODE_SLUG_ALIAS 做额外映射。
    const map = {};
    for (const [idStr, arr] of Object.entries(NC150_META)) {
      map[arr[3]] = { qid: Number(idStr), title: arr[0] };
    }
    // 合并别名（NeetCode 特有 slug 优先）
    for (const [slug, info] of Object.entries(NEETCODE_SLUG_ALIAS)) {
      map[slug] = info;
    }
    sendResponse({ ok: true, catalog: map });
    return true;
  }

  if (msg.type === 'LC_GET_SQL50_CATALOG') {
    // 向 content script 提供 LeetCode SQL 50 的 slug -> {qid, title, topic, difficulty} 映射，
    // 用于在 LeetCode SQL 题目页上显示题目信息。
    const map = {};
    for (const [idStr, arr] of Object.entries(SQL50_META)) {
      map[arr[3]] = { qid: Number(idStr), title: arr[0], topic: arr[2], difficulty: arr[1] };
    }
    sendResponse({ ok: true, catalog: map });
    return true;
  }
});