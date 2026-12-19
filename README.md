# 🔖 Bookmark Manager

[![Tests](https://github.com/zixygit/bookmark-manager/actions/workflows/test.yml/badge.svg)](https://github.com/zixygit/bookmark-manager/actions)

A clean, modern bookmark manager that runs entirely in your browser. No login, no backend, no sync — your bookmarks live in `localStorage` and stay with you across refreshes.

🔗 **Live demo:** https://zixygit.github.io/bookmark-manager/

---

## ✨ What it does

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
│   └── utils.js               # URL validation, title suggestion, time formatting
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

- **Edge cases handled:** malformed URLs, empty inputs, missing `localStorage`, favicon load failures, duplicate URLs, malformed import files, and oversized/`null` import payloads.
- **Accessibility:** form inputs have `aria-label`s, the undo toast uses `role="status"`, and interactive controls have `title`s.
- **No external runtime deps** besides React itself.
- Build verified with `npm run build` before each release.

---

## 📄 License

MIT — do whatever you like.
