"use client";

/**
 * Signs out the user via /api/auth/logout and clears any Service Worker caches
 * so no cached pages or assets survive a logout.
 */
export async function performClientLogout(): Promise<void> {
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } catch {
    // Continue clearing client caches even on network errors
  }

  try {
    if (typeof window !== "undefined" && "caches" in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      reg?.active?.postMessage({ type: "CLEAR_CACHES" });
    }
  } catch {
    // Ignore cache API restrictions
  }
}
