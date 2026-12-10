(() => {
    const videoModal = document.getElementById("videoModal");
    const guideVideo = document.getElementById("guideVideo");
    const playbackStatus = document.getElementById("guidePlaybackStatus");
    const closeVideoX = document.getElementById("closeVideoX");
    const startArBtn = document.getElementById("startArBtn");
    let opener;

    function showVideoError() {
        if (playbackStatus) playbackStatus.textContent = "The video could not load. Try opening it in a new tab.";
    }

    function openVideoPrompt(event) {
        opener = event?.currentTarget ?? startArBtn;
        videoModal.classList.add("open");
        closeVideoX?.focus();
        if (!guideVideo) return;

        if (!event) guideVideo.muted = true;
        if (guideVideo.error) guideVideo.load();
        if (playbackStatus) playbackStatus.textContent = "";
        guideVideo.play().catch(error => {
            if (error.name === "AbortError" || !videoModal.classList.contains("open")) return;
            if (error.name === "NotAllowedError") {
                playbackStatus.textContent = "Tap Play to start the introduction.";
            } else {
                showVideoError();
            }
        });
    }

    function dismissVideoPrompt() {
        guideVideo?.pause();
        videoModal.classList.remove("open");
        opener?.focus();
    }

    guideVideo?.addEventListener("error", showVideoError);
    guideVideo?.addEventListener("playing", () => { playbackStatus.textContent = ""; });
    document.getElementById("introGuideBtn")?.addEventListener("click", openVideoPrompt);
    document.getElementById("videoPromptBtn")?.addEventListener("click", openVideoPrompt);
    document.getElementById("dismissVideoBtn")?.addEventListener("click", dismissVideoPrompt);
    closeVideoX?.addEventListener("click", dismissVideoPrompt);
    if (videoModal) {
        videoModal.addEventListener("click", (e) => {
            if (e.target === videoModal) dismissVideoPrompt();
        });
        videoModal.addEventListener("keydown", event => {
            if (event.key === "Escape") dismissVideoPrompt();
        });
    }

    // Image marker mode reloads the page when the user exits AR.
    if (guideVideo && performance.getEntriesByType("navigation")[0]?.type !== "reload") {
        openVideoPrompt();
    }

    const helpBtn = document.getElementById("helpBtn");
    if (helpBtn) {
        helpBtn.addEventListener("click", (event) => {
            if (document.body.dataset.arMode) {
                openVideoPrompt(event);
                return;
            }
            const modal = document.getElementById("introModal");
            if (modal) modal.classList.remove("fade-out");
        });
    }

    const dockToggleBtn = document.getElementById("dockToggleBtn");
    const uiPanel = document.getElementById("ui-panel");
    const dockToggleArrow = document.getElementById("dockToggleArrow");
    if (dockToggleBtn && uiPanel) {
        dockToggleBtn.addEventListener("click", () => {
            const isMin = uiPanel.classList.toggle("minimized");
            if (dockToggleArrow) dockToggleArrow.textContent = isMin ? "▲" : "▼";
        });
    }
})();
