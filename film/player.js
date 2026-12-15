(() => {
  const { duration, scenes, chimes, secondsPerChime } = window.LanzarotePostcard;
  const chimeInterval = chimes[1] - chimes[0];
  const picture = document.querySelector(".picture");
  const { stills = "stills/", greetingImage, greetingFocus, greetingCopy, fireworksMask } = picture.dataset;
  const persistentTimeline = picture.hasAttribute("data-persistent-timeline");
  const playOnSeek = persistentTimeline || picture.hasAttribute("data-play-on-seek");
  const returnToCover = picture.hasAttribute("data-return-to-cover");
  const art = picture.querySelector(".picture__art");
  const audio = picture.querySelector("audio");
  const controls = picture.querySelector(".player");
  const play = controls.querySelector("[data-play]");
  const skip = controls.querySelector("[data-skip]");
  const scrubber = controls.querySelector(".position__scrubber");
  const slider = scrubber.querySelector("input");
  const elapsed = controls.querySelector("[data-elapsed]");
  const length = controls.querySelector("[data-duration]");
  const caption = picture.querySelector(".chapter");
  const heading = caption.querySelector("[data-heading]");
  const copy = caption.querySelector("[data-copy]");
  const bells = caption.querySelector("[data-chimes]");
  const count = caption.querySelector("[data-count]");
  const clockFace = bells.querySelector(".midnight-clock");
  const clockReadout = bells.querySelector("[data-midnight-time]");
  const marks = clockFace.querySelector(".clock__marks");
  const tray = bells.querySelector(".grapes__tray");
  const logo = picture.querySelector(".picture__logo");
  const outro = picture.querySelector(".outro");
  const endMark = outro.querySelector(".outro__mark");
  const endActions = outro.querySelector(".outro__actions");
  const replay = outro.querySelector("[data-replay]");
  const close = outro.querySelector("[data-close]");
  const closed = document.querySelector(".closed");
  const reopen = closed?.querySelector("[data-reopen]");
  const notice = picture.querySelector(".ai-notice");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const fireworks = window.createPostcardFireworks(picture.querySelector(".picture__fireworks"), fireworksMask);
  const night = window.createSkyOutro(outro, `${stills}night-coast.webp`);
  const finale = scenes.at(-2);
  const ending = scenes.at(-1);
  const pictures = new Map();

  let shown = art.querySelector("img");
  let activeIndex = -1;
  let motionFrame = 0;
  let scrub = null;
  let outroTailStart = null;
  let returnTimer = 0;
  let silent = false;
  let silentTime = 0;
  let silentStart = 0;
  let silentTimer = 0;
  let lastStrikeCount = -1;
  let lastClockSecond;
  let focusOutro = false;

  const grapes = chimes.map((_, index) => {
    const mark = document.createElement("i");
    mark.style.setProperty("--angle", `${((index + 1) % chimes.length) * 30}deg`);
    marks.append(mark);

    const grape = document.createElement("span");
    grape.className = "grape";
    tray.append(grape);
    return grape;
  });

  pictures.set(shown.dataset.image, shown);
  for (const scene of scenes) {
    if (!scene.image || pictures.has(scene.image)) continue;
    const image = new Image();
    image.className = "still";
    image.alt = "";
    image.decoding = "async";
    image.fetchPriority = "low";
    const focus = scene === finale ? greetingFocus ?? scene.focus : scene.focus;
    image.style.setProperty("--focus", `${focus}%`);
    image.src = scene === finale && greetingImage ? greetingImage : `${stills}${scene.image}.webp`;
    pictures.set(scene.image, image);
  }

  function clock() {
    const time = silent
      ? silentTime + (silentTimer ? (performance.now() - silentStart) / 1000 : 0)
      : audio.currentTime;
    return Math.min(duration, time);
  }

  function playing() {
    return silent ? Boolean(silentTimer) : !audio.paused && !audio.ended;
  }

  function format(seconds) {
    const whole = Math.floor(seconds);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
  }

  function showStill(scene) {
    const image = pictures.get(scene.image);
    if (image === shown) return;

    function replace() {
      if (scenes[activeIndex].image !== scene.image || image === shown || !image.naturalWidth) return;
      const outgoing = shown;
      for (const layer of [...art.children]) {
        if (layer !== outgoing) layer.remove();
      }
      art.append(image);
      shown = image;

      if (reduced.matches) {
        outgoing.remove();
      } else {
        const fade = image.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 520, easing: "ease-out" });
        fade.finished.then(() => {
          if (outgoing !== shown) outgoing.remove();
        }).catch(() => {});
      }
      if (scene === finale) drawEffect(clock());
    }

    image.decode().then(replace).catch(() => {});
  }

  function outroElapsed(time) {
    if (reduced.matches) return night.settledAt;
    if (outroTailStart !== null) {
      return duration - ending.time + (performance.now() - outroTailStart) / 1000;
    }
    return playing() ? time - ending.time : night.settledAt;
  }

  function drawEffect(time) {
    const scene = scenes[activeIndex];
    if (scene === ending) {
      night.draw(outroElapsed(time));
    } else if (scene === finale && shown === pictures.get(finale.image) && !reduced.matches) {
      fireworks.draw(time - finale.time, shown);
    } else {
      fireworks.clear();
    }
  }

  function needsMotion(time) {
    return scenes[activeIndex] === ending ? outroElapsed(time) < night.settledAt : playing();
  }

  function drawProgress(time) {
    scrubber.style.setProperty("--progress", (scrub?.time ?? time) / duration);
  }

  function showPosition(time) {
    const position = scrub?.time ?? time;
    const readout = format(position);
    slider.value = position;
    slider.setAttribute("aria-valuetext", `${readout} of ${format(duration)}`);
    elapsed.textContent = readout;
    drawProgress(position);
  }

  function renderMotion() {
    motionFrame = 0;
    const time = clock();
    const scene = scenes[activeIndex];
    if (scene !== ending) drawProgress(time);
    if (!reduced.matches) {
      if (scene.style === "chimes") updateChimes(time);
      if (scene === finale || scene === ending) drawEffect(time);
    }
    if (needsMotion(time)) {
      motionFrame = requestAnimationFrame(renderMotion);
    }
  }

  function updateChimes(time) {
    const position = (Math.min(time, chimes.at(-1)) - chimes[0]) * secondsPerChime / chimeInterval;
    const second = Math.floor(position);
    clockFace.style.setProperty("--second-angle", `${position * 6}deg`);
    clockFace.style.setProperty("--minute-angle", `${position / 10}deg`);
    clockFace.style.setProperty("--hour-angle", `${position / 120}deg`);
    if (second !== lastClockSecond) {
      lastClockSecond = second;
      const localTime = 86_400 + second;
      const hours = Math.floor(localTime / 3_600) % 24;
      const minutes = Math.floor(localTime / 60) % 60;
      const seconds = localTime % 60;
      const readout = [hours, minutes, seconds].map(value => String(value).padStart(2, "0")).join(":");
      clockReadout.textContent = readout;
      clockReadout.dateTime = readout;
    }

    const strikes = chimes.filter((strike) => time >= strike).length;
    if (strikes === lastStrikeCount) return;
    lastStrikeCount = strikes;

    count.textContent = `${strikes} of 12 chimes`;
    grapes.forEach((grape, index) => {
      grape.classList.toggle("is-counted", index < strikes);
    });
  }

  function update(time = clock()) {
    const index = scenes.findLastIndex((scene) => time >= scene.time);
    const scene = scenes[index];
    const inOutro = scene === ending;
    if (index !== activeIndex) {
      if (scenes[activeIndex] === finale) fireworks.clear();
      activeIndex = index;
      const focused = document.activeElement;
      focusOutro = inOutro && controls.contains(focused) && (!persistentTimeline || focused !== slider);
      outro.hidden = !inOutro;
      controls.hidden = inOutro && !persistentTimeline;
      controls.classList.toggle("player--timeline-only", inOutro && persistentTimeline);
      caption.hidden = inOutro;
      logo.hidden = inOutro;

      if (!inOutro) {
        const emphasized = scene.emphasis;
        if (emphasized) {
          const firstLine = document.createElement("em");
          firstLine.textContent = emphasized;
          heading.replaceChildren(firstLine, scene.heading.slice(emphasized.length));
        } else {
          heading.textContent = scene.heading;
        }
        copy.textContent = scene === finale ? greetingCopy : scene.detail;
        caption.dataset.style = scene.style || "chapter";
        bells.hidden = scene.style !== "chimes";
        showStill(scene);

        if (!reduced.matches && scene.style !== "title") {
          caption.animate([{ opacity: .14 }, { opacity: 1 }], { duration: 450, easing: "ease-out" });
        }
      }
    }

    if (scene.style === "chimes") updateChimes(time);
    const showOutroImmediately = reduced.matches || !playing();
    const outroTime = time - ending.time;
    endMark.hidden = !inOutro || (!showOutroImmediately && outroTime < night.logoAt);
    if (endActions) {
      endActions.hidden = !inOutro || (!showOutroImmediately && outroTime < night.actionsAt);
    }
    if (focusOutro && !(endActions ?? endMark).hidden) {
      focusOutro = false;
      (close ?? replay ?? endMark).focus({ preventScroll: true });
    }

    play.textContent = time >= duration || (!silent && audio.ended) ? "Replay"
      : playing() ? "Pause"
        : time > 0 ? "Resume"
          : silent ? "Start" : "Start with music";
    showPosition(time);
    if (skip === document.activeElement && time >= finale.time) play.focus();
    skip.hidden = time >= finale.time;

    if (needsMotion(time)) {
      if (!motionFrame) motionFrame = requestAnimationFrame(renderMotion);
    } else {
      cancelAnimationFrame(motionFrame);
      motionFrame = 0;
      drawEffect(time);
    }
  }

  function seek(time) {
    window.clearTimeout(returnTimer);
    outroTailStart = null;
    if (silent) {
      silentTime = time;
      silentStart = performance.now();
    } else {
      audio.currentTime = time;
    }
    update(time);
  }

  function pause() {
    window.clearTimeout(returnTimer);
    outroTailStart = null;
    if (silent) {
      silentTime = clock();
      window.clearInterval(silentTimer);
      silentTimer = 0;
    } else {
      audio.pause();
    }
    update();
  }

  function finishPlayback() {
    if (!picture.hidden && !notice?.open) {
      outroTailStart = performance.now();
      if (returnToCover) {
        window.clearTimeout(returnTimer);
        const tail = reduced.matches ? 600 : 1180;
        function returnWhenIdle() {
          if (scrub) {
            returnTimer = window.setTimeout(returnWhenIdle, 200);
          } else if (!picture.hidden && !playing()) {
            picture.dispatchEvent(new Event("postcard-finished"));
          }
        }
        returnTimer = window.setTimeout(returnWhenIdle, tail);
      }
    }
    update();
  }

  function start() {
    if (clock() >= duration) seek(0);
    if (silent) {
      if (silentTimer) return;
      silentStart = performance.now();
      silentTimer = window.setInterval(() => {
        if (clock() < duration) {
          update();
          return;
        }
        silentTime = duration;
        window.clearInterval(silentTimer);
        silentTimer = 0;
        finishPlayback();
      }, 120);
      update();
    } else {
      audio.play().catch(() => update());
    }
  }

  function useSilentClock() {
    if (silent) return;
    silentTime = clock();
    silent = true;
    if (!picture.hidden && !reduced.matches) start();
    update();
  }

  function restart() {
    seek(0);
    play.focus();
    start();
  }

  function seekFromTimeline(time) {
    seek(time);
    if (playOnSeek && time < duration && !playing()) start();
  }

  function previewScrub(event) {
    const { left, width } = slider.getBoundingClientRect();
    if (!width) return;
    const fraction = Math.max(0, Math.min(1, (event.clientX - left) / width));
    scrub.time = fraction * duration;
    showPosition(scrub.time);
  }

  play.addEventListener("click", () => {
    if (playing()) pause();
    else start();
  });
  skip.addEventListener("click", () => seekFromTimeline(finale.time));
  slider.addEventListener("input", () => seekFromTimeline(slider.valueAsNumber));
  if (playOnSeek) {
    slider.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || scrub) return;
      event.preventDefault();
      slider.focus({ preventScroll: true });
      slider.setPointerCapture(event.pointerId);
      scrub = { pointerId: event.pointerId, time: clock() };
      previewScrub(event);
    });
    slider.addEventListener("pointermove", (event) => {
      if (scrub?.pointerId === event.pointerId) previewScrub(event);
    });
    slider.addEventListener("pointerup", (event) => {
      if (scrub?.pointerId !== event.pointerId) return;
      previewScrub(event);
      const time = scrub.time;
      scrub = null;
      seekFromTimeline(time);
    });
    slider.addEventListener("lostpointercapture", (event) => {
      if (scrub?.pointerId !== event.pointerId) return;
      scrub = null;
      showPosition(clock());
    });
  }

  replay?.addEventListener("click", restart);
  outro.querySelector("[data-ai-notice]")?.addEventListener("click", () => {
    pause();
    notice.showModal();
    notice.querySelector(".ai-notice__body").scrollTop = 0;
  });
  close?.addEventListener("click", () => {
    pause();
    picture.hidden = true;
    closed.hidden = false;
    reopen.focus();
  });
  reopen?.addEventListener("click", () => {
    closed.hidden = true;
    picture.hidden = false;
    restart();
  });

  reduced.addEventListener("change", () => update());
  picture.addEventListener("postcard-open", start);
  picture.addEventListener("postcard-reset", () => { pause(); seek(0); });
  window.addEventListener("resize", () => drawEffect(clock()));
  audio.addEventListener("error", useSilentClock);
  audio.addEventListener("ended", () => { if (audio.ended) finishPlayback(); });
  for (const event of ["loadedmetadata", "seeked", "timeupdate", "play", "playing", "pause"]) {
    audio.addEventListener(event, () => update());
  }

  controls.hidden = false;
  slider.max = duration;
  length.textContent = format(duration);
  update();
  if (audio.error) useSilentClock();
  else if (!picture.hidden && !reduced.matches) start();
})();
