(() => {
  if (window.__lcTrackerCleanup) window.__lcTrackerCleanup();

  const KEY = 'lc_auto_tracker_v3';
  const POS_KEY = 'lc_hud_pos_v2';
  const DELETED_LOCAL_KEY = 'lc_auto_tracker_deleted_v3';
  const IDLE_LIMIT_MS = 60 * 1000;
  const ONE_DAY_MS = 24 * 3600 * 1000;
  const WARN_20M_SEC = 20 * 60;
  const OVER_25M_SEC = 25 * 60;
  // AC 后默认不自动推送 GitHub；手动推送走弹窗「⬆️ GH」按钮（popup.js, force:true），不受此开关影响。
  const AUTO_GITHUB_PUSH_ON_AC = false;

  // NeetCode 150 slug -> {qid, title} 映射，由 background.js 的 nc150-catalog.js 提供。
  // 用于在 NeetCode 题目页上可靠显示 LeetCode 题号与题名（1-1 匹配）。
  // 按需加载：在 detectProblemMeta 中首次需要时获取，避免顶层异常导致整个模块初始化失败。
  let NEETCODE_CATALOG = null;
  let NEETCODE_CATALOG_LOADED = false;

  // LeetCode SQL 50 slug -> {qid, title, topic, difficulty} 映射，由 background.js 的 sql50-catalog.js 提供。
  // 用于在 LeetCode SQL 题目页上可靠显示题目信息。
  // 按需加载：在 detectProblemMeta 中首次需要时获取。
  let SQL50_CATALOG = null;
  let SQL50_CATALOG_LOADED = false;

  const HINT_STATES = [
    { full: '🧠 独立无提示', short: '🧠独立', bg: '#065f46', fg: '#a7f3d0' },
    { full: '💡 看Tag/思路提示', short: '💡提示', bg: '#92400e', fg: '#fef3c7' },
    { full: '📖 看题解复现', short: '📖题解', bg: '#991b1b', fg: '#fee2e2' }
  ];

  const getHintMeta = (val) => {
    const found = HINT_STATES.find((h) => h.full === val);
    return found || HINT_STATES[0];
  };


  const formatDateTime = (ts) => {
    const d = ts ? new Date(ts) : new Date();
    if (Number.isNaN(d.getTime())) return '-';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${day} ${hh}:${mm}`;
  };

  const daysBetweenDates = (d1Str, d2Str) => {
    if (!d1Str || !d2Str) return 0;
    const a = new Date(String(d1Str).slice(0, 10) + 'T00:00:00');
    const b = new Date(String(d2Str).slice(0, 10) + 'T00:00:00');
    if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
    return Math.round((b.getTime() - a.getTime()) / (24 * 3600 * 1000));
  };

  const parseRuntimeMs = (rtStr) => {
    if (!rtStr || rtStr === '-') return null;
    const m = String(rtStr).match(/([\d.]+)\s*(ms|s)/i);
    if (!m) return null;
    const val = parseFloat(m[1]);
    if (Number.isNaN(val)) return null;
    return m[2].toLowerCase() === 's' ? val * 1000 : val;
  };

  // FNV-1a 轻量指纹：AC 事件只存指纹不存代码，推送时用它核对快照代码与事件是否同源
  // （防止补录第一刷事件时把优化后的代码误标为第一刷快照）。与 background.js 的 fnv1aHex 同公式。
  const fnv1aHex = (text) => {
    let h = 0x811c9dc5;
    const s = String(text || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  };

  const parseMemMb = (memStr) => {
    if (!memStr || memStr === '-') return null;
    const m = String(memStr).match(/([\d.]+)\s*(MB|KB|GB)/i);
    if (!m) return null;
    const val = parseFloat(m[1]);
    if (Number.isNaN(val)) return null;
    const unit = m[2].toLowerCase();
    if (unit === 'gb') return val * 1024;
    if (unit === 'kb') return val / 1024;
    return val;
  };

  // 严格定义：距上一次 AC（精确时刻）不足 24 小时再 AC 只算「优化」，满 24 小时才算「复刷」。
  // 锚点 lastAcAtMs 每次 AC 都刷新（包括同一轮内的重复 AC），与里程碑计数去重解耦。
  function applyAcMilestones(entry, r, rtP, memP) {
    const nowTs = Date.now();
    const nowStr = formatDateTime(nowTs);
    const todayStr = getTodayStr();
    const prevLastAcMs = (typeof entry.lastAcAtMs === 'number' && Number.isFinite(entry.lastAcAtMs) && entry.lastAcAtMs > 0)
      ? entry.lastAcAtMs : null;
    // 本次 AC 的事件分类（供 acEvents 累加记录用）：first=首次AC / opt=24h内优化 / review=超24h复刷。
    let eventKind = null;

    // 同一轮多次 AC 只计一次里程碑（acCount/优化/复刷/首次AC），防重复提交虚增统计；
    // 最优性能水位仍在下方按每次 AC 更新。
    if (!Array.isArray(entry.acMilestoneRoundIds)) entry.acMilestoneRoundIds = [];
    const milestoneAlreadyCounted = Boolean(r.roundId && entry.acMilestoneRoundIds.includes(r.roundId));
    if (!milestoneAlreadyCounted) {
      if (!entry.firstAcAt) {
        eventKind = 'first';
        entry.firstAcAt = nowStr;
        entry.firstAcDate = todayStr;
        entry.acCount = (entry.acCount || 0) + 1;
        entry.optCount = entry.optCount || 0;
        entry.reviewRounds = entry.reviewRounds || 0;
      } else {
        entry.acCount = (entry.acCount || 1) + 1;
        let within24h;
        let gapLabel;
        if (prevLastAcMs !== null) {
          const diffMs = nowTs - prevLastAcMs;
          within24h = diffMs < ONE_DAY_MS;
          gapLabel = diffMs >= 2 * ONE_DAY_MS
            ? `隔${(diffMs / ONE_DAY_MS).toFixed(1)}天`
            : `隔${Math.max(1, Math.round(diffMs / 3600000))}小时`;
        } else {
          // 存量数据无精确时刻：同日必在 24h 内；跨日无从证明在 24h 内，按复刷兜底（仅影响升级后第一轮）。
          const baseDate = entry.lastAcDate || entry.firstAcDate || todayStr;
          const gapDays = daysBetweenDates(baseDate, todayStr);
          within24h = gapDays <= 0;
          gapLabel = `隔${gapDays}天`;
        }
        if (within24h) {
          entry.optCount = (entry.optCount || 0) + 1;
          r.acMode = '优化(24h内)';
          eventKind = 'opt';
        } else {
          entry.reviewRounds = (entry.reviewRounds || 0) + 1;
          r.acMode = `复刷(${gapLabel})`;
          eventKind = 'review';
        }
      }
      if (r.roundId) {
        entry.acMilestoneRoundIds.push(r.roundId);
        if (entry.acMilestoneRoundIds.length > 200) entry.acMilestoneRoundIds = entry.acMilestoneRoundIds.slice(-200);
      }
    }
    // 每次 AC 都刷新锚点（同轮重复 AC 也算「过去 24 小时内有 AC」）；取较晚时刻防时钟回拨缩短窗口。
    entry.lastAcDate = todayStr;
    entry.lastAcAtMs = prevLastAcMs !== null ? Math.max(prevLastAcMs, nowTs) : nowTs;

    // Dual-metric (Runtime OR Memory) best AC detection with anti-jitter thresholds:
    // - Beats % increases by > 5 percentage points, OR
    // - Absolute runtime drops by >= 10% (and at least 1ms), OR
    // - Absolute memory drops by >= 5% (and at least 0.2MB)
    const curMs = parseRuntimeMs(r.rt);
    const curMb = parseMemMb(r.mem);
    const prevBestMs = entry.bestRtMs ?? null;
    const prevBestPct = entry.bestRtPct ?? null;
    const prevBestMb = entry.bestMemMb ?? null;
    const prevBestMemPct = entry.bestMemPct ?? null;

    const isRtPctImproved = typeof rtP === 'number' && (prevBestPct === null || (rtP - prevBestPct) > 5);
    const isMemPctImproved = typeof memP === 'number' && (prevBestMemPct === null || (memP - prevBestMemPct) > 5);
    const isFasterMs = typeof curMs === 'number' && (
      prevBestMs === null ||
      (prevBestMs > 0 && curMs <= prevBestMs * 0.9 && (prevBestMs - curMs) >= 1)
    );
    const isLowerMb = typeof curMb === 'number' && (
      prevBestMb === null ||
      (prevBestMb > 0 && curMb <= prevBestMb * 0.95 && (prevBestMb - curMb) >= 0.2)
    );

    const isFirstAc = !entry.bestAcAt;
    const isAnyImproved = isRtPctImproved || isMemPctImproved || isFasterMs || isLowerMb;

    // 同轮内的后续 AC 里程碑已计过：按距上次 AC 的间隔补分类（24h 内=优化，超 24h=复刷），
    // 保证每次显著优化都有自己的事件与时间，不再被并进本轮第一刷。
    if (!eventKind) {
      eventKind = (prevLastAcMs !== null && nowTs - prevLastAcMs >= ONE_DAY_MS) ? 'review' : 'opt';
    }
    const improvedFields = [];
    if (isRtPctImproved || isFasterMs) improvedFields.push('rt');
    if (isMemPctImproved || isLowerMb) improvedFields.push('mem');

    if (isFirstAc || isAnyImproved) {
      entry.bestAcAt = nowStr;
      // Record per-dimension best watermarks so neither dimension regresses silently
      if (typeof curMs === 'number' && (prevBestMs === null || curMs < prevBestMs)) entry.bestRtMs = curMs;
      if (typeof rtP === 'number' && (prevBestPct === null || rtP > prevBestPct)) entry.bestRtPct = rtP;
      if (typeof curMb === 'number' && (prevBestMb === null || curMb < prevBestMb)) entry.bestMemMb = curMb;
      if (typeof memP === 'number' && (prevBestMemPct === null || memP > prevBestMemPct)) entry.bestMemPct = memP;
    }
    return {
      nowTs,
      nowStr,
      kind: eventKind,
      isNewRoundAc: !milestoneAlreadyCounted,
      isAnyImproved,
      improvedFields
    };
  }

  const getTodayStr = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  // 每轮一个稳定 roundId：归档后随 attempts 轮次保存在 store 里，里程碑去重与 meta 去重都靠它，
  // 不再用 sec/hist/rt 这类会变的字段当轮次身份。
  const makeRoundId = () => {
    let rnd = '';
    try { rnd = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : ''; } catch (e) {}
    if (!rnd) rnd = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    return `r-${getTodayStr()}-${rnd}`;
  };

  const makeBlankRound = () => ({
    roundId: makeRoundId(),
    date: getTodayStr(),
    updatedAt: Date.now(),
    hint: '🧠 独立无提示',
    codeStarted: false,
    runs: 0,
    submits: 0,
    ce: 0,
    re: 0,
    wa: 0,
    tle: 0,
    mle: 0,
    ok: 0,
    sec: 0,
    last: '-',
    hist: [],
    rt: '-',
    rtPct: null,
    mem: '-',
    memPct: null,
    code: '',
    lang: '',
    // 源码新鲜度：codeRoundId 是这份 code 被捕获时的轮次，AC/推送时必须与当前 roundId 一致才可用。
    codeRoundId: '',
    codeCapturedAt: 0,
    lastSubmitAt: 0,
    codeCaptureFailed: false,
    aiAnalysis: '',
    acEvents: []
  });

  // Entry-level AC milestone fields. These MUST survive normalize/restore round-trips:
  // dropping them silently reset 首次AC/最优AC/优化/复刷 stats on every page reload.
  const MILESTONE_DEFAULTS = {
    firstAcAt: '',
    firstAcDate: '',
    lastAcDate: '',
    lastAcAtMs: null,
    bestAcAt: '',
    bestRtMs: null,
    bestRtPct: null,
    bestMemMb: null,
    bestMemPct: null,
    acCount: 0,
    optCount: 0,
    reviewRounds: 0
  };

  function extractMilestones(raw) {
    const out = { ...MILESTONE_DEFAULTS };
    if (!raw || typeof raw !== 'object') return out;
    if (typeof raw.firstAcAt === 'string' && raw.firstAcAt) out.firstAcAt = raw.firstAcAt;
    if (typeof raw.firstAcDate === 'string' && raw.firstAcDate) out.firstAcDate = raw.firstAcDate;
    if (typeof raw.lastAcDate === 'string' && raw.lastAcDate) out.lastAcDate = raw.lastAcDate;
    if (typeof raw.bestAcAt === 'string' && raw.bestAcAt) out.bestAcAt = raw.bestAcAt;
    if (typeof raw.bestRtMs === 'number' && Number.isFinite(raw.bestRtMs)) out.bestRtMs = raw.bestRtMs;
    if (typeof raw.bestRtPct === 'number' && Number.isFinite(raw.bestRtPct)) out.bestRtPct = raw.bestRtPct;
    if (typeof raw.bestMemMb === 'number' && Number.isFinite(raw.bestMemMb)) out.bestMemMb = raw.bestMemMb;
    if (typeof raw.bestMemPct === 'number' && Number.isFinite(raw.bestMemPct)) out.bestMemPct = raw.bestMemPct;
    if (typeof raw.acCount === 'number' && raw.acCount > 0) out.acCount = raw.acCount;
    if (typeof raw.optCount === 'number' && raw.optCount > 0) out.optCount = raw.optCount;
    if (typeof raw.reviewRounds === 'number' && raw.reviewRounds > 0) out.reviewRounds = raw.reviewRounds;
    if (typeof raw.lastAcAtMs === 'number' && Number.isFinite(raw.lastAcAtMs) && raw.lastAcAtMs > 0) out.lastAcAtMs = raw.lastAcAtMs;
    else out.lastAcAtMs = deriveLastAcMs(raw, out.bestAcAt);
    return out;
  }

  const parseLocalDateTimeMs = (str) => {
    if (typeof str !== 'string' || !str) return null;
    const t = new Date(str.replace(' ', 'T') + ':00').getTime();
    return Number.isNaN(t) ? null : t;
  };

  // 存量 entry 没有 lastAcAtMs：用各 AC 轮的 updatedAt 与 bestAcAt 推导一次，此后每次 AC 精确刷新。
  // 推导只是迁移近似（updatedAt 可能晚于真正的 AC 时刻）。
  const deriveLastAcMs = (raw, bestAcAtStr) => {
    let best = parseLocalDateTimeMs(bestAcAtStr);
    const consider = (round) => {
      if (!round || typeof round !== 'object') return;
      const isAc = round.last === 'AC' || (Array.isArray(round.hist) && round.hist.includes('AC'));
      if (isAc && typeof round.updatedAt === 'number' && Number.isFinite(round.updatedAt) && round.updatedAt > 0) {
        if (best === null || round.updatedAt > best) best = round.updatedAt;
      }
    };
    consider(raw && raw.current);
    if (raw && Array.isArray(raw.attempts)) raw.attempts.forEach(consider);
    return best;
  };

  // "YYYY-MM-DD HH:MM" strings compare correctly lexicographically
  const earlierStr = (a, b) => (a && b ? (a <= b ? a : b) : (a || b || ''));
  const laterStr = (a, b) => (a && b ? (a >= b ? a : b) : (a || b || ''));
  const minNum = (a, b) => (a !== null && b !== null ? Math.min(a, b) : (a !== null ? a : b));
  const maxNum = (a, b) => (a !== null && b !== null ? Math.max(a, b) : (a !== null ? a : b));

  function mergeMilestones(a, b) {
    const ma = extractMilestones(a);
    const mb = extractMilestones(b);
    return {
      firstAcAt: earlierStr(ma.firstAcAt, mb.firstAcAt),
      firstAcDate: earlierStr(ma.firstAcDate, mb.firstAcDate),
      lastAcDate: laterStr(ma.lastAcDate, mb.lastAcDate),
      lastAcAtMs: maxNum(ma.lastAcAtMs, mb.lastAcAtMs),
      bestAcAt: laterStr(ma.bestAcAt, mb.bestAcAt),
      bestRtMs: minNum(ma.bestRtMs, mb.bestRtMs),
      bestRtPct: maxNum(ma.bestRtPct, mb.bestRtPct),
      bestMemMb: minNum(ma.bestMemMb, mb.bestMemMb),
      bestMemPct: maxNum(ma.bestMemPct, mb.bestMemPct),
      acCount: Math.max(ma.acCount, mb.acCount),
      optCount: Math.max(ma.optCount, mb.optCount),
      reviewRounds: Math.max(ma.reviewRounds, mb.reviewRounds)
    };
  }

  // 持久化去重集合（已处理过的 checkId / 已计过里程碑的 roundId），随 entry 存进 store 并跨重载保留。
  const normalizeIdArray = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && x))].slice(-200) : []);
  // 旧数据（加 roundId 之前存的轮次）的确定性 ID：纯内容派生（slug+date+sec+hist），不含位置段。
  // 位置段会让同一轮在 attempts（a0）与 current（current）里得到不同 ID 而重复入账，故废弃。
  // 规范化后旧格式 legacy id 在 normalizeRecord 中一律重算为该形式。
  // 注意与 background.js 的 canonicalLegacyId 保持同一公式（两处必须一致，不要单边修改）。
  const legacyRoundId = (slug, pos, r) => `legacy:${slug || '?'}:${(r && r.date) || ''}:${(r && r.sec) || 0}:${(((r && r.hist) || []).join(','))}`;
  const isLegacyRoundId = (v) => typeof v === 'string' && v.startsWith('legacy:');
  const unionIdArrays = (a, b) => normalizeIdArray([...(a || []), ...(b || [])]);

  function normalizeRecord(raw, slug = '') {
    if (!raw || typeof raw !== 'object') {
      return { qid: '', title: '', attempts: [], processedCheckIds: [], acMilestoneRoundIds: [], current: makeBlankRound(), ...MILESTONE_DEFAULTS };
    }
    if (raw.current && typeof raw.current === 'object') {
      return {
        qid: raw.qid ? String(raw.qid).trim() : '',
        title: raw.title ? String(raw.title).trim() : '',
        attempts: Array.isArray(raw.attempts) ? raw.attempts.map((a, idx) => {
          const rec = { ...makeBlankRound(), ...a };
          if (!rec.roundId || isLegacyRoundId(rec.roundId)) rec.roundId = legacyRoundId(slug, '', a);
          return rec;
        }) : [],
        processedCheckIds: normalizeIdArray(raw.processedCheckIds),
        acMilestoneRoundIds: normalizeIdArray(raw.acMilestoneRoundIds),
        ...extractMilestones(raw),
        current: {
          ...makeBlankRound(),
          ...raw.current,
          roundId: (typeof raw.current.roundId === 'string' && raw.current.roundId && !isLegacyRoundId(raw.current.roundId)) ? raw.current.roundId : legacyRoundId(slug, '', raw.current),
          codeStarted: Boolean(raw.current.codeStarted || (raw.current.sec || 0) >= 60 || (raw.current.runs || 0) > 0 || (raw.current.submits || 0) > 0),
          hint: raw.current.hint || '🧠 独立无提示',
          hist: Array.isArray(raw.current.hist) ? raw.current.hist : []
        }
      };
    }
    return {
      qid: raw.qid ? String(raw.qid).trim() : '',
      title: raw.title ? String(raw.title).trim() : '',
      attempts: [],
      processedCheckIds: normalizeIdArray(raw.processedCheckIds),
      acMilestoneRoundIds: normalizeIdArray(raw.acMilestoneRoundIds),
      ...extractMilestones(raw),
      current: {
        ...makeBlankRound(),
        roundId: (typeof raw.roundId === 'string' && raw.roundId && !isLegacyRoundId(raw.roundId)) ? raw.roundId : legacyRoundId(slug, '', raw),
        date: raw.date || getTodayStr(),
        hint: raw.hint || '🧠 独立无提示',
        runs: raw.runs || 0,
        submits: raw.submits || 0,
        ce: raw.ce || 0,
        re: raw.re || 0,
        wa: raw.wa || 0,
        ok: raw.ok || 0,
        sec: raw.sec || 0,
        last: raw.last || '-',
        hist: Array.isArray(raw.hist) ? raw.hist : [],
        rt: raw.rt || '-',
        rtPct: raw.rtPct ?? null,
        mem: raw.mem || '-',
        memPct: raw.memPct ?? null,
        acMode: raw.acMode || '',
        acEvents: Array.isArray(raw.acEvents) ? raw.acEvents : []
      }
    };
  }

  function loadStore() {
    let rawObj = {};
    try {
      rawObj = JSON.parse(localStorage.getItem(KEY) || '{}');
    } catch (e) {
      rawObj = {};
    }
    const out = {};
    for (const [slug, val] of Object.entries(rawObj)) {
      if (slug && slug !== 'default' && !(typeof deletedSlugSet !== 'undefined' && deletedSlugSet.has(slug))) {
        out[slug] = normalizeRecord(val, slug);
      }
    }
    return out;
  }

  const isRoundMeaningful = (r) => r && ((r.runs || 0) > 0 || (r.submits || 0) > 0 || (r.sec || 0) >= 5 || Boolean(r.code));

  function mergeStores(backupRaw, localMap) {
    const merged = {};
    const allSlugs = new Set([
      ...Object.keys(backupRaw || {}),
      ...Object.keys(localMap || {})
    ]);
    for (const slug of allSlugs) {
      if (!slug || slug === 'default' || deletedSlugSet.has(slug)) continue;
      const hasB = Boolean(backupRaw && backupRaw[slug]);
      const hasL = Boolean(localMap && localMap[slug]);
      if (hasB && !hasL) {
        merged[slug] = normalizeRecord(backupRaw[slug], slug);
      } else if (!hasB && hasL) {
        merged[slug] = normalizeRecord(localMap[slug], slug);
      } else {
        const b = normalizeRecord(backupRaw[slug], slug);
        const l = normalizeRecord(localMap[slug], slug);
        // attempts 按 roundId 并集（同 ID 取 updatedAt 较新者），两边各自归档的轮次都不丢。
        const attById = new Map();
        const attOrder = [];
        const pushAttempt = (a) => {
          if (!a || typeof a !== 'object') return;
          const k = a.roundId || `noid:${attOrder.length}`;
          if (!attById.has(k)) { attById.set(k, a); attOrder.push(k); }
          else if ((a.updatedAt || 0) > (attById.get(k).updatedAt || 0)) attById.set(k, a);
        };
        (b.attempts || []).forEach(pushAttempt);
        (l.attempts || []).forEach(pushAttempt);
        const attempts = attOrder.map((k) => attById.get(k));
        const bScore = (b.current.runs || 0) * 10 + (b.current.submits || 0) * 20 + (b.current.sec || 0);
        const lScore = (l.current.runs || 0) * 10 + (l.current.submits || 0) * 20 + (l.current.sec || 0);
        // current 胜者优先比 updatedAt（弹窗改 hint 会刷新它），无时间差时退回原来的分数比较。
        const localIsNewer = (l.current.updatedAt || 0) > (b.current.updatedAt || 0);
        const backupIsNewer = (b.current.updatedAt || 0) > (l.current.updatedAt || 0);
        const localWins = localIsNewer || (!backupIsNewer && lScore >= bScore);
        const chosenCur = localWins ? { ...b.current, ...l.current } : { ...l.current, ...b.current };
        // 计数只增不减、轨迹取较长，防旧快照把新进展回滚。
        ['runs', 'submits', 'ce', 're', 'wa', 'tle', 'mle', 'ok', 'sec'].forEach((k) => { chosenCur[k] = Math.max(b.current[k] || 0, l.current[k] || 0); });
        if ((l.current.hist || []).length > (b.current.hist || []).length) chosenCur.hist = l.current.hist;
        else if ((b.current.hist || []).length > (l.current.hist || []).length) chosenCur.hist = b.current.hist;
        if (!chosenCur.last || chosenCur.last === '-') chosenCur.last = (localWins ? b.current.last : l.current.last) || '-';
        if (!chosenCur.rt || chosenCur.rt === '-') chosenCur.rt = (localWins ? b.current.rt : l.current.rt) || '-';
        if (!chosenCur.mem || chosenCur.mem === '-') chosenCur.mem = (localWins ? b.current.mem : l.current.mem) || '-';
        // 代码来源与被选轮次对不上先作废，再从任一侧找同轮捕获的源码补，防拼入旧代码。
        if (chosenCur.code && chosenCur.codeRoundId && chosenCur.roundId && chosenCur.codeRoundId !== chosenCur.roundId) {
          chosenCur.code = '';
          chosenCur.codeRoundId = '';
          chosenCur.codeCapturedAt = 0;
          chosenCur.codeCaptureFailed = true;
        }
        if (!chosenCur.code) {
          const codeSrc = [l.current, b.current].find((c) => c.code && c.codeRoundId && c.codeRoundId === chosenCur.roundId);
          if (codeSrc) {
            chosenCur.code = codeSrc.code;
            chosenCur.codeRoundId = codeSrc.codeRoundId;
            chosenCur.codeCapturedAt = codeSrc.codeCapturedAt || 0;
            if (!codeSrc.codeCaptureFailed) chosenCur.codeCaptureFailed = false;
          }
        }
        if (!chosenCur.aiAnalysis && b.current.aiAnalysis) chosenCur.aiAnalysis = b.current.aiAnalysis;
        if (!chosenCur.aiAnalysis && l.current.aiAnalysis) chosenCur.aiAnalysis = l.current.aiAnalysis;
        // acEvents 按 id 并集（事件不可变快照，两边各自记录的优化都不丢）。
        {
          const evById = new Map();
          const evOrder = [];
          [b.current, l.current].forEach((c) => {
            (Array.isArray(c.acEvents) ? c.acEvents : []).forEach((e) => {
              if (!e || typeof e !== 'object' || !e.id) return;
              if (!evById.has(e.id)) { evById.set(e.id, e); evOrder.push(e.id); }
            });
          });
          chosenCur.acEvents = evOrder.map((k) => evById.get(k));
        }
        merged[slug] = {
          qid: l.qid || b.qid || '',
          title: l.title || b.title || '',
          attempts: attempts || [],
          processedCheckIds: unionIdArrays(b.processedCheckIds, l.processedCheckIds),
          acMilestoneRoundIds: unionIdArrays(b.acMilestoneRoundIds, l.acMilestoneRoundIds),
          current: chosenCur,
          ...mergeMilestones(backupRaw[slug], localMap[slug])
        };
      }
    }
    return merged;
  }

  // 已删除题目的墓碑名单（tombstone）：持久化在 localStorage，跨标签页共享，
  // 保证某个标签页的旧本地数据不会在合并时把已删题目复活。
  let deletedSlugSet = new Set();
  try {
    const rawDeleted = JSON.parse(localStorage.getItem(DELETED_LOCAL_KEY) || '[]');
    if (Array.isArray(rawDeleted)) deletedSlugSet = new Set(rawDeleted.filter((x) => typeof x === 'string' && x));
  } catch (e) {}

  function applyDeletedSlugs(list, persist = true) {
    if (!Array.isArray(list) || !list.length) return false;
    let changed = false;
    list.forEach((s) => {
      if (typeof s !== 'string' || !s) return;
      if (!deletedSlugSet.has(s)) { deletedSlugSet.add(s); changed = true; }
      if (store[s]) { delete store[s]; changed = true; }
    });
    if (persist) {
      try { localStorage.setItem(DELETED_LOCAL_KEY, JSON.stringify([...deletedSlugSet])); } catch (e) {}
    }
    return changed;
  }

  // 键排序序列化：只用来判断「两份 store 内容是否一致」，避免 key 顺序差异触发无意义回写。
  function stableStringify(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
    return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stableStringify(v[k])}`).join(',')}}`;
  }

  let store = loadStore();
  deletedSlugSet.forEach((s) => { delete store[s]; });
  let hydratingFromExtension = Object.keys(store).length === 0;
  let curSlug = '';
  let manualPaused = false;
  let idlePaused = false;
  let archiveConfirmUntil = 0;
  let restoreBannerText = '';
  let restoreBannerUntil = 0;
  let lastActivity = Date.now();
  let lastNetHit = 0;
  const seenChecks = new Set();
  const spaRetryTimers = [];

  const pendingCodeBySlug = {};
  const pendingCodeBySubId = {};
  const metaCacheBySlug = {};

  let uiState = { left: null, top: null, collapsed: false };
  try {
    const savedPos = JSON.parse(localStorage.getItem(POS_KEY) || '{}');
    if (typeof savedPos.left === 'number') uiState.left = savedPos.left;
    if (typeof savedPos.top === 'number') uiState.top = savedPos.top;
    if (typeof savedPos.collapsed === 'boolean') uiState.collapsed = savedPos.collapsed;
  } catch (e) {}

  function saveUiState() {
    try { localStorage.setItem(POS_KEY, JSON.stringify(uiState)); } catch (e) {}
  }

  const HOST = location.hostname;
  const IS_NEETCODE = HOST === 'neetcode.io';
  // NeetCode 路径示例：
  //   列表页：/problems?list=neetcode150
  //   详情页：/problems/<slug>/question?list=neetcode150
  const IS_NEETCODE_LIST = IS_NEETCODE && location.pathname === '/problems';
  const IS_NEETCODE_PROBLEM = IS_NEETCODE && Boolean(location.pathname.match(/^\/problems\/[^\/]+\/question(\?.*)?$/));

  // LeetCode / 力扣 SQL 学习计划页面检测
  // SQL 50 学习计划: /studyplan/sql50/ 或 /study-plan/sql50/
  // 个人题目页也可能是 SQL 题（通过 catalog 判断 slug 是否在 SQL50 中）
  const IS_LEETCODE = HOST === 'leetcode.com' || HOST === 'leetcode.cn';
  const IS_LEETCODE_SQL = IS_LEETCODE && (location.pathname.includes('sql') || location.pathname.startsWith('/problems/'));

  // LeetCode / 力扣：/problems/<slug>/
  // NeetCode：/problems/<slug>（详情页）或 /problems（列表页）
  const getSlug = () => {
    // 兼容 /problems/<slug>、/problems/<slug>/ 以及 /problems/<slug>/solutions 等带子路径的页
    const m = location.pathname.match(/\/problems\/([^\/]+?)(?:\/|$)/);
    return m ? m[1] : '';
  };

  // ==========================================================================
  // Code Editor Scoped Activity Detector (.monaco-editor / .cm-editor)
  // ==========================================================================
  const EDITOR_SELECTOR = '.monaco-editor, .cm-editor';
  let lastEditorSnapshot = '';
  let editorObserver = null;
  let observedEditorEl = null;

  function isInsideCodeEditor(target) {
    if (!target || !target.closest) return false;
    return Boolean(target.closest(EDITOR_SELECTOR));
  }

  function extractEditorText(editorRoot) {
    if (!editorRoot) return '';
    // Monaco renders lines inside .view-lines; CodeMirror renders inside .cm-content
    const monacoLines = editorRoot.querySelector('.view-lines');
    if (monacoLines) {
      return monacoLines.innerText || monacoLines.textContent || '';
    }
    const cmContent = editorRoot.querySelector('.cm-content');
    if (cmContent) {
      return cmContent.innerText || cmContent.textContent || '';
    }
    return editorRoot.innerText || editorRoot.textContent || '';
  }

  function markCodeActive(sourceHint) {
    lastActivity = Date.now();
    const slug = getSlug();
    if (slug && store[slug] && store[slug].current && !store[slug].current.codeStarted) {
      store[slug].current.codeStarted = true;
      store[slug].current.updatedAt = Date.now();
      save();
    }
    if (idlePaused) {
      idlePaused = false;
      draw();
    }
    void sourceHint;
  }

  function checkEditorTextDiff() {
    const editorEl = document.querySelector(EDITOR_SELECTOR);
    if (!editorEl) return false;

    if (observedEditorEl !== editorEl) {
      observedEditorEl = editorEl;
      lastEditorSnapshot = extractEditorText(editorEl);
      if (editorObserver) {
        editorObserver.disconnect();
        editorObserver = null;
      }
      if (typeof MutationObserver !== 'undefined') {
        editorObserver = new MutationObserver(() => {
          const curTxt = extractEditorText(editorEl);
          if (curTxt !== lastEditorSnapshot) {
            lastEditorSnapshot = curTxt;
            markCodeActive('mutation');
          }
        });
        editorObserver.observe(editorEl, {
          childList: true,
          subtree: true,
          characterData: true
        });
      }
      return false;
    }

    const curTxt = extractEditorText(editorEl);
    if (curTxt !== lastEditorSnapshot) {
      lastEditorSnapshot = curTxt;
      markCodeActive('poll-diff');
      return true;
    }
    return false;
  }

  const onCodeInputEvent = (e) => {
    if (!isInsideCodeEditor(e.target)) return;
    const editorEl = e.target.closest(EDITOR_SELECTOR);
    if (editorEl) {
      observedEditorEl = editorEl;
      lastEditorSnapshot = extractEditorText(editorEl);
    }
    markCodeActive(e.type);
  };

  // Listen strictly to typing/editing events inside the code editor (not global mousemove/scroll)
  const codeEditorEvents = ['keydown', 'input', 'paste', 'cut', 'compositionstart', 'compositionupdate', 'compositionend'];
  codeEditorEvents.forEach((evt) => {
    document.addEventListener(evt, onCodeInputEvent, { passive: true, capture: true });
  });

  function parseQidAndTitle(rawText) {
    if (!rawText) return null;
    const cleaned = String(rawText).replace(/\s+/g, ' ').trim();
    const m = cleaned.match(/^(\d+)\.\s*(.+)$/);
    if (m) {
      return { qid: m[1].trim(), title: m[2].trim() };
    }
    return null;
  }

  function detectProblemMeta(slug) {
    if (!slug) return false;
    const rec = store[slug];
    if (!rec) return false;

    let changed = false;

    // NeetCode：按需加载 catalog，然后做 1-1 匹配（slug -> LeetCode qid/title），
    // 避免付费题或页面标题不稳定导致题号丢失。
    if (IS_NEETCODE && !NEETCODE_CATALOG_LOADED) {
      NEETCODE_CATALOG_LOADED = true;
      try {
        chrome.runtime.sendMessage({ type: 'LC_GET_NC_CATALOG' }).then((res) => {
          if (res && res.ok && res.catalog) {
            NEETCODE_CATALOG = res.catalog;
            // catalog 加载完成后，重新触发一次 meta 检测以应用映射
            detectProblemMeta(slug);
          }
        }).catch(() => {});
      } catch (e) {}
    }
    if (IS_NEETCODE && NEETCODE_CATALOG && NEETCODE_CATALOG[slug]) {
      const cat = NEETCODE_CATALOG[slug];
      // NeetCode catalog 是 slug -> LeetCode qid/title/leetcodeSlug 的权威 1-1 映射，
      // 优先级高于页面标题推测（页面标题可能是 NeetCode 站内显示名，不等于 LeetCode 官方题名）。
      if (cat.qid && rec.qid !== String(cat.qid)) { rec.qid = String(cat.qid); changed = true; }
      if (cat.title && rec.title !== cat.title) { rec.title = cat.title; changed = true; }
      // 记录 LeetCode 标准 slug，用于 GitHub 推送时的文件夹命名
      if (cat.leetcodeSlug && rec.leetcodeSlug !== cat.leetcodeSlug) { rec.leetcodeSlug = cat.leetcodeSlug; changed = true; }
    }

    // LeetCode SQL 50：按需加载 catalog，做 1-1 匹配（slug -> qid/title/topic/difficulty）
    if (IS_LEETCODE_SQL && !SQL50_CATALOG_LOADED) {
      SQL50_CATALOG_LOADED = true;
      try {
        chrome.runtime.sendMessage({ type: 'LC_GET_SQL50_CATALOG' }).then((res) => {
          if (res && res.ok && res.catalog) {
            SQL50_CATALOG = res.catalog;
            detectProblemMeta(slug); // 重新检测，此时 catalog 已加载
          }
        }).catch(() => {});
      } catch (e) {}
    }
    // catalog 已加载时直接匹配（异步加载完成后会通过递归调用走到这里）
    if (IS_LEETCODE_SQL && SQL50_CATALOG && SQL50_CATALOG[slug]) {
      const cat = SQL50_CATALOG[slug];
      // SQL 50 catalog 是 slug -> qid/title/topic/difficulty 的权威映射
      if (cat.qid && rec.qid !== String(cat.qid)) { rec.qid = String(cat.qid); changed = true; }
      if (cat.title && rec.title !== cat.title) { rec.title = cat.title; changed = true; }
      // 记录 topic 和 difficulty 供显示用
      if (cat.topic && !rec.topic) { rec.topic = cat.topic; changed = true; }
      if (cat.difficulty && !rec.difficulty) { rec.difficulty = cat.difficulty; changed = true; }
    }

    // SQL 页面且 catalog 尚未加载：跳过后续 fallback 逻辑，等异步加载完成后再通过递归检测
    if (IS_LEETCODE_SQL && !SQL50_CATALOG) {
      return changed;
    }

    const cached = metaCacheBySlug[slug];
    if (cached) {
      if (cached.qid && rec.qid !== cached.qid) {
        rec.qid = cached.qid;
        changed = true;
      }
      if (cached.title && (!rec.title || rec.title === slug)) {
        rec.title = cached.title;
        changed = true;
      }
    }

    if (!rec.qid || !rec.title || rec.title === slug) {
      const links = document.querySelectorAll(`a[href*="/problems/${slug}"]`);
      for (const a of links) {
        const parsed = parseQidAndTitle(a.textContent);
        if (parsed) {
          if (!rec.qid) { rec.qid = parsed.qid; changed = true; }
          if (!rec.title || rec.title === slug) { rec.title = parsed.title; changed = true; }
          break;
        }
      }
    }

    if (!rec.qid || !rec.title || rec.title === slug) {
      const selectors = IS_NEETCODE
        ? ['h1', '[class*="title"]', 'a[href*="leetcode.com/problems"]']
        : ['[data-cy="question-title"]', '.text-title-large', 'div[class*="title"] a[href*="/problems/"]', 'h1', 'h4'];
      for (const sel of selectors) {
        const nodes = document.querySelectorAll(sel);
        for (const el of nodes) {
          const parsed = parseQidAndTitle(el.textContent);
          if (parsed) {
            if (!rec.qid) { rec.qid = parsed.qid; changed = true; }
            if (!rec.title || rec.title === slug) { rec.title = parsed.title; changed = true; }
            break;
          }
        }
        if (rec.qid && rec.title && rec.title !== slug) break;
      }
    }

    if ((!rec.qid || !rec.title || rec.title === slug) && document.title) {
      let rawTitle = document.title
        // 去掉常见站点/练习后缀：| NeetCode、- Practice LeetCode 286 等
        .replace(/\s*[-–|]\s*(LeetCode|力扣|NeetCode|Practice).*$/gi, '')
        .trim();

      // NeetCode 标题可能形如 "Islands and Treasure - Practice LeetCode 286"
      // 尝试从末尾提取题号作为 qid
      const qidFromTail = rawTitle.match(/\b(\d{1,5})\s*$/);
      if (qidFromTail && !rec.qid) {
        rec.qid = qidFromTail[1];
        changed = true;
        rawTitle = rawTitle.replace(/\s*\d{1,5}\s*$/, '').replace(/\s*[-–]\s*$/, '').trim();
      }

      const parsed = parseQidAndTitle(rawTitle);
      if (parsed) {
        if (!rec.qid) { rec.qid = parsed.qid; changed = true; }
        if (!rec.title || rec.title === slug) { rec.title = parsed.title; changed = true; }
      } else if (rawTitle && rawTitle.toLowerCase() !== 'leetcode' && rawTitle !== '力扣' && (!rec.title || rec.title === slug)) {
        rec.title = rawTitle;
        changed = true;
      }
    }

    if (rec.qid || (rec.title && rec.title !== slug)) {
      metaCacheBySlug[slug] = { qid: rec.qid || '', title: rec.title || '' };
    }
    return changed;
  }

  function scheduleSpaMetaRetries(slug) {
    while (spaRetryTimers.length) {
      clearTimeout(spaRetryTimers.pop());
    }
    if (!slug) return;
    [250, 900, 2200, 4500].forEach((delay) => {
      const tid = setTimeout(() => {
        if (getSlug() !== slug) return;
        const updated = detectProblemMeta(slug);
        if (updated) {
          save();
          draw();
        }
      }, delay);
      spaRetryTimers.push(tid);
    });
  }

  function getEntry(slug) {
    if (!store[slug]) {
      store[slug] = { qid: '', title: '', firstAcAt: '', firstAcDate: '', lastAcDate: '', lastAcAtMs: null, bestAcAt: '', bestRtMs: null, bestRtPct: null, bestMemMb: null, bestMemPct: null, acCount: 0, optCount: 0, reviewRounds: 0, attempts: [], processedCheckIds: [], acMilestoneRoundIds: [], current: makeBlankRound() };
      // Ensure new entries are saved immediately
      save();
    }
    detectProblemMeta(slug);
    return store[slug];
  }

  function broadcastSync() {
    if (hydratingFromExtension) return;
    try {
      if (Object.keys(store).length > 0) {
        window.dispatchEvent(new CustomEvent('lc-tracker-sync', { detail: JSON.stringify(store) }));
      }
    } catch (e) {}
  }

  let storageWarned = false;
  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(store));
    } catch (e) {
      // QuotaExceededError 等：此前被空 catch 吞掉，用户完全无感知地丢数据。
      if (!storageWarned) {
        storageWarned = true;
        console.warn('[LC Tracker] localStorage 写入失败（可能已超出配额）:', e);
        restoreBannerText = '⚠️存储已满，导出备份!';
        restoreBannerUntil = Date.now() + 15000;
        try { draw(); } catch (e2) {}
      }
    }
    broadcastSync();
  }

  const wasCacheEmpty = Object.keys(store).length === 0;
  setTimeout(() => {
    window.dispatchEvent(new CustomEvent('lc-tracker-need-restore', {
      detail: { silent: !wasCacheEmpty }
    }));
  }, 180);

  const hydrateUnlockTimer = setTimeout(() => {
    const wasHydrating = hydratingFromExtension;
    hydratingFromExtension = false;
    // 即使恢复已提前结束（hydrating 已为 false），只要本地有数据就在 1.5s 时把 store 推到 chrome.storage，
    // 保证之后在别的标签页开弹窗也能直接读到，而不是依赖弹窗 ping 那一刻的时序。
    if (wasHydrating || Object.keys(store).length > 0) broadcastSync();
  }, 1500);

  const onPing = () => {
    hydratingFromExtension = false;
    broadcastSync();
  };

  const onRestoreEmpty = (e) => {
    try {
      const detail = typeof (e && e.detail) === 'string' ? JSON.parse(e.detail) : (e && e.detail);
      if (detail && Array.isArray(detail.deletedSlugs) && applyDeletedSlugs(detail.deletedSlugs)) {
        try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (err) {}
      }
    } catch (err) {}
    hydratingFromExtension = false;
  };

  const onRestore = (e) => {
    try {
      const detail = typeof e.detail === 'string' ? JSON.parse(e.detail) : e.detail;
      const incoming = detail && detail.store ? detail.store : detail;
      const replaceMode = Boolean(detail && detail.replace);
      const silentMode = Boolean(detail && detail.silent);

      if (incoming && typeof incoming === 'object') {
        if (detail && Array.isArray(detail.deletedSlugs)) applyDeletedSlugs(detail.deletedSlugs);
        const beforeCount = Object.keys(store).filter((k) => {
          const ent = store[k];
          return ent && (isRoundMeaningful(ent.current) || (ent.attempts && ent.attempts.length > 0));
        }).length;

        if (replaceMode) {
          const next = {};
          for (const [slug, val] of Object.entries(incoming)) {
            if (slug && slug !== 'default' && !deletedSlugSet.has(slug)) next[slug] = normalizeRecord(val, slug);
          }
          store = next;
        } else {
          store = mergeStores(incoming, store);
        }

        const afterCount = Object.keys(store).filter((k) => {
          const ent = store[k];
          return ent && (isRoundMeaningful(ent.current) || (ent.attempts && ent.attempts.length > 0));
        }).length;

        hydratingFromExtension = false;
        localStorage.setItem(KEY, JSON.stringify(store));
        broadcastSync();

        if (!silentMode && afterCount > beforeCount) {
          restoreBannerText = `♻️已恢复${afterCount}题`;
          restoreBannerUntil = Date.now() + 5000;
        }
        draw();
      }
    } catch (err) {
      hydratingFromExtension = false;
    }
  };

  // 跨标签页同步：别的标签页 save() 写 localStorage 时，本标签页收到 storage 事件并合并，
  // 不再各持一份旧快照互盖。合并结果与来源相同则不回写，避免标签页间来回写循环。
  const onExternalStorage = (e) => {
    try {
      if (e.key === DELETED_LOCAL_KEY) {
        if (e.newValue && applyDeletedSlugs(JSON.parse(e.newValue), false)) {
          try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (err) {}
          draw();
        }
        return;
      }
      if (e.key !== KEY || !e.newValue) return;
      const incoming = JSON.parse(e.newValue);
      if (!incoming || typeof incoming !== 'object') return;
      if (stableStringify(incoming) === stableStringify(store)) return;
      const merged = mergeStores(incoming, store);
      deletedSlugSet.forEach((s) => { delete merged[s]; });
      if (stableStringify(merged) === stableStringify(store)) return;
      store = merged;
      hydratingFromExtension = false;
      try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (err) {}
      broadcastSync();
      draw();
    } catch (err) {}
  };

  window.addEventListener('lc-tracker-ping', onPing);
  window.addEventListener('lc-tracker-restore', onRestore);
  window.addEventListener('lc-tracker-restore-empty', onRestoreEmpty);
  window.addEventListener('storage', onExternalStorage);

  if (!window.__lcSpaHooked) {
    window.__lcSpaHooked = true;
    const origPush = history.pushState;
    const origReplace = history.replaceState;
    history.pushState = function (...args) {
      const ret = origPush.apply(this, args);
      window.dispatchEvent(new Event('lc-spa-nav'));
      return ret;
    };
    history.replaceState = function (...args) {
      const ret = origReplace.apply(this, args);
      window.dispatchEvent(new Event('lc-spa-nav'));
      return ret;
    };
    window.addEventListener('popstate', () => window.dispatchEvent(new Event('lc-spa-nav')));
  }

  const onSpaNav = () => {
    const slug = getSlug();
    if (slug && slug !== curSlug) {
      curSlug = slug;
      observedEditorEl = null;
      lastEditorSnapshot = '';
      getEntry(slug);
      scheduleSpaMetaRetries(slug);
      lastActivity = Date.now();
      idlePaused = false;
      draw();
    }
  };
  window.addEventListener('lc-spa-nav', onSpaNav);

  function bumpCount(type, fromNet) {
    const slug = getSlug();
    if (!slug) return;
    const now = Date.now();
    if (!fromNet && now - lastNetHit < 1500) return;
    if (fromNet) lastNetHit = now;
    const entry = getEntry(slug);
    entry.current.date = getTodayStr();
    entry.current.updatedAt = Date.now();
    entry.current.codeStarted = true;
    lastActivity = Date.now();
    idlePaused = false;
    entry.current[type] += 1;
    save();
    draw();
  }

  function recordOutcome(isRun, data, checkId) {
    const slug = getSlug();
    if (!slug) return;
    const code = data.status_code;
    const msg = data.status_msg || '';
    const entry = getEntry(slug);
    const r = entry.current;
    // 持久化去重：同一 check 已处理过（哪怕页面重载后轮询重放）直接跳过，不重复记 hist/里程碑。
    if (checkId) {
      if (!Array.isArray(entry.processedCheckIds)) entry.processedCheckIds = [];
      if (entry.processedCheckIds.includes(checkId)) return;
      entry.processedCheckIds.push(checkId);
      if (entry.processedCheckIds.length > 200) entry.processedCheckIds = entry.processedCheckIds.slice(-200);
    }
    r.date = getTodayStr();
    r.updatedAt = Date.now();
    let tag = 'ERR';

    if (code === 20 || msg === 'Compile Error') {
      r.ce += 1;
      tag = 'CE';
    } else if (code === 15 || msg === 'Runtime Error') {
      r.re += 1;
      tag = 'RE';
    } else if (code === 14 || msg === 'Time Limit Exceeded') {
      r.tle += 1;
      tag = 'TLE';
    } else if (code === 12 || msg === 'Memory Limit Exceeded') {
      r.mle += 1;
      tag = 'MLE';
    } else if (code === 10 || data.correct_answer === true || msg === 'Accepted') {
      if (isRun) {
        r.ok += 1;
        tag = 'OK';
      } else {
        tag = 'AC';
        const rawRt = String(data.status_runtime ?? data.runtimeDisplay ?? '').replace(/\s+/g, '');
        const rawRtPct = data.runtime_percentile ?? data.runtimePercentile;
        const rtP = typeof rawRtPct === 'number' ? Math.round(rawRtPct) : null;
        if (rawRt && rawRt !== 'N/A') {
          r.rt = rtP !== null ? `${rawRt} (${rtP}%)` : rawRt;
          r.rtPct = rtP;
        }

        const rawMem = String(data.status_memory ?? data.memoryDisplay ?? '').replace(/\s+/g, '');
        const rawMemPct = data.memory_percentile ?? data.memoryPercentile;
        const memP = typeof rawMemPct === 'number' ? Math.round(rawMemPct) : null;
        if (rawMem && rawMem !== 'N/A') {
          r.mem = memP !== null ? `${rawMem} (${memP}%)` : rawMem;
          r.memPct = memP;
        }

        const acInfo = applyAcMilestones(entry, r, rtP, memP);
        // 累加记录：本轮首次 AC 或性能显著提升（阈值见 applyAcMilestones）时，
        // 在轮次上追加一条不可变的 acEvents 事件（独立时间戳 + 当时 rt/mem/sec 快照）。
        // 普通重复 AC 只更新本轮遥测、不进事件表，避免事件被抖动刷爆。
        if (acInfo && (acInfo.isNewRoundAc || acInfo.isAnyImproved)) {
          if (!Array.isArray(r.acEvents)) r.acEvents = [];
          const evId = `${r.roundId || 'noround'}:ac:${acInfo.nowTs}`;
          if (!r.acEvents.some((e) => e && e.id === evId)) {
            r.acEvents.push({
              id: evId,
              roundId: r.roundId || '',
              kind: acInfo.kind || 'first',
              at: acInfo.nowStr,
              atMs: acInfo.nowTs,
              date: getTodayStr(),
              rt: r.rt || '-',
              mem: r.mem || '-',
              rtPct: rtP,
              memPct: memP,
              sec: r.sec || 0,
              // 累计计数快照：README 分段行用相邻事件之差得到本段的编译/提交/报错次数（精确口径）
              runs: r.runs || 0,
              ce: r.ce || 0,
              re: r.re || 0,
              wa: r.wa || 0,
              submits: r.submits || 0,
              // histLen = 本次 AC 在 hist 中的结束位置（1-based，含当前这次 AC；此刻 tag 尚未 push）
              histLen: (Array.isArray(r.hist) ? r.hist.length : 0) + 1,
              hint: r.hint || '',
              lang: r.lang || '',
              codeHash: r.code ? fnv1aHex(r.code) : '',
              improved: acInfo.improvedFields || []
            });
            if (r.acEvents.length > 200) r.acEvents = r.acEvents.slice(-200);
          }
        }

        // 只接受本轮捕获的源码：按 submission_id 命中的快照最可信；slug 快照仅当它就是本次提交捕获
        // （capturedAt 不早于 lastSubmitAt、且与 r.code 同源）时才用。用过即删，防同一份快照被下一轮 AC 复用。
        const subSnap = checkId ? pendingCodeBySubId[checkId] : null;
        const slugSnap = pendingCodeBySlug[slug];
        const snapForThisRound = (s) => Boolean(s && s.code && r.roundId && s.roundId === r.roundId);
        let usableSnap = null;
        if (snapForThisRound(subSnap)) {
          usableSnap = subSnap;
        } else if (snapForThisRound(slugSnap) && slugSnap.code === r.code && r.codeRoundId === r.roundId
          && slugSnap.capturedAt === r.codeCapturedAt && slugSnap.capturedAt >= (r.lastSubmitAt || 0)) {
          usableSnap = slugSnap;
        }
        if (usableSnap) {
          r.code = usableSnap.code;
          r.lang = usableSnap.lang || r.lang || 'cpp';
          r.codeRoundId = r.roundId;
          r.codeCapturedAt = usableSnap.capturedAt || r.codeCapturedAt || 0;
          r.codeCaptureFailed = false;
          if (checkId) delete pendingCodeBySubId[checkId];
          if (pendingCodeBySlug[slug] === usableSnap) delete pendingCodeBySlug[slug];
        } else {
          // 抓不到本次提交源码：清空代码并报错提示，拒绝把上一轮/旧版代码静默推上去。
          r.codeCaptureFailed = true;
          r.code = '';
          r.codeRoundId = '';
          r.codeCapturedAt = 0;
          restoreBannerText = '⚠️未捕获本次源码，已拒绝推送';
          restoreBannerUntil = Date.now() + 15000;
          console.warn('[LC Tracker] AC 时未捕获到本次提交源码，已清空代码并拒绝推送，请重新 Submit:', slug);
        }
        if (data.question_id && !entry.qid) {
          entry.qid = String(data.question_id);
        }
        detectProblemMeta(slug);
      }
    } else if (code === 11 || data.correct_answer === false || msg === 'Wrong Answer') {
      r.wa += 1;
      const passed = data.total_correct !== undefined && data.total_correct !== null ? Number(data.total_correct) : NaN;
      const total = data.total_testcases !== undefined && data.total_testcases !== null ? Number(data.total_testcases) : NaN;
      if (!isRun && Number.isFinite(passed) && Number.isFinite(total) && total > 0) {
        tag = `WA(${passed}/${total})`;
      } else {
        tag = 'WA';
      }
    }

    r.last = tag;
    r.hist.push(tag);
    save();
    draw();

    if (AUTO_GITHUB_PUSH_ON_AC && !isRun && tag === 'AC' && r.code && !r.codeCaptureFailed) {
      const roundNum = (entry.attempts ? entry.attempts.length : 0) + 1;
      // 使用 LeetCode 标准 slug（如果有 leetcodeSlug 则用它，否则用原 slug）
      const effectiveSlug = entry.leetcodeSlug || slug;
      window.dispatchEvent(new CustomEvent('lc-tracker-ac-push', {
        detail: JSON.stringify({
          slug: effectiveSlug,
          qid: entry.qid || '',
          title: entry.title || effectiveSlug,
          roundNum,
          current: r,
          attempts: entry.attempts || [],
          fullStore: store
        })
      }));
    }
  }

  function captureSubmittedBody(url, bodyStr) {
    if (!url || typeof bodyStr !== 'string') return;
    try {
      const parsed = JSON.parse(bodyStr);
      if (!parsed) return null;

      let code, lang, qid;
      const isNeetCode = url.includes('/api/executeCodeFunctionHttp');

      if (isNeetCode) {
        // NeetCode 结构: { data: { rawCode, lang, problemId } }
        const data = parsed && parsed.data ? parsed.data : {};
        if (typeof data.rawCode !== 'string') return null;
        code = data.rawCode;
        lang = data.lang || 'cpp';
        qid = data.problemId ? String(data.problemId) : '';
      } else {
        // LeetCode 结构: { typed_code, lang, question_id }
        if (!url.includes('/submit') || typeof parsed.typed_code !== 'string') return null;
        code = parsed.typed_code;
        lang = parsed.lang || 'cpp';
        qid = parsed.question_id ? String(parsed.question_id) : '';
      }

      const slug = getSlug();
      const entry = slug ? getEntry(slug) : null;
      const capturedAt = Date.now();
      const snap = {
        code,
        lang,
        qid,
        roundId: (entry && entry.current && entry.current.roundId) || '',
        capturedAt
      };
      if (slug && entry) {
        pendingCodeBySlug[slug] = snap;
        entry.current.code = snap.code;
        entry.current.lang = snap.lang;
        entry.current.codeRoundId = snap.roundId;
        entry.current.codeCapturedAt = capturedAt;
        entry.current.codeCaptureFailed = false;
        if (snap.qid && !entry.qid) entry.qid = snap.qid;
      }
      console.log('[LC Auto Tracker] captured submit body:', isNeetCode ? 'neetcode' : 'leetcode', { slug, qid, codeLen: code.length });
      return snap;
    } catch (e) {}
    return null;
  }

  function inspectGraphqlMetadata(gqlData) {
    try {
      const q = gqlData && gqlData.data && gqlData.data.question;
      if (!q || typeof q !== 'object') return;
      const qSlug = q.titleSlug || getSlug();
      const qid = q.questionFrontendId || q.questionId || '';
      const title = q.translatedTitle || q.title || '';
      if (qSlug && (qid || title)) {
        metaCacheBySlug[qSlug] = {
          qid: qid ? String(qid).trim() : '',
          title: q.title ? String(q.title).trim() : String(title).trim()
        };
        if (store[qSlug]) {
          let updated = false;
          if (metaCacheBySlug[qSlug].qid && !store[qSlug].qid) {
            store[qSlug].qid = metaCacheBySlug[qSlug].qid;
            updated = true;
          }
          if (metaCacheBySlug[qSlug].title && (!store[qSlug].title || store[qSlug].title === qSlug)) {
            store[qSlug].title = metaCacheBySlug[qSlug].title;
            updated = true;
          }
          if (updated) save();
        }
      }
    } catch (e) {}
  }

  window.__lcInspectUrl = (url, bodyStr) => {
    if (typeof url !== 'string') return null;
    if (url.includes('/interpret_solution') || url.includes('/api/runCodeFunctionHttp')) {
      bumpCount('runs', true);
      console.log('[LC Auto Tracker] bump runs:', url);
    } else if (url.includes('/submit') || url.includes('/api/executeCodeFunctionHttp')) {
      bumpCount('submits', true);
      console.log('[LC Auto Tracker] bump submits:', url);
      const submitSlug = getSlug();
      const submitEntry = submitSlug ? getEntry(submitSlug) : null;
      if (submitEntry) submitEntry.current.lastSubmitAt = Date.now();
      const snap = captureSubmittedBody(url, bodyStr);
      if (submitEntry && !snap) {
        // 本次提交体没抓到（含 Request 对象 body 等情形）：作废旧代码的来源标记，
        // 随后 AC 回调里对不上快照就会清空代码并拒绝推送，宁可报错也不推旧代码。
        submitEntry.current.codeCaptureFailed = true;
        submitEntry.current.codeRoundId = '';
      }
      return snap;
    }
    return null;
  };

  window.__lcRecordCheck = (url, data) => {
    if (data && data.state === 'SUCCESS') {
      const m = url.match(/\/submissions\/detail\/([^\/]+)\/check/);
      const checkId = m ? m[1] : url;
      if (!seenChecks.has(checkId)) {
        // 上限保护：淘汰最旧条目（FIFO），不整表清空——清空会让在飞的重复 check 响应被二次处理。
        while (seenChecks.size > 400) {
          const oldest = seenChecks.values().next().value;
          if (oldest === undefined) break;
          seenChecks.delete(oldest);
        }
        seenChecks.add(checkId);
        const isRun = checkId.startsWith('runcode_') || Boolean(data.interpret_id);
        recordOutcome(isRun, data, checkId);
      }
    }
  };

  // NeetCode 判题结果返回结构：
  // { data: [{ token, status: { id, description: "Accepted" }, time, memory, ... }] }
  window.__lcRecordNeetCodeResult = (url, data) => {
    console.log('[LC Tracker] __lcRecordNeetCodeResult called:', url, !!data, data ? Object.keys(data) : null);
    if (!data || !data.data) {
      console.log('[LC Tracker] __lcRecordNeetCodeResult: data invalid, returning');
      return;
    }
    const slug = getSlug();
    if (!slug) {
      console.log('[LC Tracker] __lcRecordNeetCodeResult: no slug, returning');
      return;
    }
    const entry = getEntry(slug);
    const r = entry.current;
    r.date = getTodayStr();
    r.updatedAt = Date.now();

    // NeetCode 判题结果返回体可能有两种结构：
    // 1) { data: [{ token, status, ... }] }      数组结构（轮询/历史）
    // 2) { data: { token, status, ... } }        对象结构（单次提交结果）
    const items = Array.isArray(data.data) ? data.data : [data.data];

    for (const item of items) {
      if (!item || !item.status) continue;
      const desc = String(item.status.description || '').toLowerCase();
      let tag = 'ERR';

      // 去重：同一 token 已处理过（页面重载后轮询重放也不会重复计 hist/里程碑）
      const token = item.token;
      if (token) {
        if (!Array.isArray(entry.processedCheckIds)) entry.processedCheckIds = [];
        if (entry.processedCheckIds.includes(token)) continue;
        entry.processedCheckIds.push(token);
        if (entry.processedCheckIds.length > 200) entry.processedCheckIds = entry.processedCheckIds.slice(-200);
      }

      if (desc.includes('accepted')) {
        tag = 'AC';
      } else if (desc.includes('wrong answer')) {
        tag = 'WA';
        r.wa += 1;
      } else if (desc.includes('time limit')) {
        tag = 'TLE';
        r.tle += 1;
      } else if (desc.includes('runtime error')) {
        tag = 'RE';
        r.re += 1;
      } else if (desc.includes('memory limit')) {
        tag = 'MLE';
        r.mle += 1;
      } else if (desc.includes('compile error') || desc.includes('compilation error')) {
        tag = 'CE';
        r.ce += 1;
      } else {
        // 未知状态，不计入计数，只记 last
      }

      r.last = tag;
      r.hist.push(tag);
      console.log('[LC Tracker] neetcode result:', tag, '| desc:', desc, '| token:', token, '| slug:', slug);

      // 解析性能数据（对象结构时更完整）
      const timeSec = item.time ? parseFloat(item.time) : null;
      const memKb = item.memory ? parseInt(item.memory, 10) : null;
      const pct = item.percentile !== undefined ? item.percentile : (item.userSubmission?.percentile);
      if (tag === 'AC') {
        const rtP = typeof pct === 'number' ? Math.round(pct) : null;
        if (timeSec !== null) {
          r.rt = rtP !== null ? `${(timeSec * 1000).toFixed(0)}ms (${rtP}%)` : `${(timeSec * 1000).toFixed(0)}ms`;
          r.rtPct = rtP;
        }
        if (memKb !== null) {
          const memP = typeof pct === 'number' ? Math.round(pct) : null;
          r.mem = memP !== null ? `${(memKb / 1024).toFixed(1)}MB (${memP}%)` : `${(memKb / 1024).toFixed(1)}MB`;
          r.memPct = memP;
        }

        const acInfo = applyAcMilestones(entry, r, rtP, memP);
        if (acInfo && (acInfo.isNewRoundAc || acInfo.isAnyImproved)) {
          if (!Array.isArray(r.acEvents)) r.acEvents = [];
          const evId = `${r.roundId || 'noround'}:ac:${Date.now()}`;
          if (!r.acEvents.some((e) => e && e.id === evId)) {
            r.acEvents.push({
              id: evId,
              roundId: r.roundId || '',
              kind: acInfo.kind || 'first',
              at: getTodayStr(),
              atMs: Date.now(),
              date: getTodayStr(),
              rt: r.rt || '-',
              mem: r.mem || '-',
              rtPct: rtP,
              memPct: memP || null,
              sec: r.sec || 0,
              runs: r.runs || 0,
              ce: r.ce || 0,
              re: r.re || 0,
              wa: r.wa || 0,
              submits: r.submits || 0,
              histLen: (Array.isArray(r.hist) ? r.hist.length : 0) + 1,
              hint: r.hint || '',
              lang: r.lang || '',
              codeHash: r.code ? fnv1aHex(r.code) : '',
              improved: acInfo.improvedFields || []
            });
            if (r.acEvents.length > 200) r.acEvents = r.acEvents.slice(-200);
          }
        }

        // 用 slug 快照恢复本次提交的源码（来自 /api/executeCodeFunctionHttp 抓取）
        const slugSnap = pendingCodeBySlug[slug];
        const snapForThisRound = (s) => Boolean(s && s.code && r.roundId && s.roundId === r.roundId);
        if (snapForThisRound(slugSnap) && slugSnap.code === r.code && r.codeRoundId === r.roundId
          && slugSnap.capturedAt === r.codeCapturedAt && slugSnap.capturedAt >= (r.lastSubmitAt || 0)) {
          r.code = slugSnap.code;
          r.lang = slugSnap.lang || r.lang || 'cpp';
          r.codeRoundId = r.roundId;
          r.codeCapturedAt = slugSnap.capturedAt || r.codeCapturedAt || 0;
          r.codeCaptureFailed = false;
          if (pendingCodeBySlug[slug] === slugSnap) delete pendingCodeBySlug[slug];
        } else {
          r.codeCaptureFailed = true;
          r.code = '';
          r.codeRoundId = '';
          r.codeCapturedAt = 0;
          restoreBannerText = '⚠️未捕获本次源码，已拒绝推送';
          restoreBannerUntil = Date.now() + 15000;
          console.warn('[LC Tracker] AC 时未捕获到本次提交源码，已清空代码并拒绝推送，请重新 Submit:', slug);
        }
      }
    }
    save();
    draw();
  };

  if (!window.__lcNetHooked) {
    window.__lcNetHooked = true;
    const origFetch = window.fetch;
    if (origFetch) {
      window.fetch = async function (...args) {
        const req = args[0];
        const init = args[1] || {};
        const url = typeof req === 'string' ? req : (req && req.url) || '';
        const bodyStr = typeof init.body === 'string' ? init.body : '';
        const snap = window.__lcInspectUrl ? window.__lcInspectUrl(url, bodyStr) : null;

        const res = await origFetch.apply(this, args);

        if (url.includes('/graphql')) {
          try {
            res.clone().json().then((gData) => inspectGraphqlMetadata(gData)).catch(() => {});
          } catch (e) {}
        }

        if (url.includes('/submit') && snap) {
          try {
            res.clone().json().then((subData) => {
              if (subData && subData.submission_id) {
                pendingCodeBySubId[String(subData.submission_id)] = snap;
              }
            }).catch(() => {});
          } catch (e) {}
        }

        if (url.includes('/submissions/detail/') && url.includes('/check/')) {
          try {
            res.clone().json().then((data) => {
              if (window.__lcRecordCheck) window.__lcRecordCheck(url, data);
            }).catch(() => {});
          } catch (e) {}
        }

        // NeetCode 判题结果：返回体结构为 { data: { token, status, ... } } 或 { data: [...] }
        // 解析 URL 后检查 hostname，兼容相对路径（如 /api/executeCodeFunctionHttp）
        let neetcodeHost = false;
        try {
          const parsedUrl = new URL(url, location.origin);
          neetcodeHost = parsedUrl.hostname === 'neetcode.io';
        } catch (e) {
          neetcodeHost = url.includes('neetcode.io') && !url.includes('google-analytics');
        }
        if (neetcodeHost) {
          console.log('[LC Tracker] fetch response:', url);
          try {
            res.clone().json().then((data) => {
              console.log('[LC Tracker] neetcode api response:', url, JSON.stringify(data).slice(0, 300));
              if (window.__lcRecordNeetCodeResult) window.__lcRecordNeetCodeResult(url, data);
            }).catch((e) => {
              console.log('[LC Tracker] neetcode api json parse failed:', url, e);
            });
          } catch (e) {
            console.log('[LC Tracker] neetcode api clone failed:', url, e);
          }
        }
        return res;
      };
    }

    const origOpen = XMLHttpRequest.prototype.open;
    const origSend = XMLHttpRequest.prototype.send;
    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
      this.__lcUrl = url;
      return origOpen.call(this, method, url, ...rest);
    };
    XMLHttpRequest.prototype.send = function (body) {
      if (this.__lcUrl && window.__lcInspectUrl) {
        window.__lcInspectUrl(this.__lcUrl, typeof body === 'string' ? body : '');
      }
      // 拦截 XHR 响应，用于 NeetCode 判题结果（如果结果查询用 XHR 而非 fetch）
      const xhr = this;
      const url = xhr.__lcUrl || '';
      let xhrNeetcodeHost = false;
      try {
        xhrNeetcodeHost = new URL(url, location.origin).hostname === 'neetcode.io';
      } catch (e) {
        xhrNeetcodeHost = url.includes('neetcode.io') && !url.includes('google-analytics');
      }
      if (xhrNeetcodeHost) {
        const origOnLoad = xhr.onload;
        xhr.onload = function (...args) {
          try {
            const text = xhr.responseText || '';
            if (text) {
              const data = JSON.parse(text);
              console.log('[LC Tracker] xhr neetcode response:', url, JSON.stringify(data).slice(0, 300));
              if (window.__lcRecordNeetCodeResult) window.__lcRecordNeetCodeResult(url, data);
            }
          } catch (e) {
            console.log('[LC Tracker] xhr neetcode json parse failed:', url, e);
          }
          if (origOnLoad) origOnLoad.apply(this, args);
        };
      }
      return origSend.call(this, body);
    };
  }

  const onDocClick = (e) => {
    const btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!btn) return;
    const loc = btn.getAttribute('data-e2e-locator') || '';
    if (loc === 'console-run-button') setTimeout(() => bumpCount('runs', false), 350);
    else if (loc === 'console-submit-button') setTimeout(() => bumpCount('submits', false), 350);
  };
  document.addEventListener('click', onDocClick, true);

  const oldHud = document.getElementById('lc-tracker-hud');
  if (oldHud) oldHud.remove();

  const hud = document.createElement('div');
  hud.id = 'lc-tracker-hud';
  hud.style.cssText = 'position:fixed;z-index:2147483647;background:#0f172a;color:#f8fafc;padding:7px 10px;border-radius:8px;font-family:monospace;font-size:12px;box-shadow:0 6px 20px rgba(0,0,0,0.48);display:none;align-items:center;gap:6px;border:1px solid #38bdf8;user-select:none;transition:border-color 0.25s,box-shadow 0.25s;';

  function applyHudPosition() {
    if (typeof uiState.left === 'number' && typeof uiState.top === 'number') {
      const maxX = Math.max(10, window.innerWidth - 120);
      const maxY = Math.max(10, window.innerHeight - 44);
      hud.style.left = Math.min(Math.max(8, uiState.left), maxX) + 'px';
      hud.style.top = Math.min(Math.max(8, uiState.top), maxY) + 'px';
      hud.style.right = 'auto';
      hud.style.bottom = 'auto';
    } else {
      hud.style.bottom = '16px';
      hud.style.right = '18px';
      hud.style.left = 'auto';
      hud.style.top = 'auto';
    }
  }
  applyHudPosition();

  const grip = document.createElement('span');
  grip.textContent = '⋮⋮';
  grip.title = '按住拖动悬浮条位置';
  grip.style.cssText = 'cursor:grab;color:#64748b;font-weight:700;padding:0 2px;font-size:13px;';

  let dragging = false;
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  grip.addEventListener('mousedown', (e) => {
    dragging = true;
    grip.style.cursor = 'grabbing';
    const rect = hud.getBoundingClientRect();
    dragOffsetX = e.clientX - rect.left;
    dragOffsetY = e.clientY - rect.top;
    e.preventDefault();
  });

  const onDragMove = (e) => {
    if (!dragging) return;
    const maxX = Math.max(8, window.innerWidth - hud.offsetWidth - 8);
    const maxY = Math.max(8, window.innerHeight - hud.offsetHeight - 8);
    uiState.left = Math.min(Math.max(8, e.clientX - dragOffsetX), maxX);
    uiState.top = Math.min(Math.max(8, e.clientY - dragOffsetY), maxY);
    applyHudPosition();
  };

  const onDragEnd = () => {
    if (!dragging) return;
    dragging = false;
    grip.style.cursor = 'grab';
    saveUiState();
  };

  window.addEventListener('mousemove', onDragMove);
  window.addEventListener('mouseup', onDragEnd);
  window.addEventListener('resize', applyHudPosition);

  const lblRound = document.createElement('span');
  lblRound.style.cssText = 'padding:1px 5px;border-radius:4px;font-size:11px;font-weight:700;background:#1e3a8a;color:#bfdbfe;';

  const btnHint = document.createElement('button');
  btnHint.title = '点击切换本轮独立程度：🧠独立无提示 → 💡看Tag/思路提示 → 📖看题解复现';
  btnHint.style.cssText = 'border:1px solid rgba(255,255,255,0.18);border-radius:4px;padding:2px 6px;cursor:pointer;font-size:11px;font-weight:700;';

  const lblRun = document.createElement('span');
  lblRun.style.cssText = 'color:#38bdf8;font-weight:700;';
  const lblDetail = document.createElement('span');
  lblDetail.style.cssText = 'color:#fbbf24;font-weight:600;';
  const lblSub = document.createElement('span');
  lblSub.style.cssText = 'color:#4ade80;font-weight:700;';
  const lblLast = document.createElement('span');
  lblLast.style.cssText = 'padding:1px 5px;border-radius:4px;font-weight:700;background:#1e293b;color:#e2e8f0;';
  const lblPerf = document.createElement('span');
  lblPerf.style.cssText = 'padding:1px 6px;border-radius:4px;font-size:11px;font-weight:600;background:#1e293b;color:#cbd5e1;display:none;';
  const lblGh = document.createElement('span');
  lblGh.style.cssText = 'padding:1px 6px;border-radius:4px;font-size:11px;font-weight:700;background:#1e293b;color:#94a3b8;display:none;';
  const lblRestore = document.createElement('span');
  lblRestore.style.cssText = 'padding:1px 6px;border-radius:4px;font-size:11px;font-weight:700;background:#065f46;color:#a7f3d0;display:none;';
  const lblTime = document.createElement('span');
  lblTime.style.cssText = 'color:#cbd5e1;font-weight:700;';

  const mkBtn = (text, bg, title) => {
    const b = document.createElement('button');
    b.textContent = text;
    if (title) b.title = title;
    b.style.cssText = `background:${bg};color:#fff;border:none;border-radius:4px;padding:3px 6px;cursor:pointer;font-size:11px;font-weight:600;`;
    return b;
  };

  const isRoundActive = (r) => r && ((r.runs || 0) > 0 || (r.submits || 0) > 0 || (r.sec || 0) >= 15);

  const formatRoundRow = (slug, r, entry) => {
    const dt = r.date || getTodayStr();
    const hintTag = r.hint || '🧠 独立无提示';
    const mins = Math.max(1, Math.round((r.sec || 0) / 60));
    const traj = (r.hist && r.hist.length) ? r.hist.join('->') : '-';
    const rt = r.rt || '-';
    const mem = r.mem || '-';
    const firstAc = (entry && entry.firstAcAt) || '-';
    const bestAc = (entry && entry.bestAcAt) || '-';
    const acType = r.acMode || ((entry && entry.optCount > 0 && (entry.reviewRounds || 0) === 0) ? '优化(24h内)' : '常规');
    const aiCompact = r.aiAnalysis
      ? String(r.aiAnalysis).replace(/\t/g, ' ').replace(/\r?\n+/g, ' | ').trim()
      : '';
    return `${slug}\t${dt}\t${hintTag}\t${r.runs || 0}\t${r.ce || 0}\t${r.re || 0}\t${r.wa || 0}\t${r.submits || 0}\t${mins}\t${traj}\t${rt}\t${mem}\t${firstAc}\t${bestAc}\t${acType}\t${aiCompact}`;
  };

  const isRoundWithin24h = (r) => {
    if (!isRoundMeaningful(r)) return false;
    const cutoff = Date.now() - 24 * 3600 * 1000;
    if (typeof r.updatedAt === 'number' && r.updatedAt >= cutoff) return true;
    // Fallback if legacy record has no updatedAt: check if date matches today or yesterday
    if (r.date) {
      const today = getTodayStr();
      const yestDate = new Date(Date.now() - 24 * 3600 * 1000);
      const yStr = `${yestDate.getFullYear()}-${String(yestDate.getMonth() + 1).padStart(2, '0')}-${String(yestDate.getDate()).padStart(2, '0')}`;
      if (r.date === today || r.date === yStr) return true;
    }
    return false;
  };

  const getAllExportLines = (onlyRecent24h = false) => {
    const lines = [];
    for (const [slug, entry] of Object.entries(store)) {
      if (!slug || slug === 'default') continue;
      if (Array.isArray(entry.attempts)) {
        for (const att of entry.attempts) {
          const ok = onlyRecent24h ? isRoundWithin24h(att) : isRoundMeaningful(att);
          if (ok) lines.push(formatRoundRow(slug, att, entry));
        }
      }
      const curOk = onlyRecent24h ? isRoundWithin24h(entry.current) : isRoundMeaningful(entry.current);
      if (curOk) {
        lines.push(formatRoundRow(slug, entry.current, entry));
      }
    }
    return lines;
  };

  const btnAi = mkBtn('🤖 AI分析', '#0d9488', '一键分析复杂度与 C++ 优化点（直连 API 模式会自动存入导出列，复制全部时一次同步到 Excel）');
  const btnGh = mkBtn('⬆️ GH', '#1e40af', '手动推送本轮源码与遥测到 GitHub（无需打开插件弹窗）');
  const btnDetail = mkBtn('复制本题', '#0284c7', '复制当前题目的历史与本轮 16 列完整明细');
  const btnRecent24h = mkBtn('复制近24h', '#2563eb', '只复制过去 24 小时内新增或更新的题目记录（适合每日刷完追加粘贴到 Excel 末尾空白行）');
  const btnAll = mkBtn('复制全部', '#7c3aed', '一次性复制所有已刷题目的全轮次 16 列数据（适合覆盖粘贴到 Excel v11 A3）');
  const btnPause = mkBtn('暂停', '#475569', '手动暂停/继续计时');
  const btnArchive = mkBtn('归档新刷', '#d97706', '将本轮成绩封存到历史记录，并开启下一刷（再次点击确认）');
  const btnToggle = mkBtn('−', '#334155', '折叠/展开悬浮条');

  btnHint.onclick = () => {
    const slug = getSlug();
    if (!slug) return;
    const entry = getEntry(slug);
    const curVal = entry.current.hint || HINT_STATES[0].full;
    const idx = HINT_STATES.findIndex((h) => h.full === curVal);
    const nextState = HINT_STATES[(idx + 1) % HINT_STATES.length];
    entry.current.hint = nextState.full;
    entry.current.updatedAt = Date.now();
    save();
    draw();
  };

  const onGhStatus = (e) => {
    try {
      const res = JSON.parse(e.detail || '{}');
      if (res.skipped) return;
      lblGh.style.display = 'inline-block';
      if (res.ok) {
        lblGh.textContent = res.readmeUpdated ? 'GH+目录✓' : 'GH✓';
        lblGh.title = `已推送至 GitHub: ${res.path || ''}${res.readmeUpdated ? '（总看板已同步更新）' : ''}`;
        lblGh.style.background = '#166534';
        lblGh.style.color = '#dcfce7';
      } else {
        lblGh.textContent = 'GH!';
        lblGh.title = `GitHub 推送失败: ${res.error || '未知错误'}`;
        lblGh.style.background = '#991b1b';
        lblGh.style.color = '#fee2e2';
      }
    } catch (err) {}
  };
  window.addEventListener('lc-tracker-gh-status', onGhStatus);

  btnGh.onclick = () => {
    const slug = getSlug();
    if (!slug) return;
    const entry = getEntry(slug);
    // 本轮还没落 code 时，试着用本轮捕获的快照补（只认与当前 roundId 对得上的）
    if (!entry.current.code) {
      const snap = pendingCodeBySlug[slug];
      if (snap && snap.code && entry.current.roundId && snap.roundId === entry.current.roundId) {
        entry.current.code = snap.code;
        entry.current.lang = snap.lang;
        entry.current.codeRoundId = snap.roundId;
        entry.current.codeCapturedAt = snap.capturedAt || entry.current.codeCapturedAt || 0;
        entry.current.codeCaptureFailed = false;
      }
    }
    if (!entry.current.code || entry.current.codeCaptureFailed) {
      lblGh.style.display = 'inline-block';
      lblGh.textContent = 'GH!';
      lblGh.title = '未捕获到本轮 AC 源码，请先 Submit 通过后再推送';
      lblGh.style.background = '#991b1b';
      lblGh.style.color = '#fee2e2';
      return;
    }
    btnGh.textContent = '推送中…';
    setTimeout(() => { btnGh.textContent = '⬆️ GH'; }, 3000);
    // 使用 LeetCode 标准 slug（如果有 leetcodeSlug 则用它，否则用原 slug）
    const effectiveSlug = entry.leetcodeSlug || slug;
    window.dispatchEvent(new CustomEvent('lc-tracker-gh-push', {
      detail: JSON.stringify({
        slug: effectiveSlug,
        qid: entry.qid || '',
        title: entry.title || effectiveSlug,
        roundNum: (entry.attempts ? entry.attempts.length : 0) + 1,
        current: entry.current,
        attempts: entry.attempts || [],
        fullStore: store
      })
    }));
  };

  const onAiResult = (e) => {
    try {
      const res = JSON.parse(e.detail || '{}');
      if (res.ok && res.text) {
        const slug = getSlug();
        if (res.mode === 'api' && slug && store[slug]) {
          store[slug].current.aiAnalysis = res.text;
          save();
        }
        navigator.clipboard.writeText(res.text).catch(() => {});
        btnAi.textContent = res.mode === 'prompt' ? 'Prompt已复制!' : 'AI已同步!';
        btnAi.title = res.text.slice(0, 300);
        setTimeout(() => { btnAi.textContent = '🤖 AI分析'; }, 2000);
        draw();
      } else {
        btnAi.textContent = '分析失败';
        btnAi.title = res.error || '请检查扩展配置';
        setTimeout(() => { btnAi.textContent = '🤖 AI分析'; }, 2000);
      }
    } catch (err) {
      btnAi.textContent = '🤖 AI分析';
    }
  };
  window.addEventListener('lc-tracker-ai-result', onAiResult);

  btnAi.onclick = () => {
    const slug = getSlug();
    if (!slug) return;
    const entry = getEntry(slug);
    const snap = pendingCodeBySlug[slug];
    if (!entry.current.code && snap && snap.code && entry.current.roundId && snap.roundId === entry.current.roundId) {
      entry.current.code = snap.code;
      entry.current.lang = snap.lang;
      entry.current.codeRoundId = snap.roundId;
      entry.current.codeCapturedAt = snap.capturedAt || entry.current.codeCapturedAt || 0;
      entry.current.codeCaptureFailed = false;
    }
    btnAi.textContent = '分析中...';
    window.dispatchEvent(new CustomEvent('lc-tracker-ai-analyze', {
      detail: JSON.stringify({
        slug,
        qid: entry.qid || '',
        title: entry.title || slug,
        current: entry.current
      })
    }));
  };

  btnDetail.onclick = () => {
    const slug = getSlug();
    if (!slug) return;
    const entry = getEntry(slug);
    const rows = [];
    if (Array.isArray(entry.attempts)) {
      entry.attempts.forEach((att) => { if (isRoundMeaningful(att)) rows.push(formatRoundRow(slug, att, entry)); });
    }
    rows.push(formatRoundRow(slug, entry.current, entry));
    navigator.clipboard.writeText(rows.join('\n')).then(() => {
      btnDetail.textContent = '已复制!';
      setTimeout(() => { btnDetail.textContent = '复制本题'; }, 1200);
    });
  };

  btnRecent24h.onclick = () => {
    const lines = getAllExportLines(true);
    if (!lines.length) {
      btnRecent24h.textContent = '近24h无记录';
      setTimeout(() => { btnRecent24h.textContent = '复制近24h'; }, 1300);
      return;
    }
    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      btnRecent24h.textContent = `已复制${lines.length}条!`;
      setTimeout(() => { btnRecent24h.textContent = '复制近24h'; }, 1500);
    });
  };

  btnAll.onclick = () => {
    const lines = getAllExportLines(false);
    if (!lines.length) {
      btnAll.textContent = '暂无记录';
      setTimeout(() => { btnAll.textContent = '复制全部'; }, 1200);
      return;
    }
    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      btnAll.textContent = `已复制${lines.length}条!`;
      setTimeout(() => { btnAll.textContent = '复制全部'; }, 1500);
    });
  };

  btnPause.onclick = () => {
    manualPaused = !manualPaused;
    if (!manualPaused) {
      lastActivity = Date.now();
      idlePaused = false;
    }
    btnPause.textContent = manualPaused ? '继续' : '暂停';
    draw();
  };

  btnArchive.onclick = () => {
    const slug = getSlug();
    if (!slug) return;
    const now = Date.now();
    if (now > archiveConfirmUntil) {
      archiveConfirmUntil = now + 3500;
      btnArchive.textContent = '确认归档?';
      btnArchive.style.background = '#dc2626';
      setTimeout(() => {
        if (Date.now() >= archiveConfirmUntil) {
          btnArchive.textContent = '归档新刷';
          btnArchive.style.background = '#d97706';
        }
      }, 3600);
      return;
    }
    archiveConfirmUntil = 0;
    const entry = getEntry(slug);
    if (isRoundActive(entry.current)) {
      entry.attempts.push(JSON.parse(JSON.stringify(entry.current)));
    }
    entry.current = makeBlankRound();
    lblGh.style.display = 'none';
    lastActivity = Date.now();
    idlePaused = false;
    btnArchive.textContent = '已开新刷!';
    btnArchive.style.background = '#16a34a';
    setTimeout(() => {
      btnArchive.textContent = '归档新刷';
      btnArchive.style.background = '#d97706';
    }, 1400);
    save();
    draw();
  };

  btnToggle.onclick = () => {
    uiState.collapsed = !uiState.collapsed;
    saveUiState();
    draw();
  };

  hud.append(grip, lblRound, btnHint, lblRun, lblDetail, lblSub, lblLast, lblPerf, lblGh, lblRestore, lblTime, btnAi, btnGh, btnDetail, btnRecent24h, btnAll, btnPause, btnArchive, btnToggle);

  function mountHud() {
    const root = document.documentElement || document.body;
    if (root && !document.getElementById('lc-tracker-hud')) {
      root.appendChild(hud);
    }
  }

  // ------------------------------------------------------------------
  // NeetCode 列表页进度标记：在每个题目卡片旁显示 ✅/⬜
  // ------------------------------------------------------------------
  function renderNeetcodeListProgress() {
    if (!IS_NEETCODE_LIST) return;
    // NeetCode 列表页把题目以卡片/链接形式列出，链接形如 /problems/<slug>
    // 用 a.pathname（浏览器已解析后的路径），兼容相对与绝对 URL 写法
    const links = document.querySelectorAll('a[href*="/problems/"]');
    const processed = [];
    for (const a of links) {
      const pathname = a.pathname || '';
      // 链接形如 /problems/<slug>/question?list=...，取第一段作为 slug
      const m = pathname.match(/\/problems\/([^\/#?]+)/);
      if (!m) continue;
      const slug = m[1];
      if (!slug || processed.includes(slug)) continue;
      processed.push(slug);

      const entry = store[slug];
      const done = Boolean(entry && (entry.current && (entry.current.last === 'AC' || (entry.current.hist || []).includes('AC')))
        || (entry && Array.isArray(entry.attempts) && entry.attempts.some((att) => att.last === 'AC')));

      // 若相邻已有进度徽章则跳过，避免 SPA 重渲染后重复添加
      const next = a.nextSibling;
      if (next && next.nodeType === 1 && next.textContent && /^[✅⬜]/.test(next.textContent)) continue;

      const badge = document.createElement('span');
      badge.textContent = done ? '✅' : '⬜';
      badge.title = done ? '已 AC（LC Auto Tracker）' : '未做';
      badge.style.cssText = 'margin-left:6px;font-size:12px;cursor:default;user-select:none;';
      a.parentNode?.insertBefore(badge, a.nextSibling);
    }
  }

  // ------------------------------------------------------------------
  // NeetCode 题目详情页：显示简化状态标记（✅/⬜）与跳转 LeetCode 链接
  // ------------------------------------------------------------------
  let _neetcodeProblemStatusEl = null;
  function renderNeetcodeProblemStatus() {
    if (!IS_NEETCODE_PROBLEM) return;
    const slug = getSlug();
    if (!slug) return;

    const entry = store[slug];
    const done = Boolean(entry && (entry.current && (entry.current.last === 'AC' || (entry.current.hist || []).includes('AC')))
      || (entry && Array.isArray(entry.attempts) && entry.attempts.some((att) => att.last === 'AC')));

    // 复用已有状态元素（SPA 重渲染时可能丢失，缺失则重建）
    if (!_neetcodeProblemStatusEl || !document.contains(_neetcodeProblemStatusEl)) {
      _neetcodeProblemStatusEl = document.createElement('div');
      _neetcodeProblemStatusEl.id = 'lc-neetcode-problem-status';
      _neetcodeProblemStatusEl.style.cssText =
        'position:fixed;top:10px;right:10px;z-index:2147483647;background:#0f172a;border:1px solid #38bdf8;color:#f8fafc;' +
        'padding:8px 12px;border-radius:8px;font-family:monospace;font-size:12px;box-shadow:0 6px 20px rgba(0,0,0,0.48);' +
        'display:flex;align-items:center;gap:8px;max-width:340px;';
      (document.documentElement || document.body).appendChild(_neetcodeProblemStatusEl);
    }

    const qid = entry?.qid || '';
    const title = entry?.title || slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const lcUrl = `https://leetcode.com/problems/${slug}/`;

    _neetcodeProblemStatusEl.innerHTML = `
      <span style="font-size:14px;font-weight:700">${done ? '✅' : '⬜'}</span>
      <div style="flex:1;min-width:0;">
        <div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
          ${qid ? `#${qid} ` : ''}${title}
        </div>
        <div style="font-size:10px;color:#94a3b8;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
          ${slug} · ${done ? '已 AC' : '未做'}（LC Auto Tracker）
        </div>
      </div>
      <a href="${lcUrl}" target="_blank" rel="noopener noreferrer" style="
        display:inline-block;margin-left:6px;padding:2px 8px;border-radius:4px;
        background:#0284c7;color:#fff;text-decoration:none;font-size:11px;font-weight:600;">
        在 LeetCode 做题
      </a>
    `;
  }

  function draw() {
    mountHud();
    const slug = getSlug();

    // NeetCode 列表页：只显示进度标记，不显示 HUD
    if (IS_NEETCODE_LIST) {
      renderNeetcodeListProgress();
      hud.style.display = 'none';
      return;
    }

    if (!slug) {
      hud.style.display = 'none';
      return;
    }
    hud.style.display = 'flex';
    const entry = getEntry(slug);
    const r = entry.current;
    const roundNum = (entry.attempts ? entry.attempts.length : 0) + 1;
    const hMeta = getHintMeta(r.hint);

    // NeetCode 题目页：显示 LeetCode 题号+题名 + NeetCode 页面标题
    if (IS_NEETCODE && entry.qid && entry.title) {
      const ncRaw = document.title
        .replace(/\s*[-–|]\s*(LeetCode|力扣|NeetCode|Practice).*$/gi, '')
        .trim();
      const ncTitle = ncRaw || slug.replace(/-/g, ' ');
      lblRound.textContent = `#${entry.qid} ${entry.title} / ${ncTitle} · 第${roundNum}刷`;
    } else {
      lblRound.textContent = entry.qid ? `#${entry.qid}·第${roundNum}刷` : `第${roundNum}刷`;
    }
    btnHint.textContent = hMeta.short;
    btnHint.style.background = hMeta.bg;
    btnHint.style.color = hMeta.fg;

    lblRun.textContent = `编译:${r.runs}`;
    lblDetail.textContent = `(CE:${r.ce} RE:${r.re} WA:${r.wa} TLE:${r.tle} MLE:${r.mle})`;
    lblSub.textContent = `提交:${r.submits}`;
    lblLast.textContent = r.last;

    if (r.last === 'AC' || r.last === 'OK') {
      lblLast.style.background = '#166534';
      lblLast.style.color = '#dcfce7';
    } else if (r.last === 'CE' || r.last === 'RE' || r.last.startsWith('WA') || r.last === 'TLE' || r.last === 'MLE') {
      lblLast.style.background = '#991b1b';
      lblLast.style.color = '#fee2e2';
    } else {
      lblLast.style.background = '#1e293b';
      lblLast.style.color = '#94a3b8';
    }

    btnAi.textContent = r.aiAnalysis ? '🤖 AI✓' : '🤖 AI分析';
    if (entry.firstAcAt || entry.bestAcAt) {
      const optCnt = entry.optCount || 0;
      const revCnt = entry.reviewRounds || 0;
      const bestRtInfo = entry.bestRtPct !== null ? `${entry.bestRtPct}%` : (entry.bestRtMs !== null ? `${entry.bestRtMs}ms` : '-');
      const bestMemInfo = entry.bestMemPct !== null ? `${entry.bestMemPct}%` : (entry.bestMemMb !== null ? `${entry.bestMemMb}MB` : '-');
      lblPerf.title = `首次AC: ${entry.firstAcAt || '-'} | 最优AC: ${entry.bestAcAt || '-'} (最佳Beats ⚡${bestRtInfo} / 💾${bestMemInfo}) | 优化: ${optCnt}次 | 复刷: ${revCnt}次`;
    }

    const sec = r.sec || 0;
    const m = Math.floor(sec / 60);
    const s = String(sec % 60).padStart(2, '0');
    const isOver25 = sec >= OVER_25M_SEC;
    const isWarn20 = sec >= WARN_20M_SEC && sec < OVER_25M_SEC;

    if (isOver25) {
      hud.style.borderColor = '#ef4444';
      hud.style.boxShadow = '0 0 14px rgba(239,68,68,0.55)';
    } else if (isWarn20) {
      hud.style.borderColor = '#f59e0b';
      hud.style.boxShadow = '0 0 12px rgba(245,158,11,0.42)';
    } else {
      hud.style.borderColor = '#38bdf8';
      hud.style.boxShadow = '0 6px 20px rgba(0,0,0,0.48)';
    }

    const isWaitingCode = !r.codeStarted && sec === 0 && (r.runs || 0) === 0 && (r.submits || 0) === 0;
    if (manualPaused) {
      lblTime.textContent = `${m}:${s}(停)`;
      lblTime.style.color = '#f87171';
    } else if (isWaitingCode) {
      lblTime.textContent = '0:00(待敲码)';
      lblTime.style.color = '#94a3b8';
    } else if (idlePaused) {
      lblTime.textContent = `${m}:${s}(60s无码)`;
      lblTime.style.color = '#fbbf24';
    } else if (isOver25) {
      lblTime.textContent = `⏰${m}:${s}(超时)`;
      lblTime.style.color = '#f87171';
    } else if (isWarn20) {
      lblTime.textContent = `⚠️${m}:${s}`;
      lblTime.style.color = '#fbbf24';
    } else {
      lblTime.textContent = `${m}:${s}`;
      lblTime.style.color = '#cbd5e1';
    }

    const showRestoreBadge = restoreBannerText && Date.now() < restoreBannerUntil;

    if (uiState.collapsed) {
      hud.style.opacity = '0.9';
      btnHint.style.display = 'none';
      lblRun.style.display = 'none';
      lblDetail.style.display = 'none';
      lblSub.style.display = 'none';
      lblPerf.style.display = 'none';
      lblGh.style.display = 'none';
      lblRestore.style.display = 'none';
      btnAi.style.display = 'none';
      btnGh.style.display = 'none';
      btnDetail.style.display = 'none';
      btnRecent24h.style.display = 'none';
      btnAll.style.display = 'none';
      btnPause.style.display = 'none';
      btnArchive.style.display = 'none';
      btnToggle.textContent = '+';
    } else {
      hud.style.opacity = '1';
      btnHint.style.display = 'inline-block';
      lblRun.style.display = 'inline';
      lblDetail.style.display = 'inline';
      lblSub.style.display = 'inline';
      btnAi.style.display = 'inline-block';
      btnGh.style.display = 'inline-block';
      btnDetail.style.display = 'inline-block';
      btnRecent24h.style.display = 'inline-block';
      btnAll.style.display = 'inline-block';
      btnPause.style.display = 'inline-block';
      btnArchive.style.display = 'inline-block';
      btnToggle.textContent = '−';

      if (showRestoreBadge) {
        lblRestore.style.display = 'inline-block';
        lblRestore.textContent = restoreBannerText;
      } else {
        lblRestore.style.display = 'none';
      }

      if (r.rt && r.rt !== '-') {
        lblPerf.style.display = 'inline-block';
        lblPerf.textContent = `⚡${r.rt} | 💾${r.mem}`;
        const lowRt = (typeof r.rtPct === 'number' && r.rtPct < 30);
        const lowMem = (typeof r.memPct === 'number' && r.memPct < 30);
        if (lowRt || lowMem) {
          lblPerf.style.background = '#9a3412';
          lblPerf.style.color = '#ffedd5';
        } else {
          lblPerf.style.background = '#064e3b';
          lblPerf.style.color = '#d1fae5';
        }
      } else {
        lblPerf.style.display = 'none';
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', draw);
  }
  mountHud();
  draw();

  const timerId = setInterval(() => {
    const slug = getSlug();
    if (!slug) {
      if (hud) hud.style.display = 'none';
      return;
    }
    if (slug !== curSlug) {
      curSlug = slug;
      observedEditorEl = null;
      lastEditorSnapshot = '';
      lblGh.style.display = 'none';
      getEntry(slug);
      scheduleSpaMetaRetries(slug);
      lastActivity = Date.now();
      idlePaused = false;
    }

    // Check code text changes inside Monaco / CodeMirror even if synthetic/IME events didn't fire input
    checkEditorTextDiff();

    const entry = getEntry(slug);
    if (document.hidden || manualPaused) {
      // Shift lastActivity forward while hidden/manually paused so background time doesn't trigger false 60s idle
      lastActivity += 1000;
    } else if (!entry.current.codeStarted && entry.current.sec === 0) {
      // Wait for first actual code input before starting the stopwatch
      // Only wait if sec is 0 (haven't started timing yet)
      lastActivity = Date.now();
      idlePaused = false;
    } else {
      // If sec > 0 but codeStarted is false (shouldn't happen, but handle gracefully),
      // treat as if codeStarted is true to prevent timer reset
      if (!entry.current.codeStarted && entry.current.sec > 0) {
        entry.current.codeStarted = true;
      }
      if (Date.now() - lastActivity >= IDLE_LIMIT_MS) {
        idlePaused = true;
      } else {
        idlePaused = false;
        entry.current.date = getTodayStr();
        entry.current.sec += 1;
        if (entry.current.sec % 5 === 0) save();
      }
    }
    draw();
  }, 1000);

  window.__lcTrackerCleanup = () => {
    clearInterval(timerId);
    clearTimeout(hydrateUnlockTimer);
    while (spaRetryTimers.length) clearTimeout(spaRetryTimers.pop());
    if (editorObserver) editorObserver.disconnect();
    codeEditorEvents.forEach((evt) => document.removeEventListener(evt, onCodeInputEvent, { capture: true }));
    document.removeEventListener('click', onDocClick, true);
    window.removeEventListener('mousemove', onDragMove);
    window.removeEventListener('mouseup', onDragEnd);
    window.removeEventListener('resize', applyHudPosition);
    window.removeEventListener('lc-tracker-ping', onPing);
    window.removeEventListener('lc-tracker-restore', onRestore);
    window.removeEventListener('lc-tracker-restore-empty', onRestoreEmpty);
    window.removeEventListener('storage', onExternalStorage);
    window.removeEventListener('lc-tracker-gh-status', onGhStatus);
    window.removeEventListener('lc-tracker-ai-result', onAiResult);
    window.removeEventListener('lc-spa-nav', onSpaNav);
    if (hud && hud.parentNode) hud.remove();
  };
})();