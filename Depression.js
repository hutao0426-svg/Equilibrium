import { loadGLTF } from "./libs/loader.js";
import * as THREE from "./libs/three.js-r132/build/three.module.js";
import { bindArTracking, pickSceneObject } from "./ar-tracking.js";
import { createSceneActivity } from "./scene-activity.js";
import { createModuleRecap, mountSymptomOrbButtons } from "./module-features.js";
import { createResponseOutcome } from "./response-outcomes.js";
import { allowsInteractionMotion, animateInteractionUi, createAvatarMotion, responseGestures } from "./avatar-motion.js";

/* ----------------------------------------------------
   1. AVATAR THOUGHT DATA & AUDIO CONFIGURATION
   All response placeholders are now created in ./assets/audio/
   and mapped directly here so replacing them with your own files
   works immediately.
---------------------------------------------------- */
const thoughts = [
  "I don't feel like doing anything today.",
  "Everything feels completely overwhelming.",
  "I'm exhausted no matter how much I sleep.",
  "I just want to stay in bed and hide away."
];

// Audio map for both diagnostic traits and response options
const dialogueAudioMap = {
  // Trait & Thought dialogues (Recorded male voice MP3s)
  "I don't feel like doing anything today.": "./assets/audio/thought1.mp3",
  "Everything feels completely overwhelming.": "./assets/audio/thought2.mp3",
  "I'm exhausted no matter how much I sleep.": "./assets/audio/thought3.mp3",
  "I just want to stay in bed and hide away.": "./assets/audio/thought4.mp3",

  // Response dialogues (Placeholder MP3s ready in assets/audio/)
  "Thank you... It feels like a weight lifted knowing I don't have to pretend.": "./assets/audio/response1.mp3",
  "I would really like that. Having someone nearby without expectations feels comforting.": "./assets/audio/response2.mp3",
  "Opening the window sounds nice... That feels like something I can actually manage.": "./assets/audio/response3.mp3",
  "Reaching out felt terrifying alone... Having your help gives me real hope.": "./assets/audio/response4.mp3",
  "I guess you think I'm just dramatic... I shouldn't have said anything at all.": "./assets/audio/response5.mp3",
  "I can barely stand up... Being told all that just makes me feel like a total failure.": "./assets/audio/response6.mp3",
  "I'm sorry for being a burden to everyone. I'll just keep quiet and disappear.": "./assets/audio/response7.mp3",

  // Orb and sunlight dialogue
  "I've felt down for a while. It helps when someone listens and gives me time to talk.": "./assets/audio/depression-low-mood.mp3",
  "I've stopped seeing friends lately. A quiet visit would feel more manageable than a big group.": "./assets/audio/depression-social-withdrawal.mp3",
  "The warm light makes the room feel less heavy.": "./assets/audio/depression-sunlight.mp3",

  // Legacy mappings for backward compatibility
  "Thank you for listening.": "./assets/audio/response_support.mp3",
  "Maybe I should take one small step today.": "./assets/audio/response_healthy.mp3",
  "I guess I'll keep these feelings to myself.": "./assets/audio/response_ignore.mp3"
};

