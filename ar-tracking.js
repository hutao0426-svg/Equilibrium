import * as THREE from "./libs/three.js-r132/build/three.module.js";
import { isIOS, showViewerTip } from "./ios-viewer.js?v=2";

const surfaceHint = "Point your camera at a flat floor or tabletop and move slowly.";
const maximumDistance = 4.5;
const maximumXrRenderScale = 1.4;
const screenRay = new THREE.Raycaster();
const screenPoint = new THREE.Vector2();

export function getViewCamera({ camera, renderer }) {
  return renderer.xr.isPresenting && renderer.xr.enabled ? renderer.xr.getCamera().cameras[0] : camera;
}

export function pickSceneObject(tracking, { clientX, clientY }, objects) {
  const { renderer } = tracking;
  const viewCamera = getViewCamera(tracking);
  if (!viewCamera) return;

  const canvas = renderer.domElement.getBoundingClientRect();
  const width = canvas.width || window.innerWidth;
  const height = canvas.height || window.innerHeight;
  screenPoint.set(2 * (clientX - canvas.left) / width - 1, 1 - 2 * (clientY - canvas.top) / height);

  // Three r132 updates the XR view's projection but leaves its inverse stale.
  if (viewCamera !== tracking.camera) viewCamera.projectionMatrixInverse.copy(viewCamera.projectionMatrix).invert();
  screenRay.setFromCamera(screenPoint, viewCamera);
  return screenRay.intersectObjects(objects, false)[0]?.object;
}

