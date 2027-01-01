/** The New Year picture: drawn in the browser for people to share, and by scripts/new-year-previews.mjs for link previews.
 * No imports and no app state, so the script can run the same drawing. The caller decides which text may go in. */
export type PictureText = { year: number; zomiGreeting: string; reference: string; wish: string | null; verse: string | null; credit: string | null; invitation: string; link: string };
export type PictureFonts = { lettering: string; numerals: string; verse: string };

/** The table, city lights and river, with a sky that fades out at the top. */
export const SCENE = { src: "/new-year/scene-2.webp", width: 960, height: 899 };

export async function loadScene(): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = SCENE.src;
  await image.decode();
  return image;
}

type Line = { text: string; font: string; color: string; leading: number; after: number; width?: number; rule?: boolean };

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? line + " " + word : word;
    if (line && ctx.measureText(next).width > maxWidth) { lines.push(line); line = word; } else line = next;
  }
  lines.push(line);
  return lines;
}

/** The same scatter every time, so a verse always gives the same picture. */
function scatter(seed: number) {
  let value = seed;
  return () => { value = (value * 16807) % 2147483647; return value / 2147483647; };
}

function firework(ctx: CanvasRenderingContext2D, random: () => number, x: number, y: number, radius: number) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  for (let ray = 0; ray < 74; ray += 1) {
    const angle = random() * Math.PI * 2, reach = radius * (.55 + random() * .45);
    const tipX = x + Math.cos(angle) * reach, tipY = y + Math.sin(angle) * reach + reach * .14;
    const trail = ctx.createLinearGradient(x, y, tipX, tipY);
    trail.addColorStop(0, "rgba(255,214,140,.05)"); trail.addColorStop(.55, "rgba(240,180,90,.55)"); trail.addColorStop(1, "rgba(255,236,196,.95)");
    ctx.strokeStyle = trail; ctx.lineWidth = Math.max(1, radius * .011);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(angle) * reach * .62, y + Math.sin(angle) * reach * .56, tipX, tipY); ctx.stroke();
    ctx.fillStyle = "rgba(255,240,205,.9)"; ctx.beginPath(); ctx.arc(tipX, tipY, radius * .013, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** A tall picture has the scene along the bottom; a wide one has it on the right. A long verse gets smaller letters, never cut. */
export async function drawPicture(canvas: HTMLCanvasElement, width: number, height: number, text: PictureText, scene: HTMLImageElement, fonts: PictureFonts) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image export unavailable");
  canvas.width = width; canvas.height = height;
  // allSettled: a font list ends in system fallbacks, and one that a device lacks must not stop the picture.
  await Promise.allSettled([`600 60px ${fonts.lettering}`, `italic 600 60px ${fonts.lettering}`, `italic 500 60px ${fonts.numerals}`, `400 40px ${fonts.verse}`].map(font => document.fonts.load(font, "Happy 2027")));
  const wide = width > height;
  const night = ctx.createLinearGradient(0, 0, 0, height);
  night.addColorStop(0, "#08090d"); night.addColorStop(1, "#1c1f29");
  ctx.fillStyle = night; ctx.fillRect(0, 0, width, height);
  const random = scatter(2027);
  const ratio = SCENE.width / SCENE.height;
  if (wide) {
    const w = height * ratio * .98, x = width - w + 40;
    ctx.drawImage(scene, x, height - w / ratio, w, w / ratio);
    const side = ctx.createLinearGradient(x, 0, x + w * .55, 0);
    side.addColorStop(0, "rgba(12,13,18,1)"); side.addColorStop(1, "rgba(12,13,18,0)");
    ctx.fillStyle = side; ctx.fillRect(0, 0, x + w * .55, height);
    for (const [fx, fy, size] of [[.9, .13, .15], [.7, .1, .1]]) firework(ctx, random, fx * width, fy * height, size * height);
  } else {
    ctx.drawImage(scene, 0, height - width / ratio * .74, width, width / ratio);
    for (const [fx, fy, size] of [[.87, .11, .15], [.1, .24, .13], [.93, .36, .08]]) firework(ctx, random, fx * width, fy * height, size * width);
  }
  const area = wide ? { x: width * .295, width: width * .47, top: 40, bottom: height - 40 } : { x: width / 2, width: width * .8, top: 70, bottom: height * .625 };
  if (!wide) {
    const shade = ctx.createLinearGradient(0, height * .3, 0, height * .7);
    shade.addColorStop(0, "rgba(8,9,13,0)"); shade.addColorStop(.4, "rgba(8,9,13,.62)"); shade.addColorStop(.8, "rgba(8,9,13,.5)"); shade.addColorStop(1, "rgba(8,9,13,0)");
    ctx.fillStyle = shade; ctx.fillRect(0, height * .3, width, height * .4);
  }
  // Two fine gold lines, as on a printed card.
  ctx.strokeStyle = "#d9ab55";
  for (const [inset, line] of [[18, 3], [28, 1.5]]) { ctx.lineWidth = line; ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2); }

  const measure = (size: number) => {
    const blocks: Line[] = [
      { text: String(text.year), font: `italic 500 ${wide ? 92 : 132}px ${fonts.numerals}`, color: "gold", leading: wide ? 92 : 132, after: 0 },
      { text: "Happy New Year", font: `600 ${wide ? 58 : 92}px ${fonts.lettering}`, color: "gold", leading: wide ? 60 : 92, after: 0 },
      { text: `(${text.zomiGreeting})`, font: `italic 600 ${wide ? 34 : 50}px ${fonts.lettering}`, color: "#ffe6b0", leading: wide ? 40 : 58, after: wide ? 14 : 22 },
      ...(text.wish ? [{ text: text.wish, font: `italic 600 ${wide ? 37 : 52}px ${fonts.lettering}`, color: "#ffffff", leading: wide ? 46 : 64, after: wide ? 44 : 60, width: .925, rule: true }] : []),
      ...(text.verse ? [{ text: `“${text.verse.trim()}”`, font: `400 ${size}px ${fonts.verse}`, color: "#ffffff", leading: size * 1.42, after: wide ? 12 : 18 }] : []),
      { text: text.reference, font: `600 ${text.verse || text.wish ? (wide ? 36 : 52) : 78}px ${fonts.lettering}`, color: "#ffdf94", leading: text.verse || text.wish ? (wide ? 44 : 60) : 92, after: 0 },
      ...(text.credit ? [{ text: text.credit, font: `${wide ? 18 : 24}px Arial, sans-serif`, color: "#eadfc8", leading: wide ? 28 : 38, after: 0 }] : []),
    ];
    const lines = blocks.map(block => { ctx.font = block.font; return { ...block, lines: wrapText(ctx, block.text, area.width * (block.width ?? 1)) }; });
    return { lines, height: lines.reduce((sum, block) => sum + block.lines.length * block.leading + block.after, 0) };
  };
  let size = wide ? 38 : 54;
  let layout = measure(size);
  while (layout.height > area.bottom - area.top && size > 20) { size -= 1; layout = measure(size); }

  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.shadowColor = "#08090d"; ctx.shadowBlur = 16;
  let y = wide ? (height - layout.height) / 2 : area.top;
  for (const block of layout.lines) {
    ctx.font = block.font;
    for (const line of block.lines) {
      y += block.leading / 2;
      if (block.color === "gold") {
        const reach = area.width / 2;
        const gold = ctx.createLinearGradient(area.x - reach, y - block.leading / 2, area.x + reach, y + block.leading / 2);
        gold.addColorStop(0, "#b98a35"); gold.addColorStop(.25, "#ffe6a6"); gold.addColorStop(.5, "#dba94c"); gold.addColorStop(.72, "#fff0c4"); gold.addColorStop(1, "#b98a35");
        ctx.fillStyle = gold;
      } else ctx.fillStyle = block.color;
      ctx.fillText(line, area.x, y);
      y += block.leading / 2;
    }
    // A wish is not scripture, so a line keeps it apart from the verse's name.
    if (block.rule) { ctx.fillStyle = "#d9ab55"; ctx.fillRect(area.x - area.width * .2, y + block.after * .45, area.width * .4, 2); }
    y += block.after;
  }
  if (!wide) {
    // The address sits on the table, clear of the frame.
    const plate = ctx.createLinearGradient(0, height - 200, 0, height);
    plate.addColorStop(0, "rgba(8,9,13,0)"); plate.addColorStop(.5, "rgba(8,9,13,.82)"); plate.addColorStop(1, "rgba(8,9,13,.9)");
    ctx.shadowBlur = 0; ctx.fillStyle = plate; ctx.fillRect(30, height - 200, width - 60, 170);
    ctx.shadowBlur = 16;
    ctx.fillStyle = "#ffffff"; ctx.font = "27px Arial, sans-serif"; ctx.fillText(text.invitation, width / 2, height - 108);
    ctx.fillStyle = "#ffdf94"; ctx.font = "700 29px Arial, sans-serif"; ctx.fillText(text.link, width / 2, height - 68);
  }
}
