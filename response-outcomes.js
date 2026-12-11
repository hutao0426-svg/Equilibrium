import * as THREE from "./libs/three.js-r132/build/three.module.js";
import { loadGLTF } from "./libs/loader.js";
import { allowsInteractionMotion } from "./avatar-motion.js";

const stories = {
  depression: {
    Support: [
      [0, "Feeling heard can make one small plan feel possible."],
      [67 / 24, "Later that week, the avatar takes a short walk and sees a friend."],
      [136 / 24, "The following week, they meet again. Getting out starts to feel more manageable."]
    ],
    Pressure: [
      [0, "The pressure makes the avatar less willing to ask for help."],
      [70 / 24, "Over the next few days, small chores begin to pile up."],
      [135 / 24, "The room feels harder to tackle, and the avatar spends more time alone."]
    ]
  },
  anxiety: {
    Support: [
      [0, "With room to choose, the avatar decides to try a short outing."],
      [67 / 24, "A few days later, they meet a friend in a familiar park."],
      [136 / 24, "They try another visit at their own pace, with someone they trust nearby."]
    ],
    Pressure: [
      [0, "The conversation adds pressure. The avatar pulls back from a planned outing."],
      [70 / 24, "As worry takes up more attention, papers and chores pile up."],
      [135 / 24, "The avatar spends more time inside and feels less ready to reach out."]
    ]
  }
};

export function createResponseOutcome(panel, condition) {
  const section = panel.querySelector(".response-outcome");
  const viewport = section.querySelector(".response-outcome-viewport");
  const caption = section.querySelector(".response-outcome-caption");
  const playback = section.querySelector("button");
  let asset;
  let active;
  let renderer;

  function stop() {
    if (!active) return;
    cancelAnimationFrame(active.frame);
    active.resize?.disconnect();
    active.mixer?.stopAllAction();
    active = null;
    renderer?.dispose();
    renderer?.forceContextLoss();
    renderer = null;
    viewport.replaceChildren();
  }

  async function show(category) {
    stop();
    const run = { category };
    active = run;
    const take = category === "pitfall" ? "Pressure" : "Support";
    const beats = stories[condition][take];
    const moving = allowsInteractionMotion();
    const summary = beats.map(([, line]) => line).join(" ");
    caption.textContent = moving ? beats[0][1] : summary;
    playback.hidden = true;
    viewport.hidden = false;
    panel.closest("#ui-panel").scrollTop = 0;

    try {
      asset ??= loadGLTF(`./assets/outcomes/${condition}.glb`).catch(error => {
        asset = null;
        throw error;
      });
      const { scene: model, animations } = await asset;
      if (active !== run) return;

      const clip = THREE.AnimationClip.findByName(animations, take);
      if (!clip) throw new Error(`Missing outcome animation: ${take}`);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x202a37);
      const supportive = take === "Support";
      scene.add(model, new THREE.HemisphereLight(0xfff5df, 0x899db9, 0.95));
      const key = new THREE.DirectionalLight(supportive ? 0xffefda : 0xd0ddf5, supportive ? 1.2 : 0.85);
      key.position.set(-3, 5, 4);
      scene.add(key);

      const camera = new THREE.OrthographicCamera(-2.7, 2.7, 1.52, -1.52, 0.1, 40);
      camera.position.set(0, 2.55, 6.4);
      camera.lookAt(0, 1.17, 0);
      renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.domElement.className = "response-outcome-canvas";
      viewport.append(renderer.domElement);

      const mixer = new THREE.AnimationMixer(model);
      run.mixer = mixer;
      const action = mixer.clipAction(clip).setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      action.play();

      const render = () => renderer.render(scene, camera);
      const resize = () => {
        if (active !== run) return;
        const { clientWidth, clientHeight } = viewport;
        if (!clientWidth || !clientHeight) return;
        renderer.setSize(clientWidth, clientHeight, false);
        render();
      };
      run.resize = new ResizeObserver(resize);
      run.resize.observe(viewport);

      if (!moving) {
        mixer.update(clip.duration);
        resize();
        return;
      }

      mixer.update(0);
      resize();
      let lastFrame;
      let time = 0;
      let beat = 0;
      const tick = timestamp => {
        if (active !== run) return;
        const delta = Math.min((timestamp - (lastFrame ?? timestamp)) / 1000, clip.duration - time);
        lastFrame = timestamp;
        time += delta;
        mixer.update(delta);
        if (beat + 1 < beats.length && time >= beats[beat + 1][0]) {
          caption.textContent = beats[++beat][1];
        }
        render();
        if (time < clip.duration) {
          run.frame = requestAnimationFrame(tick);
        } else {
          run.finished = true;
          playback.textContent = "Replay scene";
        }
      };
      run.toggle = () => {
        run.paused = !run.paused;
        if (run.paused) {
          cancelAnimationFrame(run.frame);
          playback.textContent = "Resume scene";
        } else {
          lastFrame = undefined;
          run.frame = requestAnimationFrame(tick);
          playback.textContent = "Pause scene";
        }
      };
      playback.textContent = "Pause scene";
      playback.hidden = false;
      run.frame = requestAnimationFrame(tick);
    } catch (error) {
      if (active !== run) return;
      console.error("Could not play the response outcome", error);
      stop();
      viewport.hidden = true;
      playback.hidden = true;
      caption.textContent = summary;
    }
  }

  playback.addEventListener("click", () => {
    if (active?.finished) show(active.category);
    else active?.toggle?.();
  });

  return { show, stop };
}
