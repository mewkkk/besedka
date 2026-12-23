const cookieBanner = document.querySelector('#cookie-consent');
const cookieSettings = document.querySelector('.cookie-settings');
const cookieChoiceKey = 'besedka.analytics-consent';
const metrikaCounter = 115151065;
let cookieChoice;

try {
  cookieChoice = localStorage.getItem(cookieChoiceKey);
} catch {
  // The visitor can still choose for the current page when storage is disabled.
}

function loadMetrika() {
  window.ym = window.ym || function () {
    (window.ym.a = window.ym.a || []).push(arguments);
  };
  window.ym.l = Date.now();
  window.ym(metrikaCounter, 'init', {
    ssr: true,
    webvisor: true,
    clickmap: true,
    ecommerce: 'dataLayer',
    referrer: document.referrer,
    url: location.href,
    accurateTrackBounce: true,
    trackLinks: true,
  });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://mc.yandex.ru/metrika/tag.js?id=${metrikaCounter}`;
  document.head.append(script);
  observeScrollGoals();
}

function observeScrollGoals() {
  const headings = document.querySelectorAll('[data-scroll-goal]');
  const observer = new IntersectionObserver((entries) => {
    if (cookieChoice !== 'accepted') return;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      window.ym(metrikaCounter, 'reachGoal', entry.target.dataset.scrollGoal);
      observer.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -30% 0px' });
  for (const heading of headings) observer.observe(heading);
}

if (cookieChoice === 'accepted') loadMetrika();
cookieBanner.hidden = cookieChoice === 'accepted' || cookieChoice === 'declined';

let openedFromSettings = false;
cookieSettings.addEventListener('click', () => {
  openedFromSettings = true;
  cookieBanner.hidden = false;
  cookieBanner.querySelector('button').focus();
});

for (const button of cookieBanner.querySelectorAll('[data-cookie-choice]')) {
  button.addEventListener('click', () => {
    const previousChoice = cookieChoice;
    cookieChoice = button.dataset.cookieChoice;
    try {
      localStorage.setItem(cookieChoiceKey, cookieChoice);
    } catch {
      // The current page still respects the choice.
    }
    cookieBanner.hidden = true;
    if (openedFromSettings) cookieSettings.focus();
    openedFromSettings = false;

    if (previousChoice === 'accepted' && cookieChoice === 'declined') {
      // Start a fresh document without the running analytics script.
      location.reload();
    } else if (previousChoice !== 'accepted' && cookieChoice === 'accepted') {
      loadMetrika();
    }
  });
}

window.addEventListener('storage', (event) => {
  if (event.key === cookieChoiceKey && cookieChoice === 'accepted' && event.newValue !== 'accepted') {
    location.reload();
  }
});

const notice = document.querySelector('.notice');
const noticeTitle = notice.querySelector('h2');
const noticeMessage = notice.querySelector('.notice__message');
const applicationForm = document.querySelector('.launch__form');
const applicationConfirmation = document.querySelector('.launch-confirmation');

function showNotice(title, message) {
  noticeTitle.textContent = title;
  noticeMessage.textContent = message;
  notice.showModal();
}

for (const button of document.querySelectorAll('[data-notice]')) {
  button.addEventListener('click', () => {
    showNotice(button.dataset.notice, 'Ссылка пока не добавлена');
  });
}

const applicationSubmit = applicationForm.querySelector('button[type="submit"]');
const applicationStatus = applicationForm.querySelector('[role="status"]');

applicationForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (applicationSubmit.disabled) return;

  if (!applicationForm.hasAttribute('action')) {
    applicationStatus.textContent = 'Форма пока недоступна. Попробуйте позже.';
    return;
  }

  applicationSubmit.disabled = true;
  applicationStatus.textContent = 'Отправляем заявку…';

  try {
    const response = await fetch(applicationForm.action, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      body: new FormData(applicationForm),
    });
    if (!response.ok) throw new Error('Formspree rejected the submission');
    applicationForm.reset();
    applicationStatus.textContent = '';
    applicationConfirmation.showModal();
  } catch {
    applicationStatus.textContent = 'Не удалось отправить заявку. Попробуйте ещё раз.';
  } finally {
    applicationSubmit.disabled = false;
  }
});

