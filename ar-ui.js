(() => {
    const videoModal = document.getElementById("videoModal");
    const intro = document.getElementById("introModal");
    const guideVideo = document.getElementById("guideVideo");
    const onDemandVideoSource = guideVideo?.dataset.src;
    const playbackStatus = document.getElementById("guidePlaybackStatus");
    const closeVideoX = document.getElementById("closeVideoX");
    const startArBtn = document.getElementById("startArBtn");
    const topicCheck = document.querySelector(".topic-check");
    const topicChoices = topicCheck?.querySelectorAll("button");
    const instruction = topicCheck?.querySelector(".topic-instruction");
    const dismissVideoBtn = document.getElementById("dismissVideoBtn");
    let opener;

    if (topicCheck) {
        const feedback = topicCheck.querySelector(".topic-feedback");
        for (const choice of topicChoices) {
            choice.addEventListener("click", () => {
                for (const option of topicChoices) option.classList.remove("is-incorrect");
                if (!choice.hasAttribute("data-correct")) {
                    choice.classList.add("is-incorrect");
                    feedback.textContent = "Not quite. Choose another answer to unlock the activity.";
                    feedback.scrollIntoView({ block: "nearest" });
                    return;
                }

                choice.classList.add("is-correct");
                topicCheck.querySelector("legend").textContent = "✓ Question complete";
                instruction.hidden = true;
                topicCheck.classList.add("is-complete");
                feedback.textContent = topicCheck.dataset.feedback;
                for (const option of topicChoices) option.disabled = true;
                startArBtn.classList.remove("is-locked");
                startArBtn.disabled = false;
                startArBtn.focus();
            });
        }
    }

    function showVideoError() {
        if (playbackStatus) playbackStatus.textContent = "The video could not load. Try opening it in a new tab.";
    }

    function openVideoPrompt(event) {
        const needsAnswer = startArBtn.classList.contains("is-locked");
        dismissVideoBtn.textContent = needsAnswer ? "Continue to question" : "Close introduction";
        opener = needsAnswer ? instruction : (event?.currentTarget ?? startArBtn);
        intro.inert = true;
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
        intro.inert = intro.classList.contains("fade-out");
        opener?.focus();
    }

    guideVideo?.addEventListener("error", showVideoError);
    guideVideo?.addEventListener("playing", () => { playbackStatus.textContent = ""; });
    document.getElementById("introGuideBtn")?.addEventListener("click", openVideoPrompt);
    document.getElementById("videoPromptBtn")?.addEventListener("click", openVideoPrompt);
    dismissVideoBtn?.addEventListener("click", dismissVideoPrompt);
    closeVideoX?.addEventListener("click", dismissVideoPrompt);
    if (videoModal) {
        videoModal.addEventListener("click", (e) => {
            if (e.target === videoModal) dismissVideoPrompt();
        });
        videoModal.addEventListener("keydown", event => {
            if (event.key === "Escape") {
                event.stopPropagation();
                dismissVideoPrompt();
            }
        });
    }

    const autoplayIntro = guideVideo && (!onDemandVideoSource || guideVideo.hasAttribute("data-autoplay-intro"));
    if (autoplayIntro && performance.getEntriesByType("navigation")[0]?.type !== "reload") {
        openVideoPrompt();
    }

    const overlay = document.getElementById("activityOverlay");
    const panel = document.getElementById("ui-panel");
    const toggle = document.getElementById("dockToggleBtn");
    const focusView = document.getElementById("focusView");
    function showQuestions(open) {
        panel.classList.toggle("minimized", !open);
        overlay.classList.toggle("questions-open", open);
        toggle.setAttribute("aria-expanded", String(open));
        document.getElementById("dockToggleArrow").textContent = open ? "Close" : "Open";
    }
    function focusScene(active) {
        overlay.classList.toggle("scene-only", active);
        focusView.setAttribute("aria-pressed", String(active));
        focusView.textContent = active ? "Show controls" : "Hide";
        focusView.setAttribute("aria-label", active ? "Show controls" : "Hide controls");
    }
    toggle.addEventListener("click", () => showQuestions(panel.classList.contains("minimized")));
    focusView.addEventListener("click", () => focusScene(!overlay.classList.contains("scene-only")));
    document.addEventListener("keydown", event => {
        if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
        if (overlay.classList.contains("scene-only")) {
            focusScene(false);
            focusView.focus();
        } else if (overlay.classList.contains("questions-open")) {
            showQuestions(false);
            toggle.focus();
        }
    });
    overlay.addEventListener("sceneend", () => {
        showQuestions(false);
        focusScene(false);
    });
    // A model tap can produce new guidance even with the controls hidden.
    const guidance = new MutationObserver(() => {
        if (overlay.classList.contains("scene-only")) focusScene(false);
    });
    guidance.observe(document.getElementById("thoughtBubble"), { childList: true });
    guidance.observe(document.getElementById("arActionBar"), {
        subtree: true, attributes: true, attributeFilter: ["hidden"]
    });
    const hint = document.getElementById("orbHint");
    if (hint) {
        const dismiss = document.createElement("button");
        dismiss.type = "button";
        dismiss.setAttribute("aria-label", "Dismiss orb tip");
        dismiss.textContent = "×";
        dismiss.addEventListener("click", () => { hint.hidden = true; });
        hint.append(dismiss);
    }
})();
