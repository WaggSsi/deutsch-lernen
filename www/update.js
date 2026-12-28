// Web version: offline cache and updates. A new version is loaded at once while the page has not been
// used yet; later a bar offers it, so that a running exercise or chat is never cut off.
(function () {
  "use strict";
  if (window.NATIVE || !("serviceWorker" in navigator) || (location.protocol !== "https:" && location.hostname !== "localhost")) return;
  var sw = navigator.serviceWorker, used = false, last = Date.now();
  if (/[?&]neu=/.test(location.search)) history.replaceState(null, "", location.pathname + location.hash);
  ["pointerdown", "keydown"].forEach(function (n) { window.addEventListener(n, function () { used = true; }, { capture: true, once: true }); });
  sw.addEventListener("message", function (e) {
    if (e.data !== "new-version") return;
    if (e.ports[0]) e.ports[0].postMessage("ok");
    if (!used) return location.reload();
    if (document.querySelector(".upd")) return;
    var b = document.createElement("div"), t = document.createElement("span"), k = document.createElement("button");
    b.className = "upd"; b.setAttribute("role", "status"); t.textContent = "App có bản mới."; k.type = "button"; k.className = "btn"; k.textContent = "Tải lại";
    k.onclick = function () { location.reload(); };
    b.append(t, k); document.body.append(b);
  });
  sw.register("sw.js", { updateViaCache: "none" }).then(function (r) {
    // an app that stays open looks for a new version when it comes back to the front
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && Date.now() - last > 60000) { last = Date.now(); r.update().catch(function () {}); }
    });
  }).catch(function () {});
})();
