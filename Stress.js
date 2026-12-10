import { initializeWorkplaceAr } from "./workplace-ar.js";

/* ----------------------------------------------------
   1. AVATAR THOUGHT DATA & AUDIO CONFIGURATION
---------------------------------------------------- */
const thoughts = [
  "My deadlines keep piling up and I can't keep up.",
  "My shoulders are stiff and I've had a headache all day.",
  "Even small noises make me snap right now.",
  "I can't switch off my brain even when I lie down."
];

// Optional: map custom recorded MP3 files here when ready
const dialogueAudioMap = {
  // "My deadlines keep piling up and I can't keep up.": "./assets/audio/stress_thought1.mp3",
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
    userQuote: "Everyone is busy—stop complaining.",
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
    category: "Mental Load",
    dialogue: "My deadlines keep piling up and I can't keep up.",
    question: "Too many demands at once. Which sign is this?",
    options: [
      { text: "Physical muscle tension", correct: false },
      { text: "Cognitive overload", correct: true },
      { text: "Irritability", correct: false }
    ],
    explanation: "When demands outpace time and energy, focus breaks down fast."
  },
  {
    category: "Physical Sign",
    dialogue: "My shoulders are stiff and I've had a headache all day.",
    question: "Which possible physical sign of stress is illustrated here?",
    options: [
      { text: "Muscle tension", correct: true },
      { text: "Changes in appetite", correct: false },
      { text: "Difficulty falling asleep", correct: false }
    ],
    explanation: "Stress can be accompanied by tight muscles and headaches."
  },
  {
    category: "Emotional Sign",
    dialogue: "Even small noises make me snap right now.",
    question: "Snapping over tiny things. What does it signal?",
    options: [
      { text: "Difficulty switching off at bedtime", correct: false },
      { text: "Difficulty prioritizing tasks", correct: false },
      { text: "Irritability under pressure", correct: true }
    ],
    explanation: "When someone feels under pressure, small interruptions can be harder to tolerate."
  }
];

const orbDataList = [
  { pos: [-0.24, 0.18, 0.22], color: 0xfb7185, label: "Deadline Rush", reply: "Slowing down helps me think more clearly." },
  { pos: [0.24, 0.18, 0.22], color: 0xf97316, label: "Tight Shoulders", reply: "Dropping my shoulders took off a lot of strain." },
  { pos: [0, 0.35, 0.18], color: 0xfbbf24, label: "Mental Noise", reply: "It feels a bit quieter in my head now." }
];

initializeWorkplaceAr({
  name: "Stress",
  avatarPath: "./assets/models/stress-avatar.glb",
  environmentPath: "./assets/scenes/stress-workstation.glb",
  thoughts,
  dialogueAudioMap,
  interactiveResponses,
  questionnaireQuestions,
  initialMood: "Stressed",
  thoughtMood: "Overloaded",
  checkHint: "Tap the matching stress sign.",
  summaryHeading: "Stress Signs",
  summaryItems: [
    "Cognitive overload from demands",
    "Stiff shoulders & tension headaches",
    "Quick irritability under pressure"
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
    hint: "Tap the 3 glowing tension orbs around the avatar.",
    completed: "All 3 tension orbs released! Tap ✨ Orbs to reset.",
    mood: "Relieved",
    tappedLabel: "Released"
  }
});
