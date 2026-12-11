(() => {
  const STORAGE_KEY = 'lc_tracker_v2_store';
  const DELETED_KEY = 'lc_tracker_deleted_v2';
  let lastSyncCommittedAt = 0;

  window.addEventListener('lc-tracker-sync', (e) => {
    try {
      const payload = typeof e.detail === 'string' ? JSON.parse(e.detail) : e.detail;
      if (payload && typeof payload === 'object' && Object.keys(payload).length > 0) {
        chrome.storage.local.set({ [STORAGE_KEY]: payload }, () => { lastSyncCommittedAt = Date.now(); });
      }
    } catch (err) {}
  });

  window.addEventListener('lc-tracker-need-restore', (e) => {
    try {
      const silent = Boolean(e && e.detail && e.detail.silent);
      chrome.storage.local.get([STORAGE_KEY, DELETED_KEY], (res) => {
        const saved = res && res[STORAGE_KEY];
        const deletedSlugs = (res && Array.isArray(res[DELETED_KEY])) ? res[DELETED_KEY] : [];
        if (saved && typeof saved === 'object' && Object.keys(saved).length > 0) {
          window.dispatchEvent(new CustomEvent('lc-tracker-restore', {
            detail: JSON.stringify({ store: saved, silent, deletedSlugs })
          }));
        } else {
          window.dispatchEvent(new CustomEvent('lc-tracker-restore-empty', {
            detail: JSON.stringify({ deletedSlugs })
          }));
        }
      });
    } catch (err) {}
  });

  window.addEventListener('lc-tracker-ac-push', (e) => {
    try {
      const payload = typeof e.detail === 'string' ? JSON.parse(e.detail) : e.detail;
      chrome.runtime.sendMessage({ type: 'LC_GITHUB_PUSH', payload }, (res) => {
        void chrome.runtime.lastError;
        window.dispatchEvent(new CustomEvent('lc-tracker-gh-status', {
          detail: JSON.stringify(res || { ok: false, error: '后台无响应' })
        }));
      });
    } catch (err) {}
  });

  // HUD 上「⬆️ GH」手动推送：强制推送（与弹窗 GH 按钮一致），不受 AC 自动推送开关影响，
  // 结果同样经 lc-tracker-gh-status 回到悬浮窗的 GH✓/GH! 标签。
  window.addEventListener('lc-tracker-gh-push', (e) => {
    try {
      const payload = typeof e.detail === 'string' ? JSON.parse(e.detail) : e.detail;
      chrome.runtime.sendMessage({ type: 'LC_GITHUB_PUSH', force: true, payload }, (res) => {
        void chrome.runtime.lastError;
        window.dispatchEvent(new CustomEvent('lc-tracker-gh-status', {
          detail: JSON.stringify(res || { ok: false, error: '后台无响应' })
        }));
      });
    } catch (err) {}
  });

  window.addEventListener('lc-tracker-ai-analyze', (e) => {
    try {
      const payload = typeof e.detail === 'string' ? JSON.parse(e.detail) : e.detail;
      chrome.runtime.sendMessage({ type: 'LC_AI_ANALYZE', payload }, (res) => {
        void chrome.runtime.lastError;
        window.dispatchEvent(new CustomEvent('lc-tracker-ai-result', {
          detail: JSON.stringify(res || { ok: false, error: 'AI 分析无响应' })
        }));
      });
    } catch (err) {}
  });

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'LC_REQUEST_SYNC') {
      // 等 tracker 同步写入 chrome.storage 提交后才回复，弹窗收到回复再读就不会读到空/旧值。
      // tracker 无记录可同步时没有事件触发，最多等 ~1.2s 后放行。
      const reqAt = Date.now();
      window.dispatchEvent(new CustomEvent('lc-tracker-ping'));
      let tries = 0;
      const poll = setInterval(() => {
        tries++;
        if (lastSyncCommittedAt >= reqAt || tries >= 15) {
          clearInterval(poll);
          sendResponse({ ok: true });
        }
      }, 80);
      return true;
    } else if (msg.type === 'LC_RESTORE_STORE' && msg.store) {
      const deletedSlugs = Array.isArray(msg.deletedSlugs) ? msg.deletedSlugs : [];
      if (deletedSlugs.length > 0) {
        // 备份持久化删除名单：之后新开的标签页靠它也不会复活已删除题目（popup 也会写一份，这里再兜底并集）。
        chrome.storage.local.get([DELETED_KEY], (res) => {
          const prev = (res && Array.isArray(res[DELETED_KEY])) ? res[DELETED_KEY] : [];
          chrome.storage.local.set({ [DELETED_KEY]: [...new Set([...prev, ...deletedSlugs])] });
        });
      }
      chrome.storage.local.set({ [STORAGE_KEY]: msg.store }, () => {
        window.dispatchEvent(new CustomEvent('lc-tracker-restore', {
          detail: JSON.stringify({ store: msg.store, replace: Boolean(msg.replace), silent: false, deletedSlugs })
        }));
        sendResponse({ ok: true });
      });
      return true;
    }
  });
})();