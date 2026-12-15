window.createSkyOutro = (outro, coastSource) => {
  const canvas = outro.querySelector(".outro__nightscape");
  const ctx = canvas.getContext("2d");
  const coast = new Image();
  const logoAt = 5.35;
  const actionsAt = 7.15;
  const settledAt = 18.65;
  let requestedTime = 0;
  let previousTime = -1;
  let seed = 121426;

  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  const stars = Array.from({ length: 225 }, () => ({
    x: .014 + random() * .972,
    y: .012 + random() ** 1.16 * .978,
    radius: .38 + random() ** 4 * 1.16,
    glow: .23 + random() * .73,
    appear: .54 + random() * 2.71,
    phase: random() * Math.PI * 2,
  }));

  const meteors = [
    { at: 3.78, x: .79, y: .69, dx: -.18, dy: .17, flight: .34, light: .78, width: .86 },
    { at: 5.62, x: .15, y: .55, dx: .21, dy: .17, flight: .42, light: .84, width: .92 },
    { at: 7.92, x: .86, y: .33, dx: -.24, dy: .15, flight: .40, light: 1, width: 1.07 },
    { at: 9.56, x: .22, y: .39, dx: .15, dy: .21, flight: .31, light: .80, width: .9 },
    { at: 11.4, x: .76, y: .12, dx: -.21, dy: .18, flight: .37, light: .96, width: 1.02 },
    { at: 13.16, x: .82, y: .18, dx: -.19, dy: .14, flight: .36, light: 1, width: 1.06 },
    { at: 15.07, x: .16, y: .25, dx: .21, dy: .20, flight: .34, light: .84, width: .90 },
    { at: 17.68, x: .75, y: .30, dx: -.24, dy: .16, flight: .43, light: .97, width: 1.04 },
  ];

  function clamp(value) {
    return Math.max(0, Math.min(1, value));
  }

  function smooth(value) {
    const p = clamp(value);
    return p * p * (3 - 2 * p);
  }

  function drawCoast(time, width, height) {
    const backdrop = ctx.createLinearGradient(0, 0, 0, height);
    backdrop.addColorStop(0, "#050b1a");
    backdrop.addColorStop(.58, "#111f35");
    backdrop.addColorStop(1, "#070e1b");
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, width, height);

    if (!coast.naturalWidth) return { top: 0, height };

    const sourceWidth = coast.naturalWidth;
    const sourceHeight = coast.naturalHeight;
    const scale = Math.max(width / sourceWidth, height / sourceHeight);
    const left = (sourceWidth - width / scale) * .64;
    const frameHeight = height / scale;
    const top = Math.max(0, Math.min(sourceHeight - frameHeight, sourceHeight * .576 - frameHeight * .48));
    const ridge = sourceHeight * .493 * scale;
    const initialPhotoY = -top * scale;
    // Tilt until the highest ridge passes below the bottom of the picture.
    const travel = Math.max(0, height * 1.065 - ridge - initialPhotoY);
    const rise = travel * smooth((time - 1.45) / 10.65);
    const skyTop = rise - travel;
    const photoY = initialPhotoY + rise;
    const skyBottom = ridge + photoY;

    ctx.globalAlpha = smooth(time / 2.18);
    ctx.drawImage(coast, -left * scale, photoY, sourceWidth * scale, sourceHeight * scale);
    if (skyBottom > 0) {
      const shade = ctx.createLinearGradient(0, photoY, 0, skyBottom);
      shade.addColorStop(0, "#0b1426");
      shade.addColorStop(.58, "#09152982");
      shade.addColorStop(1, "#09152900");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, width, skyBottom);
    }

    if (photoY > 0) {
      const highSky = ctx.createLinearGradient(0, skyTop, 0, photoY);
      highSky.addColorStop(0, "#040916");
      highSky.addColorStop(1, "#0b1426");
      ctx.fillStyle = highSky;
      ctx.fillRect(0, 0, width, photoY);
    }
    ctx.globalAlpha = 1;

    return { top: skyTop, height: Math.max(0, skyBottom - skyTop) };
  }

  function drawStars(time, width, sky) {
    for (const star of stars) {
      const y = sky.top + star.y * sky.height;
      const light = star.glow * smooth((time - star.appear) / 1.25)
        * (.88 + .12 * Math.sin(star.phase + time * 1.27));
      if (y < -5 || light < .02) continue;
      const x = star.x * width;
      if (star.radius > 1.10) {
        const extent = star.radius * 4.1;
        const aura = ctx.createRadialGradient(x, y, 0, x, y, extent);
        aura.addColorStop(0, `rgba(182, 209, 250, ${light * .35})`);
        aura.addColorStop(1, "transparent");
        ctx.fillStyle = aura;
        ctx.fillRect(x - extent, y - extent, extent * 2, extent * 2);
      }
      ctx.fillStyle = `rgba(230, 238, 251, ${light})`;
      ctx.beginPath();
      ctx.arc(x, y, star.radius, 0, 2 * Math.PI);
      ctx.fill();
    }
  }

  function drawMeteor(meteor, age, width, sky) {
    const wake = .12;
    if (age <= 0 || age > meteor.flight + wake) return;

    const progress = clamp(age / meteor.flight);
    const trail = clamp((age - wake) / meteor.flight);
    const x = (meteor.x + meteor.dx * progress) * width;
    const y = sky.top + (meteor.y + meteor.dy * progress) * sky.height;
    const tx = (meteor.x + meteor.dx * trail) * width;
    const ty = sky.top + (meteor.y + meteor.dy * trail) * sky.height;
    if (Math.hypot(x - tx, y - ty) < .8) return;
    const light = meteor.light * smooth(age / .065)
      * (1 - smooth((age - meteor.flight * .76) / (meteor.flight * .24 + wake)));

    const trailLight = ctx.createLinearGradient(tx, ty, x, y);
    trailLight.addColorStop(0, "transparent");
    trailLight.addColorStop(.47, `rgba(193, 209, 229, ${light * .35})`);
    trailLight.addColorStop(.85, `rgba(225, 233, 245, ${light * .78})`);
    trailLight.addColorStop(1, `rgba(255, 250, 238, ${light})`);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(x, y);
    ctx.strokeStyle = trailLight;
    ctx.lineWidth = meteor.width;
    ctx.stroke();
  }

  function draw(seconds) {
    requestedTime = seconds;
    const time = Math.min(settledAt, Math.max(0, seconds));
    if (!ctx || !canvas.clientWidth || !canvas.clientHeight) return;

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pixelsWide = Math.round(width * dpr);
    const pixelsHigh = Math.round(height * dpr);
    const resized = canvas.width !== pixelsWide || canvas.height !== pixelsHigh;
    if (!resized && time === previousTime) return;

    if (resized) {
      canvas.width = pixelsWide;
      canvas.height = pixelsHigh;
    }
    previousTime = time;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sky = drawCoast(time, width, height);
    drawStars(time, width, sky);
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";

    for (const meteor of meteors) drawMeteor(meteor, time - meteor.at, width, sky);

    ctx.globalCompositeOperation = "source-over";
  }

  coast.addEventListener("load", () => { previousTime = -1; draw(requestedTime); });
  coast.src = coastSource;

  return { draw, logoAt, actionsAt, settledAt };
};