function enableHeroCarousel(hero) {
  const gallery = hero.querySelector('.hero__photos');
  const photos = Array.from(gallery.querySelectorAll('.hero__photo'));
  const motion = matchMedia('(min-width: 900px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const mobileMotion = matchMedia('(max-width: 899px) and (prefers-reduced-motion: no-preference)');
  const mobilePhotos = photos.filter((photo) => !photo.classList.contains('hero__photo--orbit'));
  const corePhotos = photos.filter((photo) => !photo.classList.contains('hero__photo--orbit') &&
    (!mobileMotion.matches || !photo.classList.contains('hero__photo--outer')));
  let orbit = [];
  let photosSettled = false;
  const decodedPhotos = new Set();
  const decodes = photos.map(async (photo) => {
    try {
      await photo.decode();
      decodedPhotos.add(photo);
    } catch {
      photo.classList.add('hero__photo--unavailable');
    }
  });

  if (corePhotos.some((photo) => !photo.complete)) {
    const loadingScreen = document.querySelector('.loading-screen');
    const main = hero.closest('main');
    loadingScreen.hidden = false;
    main.inert = true;
    const finishLoading = () => {
      loadingScreen.hidden = true;
      main.inert = false;
    };
    const timeout = setTimeout(finishLoading, 1200);
    Promise.all(corePhotos.map((photo) => decodes[photos.indexOf(photo)])).then(() => {
      clearTimeout(timeout);
      finishLoading();
    });
  }

  let lastX = null;
  let touchStart;
  let position = 0;
  let scrollTurn = 0;
  let scrollDirty = false;
  let idleTurn = 0;
  let galleryVisible = false;
  const revolutionMs = 100_000;
  let galleryWidth = 0;
  let galleryHeight = 0;
  let target = 0;
  let frame = 0;
  let lastFrameTime;

  function render() {
    const mobile = mobileMotion.matches;
    const count = orbit.length;
    const horizontalRadius = galleryWidth * (mobile ? .48 : .54);
    const verticalRadius = mobile ? galleryHeight * .28 : 0;
    const depthRadius = galleryWidth * 0.21;

    orbit.forEach((photo, index) => {
      const angle = (index - Math.floor(count / 2) + position + scrollTurn + idleTurn) * 2 * Math.PI / count;
      const sine = Math.sin(angle);
      const cosine = Math.cos(angle);
      const x = horizontalRadius * sine;
      const depth = depthRadius * (cosine - 1);
      const yaw = sine * 0.55;
      photo.style.transform = `translate3d(${x}px, ${verticalRadius * sine}px, ${depth}px)
        rotateY(${yaw}rad)`;
    });
  }

  function measure() {
    const candidates = mobileMotion.matches ? mobilePhotos : photos;
    const available = photosSettled && (motion.matches || mobileMotion.matches)
      ? candidates.filter((photo) => decodedPhotos.has(photo))
      : [];
    orbit = available.length >= 3 ? available : [];
    gallery.classList.toggle('hero__photos--perspective', Boolean(orbit.length && motion.matches));
    gallery.classList.toggle('hero__photos--mobile-orbit', Boolean(orbit.length && mobileMotion.matches));
    if (!orbit.length) {
      for (const photo of photos) photo.style.removeProperty('transform');
      return;
    }

    const bounds = gallery.getBoundingClientRect();
    galleryWidth = bounds.width;
    galleryHeight = bounds.height;
    gallery.style.setProperty('--photo-perspective', `${galleryWidth * .73}px`);
    render();
  }

  function animate(time) {
    if (lastFrameTime !== undefined && time - lastFrameTime < 28 && position === target && !scrollDirty) {
      frame = requestAnimationFrame(animate);
      return;
    }
    const elapsed = lastFrameTime === undefined ? 0 : Math.min(time - lastFrameTime, 50);
    lastFrameTime = time;
    const count = orbit.length;
    scrollDirty = false;
    idleTurn = (idleTurn + elapsed * count / revolutionMs) % count;
    position += (target - position) * (1 - Math.exp(-elapsed / 55));
    if (Math.abs(target - position) < .001) position = target;
    render();
    frame = requestAnimationFrame(animate);
  }

  function syncCarousel() {
    if (orbit.length && galleryVisible && !document.hidden) {
      if (!frame) frame = requestAnimationFrame(animate);
      return;
    }
    cancelAnimationFrame(frame);
    frame = 0;
    lastFrameTime = undefined;
  }

  function move(event) {
    if (!orbit.length || !motion.matches || event.pointerType !== 'mouse') return;

    if (lastX !== null && event.clientX !== lastX) {
      target += (event.clientX - lastX) * orbit.length / galleryWidth;
      syncCarousel();
    }
    lastX = event.clientX;
  }

  gallery.addEventListener('touchstart', ({ touches }) => {
    if (!orbit.length || !mobileMotion.matches || touches.length !== 1) return;
    touchStart = { x: touches[0].clientX, y: touches[0].clientY, target, horizontal: false };
  }, { passive: true });
  gallery.addEventListener('touchmove', ({ touches }) => {
    if (!touchStart || touches.length !== 1) return;
    const dx = touches[0].clientX - touchStart.x;
    const dy = touches[0].clientY - touchStart.y;
    if (!touchStart.horizontal && (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy))) return;
    touchStart.horizontal = true;
    target = touchStart.target + dx * orbit.length / galleryWidth;
    syncCarousel();
  }, { passive: true });
  for (const event of ['touchend', 'touchcancel']) {
    gallery.addEventListener(event, () => { touchStart = undefined; }, { passive: true });
  }

  hero.addEventListener('pointerenter', move);
  hero.addEventListener('pointermove', move);
  hero.addEventListener('pointerleave', () => { lastX = null; });
  new ResizeObserver(measure).observe(gallery);
  new IntersectionObserver(([entry]) => {
    galleryVisible = entry.isIntersecting;
    syncCarousel();
  }).observe(gallery);
  document.addEventListener('visibilitychange', syncCarousel);
  function resetCarousel() {
    cancelAnimationFrame(frame);
    frame = 0;
    position = 0;
    idleTurn = 0;
    target = 0;
    lastX = null;
    lastFrameTime = undefined;
    measure();
    syncCarousel();
  }
  motion.addEventListener('change', resetCarousel);
  mobileMotion.addEventListener('change', resetCarousel);
  Promise.all(decodes).then(() => {
    photosSettled = true;
    measure();
    syncCarousel();
  });

  return () => {
    if (!orbit.length || !galleryVisible) return;
    const turn = clamp(-hero.getBoundingClientRect().top / hero.offsetHeight) * 2.25;
    if (turn === scrollTurn) return;
    scrollTurn = turn;
    scrollDirty = true;
    syncCarousel();
  };
}

