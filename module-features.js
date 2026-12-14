const takeaways = {
  depression: {
    scene: "cleared one corner",
    lesson: "Offering help with one small task can take some pressure off. Let the person decide what feels manageable.",
    example: "Would you like help with the laundry, or would you rather I just sit with you?"
  },
  anxiety: {
    scene: "noticed the flowers, tree, and bird",
    lesson: "When someone feels overwhelmed, a calm presence can help. Ask before guiding them through a grounding exercise.",
    example: "Would you like me to sit with you for a moment? We can notice what’s around us if that feels helpful."
  },
  stress: {
    scene: "picked a first task",
    lesson: "Picking a clear priority or sharing a task can make an immediate workload feel more manageable.",
    example: "What needs your attention first? I can take one of the other tasks if that would help."
  },
  burnout: {
    scene: "shared the workload",
    lesson: "Listen to what is wearing the person down and look for a change in workload, expectations, or support.",
    example: "Which part of the workload is hardest to keep up with? Can we agree on what can move or who can help?"
  }
};

function createDialog(id, title) {
  const dialog = document.createElement("dialog");
  dialog.className = "video-card workplace-dialog module-dialog";
  dialog.setAttribute("aria-labelledby", id);
  dialog.innerHTML = `
    <div class="video-header">
      <h2 class="video-title"></h2>
      <form method="dialog">
        <button class="video-close-x" type="submit" aria-label="Close">×</button>
      </form>
    </div>
    <div class="module-dialog-content"></div>
  `;
  const heading = dialog.querySelector("h2");
  heading.id = id;
  heading.textContent = title;
  document.getElementById("activityOverlay").append(dialog);
  return [dialog, dialog.querySelector(".module-dialog-content")];
}

export function createModuleRecap(condition, getProgress, stopAudio) {
  const guide = takeaways[condition];
  const responses = new Set();
  const [dialog, content] = createDialog("moduleRecapTitle", "Activity recap");
  const review = document.getElementById("moduleRecapBtn");
  const back = document.getElementById("returnBtn");

  content.innerHTML = `
    <section>
      <h3>What you tried</h3>
      <p id="moduleRecapProgress"></p>
    </section>
    <section>
      <h3>What to take away</h3>
      <p id="moduleRecapLesson"></p>
    </section>
    <section>
      <h3>Something you could say</h3>
      <blockquote id="moduleRecapExample"></blockquote>
    </section>
    <div class="module-dialog-actions">
      <button type="button" class="impact-primary-btn">Try another response</button>
      <a class="impact-secondary-btn" href="index.html">Choose another module</a>
    </div>
  `;

  const progressText = content.querySelector("#moduleRecapProgress");
  content.querySelector("#moduleRecapLesson").textContent = guide.lesson;
  content.querySelector("#moduleRecapExample").textContent = guide.example;
  const menu = content.querySelector("a");

  review.addEventListener("click", () => {
    const { explored, sceneComplete } = getProgress();
    const count = responses.size;
    const milestones = [`You tried ${count} Response Lab ${count === 1 ? "response" : "responses"}.`];
    if (explored) milestones.push(`You explored ${explored} symptom ${explored === 1 ? "orb" : "orbs"}.`);
    if (sceneComplete) milestones.push(`You also ${guide.scene}.`);
    progressText.textContent = milestones.join(" ");
    menu.href = document.body.dataset.arMode === "preview" ? "index.html#without-ar" : "index.html";
    stopAudio();
    dialog.showModal();
  });

  content.querySelector("button").addEventListener("click", () => {
    dialog.close();
    back.click();
  });

  return {
    record(responseId) { responses.add(responseId); },
    reset() {
      responses.clear();
      dialog.close();
    }
  };
}

// Keep the explanation and its action together in the scrollable quiz panel.
export function showQuestionFeedback(panel, onNext) {
  const feedback = panel.querySelector("#qFeedbackArea");
  const next = panel.querySelector("#qNextBtn");
  feedback.style.display = "block";
  next.setAttribute("aria-describedby", "qExplanationText");
  next.focus({ preventScroll: true });
  feedback.scrollIntoView({ block: "end" });
  next.addEventListener("click", () => {
    onNext();
    panel.closest("#ui-panel").scrollTop = 0;
    const heading = panel.querySelector(".question-heading, .assessment-heading");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }, { once: true });
}

export function focusReplies(choices) {
  choices.closest("#ui-panel").scrollTop = 0;
  choices.querySelector("button")?.focus({ preventScroll: true });
}

export function renderReplyButtons(choices, responses, onSelect) {
  choices.replaceChildren(...responses.map(response => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "response-card card-quote";
    button.textContent = `“${response.userQuote}”`;
    button.addEventListener("click", () => {
      onSelect(response.id);
      const heading = document.querySelector("#impactPanel h3");
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    });
    return button;
  }));
  focusReplies(choices);
}

export function mountSymptomOrbButtons(orbs, onSelect, signal) {
  const [dialog, content] = createDialog("symptomOrbTitle", "Explore symptom orbs");
  const opener = document.createElement("button");
  opener.className = "ar-orb-badge symptom-orbs-button";
  opener.type = "button";
  opener.setAttribute("aria-haspopup", "dialog");
  opener.textContent = "Symptom orbs";
  document.getElementById("arActionBar").append(opener);
  opener.addEventListener("click", () => dialog.showModal(), { signal });

  const buttons = orbs.map(orb => {
    const button = document.createElement("button");
    button.className = "q-opt-btn";
    button.type = "button";
    button.addEventListener("click", () => {
      dialog.close();
      onSelect(orb);
    }, { signal });
    content.append(button);
    return button;
  });

  signal.addEventListener("abort", () => {
    dialog.close();
    opener.remove();
    dialog.remove();
  }, { once: true });

  function refresh() {
    orbs.forEach(({ userData }, index) => {
      buttons[index].textContent = userData.cleared ? `${userData.label} (explored)` : userData.label;
    });
  }
  refresh();
  return refresh;
}