/* ----------------------------------------------------
   2. INTERACTIVE COMMUNICATION STRATEGIES (RESPONSE LAB)
   Available ONLY in Step 2 after completing the Assessment.
---------------------------------------------------- */
const interactiveResponses = [
  {
    id: "forced_positivity",
    category: "pitfall",
    title: "Forced Positivity",
    icon: "⚠️",
    badge: "Unhelpful",
    badgeClass: "badge-pitfall",
    styleClass: "style-pitfall",
    userQuote: "Just smile! Others have it worse.",
    avatarReply: "I guess you think I'm just dramatic... I shouldn't have said anything at all.",
    audioFile: "./assets/audio/response5.mp3",
    safetyScore: 20,
    pressureScore: 84,
    moodStatus: "Unheard",
    impactBody: "Forcing cheerfulness makes people feel dismissed.",
    lighting: { sky: 0x94a3b8, ground: 0x475569, intensity: 0.75 }
  },
  {
    id: "micro_step",
    category: "action",
    title: "Offer Company",
    icon: "🌱",
    badge: "Helpful",
    badgeClass: "badge-action",
    styleClass: "style-action",
    userQuote: "Would you like me to sit with you for a while? We can just be quiet.",
    avatarReply: "I would really like that. Having someone nearby without expectations feels comforting.",
    audioFile: "./assets/audio/response2.mp3",
    safetyScore: 88,
    pressureScore: 18,
    moodStatus: "Encouraged",
    impactBody: "Offering quiet company gives them a choice and takes the pressure off talking or doing something.",
    lighting: { sky: 0xfef9c3, ground: 0xa8a29e, intensity: 1.25 }
  },
  {
    id: "harsh_push",
    category: "pitfall",
    title: "Harsh Push",
    icon: "❄️",
    badge: "Harmful",
    badgeClass: "badge-danger",
    styleClass: "style-danger",
    userQuote: "Why can't you just get over yourself?",
    avatarReply: "I'm sorry for being a burden to everyone. I'll just keep quiet and disappear.",
    audioFile: "./assets/audio/response7.mp3",
    safetyScore: 5,
    pressureScore: 96,
    moodStatus: "Shut Down",
    impactBody: "Blaming someone deepens shame and isolation.",
    lighting: { sky: 0x334155, ground: 0x1e293b, intensity: 0.5 }
  },
  {
    id: "listen_comfort",
    category: "support",
    title: "Listen & Comfort",
    icon: "💚",
    badge: "Support",
    badgeClass: "badge-support",
    styleClass: "style-support",
    userQuote: "I'm here. You don't have to pretend.",
    avatarReply: "Thank you... It feels like a weight lifted knowing I don't have to pretend.",
    audioFile: "./assets/audio/response1.mp3",
    safetyScore: 95,
    pressureScore: 8,
    moodStatus: "Relieved",
    impactBody: "Listening without trying to fix builds safety and relief.",
    lighting: { sky: 0xffedd5, ground: 0x94a3b8, intensity: 1.25 }
  }
];

/* ----------------------------------------------------
   3. CLINICAL TRAIT QUESTIONNAIRE DATA (STEP 1)
   Each trait dialogue is matched to its recorded thought audio file.
---------------------------------------------------- */
const questionnaireQuestions = [
  {
    category: "Interest and Enjoyment",
    dialogue: "I don't feel like doing anything today.",
    question: "If the avatar no longer enjoys their usual hobbies, which sign of depression does this illustrate?",
    options: [
      { text: "Difficulty making decisions", correct: false },
      { text: "Loss of interest or pleasure (anhedonia)", correct: true },
      { text: "Feeling restless", correct: false }
    ],
    explanation: "Anhedonia is a loss of interest or pleasure in activities that used to feel rewarding."
  },
  {
    category: "Duration of Low Mood",
    dialogue: "I'm exhausted no matter how much I sleep.",
    question: "Which additional detail would make this more concerning than a brief period of feeling down?",
    options: [
      { text: "Feeling low for one afternoon and then feeling better", correct: false },
      { text: "Feeling tired after one unusually busy day", correct: false },
      { text: "Feeling low and unmotivated for two weeks or longer", correct: true }
    ],
    explanation: "The introduction distinguishes a passing low mood from low mood and loss of motivation that continue over time."
  },
  {
    category: "Behavioral Pattern",
    dialogue: "I just want to stay in bed and hide away.",
    question: "Which behavioral pattern is shown if the avatar also stops spending time with friends and family?",
    options: [
      { text: "Social Withdrawal", correct: true },
      { text: "Taking a planned break", correct: false },
      { text: "Difficulty concentrating", correct: false }
    ],
    explanation: "Social withdrawal means pulling away from other people, such as spending less time with friends and family."
  },
  {
    category: "Seeking Support",
    dialogue: "Everything feels completely overwhelming.",
    question: "What next step does the introduction encourage if these feelings persist?",
    options: [
      { text: "Wait until the feelings become more severe", correct: false },
      { text: "Talk to someone you trust or a health professional", correct: true },
      { text: "Keep the feelings private until you know their cause", correct: false }
    ],
    explanation: "Talking about what has been happening is a first step toward getting support."
  }
];

