(() => {
  const STORAGE_KEY = 'lc_tracker_v2_store';

  window.addEventListener('lc-tracker-sync', (e) => {
    try {
      const payload = typeof e.detail === 'string' ? JSON.parse(e.detail) : e.detail;
      if (payload && typeof payload === 'object' && Object.keys(payload).length > 0) {
        chrome.storage.local.set({ [STORAGE_KEY]: payload });
      }
    } catch (err) {}
  });

  window.addEventListener('lc-tracker-need-restore', (e) => {
    try {
      const silent = Boolean(e && e.detail && e.detail.silent);
      chrome.storage.local.get([STORAGE_KEY], (res) => {
        const saved = res && res[STORAGE_KEY];
        if (saved && typeof saved === 'object' && Object.keys(saved).length > 0) {
          window.dispatchEvent(new CustomEvent('lc-tracker-restore', {
            detail: JSON.stringify({ store: saved, silent })
          }));
        } else {
          window.dispatchEvent(new CustomEvent('lc-tracker-restore-empty'));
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
      window.dispatchEvent(new CustomEvent('lc-tracker-ping'));
      sendResponse({ ok: true });
    } else if (msg.type === 'LC_RESTORE_STORE' && msg.store) {
      chrome.storage.local.set({ [STORAGE_KEY]: msg.store }, () => {
        window.dispatchEvent(new CustomEvent('lc-tracker-restore', {
          detail: JSON.stringify({ store: msg.store, replace: Boolean(msg.replace), silent: false })
        }));
        sendResponse({ ok: true });
      });
      return true;
    }
  });
})();