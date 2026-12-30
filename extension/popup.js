(() => {
  const STORAGE_KEY = 'lc_tracker_v2_store';
  const SETTINGS_KEY = 'lc_tracker_settings_v2';
  const DELETED_KEY = 'lc_tracker_deleted_v2';
  let store = {};
  let hasLoadedOnce = false;

  const HINT_STATES = [
    { full: '🧠 独立无提示', short: '🧠独立', bg: '#065f46', fg: '#a7f3d0' },
    { full: '💡 看Tag/思路提示', short: '💡提示', bg: '#92400e', fg: '#fef3c7' },
    { full: '📖 看题解复现', short: '📖题解', bg: '#991b1b', fg: '#fee2e2' }
  ];

  const getHintMeta = (val) => HINT_STATES.find((h) => h.full === val) || HINT_STATES[0];

  const tabRecords = document.getElementById('tab-records');
  const tabSql50 = document.getElementById('tab-sql50');
  const tabSettings = document.getElementById('tab-settings');
  const paneRecords = document.getElementById('pane-records');
  const paneSql50 = document.getElementById('pane-sql50');
  const paneSettings = document.getElementById('pane-settings');

  const elProbs = document.getElementById('k-probs');
  const elRounds = document.getElementById('k-rounds');
  const elAc = document.getElementById('k-ac');
  const elMins = document.getElementById('k-mins');
  const elList = document.getElementById('record-list');
  const elSearch = document.getElementById('search-box');
  const elFilter = document.getElementById('filter-select');
  const elStatus = document.getElementById('status-msg');
  const elAiBox = document.getElementById('ai-output-box');
  const fileInput = document.getElementById('file-input');

  // SQL 50 面板元素
  const elSql50Done = document.getElementById('k-sql50-done');
  const elSql50Total = document.getElementById('k-sql50-total');
  const elSql50Pct = document.getElementById('k-sql50-pct');
  const elSql50Mins = document.getElementById('k-sql50-mins');
  const elSql50List = document.getElementById('sql50-list');
  const elSql50Search = document.getElementById('sql50-search');
  const elSql50Filter = document.getElementById('sql50-filter');
  const btnSql50Refresh = document.getElementById('btn-sql50-refresh');
  const btnSql50OpenDashboard = document.getElementById('btn-sql50-open-dashboard');

  const isRoundActive = (r) => r && ((r.runs || 0) > 0 || (r.submits || 0) > 0 || (r.sec || 0) >= 15);

  function setStatus(text, isErr = false) {
    elStatus.textContent = text;
    elStatus.style.color = isErr ? '#f87171' : '#38bdf8';
  }

  tabRecords.onclick = () => {
    tabRecords.classList.add('active');
    tabSql50.classList.remove('active');
    tabSettings.classList.remove('active');
    paneRecords.classList.remove('hidden');
    paneSql50.classList.add('hidden');
    paneSettings.classList.add('hidden');
  };

  tabSql50.onclick = () => {
    tabSql50.classList.add('active');
    tabRecords.classList.remove('active');
    tabSettings.classList.remove('active');
    paneSql50.classList.remove('hidden');
    paneRecords.classList.add('hidden');
    paneSettings.classList.add('hidden');
    renderSql50();
  };

  tabSettings.onclick = () => {
    tabSettings.classList.add('active');
    tabRecords.classList.remove('active');
    tabSql50.classList.remove('active');
    paneSettings.classList.remove('hidden');
    paneRecords.classList.add('hidden');
    paneSql50.classList.add('hidden');
  };

  function getRounds(entry) {
    const list = [];
    if (entry && Array.isArray(entry.attempts)) {
      entry.attempts.forEach((a) => { if (isRoundActive(a)) list.push(a); });
    }
    if (entry && isRoundActive(entry.current)) {
      list.push(entry.current);
    }
    return list;
  }

  function formatRoundRow(slug, r, entry) {
    // 本地日期（与 tracker.js 一致；toISOString 是 UTC，深夜会差一天）
    const nowD = new Date();
    const todayLocal = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, '0')}-${String(nowD.getDate()).padStart(2, '0')}`;
    const dt = r.date || todayLocal;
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
  }

  function isRoundWithin24h(r) {
    if (!isRoundActive(r)) return false;
    const cutoff = Date.now() - 24 * 3600 * 1000;
    if (typeof r.updatedAt === 'number' && r.updatedAt >= cutoff) return true;
    if (r.date) {
      const now = new Date();
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const y = new Date(Date.now() - 24 * 3600 * 1000);
      const yStr = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
      if (r.date === today || r.date === yStr) return true;
    }
    return false;
  }

  function pushStoreToOpenTabs(newStore, replace = false, deletedSlugs = null) {
    chrome.storage.local.set({ [STORAGE_KEY]: newStore }, () => {
      chrome.tabs.query({ url: ['https://leetcode.com/*', 'https://leetcode.cn/*', 'https://neetcode.io/*'] }, (tabs) => {
        for (const t of tabs) {
          chrome.tabs.sendMessage(t.id, { type: 'LC_RESTORE_STORE', store: newStore, replace, deletedSlugs: deletedSlugs || [] }, () => {
            void chrome.runtime.lastError;
          });
        }
      });
    });
  }

  // 写操作前先重读最新 store，避免拿弹窗打开时那份旧快照整份推回、覆盖期间的新记录。
  function reloadStoreFromStorage() {
    return new Promise((resolve) => {
      chrome.storage.local.get([STORAGE_KEY], (res) => {
        store = (res && res[STORAGE_KEY]) || {};
        if (Object.keys(store).length > 0) hasLoadedOnce = true;
        resolve(store);
      });
    });
  }

  // 弹窗开着时 tracker 更新了 storage，立刻同步视图，不再只认打开那刻的快照。
  if (chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local' || !changes[STORAGE_KEY]) return;
      const nv = changes[STORAGE_KEY].newValue;
      store = (nv && typeof nv === 'object') ? nv : {};
      if (Object.keys(store).length > 0) hasLoadedOnce = true;
      render();
    });
  }

  function render() {
    const q = (elSearch.value || '').trim().toLowerCase();
    const flt = elFilter.value;

    let probCount = 0;
    let totalRounds = 0;
    let acRounds = 0;
    let totalSec = 0;
    const items = [];

    for (const [slug, entry] of Object.entries(store)) {
      if (!slug || slug === 'default') continue;
      const rounds = getRounds(entry);
      if (!rounds.length) continue;

      probCount += 1;
      totalRounds += rounds.length;
      rounds.forEach((r) => {
        totalSec += (r.sec || 0);
        if (r.last === 'AC' || (r.hist && r.hist.includes('AC'))) acRounds += 1;
      });

      const latest = rounds[rounds.length - 1];
      const titleDisp = entry.qid ? `${entry.qid}. ${entry.title || slug}` : (entry.title || slug);
      const hasErr = rounds.some((r) => (r.ce || 0) + (r.re || 0) + (r.wa || 0) > 0);
      const hasCode = Boolean(latest.code);
      const hasAi = Boolean(latest.aiAnalysis);
      const isOver25 = (latest.sec || 0) >= 25 * 60;

      if (flt === 'multi' && rounds.length < 2) continue;
      if (flt === 'err' && !hasErr) continue;
      if (flt === 'code' && !hasCode) continue;
      if (flt === 'ai' && !hasAi) continue;
      if (flt === 'over25' && !isOver25) continue;
      if (q && !slug.toLowerCase().includes(q) && !titleDisp.toLowerCase().includes(q)) continue;

      items.push({ slug, entry, titleDisp, rounds, latest, hasCode, hasAi, isOver25 });
    }

    items.sort((a, b) => (b.latest.date || '').localeCompare(a.latest.date || ''));

    elProbs.textContent = String(probCount);
    elRounds.textContent = String(totalRounds);
    elAc.textContent = String(acRounds);
    elMins.textContent = `${Math.round(totalSec / 60)}m`;

    elList.textContent = '';
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = hasLoadedOnce ? '暂无匹配的刷题记录' : '⏳ 正在同步记录，请稍候…';
      elList.appendChild(empty);
      return;
    }

    for (const it of items) {
      const row = document.createElement('div');
      row.className = 'item';

      const main = document.createElement('div');
      main.className = 'item-main';

      const tDiv = document.createElement('div');
      tDiv.className = 'item-title';
      tDiv.textContent = it.titleDisp;
      tDiv.title = it.slug;

      const subDiv = document.createElement('div');
      subDiv.className = 'item-sub';

      const tagRnd = document.createElement('span');
      tagRnd.className = 'tag tag-rnd';
      tagRnd.textContent = `${it.rounds.length}轮`;

      const hMeta = getHintMeta(it.latest.hint);
      const tagHint = document.createElement('span');
      tagHint.className = 'tag tag-hint';
      tagHint.textContent = hMeta.short;
      tagHint.style.background = hMeta.bg;
      tagHint.style.color = hMeta.fg;
      tagHint.title = '点击切换独立程度（大脑独立 / 看提示 / 看题解）';
      tagHint.onclick = () => {
        reloadStoreFromStorage().then(() => {
          const freshRounds = getRounds(store[it.slug] || {});
          const target = freshRounds[freshRounds.length - 1];
          if (!target) { render(); return; }
          const curIdx = HINT_STATES.findIndex((h) => h.full === (target.hint || HINT_STATES[0].full));
          const nextH = HINT_STATES[(curIdx + 1) % HINT_STATES.length];
          target.hint = nextH.full;
          target.updatedAt = Date.now();
          pushStoreToOpenTabs(store, false);
          render();
          setStatus(`已将 ${it.slug} 标记为「${nextH.full}」`);
        });
      };

      const tagSt = document.createElement('span');
      const isOk = it.latest.last === 'AC' || it.latest.last === 'OK';
      tagSt.className = `tag ${isOk ? 'tag-ac' : 'tag-err'}`;
      tagSt.textContent = it.latest.last || '-';

      subDiv.append(tagRnd, tagHint, tagSt);

      if (it.isOver25) {
        const tagOver = document.createElement('span');
        tagOver.className = 'tag tag-over';
        tagOver.textContent = '超时';
        subDiv.appendChild(tagOver);
      }

      if (it.hasCode) {
        const tagCode = document.createElement('span');
        tagCode.className = 'tag tag-code';
        tagCode.textContent = it.latest.lang || 'code';
        subDiv.appendChild(tagCode);
      }

      if (it.hasAi) {
        const tagAi = document.createElement('span');
        tagAi.className = 'tag tag-code';
        tagAi.textContent = 'AI✓';
        subDiv.appendChild(tagAi);
      }

      const mins = Math.max(1, Math.round((it.latest.sec || 0) / 60));
      const optTag = it.entry.optCount ? ` · 优化${it.entry.optCount}` : '';
      const revTag = it.entry.reviewRounds ? ` · 复刷${it.entry.reviewRounds}` : '';
      const acTimeStr = it.entry.firstAcAt ? ` · 首AC:${it.entry.firstAcAt.slice(5)} · 最优AC:${(it.entry.bestAcAt || it.entry.firstAcAt).slice(5)}` : '';
      const perfStr = ((it.latest.rt && it.latest.rt !== '-') ? ` · ${it.latest.rt}` : '') + optTag + revTag + acTimeStr;
      subDiv.appendChild(document.createTextNode(`${it.latest.date || ''} · ${mins}m${perfStr}`));
      main.append(tDiv, subDiv);

      const actions = document.createElement('div');
      actions.className = 'item-actions';

      const aiBtn = document.createElement('button');
      aiBtn.className = 'btn-teal btn-mini';
      aiBtn.textContent = '🤖 AI';
      aiBtn.title = '一键分析复杂度并保存/复制到剪贴板';
      aiBtn.onclick = () => {
        setStatus(`正在为 ${it.slug} 生成 AI 复杂度分析...`);
        chrome.runtime.sendMessage({
          type: 'LC_AI_ANALYZE',
          payload: {
            slug: it.slug,
            qid: it.entry.qid || '',
            title: it.entry.title || it.slug,
            current: it.latest
          }
        }, (res) => {
          if (res && res.ok && res.text) {
            if (res.mode === 'api') {
              reloadStoreFromStorage().then(() => {
                const freshRounds = getRounds(store[it.slug] || {});
                const target = freshRounds[freshRounds.length - 1];
                if (target) {
                  target.aiAnalysis = res.text;
                  target.updatedAt = Date.now();
                  pushStoreToOpenTabs(store, false);
                }
                render();
              });
            }
            elAiBox.style.display = 'block';
            elAiBox.textContent = res.text;
            navigator.clipboard.writeText(res.text).catch(() => {});
            setStatus(res.mode === 'prompt' ? '已复制 AI 分析 Prompt 到剪贴板（可在下方预览）' : 'AI 分析已保存并复制！点击「复制全部」即可一次同步 Excel');
          } else {
            setStatus(`AI 分析失败: ${(res && res.error) || '未知错误'}`, true);
          }
        });
      };

      const ghBtn = document.createElement('button');
      ghBtn.className = 'btn-blue btn-mini';
      ghBtn.textContent = '⬆️ GH';
      ghBtn.title = '推送代码与 meta.json 遥测（仓库索引由 CI 自动重建）';
      ghBtn.onclick = () => {
        setStatus(`正在推送 ${it.slug} 的代码与遥测到 GitHub，索引将由 CI 自动重建...`);
        reloadStoreFromStorage().then(() => {
          const freshEntry = store[it.slug] || it.entry;
          const freshRounds = getRounds(freshEntry);
          // 使用 LeetCode 标准 slug（如果有 leetcodeSlug 则用它，否则用原 slug）
          const effectiveSlug = freshEntry.leetcodeSlug || it.slug;
          chrome.runtime.sendMessage({
            type: 'LC_GITHUB_PUSH',
            force: true,
            payload: {
              slug: effectiveSlug,
              qid: freshEntry.qid || '',
              title: freshEntry.title || effectiveSlug,
              roundNum: freshRounds.length || it.rounds.length,
              current: freshRounds[freshRounds.length - 1] || it.latest,
              attempts: freshEntry.attempts || [],
              fullStore: store
            }
          }, (res) => {
            if (res && res.ok) {
              setStatus(`✅ 已推送至 ${res.path}（仓库索引将由 CI 自动重建）`);
            } else {
              setStatus(`推送失败: ${(res && res.error) || '未知错误'}`, true);
            }
          });
        });
      };

      const delBtn = document.createElement('button');
      delBtn.className = 'btn-red btn-mini';
      delBtn.textContent = '删';
      let delArmed = false;
      let delArmTimer = null;
      delBtn.onclick = () => {
        if (!delArmed) {
          delArmed = true;
          delBtn.textContent = '确认删除?';
          setStatus(`再次点击确认删除 ${it.slug} 的全部记录，此操作无法恢复`);
          delArmTimer = setTimeout(() => { delArmed = false; if (delBtn.isConnected) delBtn.textContent = '删'; }, 3500);
          return;
        }
        clearTimeout(delArmTimer);
        reloadStoreFromStorage().then(() => {
          delete store[it.slug];
          chrome.storage.local.get([DELETED_KEY], (res) => {
            const prev = (res && Array.isArray(res[DELETED_KEY])) ? res[DELETED_KEY] : [];
            chrome.storage.local.set({ [DELETED_KEY]: [...new Set([...prev, it.slug])] }, () => {
              pushStoreToOpenTabs(store, false, [it.slug]);
              render();
              setStatus(`已删除 ${it.slug} 的记录`);
            });
          });
        });
      };

      actions.append(aiBtn, ghBtn, delBtn);
      row.append(main, actions);
      elList.appendChild(row);
    }
  }

  function exportPopupLines(only24h) {
    const lines = [];
    for (const [slug, entry] of Object.entries(store)) {
      if (!slug || slug === 'default') continue;
      const rounds = getRounds(entry);
      rounds.forEach((r) => {
        if (!only24h || isRoundWithin24h(r)) {
          lines.push(formatRoundRow(slug, r, entry));
        }
      });
    }
    return lines;
  }

  document.getElementById('btn-copy-24h').onclick = () => {
    reloadStoreFromStorage().then(() => {
      const lines = exportPopupLines(true);
      if (!lines.length) {
        setStatus('过去 24 小时内暂无新增或更新的刷题记录', true);
        return;
      }
      navigator.clipboard.writeText(lines.join('\n')).then(() => {
        setStatus(`✅ 已复制过去 24h 的 ${lines.length} 条 16 列记录！追加粘贴到 Excel v11 导入区末尾空白行即可`);
      }).catch(() => setStatus('复制失败：剪贴板不可用，请检查浏览器权限', true));
    });
  };

  document.getElementById('btn-copy-all').onclick = () => {
    reloadStoreFromStorage().then(() => {
      const lines = exportPopupLines(false);
      if (!lines.length) {
        setStatus('当前暂无可导出的记录', true);
        return;
      }
      navigator.clipboard.writeText(lines.join('\n')).then(() => {
        setStatus(`✅ 已复制全部 ${lines.length} 条 16 列记录！覆盖粘贴到 Excel v11「批量粘贴导入区」A3 即可全自动同步`);
      }).catch(() => setStatus('复制失败：剪贴板不可用，请检查浏览器权限', true));
    });
  };

  document.getElementById('btn-export-json').onclick = () => {
    reloadStoreFromStorage().then(() => {
      const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lc-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus('已导出 JSON 完整备份文件！');
    });
  };

  document.getElementById('btn-import-json').onclick = () => fileInput.click();

  const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

  function isValidImportEntry(entry) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
    if ('attempts' in entry && entry.attempts !== undefined
      && (!Array.isArray(entry.attempts)
        || !entry.attempts.every((a) => a && typeof a === 'object' && !Array.isArray(a)))) return false;
    if ('current' in entry && entry.current !== undefined
      && (!entry.current || typeof entry.current !== 'object' || Array.isArray(entry.current))) return false;
    return true;
  }

  // 与现有同题记录按 roundId 并集合并：attempts 取并集、计数不回退、current 以 updatedAt 较新者为准。
  function mergeImportedEntry(fresh, imp) {
    const out = { ...fresh, ...imp };
    const attByKey = new Map();
    const attOrder = [];
    const pushAtt = (a, idx) => {
      if (!a || typeof a !== 'object') return;
      // 旧格式 legacy id 带位置段（a0/current），同一轮在不同备份里 id 不同 —— 去掉位置段再作键，
      // 与 tracker/background 的内容派生规范 id 对齐（tracker 加载时还会再规范化一次）。
      let rid = a.roundId || '';
      if (rid.startsWith('legacy:')) {
        const parts = rid.split(':');
        if (parts.length > 3) rid = ['legacy', parts[1], ...parts.slice(3)].join(':');
      }
      const k = rid || `idx:${idx}`;
      if (!attByKey.has(k)) { attByKey.set(k, a); attOrder.push(k); }
      else if ((a.updatedAt || 0) > (attByKey.get(k).updatedAt || 0)) attByKey.set(k, a);
    };
    (fresh.attempts || []).forEach(pushAtt);
    (imp.attempts || []).forEach((a, i) => pushAtt(a, (fresh.attempts || []).length + i));
    out.attempts = attOrder.map((k) => attByKey.get(k));
    const fc = fresh.current || {};
    const ic = imp.current || {};
    const impWins = (ic.updatedAt || 0) >= (fc.updatedAt || 0);
    const chosen = { ...(impWins ? fc : ic), ...(impWins ? ic : fc) };
    ['runs', 'submits', 'ce', 're', 'wa', 'ok', 'sec'].forEach((k) => { chosen[k] = Math.max(fc[k] || 0, ic[k] || 0); });
    if ((ic.hist || []).length > (fc.hist || []).length) chosen.hist = ic.hist;
    else if ((fc.hist || []).length > (ic.hist || []).length) chosen.hist = fc.hist;
    if (chosen.code && chosen.codeRoundId && chosen.roundId && chosen.codeRoundId !== chosen.roundId) {
      chosen.code = ''; chosen.codeRoundId = ''; chosen.codeCapturedAt = 0; chosen.codeCaptureFailed = true;
    }
    if (!chosen.code) {
      const src = [ic, fc].find((c) => c.code && c.codeRoundId && c.codeRoundId === chosen.roundId);
      if (src) {
        chosen.code = src.code; chosen.codeRoundId = src.codeRoundId; chosen.codeCapturedAt = src.codeCapturedAt || 0;
        if (!src.codeCaptureFailed) chosen.codeCaptureFailed = false;
      }
    }
    if (!chosen.aiAnalysis) chosen.aiAnalysis = ic.aiAnalysis || fc.aiAnalysis || '';
    // acEvents 按 id 并集，与 tracker.js mergeStores 保持一致（导入备份不丢优化事件）。
    {
      const evById = new Map();
      const evOrder = [];
      [fc, ic].forEach((c) => {
        (Array.isArray(c.acEvents) ? c.acEvents : []).forEach((e) => {
          if (!e || typeof e !== 'object' || !e.id) return;
          if (!evById.has(e.id)) { evById.set(e.id, e); evOrder.push(e.id); }
        });
      });
      chosen.acEvents = evOrder.map((k) => evById.get(k));
    }
    out.current = chosen;
    const earliest = (a, b) => (a && b ? (a <= b ? a : b) : (a || b || ''));
    const latestStr = (a, b) => (a && b ? (a >= b ? a : b) : (a || b || ''));
    out.firstAcAt = earliest(fresh.firstAcAt, imp.firstAcAt);
    out.firstAcDate = earliest(fresh.firstAcDate, imp.firstAcDate);
    out.lastAcDate = latestStr(fresh.lastAcDate, imp.lastAcDate);
    out.bestAcAt = latestStr(fresh.bestAcAt, imp.bestAcAt);
    ['acCount', 'optCount', 'reviewRounds'].forEach((k) => { out[k] = Math.max(fresh[k] || 0, imp[k] || 0); });
    const maxNullable = (a, b) => (a == null ? b : (b == null ? a : Math.max(a, b)));
    const minNullable = (a, b) => (a == null ? b : (b == null ? a : Math.min(a, b)));
    out.bestRtPct = maxNullable(fresh.bestRtPct, imp.bestRtPct);
    out.bestMemPct = maxNullable(fresh.bestMemPct, imp.bestMemPct);
    out.bestRtMs = minNullable(fresh.bestRtMs, imp.bestRtMs);
    out.bestMemMb = minNullable(fresh.bestMemMb, imp.bestMemMb);
    out.lastAcAtMs = maxNullable(fresh.lastAcAtMs ?? null, imp.lastAcAtMs ?? null);
    out.processedCheckIds = [...new Set([...(fresh.processedCheckIds || []), ...(imp.processedCheckIds || [])])].slice(-200);
    out.acMilestoneRoundIds = [...new Set([...(fresh.acMilestoneRoundIds || []), ...(imp.acMilestoneRoundIds || [])])].slice(-200);
    return out;
  }

  fileInput.onchange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      setStatus(`导入文件过大（约 ${(file.size / 1024 / 1024).toFixed(1)}MB，上限 5MB），已拒绝导入`, true);
      fileInput.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('格式无效');
        }
        const valid = {};
        const skipped = [];
        for (const [slug, entry] of Object.entries(parsed)) {
          if (!slug || slug === 'default' || !isValidImportEntry(entry)) { skipped.push(slug || '(空名)'); continue; }
          valid[slug] = entry;
        }
        reloadStoreFromStorage().then(() => {
          for (const [slug, entry] of Object.entries(valid)) {
            store[slug] = store[slug] ? mergeImportedEntry(store[slug], entry) : entry;
          }
          pushStoreToOpenTabs(store, false);
          render();
          const skippedTip = skipped.length ? `，跳过 ${skipped.length} 条无效记录（${skipped.slice(0, 5).join(', ')}${skipped.length > 5 ? '…' : ''}）` : '';
          setStatus(`成功导入 ${Object.keys(valid).length} 道题的记录${skippedTip}！`);
          fileInput.value = '';
        });
      } catch (err) {
        setStatus('JSON 文件解析失败，请确认选择的是备份文件', true);
        fileInput.value = '';
      }
    };
    reader.readAsText(file);
  };

  const elGhEnabled = document.getElementById('cfg-gh-enabled');
  const elGhToken = document.getElementById('cfg-gh-token');
  const elGhOwner = document.getElementById('cfg-gh-owner');
  const elGhRepo = document.getElementById('cfg-gh-repo');
  const elGhBranch = document.getElementById('cfg-gh-branch');
  const elGhDir = document.getElementById('cfg-gh-dir');
  const elAiProvider = document.getElementById('cfg-ai-provider');
  const elAiModel = document.getElementById('cfg-ai-model');
  const elAiKey = document.getElementById('cfg-ai-key');

  function collectSettings() {
    return {
      ghEnabled: elGhEnabled.checked,
      ghToken: elGhToken.value.trim(),
      ghOwner: elGhOwner.value.trim(),
      ghRepo: elGhRepo.value.trim() || 'lc-auto-tracker',
      ghBranch: elGhBranch.value.trim() || 'main',
      ghDir: elGhDir.value.trim() || 'solutions',
      aiProvider: elAiProvider.value,
      aiModel: elAiModel.value.trim(),
      aiApiKey: elAiKey.value.trim()
    };
  }

  document.getElementById('btn-save-cfg').onclick = () => {
    const cfg = collectSettings();
    chrome.storage.local.set({ [SETTINGS_KEY]: cfg }, () => {
      setStatus('✅ GitHub 与 AI 配置已保存到本地浏览器！');
    });
  };

  document.getElementById('btn-test-gh').onclick = () => {
    const cfg = collectSettings();
    chrome.storage.local.set({ [SETTINGS_KEY]: cfg }, () => {
      setStatus('正在测试 GitHub 仓库连接...');
      chrome.runtime.sendMessage({ type: 'LC_TEST_GITHUB' }, (res) => {
        if (res && res.ok) {
          setStatus(`✅ 连接成功: ${res.fullName} (默认分支: ${res.defaultBranch})`);
        } else {
          setStatus(`❌ ${(res && res.error) || '连接失败'}`, true);
        }
      });
    });
  };

  document.getElementById('btn-rebuild-index').onclick = () => {
    // 索引已改由 CI 的 tools/build_indexes.py 单一生成，扩展不再刷新 README/docs。
    setStatus('ℹ️ 总看板（docs/dashboard.md）与索引由 GitHub Actions 在推送版本/meta 后自动重建，无需手动刷新。');
  };

  document.getElementById('btn-deploy-wf').onclick = () => {
    const cfg = collectSettings();
    chrome.storage.local.set({ [SETTINGS_KEY]: cfg }, () => {
      setStatus('正在向仓库部署 .github/workflows/ai-review.yml ...');
      chrome.runtime.sendMessage({ type: 'LC_DEPLOY_WORKFLOW' }, (res) => {
        if (res && res.ok) {
          setStatus('✅ 工作流已部署！请在 GitHub 仓库 Secrets 中添加 GEMINI_API_KEY 或 OPENAI_API_KEY');
        } else {
          setStatus(`❌ ${(res && res.error) || '部署失败'}`, true);
        }
      });
    });
  };

  elSearch.oninput = render;
  elFilter.onchange = render;

  // SQL 50 事件监听
  elSql50Search.oninput = renderSql50;
  elSql50Filter.onchange = renderSql50;
  btnSql50Refresh.onclick = () => {
    reloadStoreFromStorage().then(() => {
      loadSql50Catalog().then(() => {
        renderSql50();
        setStatus('✅ SQL 50 进度已刷新');
      });
    });
  };
  btnSql50OpenDashboard.onclick = async () => {
    const repo = await getGhOwnerRepo();
    chrome.tabs.create({ url: `https://github.com/${repo}/blob/main/docs/sql-50.md` });
  };

  // 加载 SQL 50 目录
  let SQL50_CATALOG = null;
  async function loadSql50Catalog() {
    if (SQL50_CATALOG) return SQL50_CATALOG;
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'LC_GET_SQL50_CATALOG' }, (res) => {
        if (res && res.ok && res.catalog) {
          SQL50_CATALOG = res.catalog;
        }
        resolve(SQL50_CATALOG || {});
      });
    });
  }

  async function getGhOwnerRepo() {
    return new Promise((resolve) => {
      chrome.storage.local.get([SETTINGS_KEY], (res) => {
        const cfg = (res && res[SETTINGS_KEY]) || {};
        resolve(`${cfg.ghOwner || ''}/${cfg.ghRepo || 'lc-auto-tracker'}`);
      });
    });
  }

  function renderSql50() {
    const q = (elSql50Search.value || '').trim().toLowerCase();
    const flt = elSql50Filter.value;

    loadSql50Catalog().then((catalog) => {
      if (!catalog) {
        elSql50List.textContent = '';
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.textContent = '无法加载 SQL 50 目录，请重试';
        elSql50List.appendChild(empty);
        return;
      }

      let doneCount = 0;
      let totalMins = 0;
      const items = [];

      for (const [slug, info] of Object.entries(catalog)) {
        const entry = store[slug];
        const isDone = entry && getRounds(entry).some((r) => r.last === 'AC' || (r.hist && r.hist.includes('AC')));
        const latestRound = entry ? getRounds(entry).slice(-1)[0] : null;
        const mins = latestRound ? Math.max(1, Math.round((latestRound.sec || 0) / 60)) : 0;
        if (isDone) {
          doneCount++;
          totalMins += mins;
        }

        const titleDisp = info.qid ? `${info.qid}. ${info.title}` : info.title;
        const topic = info.topic || '-';
        const difficulty = info.difficulty || '-';

        if (flt === 'done' && !isDone) continue;
        if (flt === 'todo' && isDone) continue;
        if (q && !slug.toLowerCase().includes(q) && !titleDisp.toLowerCase().includes(q) && !topic.toLowerCase().includes(q)) continue;

        items.push({ slug, info, titleDisp, topic, difficulty, isDone, mins, entry, latestRound });
      }

      // 排序：先按专题，再按题号
      const topicOrder = [
        'Basic Select', 'Basic Joins', 'Aggregation', 'Sorting and Grouping',
        'Advanced Select and Joins', 'String and Date Functions', 'Subqueries',
        'Window Functions', 'Pivoting'
      ];
      items.sort((a, b) => {
        const ta = topicOrder.indexOf(a.topic);
        const tb = topicOrder.indexOf(b.topic);
        if (ta !== tb) return ta - tb;
        return (a.info.qid || 0) - (b.info.qid || 0);
      });

      elSql50Done.textContent = String(doneCount);
      elSql50Total.textContent = String(Object.keys(catalog).length);
      elSql50Pct.textContent = `${((doneCount / Object.keys(catalog).length) * 100).toFixed(1)}%`;
      elSql50Mins.textContent = `${totalMins}m`;

      elSql50List.textContent = '';
      if (!items.length) {
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.textContent = '暂无匹配的题目';
        elSql50List.appendChild(empty);
        return;
      }

      let currentTopic = '';
      for (const it of items) {
        if (it.topic !== currentTopic) {
          currentTopic = it.topic;
          const topicHeader = document.createElement('div');
          topicHeader.style.cssText = 'padding: 8px 9px 4px; font-weight: 700; color: #38bdf8; font-size: 11px; border-bottom: 1px solid #1e293b; margin-top: 4px;';
          topicHeader.textContent = currentTopic;
          elSql50List.appendChild(topicHeader);
        }

        const row = document.createElement('div');
        row.className = 'item';

        const main = document.createElement('div');
        main.className = 'item-main';

        const tDiv = document.createElement('div');
        tDiv.className = 'item-title';
        tDiv.textContent = it.titleDisp;
        tDiv.title = it.slug;

        const subDiv = document.createElement('div');
        subDiv.className = 'item-sub';

        const tagStatus = document.createElement('span');
        tagStatus.className = `tag ${it.isDone ? 'tag-ac' : 'tag-err'}`;
        tagStatus.textContent = it.isDone ? '✅' : '⬜';

        const tagDiff = document.createElement('span');
        tagDiff.className = 'tag';
        tagDiff.style.background = it.difficulty === 'Easy' ? '#166534' : (it.difficulty === 'Medium' ? '#92400e' : '#991b1b');
        tagDiff.style.color = it.difficulty === 'Easy' ? '#dcfce7' : (it.difficulty === 'Medium' ? '#fef3c7' : '#fee2e2');
        tagDiff.textContent = it.difficulty;

        const tagMins = document.createElement('span');
        tagMins.className = 'tag tag-rnd';
        tagMins.textContent = it.isDone ? `${it.mins}m` : '—';

        subDiv.append(tagStatus, tagDiff, tagMins);

        main.append(tDiv, subDiv);

        const actions = document.createElement('div');
        actions.className = 'item-actions';

        if (it.isDone && it.entry) {
          const viewBtn = document.createElement('button');
          viewBtn.className = 'btn-blue btn-mini';
          viewBtn.textContent = '👁️ 查看';
          viewBtn.title = '查看该题的详细记录';
          viewBtn.onclick = () => {
            // 切换到记录标签页并搜索
            tabRecords.click();
            elSearch.value = it.slug;
            render();
          };
          actions.appendChild(viewBtn);
        }

        row.append(main, actions);
        elSql50List.appendChild(row);
      }
    });
  }

  chrome.storage.local.get([SETTINGS_KEY], (res) => {
    const cfg = (res && res[SETTINGS_KEY]) || {};
    elGhEnabled.checked = Boolean(cfg.ghEnabled);
    elGhToken.value = cfg.ghToken || '';
    elGhOwner.value = cfg.ghOwner || '';
    elGhRepo.value = cfg.ghRepo || 'lc-auto-tracker';
    elGhBranch.value = cfg.ghBranch || 'main';
    elGhDir.value = cfg.ghDir || 'solutions';
    elAiProvider.value = cfg.aiProvider || 'none';
    elAiModel.value = cfg.aiModel || '';
    elAiKey.value = cfg.aiApiKey || '';
  });

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    render();
    const readAfterPing = () => {
      reloadStoreFromStorage().then((s) => {
        if (s && Object.keys(s).length > 0) { hasLoadedOnce = true; render(); return; }
        // 同步还没落地（tracker 正忙/刚加载）时再隔时重试两次，最后才认定确实无记录。
        setTimeout(() => reloadStoreFromStorage().then((s2) => {
          if (s2 && Object.keys(s2).length > 0) hasLoadedOnce = true;
          render();
        }), 400);
        setTimeout(() => {
          reloadStoreFromStorage().then(() => { hasLoadedOnce = true; render(); });
        }, 1100);
      });
    };
    if (tabs && tabs[0]) {
      // 等 bridge 回复（tracker 已把 store 写进 chrome.storage 并提交）后再读，不抢在写入落地前读空。
      chrome.tabs.sendMessage(tabs[0].id, { type: 'LC_REQUEST_SYNC' }, () => {
        void chrome.runtime.lastError;
        readAfterPing();
      });
    } else {
      readAfterPing();
    }
  });
})();