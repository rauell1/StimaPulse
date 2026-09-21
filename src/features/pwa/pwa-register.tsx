"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import styles from "./pwa-register.module.css";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot() {
  return navigator.onLine;
}

function getServerOnlineSnapshot() {
  return true;
}

export function PwaRegister() {
  const isOnline = useSyncExternalStore(subscribeOnline, getOnlineSnapshot, getServerOnlineSnapshot);
  const isOffline = !isOnline;

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallCard, setShowInstallCard] = useState(false);
  const [justReconnected, setJustReconnected] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const handleOnline = () => {
      setJustReconnected(true);
      const timer = setTimeout(() => {
        setJustReconnected(false);
      }, 4000);
      return () => clearTimeout(timer);
    };

    window.addEventListener("online", handleOnline);

    // Install prompt listener
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const dismissedUntil = localStorage.getItem("safaricharge_pwa_dismissed");
      if (dismissedUntil && Date.now() < Number(dismissedUntil)) {
        return;
      }
      setInstallPrompt(e as BeforeInstallPromptEvent);
      setShowInstallCard(true);
    };

    const handleAppInstalled = () => {
      setShowInstallCard(false);
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    // Service Worker registration
    if ("serviceWorker" in navigator && process.env.NODE_ENV !== "test") {
      window.addEventListener("load", () => {
        navigator.serviceWorker
          .register("/sw.js")
          .then((registration) => {
            // Check if there is already a waiting worker
            if (registration.waiting) {
              setWaitingWorker(registration.waiting);
              setUpdateAvailable(true);
            }

            registration.addEventListener("updatefound", () => {
              const newWorker = registration.installing;
              if (newWorker) {
                newWorker.addEventListener("statechange", () => {
                  if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
                    setWaitingWorker(newWorker);
                    setUpdateAvailable(true);
                  }
                });
              }
            });
          })
          .catch((err) => {
            console.error("SafariCharge Service Worker registration failed:", err);
          });
      });
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) {
      return;
    }
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === "accepted") {
      setShowInstallCard(false);
    }
    setInstallPrompt(null);
  };

  const handleDismiss = () => {
    setShowInstallCard(false);
    // Dismiss for 7 days
    localStorage.setItem("safaricharge_pwa_dismissed", String(Date.now() + 7 * 24 * 60 * 60 * 1000));
  };

  const handleUpdate = () => {
    if (waitingWorker) {
      waitingWorker.postMessage({ type: "SKIP_WAITING" });
    }
    window.location.reload();
  };

  return (
    <div className={styles.pwaContainer}>
      {/* Offline indicator badge */}
      {isOffline && (
        <div className={styles.offlineBanner} role="status" aria-live="polite">
          <span className={styles.offlineIndicator} />
          Offline Mode - Field Calculations Cached
        </div>
      )}

      {/* Back online confirmation */}
      {justReconnected && (
        <div className={styles.offlineBanner} role="status" aria-live="polite">
          <span className={styles.onlineIndicator} />
          Connected - Sync Resumed
        </div>
      )}

      {/* Update notification */}
      {updateAvailable && (
        <div className={styles.updateBanner} role="alert">
          <span>A new version of SafariCharge is available.</span>
          <button type="button" className={styles.updateButton} onClick={handleUpdate}>
            Update Now
          </button>
        </div>
      )}

      {/* Install prompt card */}
      {showInstallCard && (
        <div className={styles.installCard} role="dialog" aria-label="Install SafariCharge App">
          <div className={styles.installHeader}>
            <div className={styles.installTitle}>Install SafariCharge</div>
            <button
              type="button"
              className={styles.closeButton}
              onClick={handleDismiss}
              aria-label="Dismiss install prompt"
            >
              x
            </button>
          </div>
          <p className={styles.installText}>
            Install SafariCharge to access simulation models, solar calculations, and field guides offline on your device.
          </p>
          <div className={styles.installActions}>
            <button type="button" className={styles.installButton} onClick={handleInstall}>
              Install App
            </button>
            <button type="button" className={styles.dismissButton} onClick={handleDismiss}>
              Not Now
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