const updateHero = enableHeroCarousel(document.querySelector('.hero'));

function pointOnCurve([start, first, second, end], t) {
  const remaining = 1 - t;
  return {
    x: remaining ** 3 * start.x + 3 * remaining ** 2 * t * first.x + 3 * remaining * t ** 2 * second.x + t ** 3 * end.x,
    y: remaining ** 3 * start.y + 3 * remaining ** 2 * t * first.y + 3 * remaining * t ** 2 * second.y + t ** 3 * end.y,
  };
}

function interestKeyframes(illustration, scene, shift) {
  const { left, top, width, height } = illustration.getBoundingClientRect();
  const x = left + width / 2;
  const y = top + shift + height / 2;
  const visibleTop = Math.max(0, scene.top + shift);
  const visibleHeight = Math.min(window.innerHeight, scene.bottom + shift) - visibleTop;
  const pageWidth = document.documentElement.clientWidth;
  const point = (fractionX, fractionY) => ({
    x: pageWidth * fractionX,
    y: visibleTop + visibleHeight * fractionY,
  });

  // One continuous route for all four objects: a low sweep across the right, then a climb to the left.
  const bend = point(.645, .79);
  const sweep = [
    { ...point(1, .71), x: pageWidth + width },
    point(.95, .86),
    point(.79, .833),
    bend,
  ];
  const climb = [
    bend,
    point(.45, .732),
    point(.195, .388),
    { ...point(0, .105), x: -width - 32 },
  ];
  const bendAt = .34;
  const peakAt = .68;
  const peakScale = 1 + Math.min(.25, scene.width * .03 / width);

  return Array.from({ length: 61 }, (_, index) => {
    const progress = index / 60;
    const position = progress <= bendAt
      ? pointOnCurve(sweep, progress / bendAt)
      : pointOnCurve(climb, (progress - bendAt) / (1 - bendAt));
    const growing = progress <= peakAt;
    const fraction = growing ? progress / peakAt : (progress - peakAt) / (1 - peakAt);
    const ease = fraction * fraction * (3 - 2 * fraction);
    const scale = growing ? .38 + (peakScale - .38) * ease : peakScale + (.32 - peakScale) * ease;

    return {
      transform: `translate3d(${position.x - x}px, ${position.y - y}px, 0) scale(${scale})`,
      opacity: Math.min(1, progress / .08),
    };
  });
}

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const desktop = matchMedia('(min-width: 900px)');
const clamp = (value) => Math.min(1, Math.max(0, value));

