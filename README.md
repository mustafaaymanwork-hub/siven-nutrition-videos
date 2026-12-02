# Siven Nutrition — Promo Videos

9:16 (`1080×1920`) promotional video production workspace for **Siven Nutrition**, built with [HyperFrames](https://hyperframes.heygen.com/), GSAP, and Three.js using real 3D `.glb` product models.

## Structure
- `VIDEO-PREP.md` — Pre-production brief template, asset checklist, and 5-step workflow.
- `prealpha/PLAN.md` — Storyboard, Arabic voiceover script, Veo background prompts, and open sign-offs for the Pre-Alpha reel.
- `prealpha/film/` — HyperFrames project (`index.html`, `stage.js`, `compositions/*.html`, `assets/`, `lib/three/`).

## Commands
Run inside `prealpha/film/`:
```bash
npm run dev     # Live preview via npx hyperframes@0.9.9
npm run check   # Validate compositions and assets
npm run render  # Render MP4 output to renders/
```

> Rendered `.mp4` files (`renders/`), `.hyperframes/`, `.thumbnails/`, `.waveform-cache/`, `.media/`, and `node_modules/` are excluded via `.gitignore`.
> See `prealpha/film/assets/audio/CREDITS.md` for CC BY 4.0 sound-effect attributions.
