import * as THREE from "./libs/three.js-r132/build/three.module.js";

const surfaceHint = "Point your camera at a flat floor or tabletop and move slowly.";
const initialDistance = 1.35;
const minimumDistance = 0.65;
const maximumDistance = 4.5;
const distanceStep = 0.3;
const maximumXrRenderScale = 1.4;
const horizontalDistancePerUnitOfHeight = 1.5;
const screenRay = new THREE.Raycaster();
const screenPoint = new THREE.Vector2();

export function pickSceneObject({ camera, renderer }, { clientX, clientY }, objects) {
  const inAr = renderer.xr.isPresenting;
  const viewCamera = inAr ? renderer.xr.getCamera().cameras[0] : camera;
  if (!viewCamera) return;

  const canvas = renderer.domElement.getBoundingClientRect();
  const width = canvas.width || window.innerWidth;
  const height = canvas.height || window.innerHeight;
  screenPoint.set(2 * (clientX - canvas.left) / width - 1, 1 - 2 * (clientY - canvas.top) / height);

  // Three r132 updates the XR view's projection but leaves its inverse stale.
  if (inAr) viewCamera.projectionMatrixInverse.copy(viewCamera.projectionMatrix).invert();
  screenRay.setFromCamera(screenPoint, viewCamera);
  return screenRay.intersectObjects(objects, false)[0]?.object;
}

async function openSurfaceTracking(signal, onEnd, showPlacement) {
  if (!window.isSecureContext || !navigator.xr) {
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
    const camera = new THREE.PerspectiveCamera(70, 1, 0.01, 20);
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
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
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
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
    if (renderer.xr.getBaseLayer()?.framebuffer === null && !canvas.isConnected) {
      document.body.prepend(canvas);
    }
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
    let distanceChange = 0;
    let seeking = true;
    let stableSince = null;

    function resetPlacement() {
      seeking = true;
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

    function update(time, frame, viewer) {
      if (!seeking) {
        if (!distanceChange) return;
        const distance = horizontalDirection(placement.position, viewer);
        const target = distanceChange > 0
          ? Math.max(distance, Math.min(distance + distanceChange, maximumDistance))
          : Math.min(distance, Math.max(distance + distanceChange, minimumDistance));
        placement.position.addScaledVector(direction, target - distance);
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

      const firstPlacement = !placement.visible;
      const hitDistance = horizontalDirection(hitPoint, viewer);
      // Give floor placement room when the viewer is high above the miniature.
      const heightAboveScene = Math.max(0, viewer.position.y - hitPoint.y - content.position.y);
      const placementDistance = THREE.MathUtils.clamp(
        heightAboveScene * horizontalDistancePerUnitOfHeight,
        initialDistance,
        maximumDistance
      );
      placement.position.copy(hitPoint).addScaledVector(direction, Math.max(0, placementDistance - hitDistance));
      // The avatars already turn 90 degrees within the scene.
      placement.rotation.y = Math.atan2(-direction.x, -direction.z) + Math.PI / 2;
      content.rotation.set(0, 0, 0);
      placement.visible = true;
      reticle.visible = false;
      seeking = false;
      showPlacement("");
      if (firstPlacement) anchor.onTargetFound?.();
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
          const pose = frame.getViewerPose(referenceSpace);
          if (!pose?.views.length) return;
          update(time, frame, pose.transform);
          renderFrame();
        });
      },
      resetPlacement,
      adjustDistance(step) {
        if (!seeking) distanceChange += step * distanceStep;
      },
      start: resetPlacement,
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

  function resize() {
    const { innerWidth, innerHeight } = window;
    camera.aspect = innerWidth / innerHeight;
    camera.position.set(0, 0.65, camera.aspect < 0.8 ? 3.2 : 2.6);
    camera.lookAt(0, -0.25, 0);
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
  const previewPage = new URLSearchParams(location.search).get("mode") === "preview";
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

  if (previewPage) {
    document.title = document.title.replace("AR Demonstration", "3D Preview");
    intro.querySelector(".intro-brand-caption").textContent = "Without AR";
    startButton.textContent = "Start activity";
    exitButton.textContent = "Back to menu";
    trackingLabel.textContent = "3D preview";
    document.getElementById("thoughtBubble").textContent = "Start the 3D preview to explore the scene.";
    document.getElementById("infoPanel").textContent = "Waiting for the 3D preview to start.";
  }

  const showPlacement = message => {
    placementStatus.textContent = message;
    placementStatus.hidden = !message;
    distanceControls.hidden = Boolean(message);
    trackingLabel.textContent = message ? "Find surface" : "Scene placed";
    trackingPill.classList.toggle("active", !message);
  };

  const finish = (run, message = "") => {
    if (activeRun !== run) return;
    run.controller.abort();
    resetApp();
    if (orbHint) orbHint.hidden = false;
    delete document.body.dataset.arMode;
    placementStatus.hidden = true;
    distanceControls.hidden = true;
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
  };

  async function start() {
    if (activeRun || startButton.disabled) return;
    const run = { controller: new AbortController() };
    activeRun = run;
    const { signal } = run.controller;
    startButton.disabled = true;
    trackingLabel.textContent = previewPage ? "3D preview" : "AR ready";
    exitButton.textContent = previewPage ? "Back to menu" : "Exit AR";
    startStatus.textContent = previewPage ? "Loading the 3D scene..." : "Starting AR and loading the scene...";
    document.body.dataset.arMode = previewPage ? "preview" : "surface";

    try {
      run.tracking = previewPage
        ? openPreview(signal)
        : await openSurfaceTracking(signal, () => finish(run), showPlacement);
      if (signal.aborted) return;
      await startApp(run.tracking);
      if (signal.aborted) return;

      resetButton.title = previewPage ? "Reset 3D scene view" : "Reposition scene";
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
      resetPlacement();
      return true;
    }
  };
}