/* ----------------------------------------------------
   4. APPLICATION STATE & DOM REFERENCES
---------------------------------------------------- */
let currentAudio = null;
let currentDialogue = "";
let labThought = thoughts[0];
let currentResponseObj = null;
let isAudioMuted = false;
let currentCategoryFilter = "all";

let anchorGroup = null;
let isTargetVisible = false;
let isConditionConfirmed = false; // Strictly controls Phase 1 (Assessment) vs Phase 2 (Response Lab)
let currentQuestionIndex = 0;
let userScore = 0;
let sceneHemiLight = null;
let sceneDirLight = null;
let isSunlightOn = false;
let isHoldingSun = false;
let sunProgress = 0;
let sunlightParticles = null;
let windowShade = null;
let sunlightView = null;
let orbsGroup = null;
let symptomOrbs = [];
let sceneActivity;
let refreshOrbButtons;

// DOM Elements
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
const responseOutcome = createResponseOutcome(impactPanel, "depression");

const hideResponseImpact = () => {
  responseOutcome.stop();
  impactPanel.style.display = "none";
};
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
const sunCircleProgress = document.getElementById("sunCircleProgress");
const orbProgressPill = document.getElementById("orbProgressPill");
const orbHint = document.getElementById("orbHint");

/* ----------------------------------------------------
   5. AUDIO PLAYBACK & MALE VOICE SYNTHESIS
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

  // Search for male voices to match the recorded male audio
  const maleNames = ["david", "mark", "guy", "george", "christopher", "ryan", "james", "andrew", "brian", "male", "alex", "fred"];
  const matchedMale = voices.find(
    (v) => v.lang.startsWith("en") && maleNames.some((m) => v.name.toLowerCase().includes(m))
  );
  if (matchedMale) return matchedMale;

  // Filter out known female voices to prevent sudden gender shift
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
  utterance.rate = 0.90;
  utterance.pitch = 0.85; // Low natural pitch to preserve male voice tone

  const maleVoice = getBestMaleVoice();
  if (maleVoice) {
    utterance.voice = maleVoice;
  }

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

    audio.onerror = () => {
      speakDialogue(dialogueText);
    };

    const playPromise = audio.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        speakDialogue(dialogueText);
      });
    }
  } else {
    speakDialogue(dialogueText);
  }
};

/* Dialogue Display Helper */
const setDialogue = (text, speaker = "Avatar Thought", mood = "Overwhelmed") => {
  currentDialogue = text;
  if (bubble) bubble.textContent = text;
  if (speakerLabel) speakerLabel.textContent = speaker;
  if (avatarMoodPill) avatarMoodPill.textContent = mood;
  animateInteractionUi(bubble);
};

// Tap dialogue card to replay speech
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

// Quick Next Thought Button (Active only after assessment)
if (nextThoughtBtnQuick) {
  nextThoughtBtnQuick.addEventListener("click", (e) => {
    e.stopPropagation();
    if (isConditionConfirmed) {
      generateRandomThought();
    }
  });
}

// Sound Mute/Unmute Toggle Button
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

// Reset 3D View Angle
if (resetViewBtn) {
  resetViewBtn.addEventListener("click", () => {
    if (arTracking.reposition()) return;
    if (anchorGroup) {
      anchorGroup.rotation.set(0, 0, 0);
    }
    if (infoPanel) {
      infoPanel.textContent = "3D View orientation reset.";
    }
  });
}

const generateRandomThought = () => {
  stopDialogueAudio();
  resetSceneLighting();

  labThought = thoughts[Math.floor(Math.random() * thoughts.length)];
  setDialogue(labThought, "Avatar Thought", "Struggling");
  playDialogueAudio(labThought);
  motion?.react("thought");

  if (questionnairePanel) questionnairePanel.style.display = "none";
  hideResponseImpact();
  if (responseLabArea) responseLabArea.style.display = "block";
  if (choices) choices.style.display = "flex";

  renderResponseChoices();
};

