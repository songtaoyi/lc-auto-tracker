(() => {
  const STORAGE_KEY = 'lc_tracker_v2_store';
  const SETTINGS_KEY = 'lc_tracker_settings_v2';
  let store = {};

  const HINT_STATES = [
    { full: '🧠 独立无提示', short: '🧠独立', bg: '#065f46', fg: '#a7f3d0' },
    { full: '💡 看Tag/思路提示', short: '💡提示', bg: '#92400e', fg: '#fef3c7' },
    { full: '📖 看题解复现', short: '📖题解', bg: '#991b1b', fg: '#fee2e2' }
  ];

  const getHintMeta = (val) => HINT_STATES.find((h) => h.full === val) || HINT_STATES[0];

  const tabRecords = document.getElementById('tab-records');
  const tabSettings = document.getElementById('tab-settings');
  const paneRecords = document.getElementById('pane-records');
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

  const isRoundActive = (r) => r && ((r.runs || 0) > 0 || (r.submits || 0) > 0 || (r.sec || 0) >= 15);

  function setStatus(text, isErr = false) {
    elStatus.textContent = text;
    elStatus.style.color = isErr ? '#f87171' : '#38bdf8';
  }

  tabRecords.onclick = () => {
    tabRecords.classList.add('active');
    tabSettings.classList.remove('active');
    paneRecords.classList.remove('hidden');
    paneSettings.classList.add('hidden');
  };

  tabSettings.onclick = () => {
    tabSettings.classList.add('active');
    tabRecords.classList.remove('active');
    paneSettings.classList.remove('hidden');
    paneRecords.classList.add('hidden');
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
    const dt = r.date || new Date().toISOString().slice(0, 10);
    const hintTag = r.hint || '🧠 独立无提示';
    const mins = Math.max(1, Math.round((r.sec || 0) / 60));
    const traj = (r.hist && r.hist.length) ? r.hist.join('->') : '-';
    const rt = r.rt || '-';
    const mem = r.mem || '-';
    const firstAc = (entry && entry.firstAcAt) || '-';
    const bestAc = (entry && entry.bestAcAt) || '-';
    const acType = r.acMode || ((entry && entry.optCount > 0 && (entry.reviewRounds || 0) === 0) ? '优化(<=2天)' : '常规');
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

  function pushStoreToOpenTabs(newStore, replace = false) {
    chrome.storage.local.set({ [STORAGE_KEY]: newStore }, () => {
      chrome.tabs.query({ url: ['https://leetcode.com/*', 'https://leetcode.cn/*'] }, (tabs) => {
        for (const t of tabs) {
          chrome.tabs.sendMessage(t.id, { type: 'LC_RESTORE_STORE', store: newStore, replace }, () => {
            void chrome.runtime.lastError;
          });
        }
      });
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
      empty.textContent = '暂无匹配的刷题记录';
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
        const curIdx = HINT_STATES.findIndex((h) => h.full === (it.latest.hint || HINT_STATES[0].full));
        const nextH = HINT_STATES[(curIdx + 1) % HINT_STATES.length];
        it.latest.hint = nextH.full;
        pushStoreToOpenTabs(store, false);
        render();
        setStatus(`已将 ${it.slug} 标记为「${nextH.full}」`);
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
              it.latest.aiAnalysis = res.text;
              pushStoreToOpenTabs(store, false);
              render();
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
      ghBtn.title = '推送代码、遥测 README 并更新仓库总目录';
      ghBtn.onclick = () => {
        setStatus(`正在推送 ${it.slug} 到 GitHub 并刷新总目录...`);
        chrome.runtime.sendMessage({
          type: 'LC_GITHUB_PUSH',
          force: true,
          payload: {
            slug: it.slug,
            qid: it.entry.qid || '',
            title: it.entry.title || it.slug,
            roundNum: it.rounds.length,
            current: it.latest,
            attempts: it.entry.attempts || [],
            fullStore: store
          }
        }, (res) => {
          if (res && res.ok) {
            setStatus(`✅ 已推送至 ${res.path}${res.readmeUpdated ? '（总目录已同步更新）' : ''}`);
          } else {
            setStatus(`推送失败: ${(res && res.error) || '未知错误'}`, true);
          }
        });
      };

      const delBtn = document.createElement('button');
      delBtn.className = 'btn-red btn-mini';
      delBtn.textContent = '删';
      delBtn.onclick = () => {
        delete store[it.slug];
        pushStoreToOpenTabs(store, true);
        render();
        setStatus(`已删除 ${it.slug} 的记录`);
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
    const lines = exportPopupLines(true);
    if (!lines.length) {
      setStatus('过去 24 小时内暂无新增或更新的刷题记录', true);
      return;
    }
    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      setStatus(`✅ 已复制过去 24h 的 ${lines.length} 条 16 列记录！追加粘贴到 Excel v11 导入区末尾空白行即可`);
    });
  };

  document.getElementById('btn-copy-all').onclick = () => {
    const lines = exportPopupLines(false);
    if (!lines.length) {
      setStatus('当前暂无可导出的记录', true);
      return;
    }
    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      setStatus(`✅ 已复制全部 ${lines.length} 条 16 列记录！覆盖粘贴到 Excel v11「批量粘贴导入区」A3 即可全自动同步`);
    });
  };

  document.getElementById('btn-export-json').onclick = () => {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lc-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus('已导出 JSON 完整备份文件！');
  };

  document.getElementById('btn-import-json').onclick = () => fileInput.click();

  fileInput.onchange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('格式无效');
        }
        store = { ...store, ...parsed };
        pushStoreToOpenTabs(store, false);
        render();
        setStatus(`成功导入恢复 ${Object.keys(parsed).length} 道题的记录！`);
      } catch (err) {
        setStatus('JSON 文件解析失败，请确认选择的是备份文件', true);
      }
      fileInput.value = '';
    };
    reader.readAsText(file);
  };

  const elGhEnabled = document.getElementById('cfg-gh-enabled');
  const elGhUpdateIndex = document.getElementById('cfg-gh-update-index');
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
      ghUpdateIndex: elGhUpdateIndex.checked,
      ghToken: elGhToken.value.trim(),
      ghOwner: elGhOwner.value.trim(),
      ghRepo: elGhRepo.value.trim() || 'leetcode-solutions',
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
    const cfg = collectSettings();
    chrome.storage.local.set({ [SETTINGS_KEY]: cfg }, () => {
      setStatus('正在生成并推送 README.md、docs/by-topic.md 和 docs/blind-75.md ...');
      chrome.runtime.sendMessage({ type: 'LC_REBUILD_INDEX' }, (res) => {
        if (res && res.ok) {
          setStatus('✅ 仓库根目录 README 与题型分类索引已全部同步更新！');
        } else {
          setStatus(`❌ ${(res && res.error) || '刷新失败'}`, true);
        }
      });
    });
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

  chrome.storage.local.get([SETTINGS_KEY], (res) => {
    const cfg = (res && res[SETTINGS_KEY]) || {};
    elGhEnabled.checked = Boolean(cfg.ghEnabled);
    elGhUpdateIndex.checked = cfg.ghUpdateIndex !== false;
    elGhToken.value = cfg.ghToken || '';
    elGhOwner.value = cfg.ghOwner || '';
    elGhRepo.value = cfg.ghRepo || 'leetcode-solutions';
    elGhBranch.value = cfg.ghBranch || 'main';
    elGhDir.value = cfg.ghDir || 'solutions';
    elAiProvider.value = cfg.aiProvider || 'none';
    elAiModel.value = cfg.aiModel || '';
    elAiKey.value = cfg.aiApiKey || '';
  });

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs && tabs[0]) {
      chrome.tabs.sendMessage(tabs[0].id, { type: 'LC_REQUEST_SYNC' }, () => {
        void chrome.runtime.lastError;
      });
    }
    setTimeout(() => {
      chrome.storage.local.get([STORAGE_KEY], (res) => {
        store = (res && res[STORAGE_KEY]) || {};
        render();
      });
    }, 120);
  });
})();