const interestTrack = document.querySelector('.interests-track');
const interestSection = interestTrack.querySelector('.interests');
const illustrations = Array.from(interestSection.querySelectorAll('.interest'));
let interestAnimations = [];
let stickyPosition = 0;
let interestTravel = 0;
let previousInterestProgress;
new ResizeObserver(() => {
  interestSection.style.setProperty('--interests-height', `${interestSection.offsetHeight}px`);
  scheduleScrollUpdate();
}).observe(interestSection);

function mobilePinnedTop(track, section) {
  const top = Math.min(0, window.innerHeight - section.offsetHeight);
  track.style.setProperty('--pin-top', `${top}px`);
  return top;
}

function prepareInterests() {
  previousInterestProgress = undefined;
  for (const animation of interestAnimations) animation.cancel();
  interestAnimations = [];
  const enabled = desktop.matches && !reduceMotion.matches;
  interestTrack.classList.toggle('interests-track--motion', !reduceMotion.matches);
  if (!enabled) return;

  const scene = interestSection.getBoundingClientRect();
  stickyPosition = parseFloat(getComputedStyle(interestSection).top);
  interestTravel = interestTrack.offsetHeight - interestSection.offsetHeight;
  // Calculate the path in the pinned viewport even when the section is below the fold.
  const shift = stickyPosition - scene.top;
  interestAnimations = illustrations.map((illustration) => {
    const frames = interestKeyframes(illustration, scene, shift);
    const animation = illustration.animate(frames, { duration: 1000, fill: 'both' });
    animation.pause();
    animation.currentTime = 0;
    return animation;
  });
}

function updateInterests() {
  const bounds = interestTrack.getBoundingClientRect();
  if (!desktop.matches) {
    const travel = interestTrack.offsetHeight - interestSection.offsetHeight;
    if (!travel) return;
    const pinnedTop = parseFloat(getComputedStyle(interestSection).top) || 0;
    const progress = clamp((pinnedTop - bounds.top) / travel);
    if (progress === previousInterestProgress) return;
    previousInterestProgress = progress;
    const screenWidth = document.documentElement.clientWidth;
    const entryPath = [
      { x: screenWidth + 10, y: 34 },
      { x: screenWidth * .66, y: 60 },
      { x: screenWidth * .15, y: 24 },
      { x: 0, y: 0 },
    ];
    for (const [index, illustration] of illustrations.entries()) {
      const entry = clamp((progress - index * .13) / .55);
      const sweep = pointOnCurve(entryPath, entry);
      illustration.style.transform = `translate3d(${sweep.x}px, ${sweep.y}px, 0) scale(${.65 + Math.sin(entry * Math.PI / 2) * .35})`;
    }
    return;
  }
  if (!interestTravel) return;
  const progress = clamp((stickyPosition - bounds.top) / interestTravel);
  const gap = .14;
  const flight = 1 - gap * (interestAnimations.length - 1);
  interestAnimations.forEach((animation, index) => {
    const time = clamp((progress - index * gap) / flight) * 1000;
    if (animation.currentTime !== time) animation.currentTime = time;
  });
}

