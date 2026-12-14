export function createDialogueAudio(recordings, isMuted) {
  const audio = new Audio();
  const card = document.getElementById("dialogueCard");
  const soundwave = document.getElementById("soundwaveVisualizer");
  const replay = card.querySelector(".dialogue-play");
  const replyReplay = document.getElementById("replayVoiceBtn");
  const hint = replay.querySelector(".dialogue-hint-text");

  function updateReplay(text) {
    const available = typeof recordings[text] === "string";
    replay.disabled = isMuted() || !available;
    if (replyReplay) replyReplay.disabled = isMuted();
    hint.hidden = !available;
    hint.textContent = isMuted() ? "Audio muted" : "Tap to listen";
  }

  function updateIndicator() {
    const playing = !audio.paused && !audio.ended && !audio.error;
    card?.classList.toggle("speaking", playing);
    soundwave?.classList.toggle("active", playing);
  }

  function stopDialogueAudio() {
    audio.pause();
    updateIndicator();
  }

  function playDialogueAudio(text) {
    stopDialogueAudio();
    const source = recordings[text];
    if (isMuted() || typeof source !== "string") return;

    audio.src = source;
    // A blocked or unavailable recording leaves the dialogue readable and replayable.
    audio.play().catch(updateIndicator);
  }

  audio.addEventListener("playing", updateIndicator);
  audio.addEventListener("ended", updateIndicator);
  audio.addEventListener("error", updateIndicator);
  window.addEventListener("pagehide", stopDialogueAudio);
  return { playDialogueAudio, stopDialogueAudio, updateReplay };
}
