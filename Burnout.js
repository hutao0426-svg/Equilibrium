import { initializeWorkplaceAr } from "./workplace-ar.js?v=2";

const thoughts = [
  "I used to finish the workday tired. Lately I feel drained before it even starts.",
  "I used to care about this project. Now I just want to get through the day.",
  "Work I used to do confidently now feels out of reach.",
  "The deadlines keep changing, and I don't know which tasks can wait."
];

const dialogueAudioMap = {
  "I used to finish the workday tired. Lately I feel drained before it even starts.": "./assets/audio/burnout-thought-1.mp3",
  "I used to care about this project. Now I just want to get through the day.": "./assets/audio/burnout-thought-2.mp3",
  "Work I used to do confidently now feels out of reach.": "./assets/audio/burnout-thought-3.mp3",
  "The deadlines keep changing, and I don't know which tasks can wait.": "./assets/audio/burnout-thought-4.mp3",
  "I've felt this way for weeks. I guess I shouldn't bring it up again.": "./assets/audio/burnout-minimize-the-problem.mp3",
  "I appreciate you asking. It's hard to talk about how drained I've been.": "./assets/audio/burnout-listen-and-validate.mp3",
  "Yes. It would help to have a clear priority and a realistic deadline.": "./assets/audio/burnout-review-the-workload.mp3",
  "Now I'm worried that asking for help will make me look unreliable.": "./assets/audio/burnout-demand-more.mp3",
};

const questionnaireQuestions = [
  {
    category: "Energy at Work",
    dialogue: thoughts[0],
    question: "Which dimension of workplace burnout describes how the avatar feels before the workday starts?",
    options: [
      { text: "Mental distance from work", correct: false },
      { text: "Reduced professional efficacy", correct: false },
      { text: "Exhaustion", correct: true }
    ],
    explanation: "Feeling depleted before the workday begins illustrates the exhaustion dimension."
  },
  {
    category: "Attitude Toward Work",
    dialogue: thoughts[1],
    question: "Which dimension of workplace burnout describes this change in the avatar’s attitude toward the project?",
    options: [
      { text: "Reduced professional efficacy", correct: false },
      { text: "Mental distance from work", correct: true },
      { text: "Exhaustion", correct: false }
    ],
    explanation: "Feeling detached from work that used to matter illustrates mental distance."
  },
  {
    category: "Confidence at Work",
    dialogue: thoughts[2],
    question: "Which dimension of workplace burnout describes the avatar’s change in confidence about familiar tasks?",
    options: [
      { text: "Reduced professional efficacy", correct: true },
      { text: "Mental distance from work", correct: false },
      { text: "Exhaustion", correct: false }
    ],
    explanation: "Feeling less capable at work illustrates reduced professional efficacy."
  }
];

const interactiveResponses = [
  {
    id: "minimize-the-problem",
    category: "pitfall",
    title: "Minimize the Problem",
    icon: "⚠️",
    badge: "Unhelpful",
    badgeClass: "badge-pitfall",
    styleClass: "style-pitfall",
    userQuote: "Everyone gets tired at work. You'll be fine after the weekend.",
    avatarReply: "I've felt this way for weeks. I guess I shouldn't bring it up again.",
    safetyScore: 23,
    pressureScore: 76,
    moodStatus: "Dismissed",
    impactBody: "Brushing off a pattern of exhaustion can make it harder for someone to raise the issue again.",
    lighting: { sky: 0x94a3b8, ground: 0x475569, intensity: 0.75 }
  },
  {
    id: "listen-and-validate",
    category: "support",
    title: "Listen and Validate",
    icon: "💚",
    badge: "Support",
    badgeClass: "badge-support",
    styleClass: "style-support",
    userQuote: "That sounds exhausting. What part of work feels hardest right now?",
    avatarReply: "I appreciate you asking. It's hard to talk about how drained I've been.",
    safetyScore: 95,
    pressureScore: 10,
    moodStatus: "Heard",
    impactBody: "Listening gives your colleague room to share what has been building up.",
    lighting: { sky: 0xfef3c7, ground: 0x94a3b8, intensity: 1.25 }
  },
  {
    id: "review-workload",
    category: "action",
    title: "Review the Workload",
    icon: "🌱",
    badge: "Helpful",
    badgeClass: "badge-action",
    styleClass: "style-action",
    userQuote: "Would it help to list what can wait and bring those priorities to our manager?",
    avatarReply: "Yes. It would help to have a clear priority and a realistic deadline.",
    safetyScore: 92,
    pressureScore: 14,
    moodStatus: "Supported",
    impactBody: "Revisiting priorities creates a chance to address the workload behind the strain.",
    lighting: { sky: 0xf0fdf4, ground: 0x94a3b8, intensity: 1.25 }
  },
  {
    id: "add-pressure",
    category: "pitfall",
    title: "Demand More",
    icon: "❄️",
    badge: "Harmful",
    badgeClass: "badge-danger",
    styleClass: "style-danger",
    userQuote: "If you cared about the team, you'd stay late and catch up.",
    avatarReply: "Now I'm worried that asking for help will make me look unreliable.",
    safetyScore: 8,
    pressureScore: 97,
    moodStatus: "Pressured",
    impactBody: "Guilt and longer hours add pressure while leaving the workload problem in place.",
    lighting: { sky: 0x475569, ground: 0x1e293b, intensity: 0.55 }
  }
];