const meeting = document.querySelector('.meeting');
const meetingTrack = meeting.closest('.meeting-track');
let meetingPinnedTop = 0;
const meetingPace = meeting.querySelector('.meeting__pace');
const meetingLayout = new ResizeObserver(() => {
  if (desktop.matches) return;
  meetingPinnedTop = mobilePinnedTop(meetingTrack, meeting);
  const paceTravel = meeting.clientHeight - meetingPace.offsetTop - meetingPace.offsetHeight - 20;
  meeting.style.setProperty('--pace-travel', `${Math.max(0, paceTravel)}px`);
});
meetingLayout.observe(meeting);
meetingLayout.observe(meetingPace);
const map = meeting.querySelector('.meeting__map');
const pins = Array.from(map.querySelectorAll('.pin'));
const card = document.querySelector('#meeting-card');
const closeCardButton = card.querySelector('.meeting-card__close');
const examples = [
  { title: 'Прогулка в парке', invitation: '«Ищу компанию на прогулку»', date: '23.02', time: '11:00–12:30', place: 'Москва, Сокольники' },
  { title: 'Антонина', age: '62 года', invitation: '«Ищу компанию для термальных вод»', date: '23.02', time: '14:30–17:00', place: 'Москва, р. Сокол' },
  { title: 'Встреча за кофе', invitation: '«Давайте выпьем кофе и обсудим кино»', date: '24.02', time: '16:00–17:00', place: 'Москва, р. Сокол' },
];
let activePin = null;

function closeMeetingCard(restoreFocus = false) {
  if (!activePin) return;
  activePin.setAttribute('aria-expanded', 'false');
  card.hidden = true;
  if (restoreFocus) activePin.focus({ preventScroll: true });
  activePin = null;
}

function positionMeetingCard() {
  if (!activePin || !desktop.matches) return;
  const rightOfPin = activePin.offsetLeft + activePin.offsetWidth * .66;
  const leftOfPin = activePin.offsetLeft - card.offsetWidth - activePin.offsetWidth * .66;
  const position = rightOfPin + card.offsetWidth <= map.offsetWidth ? rightOfPin : leftOfPin;
  card.style.setProperty('--card-x', `${Math.max(4, position)}px`);
  const bounds = map.getBoundingClientRect();
  const scale = bounds.width / map.offsetWidth;
  const minY = Math.max(0, (12 - bounds.top) / scale);
  const maxY = (window.innerHeight - 12 - bounds.top) / scale - card.offsetHeight;
  const pin = activePin.getBoundingClientRect();
  const preferredY = (pin.bottom - bounds.top) / scale - card.offsetHeight * .3;
  const y = Math.max(minY, Math.min(preferredY, maxY, map.offsetHeight - card.offsetHeight));
  card.style.setProperty('--card-y', `${y}px`);
}

pins.forEach((pin, index) => {
  pin.addEventListener('click', () => {
    const wasOpen = activePin === pin;
    closeMeetingCard();
    if (wasOpen) return;

    activePin = pin;
    const example = examples[index];
    card.querySelector('h3').textContent = example.title;
    card.querySelector('.meeting-card__age').textContent = example.age ?? '';
    card.querySelector('.meeting-card__portrait').hidden = !example.age;
    card.querySelector('.meeting-card__invitation').textContent = example.invitation;
    card.querySelector('.meeting-card__time span').textContent = example.date;
    card.querySelector('.meeting-card__time small').textContent = example.time;
    card.querySelector('.meeting-card__place').textContent = example.place;
    pin.setAttribute('aria-expanded', 'true');
    card.hidden = false;
    positionMeetingCard();
    closeCardButton.focus({ preventScroll: true });
  });
});

closeCardButton.addEventListener('click', () => closeMeetingCard(true));
document.addEventListener('click', (event) => {
  if (!map.contains(event.target)) closeMeetingCard();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeMeetingCard(true);
});

let previousMapProgress;

function updateMeeting(viewportHeight) {
  const offset = meeting.getBoundingClientRect().top;
  // Let the entire cream composition reach the viewport before enlarging the map.
  const lead = desktop.matches ? 24 : 0;
  const progress = desktop.matches
    ? clamp((-offset - lead) / (viewportHeight * .33))
    : clamp((meetingPinnedTop - meetingTrack.getBoundingClientRect().top)
      / Math.max(1, meetingTrack.offsetHeight - meeting.offsetHeight));
  if (progress !== previousMapProgress) {
    previousMapProgress = progress;
    meeting.style.setProperty('--map-state', progress * progress * (3 - 2 * progress));
  }
  positionMeetingCard();
}

