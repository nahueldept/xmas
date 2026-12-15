window.createEnvelopePaper = (envelope, canvas) => {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grain = document.createElement("canvas");
  grain.width = grain.height = 64;
  const grainContext = grain.getContext("2d");
  const noise = grainContext.createImageData(64, 64);
  let seed = 261215;
  for (let i = 0; i < noise.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const shade = seed & 1 ? 255 : 24;
    noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = shade;
    noise.data[i + 3] = seed >>> 27;
  }
  grainContext.putImageData(noise, 0, 0);
  const texture = ctx.createPattern(grain, "repeat");
  const sealPosition = .61 / .63;
  const across = [-1, -.65, -.3, 0, .3, .65, 1];

  function outline(rows, map = point => point) {
    const path = new Path2D();
    const perimeter = [...rows.map(row => row[0]), ...rows.map(row => row.at(-1)).reverse()];
    perimeter.forEach((point, index) => {
      const [x, y] = map(point);
      if (index) path.lineTo(x, y);
      else path.moveTo(x, y);
    });
    path.closePath();
    return path;
  }

  function draw(openness, lateral = 0) {
    const width = envelope.offsetWidth;
    const height = envelope.offsetHeight;
    if (!width || !height) return;

    const density = Math.min(window.devicePixelRatio || 1, 2);
    const canvasWidth = Math.round(canvas.clientWidth * density);
    const canvasHeight = Math.round(canvas.clientHeight * density);
    if (canvas.width !== canvasWidth || canvas.height !== canvasHeight) {
      canvas.width = canvasWidth;
      canvas.height = canvasHeight;
    }
    ctx.resetTransform();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(density, 0, 0, density, .09 * width * density, .76 * height * density);

    const length = height * .63;
    const perspective = Math.max(800, width * 1.9);
    const bend = Math.sin(openness * Math.PI) * .96;

    // Integrate the changing paper angle along the crease-to-tip curve.
    function center(angle, t) {
      const start = angle - bend / 2;
      const end = start + bend * t;
      return bend > .0001
        ? [length * (Math.sin(end) - Math.sin(start)) / bend,
          length * (Math.cos(start) - Math.cos(end)) / bend]
        : [length * t * Math.cos(angle), length * t * Math.sin(angle)];
    }

    function project(angle, t, u) {
      const [y, z] = center(angle, t);
      const flex = Math.sin(t * Math.PI) * bend;
      const depth = z + flex * (length * .095 * (1 - u * u) + lateral * u * .24);
      const scale = perspective / (perspective - depth);
      const halfWidth = width / 2 * Math.max(.038, 1 - Math.max(0, t - .055) / .945);
      const x = u * halfWidth + lateral * t ** 2;
      return [width / 2 + x * scale, (y + lateral * u * flex * .19) * scale, depth, scale];
    }

    // Solve for the screen-space lift of the seal, so it tracks the pointer.
    const tipY = (1 - 2 * openness) * height * .61;
    let low = 0;
    let high = Math.PI;
    for (let i = 0; i < 13; i++) {
      const middle = (low + high) / 2;
      if (project(middle, sealPosition, 0)[1] > tipY) low = middle;
      else high = middle;
    }
    const angle = (low + high) / 2;
    const strips = 30;
    const rows = Array.from({ length: strips + 1 }, (_, index) =>
      across.map(u => project(angle, index / strips, u)));

    const edge = outline(rows);
    const shadow = outline(rows, ([x, y, z]) => [x + z * .13, y + z * .34]);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.clip();
    ctx.filter = `blur(${2 + Math.sin(openness * Math.PI) * 9}px)`;
    ctx.fillStyle = "rgb(46 22 13 / .35)";
    ctx.fill(shadow);
    ctx.restore();

    const bands = rows.slice(0, -1).map((top, index) => ({
      top, bottom: rows[index + 1], index,
      depth: (top[3][2] + rows[index + 1][3][2]) / 2,
    })).sort((a, b) => a.depth - b.depth);

    for (const { top, bottom, index } of bands) {
      const materialAngle = angle + bend * ((index + .5) / strips - .5);
      const normal = Math.cos(materialAngle);
      const light = .81 + .19 * Math.abs(Math.cos(materialAngle - .25));
      const pigment = normal < 0 ? [231, 195, 159] : [252, 227, 188];
      const color = (amount) => `rgb(${pigment.map(value => Math.round(value * amount)).join(" ")})`;
      const gradient = ctx.createLinearGradient(top[0][0], 0, top.at(-1)[0], 0);
      gradient.addColorStop(0, color(light * .96));
      gradient.addColorStop(.42, color(light));
      gradient.addColorStop(1, color(light * .92));

      ctx.beginPath();
      ctx.moveTo(top[0][0], top[0][1]);
      for (const [x, y] of top.slice(1)) ctx.lineTo(x, y);
      for (let i = bottom.length - 1; i >= 0; i--) ctx.lineTo(bottom[i][0], bottom[i][1]);
      ctx.closePath();
      ctx.strokeStyle = ctx.fillStyle = gradient;
      ctx.lineWidth = .65;
      ctx.fill();
      ctx.stroke();
    }

    if (texture) {
      ctx.globalAlpha = .23;
      ctx.fillStyle = texture;
      ctx.fill(edge);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = "rgb(110 63 36 / .36)";
    ctx.lineWidth = .7;
    ctx.stroke(edge);

    const sealNormal = Math.cos(angle + bend * (sealPosition - .5));
    const [x, y, , scale] = project(angle, sealPosition, 0);
    const radius = width * .045 * scale;
    const profile = Math.hypot(sealNormal, .28 * Math.sqrt(1 - sealNormal ** 2));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(lateral / width * .6);
    ctx.scale(1, profile);
    const wax = ctx.createRadialGradient(-radius * .32, -radius * .35, 0, 0, 0, radius);
    wax.addColorStop(0, "#cb8066");
    wax.addColorStop(.52, "#a75043");
    wax.addColorStop(1, "#6d2d27");
    ctx.shadowColor = "#48231787";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * .98, radius, -.13, 0, 2 * Math.PI);
    ctx.fillStyle = wax;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "#dc9a75";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#f3c59d";
    ctx.font = `${radius * 1.07}px serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("✦", 0, radius * .07);
    ctx.restore();
  }

  return { draw };
};
