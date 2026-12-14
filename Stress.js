import { initializeWorkplaceAr } from "./workplace-ar.js?v=2";

/* ----------------------------------------------------
   1. AVATAR THOUGHT DATA & AUDIO CONFIGURATION
---------------------------------------------------- */
const thoughts = [
  "My deadlines keep piling up and I can't keep up.",
  "My shoulders are stiff and I've had a headache all day.",
  "Even small noises make me snap right now.",
  "I can't switch off my brain even when I lie down."
];

const dialogueAudioMap = {
  "My deadlines keep piling up and I can't keep up.": "./assets/audio/stress-thought-1.mp3",
  "My shoulders are stiff and I've had a headache all day.": "./assets/audio/stress-thought-2.mp3",
  "Even small noises make me snap right now.": "./assets/audio/stress-thought-3.mp3",
  "I can't switch off my brain even when I lie down.": "./assets/audio/stress-thought-4.mp3",
  "I feel some pressure about the deadline, but it’s helping me focus. I expect it to ease once I finish.": "./assets/audio/stress-short-term-stress.mp3",
  "Work has been intense for weeks. I can't switch off my brain even when I lie down.": "./assets/audio/stress-recovery.mp3",
  "Okay... I didn't even notice how tense my shoulders were.": "./assets/audio/stress-quick-break.mp3",
  "Great... Now I feel guilty on top of being completely drained.": "./assets/audio/stress-compare-and-dismiss.mp3",
  "Really? Just sharing the load feels like a huge relief.": "./assets/audio/stress-share-the-load.mp3",
  "I'm trying as fast as I can... Pushing harder makes me freeze up.": "./assets/audio/stress-rush-harder.mp3",
  "My shoulders have been tense all day. A short break away from the desk gives me a chance to loosen up.": "./assets/audio/stress-muscle-tension.mp3",
  "I keep thinking about work at bedtime. Writing down tomorrow's first task helps me put the list aside for tonight.": "./assets/audio/stress-winding-down.mp3",
  "My shoulders feel much lighter now. Thank you.": "./assets/audio/stress-release.mp3",
};

/* ----------------------------------------------------
   2. RESPONSE LAB OPTIONS (STEP 2)
---------------------------------------------------- */
const interactiveResponses = [
  {
    id: "reset_break",
    category: "action",
    title: "Quick Break",
    icon: "🌱",
    badge: "Helpful",
    badgeClass: "badge-action",
    styleClass: "style-action",
    userQuote: "Would a two-minute break from the desk help? We could stretch our shoulders.",
    avatarReply: "Okay... I didn't even notice how tense my shoulders were.",
    safetyScore: 89,
    pressureScore: 16,
    moodStatus: "Unwinding",
    impactBody: "A short break can help someone notice and release some of the tension they are carrying.",
    lighting: { sky: 0xfef9c3, ground: 0xa8a29e, intensity: 1.25 }
  },
  {
    id: "dismiss_stress",
    category: "pitfall",
    title: "Compare & Dismiss",
    icon: "⚠️",
    badge: "Unhelpful",
    badgeClass: "badge-pitfall",
    styleClass: "style-pitfall",
    userQuote: "Everyone is busy. Stop complaining.",
    avatarReply: "Great... Now I feel guilty on top of being completely drained.",
    safetyScore: 15,
    pressureScore: 90,
    moodStatus: "Drained",
    impactBody: "Comparing stress adds guilt and drains energy.",
    lighting: { sky: 0x94a3b8, ground: 0x475569, intensity: 0.75 }
  },
  {
    id: "ease_load",
    category: "support",
    title: "Share the Load",
    icon: "💚",
    badge: "Support",
    badgeClass: "badge-support",
    styleClass: "style-support",
    userQuote: "Let me help take one task off your plate.",
    avatarReply: "Really? Just sharing the load feels like a huge relief.",
    safetyScore: 95,
    pressureScore: 12,
    moodStatus: "Relieved",
    impactBody: "Offering to take one task can reduce the immediate workload.",
    lighting: { sky: 0xffe4e6, ground: 0x94a3b8, intensity: 1.25 }
  },
  {
    id: "add_pressure",
    category: "pitfall",
    title: "Rush Harder",
    icon: "❄️",
    badge: "Harmful",
    badgeClass: "badge-danger",
    styleClass: "style-danger",
    userQuote: "Why aren't you done? Hurry up!",
    avatarReply: "I'm trying as fast as I can... Pushing harder makes me freeze up.",
    safetyScore: 8,
    pressureScore: 96,
    moodStatus: "Overloaded",
    impactBody: "Adding urgency can make it harder to focus when someone already feels overloaded.",
    lighting: { sky: 0x475569, ground: 0x1e293b, intensity: 0.55 }
  }
];

