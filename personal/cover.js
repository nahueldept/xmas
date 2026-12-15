(() => {
  const cover = document.querySelector(".postcard-cover");
  const stage = cover.querySelector(".postcard-cover__stage");
  const trigger = cover.querySelector(".postcard-cover__open");
  const instructions = cover.querySelector("#postcard-instructions");
  const envelope = cover.querySelector(".envelope");
  const front = envelope.querySelector(".envelope__front");
  const flap = front.querySelector(".envelope__flap");
  const seal = front.querySelector(".envelope__seal");
  const pocket = envelope.querySelector(".envelope__pocket");
  const card = cover.querySelector(".postcard-cover__card");
  const picture = document.querySelector(".picture");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const paper = window.createEnvelopePaper?.(envelope, front.querySelector(".envelope__paper"));

  let drag = null;
  let flapOpening = false;
  let flapOpen = false;
  let playing = false;
  let progress = 0;
  let shift = 0;
  let pitch = 0;
  let yaw = 180;
  let rotationFrame = 0;
  let rotationTime = 0;
  let targetPitch = pitch;
  let targetYaw = yaw;
  let paperFrame = 0;
  let lift = 0;
  let lateral = 0;

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const wait = (milliseconds) => new Promise(resolve => setTimeout(resolve, milliseconds));

  function turn(x, y) {
    pitch = x;
    yaw = y;
    envelope.style.setProperty("--tilt-x", `${pitch}deg`);
    envelope.style.setProperty("--tilt-y", `${yaw}deg`);
  }

  function stopRotation() {
    cancelAnimationFrame(rotationFrame);
    rotationFrame = 0;
    rotationTime = 0;
    envelope.classList.remove("is-turning");
  }

  function rotateFrame(now) {
    const amount = 1 - Math.exp(-(rotationTime ? now - rotationTime : 16) / 49);
    rotationTime = now;
    if (Math.hypot(targetPitch - pitch, targetYaw - yaw) < .1) {
      turn(targetPitch, targetYaw);
      stopRotation();
      return;
    }
    turn(pitch + (targetPitch - pitch) * amount, yaw + (targetYaw - yaw) * amount);
    rotationFrame = requestAnimationFrame(rotateFrame);
  }

  function aim(x, y) {
    targetPitch = x;
    targetYaw = y;
    if (!rotationFrame) {
      envelope.classList.add("is-turning");
      rotationFrame = requestAnimationFrame(rotateFrame);
    }
  }

  function extraction() {
    const mouth = stage.getBoundingClientRect().top + envelope.offsetTop;
    const clearance = card.offsetTop + card.offsetHeight + 10;
    const rise = clamp(mouth + card.offsetTop - 18, 1, clearance * .87);
    return { rise, sink: clearance - rise };
  }

  function pullTo(value, { rise, sink } = extraction(), sideways = 0) {
    progress = clamp(value, 0, 1);
    shift = sideways;
    envelope.style.setProperty("--pull", `${progress * rise}px`);
    envelope.style.setProperty("--sink", `${progress * sink}px`);
    envelope.style.setProperty("--shift", `${shift}px`);
  }

  async function unseal(event) {
    if (flapOpening || flapOpen) return;
    flapOpening = true;
    trigger.disabled = true;
    seal.disabled = true;
    trigger.textContent = "Opening…";
    stopRotation();

    const frontPitch = Math.round(pitch / 360) * 360;
    const frontYaw = Math.round(yaw / 360) * 360;
    if (pitch !== frontPitch || yaw !== frontYaw) {
      turn(frontPitch, frontYaw);
      if (!reduced.matches) await wait(340);
    }

    envelope.classList.add("is-open");
    if (!reduced.matches) await wait(450);
    await revealCard(event.detail === 0);
  }

  async function revealCard(focusCard) {
    if (!reduced.matches) envelope.classList.add("is-peeking");
    pullTo(.14);
    if (!reduced.matches) await wait(200);
    envelope.classList.remove("is-peeking");

    flapOpen = true;
    flapOpening = false;
    stage.classList.add("is-ready");
    trigger.hidden = true;
    instructions.hidden = false;
    card.disabled = false;
    if (focusCard) card.focus({ preventScroll: true });
  }

  function drawPaper() {
    paperFrame = 0;
    paper.draw(lift, lateral);
  }

  function followSeal(event) {
    const upward = drag.y - event.clientY;
    if (!drag.bending && upward < 4) return;
    if (!drag.bending) {
      drag.bending = true;
      envelope.classList.add("is-bending");
      stage.classList.add("is-dragging");
    }

    lift = clamp(upward / drag.liftDistance, 0, 1);
    lateral = clamp((event.clientX - drag.x) / drag.horizontalScale, -envelope.offsetWidth * .14, envelope.offsetWidth * .14);
    if (!paperFrame) paperFrame = requestAnimationFrame(drawPaper);
  }

  function settlePaper(goal) {
    cancelAnimationFrame(paperFrame);
    paperFrame = 0;
    const initialLift = lift;
    const initialSide = lateral;
    const start = performance.now();
    const duration = goal ? 230 + (1 - initialLift) * 170 : 260;
    return new Promise(resolve => {
      function step(now) {
        const time = clamp((now - start) / duration, 0, 1);
        const eased = 1 - (1 - time) ** 3;
        lift = initialLift + (goal - initialLift) * eased;
        lateral = initialSide * (1 - eased);
        paper.draw(lift, lateral);
        if (time < 1) requestAnimationFrame(step);
        else resolve();
      }
      requestAnimationFrame(step);
    });
  }

  async function releaseSeal(event, bending) {
    if (!bending) {
      if (event.type === "pointerup") unseal({ detail: 1 });
      return;
    }

    const open = event.type === "pointerup" && lift >= .23;
    flapOpening = true;
    trigger.disabled = true;
    seal.disabled = true;
    await settlePaper(open ? 1 : 0);

    if (open) {
      envelope.classList.add("is-open");
      flap.getBoundingClientRect();
      envelope.classList.remove("is-bending");
      await revealCard(false);
    } else {
      envelope.classList.remove("is-bending");
      flapOpening = false;
      trigger.disabled = false;
      seal.disabled = false;
    }
  }

  function finishOpening() {
    cover.hidden = true;
    picture.classList.remove("is-staged", "is-opening");
    picture.classList.add("is-opened");
    picture.inert = false;
    picture.querySelector("[data-play]").focus({ preventScroll: true });
  }

  async function move(element, from, to, duration) {
    Object.assign(element.style, to);
    if (!element.animate) return;
    const animation = element.animate([from, to], {
      duration, easing: "cubic-bezier(.22, .72, .24, 1)",
    });
    await Promise.race([animation.finished.catch(() => {}), wait(duration + 80)]);
    animation.cancel();
  }

  async function openPostcard() {
    if (playing) return;
    playing = true;
    cover.inert = true;
    cover.classList.add("is-pulling");
    picture.classList.add("is-staged", "is-opening");
    picture.hidden = false;
    picture.inert = true;
    picture.dispatchEvent(new Event("postcard-open"));

    if (reduced.matches) {
      finishOpening();
      return;
    }

    if (progress < 1 || shift) {
      envelope.classList.add("is-settling");
      pullTo(1);
      await wait(430);
    }
    const origin = card.getBoundingClientRect();
    const frame = cover.getBoundingClientRect();
    const initial = {
      left: `${origin.left - frame.left}px`, top: `${origin.top - frame.top}px`,
      width: `${origin.width}px`, height: `${origin.height}px`,
    };
    const centered = {
      ...initial,
      left: `${(frame.width - origin.width) / 2}px`,
      top: `${(frame.height - origin.height) / 2}px`,
    };

    card.classList.add("postcard-cover__zoom");
    Object.assign(card.style, initial);
    cover.append(card);
    stage.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 290, fill: "forwards" });
    await move(card, initial, centered, 310);
    await wait(120);
    const filling = { ...centered, borderWidth: getComputedStyle(card).borderWidth, borderRadius: "5px" };
    await move(card, filling, {
      left: "0px", top: "0px", width: `${frame.width}px`, height: `${frame.height}px`,
      borderWidth: "0px", borderRadius: "0px",
    }, 750);

    picture.classList.remove("is-staged");
    await move(cover, { opacity: "1" }, { opacity: "0" }, 205);
    finishOpening();
  }

  function restoreCard() {
    front.insertBefore(card, pocket);
    card.classList.remove("postcard-cover__zoom");
    card.removeAttribute("style");
    card.disabled = true;
  }

  function readyEnvelope() {
    cover.inert = false;
    cover.classList.remove("is-pulling");
    envelope.classList.remove("is-open", "is-settling");
    stage.classList.remove("is-ready");
    instructions.hidden = true;
    trigger.textContent = "Open postcard";
    trigger.hidden = false;
    trigger.disabled = false;
    seal.disabled = false;
    flapOpen = false;
    playing = false;
    trigger.focus({ preventScroll: true });
  }

  async function returnPostcard() {
    if (!playing || !cover.hidden) return;
    const sky = picture.querySelector(".outro__nightscape");
    const portrait = picture.querySelector(".outro__mark .portrait").cloneNode();
    const returning = document.createElement("div");
    returning.className = "postcard-cover__card postcard-cover__zoom postcard-cover__return";
    returning.setAttribute("aria-hidden", "true");
    if (!reduced.matches && sky.width && sky.height) {
      const still = document.createElement("canvas");
      still.width = sky.width;
      still.height = sky.height;
      still.getContext("2d").drawImage(sky, 0, 0);
      returning.append(still, portrait);
    }

    restoreCard();
    stage.getAnimations?.().forEach(animation => animation.cancel());
    cover.style.removeProperty("opacity");
    cover.hidden = false;
    picture.hidden = true;
    picture.classList.remove("is-opened");
    picture.dispatchEvent(new Event("postcard-reset"));

    if (reduced.matches) {
      pullTo(0);
      turn(0, 180);
      readyEnvelope();
      return;
    }

    const frame = cover.getBoundingClientRect();
    const height = frame.height;
    const width = frame.width;
    const full = { left: "0px", top: "0px", width: `${width}px`, height: `${height}px`, borderWidth: "0px", borderRadius: "0px" };
    const photoWidth = card.offsetWidth;
    const photoHeight = card.offsetHeight;
    const centered = {
      left: `${(width - photoWidth) / 2}px`, top: `${(height - photoHeight) / 2}px`,
      width: `${photoWidth}px`, height: `${photoHeight}px`,
      borderWidth: getComputedStyle(card).borderWidth, borderRadius: "5px",
    };

    card.style.visibility = "hidden";
    cover.append(returning);
    await move(returning, full, centered, 720);
    await wait(100);

    const entry = card.getBoundingClientRect();
    await move(returning, centered, {
      ...centered,
      left: `${entry.left - frame.left}px`, top: `${entry.top - frame.top}px`,
    }, 350);

    returning.classList.remove("postcard-cover__zoom");
    returning.removeAttribute("style");
    front.insertBefore(returning, pocket);
    returning.getBoundingClientRect();
    envelope.classList.add("is-settling");
    pullTo(0);
    await wait(440);

    returning.remove();
    card.style.removeProperty("visibility");
    envelope.classList.remove("is-settling", "is-open");
    await wait(450);
    turn(pitch, yaw + 180);
    await wait(345);
    readyEnvelope();
  }

  function finishDrag(event) {
    if (drag?.id !== event.pointerId) return;
    const { sealGrip, bending } = drag;
    const pulled = drag.travel && drag.y - event.clientY >= Math.min(14, drag.travel.rise * .2);
    drag = null;
    stage.classList.remove("is-dragging");
    envelope.classList.remove("is-dragging");
    if (sealGrip) {
      releaseSeal(event, bending);
    } else if (event.type === "pointerup" && pulled) {
      openPostcard();
    } else {
      cover.classList.remove("is-pulling");
    }
  }

  stage.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag || flapOpening || playing || (reduced.matches && !flapOpen)) return;
    if (seal.contains(event.target)) {
      if (!paper) return;
      event.preventDefault();
      stopRotation();
      const bounds = front.getBoundingClientRect();
      drag = {
        id: event.pointerId, x: event.clientX, y: event.clientY, sealGrip: true,
        liftDistance: Math.max(50, bounds.height * 1.22),
        horizontalScale: Math.max(.4, bounds.width / envelope.offsetWidth),
      };
      stage.setPointerCapture(event.pointerId);
      return;
    }
    if (flapOpen && !card.contains(event.target)) return;
    if (flapOpen) event.preventDefault();
    else stopRotation();

    drag = {
      id: event.pointerId, x: event.clientX, y: event.clientY, pitch, yaw,
      progress, shift, travel: flapOpen ? extraction() : null,
    };
    stage.classList.add("is-dragging");
    envelope.classList.add("is-dragging");
    stage.setPointerCapture(event.pointerId);
  });

  stage.addEventListener("pointermove", (event) => {
    if (drag?.id !== event.pointerId) return;
    if (drag.sealGrip) {
      followSeal(event);
      return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (drag.travel) {
      cover.classList.add("is-pulling");
      pullTo(Math.max(.14, drag.progress - dy / drag.travel.rise), drag.travel, clamp(drag.shift + dx, -50, 50));
    } else {
      aim(drag.pitch - dy * .80, drag.yaw + dx * .95);
    }
  });

  stage.addEventListener("pointerup", finishDrag);
  stage.addEventListener("lostpointercapture", finishDrag);
  trigger.addEventListener("click", unseal);
  seal.addEventListener("click", unseal);
  card.addEventListener("click", (event) => {
    if (event.detail === 0 && flapOpen) openPostcard();
  });
  picture.addEventListener("postcard-finished", returnPostcard);
  window.addEventListener("resize", () => {
    if (flapOpen && !playing && !drag) pullTo(progress);
  });
})();