async function openSurfaceTracking(signal, onEnd, showPlacement) {
  if (!window.isSecureContext || !navigator.xr) {
    if (isIOS) throw new Error("AR is unavailable here. Try opening this page in WebXR Viewer or continue in 3D.");
    throw new Error("Surface tracking needs HTTPS and a WebXR-capable browser and device.");
  }

  let session;
  try {
    session = await navigator.xr.requestSession("immersive-ar", {
      requiredFeatures: ["hit-test", "dom-overlay"],
      domOverlay: { root: document.getElementById("activityOverlay") }
    });
  } catch (error) {
    if (error.name === "NotSupportedError") {
      if (isIOS) throw new Error("This viewer or device does not support the surface tracking needed for AR. You can continue in 3D.");
      throw new Error("This browser or device does not support surface tracking with WebXR. Try Chrome on an ARCore-compatible Android device.");
    }
    throw new Error("AR could not start. Allow camera access and try again.", { cause: error });
  }

  let renderer;
  let hitSource;
  let reticle;
  if (signal.aborted) {
    await session.end();
    throw new Error("AR session ended.");
  }
  const closePendingSession = () => session.end().catch(() => {});
  signal.addEventListener("abort", closePendingSession, { once: true });
  const dispose = () => {
    renderer?.setAnimationLoop(null);
    renderer?.dispose();
    renderer?.domElement.remove();
    reticle?.geometry.dispose();
    reticle?.material.dispose();
  };
  const handleEnd = () => {
    signal.removeEventListener("abort", closePendingSession);
    queueMicrotask(dispose);
    onEnd();
  };
  session.addEventListener("end", handleEnd, { once: true });

  try {
    // PerspectiveCamera also lets Raycaster use the exact handheld view.
    // The projection and transform below come exclusively from XR.
    const camera = new THREE.PerspectiveCamera(70, 1, 0.01, 20);
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, preserveDrawingBuffer: false });
    renderer.outputEncoding = THREE.sRGBEncoding;
    const canvas = renderer.domElement;
    canvas.className = "ar-surface-canvas";
    canvas.setAttribute("aria-hidden", "true");
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType("local");

    function resizeSurfaceCanvas() {
      const { innerWidth: width, innerHeight: height, devicePixelRatio } = window;
      if (!width || !height) return;

      // Canvas-based XR viewers composite the WebGL drawing buffer directly.
      // Native immersive layers manage their own framebuffer and viewports.
      if (!renderer.xr.isPresenting || renderer.xr.getBaseLayer()?.framebuffer === null) {
        renderer.setDrawingBufferSize(width, height, devicePixelRatio || 1);
      }
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }

    resizeSurfaceCanvas();
    const nativeScale = globalThis.XRWebGLLayer?.getNativeFramebufferScaleFactor?.(session);
    if (Number.isFinite(nativeScale) && nativeScale > 1) {
      renderer.xr.setFramebufferScaleFactor(Math.min(nativeScale, maximumXrRenderScale));
    }
    await renderer.xr.setSession(session);
    if (signal.aborted) throw new Error("AR session ended.");
    // Keep the XR image out of the controls overlay. A native layer presents
    // its own framebuffer, while canvas viewers need one visible drawing surface.
    const canvasLayer = renderer.xr.getBaseLayer()?.framebuffer === null;
    if (canvasLayer && !canvas.isConnected) {
      document.body.prepend(canvas);
    }
    session.updateRenderState({ depthNear: camera.near, depthFar: camera.far });
    renderer.xr.setFoveation(0);
    resizeSurfaceCanvas();
    window.addEventListener("resize", resizeSurfaceCanvas, { signal });

    const referenceSpace = renderer.xr.getReferenceSpace();
    const viewerSpace = await session.requestReferenceSpace("viewer");
    hitSource = await session.requestHitTestSource({ space: viewerSpace });
    if (signal.aborted) {
      hitSource.cancel();
      throw new Error("AR session ended.");
    }
    signal.removeEventListener("abort", closePendingSession);

    const scene = new THREE.Scene();
    const placement = new THREE.Group();
    const content = new THREE.Group();
    // The existing models place the floor 0.4 units below the scene origin.
    content.position.y = 0.4;
    placement.add(content);
    placement.visible = false;
    scene.add(placement);

    const ring = new THREE.RingGeometry(0.065, 0.075, 32);
    ring.rotateX(-Math.PI / 2);
    reticle = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    reticle.visible = false;
    scene.add(reticle);

    const anchor = { group: content, onTargetFound: null };
    const candidate = new THREE.Vector3();
    const hitPoint = new THREE.Vector3();
    const direction = new THREE.Vector3();
    const projected = new THREE.Vector4();
    const viewProjection = new THREE.Matrix4();
    const trial = new THREE.Vector3();
    let radius;
    let placementRange;
    let fittedScale = 1;
    let sizeFactor = 1;
    let distanceChange = 0;
    let seeking = true;
    let initialized = false;
    let stableSince = null;

    function resetPlacement() {
      seeking = true;
      placement.visible = false;
      reticle.visible = false;
      distanceChange = 0;
      stableSince = null;
      showPlacement(surfaceHint);
    }

    function horizontalDirection(point, viewer) {
      const { position, matrix } = viewer;
      direction.set(point.x - position.x, 0, point.z - position.z);
      const distance = direction.length();
      if (distance < 0.001) {
        direction.set(matrix[2], 0, -matrix[0]).normalize();
      } else {
        direction.divideScalar(distance);
      }
      return distance;
    }

    function adjustPlacement(viewer, view) {
      const distance = horizontalDirection(placement.position, viewer);
      const step = Math.min(0.25, placement.scale.x * 0.3);
      const target = THREE.MathUtils.clamp(distance + distanceChange * step, 0, maximumDistance);
      if ((target - distance) * distanceChange <= 0) return;

      // Keep the avatar in the central area between the dialogue and quiz.
      // Use this frame's XR matrices, before Three updates its render camera.
      viewProjection.fromArray(view.transform.matrix).invert()
        .premultiply(new THREE.Matrix4().fromArray(view.projectionMatrix));
      const height = content.position.y * placement.scale.x;
      const clearance = radius * placement.scale.x + 0.05;
      function fits(offset) {
        trial.copy(placement.position).addScaledVector(direction, offset);
        // A tabletop miniature should stay usable even after many Farther taps.
        if (offset > 0 && trial.distanceTo(viewer.position) > placementRange * 1.75) return false;
        trial.y += height;
        if (offset < 0 && trial.distanceTo(viewer.position) < Math.max(clearance, placementRange * 0.55)) return false;
        projected.set(trial.x, trial.y, trial.z, 1).applyMatrix4(viewProjection);
        return projected.w > camera.near && projected.w < camera.far &&
          Math.abs(projected.x) < 0.72 * projected.w &&
          Math.abs(projected.y) < 0.35 * projected.w;
      }

      // Shorten the last step at the edge of the view, even for rapid taps.
      let move = target - distance;
      if (!fits(move)) {
        let safe = 0;
        for (let i = 0; i < 10; i++) {
          const mid = (safe + move) / 2;
          if (fits(mid)) safe = mid;
          else move = mid;
        }
        move = safe;
      }
      placement.position.addScaledVector(direction, move);
    }

    function update(time, frame, pose) {
      const viewer = pose.transform;
      const view = pose.views[0];
      if (!seeking) {
        if (!distanceChange) return;
        adjustPlacement(viewer, view);
        distanceChange = 0;
        return;
      }

      let flatHit;
      for (const result of frame.getHitTestResults(hitSource)) {
        const pose = result.getPose(referenceSpace);
        // The hit pose's Y axis is the surface normal.
        if (pose && pose.transform.matrix[5] >= 0.9) {
          flatHit = pose.transform.position;
          break;
        }
      }

      reticle.visible = Boolean(flatHit);
      if (!flatHit) {
        stableSince = null;
        return;
      }

      hitPoint.set(flatHit.x, flatHit.y, flatHit.z);
      reticle.position.copy(hitPoint);
      reticle.position.y += 0.003;

      if (stableSince === null || candidate.distanceToSquared(hitPoint) > 0.01) {
        candidate.copy(hitPoint);
        stableSince = time;
        return;
      }
      if (time - stableSince < 450) return;

      horizontalDirection(hitPoint, viewer);
      // Place at the reticle. Moving a nearby tabletop hit out to a fixed
      // distance can put it completely above a downward-facing phone's view.
      placement.position.copy(hitPoint);
      placementRange = hitPoint.distanceTo(viewer.position);
      const halfWidth = placementRange / Math.abs(view.projectionMatrix[0]);
      const halfHeight = placementRange / Math.abs(view.projectionMatrix[5]);
      fittedScale = Math.min(1, placementRange * 0.6 / radius, halfWidth / radius,
        halfHeight * 0.28 / content.position.y);
      placement.scale.setScalar(fittedScale * sizeFactor);
      // The avatars already turn 90 degrees within the scene.
      placement.rotation.y = Math.atan2(-direction.x, -direction.z) + Math.PI / 2;
      content.rotation.set(0, 0, 0);
      placement.visible = true;
      reticle.visible = false;
      seeking = false;
      showPlacement("");
      if (!initialized) {
        initialized = true;
        anchor.onTargetFound?.();
      }
    }

    // XRManager still owns the session, framebuffer and frame timing. On a
    // phone, bypass its ArrayCamera draw loop and render one full-size view.
    // Native headsets with separate left/right views still use both eyes.
    const viewport = new THREE.Vector4();
    function prepareView(views) {
      const stereo = !canvasLayer && views.length === 2 &&
        views[0].eye === "left" && views[1].eye === "right";
      renderer.xr.enabled = stereo;
      camera.matrixAutoUpdate = stereo;
      if (stereo) return;

      const view = views[0];
      camera.matrix.fromArray(view.transform.matrix);
      camera.matrix.decompose(camera.position, camera.quaternion, camera.scale);
      camera.matrixWorldNeedsUpdate = true;
      camera.updateMatrixWorld(true);
      camera.projectionMatrix.fromArray(view.projectionMatrix);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      if (canvasLayer) {
        viewport.set(0, 0, canvas.width, canvas.height);
      } else {
        viewport.copy(renderer.xr.getCamera().cameras[0].viewport);
      }
      renderer.state.viewport(viewport);
    }

    return {
      mode: "surface",
      signal,
      renderer,
      scene,
      camera,
      addAnchor: () => anchor,
      setAnimationLoop(renderFrame) {
        // Three r132's renderer.setAnimationLoop restarts the window loop even
        // after XR starts. Register only with the active XR session.
        renderer.xr.setAnimationLoop((time, frame) => {
          if (signal.aborted || !renderer.xr.isPresenting || !frame || (frame.session && frame.session !== session)) return;
          const pose = frame.getViewerPose(referenceSpace);
          if (!pose?.views.length) {
            renderer.clear();
            return;
          }
          prepareView(pose.views);
          update(time, frame, pose);
          renderFrame();
        });
      },
      resetPlacement,
      setSize(factor) {
        // Scale around the floor contact, outside the avatar's entrance animation.
        sizeFactor = factor;
        placement.scale.setScalar(fittedScale * factor);
      },
      adjustDistance(step) {
        if (!seeking) distanceChange += step;
      },
      start() {
        // These small dioramas are placed as a unit. Avoid rejecting the
        // individual animated body parts and orbs against stale XR bounds.
        content.traverse(object => {
          if (object.isMesh) object.frustumCulled = false;
        });
        // Measure once in model space, before placement or drag rotation.
        const bounds = new THREE.Box3().setFromObject(content);
        radius = bounds.isEmpty() ? 1 : Math.hypot(
          Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x)),
          Math.max(Math.abs(bounds.min.z), Math.abs(bounds.max.z))
        );
        resetPlacement();
      },
      async stop() {
        if (signal.aborted) return;
        renderer.xr.setAnimationLoop(null);
        hitSource.cancel();
        await session.end();
      }
    };
  } catch (error) {
    signal.removeEventListener("abort", closePendingSession);
    if (!signal.aborted) {
      session.removeEventListener("end", handleEnd);
      await session.end().catch(() => {});
      dispose();
    }
    throw error;
  }
}