const rows = Array.from(document.querySelectorAll('.benefit'));
const rowProgress = new WeakMap();

const benefitPointer = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
let floatingBenefit;
const returningBenefits = new Map();

function returnBenefit() {
  if (!floatingBenefit) return;
  const { photo, preview } = floatingBenefit;
  floatingBenefit = undefined;
  const home = photo.getBoundingClientRect();
  preview.classList.remove('benefit-preview--tracking');
  preview.classList.add('benefit-preview--returning');
  preview.style.transform = `translate3d(${home.left}px, ${home.top}px, 0)`;
  const timer = window.setTimeout(() => {
    preview.remove();
    photo.classList.remove('benefit__photo--floating');
    returningBenefits.delete(photo);
  }, 580);
  returningBenefits.set(photo, { preview, timer });
}

function followBenefit(event, photo) {
  if (!benefitPointer.matches || event.pointerType !== 'mouse') return;
  if (floatingBenefit?.photo !== photo) {
    returnBenefit();
    if (!photo.complete || !photo.naturalWidth) return;
    const home = photo.getBoundingClientRect();
    const returning = returningBenefits.get(photo);
    const preview = returning?.preview ?? new Image();
    if (returning) {
      clearTimeout(returning.timer);
      returningBenefits.delete(photo);
    } else {
      preview.src = photo.currentSrc;
      preview.alt = '';
      preview.className = 'benefit-preview';
      preview.style.opacity = '0';
      preview.style.width = `${home.width}px`;
      preview.style.height = `${home.height}px`;
      preview.style.transform = `translate3d(${home.left}px, ${home.top}px, 0)`;
      document.body.append(preview);
      preview.getBoundingClientRect();
    }
    preview.classList.remove('benefit-preview--returning');
    preview.style.opacity = '1';
    photo.classList.add('benefit__photo--floating');
    floatingBenefit = { photo, preview, width: home.width, height: home.height, pickedUpAt: event.timeStamp };
  }
  const { preview, width, height, pickedUpAt } = floatingBenefit;
  preview.classList.toggle('benefit-preview--tracking', event.timeStamp - pickedUpAt > 175);
  const scale = Math.min(1.95, (innerWidth - 24) / width, (innerHeight - 24) / height);
  const x = Math.max(12, Math.min(event.clientX - width * scale * .72, innerWidth - width * scale - 12));
  const y = Math.max(12, Math.min(event.clientY - height * scale * .5, innerHeight - height * scale - 12));
  preview.style.transform = `translate3d(${x}px, ${y}px, 0) perspective(900px) rotateY(-12deg) rotateZ(-6deg) scale(${scale})`;
}

for (const row of rows) {
  const photo = row.querySelector('img');
  photo.addEventListener('pointerenter', event => followBenefit(event, photo));
  row.addEventListener('pointermove', event => {
    if (floatingBenefit?.photo === photo) followBenefit(event, photo);
  });
  row.addEventListener('pointerleave', () => {
    if (floatingBenefit?.photo === photo) returnBenefit();
  });
}
benefitPointer.addEventListener('change', returnBenefit);

function updateBenefits(viewportHeight) {
  // Read every row position before changing styles to avoid repeated layout work.
  const positions = rows.map(row => row.getBoundingClientRect());
  for (const [index, row] of rows.entries()) {
    const { top, bottom } = positions[index];
    const start = 1 - clamp((viewportHeight - top) / (viewportHeight * .32));
    const end = 1 - clamp(bottom / (viewportHeight * .3));
    const offset = start - end;
    if (offset === rowProgress.get(row)) continue;

    rowProgress.set(row, offset);
    row.style.setProperty('--row-offset', offset);
    row.style.setProperty('--row-reveal', 1 - Math.max(start, end));
  }
}

const phoneAnimation = createBesedkaPhoneAnimation(document.querySelector('.app__phone'));

