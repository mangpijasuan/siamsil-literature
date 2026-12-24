#!/usr/bin/env python3
"""Rebuild Siamsil's brand assets from the vector masters and the books-and-quill image.

Run from frontend with Pillow and the project's optional sharp dependency.
The original design source PNGs remain archival and are never overwritten.
"""
from pathlib import Path
from xml.etree import ElementTree as ET
from io import BytesIO
import subprocess

from PIL import Image, ImageDraw

FRONTEND = Path(__file__).resolve().parents[1]
PUBLIC = FRONTEND / "public"
NAVY = "#132a54"
ICON_NAVY = "#0f1a2b"  # the tile behind the books and quill, as in public/icons
WHITE = "#ffffff"
NS = "http://www.w3.org/2000/svg"
LOCKUP_WIDTH = 1555
LOCKUP_HEIGHT = 280
WORDMARK_SCALE = 1.35
COMPANY_WIDTH = 820
COMPANY_HEIGHT = 186
WORD_WIDTH = 620  # SIAMSIL Literature in the link preview


def drawing(name: str, color: str | None = None) -> str:
    root = ET.parse(PUBLIC / name).getroot()
    group = root.find(f"{{{NS}}}g")
    if group is None:
        raise ValueError(f"Missing vector artwork in {name}")
    ET.register_namespace("", NS)
    if color:
        group.set("fill", color)
    return ET.tostring(group, encoding="unicode")


def lockup(emblem_file: str, color: str) -> str:
    emblem = drawing(emblem_file)  # two colors, set in the file
    wordmark = drawing("siamsil-wordmark.svg", color)
    wordmark_y = (LOCKUP_HEIGHT - 114 * WORDMARK_SCALE) / 2
    return (f'<svg xmlns="{NS}" viewBox="0 0 {LOCKUP_WIDTH} {LOCKUP_HEIGHT}">'
            '<title>Siamsil</title>'
            f'<g transform="scale({280 / 780}) translate(-112 -121)">{emblem}</g>'
            f'<g transform="translate(340 {wordmark_y:g}) scale({WORDMARK_SCALE}) translate(-575 -280)">{wordmark}</g></svg>\n')


def company_logo(emblem_file: str, color: str) -> str:
    """The full Siamsil Technologies logo, in the proportions of the company page's header (S 54, words 44, gap 12)."""
    return (f'<svg xmlns="{NS}" viewBox="0 0 {COMPANY_WIDTH} {COMPANY_HEIGHT}"><title>Siamsil Technologies</title>'
            f'<g transform="scale({COMPANY_HEIGHT / 780:.5f}) translate(-112 -121)">{drawing(emblem_file)}</g>'
            f'<g transform="translate(227 17.25)">{drawing("siamsil-technologies-wordmark.svg", color)}</g></svg>\n')


def icon() -> str:
    emblem = drawing("siamsil-s-emblem-reversed.svg")
    return (f'<svg xmlns="{NS}" viewBox="0 0 512 512"><title>Siamsil</title>'
            f'<rect width="512" height="512" rx="104" fill="{NAVY}"/>'
            f'<g transform="translate(80 80) scale({352 / 780}) translate(-112 -121)">{emblem}</g></svg>\n')


def render(svg: str, width: int, height: int) -> Image.Image:
    js = ("const sharp=require('sharp');"
          "let s='';process.stdin.on('data',d=>s+=d);"
          "process.stdin.on('end',()=>sharp(Buffer.from(s)).resize(+process.argv[1],+process.argv[2])"
          ".png().toBuffer().then(b=>process.stdout.write(b)).catch(e=>{console.error(e);process.exit(1)}));")
    result = subprocess.run(["node", "-e", js, str(width), str(height)], cwd=FRONTEND,
                            input=svg.encode(), stdout=subprocess.PIPE, check=True)
    return Image.open(BytesIO(result.stdout)).convert("RGBA")


def books(size: int, share: float = 0.84) -> Image.Image:
    """Literature's books and quill on a rounded navy tile, larger than on the phone icons so it reads in a browser tab."""
    big = size * 4
    tile = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    ImageDraw.Draw(tile).rounded_rectangle((0, 0, big - 1, big - 1), radius=round(big * 0.2), fill=ICON_NAVY)
    art = Image.open(PUBLIC / "literature-books-quill-transparent.png").convert("RGBA")
    art = art.crop(art.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox())
    scale = big * share / max(art.size)
    art = art.resize((round(art.width * scale), round(art.height * scale)), Image.LANCZOS)
    tile.alpha_composite(art, ((big - art.width) // 2, (big - art.height) // 2))
    return tile.resize((size, size), Image.LANCZOS)


def main() -> None:
    white, navy = lockup("siamsil-s-emblem-reversed.svg", WHITE), lockup("siamsil-s-emblem.svg", NAVY)
    mark = icon()
    company_white = company_logo("siamsil-s-emblem-reversed.svg", WHITE)
    for name, svg in [("siamsil-lockup-white.svg", white), ("siamsil-lockup-navy.svg", navy), ("siamsil-mark.svg", mark),
                      ("siamsil-technologies-navy.svg", company_logo("siamsil-s-emblem.svg", NAVY)),
                      ("siamsil-technologies-white.svg", company_white),
                      # Church Hub is self-contained, so it keeps its own copy of the company logo.
                      ("church-manager/siamsil-technologies.svg", company_white)]:
        (PUBLIC / name).write_text(svg, encoding="utf-8")
    render(white, LOCKUP_WIDTH, LOCKUP_HEIGHT).save(PUBLIC / "logo-lockup.png", optimize=True)
    render(navy, LOCKUP_WIDTH, LOCKUP_HEIGHT).save(PUBLIC / "logo-lockup-light.png", optimize=True)
    # The link preview is Literature's logo as in the site header: books and quill, then the two lines of text raised a little
    # above the foot of the books (6px for a 56px logo).
    og = Image.new("RGB", (1280, 672), ICON_NAVY)
    art = Image.open(PUBLIC / "literature-books-quill-transparent.png").convert("RGBA")
    art = art.crop(art.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox())
    art = art.resize((round(art.width * 420 / art.height), 420), Image.LANCZOS)
    word = render((PUBLIC / "siamsil-literature-wordmark.svg").read_text(encoding="utf-8"), WORD_WIDTH, round(WORD_WIDTH * 306 / 793))
    word = word.crop(word.getchannel("A").getbbox())
    left = (og.width - art.width - 80 - word.width) // 2
    top = (og.height - art.height) // 2
    og.paste(art, (left, top), art)
    og.paste(word, (left + art.width + 80, top + art.height - round(420 * 6 / 56) - word.height), word)
    og.save(PUBLIC / "logo-og.png", optimize=True)
    # The company page's link picture: the full company logo on navy.
    company = Image.new("RGB", (1280, 672), ICON_NAVY)
    logo = render(company_white, 1000, round(1000 * COMPANY_HEIGHT / COMPANY_WIDTH))
    company.paste(logo, ((company.width - logo.width) // 2, (company.height - logo.height) // 2), logo)
    company.save(PUBLIC / "siamsil-technologies-og.png", optimize=True)
    books(512).save(PUBLIC / "logo.png", optimize=True)
    frames = [books(size, 0.96 if size <= 32 else 0.88) for size in (16, 32, 48, 64)]
    frames[-1].save(FRONTEND / "app" / "favicon.ico", sizes=[(n, n) for n in (16, 32, 48, 64)], append_images=frames[:-1])


if __name__ == "__main__":
    main()
