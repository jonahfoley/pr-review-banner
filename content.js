(function () {
  'use strict';

  const BANNER_ID = 'pr-review-badge-banner';
  const CACHE_KEY_PREFIX = 'pr_cache_';
  const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

  function isRepoLandingPage() {
    const parts = location.pathname.split('/').filter(Boolean);
    return parts.length === 2;
  }

  function getRepoInfo() {
    const parts = location.pathname.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    const ghTopLevel = ['marketplace', 'explore', 'trending', 'notifications', 'settings', 'login', 'signup'];
    if (ghTopLevel.includes(parts[0])) return null;
    return { owner: parts[0], repo: parts[1] };
  }

  function getLoggedInUser() {
    const meta = document.querySelector('meta[name="user-login"]');
    return meta?.getAttribute('content') || null;
  }

  function removeBanner() {
    document.getElementById(BANNER_ID)?.remove();
  }

  function createBanner(state, content) {
    const el = document.createElement('div');
    el.id = BANNER_ID;
    el.className = `prb-banner prb-${state}`;
    el.innerHTML = content;
    return el;
  }

  function injectBanner(banner) {
    const anchors = [
      () => document.querySelector('#repository-container-header'),
      () => document.querySelector('[data-target="react-app.reactRoot"] > div > div'),
      () => document.querySelector('main'),
      () => document.querySelector('#js-repo-pjax-container'),
    ];

    for (const getAnchor of anchors) {
      const anchor = getAnchor();
      if (anchor) {
        anchor.insertAdjacentElement('beforebegin', banner);
        return;
      }
    }

    document.body.prepend(banner);
  }

  async function getCachedCount(cacheKey) {
    return new Promise(resolve => {
      chrome.storage.local.get(cacheKey, result => {
        const cached = result[cacheKey];
        if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
          resolve(cached.count);
        } else {
          resolve(null);
        }
      });
    });
  }

  function setCachedCount(cacheKey, count) {
    chrome.storage.local.set({ [cacheKey]: { count, ts: Date.now() } });
  }

  async function fetchReviewCount(owner, repo, username, token) {
    const cacheKey = CACHE_KEY_PREFIX + `${owner}_${repo}_${username}`;
    const cached = await getCachedCount(cacheKey);
    if (cached !== null) return { count: cached, fromCache: true };

    const q = `is:open is:pr review-requested:${username} repo:${owner}/${repo}`;
    const url = `https://api.github.com/search/issues?q=${encodeURIComponent(q)}&per_page=1`;

    const headers = { Accept: 'application/vnd.github.v3+json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(url, { headers });

    if (res.status === 401) throw Object.assign(new Error('Unauthorized'), { code: 401 });
    if (res.status === 403) throw Object.assign(new Error('Forbidden / rate-limited'), { code: 403 });
    if (!res.ok) throw new Error(`GitHub API error ${res.status}`);

    const data = await res.json();
    setCachedCount(cacheKey, data.total_count);
    return { count: data.total_count, fromCache: false };
  }

  async function run() {
    removeBanner();

    if (!isRepoLandingPage()) return;

    const repoInfo = getRepoInfo();
    if (!repoInfo) return;

    const username = getLoggedInUser();
    if (!username) return;

    const { owner, repo } = repoInfo;

    const loadingBanner = createBanner('loading',
      `<span class="prb-icon">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>
      </span>
      <span class="prb-text">Checking PR review requests...</span>`
    );
    injectBanner(loadingBanner);

    const stored = await new Promise(res => chrome.storage.sync.get(['githubToken', 'showClearBanner'], res));
    const token = stored.githubToken || null;
    const showClearBanner = stored.showClearBanner !== false; // default true

    try {
      const { count } = await fetchReviewCount(owner, repo, username, token);
      removeBanner();

      const prUrl = `https://github.com/${owner}/${repo}/pulls?q=is%3Aopen+is%3Apr+review-requested%3A${username}`;

      let banner;
      if (count === 0) {
        if (!showClearBanner) return; // user opted out of the all-clear banner
        banner = createBanner('clear',
          `<span class="prb-icon prb-icon-check">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M13.78 4.22a.75.75 0 010 1.06l-7.25 7.25a.75.75 0 01-1.06 0L2.22 9.28a.75.75 0 011.06-1.06L6 10.94l6.72-6.72a.75.75 0 011.06 0z"/></svg>
          </span>
          <span class="prb-text">No outstanding PR reviews for you in <strong>${owner}/${repo}</strong></span>`
        );
      } else {
        banner = createBanner('pending',
          `<span class="prb-icon prb-icon-alert">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0114.082 15H1.918a1.75 1.75 0 01-1.543-2.575zm1.763.707a.25.25 0 00-.44 0L1.698 13.132a.25.25 0 00.22.368h12.164a.25.25 0 00.22-.368zm-.53 3.996v2.5a.75.75 0 01-1.5 0v-2.5a.75.75 0 011.5 0zM9 11a1 1 0 11-2 0 1 1 0 012 0z"/></svg>
          </span>
          <span class="prb-text">
            <strong>${count} PR${count !== 1 ? 's' : ''}</strong> in <strong>${owner}/${repo}</strong> ${count !== 1 ? 'are' : 'is'} awaiting your review
          </span>
          <a class="prb-cta" href="${prUrl}">View ${count !== 1 ? 'all' : 'it'} &rarr;</a>`
        );
      }

      injectBanner(banner);

    } catch (err) {
      removeBanner();

      let banner;
      if (!token || err.code === 401) {
        banner = createBanner('setup',
          `<span class="prb-icon">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>
          </span>
          <span class="prb-text">Add a GitHub token in the <strong>PR Review Badge</strong> extension popup to track review requests</span>`
        );
      } else {
        banner = createBanner('error',
          `<span class="prb-icon">&#9888;</span>
          <span class="prb-text">Could not load review requests &mdash; ${err.message}</span>`
        );
      }
      injectBanner(banner);
    }
  }

  document.addEventListener('turbo:load', run);
  document.addEventListener('turbo:render', run);
  document.addEventListener('pjax:end', run);

  let lastPath = location.pathname;
  const navObserver = new MutationObserver(() => {
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      run();
    }
  });
  navObserver.observe(document.querySelector('head > title') || document.head, {
    subtree: true, childList: true, characterData: true,
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run);
  } else {
    run();
  }
})();