function openPreview(signal) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x182438);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 50);
  const anchor = { group: new THREE.Group(), onTargetFound: null };
  const facing = new THREE.Group();
  facing.rotation.y = Math.PI / 2;
  facing.add(anchor.group);
  scene.add(facing);

  let userZoom = 1;
  let fittedZoom = 1;
  function resize() {
    const { innerWidth, innerHeight } = window;
    camera.aspect = innerWidth / innerHeight;
    camera.position.set(0, 0.65, camera.aspect < 0.8 ? 3.2 : 2.6);
    // Keep the upper orbs below the dialogue and the floor above the controls.
    fittedZoom = Math.min(1, camera.aspect * 1.5, Math.max(0.55, 1 - 205 / innerHeight));
    camera.zoom = userZoom * fittedZoom;
    camera.lookAt(0, -0.13, 0);
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
  }

  resize();
  window.addEventListener("resize", resize, { signal });
  renderer.domElement.className = "scene-preview-canvas";
  renderer.domElement.setAttribute("aria-hidden", "true");
  document.body.prepend(renderer.domElement);

  return {
    mode: "preview",
    signal,
    renderer,
    scene,
    camera,
    addAnchor: () => anchor,
    setAnimationLoop: renderFrame => renderer.setAnimationLoop(renderFrame),
    setSize(factor) {
      userZoom = factor;
      camera.zoom = userZoom * fittedZoom;
      camera.updateProjectionMatrix();
    },
    start() {
      anchor.onTargetFound?.();
    },
    resetPlacement() {
      anchor.group.rotation.set(0, 0, 0);
    },
    async stop() {
      renderer.setAnimationLoop(null);
      renderer.dispose();
      renderer.domElement.remove();
    }
  };
}