// Start image requests before the visitor reaches a scroll-driven animation.
const imagePreloadObserver = new IntersectionObserver((entries, observer) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    for (const image of entry.target.querySelectorAll('img[loading="lazy"]')) image.loading = 'eager';
    observer.unobserve(entry.target);
  }
}, { rootMargin: '900px 0px' });
for (const section of document.querySelectorAll('.interests-track, .meeting-track, .benefits-motion, .launch')) {
  imagePreloadObserver.observe(section);
}

const texts = document.querySelectorAll([
  '.hero__header .brand', '.hero__socials a', '.hero__title', '.hero__intro', '.hero__next', '.hero__action',
  '.interests__title', '.interests__copy p', '.interest figcaption',
  '.meeting__title', '.meeting__copy p', '.meeting__pace span',
  '.benefits__title', '.benefit__copy h3', '.benefit__copy p',
  '.app__date span', '.app__find span', '.app__date-copy', '.app__find-copy',
  '.app__download', '.social__title', '.social__button', '.launch__title', '.launch__copy p',
  '.launch__form input', '.launch__submit',
  '.faq__title', '.faq__items summary', '.faq__items p',
  '.site-footer__group h2', '.site-footer a', '.site-footer__bottom > span',
  '.cookie-consent h2', '.cookie-consent p', '.cookie-consent button', '.cookie-settings',
].join(', '));
const appTitle = document.querySelector('.app__title');
const photoHover = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');

function enableTitlePhotos(title) {
  const section = title.closest('.app');
  const heroPhotos = Array.from(document.querySelectorAll('.hero__photo'));
  const meetingPhotos = Array.from(document.querySelectorAll('.benefit__grid img'));
  const sourceCount = Math.max(heroPhotos.length, meetingPhotos.length);
  const photos = Array.from({ length: sourceCount }, (_, index) => [meetingPhotos[index], heroPhotos[index]])
    .flat()
    .filter(Boolean);
  if (!photos.length) return;

  const layer = document.createElement('div');
  layer.className = 'app__photo-hover';
  layer.setAttribute('aria-hidden', 'true');
  section.append(layer);
  let nextPhoto = 0;
  let previousPointer = null;
  const visible = [];

  function dismiss(photo) {
    photo.classList.remove('app__hover-photo--visible');
    window.setTimeout(() => photo.remove(), 370);
  }

  function clear() {
    previousPointer = null;
    visible.splice(0).forEach(dismiss);
  }

  function place(event, offsetX, offsetY, angle, delay = 0) {
    const source = photos[nextPhoto];
    nextPhoto = (nextPhoto + 1) % photos.length;
    const bounds = layer.getBoundingClientRect();
    const heading = title.getBoundingClientRect();
    const inset = Math.min(80, bounds.width * .09);
    const x = Math.max(inset, Math.min(bounds.width - inset, event.clientX - bounds.left + offsetX));
    const top = heading.top - bounds.top + inset;
    const bottom = heading.bottom - bounds.top - inset;
    const y = Math.max(top, Math.min(bottom, event.clientY - bounds.top + offsetY));
    const photo = document.createElement('img');
    photo.className = 'app__hover-photo';
    photo.alt = '';
    photo.src = source.currentSrc || source.src;
    photo.style.left = `${x}px`;
    photo.style.top = `${y}px`;
    photo.style.setProperty('--tilt', `${angle}deg`);
    photo.style.setProperty('--photo-delay', `${delay}ms`);
    photo.classList.toggle('app__hover-photo--portrait', Number(source.getAttribute('height')) > Number(source.getAttribute('width')));
    visible.push(photo);
    layer.append(photo);
    if (visible.length > 5) dismiss(visible.shift());

    photo.decode().then(() => {
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (visible.includes(photo)) photo.classList.add('app__hover-photo--visible');
      }));
    }).catch(() => photo.remove());
  }

  function follow(event) {
    if (!photoHover.matches || event.pointerType !== 'mouse') return;
    if (event.target.parentElement !== title) {
      clear();
      return;
    }

    if (!previousPointer) {
      place(event, -132, 45, -9);
      place(event, 9, -35, 7, 45);
      place(event, 140, 50, -5, 90);
    } else {
      const dx = event.clientX - previousPointer.x;
      const dy = event.clientY - previousPointer.y;
      if (Math.hypot(dx, dy) < 105) return;
      place(event, dx < 0 ? 44 : -44, nextPhoto % 2 ? -28 : 42, nextPhoto % 2 ? 8 : -8);
    }

    previousPointer = { x: event.clientX, y: event.clientY };
  }

  title.addEventListener('pointerover', follow);
  title.addEventListener('pointermove', follow);
  title.addEventListener('pointerleave', clear);
  photoHover.addEventListener('change', clear);
}

