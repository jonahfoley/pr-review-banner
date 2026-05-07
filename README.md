# PR Review Badge — Chrome Extension

Shows the number of outstanding PRs awaiting your review at the top of every GitHub repository page.

---

## Installation (Developer Mode)

1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer mode** (toggle in the top-right corner)
3. Click **Load unpacked**
4. Select this folder (`pr-review-badge/`)
5. The extension will appear in your toolbar

---

## Setup

1. Click the **PR Review Badge** icon in the Chrome toolbar
2. Generate a **fine-grained** Personal Access Token at:
   `https://github.com/settings/tokens?type=beta`
3. Under **Repository access**, select **All repositories**
4. Under **Permissions → Repository permissions**, enable:
   - **Pull requests**: Read-only
   - **Metadata**: Read-only (automatically included, can't be removed)
   - Everything else can remain at "No access" — no code or repo content access needed
5. Paste the token (`github_pat_...`) into the popup and click **Save Token**
   - The popup will verify the token against the GitHub API before saving

---

## How it works

- The content script runs on every `github.com/*/*` page
- It reads your logged-in username from the GitHub page's `<meta name="user-login">` tag
- It queries the GitHub Search API:
  ```
  GET /search/issues?q=is:open+is:pr+review-requested:{you}+repo:{owner}/{repo}
  ```
- Results are **cached for 5 minutes** to respect API rate limits
- The banner updates automatically when you navigate between repos (GitHub's Turbo/PJAX navigation is handled)

---

## Banner States

| State | Meaning |
|-------|---------|
| 🟡 Yellow | PRs are awaiting your review — click "View all →" to jump to them |
| 🟢 Green  | No outstanding reviews in this repo |
| 🔵 Blue   | No token configured — click to set one up |
| 🔴 Red    | API error (check token permissions or rate limits) |

---

## Privacy

- Your GitHub token is stored **locally** in `chrome.storage.sync` (encrypted by Chrome, synced across your devices)
- No data is sent anywhere other than `api.github.com`
- Cache is stored locally in `chrome.storage.local`

---

## Extension permissions

| Permission | Reason |
|------------|--------|
| `storage` | Save your GitHub token and cache results |
| `host_permissions: github.com` | Inject the banner into GitHub pages |
| `host_permissions: api.github.com` | Query the GitHub API for PR review data |

## Token permissions (fine-grained PAT)

| GitHub permission | Level | Why |
|-------------------|-------|-----|
| Pull requests | Read-only | Query review-requested PRs via the Search API |
| Metadata | Read-only | Automatically included with all fine-grained PATs |

No code, repo contents, issues, secrets, or account permissions are needed.
