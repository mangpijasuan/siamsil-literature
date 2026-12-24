# Siamsil master brand

The owner chose the navy and gold ribbon S as the Siamsil Technologies mark in December 2026. It replaces the four-tile S emblem and is paired with the angular SIAMSIL wordmark, which is unchanged. There is no `TECHNOLOGIES` subtitle or multicolored lettering.

**Siamsil Literature keeps its own logo**, the books and quill: the public header and footer, the browser tab icon, the phone icons and the link preview. The S is the parent mark, used in the private Studio.

The S files are a trace of the owner's flat image and are placeholders until a designer supplies the final vector.

## Vector masters

| File | Purpose |
|---|---|
| `public/siamsil-s-emblem.svg` | S mark in navy and gold, for light surfaces |
| `public/siamsil-s-emblem-reversed.svg` | S mark in white and gold, for navy or dark surfaces |
| `public/siamsil-literature-wordmark.svg` | SIAMSIL Literature as in the site header (outlines of Playfair Display), for the link preview |
| `public/siamsil-wordmark.svg` | Angular SIAMSIL letterforms |
| `public/siamsil-lockup-white.svg` | Horizontal transparent logo for navy or dark surfaces |
| `public/siamsil-lockup-navy.svg` | Horizontal transparent logo for light surfaces |
| `public/siamsil-mark.svg` | White and gold S on a navy tile |

Use navy `#132A54`, gold `#D5A023` and white `#FFFFFF`, in the logo and in the interface (the same values as Foody). Do not recolor the S with CSS filters; choose the file for the surface. Keep the emblem and wordmark proportions as supplied in the lockup; use the standalone emblem when space is limited. Do not add shadows, gradients, or a tagline to the master lockup.

The company page at `/` uses the S and its own link picture, `public/company-og.png`; the script makes that too.

## Rebuild assets

With Python Pillow and the frontend's optional `sharp` dependency installed, run from `frontend/`:

```bash
python3 scripts/build-brand.py
```

The script generates both vector lockups, the S app-icon vector, `public/logo-lockup.png` and `public/logo-lockup-light.png` from the S and the wordmark, and Church Hub's copy of the S, `public/church-manager/siamsil-s.svg`. Church Hub writes the name as plain text in its own font (owner's choice). From the books and quill it generates the 1280 × 672 link preview with the header's lettering `public/logo-og.png`, the 512 × 512 `public/logo.png`, and `app/favicon.ico` at 16, 32, 48 and 64 pixels.

The older source PNGs and old wordmark files are retained for historical reference, but are no longer used by the header or generated assets. Update the vector masters, not generated files, when the owner approves a future brand revision.
