import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import GridironLegends from "./game";

const root = document.getElementById("root");
if (root) createRoot(root).render(<StrictMode><GridironLegends /></StrictMode>);

if ("serviceWorker" in navigator) {
  let reloading = false;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || reloading) return;
    reloading = true;
    window.location.reload();
  });
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then((reg) => {
      void reg.update();
      window.setInterval(() => { void reg.update(); }, 60 * 60 * 1000);
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") void reg.update();
      });
    }).catch(() => undefined);
  });
}
