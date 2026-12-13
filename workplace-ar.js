import { loadGLTF } from "./libs/loader.js";
import * as THREE from "./libs/three.js-r132/build/three.module.js";
import { bindArTracking, pickSceneObject } from "./ar-tracking.js";
import { createSceneActivity } from "./scene-activity.js";
import { createModuleRecap, mountSymptomOrbButtons } from "./module-features.js";
import { allowsInteractionMotion, animateInteractionUi, createAvatarMotion, responseGestures } from "./avatar-motion.js";

export function initializeWorkplaceAr({
  name,
  avatarPath,
  avatarMotion,
  environmentPath,
  thoughts,
  dialogueAudioMap = {},
  interactiveResponses,
  questionnaireQuestions,
  initialMood,
  thoughtMood,
  checkHint,
  summaryHeading,
  summaryItems,
  skyColor,
  action,
  orbs,
  onSceneActivityComplete,
  resetSceneActivityButton,
  resetActivity
}) {
  let currentAudio = null;
  let currentDialogue = "";
  let labThought = thoughts[0];
  let currentResponseObj = null;
  let isAudioMuted = false;
  let currentCategoryFilter = "all";

  let anchorGroup = null;
  let isTargetVisible = false;
  let isResponseLabUnlocked = false;
  let currentQuestionIndex = 0;
  let userScore = 0;
  let sceneHemiLight = null;
  let orbsGroup = null;
  let symptomOrbs = [];
  let sceneActivity;
  let refreshOrbButtons;
  let unwindRing = null;
  let unwindProgress = 0;
  let isHoldingUnwind = false;
  let isAutoUnwinding = false;

  const bubble = document.getElementById("thoughtBubble");
  const dialogueCard = document.getElementById("dialogueCard");
  const speakerLabel = document.getElementById("speakerLabel");
  const avatarMoodPill = document.getElementById("avatarMoodPill");
  const soundwave = document.getElementById("soundwaveVisualizer");
  const dockHeaderTitle = document.getElementById("dockHeaderTitle");
  const questionnairePanel = document.getElementById("questionnairePanel");
  const responseLabArea = document.getElementById("responseLabArea");
  const choices = document.getElementById("choices");
  const impactPanel = document.getElementById("impactPanel");
  const impactText = document.getElementById("impactText");
  const infoPanel = document.getElementById("infoPanel");
  const trackingPill = document.getElementById("trackingPill");
  const trackingStatusText = document.getElementById("trackingStatusText");
  const soundToggleBtn = document.getElementById("soundToggleBtn");
  const resetViewBtn = document.getElementById("resetViewBtn");
  const nextThoughtBtnQuick = document.getElementById("nextThoughtBtnQuick");
  const responseFiltersRow = document.getElementById("responseFiltersRow");
  const reviewAssessmentBtn = document.getElementById("reviewAssessmentBtn");
  const arActionBar = document.getElementById("arActionBar");
  const arPrimaryActionBtn = document.getElementById("arPrimaryActionBtn");
  const arPrimaryActionLabel = document.getElementById("arPrimaryActionLabel");
  const breathCircleProgress = document.getElementById("breathCircleProgress");
  const orbProgressPill = document.getElementById("orbProgressPill");
  const orbHint = document.getElementById("orbHint");

  /* ----------------------------------------------------
     5. AUDIO & MALE VOICE SYNTHESIS
  ---------------------------------------------------- */
  let availableVoices = [];

  const loadVoices = () => {
    if ("speechSynthesis" in window) {
      availableVoices = window.speechSynthesis.getVoices();
    }
  };
  loadVoices();
  if ("speechSynthesis" in window) {
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }

  const getBestMaleVoice = () => {
    const voices = availableVoices.length > 0
      ? availableVoices
      : ("speechSynthesis" in window ? window.speechSynthesis.getVoices() : []);

    if (!voices || voices.length === 0) return null;

    const maleNames = ["david", "mark", "guy", "george", "christopher", "ryan", "james", "andrew", "brian", "male", "alex", "fred"];
    const matchedMale = voices.find(
      (v) => v.lang.startsWith("en") && maleNames.some((m) => v.name.toLowerCase().includes(m))
    );
    if (matchedMale) return matchedMale;

    const femaleNames = ["zira", "samantha", "hazel", "susan", "female", "jenny", "aria", "victoria", "karen", "heera", "catherine"];
    const nonFemale = voices.find(
      (v) => v.lang.startsWith("en") && !femaleNames.some((f) => v.name.toLowerCase().includes(f))
    );
    if (nonFemale) return nonFemale;

    return voices.find((v) => v.lang.startsWith("en")) || voices[0];
  };

  const stopDialogueAudio = () => {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio.currentTime = 0;
      currentAudio = null;
    }
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (dialogueCard) dialogueCard.classList.remove("speaking");
    if (soundwave) soundwave.classList.remove("active");
  };

  const speakDialogue = (text) => {
    if (isAudioMuted || !("speechSynthesis" in window)) {
      stopDialogueAudio();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.94;
    utterance.pitch = 0.85;

    const maleVoice = getBestMaleVoice();
    if (maleVoice) utterance.voice = maleVoice;

    utterance.onend = () => {
      if (dialogueCard) dialogueCard.classList.remove("speaking");
      if (soundwave) soundwave.classList.remove("active");
    };

    utterance.onerror = () => {
      if (dialogueCard) dialogueCard.classList.remove("speaking");
      if (soundwave) soundwave.classList.remove("active");
    };

    window.speechSynthesis.speak(utterance);
  };

  const playDialogueAudio = (dialogueText) => {
    if (!dialogueText || isAudioMuted) return;

    stopDialogueAudio();

    if (dialogueCard) dialogueCard.classList.add("speaking");
    if (soundwave) soundwave.classList.add("active");

    const audioSrc = dialogueAudioMap[dialogueText];

    if (audioSrc) {
      const audio = new Audio(audioSrc);
      currentAudio = audio;

      audio.onended = () => {
        if (dialogueCard) dialogueCard.classList.remove("speaking");
        if (soundwave) soundwave.classList.remove("active");
        currentAudio = null;
      };

      audio.onerror = () => speakDialogue(dialogueText);

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => speakDialogue(dialogueText));
      }
    } else {
      speakDialogue(dialogueText);
    }
  };

  const setDialogue = (text, speaker = "Avatar Thought", mood = initialMood) => {
    currentDialogue = text;
    if (bubble) bubble.textContent = text;
    if (speakerLabel) speakerLabel.textContent = speaker;
    if (avatarMoodPill) avatarMoodPill.textContent = mood;
    animateInteractionUi(bubble);
  };

  if (dialogueCard) {
    dialogueCard.addEventListener("click", (event) => {
      if (event.target.closest("button")) return;
      if (currentDialogue) {
        motion?.react("consider");
        animateInteractionUi(bubble, true);
        playDialogueAudio(currentDialogue);
      }
    });
  }

  if (nextThoughtBtnQuick) {
    nextThoughtBtnQuick.addEventListener("click", (e) => {
      e.stopPropagation();
      if (isResponseLabUnlocked) generateRandomThought();
    });
  }

  if (soundToggleBtn) {
    soundToggleBtn.addEventListener("click", () => {
      isAudioMuted = !isAudioMuted;
      soundToggleBtn.textContent = isAudioMuted ? "🔇" : "🔊";
      soundToggleBtn.title = isAudioMuted ? "Unmute Audio" : "Mute Audio";
      if (isAudioMuted) {
        stopDialogueAudio();
      } else if (currentDialogue) {
        playDialogueAudio(currentDialogue);
      }
    });
  }

  if (resetViewBtn) {
    resetViewBtn.addEventListener("click", () => {
      if (arTracking.reposition()) return;
      if (anchorGroup) anchorGroup.rotation.set(0, 0, 0);
      if (infoPanel) infoPanel.textContent = "3D view reset.";
    });
  }

  const generateRandomThought = () => {
    stopDialogueAudio();
    resetSceneLighting();

    labThought = thoughts[Math.floor(Math.random() * thoughts.length)];
    setDialogue(labThought, "Avatar Thought", thoughtMood);
    playDialogueAudio(labThought);
    motion?.react("thought");

    if (questionnairePanel) questionnairePanel.style.display = "none";
    if (impactPanel) impactPanel.style.display = "none";
    if (responseLabArea) responseLabArea.style.display = "block";
    if (choices) choices.style.display = "flex";

    renderResponseChoices();
  };

  /* ----------------------------------------------------
     6. 3D LIGHTING
  ---------------------------------------------------- */
  const setupLighting = (scene) => {
    sceneHemiLight = new THREE.HemisphereLight(skyColor, 0x94a3b8, 1.0);
    scene.add(sceneHemiLight);

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.4);
    dirLight.position.set(0, 2, 2);
    scene.add(dirLight);
  };

  const updateSceneLighting = (preset) => {
    if (!sceneHemiLight || !preset) return;
    sceneHemiLight.color.setHex(preset.sky);
    sceneHemiLight.groundColor.setHex(preset.ground);
    sceneHemiLight.intensity = preset.intensity;
  };

  const resetSceneLighting = () => {
    if (!sceneHemiLight) return;
    sceneHemiLight.color.setHex(skyColor);
    sceneHemiLight.groundColor.setHex(0x94a3b8);
    sceneHemiLight.intensity = 1.0;
  };

  /* ----------------------------------------------------
     6b. AR ORBS AND HOLD INTERACTION
  ---------------------------------------------------- */
  const countExplored = () => symptomOrbs.filter(orb => orb.userData.cleared).length + Number(Boolean(sceneActivity?.completed));
  const totalActivities = (orbs?.items.length ?? 0) + 1;

  const updateOrbBadge = () => {
    refreshOrbButtons?.();
    if (!orbProgressPill) return;
    const cleared = countExplored();
    orbProgressPill.textContent = cleared === totalActivities ? `✓ ${cleared}/${totalActivities}` : `✨ ${cleared}/${totalActivities}`;
    orbProgressPill.classList.toggle("done", cleared === totalActivities);
  };

  const resetSymptomOrbs = () => {
    sceneActivity?.reset();
    symptomOrbs.forEach((orb) => {
      orb.userData.cleared = false;
      orb.material.color.setHex(orb.userData.baseColor);
      orb.material.opacity = 0.88;
      orb.scale.set(1, 1, 1);
      orb.userData.pulseAt = clock.elapsedTime;
    });
    updateOrbBadge();
  };

  const exploreSymptomOrb = orb => {
    orbHint.hidden = true;
    orb.userData.cleared = true;
    orb.material.color.setHex(0x34d399);
    orb.material.opacity = 0.95;
    orb.scale.set(0.75, 0.75, 0.75);
    orb.userData.pulseAt = clock.elapsedTime;
    animateInteractionUi(orbProgressPill, true);
    motion?.react("calm");
    updateOrbBadge();

    setDialogue(orb.userData.reply, `Stress sign • ${orb.userData.label}`, orbs.mood);
    playDialogueAudio(orb.userData.reply);

    const clearedCount = countExplored();
    if (clearedCount === totalActivities) {
      updateSceneLighting({ sky: action.skyColor, ground: 0x94a3b8, intensity: 1.25 });
      if (infoPanel) infoPanel.textContent = orbs.completed;
    } else if (infoPanel) {
      infoPanel.textContent = `Explored ${orb.userData.label} (${clearedCount}/${totalActivities}).`;
    }
  };

  const createSymptomOrbs = (parentGroup) => {
    orbsGroup = new THREE.Group();
    symptomOrbs = orbs.items.map((item, idx) => {
      const geo = new THREE.SphereGeometry(0.055, 20, 20);
      const mat = new THREE.MeshBasicMaterial({
        color: item.color,
        transparent: true,
        opacity: 0.88
      });
      const orb = new THREE.Mesh(geo, mat);
      orb.position.set(...item.pos);

      const ringGeo = new THREE.RingGeometry(0.068, 0.08, 24);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.5
      });
      orb.add(new THREE.Mesh(ringGeo, ringMat));

      orb.userData = {
        index: idx,
        baseY: item.pos[1],
        baseColor: item.color,
        label: item.label,
        reply: item.reply,
        cleared: false
      };
      orbsGroup.add(orb);
      return orb;
    });
    parentGroup.add(orbsGroup);
    updateOrbBadge();
  };

  const createUnwindRing = (parentGroup) => {
    const geo = new THREE.TorusGeometry(0.28, 0.012, 12, 48);
    const mat = new THREE.MeshBasicMaterial({
      color: action.color,
      transparent: true,
      opacity: 0.0
    });
    unwindRing = new THREE.Mesh(geo, mat);
    unwindRing.rotation.x = Math.PI / 2;
    unwindRing.position.set(0, -0.25, 0);
    parentGroup.add(unwindRing);
  };

  const completeUnwindCycle = () => {
    isHoldingUnwind = false;
    isAutoUnwinding = false;
    unwindProgress = 0;
    if (breathCircleProgress) breathCircleProgress.style.strokeDashoffset = "220";
    if (arPrimaryActionBtn) arPrimaryActionBtn.classList.remove("holding");
    if (arPrimaryActionLabel) arPrimaryActionLabel.textContent = action.completedLabel;
    updateSceneLighting({ sky: action.skyColor, ground: 0x94a3b8, intensity: 1.25 });

    setDialogue(action.dialogue, action.speaker, action.mood);
    motion?.react("calm");
    playDialogueAudio(action.dialogue);
  };

  if (arPrimaryActionBtn) {
    let pressStartTime = 0;

    const startHold = (e) => {
      e.preventDefault();
      pressStartTime = performance.now();
      isHoldingUnwind = true;
      isAutoUnwinding = false;
      arPrimaryActionBtn.classList.add("holding");
    };

    const endHold = () => {
      if (!isHoldingUnwind) return;
      const heldMs = performance.now() - pressStartTime;
      isHoldingUnwind = false;
      if (heldMs < 260 && unwindProgress < 1) {
        isAutoUnwinding = true;
      } else {
        arPrimaryActionBtn.classList.remove("holding");
      }
    };

    arPrimaryActionBtn.addEventListener("pointerdown", startHold);
    window.addEventListener("pointerup", endHold);
    window.addEventListener("pointercancel", () => {
      isHoldingUnwind = false;
      arPrimaryActionBtn.classList.remove("holding");
    });
    arPrimaryActionBtn.addEventListener("click", event => {
      if (event.detail !== 0 || !isTargetVisible) return;
      isAutoUnwinding = true;
      arPrimaryActionBtn.classList.add("holding");
    });
  }

  if (orbs && orbProgressPill) {
    orbProgressPill.addEventListener("click", () => {
      resetSymptomOrbs();
      animateInteractionUi(orbProgressPill, true);
      if (infoPanel) infoPanel.textContent = orbs.hint;
    });
  }

  /* ----------------------------------------------------
     7. STEP 1: QUICK CHECK (3 TAPS)
  ---------------------------------------------------- */
  const startQuestionnaire = () => {
    stopDialogueAudio();
    resetSceneLighting();

    if (responseLabArea) responseLabArea.style.display = "none";
    if (impactPanel) impactPanel.style.display = "none";
    if (nextThoughtBtnQuick) nextThoughtBtnQuick.style.display = "none";

    if (dockHeaderTitle) dockHeaderTitle.textContent = "📋 Step 1: Quick Check";

    currentQuestionIndex = 0;
    userScore = 0;
    labThought = thoughts[0];

    if (questionnairePanel) {
      questionnairePanel.style.display = "block";
      renderQuestion(0);
    }

    if (infoPanel) infoPanel.textContent = checkHint;
  };

  const renderQuestion = (index) => {
    if (index >= questionnaireQuestions.length) {
      renderQuestionnaireSummary();
      return;
    }

    const q = questionnaireQuestions[index];
    setDialogue(q.dialogue, `Check ${index + 1} of ${questionnaireQuestions.length}`, q.category);
    motion?.react("thought");
    playDialogueAudio(q.dialogue);

    questionnairePanel.innerHTML = `
      <div class="question-heading">
        <span class="question-category">
          ${q.category}
        </span>
        <span class="question-progress">${index + 1} / ${questionnaireQuestions.length}</span>
      </div>

      <p class="question-thought">“${q.dialogue}”</p>

      <div class="question-prompt">
        ${q.question}
      </div>

      <div id="qOptionsList">
        ${q.options
          .map(
            (opt, i) => `
          <button class="q-opt-btn" data-index="${i}">
            <span>${opt.text}</span>
            <span class="q-opt-icon"></span>
          </button>
        `
          )
          .join("")}
      </div>

      <div id="qFeedbackArea">
        <div id="qExplanationText"></div>
        <button id="qNextBtn">
          ${index + 1 < questionnaireQuestions.length ? "Next →" : "Finish Check →"}
        </button>
      </div>
    `;

    const optButtons = questionnairePanel.querySelectorAll(".q-opt-btn");
    animateInteractionUi(questionnairePanel);
    optButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const selectedIndex = parseInt(btn.getAttribute("data-index"), 10);
        handleQuestionChoice(index, selectedIndex, optButtons);
      });
    });
  };

  const handleQuestionChoice = (qIndex, selectedIndex, optButtons) => {
    const q = questionnaireQuestions[qIndex];
    const isCorrect = q.options[selectedIndex].correct;

    if (isCorrect) userScore++;
    motion?.react(isCorrect ? "nod" : "consider");
    animateInteractionUi(optButtons[selectedIndex], true);

    optButtons.forEach((btn, i) => {
      btn.disabled = true;
      const iconSpan = btn.querySelector(".q-opt-icon");
      if (q.options[i].correct) {
        btn.classList.add("is-correct");
        if (iconSpan) iconSpan.textContent = "✓";
      } else if (i === selectedIndex && !isCorrect) {
        btn.classList.add("is-incorrect");
        if (iconSpan) iconSpan.textContent = "✗";
      }
    });

    const feedbackArea = document.getElementById("qFeedbackArea");
    const explanationText = document.getElementById("qExplanationText");

    if (feedbackArea && explanationText) {
      explanationText.innerHTML = `
        <strong class="question-feedback-label${isCorrect ? " is-correct" : ""}">${isCorrect ? "✓ Correct!" : "ℹ Note:"}</strong>
        <span class="question-explanation"> ${q.explanation}</span>
      `;
      feedbackArea.style.display = "block";
      animateInteractionUi(feedbackArea);
    }

    const nextBtn = document.getElementById("qNextBtn");
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        currentQuestionIndex++;
        renderQuestion(currentQuestionIndex);
      });
    }
  };

  const renderQuestionnaireSummary = () => {
    questionnairePanel.innerHTML = `
      <div class="assessment-heading">
        <span class="assessment-status">
          CHECK COMPLETE
        </span>
        <span class="assessment-score">Score: ${userScore}/${questionnaireQuestions.length}</span>
      </div>

      <div class="assessment-traits">
        <strong>${summaryHeading}</strong>
        <ul>
          ${summaryItems.map(item => `<li>${item}</li>`).join("")}
        </ul>
      </div>

      <button id="unlockResponseLabBtn">
        Go to Step 2: Response Lab →
      </button>
    `;

    animateInteractionUi(questionnairePanel);
    const unlockBtn = document.getElementById("unlockResponseLabBtn");
    if (unlockBtn) {
      unlockBtn.addEventListener("click", () => {
        isResponseLabUnlocked = true;
        activateResponseLab();
      });
    }
  };

  /* ----------------------------------------------------
     8. STEP 2: RESPONSE LAB
  ---------------------------------------------------- */
  const activateResponseLab = () => {
    stopDialogueAudio();
    resetSceneLighting();

    if (dockHeaderTitle) dockHeaderTitle.textContent = "💬 Step 2: Response Lab";

    if (questionnairePanel) questionnairePanel.style.display = "none";
    if (impactPanel) impactPanel.style.display = "none";
    if (responseLabArea) responseLabArea.style.display = "block";
    if (choices) choices.style.display = "flex";
    if (nextThoughtBtnQuick) nextThoughtBtnQuick.style.display = "inline-flex";

    setDialogue(labThought, "Avatar Thought", thoughtMood);

    renderResponseChoices();

    if (infoPanel) infoPanel.textContent = "Tap any card below.";
  };

  const renderResponseChoices = () => {
    if (!choices) return;

    const filtered = currentCategoryFilter === "all"
      ? interactiveResponses
      : interactiveResponses.filter((r) => r.category === currentCategoryFilter);

    choices.innerHTML = filtered
      .map(
        (resp) => `
        <div class="response-card" data-id="${resp.id}">
          <div class="card-quote">"${resp.userQuote}"</div>
        </div>
      `
      )
      .join("");

    animateInteractionUi(choices);
    choices.querySelectorAll(".response-card").forEach((card) => {
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        card.click();
      });
      card.addEventListener("click", () => {
        handleSelectResponse(card.getAttribute("data-id"));
      });
    });
  };

  const handleSelectResponse = (responseId) => {
    const resp = interactiveResponses.find((r) => r.id === responseId);
    if (!resp) return;
    recap.record(responseId);

    currentResponseObj = resp;

    setDialogue(resp.avatarReply, `Avatar • ${resp.moodStatus}`, resp.moodStatus);
    motion?.react(responseGestures[resp.styleClass]);
    playDialogueAudio(resp.avatarReply);

    if (resp.lighting) updateSceneLighting(resp.lighting);

    if (responseLabArea) responseLabArea.style.display = "none";
    if (impactPanel) {
      impactPanel.style.display = "block";
      animateInteractionUi(impactPanel);

      const titleEl = document.getElementById("impactStrategyTitle");
      const badgeEl = document.getElementById("impactBadge");
      const reactionQuoteEl = document.getElementById("impactReactionQuote");

      if (titleEl) titleEl.innerHTML = `<span>${resp.icon}</span> ${resp.title}`;
      if (badgeEl) {
        badgeEl.className = `card-badge ${resp.badgeClass}`;
        badgeEl.textContent = resp.badge;
      }
      if (reactionQuoteEl) reactionQuoteEl.textContent = `"${resp.avatarReply}"`;

      const safetyBar = document.getElementById("safetyBar");
      const safetyPercent = document.getElementById("safetyPercent");
      const pressureBar = document.getElementById("pressureBar");
      const pressurePercent = document.getElementById("pressurePercent");

      if (safetyBar) safetyBar.style.width = "0%";
      if (pressureBar) pressureBar.style.width = "0%";

      setTimeout(() => {
        if (safetyBar) safetyBar.style.width = `${resp.safetyScore}%`;
        if (safetyPercent) safetyPercent.textContent = `${resp.safetyScore}%`;
        if (pressureBar) pressureBar.style.width = `${resp.pressureScore}%`;
        if (pressurePercent) pressurePercent.textContent = `${resp.pressureScore}%`;
      }, 40);

      if (impactText) {
        impactText.textContent = resp.impactBody;
      }
    }

    if (infoPanel) infoPanel.textContent = "Tap dialogue to replay voice.";
  };

  if (responseFiltersRow) {
    const pills = responseFiltersRow.querySelectorAll(".filter-pill");
    pills.forEach((pill) => {
      pill.addEventListener("click", () => {
        pills.forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        currentCategoryFilter = pill.getAttribute("data-filter");
        renderResponseChoices();
      });
    });
  }

  const returnBtn = document.getElementById("returnBtn");
  if (returnBtn) {
    returnBtn.addEventListener("click", () => {
      stopDialogueAudio();
      resetSceneLighting();

      if (impactPanel) impactPanel.style.display = "none";
      if (responseLabArea) responseLabArea.style.display = "block";
      if (choices) choices.style.display = "flex";

      setDialogue(labThought, "Avatar Thought", thoughtMood);
      if (infoPanel) infoPanel.textContent = "Select a card to test.";
    });
  }

  const replayVoiceBtn = document.getElementById("replayVoiceBtn");
  if (replayVoiceBtn) {
    replayVoiceBtn.addEventListener("click", () => {
      if (currentResponseObj && currentResponseObj.avatarReply) {
        motion?.react(responseGestures[currentResponseObj.styleClass]);
        animateInteractionUi(bubble, true);
        playDialogueAudio(currentResponseObj.avatarReply);
      }
    });
  }

  if (reviewAssessmentBtn) {
    reviewAssessmentBtn.addEventListener("click", () => {
      if (responseLabArea) responseLabArea.style.display = "none";
      if (impactPanel) impactPanel.style.display = "none";
      if (questionnairePanel) {
        questionnairePanel.style.display = "block";
        questionnairePanel.innerHTML = `
          <div class="assessment-heading">
            <span class="assessment-status">
              CHECK SUMMARY
            </span>
            <button id="closeReviewBtn">×</button>
          </div>

          <div class="assessment-traits">
            <strong>${summaryHeading}:</strong>
            <ul>
              ${summaryItems.map(item => `<li>${item}</li>`).join("")}
            </ul>
          </div>

          <button id="returnToLabBtn">
            ← Back to Response Lab
          </button>
        `;

        animateInteractionUi(questionnairePanel);
        const closeReviewBtn = document.getElementById("closeReviewBtn");
        const returnToLabBtn = document.getElementById("returnToLabBtn");
        const backHandler = () => {
          questionnairePanel.style.display = "none";
          responseLabArea.style.display = "block";
        };
        if (closeReviewBtn) closeReviewBtn.addEventListener("click", backHandler);
        if (returnToLabBtn) returnToLabBtn.addEventListener("click", backHandler);
      }
    });
  }

  /* ----------------------------------------------------
     9. INITIALIZE MINDAR & 3D MODELS
  ---------------------------------------------------- */
  let motion;
  let placementElapsed = 0.36;
  const clock = new THREE.Clock();

  const loadAvatarModel = async (signal) => {
    const avatar = await loadGLTF(avatarPath);
    if (signal.aborted) return avatar;
    avatar.scene.scale.set(0.4, 0.4, 0.4);
    avatar.scene.position.set(0, -0.4, 0);
    avatar.scene.rotation.y = -Math.PI / 2;

    motion = createAvatarMotion(avatar, avatarMotion);

    avatar.scene.updateMatrixWorld(true);
    return avatar;
  };

  const loadCustomScene = async () => {
    const environment = await loadGLTF(environmentPath);
    environment.scene.position.y = -0.4;

    environment.scene.updateMatrixWorld(true);
    return environment;
  };

  const setupAnchor = (tracking, avatarModel, sceneModel) => {
    const anchor = tracking.addAnchor(0);
    anchorGroup = anchor.group;

    anchor.group.add(sceneModel.scene);
    anchor.group.add(avatarModel.scene);
    sceneActivity = createSceneActivity(anchor.group, tracking, name.toLowerCase(), completed => {
      updateOrbBadge();
      if (completed) onSceneActivityComplete?.();
    });
    resetSceneActivityButton?.addEventListener("click", () => sceneActivity.reset(), { signal: tracking.signal });
    if (orbs) {
      createSymptomOrbs(anchor.group);
      refreshOrbButtons = mountSymptomOrbButtons(symptomOrbs, exploreSymptomOrb, tracking.signal);
    }
    if (action) createUnwindRing(anchor.group);

    anchor.onTargetFound = () => {
      if (tracking.mode === "surface" && allowsInteractionMotion()) {
        placementElapsed = 0;
        anchor.group.scale.setScalar(0.94);
      }
      avatarModel.scene.visible = true;
      sceneModel.scene.visible = true;
      if (orbsGroup) orbsGroup.visible = true;
      if (arActionBar) arActionBar.style.display = "flex";
      isTargetVisible = true;
      sceneActivity.enable();

      if (trackingPill) trackingPill.classList.add("active");
      if (trackingStatusText) trackingStatusText.textContent = tracking.mode === "preview" ? "3D preview" : "Scene placed";

      if (!isResponseLabUnlocked) {
        startQuestionnaire();
      } else {
        activateResponseLab();
      }
    };

  };

  /* ----------------------------------------------------
     10. TOUCH & ROTATION CONTROLS
  ---------------------------------------------------- */
  const enableTouchControls = (tracking) => {
    const { signal } = tracking;
    let isDragging = false;
    let activePointerId = null;
    let previousPosition = { x: 0, y: 0 };
    let dragDistance = 0;

    const DRAG_THRESHOLD = 8;
    const ROTATION_SPEED = 0.005;

    window.addEventListener("pointerdown", (event) => {
      if (!event.isPrimary || event.button !== 0) return;

      if (
        event.target instanceof Element &&
        event.target.closest(
          "button, input, textarea, select, a, dialog, #thoughtBubble, #dialogueCard, #impactPanel, #questionnairePanel, #topNav, #introModal, #videoModal, #arActionBar, .ar-hold-circle, .response-card, .filter-pill, #ui-panel, #responseLabArea"
        )
      ) {
        return;
      }

      isDragging = true;
      activePointerId = event.pointerId;
      dragDistance = 0;
      previousPosition = { x: event.clientX, y: event.clientY };
    }, { signal });

    window.addEventListener("pointermove", (event) => {
      if (!isDragging || event.pointerId !== activePointerId) return;

      const deltaX = event.clientX - previousPosition.x;
      const deltaY = event.clientY - previousPosition.y;

      dragDistance += Math.hypot(deltaX, deltaY);

      if (dragDistance >= DRAG_THRESHOLD && anchorGroup) {
        anchorGroup.rotation.y += deltaX * ROTATION_SPEED;
      }

      previousPosition = { x: event.clientX, y: event.clientY };
    }, { signal });

    window.addEventListener("pointerup", (event) => {
      if (!isDragging || event.pointerId !== activePointerId) return;

      isDragging = false;
      activePointerId = null;

      if (dragDistance >= DRAG_THRESHOLD || !isTargetVisible) return;

      if (sceneActivity?.pick(event)) return;

      const orb = pickSceneObject(tracking, event, symptomOrbs);
      if (orb) {
        exploreSymptomOrb(orb);
        return;
      }

      if (!isResponseLabUnlocked) {
        if (currentDialogue) playDialogueAudio(currentDialogue);
        return;
      }

      if (impactPanel && impactPanel.style.display === "block") return;

      generateRandomThought();
    }, { signal });

    window.addEventListener("pointercancel", () => {
      isDragging = false;
      activePointerId = null;
      dragDistance = 0;
    }, { signal });

    window.addEventListener("blur", () => {
      isDragging = false;
      activePointerId = null;
      dragDistance = 0;
    }, { signal });
  };

  /* ----------------------------------------------------
     11. INITIALIZATION
  ---------------------------------------------------- */
  const startApp = async (tracking) => {
    const { renderer, scene, camera, signal } = tracking;

    renderer.setClearAlpha(0);
    setupLighting(scene);

    const [avatar, customScene] = await Promise.all([
      loadAvatarModel(signal),
      loadCustomScene()
    ]);

    if (signal.aborted) return;
    setupAnchor(tracking, avatar, customScene);
    enableTouchControls(tracking);

    await tracking.start();
    if (signal.aborted) return;
    clock.start();

    renderer.setAnimationLoop((time, frame) => {
      tracking.update?.(time, frame);
      const delta = clock.getDelta();
      const elapsed = clock.elapsedTime;
      if (placementElapsed < 0.36 && anchorGroup) {
        placementElapsed = Math.min(placementElapsed + delta, 0.36);
        const progress = allowsInteractionMotion() ? placementElapsed / 0.36 : 1;
        anchorGroup.scale.setScalar(THREE.MathUtils.lerp(0.94, 1, 1 - (1 - progress) ** 3));
      }

      symptomOrbs.forEach((orb, idx) => {
        orb.position.y = orb.userData.baseY + Math.sin(elapsed * 2.5 + idx * 1.8) * 0.022;
        orb.rotation.y += delta * 1.0;
        const pulseAge = elapsed - orb.userData.pulseAt;
        if (Number.isFinite(pulseAge)) {
          const pulse = allowsInteractionMotion() && pulseAge < 0.45
            ? 0.33 * Math.sin(Math.PI * Math.max(pulseAge, 0) / 0.45)
            : 0;
          orb.scale.setScalar((orb.userData.cleared ? 0.75 : 1) + pulse);
          if (pulseAge >= 0.45) delete orb.userData.pulseAt;
        }
      });

      if (isHoldingUnwind || isAutoUnwinding) {
        unwindProgress = Math.min(1, unwindProgress + delta / 3.0);
        if (breathCircleProgress) {
          breathCircleProgress.style.strokeDashoffset = (220 * (1 - unwindProgress)).toFixed(1);
        }
        if (arPrimaryActionLabel) {
          arPrimaryActionLabel.textContent = unwindProgress < 0.6 ? "Relax..." : "Let Go...";
        }
        if (unwindRing) {
          const s = 0.75 + unwindProgress * 0.65;
          unwindRing.scale.set(s, s, 1);
          unwindRing.material.opacity = 0.75;
        }
        if (unwindProgress >= 1) {
          completeUnwindCycle();
        }
      } else if (unwindProgress > 0) {
        unwindProgress = Math.max(0, unwindProgress - delta * 1.8);
        if (breathCircleProgress) {
          breathCircleProgress.style.strokeDashoffset = (220 * (1 - unwindProgress)).toFixed(1);
        }
        if (unwindRing) {
          const s = 0.75 + unwindProgress * 0.65;
          unwindRing.scale.set(s, s, 1);
          unwindRing.material.opacity = unwindProgress * 0.7;
        }
        if (unwindProgress === 0 && arPrimaryActionLabel) {
          arPrimaryActionLabel.textContent = "Hold";
        }
      } else if (unwindRing) {
        unwindRing.material.opacity = Math.max(0, unwindRing.material.opacity - delta * 1.5);
      }

      motion?.update(delta, unwindProgress);
      sceneActivity?.update(delta);
      renderer.render(scene, camera);
    });
  };

  const recap = createModuleRecap(name.toLowerCase(), () => ({
    explored: symptomOrbs.filter(orb => orb.userData.cleared).length,
    sceneComplete: sceneActivity?.completed
  }), stopDialogueAudio);

  const arTracking = bindArTracking(startApp, () => {
    recap.reset();
    refreshOrbButtons = null;
    clock.stop();
    stopDialogueAudio();
    isTargetVisible = false;
    anchorGroup = null;
    motion?.stop();
    motion = null;
    placementElapsed = 0.36;
    sceneHemiLight = null;
    orbsGroup = null;
    symptomOrbs = [];
    sceneActivity = null;
    unwindRing = null;
    isHoldingUnwind = false;
    isAutoUnwinding = false;
    unwindProgress = 0;
    if (breathCircleProgress) breathCircleProgress.style.strokeDashoffset = "220";
    if (arPrimaryActionBtn) arPrimaryActionBtn.classList.remove("holding");
    if (arPrimaryActionLabel) arPrimaryActionLabel.textContent = "Hold";
    if (arActionBar) arActionBar.style.display = "none";
    resetActivity?.();
    if (questionnairePanel) questionnairePanel.style.display = "none";
    if (impactPanel) impactPanel.style.display = "none";
    if (responseLabArea) responseLabArea.style.display = "none";
    if (bubble) bubble.textContent = "Start AR to place the scene.";
  });
}
