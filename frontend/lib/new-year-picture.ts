/** The festive New Year picture: drawn in the browser for people to share, and by scripts/new-year-previews.mjs for link
 * previews. No imports and no app state, so the script can run the same drawing. The caller decides which text may go in. */
export type PictureText = { year: number; reference: string; verse: string | null; credit: string | null; invitation: string; link: string };

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? line + " " + word : word;
      if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
  }
  return lines;
}

/** The same scatter every time, so a verse always gives the same picture. */
function scatter(seed: number) {
  let value = seed;
  return () => { value = (value * 16807) % 2147483647; return value / 2147483647; };
}

function sky(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const night = ctx.createLinearGradient(0, 0, 0, height);
  night.addColorStop(0, "#1c1204"); night.addColorStop(.5, "#59390a"); night.addColorStop(.8, "#b9821d"); night.addColorStop(1, "#ffd769");
  ctx.fillStyle = night; ctx.fillRect(0, 0, width, height);
  const random = scatter(2027);
  for (let i = 0; i < 130; i += 1) {
    ctx.fillStyle = `rgba(255,255,255,${.2 + random() * .6})`;
    ctx.beginPath(); ctx.arc(random() * width, random() * height * .7, .8 + random() * 1.8, 0, Math.PI * 2); ctx.fill();
  }
  const unit = Math.min(width, height);
  const bursts: [number, number, number, string][] = [
    [.13, .13, .15, "#ffd45e"], [.87, .1, .17, "#fff1bd"], [.93, .4, .1, "#f2b632"], [.06, .44, .1, "#ffe08a"], [.3, .04, .09, "#e9b94a"], [.69, .03, .08, "#fff8e0"],
  ];
  ctx.lineCap = "round";
  for (const [x, y, size, color] of bursts) {
    for (let ray = 0; ray < 26; ray += 1) {
      const angle = (ray / 26) * Math.PI * 2;
      const reach = unit * size * (.72 + random() * .28);
      const cx = x * width, cy = y * height;
      const tipX = cx + Math.cos(angle) * reach, tipY = cy + Math.sin(angle) * reach + reach * .08;
      const trail = ctx.createLinearGradient(cx, cy, tipX, tipY);
      trail.addColorStop(.15, "rgba(255,255,255,0)"); trail.addColorStop(1, color);
      ctx.strokeStyle = trail; ctx.globalAlpha = .8; ctx.lineWidth = unit * .0028;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(cx + Math.cos(angle) * reach * .6, cy + Math.sin(angle) * reach * .6, tipX, tipY); ctx.stroke();
      ctx.fillStyle = color; ctx.beginPath(); ctx.arc(tipX, tipY, unit * .0036, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // Hills along the bottom edge.
  for (const [base, wave, color] of [[.9, .035, "#6b4509"], [.945, .028, "#2b1a04"]] as [number, number, string][]) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 6) ctx.lineTo(x, height * base + Math.sin(x / width * 9 + base * 40) * height * wave + Math.sin(x / width * 23) * height * wave * .3);
    ctx.lineTo(width, height); ctx.fill();
  }
}

/** `serif` is a CSS font list. The canvas grows taller when a verse needs it, never cutting text. */
export function drawPicture(canvas: HTMLCanvasElement, width: number, minHeight: number, text: PictureText, serif: string) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image export unavailable");
  const wide = width > minHeight;
  const sans = "Arial, sans-serif";
  const verseSize = wide ? (text.verse && text.verse.length > 130 ? 34 : 40) : 52;
  const blocks = [
    { text: "HAPPY NEW YEAR", font: `700 ${wide ? 28 : 40}px ${sans}`, color: "#ffe9b0", leading: wide ? 40 : 60, after: 0 },
    { text: String(text.year), font: `700 ${wide ? 120 : 210}px ${serif}`, color: "gold", leading: wide ? 128 : 226, after: wide ? 14 : 36 },
    ...(text.verse ? [{ text: `“${text.verse.trim()}”`, font: `${verseSize}px ${serif}`, color: "#ffffff", leading: verseSize * 1.42, after: wide ? 14 : 30 }] : []),
    { text: text.reference, font: `700 ${text.verse ? (wide ? 32 : 44) : 64}px ${serif}`, color: "#ffd45e", leading: text.verse ? (wide ? 44 : 60) : 84, after: wide ? 8 : 28 },
    ...(text.credit ? [{ text: text.credit, font: `${wide ? 17 : 22}px ${sans}`, color: "#f7ebcf", leading: wide ? 24 : 32, after: wide ? 0 : 26 }] : []),
    ...(wide ? [] : [
      { text: text.invitation, font: `28px ${sans}`, color: "#ffffff", leading: 42, after: 0 },
      { text: text.link, font: `700 28px ${sans}`, color: "#ffffff", leading: 42, after: 0 },
    ]),
  ].map(block => { ctx.font = block.font; return { ...block, lines: wrapText(ctx, block.text, width * (wide ? .78 : .8)) }; });
  const content = blocks.reduce((sum, block) => sum + block.lines.length * block.leading + block.after, 0);
  canvas.width = width;
  canvas.height = Math.max(minHeight, Math.ceil(content + (wide ? 60 : 280)));
  sky(ctx, width, canvas.height);
  // A soft shade behind the words keeps them readable over the fireworks.
  const shade = ctx.createRadialGradient(width / 2, canvas.height / 2, 0, width / 2, canvas.height / 2, Math.max(width, canvas.height) * .56);
  shade.addColorStop(0, "rgba(28,18,4,.78)"); shade.addColorStop(.6, "rgba(28,18,4,.56)"); shade.addColorStop(1, "rgba(28,18,4,0)");
  ctx.fillStyle = shade; ctx.fillRect(0, 0, width, canvas.height);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.shadowColor = "#1c1204"; ctx.shadowBlur = wide ? 12 : 18;
  let y = (canvas.height - content) / 2;
  for (const block of blocks) {
    ctx.font = block.font;
    for (const line of block.lines) {
      y += block.leading / 2;
      if (block.color === "gold") {
        const gold = ctx.createLinearGradient(0, y - block.leading / 2, 0, y + block.leading / 2);
        gold.addColorStop(.1, "#fff3c4"); gold.addColorStop(.5, "#ffc93c"); gold.addColorStop(.95, "#e2a024");
        ctx.fillStyle = gold;
      } else ctx.fillStyle = block.color;
      ctx.fillText(line, width / 2, y);
      if (block.text === text.link || block.text === text.invitation) { ctx.fillText(line, width / 2, y); ctx.fillText(line, width / 2, y); }
      y += block.leading / 2;
    }
    y += block.after;
  }
}
