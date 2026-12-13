(() => {
    const videoModal = document.getElementById("videoModal");
    const guideVideo = document.getElementById("guideVideo");
    const onDemandVideoSource = guideVideo?.dataset.src;
    const playbackStatus = document.getElementById("guidePlaybackStatus");
    const closeVideoX = document.getElementById("closeVideoX");
    const startArBtn = document.getElementById("startArBtn");
    const startPreviewBtn = document.getElementById("startPreviewBtn");
    const topicCheck = document.querySelector(".topic-check");
    const topicChoices = topicCheck?.querySelectorAll("button");
    let opener;

    if (topicCheck) {
        const feedback = topicCheck.querySelector(".topic-feedback");
        for (const choice of topicChoices) {
            choice.addEventListener("click", () => {
                for (const option of topicChoices) option.classList.remove("is-incorrect");
                if (!choice.hasAttribute("data-correct")) {
                    choice.classList.add("is-incorrect");
                    feedback.textContent = "Try again. Use the topic summary above.";
                    return;
                }

                choice.classList.add("is-correct");
                feedback.textContent = topicCheck.dataset.feedback;
                for (const option of topicChoices) option.disabled = true;
                startArBtn.disabled = false;
                if (startPreviewBtn) startPreviewBtn.disabled = false;
                startArBtn.focus();
            });
        }
    }

    function showVideoError() {
        if (playbackStatus) playbackStatus.textContent = "The video could not load. Try opening it in a new tab.";
    }

    function openVideoPrompt(event) {
        opener = event?.currentTarget ?? (startArBtn?.disabled ? topicChoices?.[0] : startArBtn);
        videoModal.classList.add("open");
        closeVideoX?.focus();
        if (!guideVideo) return;

        if (onDemandVideoSource && !guideVideo.hasAttribute("src")) {
            guideVideo.src = onDemandVideoSource;
        }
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
        if (onDemandVideoSource && guideVideo.hasAttribute("src")) {
            guideVideo.removeAttribute("src");
            guideVideo.load();
        }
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

    if (guideVideo && !onDemandVideoSource && performance.getEntriesByType("navigation")[0]?.type !== "reload") {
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