/* ----------------------------------------------------
   3. QUICK 3-STEP CHECK (STEP 1)
---------------------------------------------------- */
const questionnaireQuestions = [
  {
    category: "Helpful Short-Term Stress",
    dialogue: "I feel some pressure about the deadline, but it’s helping me focus. I expect it to ease once I finish.",
    question: "Which type of stress does the avatar describe?",
    options: [
      { text: "Prolonged stress that interferes with recovery", correct: false },
      { text: "Short-term stress that helps with a challenge", correct: true },
      { text: "Overwhelming stress that makes it harder to focus", correct: false }
    ],
    explanation: "The introduction shows how a manageable amount of stress can help someone respond to a short-term challenge."
  },
  {
    category: "Stress and Recovery",
    dialogue: "Work has been intense for weeks. I can't switch off my brain even when I lie down.",
    question: "Which detail shows that ongoing stress is interfering with the avatar’s recovery?",
    options: [
      { text: "Difficulty winding down at bedtime", correct: true },
      { text: "Temporary alertness while working", correct: false },
      { text: "Relief after finishing a task", correct: false }
    ],
    explanation: "The avatar is still feeling the effects of work pressure when it is time to rest."
  },
  {
    category: "Emotional Response to Stress",
    dialogue: "Even small noises make me snap right now.",
    question: "Which emotional response to stress is illustrated by the avatar snapping at small interruptions?",
    options: [
      { text: "Difficulty switching off at bedtime", correct: false },
      { text: "Difficulty prioritizing tasks", correct: false },
      { text: "Irritability under pressure", correct: true }
    ],
    explanation: "When someone feels under pressure, small interruptions can be harder to tolerate."
  }
];

const orbDataList = [
  { pos: [0.24, 0.18, 0.22], color: 0xf97316, label: "Muscle Tension", reply: "My shoulders have been tense all day. A short break away from the desk gives me a chance to loosen up." },
  { pos: [0, 0.35, 0.18], color: 0xfbbf24, label: "Difficulty Winding Down", reply: "I keep thinking about work at bedtime. Writing down tomorrow's first task helps me put the list aside for tonight." }
];

// Local rotations in degrees layered over the seated Blender animation.
const stressGestures = {
  calm: [2.6, {
    UpperBody: [[0,0,0], [1,0,0], [-3,0,-1], [-6,0,-1], [-5,0,0], [-2,0,0], [0,0,0]],
    Head: [[0,0,0], [-2,4,1], [-5,5,2], [2,4,3], [-2,2,1], [-1,1,0], [0,0,0]],
    RightForearm: [[0,0,0], [-1,0,0], [-4,1,1], [-5,2,2], [-3,1,1], [-1,0,0], [0,0,0]]
  }],
  ground: [2.4, {
    UpperBody: [[0,0,0], [2,0,1], [-2,-3,-2], [-4,2,2], [-5,0,1], [-2,0,0], [0,0,0]],
    Head: [[0,0,0], [4,-4,1], [-2,-7,-1], [-4,5,3], [-1,3,1], [0,1,0], [0,0,0]]
  }],
  withdraw: [2.5, {
    UpperBody: [[0,0,0], [0,0,0], [2,-2,-1], [4,-3,-2], [3,-2,-2], [2,-1,-1], [0,0,0]],
    Head: [[0,0,0], [2,-6,-2], [7,-9,-4], [12,-7,-5], [10,-6,-4], [6,-4,-2], [0,0,0]]
  }],
  startle: [2.3, {
    UpperBody: [[0,0,0], [-4,1,1], [1,1,1], [3,0,1], [3,0,1], [1,0,0], [0,0,0]],
    Head: [[0,0,0], [-6,3,1], [1,-1,0], [8,-4,1], [8,-4,1], [3,-2,0], [0,0,0]],
    RightForearm: [[0,0,0], [-6,0,1], [-5,0,1], [-3,0,0], [-3,0,0], [-1,0,0], [0,0,0]]
  }],
  breath: [3, {
    UpperBody: [[0,0,0], [-2,0,0], [-4,0,0], [-4,0,0], [-3,0,0], [-1,0,0], [0,0,0]],
    Head: [[0,0,0], [-1,0,0], [-3,0,0], [-3,0,0], [-2,0,0], [-1,0,0], [0,0,0]]
  }]
};

initializeWorkplaceAr({
  name: "Stress",
  avatarPath: "./assets/models/stress-avatar.glb",
  avatarMotion: { gestureOverrides: stressGestures, freezeIdleForReducedMotion: true },
  environmentPath: "./assets/scenes/stress-workstation.glb",
  thoughts,
  dialogueAudioMap,
  interactiveResponses,
  questionnaireQuestions,
  initialMood: "Stressed",
  thoughtMood: "Overloaded",
  checkHint: "Choose the answer that best describes the avatar’s stress response.",
  summaryHeading: "Takeaways from the Introduction",
  summaryItems: [
    "Short-term stress can help with a manageable challenge",
    "Prolonged stress can interfere with rest and recovery",
    "Irritability under pressure is one possible emotional response"
  ],
  skyColor: 0xffe4e6,
  action: {
    color: 0x38bdf8,
    skyColor: 0xe0f2fe,
    completedLabel: "Unwound ✓",
    dialogue: "My shoulders feel much lighter now. Thank you.",
    speaker: "Stress Release",
    mood: "Unwound"
  },
  orbs: {
    items: orbDataList,
    hint: "Explore the symptom orbs or use the gold orb to sort the tasks.",
    completed: "All three examples explored. Tap the progress badge to reset.",
    mood: "Reflecting"
  }
});