const workloadSteps = [
  {
    question: "Which task can wait while you clarify the deadlines?",
    choices: [
      { text: "The client handoff due today", feedback: "The handoff is due first. Look for a task with more flexibility." },
      { text: "Organizing the shared folder", feedback: "The folder has no urgent deadline. Setting it aside frees time for the handoff.", correct: true },
      { text: "Tomorrow's inventory report", feedback: "The report still has a deadline. It makes sense to discuss help with it." }
    ]
  },
  {
    question: "What could the avatar ask their manager?",
    choices: [
      { text: "Can I take on another task to catch up with the team?", feedback: "Taking on more work would leave the original workload in place." },
      { text: "Can I stay late and finish everything myself?", feedback: "Working longer leaves the same workload in place. Try an option that shares it." },
      { text: "Can we keep today's handoff first and find someone to help with tomorrow's report?", feedback: "That makes the immediate priority clear and asks for concrete help.", correct: true }
    ]
  }
];

const workloadDialog = document.getElementById("workloadDialog");
const workloadQuestion = document.getElementById("workloadQuestion");
const workloadChoices = document.getElementById("workloadChoices");
const workloadFeedback = document.getElementById("workloadFeedback");
const workloadNext = document.getElementById("workloadNextBtn");
let workloadStep = 0;

function showWorkloadStep() {
  const step = workloadSteps[workloadStep];
  workloadQuestion.textContent = step.question;
  workloadFeedback.textContent = "";
  workloadNext.hidden = true;
  workloadChoices.replaceChildren();

  for (const choice of step.choices) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "q-opt-btn";
    button.textContent = choice.text;
    button.addEventListener("click", () => {
      workloadFeedback.textContent = choice.feedback;
      if (!choice.correct) return;

      button.classList.add("is-correct");
      for (const option of workloadChoices.children) option.disabled = true;
      workloadNext.textContent = workloadStep === 0 ? "Next question" : "Back to scene";
      workloadNext.hidden = false;
      workloadNext.focus();
    });
    workloadChoices.append(button);
  }
}

document.getElementById("reviewWorkloadBtn").addEventListener("click", () => {
  workloadStep = 0;
  showWorkloadStep();
  workloadDialog.showModal();
  workloadQuestion.focus();
});

workloadNext.addEventListener("click", () => {
  if (workloadStep === workloadSteps.length - 1) {
    workloadDialog.close();
    return;
  }
  workloadStep++;
  showWorkloadStep();
  workloadQuestion.focus();
});

const cluesButton = document.getElementById("workplaceCluesBtn");
const cluesDialog = document.getElementById("workplaceCluesDialog");
const clueNotes = [...cluesDialog.querySelectorAll("details")];
const clueCount = document.getElementById("clueCount");
const clueStatus = document.getElementById("clueStatus");
const resetCluesButton = document.getElementById("resetCluesBtn");
const reviewedClues = new Set();

function updateClueProgress() {
  const count = reviewedClues.size;
  clueCount.textContent = `${count}/${clueNotes.length}`;
  clueStatus.textContent = count === clueNotes.length
    ? "All three clues reviewed."
    : `${count} of ${clueNotes.length} clues reviewed`;
  resetCluesButton.disabled = count === 0;
}

function resetClues() {
  reviewedClues.clear();
  for (const note of clueNotes) note.open = false;
  updateClueProgress();
}

for (const note of clueNotes) {
  note.addEventListener("toggle", () => {
    if (!note.open) return;
    reviewedClues.add(note);
    updateClueProgress();
  });
}

cluesButton.addEventListener("click", () => cluesDialog.showModal());
resetCluesButton.addEventListener("click", () => {
  resetClues();
  clueNotes[0].querySelector("summary").focus();
});

initializeWorkplaceAr({
  name: "Burnout",
  avatarPath: "./assets/models/burnout-avatar.glb",
  environmentPath: "./assets/scenes/burnout-break-room.glb",
  thoughts,
  dialogueAudioMap,
  questionnaireQuestions,
  interactiveResponses,
  initialMood: "Drained",
  thoughtMood: "Drained",
  checkHint: "Choose the dimension shown in the avatar's thought.",
  summaryHeading: "Dimensions of Workplace Burnout",
  summaryItems: [
    "Exhaustion from ongoing workplace demands",
    "Mental distance or cynicism about work",
    "A reduced sense of effectiveness at work"
  ],
  skyColor: 0xfef3c7,
  onSceneActivityComplete() {
    reviewedClues.add(clueNotes[0]);
    updateClueProgress();
  },
  resetSceneActivityButton: resetCluesButton,
  resetActivity() {
    workloadDialog.close();
    cluesDialog.close();
    resetClues();
  }
});
