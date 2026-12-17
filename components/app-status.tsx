"use client";

import { useEffect, useRef, useState } from "react";
import { BASE_PATH } from "@/lib/format";

export function AppStatus() {
  const [online, setOnline] = useState(true);
  const [updateReady, setUpdateReady] = useState(false);
  const reloadAfterUpdate = useRef(false);

  useEffect(() => {
    const syncOnline = () => setOnline(navigator.onLine);
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);

    const onControllerChange = () => {
      if (reloadAfterUpdate.current) window.location.reload();
    };
    navigator.serviceWorker?.addEventListener("controllerchange", onControllerChange);

    navigator.serviceWorker?.register(`${BASE_PATH}/sw.js`, {
      scope: `${BASE_PATH}/`,
    }).then((reg) => {
      if (reg.waiting && navigator.serviceWorker.controller) setUpdateReady(true);
      reg.addEventListener("updatefound", () => {
        const worker = reg.installing;
        if (!worker) return;
        const onStateChange = () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            setUpdateReady(true);
          }
        };
        worker.addEventListener("statechange", onStateChange);
      });
      void reg.update().catch(() => undefined);
    }).catch(() => undefined);

    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
      navigator.serviceWorker?.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  const applyUpdate = async () => {
    const registration = await navigator.serviceWorker?.getRegistration(`${BASE_PATH}/`);
    reloadAfterUpdate.current = true;
    registration?.waiting?.postMessage({ type: "SKIP_WAITING" });
  };

  if (online && !updateReady) return null;
  return (
    <div className="app-status" role="status" aria-live="polite">
      {!online && <span>Sem conexão · seus dados continuam neste aparelho.</span>}
      {updateReady && (
        <span>
          Atualização disponível. <button type="button" onClick={applyUpdate}>Atualizar agora</button>
        </span>
      )}
    </div>
  );
}
