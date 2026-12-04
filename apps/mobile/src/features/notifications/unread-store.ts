import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef, useSyncExternalStore } from 'react';

import { AppState } from 'react-native';

import { useToast } from '@/components/toast';
import { notificationPresentation } from '@/features/notifications/notification-presentation';
import { useSession } from '@/features/auth/session-provider';
import { api } from '@/lib/api';

// The number of unread notifications, kept in one place so the tab badge and the bell always agree.
let count = 0;
const listeners = new Set<() => void>();

// Change the number and tell everything that shows it.
export function setUnread(next: number) {
  if (next === count) return;
  count = next;
  listeners.forEach((listener) => listener());
}

// Reads the current unread number. It does not fetch anything by itself.
export function useUnread(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => count,
  );
}

// Only newly delivered notifications produce a banner. The first poll seeds the visible inbox state.
export function useUnreadPolling() {
  const { token, user } = useSession();
  const { showToast } = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const path = useRef(pathname);
  useEffect(() => { path.current = pathname; }, [pathname]);

  useEffect(() => {
    if (!token || !user?.role) { setUnread(0); return; }
    const role = user.role;
    let active = true;
    let loading = false;
    let latest: Set<string> | null = null;
    const load = async () => {
      if (!active || loading || AppState.currentState !== 'active') return;
      loading = true;
      try {
        const { unread, notifications } = await api.getNotifications(token);
        if (!active) return;
        setUnread(unread);
        const next = latest && notifications.find((item) => !item.readAt && !latest?.has(item.id));
        latest = new Set(notifications.map((item) => item.id));
        if (!next || path.current === '/notifications' || path.current === `/messages/${next.requestId}`) return;
        const item = notificationPresentation(next, role);
        showToast(item.title, 'info', 6000, { detail: item.detail, icon: item.icon, onPress: () => {
          void api.markNotificationRead(token, next.id).then((result) => setUnread(result.unread)).catch(() => undefined);
          router.push(item.href);
        } });
      } catch {
        // The inbox can still be opened to retry.
      } finally { loading = false; }
    };
    void load();
    const timer = setInterval(() => void load(), 12000);
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') void load(); });
    return () => { active = false; clearInterval(timer); subscription.remove(); };
  }, [token, user?.role, showToast, router]);
}

export function ForegroundNotifications() {
  useUnreadPolling();
  return null;
}