/* ----------------------------------------------------
   6. 3D LIGHTING REACTIVE FEEDBACK
---------------------------------------------------- */
const setupLighting = (scene) => {
  sceneHemiLight = new THREE.HemisphereLight(0xffffff, 0xbbbbff, 1.0);
  scene.add(sceneHemiLight);

  sceneDirLight = new THREE.DirectionalLight(0xffffff, 0.45);
  sceneDirLight.position.set(0, 2, 2);
  scene.add(sceneDirLight);
};

const updateSceneLighting = (preset) => {
  if (!sceneHemiLight || !preset) return;
  sceneHemiLight.color.setHex(preset.sky);
  sceneHemiLight.groundColor.setHex(preset.ground);
  sceneHemiLight.intensity = preset.intensity;
};

const resetSceneLighting = () => {
  if (!sceneHemiLight) return;
  if (isSunlightOn) {
    sceneHemiLight.color.setHex(0xfef3c7);
    sceneHemiLight.groundColor.setHex(0xb45309);
    sceneHemiLight.intensity = 1.45;
  } else {
    sceneHemiLight.color.setHex(0xffffff);
    sceneHemiLight.groundColor.setHex(0xbbbbff);
    sceneHemiLight.intensity = 1.0;
  }
};

/* ----------------------------------------------------
   6b. SIMPLE 3D AR INTERACTIONS (FLOATING ORBS & SUNLIGHT)
---------------------------------------------------- */
const orbDataList = [
  { pos: [0.24, 0.18, 0.22], color: 0x60a5fa, label: "Persistent Low Mood", reply: "I've felt down for a while. It helps when someone listens and gives me time to talk." },
  { pos: [0, 0.35, 0.18], color: 0x818cf8, label: "Social Withdrawal", reply: "I've stopped seeing friends lately. A quiet visit would feel more manageable than a big group." }
];

const countExplored = () => symptomOrbs.filter(orb => orb.userData.cleared).length + Number(Boolean(sceneActivity?.completed));
const totalActivities = orbDataList.length + 1;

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

  setDialogue(orb.userData.reply, `Depression sign • ${orb.userData.label}`, "Reflecting");
  playDialogueAudio(orb.userData.reply);

  const clearedCount = countExplored();
  if (clearedCount === totalActivities) {
    updateSceneLighting({ sky: 0xfef3c7, ground: 0x94a3b8, intensity: 1.3 });
    if (infoPanel) infoPanel.textContent = "All three examples explored. Tap the progress badge to reset.";
  } else if (infoPanel) {
    infoPanel.textContent = `Explored ${orb.userData.label} (${clearedCount}/${totalActivities}).`;
  }
};

