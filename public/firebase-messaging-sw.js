/* eslint-disable no-undef */
// Firebase Cloud Messaging background service worker for My Football News.
// Receives FCM data payloads ({ headline, match_tag, image_url, article_url })
// and opens the matching article inside the app when tapped.

const APP_ICON_URL = "/pwa-192x192.png";

function resolveOpenUrl(data) {
  const raw = String(
    (data && (data.article_url || data.articleUrl || data.url || data.link)) || ""
  ).trim();
  if (!raw) return "/";

  try {
    const parsed = new URL(raw, self.location.origin);
    const articleParam = parsed.searchParams.get("article") || parsed.searchParams.get("news");
    if (articleParam) {
      return `/?article=${encodeURIComponent(articleParam)}`;
    }
    const hashMatch = parsed.hash.match(/^#read-(.+)$/);
    if (hashMatch && hashMatch[1]) {
      return `/?article=${encodeURIComponent(decodeURIComponent(hashMatch[1]))}`;
    }
    const slug = parsed.pathname.split("/").filter(Boolean).pop() || "";
    if (slug && slug !== "index.html") {
      return `/?article=${encodeURIComponent(decodeURIComponent(slug))}`;
    }
  } catch {
    return `/?article=${encodeURIComponent(raw)}`;
  }
  return "/";
}

self.addEventListener("push", (event) => {
  if (!event.data) return;
  let payload = {};
  try {
    payload = event.data.json() || {};
  } catch {
    payload = { data: { headline: event.data.text() } };
  }

  const data = payload.data && typeof payload.data === "object" ? payload.data : payload;
  const notif = payload.notification && typeof payload.notification === "object" ? payload.notification : {};

  // Respect explicit disabled flag sent by server payloads
  if (String(data.disabled || "").toLowerCase() === "true") {
    return;
  }

  const title = String(data.headline || data.title || notif.title || "My Football News").trim();
  const body = String(data.match_tag || data.matchTag || data.body || notif.body || "Tap to read the full story").trim();
  const image = String(data.image_url || data.imageUrl || data.image || notif.image || "").trim();
  const openUrl = resolveOpenUrl(data);

  const options = {
    body,
    icon: APP_ICON_URL,
    badge: APP_ICON_URL,
    image: image || undefined,
    tag: String(data.match_tag || data.id || "mfn-breaking"),
    renotify: true,
    data: {
      openUrl,
      article_url: data.article_url || "",
      headline: title,
      match_tag: body,
      image_url: image,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.openUrl) || "/";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
