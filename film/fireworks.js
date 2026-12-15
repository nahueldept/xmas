window.createPostcardFireworks = (canvas, maskSource) => {
  const painter = canvas.getContext("2d");
  const sky = maskSource ? new Image() : null;
  if (sky) sky.src = maskSource;

  const shells = [
    { time: .92, x: .23, portraitX: .24, y: .16, reach: 211, colour: [255, 173, 79] },
    { time: 1.94, x: .563, portraitX: .261, y: .151, reach: 233, colour: [255, 207, 135] },
    { time: 2.88, x: .811, portraitX: .183, y: .106, reach: 160, colour: [255, 137, 119] },
    { time: 3.92, x: .619, portraitX: .299, y: .139, reach: 192, colour: [251, 218, 164] },
    { time: 4.86, x: .179, portraitX: .221, y: .137, reach: 196, colour: [255, 174, 98] },
    { time: 5.84, x: .72, portraitX: .303, y: .102, reach: 167, colour: [255, 165, 152] },
    { time: 6.56, x: .537, portraitX: .245, y: .123, reach: 230, colour: [255, 208, 122] },
  ];

  let seed = 261224;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  for (const shell of shells) {
    const sparkCount = 176;
    shell.sparks = Array.from({ length: sparkCount }, (_, index) => {
      const depth = 1 - 2 * (index + random()) / sparkCount;
      const direction = index * 2.399963 + random() * .28;
      const travel = shell.reach * Math.sqrt(1 - depth * depth) * (.74 + random() * .37);
      return {
        x: Math.cos(direction) * travel,
        y: Math.sin(direction) * travel,
        end: 1.65 + random() * 1.67,
        glow: .23 + random() * .77,
        fall: 12 + random() * 20,
        drag: 1.42 + random() * .87,
        tail: .15 + random() * .27,
        twinkle: random() * Math.PI * 2,
      };
    });
  }

  function clear() {
    if (!painter) return;
    painter.resetTransform();
    painter.clearRect(0, 0, canvas.width, canvas.height);
  }

  function bloom(x, y, radius, colour, opacity) {
    const [red, green, blue] = colour;
    const glow = painter.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `rgba(${red}, ${green}, ${blue}, ${opacity})`);
    glow.addColorStop(.24, `rgba(${red}, ${green}, ${blue}, ${opacity * .24})`);
    glow.addColorStop(1, "transparent");
    painter.fillStyle = glow;
    painter.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function drawShell(shell, age, x, y, height) {
    if (age < 0) {
      const rise = 1 + age / .72;
      const trail = (1 - rise) ** 1.17 * height * .255;
      const tip = y + trail;
      bloom(x, tip, 11, shell.colour, .35);
      painter.strokeStyle = "rgb(255 191 96 / .63)";
      painter.lineWidth = 2;
      painter.beginPath();
      painter.moveTo(x - 9, tip + 29);
      painter.quadraticCurveTo(x + 2, tip + 17, x, tip);
      painter.stroke();
      painter.fillStyle = "rgb(255 233 187 / .92)";
      painter.fillRect(x - 1.2, tip - 1.2, 2.4, 2.4);
      return;
    }

    if (age < .4) bloom(x, y, shell.reach * (.28 + age * 1.35), shell.colour, .52 * Math.exp(-age * 9));
    if (age > .16) bloom(x + age * 8, y + age * 11, shell.reach * .7, [155, 159, 169], .045 * (1 - age / 3.35));

    const [red, green, blue] = shell.colour;
    for (const spark of shell.sparks) {
      if (age >= spark.end) continue;

      const fade = (1 - age / spark.end) ** 1.2;
      const flicker = .74 + .26 * Math.cos(age * 19 + spark.twinkle);
      const opacity = Math.min(1, Math.min(1, age * 18) * fade * spark.glow * flicker * 1.68);
      if (opacity < .026) continue;

      const tailSpan = spark.tail * (.54 + age * .28);
      for (let part = 0; part < 4; part++) {
        const from = Math.max(0, age - tailSpan * (4 - part) / 4);
        const to = Math.max(0, age - tailSpan * (3 - part) / 4);
        const fromSpread = 1 - Math.exp(-from * spark.drag);
        const toSpread = 1 - Math.exp(-to * spark.drag);
        const toX = x + spark.x * toSpread + to * to * 4;
        const toY = y + spark.y * toSpread + spark.fall * to * to;
        painter.beginPath();
        painter.moveTo(x + spark.x * fromSpread + from * from * 4, y + spark.y * fromSpread + spark.fall * from * from);
        painter.lineTo(toX, toY);
        if (part === 3) {
          painter.strokeStyle = `rgba(${red}, ${green}, ${blue}, ${opacity * .24})`;
          painter.lineWidth = 3.8;
          painter.stroke();
        }
        painter.strokeStyle = `rgba(${red}, ${green}, ${blue}, ${opacity * (.2 + part * .23)})`;
        painter.lineWidth = .67 + part * .19 + spark.glow * .72;
        painter.stroke();
        if (part === 3) {
          painter.fillStyle = `rgba(255, 241, 212, ${opacity * .94})`;
          painter.fillRect(toX - .78, toY - .78, 1.56, 1.56);
        }
      }
    }
  }

  function draw(time, art) {
    if (!painter || !art?.naturalWidth) return;

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const pixelsWide = Math.round(width * density);
    const pixelsHigh = Math.round(height * density);
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
      canvas.width = pixelsWide;
      canvas.height = pixelsHigh;
    }
    clear();

    const sourceWidth = art.naturalWidth;
    const sourceHeight = art.naturalHeight;
    const scale = Math.max(width / sourceWidth, height / sourceHeight);
    const [focusX, focusY] = getComputedStyle(art).objectPosition.split(" ").map(parseFloat);
    const left = (width - sourceWidth * scale) * focusX / 100;
    const top = (height - sourceHeight * scale) * focusY / 100;
    painter.setTransform(scale * density, 0, 0, scale * density, left * density, top * density);
    painter.globalCompositeOperation = "lighter";
    painter.lineCap = "round";

    const portrait = height > width;
    const visibleWidth = width / scale;
    for (const shell of shells) {
      const age = time - shell.time;
      if (age < -.72 || age > 3.35) continue;
      let x = shell.x * sourceWidth;
      if (portrait) {
        x = sky ? shell.portraitX * sourceWidth : -left / scale + visibleWidth * (.1 + .8 * shell.x);
      }
      drawShell(shell, age, x, shell.y * sourceHeight, sourceHeight);
    }

    painter.globalCompositeOperation = "destination-in";
    if (sky?.complete && sky.naturalWidth) {
      painter.drawImage(sky, 0, 0, sourceWidth, sourceHeight);
    } else {
      const shade = painter.createLinearGradient(0, sourceHeight * .30, 0, sourceHeight * .43);
      shade.addColorStop(0, "#000");
      shade.addColorStop(1, "transparent");
      painter.fillStyle = shade;
      painter.fillRect(0, 0, sourceWidth, sourceHeight);
    }
    painter.globalCompositeOperation = "source-over";
  }

  return { draw, clear };
};
