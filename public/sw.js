self.addEventListener('install', () => {
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
    let payload = {
        title: 'Notifikasi DTP',
        body: 'Ada pembaruan baru di sistem Digital Talent Program.',
        url: '/notifications',
        tag: 'dtp-notification',
        icon: '/icon-192.png',
        badge: '/icon-192.png',
    };

    if (event.data) {
        try {
            const parsed = event.data.json();
            if (parsed && typeof parsed === 'object') {
                payload = {
                    title: parsed.title || payload.title,
                    body: parsed.body || payload.body,
                    url: parsed.url || payload.url,
                    tag: parsed.tag || payload.tag,
                    icon: parsed.icon || payload.icon,
                    badge: parsed.badge || payload.badge,
                };
            }
        } catch {
            const textBody = event.data.text();
            if (textBody) {
                payload.body = textBody;
            }
        }
    }

    event.waitUntil(
        self.registration.showNotification(payload.title, {
            body: payload.body,
            icon: payload.icon,
            badge: payload.badge,
            tag: payload.tag,
            renotify: true,
            data: { url: payload.url },
        })
    );
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    const rawUrl = event.notification && event.notification.data && event.notification.data.url
        ? String(event.notification.data.url)
        : '/notifications';

    const targetUrl = rawUrl.startsWith('/') ? `${self.location.origin}${rawUrl}` : `${self.location.origin}/notifications`;

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
            for (const client of windowClients) {
                if (client.url.startsWith(self.location.origin) && 'focus' in client) {
                    return client.focus().then((focused) => {
                        if (focused && 'navigate' in focused) {
                            return focused.navigate(targetUrl).catch(() => focused);
                        }
                        return focused;
                    });
                }
            }
            if (self.clients.openWindow) {
                return self.clients.openWindow(targetUrl);
            }
            return undefined;
        })
    );
});
