(function () {
  const tokenInput      = document.getElementById('token-input');
  const saveBtn         = document.getElementById('save-btn');
  const clearBtn        = document.getElementById('clear-btn');
  const toggleVis       = document.getElementById('toggle-vis');
  const statusEl        = document.getElementById('status');
  const clearCacheBtn   = document.getElementById('clear-cache-btn');
  const showClearToggle = document.getElementById('show-clear-banner');

  // Load saved settings
  chrome.storage.sync.get(['githubToken', 'showClearBanner'], ({ githubToken, showClearBanner }) => {
    if (githubToken) tokenInput.value = githubToken;
    // Default to true if never set
    showClearToggle.checked = showClearBanner !== false;
  });

  // Persist the toggle immediately on change
  showClearToggle.addEventListener('change', () => {
    chrome.storage.sync.set({ showClearBanner: showClearToggle.checked });
  });

  // Show / hide token
  toggleVis.addEventListener('click', () => {
    tokenInput.type = tokenInput.type === 'password' ? 'text' : 'password';
  });

  // Save token
  saveBtn.addEventListener('click', async () => {
    const token = tokenInput.value.trim();
    if (!token) {
      showStatus('error', 'Please enter a token first.');
      return;
    }

    saveBtn.textContent = 'Verifying...';
    saveBtn.disabled = true;

    try {
      const res = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github.v3+json',
        },
      });

      if (res.status === 401) throw new Error('Invalid token — check it and try again.');
      if (!res.ok) throw new Error(`GitHub returned ${res.status}`);

      const user = await res.json();
      chrome.storage.sync.set({ githubToken: token });
      showStatus('success', `Saved! Signed in as @${user.login}`);
    } catch (err) {
      showStatus('error', err.message);
    } finally {
      saveBtn.textContent = 'Save Token';
      saveBtn.disabled = false;
    }
  });

  // Remove token
  clearBtn.addEventListener('click', () => {
    chrome.storage.sync.remove('githubToken');
    tokenInput.value = '';
    showStatus('success', 'Token removed.');
  });

  // Clear result cache
  clearCacheBtn.addEventListener('click', () => {
    chrome.storage.local.get(null, items => {
      const cacheKeys = Object.keys(items).filter(k => k.startsWith('pr_cache_'));
      if (cacheKeys.length) {
        chrome.storage.local.remove(cacheKeys);
        showStatus('success', `Cleared ${cacheKeys.length} cached result${cacheKeys.length !== 1 ? 's' : ''}.`);
      } else {
        showStatus('success', 'Cache already empty.');
      }
    });
  });

  function showStatus(type, msg) {
    statusEl.className = `status show ${type}`;
    statusEl.textContent = msg;
    clearTimeout(statusEl._timer);
    statusEl._timer = setTimeout(() => { statusEl.className = 'status'; }, 4000);
  }
})();