const createSymptomOrbs = (parentGroup) => {
  orbsGroup = new THREE.Group();
  symptomOrbs = orbDataList.map((item, idx) => {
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
    const halo = new THREE.Mesh(ringGeo, ringMat);
    orb.add(halo);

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

const createSunlightParticles = (parentGroup) => {
  const count = 40;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 0.9;
    positions[i * 3 + 1] = Math.random() * 0.8 - 0.35;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xfde047,
    size: 0.025,
    transparent: true,
    opacity: 0.85
  });
  sunlightParticles = new THREE.Points(geo, mat);
  sunlightParticles.visible = false;
  parentGroup.add(sunlightParticles);
};

const applySunlightState = (turnOn) => {
  isSunlightOn = turnOn;
  isHoldingSun = false;
  sunProgress = turnOn ? 1 : 0;

  if (arPrimaryActionBtn) {
    arPrimaryActionBtn.classList.remove("holding");
    arPrimaryActionBtn.classList.toggle("active", isSunlightOn);
    arPrimaryActionBtn.setAttribute("aria-pressed", String(isSunlightOn));
  }
  if (arPrimaryActionLabel) {
    arPrimaryActionLabel.textContent = isSunlightOn ? "Sun On ✓" : "Sunlight";
  }
  if (sunCircleProgress) {
    sunCircleProgress.style.strokeDashoffset = isSunlightOn ? "0" : "220";
  }

  animateInteractionUi(arPrimaryActionLabel, true);
  if (sunlightParticles) sunlightParticles.visible = isSunlightOn;
  if (windowShade) windowShade.visible = !isSunlightOn;
  if (sunlightView) sunlightView.visible = isSunlightOn;
  if (sceneDirLight) {
    sceneDirLight.color.setHex(isSunlightOn ? 0xfef08a : 0xffffff);
    sceneDirLight.intensity = isSunlightOn ? 1.1 : 0.45;
  }
  resetSceneLighting();

  if (isSunlightOn) {
    const msg = "The warm light makes the room feel less heavy.";
    setDialogue(msg, "AR Sunlight", "Warmed");
    motion?.react("calm");
    playDialogueAudio(msg);
  }
};

if (arPrimaryActionBtn) {
  let pressStartTime = 0;

  const startHold = (e) => {
    e.preventDefault();
    pressStartTime = performance.now();
    isHoldingSun = true;
    arPrimaryActionBtn.classList.add("holding");
  };

  const endHold = () => {
    if (!isHoldingSun) return;
    const heldMs = performance.now() - pressStartTime;
    isHoldingSun = false;
    arPrimaryActionBtn.classList.remove("holding");

    // Quick tap toggles sunlight immediately
    if (heldMs < 260) {
      applySunlightState(!isSunlightOn);
    } else if (sunProgress < 1 && !isSunlightOn) {
      sunProgress = 0;
      if (sunCircleProgress) sunCircleProgress.style.strokeDashoffset = "220";
      if (arPrimaryActionLabel) arPrimaryActionLabel.textContent = "Sunlight";
    }
  };

  arPrimaryActionBtn.addEventListener("pointerdown", startHold);
  window.addEventListener("pointerup", endHold);
  window.addEventListener("pointercancel", () => {
    isHoldingSun = false;
    if (!isSunlightOn) {
      sunProgress = 0;
      if (sunCircleProgress) sunCircleProgress.style.strokeDashoffset = "220";
      if (arPrimaryActionLabel) arPrimaryActionLabel.textContent = "Sunlight";
    }
    arPrimaryActionBtn.classList.remove("holding");
  });
  arPrimaryActionBtn.addEventListener("click", event => {
    if (event.detail !== 0 || !isTargetVisible) return;
    applySunlightState(!isSunlightOn);
  });
}

if (orbProgressPill) {
  orbProgressPill.addEventListener("click", () => {
    resetSymptomOrbs();
    animateInteractionUi(orbProgressPill, true);
    if (infoPanel) infoPanel.textContent = "Explore the avatar orbs and the gold scene orb.";
  });
}

/* ----------------------------------------------------
   7. STEP 1: CLINICAL TRAIT ASSESSMENT (INITIAL PHASE)
   Strictly separated from the Response Lab.
---------------------------------------------------- */
const startQuestionnaire = () => {
  stopDialogueAudio();
  resetSceneLighting();

  // Ensure strict separation: hide response lab & impact panel
  if (responseLabArea) responseLabArea.style.display = "none";
  hideResponseImpact();
  if (nextThoughtBtnQuick) nextThoughtBtnQuick.style.display = "none";

  if (dockHeaderTitle) {
    dockHeaderTitle.textContent = "📋 Step 1: Trait Assessment";
  }

  currentQuestionIndex = 0;
  userScore = 0;
  labThought = thoughts[0];

  if (questionnairePanel) {
    questionnairePanel.style.display = "block";
    renderQuestion(0);
  }

  if (infoPanel) {
    infoPanel.textContent = "Use the introduction to identify signs and choose a next step.";
  }
};

const renderQuestion = (index) => {
  if (index >= questionnaireQuestions.length) {
    renderQuestionnaireSummary();
    return;
  }

  const q = questionnaireQuestions[index];
  setDialogue(q.dialogue, `Trait ${index + 1} of ${questionnaireQuestions.length}`, q.category);
  motion?.react("thought");

  // Play authentic audio for this specific trait
  playDialogueAudio(q.dialogue);

  questionnairePanel.innerHTML = `
    <div class="question-heading">
      <span class="question-category">
        ${q.category}
      </span>
      <span class="question-progress">${index + 1} of ${questionnaireQuestions.length}</span>
    </div>

    <div class="question-thought">
      <span>"${q.dialogue}"</span>
      <button id="qListenBtn">
        🔊
      </button>
    </div>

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
        ${index + 1 < questionnaireQuestions.length ? "Next question →" : "View Assessment Summary →"}
      </button>
    </div>
  `;

  // Attach listen button
  const listenBtn = document.getElementById("qListenBtn");
  if (listenBtn) {
    listenBtn.addEventListener("click", () => {
      playDialogueAudio(q.dialogue);
    });
  }

  // Attach option clicks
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
      <p class="question-explanation">${q.explanation}</p>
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
        ASSESSMENT COMPLETE
      </span>
      <span class="assessment-score">Score: ${userScore}/${questionnaireQuestions.length}</span>
    </div>

    <div class="assessment-confirmation">
      <h3>Depression Scenario</h3>
      <p>You explored signs the fictional avatar is experiencing.</p>
    </div>

    <div class="assessment-traits">
      <strong>Takeaways from the introduction</strong>
      <ul>
        <li>Loss of interest or pleasure in activities</li>
        <li>Low mood and motivation that persist</li>
        <li>Social withdrawal from friends and family</li>
        <li>Reaching out for support</li>
      </ul>
    </div>

    <button id="unlockResponseLabBtn">
      Proceed to Step 2: Response Lab →
    </button>
  `;

  animateInteractionUi(questionnairePanel);
  const unlockBtn = document.getElementById("unlockResponseLabBtn");
  if (unlockBtn) {
    unlockBtn.addEventListener("click", () => {
      isConditionConfirmed = true;
      activateResponseLab();
    });
  }
};

/* ----------------------------------------------------
   8. STEP 2: INTERACTIVE RESPONSE LAB (ACTIVATED AFTER STEP 1)
---------------------------------------------------- */
const activateResponseLab = () => {
  stopDialogueAudio();
  resetSceneLighting();

  if (dockHeaderTitle) {
    dockHeaderTitle.textContent = "💬 Step 2: Interactive Response Lab";
  }

  // Hide questionnaire & show Response Lab
  if (questionnairePanel) questionnairePanel.style.display = "none";
  hideResponseImpact();
  if (responseLabArea) responseLabArea.style.display = "block";
  if (choices) choices.style.display = "flex";
  if (nextThoughtBtnQuick) nextThoughtBtnQuick.style.display = "inline-flex";

  setDialogue(labThought, "Avatar Thought", "Struggling");

  renderResponseChoices();

  if (infoPanel) {
    infoPanel.textContent = "Tap any card below.";
  }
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

  // Attach click listener to each response card
  animateInteractionUi(choices);
  const cards = choices.querySelectorAll(".response-card");
  cards.forEach((card) => {
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      card.click();
    });
    card.addEventListener("click", () => {
      const respId = card.getAttribute("data-id");
      handleSelectResponse(respId);
    });
  });
};

const handleSelectResponse = (responseId) => {
  const resp = interactiveResponses.find((r) => r.id === responseId);
  if (!resp) return;
  recap.record(responseId);

  currentResponseObj = resp;

  // 1. Update Floating Dialogue Card with Avatar Reply
  setDialogue(resp.avatarReply, `Avatar • ${resp.moodStatus}`, resp.moodStatus);
  motion?.react(responseGestures[resp.styleClass]);

  // 2. Play Audio using the mapped response file (with speech synthesis fallback)
  playDialogueAudio(resp.avatarReply);

  // 3. Modulate 3D Room Lighting
  if (resp.lighting) {
    updateSceneLighting(resp.lighting);
  }

  // 4. Hide Response Lab List and Show Streamlined Impact Analysis
  if (responseLabArea) responseLabArea.style.display = "none";
  if (impactPanel) {
    impactPanel.style.display = "block";
    responseOutcome.show(resp.category);
    animateInteractionUi(impactPanel);

    const titleEl = document.getElementById("impactStrategyTitle");
    const badgeEl = document.getElementById("impactBadge");
    const reactionQuoteEl = document.getElementById("impactReactionQuote");

    if (titleEl) titleEl.innerHTML = `<span>${resp.icon}</span> ${resp.title}`;
    if (badgeEl) {
      badgeEl.className = `card-badge ${resp.badgeClass}`;
      badgeEl.textContent = resp.badge;
    }
    if (reactionQuoteEl) {
      reactionQuoteEl.textContent = `"${resp.avatarReply}"`;
    }

    // Animate Compact Gauges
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

    // Populate short 1-line takeaway
    if (impactText) {
      impactText.textContent = resp.impactBody;
    }
  }

  if (infoPanel) {
    infoPanel.textContent = "Tap dialogue to replay voice.";
  }
};

/* Filter Pills Listener */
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

// Return from Impact Panel to Response Lab Choices
const returnBtn = document.getElementById("returnBtn");
if (returnBtn) {
  returnBtn.addEventListener("click", () => {
    stopDialogueAudio();
    resetSceneLighting();

    hideResponseImpact();
    if (responseLabArea) responseLabArea.style.display = "block";
    if (choices) choices.style.display = "flex";

    setDialogue(labThought, "Avatar Thought", "Struggling");

    if (infoPanel) {
      infoPanel.textContent = "Tap any card below.";
    }
  });
}

// Replay Voice Button inside Impact Panel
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

// Review Assessment Link inside Response Lab
if (reviewAssessmentBtn) {
  reviewAssessmentBtn.addEventListener("click", () => {
    if (responseLabArea) responseLabArea.style.display = "none";
    hideResponseImpact();
    if (questionnairePanel) {
      questionnairePanel.style.display = "block";
      questionnairePanel.innerHTML = `
        <div class="assessment-heading">
          <span class="assessment-status">
            TRAIT SUMMARY
          </span>
          <button id="closeReviewBtn">×</button>
        </div>

        <div class="assessment-traits">
          <strong>Takeaways from the introduction</strong>
          <ul>
            <li>Loss of interest or pleasure in activities</li>
            <li>Low mood and motivation that persist</li>
            <li>Social withdrawal from friends and family</li>
            <li>Reaching out for support</li>
          </ul>
        </div>

        <button id="returnToLabBtn">
          ← Back to Lab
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
  const avatar = await loadGLTF("./assets/models/depression-avatar.glb");
  if (signal.aborted) return avatar;
  avatar.scene.scale.set(0.4, 0.4, 0.4);
  avatar.scene.position.set(0, -0.4, 0);
  avatar.scene.rotation.y = -Math.PI / 2;

  motion = createAvatarMotion(avatar, { strength: 0.65 });

  avatar.scene.updateMatrixWorld(true);
  return avatar;
};

const loadCustomScene = async () => {
  const environment = await loadGLTF("./assets/scenes/depression-bedroom.glb");
  environment.scene.position.y = -0.4;

  environment.scene.updateMatrixWorld(true);
  return environment;
};

const setupAnchor = (tracking, avatarModel, sceneModel) => {
  const anchor = tracking.addAnchor(0);
  anchorGroup = anchor.group;

  windowShade = sceneModel.scene.getObjectByName("WindowShade");
  sunlightView = sceneModel.scene.getObjectByName("SunlightView");
  if (windowShade) windowShade.visible = true;
  if (sunlightView) sunlightView.visible = false;

  anchor.group.add(sceneModel.scene);
  anchor.group.add(avatarModel.scene);
  sceneActivity = createSceneActivity(anchor.group, tracking, "depression", updateOrbBadge);
  createSymptomOrbs(anchor.group);
  refreshOrbButtons = mountSymptomOrbButtons(symptomOrbs, exploreSymptomOrb, tracking.signal);
  createSunlightParticles(anchor.group);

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

    // Strictly initiate Step 1 (Assessment) if condition not yet confirmed
    if (!isConditionConfirmed) {
      startQuestionnaire();
    } else {
      activateResponseLab();
    }
  };

};

