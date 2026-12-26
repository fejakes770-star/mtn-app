# Host Bridge Integration Guide (Screen 2)

All remote HTTP API calls to `mfeatures24.com.ng`, sync API keys (`MFN_AI_COMMENT_SYNC_KEY`), and `/api/mfn/*` proxy routes have been removed.

This app now runs completely standalone from local cache and accepts a direct in-process news feed when mounted as **Screen 2** inside your host website project.

---

## 1. Option A — Push the host feed directly (`setHostNewsFeed`)

Use this if your host app already holds the articles/categories array in memory or React state:

```ts
import { setHostNewsFeed } from "./src/data/mfnWebsiteApi";

setHostNewsFeed({
  articles: hostArticles,       // Array of article objects (id, title, body/content, image, category, publishedAt, tags, etc.)
  categories: hostCategories,   // Optional: array of category objects
  totalCount: hostArticles.length,
  deletedIds: [],               // Optional: IDs to remove from Screen 2 cache
});
```

Call `setHostNewsFeed(...)` whenever your host feed updates. Screen 2 immediately updates its cache and re-renders.

---

## 2. Option B — Register a full in-process bridge (`registerHostNewsBridge`)

Use this to share live articles, comments, reactions, and user auth directly between your host site and Screen 2 without HTTP requests:

```ts
import { registerHostNewsBridge } from "./src/data/mfnWebsiteApi";

registerHostNewsBridge({
  getBootstrap: async () => ({
    categories: hostCategories,
    articles: hostArticles,
    totalCount: hostArticles.length,
    deletedIds: [],
  }),
  getCategories: async () => ({ categories: hostCategories }),
  getArticles: async ({ category, offset, limit }) => ({
    articles: filterHostArticles(category).slice(offset, offset + limit),
    totalCount: filterHostArticles(category).length,
    hasMore: offset + limit < filterHostArticles(category).length,
    deletedIds: [],
  }),
  getArticleDetail: async (id) => ({
    article: findHostArticleById(id),
  }),
  getComments: async (articleId) => ({
    comments: getHostComments(articleId),
  }),
  postComment: async (articleId, payload) => addHostComment(articleId, payload),
  reactToArticle: async (articleId, payload) => addHostArticleReaction(articleId, payload),
  reactToComment: async (articleId, commentId, payload) => addHostCommentReaction(articleId, commentId, payload),
  login: async (credentials) => hostLogin(credentials),
  signup: async (payload) => hostSignup(payload),
  getCurrentUser: async () => getHostCurrentUser(),
});
```

Every method is optional — any method you omit falls back cleanly to local cache/state. You can also attach the same object to `window.__MFN_HOST_NEWS_BRIDGE__` before mounting Screen 2.

To detach the bridge:

```ts
import { clearHostNewsBridge } from "./src/data/mfnWebsiteApi";

clearHostNewsBridge();
```

---

## 3. Server-side AI Comment Sink (Optional)

The local Gemini AI Comment Agent (`server/aiCommentAgent.ts`) runs inside this app's Express server and stores comments in `.cache/ai-comments-db.json` with zero external polling.

To forward newly generated AI comments/reactions directly into your host server's database in-process:

```ts
import { registerServerAiCommentSink } from "./server/aiCommentSync";

registerServerAiCommentSink({
  isAcceptingAiComments: () => hostSettings.aiCommentsEnabled,
  onAiComment: async (comment) => {
    await saveCommentToHostDb(comment);
    return true;
  },
  onAiArticleReaction: async (articleId, voterId, reaction) => {
    await saveArticleReactionToHostDb(articleId, voterId, reaction);
    return true;
  },
  onAiCommentReaction: async (articleId, commentId, voterId, reaction) => {
    await saveCommentReactionToHostDb(articleId, commentId, voterId, reaction);
    return true;
  },
});
```

Once registered, enable forwarding in **Admin → Posts → Forward new AI comments to host site**.

---

## 4. What Was Removed

- All `fetch` calls to `https://mfeatures24.com.ng`
- `MFN_AI_COMMENT_SYNC_KEY` env var and `.env.example` entry
- `/api/mfn/bootstrap`, `/api/mfn/categories`, `/api/mfn/articles`, and `/api/mfn/news` proxy routes
- `preconnect` / `dns-prefetch` hints for `mfeatures24.com.ng` in `index.html`
- Hardcoded `mfeatures24.com.ng` hostname filter in `postSettingsStore.js` and share URL fallback in `ReaderPage.jsx`