enableTitlePhotos(appTitle);
const textObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    const text = entry.target;
    if (!desktop.matches && text.closest('.interests')) {
      if (entry.isIntersecting) text.classList.add('text-reveal--visible');
      continue;
    }
    text.classList.toggle('text-reveal--visible', entry.isIntersecting);
  }
}, { threshold: .12 });

for (const text of texts) {
  text.classList.add('text-reveal');
  textObserver.observe(text);
}
for (const line of appTitle.children) line.classList.add('app-line-reveal');
const appTitleObserver = new IntersectionObserver(([entry]) => {
  for (const line of appTitle.children) line.classList.toggle('text-reveal--visible', entry.isIntersecting);
}, { threshold: .2 });
appTitleObserver.observe(appTitle);

const benefitsHeader = document.querySelector('.benefits__header');
const skySections = [meeting, benefitsHeader, ...document.querySelectorAll('.app__demo, .launch')];
const skyProgress = new WeakMap();

function updateSkySections(viewportHeight) {
  const bounds = skySections.map(section => section.getBoundingClientRect());
  for (const [index, section] of skySections.entries()) {
    const { top, bottom, height } = bounds[index];
    const start = section === meeting ? (desktop.matches ? -24 : 0) : viewportHeight * .96;
    const scrollEntry = clamp((start - top) / (viewportHeight * .55));
    const enter = section === meeting && !desktop.matches
      ? Math.max(scrollEntry, previousMapProgress ?? 0)
      : scrollEntry;
    const remaining = clamp((bottom - viewportHeight * .06) / (viewportHeight * .49));
    const progress = section === benefitsHeader
      ? clamp(1 + top / Math.max(1, height * .9))
      : Math.min(enter, remaining);
    if (skyProgress.get(section) === progress) continue;
    skyProgress.set(section, progress);
    section.style.setProperty('--sky-progress', progress * progress * (3 - 2 * progress));
  }
}

let scrollUpdate = 0;
function scheduleScrollUpdate() {
  if (scrollUpdate) return;
  scrollUpdate = requestAnimationFrame(() => {
    scrollUpdate = 0;
    if (reduceMotion.matches) return;
    const viewportHeight = window.innerHeight;
    updateHero();
    updateInterests();
    updateMeeting(viewportHeight);
    updateSkySections(viewportHeight);
    updateBenefits(viewportHeight);
    phoneAnimation.update(viewportHeight);
  });
}

function configureMotion() {
  const enabled = !reduceMotion.matches;
  if (!enabled || desktop.matches) {
    for (const illustration of illustrations) illustration.style.removeProperty('transform');
  }
  prepareInterests();
  meeting.classList.toggle('meeting--motion', enabled);
  meetingTrack.classList.toggle('meeting-track--motion', enabled);
  for (const row of rows) row.classList.toggle('benefit--motion', enabled);
  if (!enabled) {
    meeting.style.removeProperty('--map-state');
    previousMapProgress = undefined;
    for (const section of skySections) {
      section.style.removeProperty('--sky-progress');
      skyProgress.delete(section);
    }
  }
  phoneAnimation.setEnabled(enabled);
  positionMeetingCard();
  scheduleScrollUpdate();
}

window.addEventListener('scroll', scheduleScrollUpdate, { passive: true });
let lastLayoutWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (desktop.matches || window.innerWidth !== lastLayoutWidth) {
    lastLayoutWidth = window.innerWidth;
    configureMotion();
  } else {
    scheduleScrollUpdate();
  }
});
reduceMotion.addEventListener('change', configureMotion);
document.fonts.ready.then(configureMotion);
configureMotion();
