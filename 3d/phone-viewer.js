function createBesedkaPhoneAnimation(phone) {
  const canvas = phone.querySelector('canvas');
  let enabled = false;
  let viewer;
  let goal = 0;
  let position = 0;
  let frame = 0;
  let lastTime = 0;
  let contextLost = false;
  let loadStarted = false;
  let loadTimer = 0;
  let nearPhone = false;
  let onScreen = false;
  let lastScroll = 0;
  let lastScrollY = window.scrollY;
  let drag;
  let manualGoal = 0;
  let manualRotation = 0;
  const maxYaw = 75 * Math.PI / 180;
  const scrollYaw = (pose) => (-60 + 86 * pose - 13 * Math.sin(Math.PI * pose)) * Math.PI / 180;
  const limitYaw = (yaw) => Math.max(-maxYaw, Math.min(maxYaw, yaw));

  function hideModel() {
    canvas.hidden = true;
    phone.classList.remove('app__phone--rendered');
    stopFrames();
  }

  function stopFrames() {
    cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
  }

  function queueFrame() {
    if (enabled && onScreen && viewer && !contextLost && !frame) frame = requestAnimationFrame(animate);
  }

  function animate(time) {
    frame = 0;
    const elapsed = lastTime ? Math.min(time - lastTime, 50) : 1000 / 60;
    const remaining = goal - position;
    position = Math.abs(remaining) < .0007 ? goal : position + remaining * (1 - Math.exp(-elapsed / 85));
    lastTime = time;

    if (canvas.hidden) {
      canvas.hidden = false;
      phone.classList.add('app__phone--rendered');
    }
    const rotationRemaining = manualGoal - manualRotation;
    manualRotation = Math.abs(rotationRemaining) < .0007
      ? manualGoal
      : manualRotation + rotationRemaining * (1 - Math.exp(-elapsed / 85));
    viewer.draw(position, limitYaw(scrollYaw(position) + manualRotation));

    if (position === goal && manualRotation === manualGoal) lastTime = 0;
    else queueFrame();
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
  }

  async function loadViewer() {
    const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
    if (!context) return;

    try {
      await Promise.all([loadScript('3d/phone-runtime.min.js'), loadScript('3d/phone-model-data.js')]);
      const encoded = window.besedkaPhoneModelData;
      delete window.besedkaPhoneModelData;
      const data = typeof Uint8Array.fromBase64 === 'function'
        ? Uint8Array.fromBase64(encoded)
        : Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
      viewer = await buildViewer(context, data.buffer);
      position = goal;
      queueFrame();
    } catch {
      // The HD still image stays available if rendering or loading is interrupted.
      hideModel();
    }
  }

  async function buildViewer(context, data) {
    const graphics = window.BesedkaPhoneGraphics;
    const renderer = new graphics.WebGLRenderer({ canvas, context });
    renderer.setClearColor(0, 0);
    renderer.toneMapping = graphics.NeutralToneMapping;
    const scene = new graphics.Scene();
    const room = new graphics.RoomEnvironment();
    const generator = new graphics.PMREMGenerator(renderer);
    const reflections = generator.fromScene(room, .04);
    scene.environment = reflections.texture;
    scene.environmentIntensity = .82;
    generator.dispose();
    room.dispose();

    const camera = new graphics.PerspectiveCamera(38, 800 / 1440, .05, 100);
    const { scene: model } = await new graphics.GLTFLoader().parseAsync(data, '');
    const bounds = new graphics.Box3().setFromObject(model);
    const center = bounds.getCenter(new graphics.Vector3());
    const height = bounds.getSize(new graphics.Vector3()).y;
    const screen = model.getObjectByName('Front_Screen_28');
    const screenCenter = new graphics.Box3().setFromObject(screen).getCenter(new graphics.Vector3());
    const front = Math.sign(screenCenter.z - center.z) || 1;
    const screenAnisotropy = Math.min(12, renderer.capabilities.getMaxAnisotropy());

    screen.traverse((part) => {
      if (!part.isMesh || !part.material.emissiveMap) return;
      const map = part.material.emissiveMap;
      map.anisotropy = screenAnisotropy;
      part.material = new graphics.MeshBasicMaterial({ map, toneMapped: false });
    });

    scene.add(model, new graphics.HemisphereLight(0xfffbf4, 0x7d7086, .75));
    const key = new graphics.DirectionalLight(0xfff4e3, 2.45);
    key.position.copy(center).add(new graphics.Vector3(-3, 5, 6 * front));
    const edge = new graphics.DirectionalLight(0xdee7ff, 1.1);
    edge.position.copy(center).add(new graphics.Vector3(4, 2, -3 * front));
    scene.add(key, edge);

    let width = 0;
    let pixelRatio = 0;
    let lastPose = -1;
    let lastYaw;

    return {
      draw(pose, yaw) {
        const cssWidth = canvas.clientWidth;
        const cssHeight = Math.round(cssWidth * 1440 / 800);
        const pixelBudget = 1100000;
        const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(pixelBudget / (cssWidth * cssHeight)));
        const resized = cssWidth !== width || ratio !== pixelRatio;
        if (resized) {
          width = cssWidth;
          pixelRatio = ratio;
          renderer.setPixelRatio(ratio);
          renderer.setSize(width, cssHeight, false);
        }
        if (!resized && pose === lastPose && yaw === lastYaw) return;

        lastPose = pose;
        lastYaw = yaw;
        const roll = (-8 + 13 * pose) * Math.PI / 180;
        const distance = height * 1.77;
        camera.position.set(
          center.x + Math.sin(yaw) * distance,
          center.y + height * (.27 * (1 - pose) - .055),
          center.z + Math.cos(yaw) * distance * front,
        );
        camera.lookAt(center);
        camera.rotateZ(roll);
        renderer.render(scene, camera);
      },
      invalidate() {
        lastPose = -1;
      },
    };
  }

  function loadWhenScrollSettles() {
    loadTimer = 0;
    if (!enabled || !nearPhone || loadStarted) return;

    const wait = 180 - (performance.now() - lastScroll);
    if (wait > 0) {
      loadTimer = setTimeout(loadWhenScrollSettles, wait);
      return;
    }

    loadStarted = true;
    loadViewer();
  }

  function update(viewportHeight) {
    if (!enabled || !nearPhone) return;
    if (window.scrollY !== lastScrollY) {
      lastScrollY = window.scrollY;
      lastScroll = performance.now();
    }

    const { top, height } = phone.getBoundingClientRect();
    goal = Math.max(0, Math.min(1, (viewportHeight * .93 - top) / (viewportHeight * .93 + height * .38)));
    const visible = top < viewportHeight && top + height > 0;
    if (!visible || !onScreen) position = goal;
    onScreen = visible;
    if (!onScreen) stopFrames();
    else queueFrame();
  }

  const observer = new IntersectionObserver(([entry]) => {
    nearPhone = entry.isIntersecting;
    if (!nearPhone) {
      onScreen = false;
      stopFrames();
      clearTimeout(loadTimer);
      loadTimer = 0;
      return;
    }

    update(window.innerHeight);
    if (enabled && !loadStarted && !loadTimer) {
      lastScrollY = window.scrollY;
      lastScroll = performance.now();
      loadTimer = setTimeout(loadWhenScrollSettles, 180);
    }
  }, { rootMargin: '20% 0px' });

  phone.addEventListener('pointerdown', (event) => {
    if (!viewer || canvas.hidden || !event.isPrimary || event.button !== 0) return;
    drag = {
      pointer: event.pointerId,
      startX: event.clientX,
      startYaw: limitYaw(scrollYaw(position) + manualRotation),
      width: phone.clientWidth,
    };
    phone.setPointerCapture(event.pointerId);
  });
  phone.addEventListener('pointermove', (event) => {
    if (drag?.pointer !== event.pointerId) return;
    const yaw = limitYaw(drag.startYaw + (event.clientX - drag.startX) * Math.PI / drag.width);
    manualGoal = yaw - scrollYaw(position);
    queueFrame();
  });
  phone.addEventListener('lostpointercapture', () => { drag = undefined; });
  phone.addEventListener('dragstart', (event) => event.preventDefault());

  canvas.addEventListener('webglcontextlost', () => {
    contextLost = true;
    hideModel();
  });

  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    viewer?.invalidate();
    queueFrame();
  });

  return {
    setEnabled(value) {
      if (value === enabled) return;
      enabled = value;
      if (!enabled) {
        clearTimeout(loadTimer);
        loadTimer = 0;
        nearPhone = false;
        onScreen = false;
        observer.disconnect();
        hideModel();
      } else {
        observer.observe(phone);
      }
    },
    update,
  };
}
