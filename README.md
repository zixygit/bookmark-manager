# 🔖 Bookmark Manager

[![Tests](https://github.com/zixygit/bookmark-manager/actions/workflows/test.yml/badge.svg)](https://github.com/zixygit/bookmark-manager/actions)

A clean, modern bookmark manager that runs entirely in your browser. No login, no backend, no sync — your bookmarks live in `localStorage` and stay with you across refreshes.

🔗 **Live demo:** https://zixygit.github.io/bookmark-manager/

---

## ✨ What it does

- **Bookmark Later browser extension** — a toolbar button that saves any open tab (including a tab you are not looking at) for later, with reminders and a Saved Tabs dashboard. It also adds a **Save for Later** button on YouTube video cards and a YouTube view in the dashboard. See [Bookmark Later](#-bookmark-later-browser-extension) below.
- **Add bookmarks** with URL + title, including automatic title suggestion derived from the domain
- **URL validation** with friendly inline errors (malformed URLs, empty input, bad hostnames)
- **Persistent storage** via `localStorage` — survives refreshes and browser restarts
- **Delete with undo** — a 5-second toast lets you restore an accidentally deleted bookmark
- **Tags & categories** — organize bookmarks with comma-separated tags; filter the list by clicking a tag
- **Search** by title or URL, live as you type
- **Duplicate detection** — paste a URL you've already saved and you'll get a warning before it's added
- **Export / Import** your full collection as a JSON file for backup or transfer between browsers
- **Favicon preview** for every link (with a graceful letter-avatar fallback if the icon fails to load)
- **Dark mode** — auto-detects your OS preference on first visit, with a manual toggle that's remembered
- **Responsive** layout that works from mobile to desktop
- **Graceful degradation** — if `localStorage` is unavailable (private mode, quota, disabled), the app still works for the session and shows a warning instead of crashing

---

## 🧩 Bookmark Later (browser extension)

`extension/` is a Manifest V3 browser extension for Chrome, Edge and Brave. It adds a **Bookmark Later** button to the browser toolbar. Use it to save any open tab for later without leaving the tab you are working on.

### What it does

- **Toolbar button** opens a popup that shows the current tab and all other open tabs in the window
- **One-click save** — the current tab is ticked by default; tick other tabs to save them **without switching to them** and without closing any tab
- **Multi-select** — save several tabs in one click
- **Save details** — title, URL, favicon (taken from the tab), date and time saved, and optional notes
- **Reminders** — Save now, Remind me in 1 hour, Remind me tomorrow (9:00), or choose a custom date and time
- **Notifications** — a system notification shows the page title; click it or **Open page** to reopen the page in a new tab
- **Saved Tabs dashboard** — search by title, URL or notes; sort by newest, oldest, title or reminder time; filter all / to revisit / completed; edit title and notes; mark as done; delete with undo; open a saved page in a new tab; see upcoming and overdue reminders
- **YouTube “Save for Later”** — a small **+ Save for Later** button on YouTube video cards (Home feed, Watch page sidebar, Search results, channel grids and Shorts shelves). One click saves title, URL, video ID, thumbnail, channel name and time. Click again to remove. Saved videos show in the dashboard’s **YouTube** tab
- **YouTube dashboard view** — thumbnail, title, channel, saved date, size-safe cards with a fallback when a thumbnail is missing, plus one-click **Open**, **Mark watched** / **Mark unwatched**, and **Delete** with undo. Shorts are labelled with a **Short** chip
- **Fuzzy search** — every search box takes small typos and letter gaps (“gthb” finds GitHub), in both views
- **Backup and restore** — export all saved tabs and videos to a JSON file, import it back on any browser (existing items are kept, duplicates skipped), or export an HTML bookmarks file that Chrome, Edge, Firefox and Safari can import
- **Keyboard shortcuts** — in the dashboard: `/` search, `1` Saved tabs, `2` YouTube, `B` backup, `Esc` clear search. In the popup: `Ctrl+Enter` (or `Cmd+Enter`) saves the selected tabs
- **Duplicate handling** — saving the same URL again does not add a second copy; `www.` and bare host names count as the same site. New notes or a new reminder update the existing entry instead. Saving a new reminder on a completed tab reopens it so the reminder can fire. YouTube videos are matched by video ID
- **Error handling** — browser pages (`chrome://`, `edge://`, `about:`, `file://`) cannot be saved and are marked in the list; storage errors show a clear message; a reminder time in the past is rejected
- **Local only** — data stays in `chrome.storage.local` on this machine. No account, no network requests, no sync
- **Light and dark theme** — the popup follows the OS theme; the dashboard has a theme toggle and matches the web app

### Install (unpacked)

1. Open `chrome://extensions` (or `edge://extensions` in Edge, `brave://extensions` in Brave).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and select the `extension/` folder in this repository.
4. Click the puzzle-piece icon and pin **Bookmark Later** to the toolbar.

### Use

1. Open a few tabs. For example, you work in Tab A and want to keep Tab B for later.
2. Click the **Bookmark Later** button in the toolbar. The popup shows the current tab and the other open tabs.
3. Tab B is listed with its favicon, title and URL. Tick it. The current tab is ticked by default, so untick it if you only want Tab B.
4. Optional: add a note and choose a reminder.
5. Click **Bookmark Later**. The tab is saved immediately and a small success message appears. Your current tab is not changed and no tab is closed.
6. Click the dashboard button in the popup header (or right-click the extension icon and choose **Options**) to open **Saved Tabs**. Search, sort, edit, mark done, delete, or open any saved page in a new tab.
7. When a reminder is due, a system notification shows the page title. Click the notification or **Open page** to reopen the saved page.

### YouTube – Save for Later

1. Open any YouTube page (Home, Search results or a watch page).
2. Each video card has a **+ Save for Later** button on the top-left of its thumbnail. Click it once. The button changes to **✓ Saved** and a small message confirms the save.
3. Click **Saved** again to remove the video.
4. Open the dashboard and switch to the **YouTube** tab (or press `2`). Your saved videos are there with their thumbnail, title, channel and saved date.

Notes:

- The button follows YouTube single-page navigation and infinite scroll. It uses a debounced `MutationObserver` plus YouTube’s `yt-navigate-finish` event, and marks each card once, so buttons never duplicate.
- Standard videos and Shorts both work. Shorts are saved under a normal watch URL and get a **Short** chip in the dashboard.
- The button works on light and dark YouTube themes and does not change the current tab or close any tab.
- Saved videos live under a separate `youtubeVideos` key in `chrome.storage.local`. The saved-tabs data (`bookmarks` key) is not changed, so existing data stays safe.
- YouTube page content itself is never changed. Only the small button is added.

### Backup, restore and shortcuts

- Click **Backup** in the dashboard header (or press `B`).
- **Export backup (JSON)** downloads `bookmark-later-backup-YYYY-MM-DD.json` with all saved tabs and YouTube videos.
- **Export browser bookmarks (HTML)** downloads a `bookmarks.html` file with two folders (“Saved tabs” and “YouTube – Save for Later”). Import it in your browser’s bookmark manager.
- **Import backup (JSON)** adds new items from a backup file. Existing items are kept, duplicates (same URL or same video ID) are skipped, and damaged or invalid items are reported. Importing never deletes data.
- Dashboard shortcuts: `/` focuses search, `Esc` clears search, `1` shows Saved tabs, `2` shows YouTube, `B` opens Backup.
- Popup shortcut: `Ctrl+Enter` (Windows/Linux) or `Cmd+Enter` (Mac) clicks “Bookmark Later” when at least one tab is ticked.

### Reminders and browser restarts

- Reminders are stored with the bookmarks in `chrome.storage.local`, so they survive browser restarts.
- A periodic alarm checks every minute, and one-shot alarms fire at the exact reminder time.
- If a reminder becomes overdue while the browser is closed, it fires once at the next browser start. A reminder is marked as shown only after its notification appears, so it does not fire twice.
- Completed (done) tabs do not trigger reminders.

### Storage and privacy

- Data is stored in `chrome.storage.local` on this machine only: saved tabs and reminders under `bookmarks`, saved YouTube videos under `youtubeVideos`.
- Favicons come from the open tab (`tab.favIconUrl`). If there is none, a letter avatar is shown. No external favicon service is called.
- YouTube thumbnails come from the video card or from `i.ytimg.com` (standard YouTube image host). If an image fails to load, a simple placeholder is shown.
- No analytics, no remote calls, no sync.

### Permissions

| Permission | Why it is needed |
|------------|------------------|
| `tabs` | Read the title, URL and favicon of open tabs, and open a saved page in a new tab |
| `storage` | Keep saved tabs and reminders in `chrome.storage.local` |
| `alarms` | Check reminders on time and after a restart |
| `notifications` | Show the reminder notification |
| YouTube site access (content script) | The “Save for Later” button on YouTube video cards. The content script runs only on `https://www.youtube.com/*` and uses only the `storage` permission above |

No extra host permissions are requested. Site access is limited to YouTube pages that show the button.

### Browser compatibility

- Needs **Chrome (or Chromium) 116 or newer**, Edge, Brave or Opera with Manifest V3. The manifest sets `minimum_chrome_version: 116` because the extension awaits `chrome.notifications.create`, which returns a promise from Chrome 116.
- **Firefox** and **Safari** are not supported. Firefox needs a different background-script manifest and the `browser.*` namespace.
- The **Bookmark Later** button is an extension toolbar button. Browser extension APIs do not allow a button in the browser's own tab bar.

### How it fits the existing project

- The web app (`src/`) keeps its behaviour. The shared helpers in `extension/lib/utils.js` are re-exported by `src/utils.js`, so the app and the extension use one copy.
- `extension/lib/bookmarkLater.js` holds the saved-tab logic: reminder times, duplicate detection, reminders, filtering and sorting. `extension/lib/youtube.js` holds the YouTube logic (video ID parsing, saved-video records, search, filter, sort). `extension/lib/search.js` has the fuzzy search helpers. `extension/lib/backup.js` has backup, restore and HTML export. All of them use no browser APIs, so the Node test suite covers them directly.
- `extension/content/youtube.js` is a small content script injected only on `https://www.youtube.com/*`. It adds the button and saves to `chrome.storage.local` with the same data shape as the dashboard.
- The extension uses the app's CSS tokens and visual style. It has no build step and no dependencies; load the `extension/` folder as it is.
- The extension uses its own storage area (`chrome.storage.local`) because a web page cannot see open tabs. Saved-later tabs show in the extension dashboard, not in the web app's `localStorage` list.

### Extension tests

`npm test` runs the app tests and the Bookmark Later tests in `tests/`. The tests cover tab eligibility, duplicate handling (including `www.` URLs and reminders on completed tabs), reminder presets, overdue reminders after a restart, duplicate-notification prevention, YouTube URL parsing (watch, youtu.be, Shorts, embed, live), saved-video records, fuzzy search, backup validation and merging, HTML export, filters, sort and formatting.

---

## 🛠 Tech stack

| Layer | Choice | Why |
|------|--------|-----|
| Framework | **React 18** | Component model, hooks |
| Build tool | **Vite 5** | Fast dev server, optimal production build |
| Storage | **localStorage** | Persistent, no backend, zero config |
| Styling | **Plain CSS** with custom properties | No UI library dependency; native theming |
| Deploy | **gh-pages** or static host | Single static bundle |

No runtime dependencies beyond React. No UI kit, no CSS-in-JS, no state library — just React hooks.

---

## 🚀 Run locally

```bash
# 1. Install dependencies
npm install

# 2. Start the dev server (hot reload at http://localhost:5173)
npm run dev

# 3. Build for production
npm run build

# 4. Preview the production build locally
npm run preview

# 5. Run the tests (Node 18+)
npm test
```

> **Node 18+** is required.

### Production build

`npm run build` outputs a static site to `dist/`. Because `vite.config.js` uses `base: './'`, the bundle uses relative paths and can be served from any subdirectory — perfect for GitHub Pages project sites.

---

## ☁️ Deploy

### GitHub Pages

```bash
# One command — builds and publishes dist/ to the gh-pages branch
npm run deploy
```

Then enable Pages in your repo settings → **Pages → Source: `gh-pages` branch**. Your app goes live at `https://<username>.github.io/<repo>/`.

> Make sure `package.json`'s `homepage` field matches your Pages URL if you want absolute asset paths, or leave it as `./` for the relative-path setup above.

### Vercel / Netlify

Import the repo and use these defaults:

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Install command:** `npm install`

No environment variables needed.

---

## 📁 Project structure

```
bookmark-manager/
├── extension/                # Bookmark Later browser extension (Manifest V3, no build step)
│   ├── manifest.json         # Permissions, toolbar button, background worker, options page
│   ├── background.js         # Reminder alarms + notifications
│   ├── storage.js            # chrome.storage.local read/write with clear errors
│   ├── ui.js                 # Small DOM helpers (favicon with fallback)
│   ├── popup.html / popup.js # Toolbar popup: open tabs, notes, reminder, save
│   ├── dashboard.html / dashboard.js # Dashboard: Saved tabs + YouTube views, backup dialog
│   ├── bookmark-later.css    # Popup + dashboard styles (same tokens as the app)
│   ├── enhancements.css      # Dashboard upgrades: view tabs, video cards, backup dialog
│   ├── content/
│   │   ├── youtube.js        # Content script: "Save for Later" button on YouTube cards
│   │   └── youtube.css       # Button + toast styles (light and dark YouTube)
│   ├── icons/                # 16, 48 and 128 px icons
│   └── lib/
│       ├── bookmarkLater.js  # Pure logic: reminders, duplicates, filter, sort
│       ├── youtube.js        # Pure logic: video IDs, saved videos, filter, sort
│       ├── search.js         # Fuzzy search helpers
│       ├── backup.js         # Backup build, parse, merge, HTML export
│       └── utils.js          # Shared helpers (also used by src/utils.js)
├── scripts/
│   └── generate-icons.mjs    # Regenerates the extension PNG icons (no dependencies)
├── public/
│   └── favicon.svg          # App icon
├── src/
│   ├── components/
│   │   ├── BookmarkCard.jsx  # Single bookmark tile (favicon, title, tags, delete)
│   │   ├── BookmarkForm.jsx  # Add form with validation + title auto-suggest
│   │   ├── BookmarkGrid.jsx  # Responsive grid of cards
│   │   ├── EmptyState.jsx    # Friendly empty placeholder
│   │   ├── Header.jsx        # Title, count, import/export, theme toggle
│   │   └── Sidebar.jsx       # Search box + tag filter + storage warning
│   ├── hooks/
│   │   ├── useBookmarks.js   # Bookmark CRUD, search, filter, import/export, undo
│   │   ├── useLocalStorage.js # Persistent state with error handling
│   │   └── useTheme.js        # Dark/light toggle with OS sync
│   ├── App.jsx                # Layout + state orchestration
│   ├── main.jsx               # React entry point
│   ├── styles.css             # All styling (theme tokens + components)
│   └── utils.js               # Re-exports shared helpers from extension/lib/utils.js
├── tests/
│   ├── bookmarkLater.test.js # Saved-tab logic tests
│   ├── youtube.test.js       # YouTube save, filter and sort tests
│   ├── search.test.js        # Fuzzy search tests
│   ├── backup.test.js        # Backup, restore and HTML export tests
│   └── utils.test.js         # URL validation, title suggestion, time formatting
├── index.html
├── vite.config.js
├── package.json
└── README.md
```

### Custom hooks

The app's logic is split into three reusable hooks so the components stay presentational:

- **`useLocalStorage(key, initial)`** — generic persistent state. SAFely reads/writes JSON, detects when storage is unavailable, and never throws.
- **`useBookmarks()`** — the domain layer. Exposes `addBookmark`, `deleteBookmark` (with undo), `updateTags`, `exportBookmarks`, `importBookmarks`, `isDuplicate`, plus derived `allTags` and `filteredBookmarks` (memoized).
- **`useTheme()`** — dark/light toggle persisted to `localStorage`, with `prefers-color-scheme` listening for first-time visitors.

---

## 🧪 Quality notes

- **Edge cases handled:** malformed URLs, empty inputs, missing `localStorage`, favicon load failures, duplicate URLs, malformed import files, and oversized/`null` import payloads. In the extension: browser pages that cannot be saved, a tab that closes before saving (the popup saves a snapshot), missing title or favicon, duplicate URLs (with or without `www.`), storage failures, reminder times in the past, reminders that become overdue while the browser is closed, repeated notifications, YouTube Shorts and standard videos, duplicate video saves, long titles (cut cleanly at 200 characters), missing thumbnails (placeholder), invalid or damaged backup files, and importing a backup into existing data.
- **Accessibility:** form inputs have `aria-label`s, the undo toast uses `role="status"`, and interactive controls have `title`s.
- **No external runtime deps** besides React itself.
- Build verified with `npm run build` before each release.

---

## 📄 License

MIT — do whatever you like.