export function bindArTracking(startApp, resetApp) {
  let previewPage = new URLSearchParams(location.search).get("mode") === "preview";
  const startButton = document.getElementById("startArBtn");
  const intro = document.getElementById("introModal");
  const startStatus = document.getElementById("arStartStatus");
  const placementStatus = document.getElementById("arPlacementStatus");
  const trackingPill = document.getElementById("trackingPill");
  const trackingLabel = document.getElementById("trackingStatusText");
  const exitButton = document.getElementById("exitArBtn");
  const resetButton = document.getElementById("resetViewBtn");
  const distanceControls = document.getElementById("arDistanceControls");
  const orbHint = document.getElementById("orbHint");
  let activeRun;

  const sizeControls = document.createElement("div");
  sizeControls.className = "scene-size";
  sizeControls.setAttribute("role", "group");
  sizeControls.setAttribute("aria-label", "Scene size");
  sizeControls.hidden = true;
  sizeControls.innerHTML = `
    <button type="button" aria-label="Make scene smaller">−</button>
    <button type="button" title="Reset scene size" aria-live="polite">100%</button>
    <button type="button" aria-label="Make scene larger">+</button>`;
  document.getElementById("dockToggleBtn").after(sizeControls);
  const [smaller, original, larger] = sizeControls.querySelectorAll("button");
  let percent = 100;
  function setSceneSize(value) {
    percent = THREE.MathUtils.clamp(value, 50, 150);
    activeRun?.tracking?.setSize(percent / 100);
    original.textContent = percent + "%";
    smaller.disabled = percent === 50;
    larger.disabled = percent === 150;
  }
  sizeControls.addEventListener("click", event => {
    event.stopPropagation();
    if (event.target === original) setSceneSize(100);
    if (event.target === smaller) setSceneSize(percent - 10);
    if (event.target === larger) setSceneSize(percent + 10);
  });

  function configurePreview() {
    viewerTip?.remove();
    document.title = document.title.replace("AR Demonstration", "3D Preview");
    intro.querySelector(".intro-brand-caption").textContent = "3D without AR";
    intro.querySelector(".topic-return").href = "index.html#without-ar";
    startButton.querySelector(".start-label").textContent = "Start 3D activity";
    intro.querySelector(".topic-instruction span").textContent = "Start 3D activity";
    exitButton.textContent = "Topics";
    trackingLabel.textContent = "3D preview";
    document.getElementById("thoughtBubble").textContent = "Start the 3D preview to explore the scene.";
    document.getElementById("infoPanel").textContent = "Waiting for the 3D preview to start.";
  }
  const previewLink = document.createElement("a");
  const previewUrl = new URL(location.href);
  previewUrl.searchParams.set("mode", "preview");
  const viewerTip = previewPage ? null : showViewerTip(startButton, previewUrl.href);
  if (previewPage) configurePreview();
  previewLink.href = previewUrl.href;
  previewLink.className = "ar-preview-link";
  previewLink.textContent = "Continue in 3D without a camera";
  function continueIn3D(event) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    // Keep the completed topic check and start the same module immediately.
    history.replaceState(history.state, "", previewLink.href);
    event.preventDefault();
    previewPage = true;
    configurePreview();
    start();
  }
  previewLink.addEventListener("click", continueIn3D);
  viewerTip?.querySelector(".ios-preview").addEventListener("click", continueIn3D);

  const showPlacement = message => {
    placementStatus.textContent = message;
    placementStatus.hidden = !message;
    distanceControls.hidden = Boolean(message);
    sizeControls.hidden = Boolean(message);
    trackingLabel.textContent = message ? "Find surface" : "Scene placed";
    trackingPill.classList.toggle("active", !message);
  };

  const finish = (run, message = "") => {
    if (activeRun !== run) return;
    run.controller.abort();
    resetApp();
    if (orbHint) orbHint.hidden = false;
    document.getElementById("activityOverlay").dispatchEvent(new Event("sceneend"));
    delete document.body.dataset.arMode;
    placementStatus.hidden = true;
    distanceControls.hidden = true;
    sizeControls.hidden = true;
    exitButton.hidden = true;
    trackingLabel.textContent = previewPage ? "3D preview" : "AR ready";
    trackingPill.classList.remove("active");
    document.getElementById("videoModal").classList.remove("open");
    document.getElementById("guideVideo")?.pause();
    intro.inert = false;
    intro.classList.remove("fade-out");
    startButton.disabled = false;
    startStatus.textContent = message;
    activeRun = null;
    if (message && !previewPage) {
      startStatus.append(previewLink);
      previewLink.scrollIntoView({ block: "nearest" });
    }
  };

  async function start() {
    if (activeRun || startButton.disabled) return;
    const run = { controller: new AbortController() };
    activeRun = run;
    const { signal } = run.controller;
    startButton.disabled = true;
    trackingLabel.textContent = previewPage ? "3D preview" : "AR ready";
    exitButton.textContent = previewPage ? "Topics" : "Exit AR";
    startStatus.textContent = previewPage ? "Loading the 3D scene..." : "Starting AR and loading the scene...";
    document.body.dataset.arMode = previewPage ? "preview" : "surface";

    try {
      run.tracking = previewPage
        ? openPreview(signal)
        : await openSurfaceTracking(signal, () => finish(run), showPlacement);
      if (signal.aborted) return;
      setSceneSize(100);
      await startApp(run.tracking);
      if (signal.aborted) return;
      if (previewPage) sizeControls.hidden = false;

      resetButton.title = previewPage ? "Reset 3D scene view" : "Reset AR placement";
      resetButton.setAttribute("aria-label", resetButton.title);
      exitButton.hidden = false;
      startStatus.textContent = "";
      intro.inert = true;
      intro.classList.add("fade-out");
    } catch (error) {
      if (signal.aborted) return;
      console.error("Could not start the scene:", error);
      const stopping = run.tracking?.stop();
      finish(run, previewPage ? "The 3D preview could not load. Try again." : error?.message || "The AR scene could not load. Try again.");
      await stopping?.catch(stopError => console.error("Could not close the scene:", stopError));
    }
  }

  startButton.addEventListener("click", start);

  window.addEventListener("pagehide", () => {
    const run = activeRun;
    if (!run) return;
    const stopping = run.tracking?.stop();
    finish(run);
    stopping?.catch(error => console.error("Could not close the scene:", error));
  });

  distanceControls.querySelectorAll("[data-distance-step]").forEach(button => {
    button.addEventListener("click", () => {
      activeRun?.tracking?.adjustDistance?.(Number(button.dataset.distanceStep));
    });
  });

  exitButton.addEventListener("click", () => {
    const run = activeRun;
    if (!run?.tracking) return;
    run.tracking.stop().catch(error => console.error("Could not close the scene:", error));
    if (previewPage) {
      finish(run);
      location.assign("index.html#without-ar");
    }
  });

  return {
    reposition() {
      const resetPlacement = activeRun?.tracking?.resetPlacement;
      if (!resetPlacement) return false;
      setSceneSize(100);
      resetPlacement();
      return true;
    }
  };
}
