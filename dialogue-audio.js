export function createDialogueAudio(recordings, isMuted) {
  const audio = new Audio();
  const card = document.getElementById("dialogueCard");
  const soundwave = document.getElementById("soundwaveVisualizer");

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
  return { playDialogueAudio, stopDialogueAudio };
}
