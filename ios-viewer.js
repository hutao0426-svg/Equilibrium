// iPadOS can report a desktop Mac user agent.
export const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function showViewerTip(before, previewHref) {
  if (!isIOS || navigator.xr?.requestSession || /XRViewer|WebXR Viewer/i.test(navigator.userAgent)) return;

  const tip = document.createElement("details");
  tip.className = "ios-viewer-tip";
  tip.innerHTML = `
    <summary>For AR on iPhone or iPad, use WebXR Viewer</summary>
    Copy this page’s link and <a href="https://apps.apple.com/app/webxr-viewer/id1295998056"
      target="_blank" rel="noopener noreferrer">download WebXR Viewer</a>.
    Open the app, paste the link into its address bar and go to the page.
    Allow camera access when prompted.
    <div>
      <button type="button" aria-live="polite">Copy page link</button>
      <a class="ios-preview">Use 3D without a camera</a>
    </div>`;
  tip.querySelector(".ios-preview").href = previewHref;
  const button = tip.querySelector("button");
  button.addEventListener("click", async () => {
    const page = new URL(location.pathname, location.origin).href;
    try {
      await navigator.clipboard.writeText(page);
      button.textContent = "Link copied";
    } catch {
      window.prompt("Copy this link into WebXR Viewer", page);
    }
  });
  before.before(tip);
  return tip;
}