/* ----------------------------------------------------
   10. TOUCH & ROTATION INTERACTION CONTROLS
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

    // Prevent interference when touching UI controls, buttons, cards, modals, or dock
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

    if (dragDistance >= DRAG_THRESHOLD) return;
    if (!isTargetVisible) return;

    if (sceneActivity?.pick(event)) return;

    const orb = pickSceneObject(tracking, event, symptomOrbs);
    if (orb) {
      exploreSymptomOrb(orb);
      return;
    }

    // During Step 1, screen taps replay the current trait audio rather than disrupting the questionnaire
    if (!isConditionConfirmed) {
      if (currentDialogue) {
        playDialogueAudio(currentDialogue);
      }
      return;
    }

    // Only during Step 2 (Response Lab), screen taps cycle inner thoughts
    if (impactPanel && impactPanel.style.display === "block") {
      return;
    }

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
   11. INITIALIZATION LIFECYCLE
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

    // Gentle float animation for 3D symptom orbs
    symptomOrbs.forEach((orb, idx) => {
      orb.position.y = orb.userData.baseY + Math.sin(elapsed * 2.2 + idx * 1.8) * 0.022;
      orb.rotation.y += delta * 0.9;
      const pulseAge = elapsed - orb.userData.pulseAt;
      if (Number.isFinite(pulseAge)) {
        const pulse = allowsInteractionMotion() && pulseAge < 0.45
          ? 0.33 * Math.sin(Math.PI * Math.max(pulseAge, 0) / 0.45)
          : 0;
        orb.scale.setScalar((orb.userData.cleared ? 0.75 : 1) + pulse);
        if (pulseAge >= 0.45) delete orb.userData.pulseAt;
      }
    });

    // Circular hold progress for Sunlight toggle
    if (isHoldingSun && !isSunlightOn) {
      sunProgress = Math.min(1, sunProgress + delta / 1.8);
      if (sunCircleProgress) {
        sunCircleProgress.style.strokeDashoffset = (220 * (1 - sunProgress)).toFixed(1);
      }
      if (arPrimaryActionLabel) arPrimaryActionLabel.textContent = "Warming...";
      if (sunProgress >= 1) {
        applySunlightState(true);
      }
    }

    // Gentle rising sunlight dust motes when Sunlight is on
    if (sunlightParticles && sunlightParticles.visible) {
      const posAttr = sunlightParticles.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) + delta * 0.12;
        if (y > 0.45) y = -0.35;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }

    motion?.update(delta, isSunlightOn ? 0 : sunProgress);
    sceneActivity?.update(delta);
    renderer.render(scene, camera);
  });
};

const recap = createModuleRecap("depression", () => ({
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
  sunlightParticles = null;
  windowShade = null;
  sunlightView = null;
  isHoldingSun = false;
  isSunlightOn = false;
  sunProgress = 0;
  if (sunCircleProgress) sunCircleProgress.style.strokeDashoffset = "220";
  if (arPrimaryActionBtn) {
    arPrimaryActionBtn.classList.remove("active");
    arPrimaryActionBtn.setAttribute("aria-pressed", "false");
  }
  if (arPrimaryActionBtn) arPrimaryActionBtn.classList.remove("holding");
  if (arPrimaryActionLabel) arPrimaryActionLabel.textContent = "Sunlight";
  if (arActionBar) arActionBar.style.display = "none";
  if (questionnairePanel) questionnairePanel.style.display = "none";
  hideResponseImpact();
  if (responseLabArea) responseLabArea.style.display = "none";
  if (bubble) bubble.textContent = "Start AR to place the scene.";
});
