<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes: APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

Confirmed against Next 16.2.11 while building this app:

- `next/font/google` is unchanged, still the right import.
- Turbopack is the default for both `dev` and `build`.
- Next no longer overrides `scroll-behavior: smooth` during navigation. That suits this single page site with anchor nav, so the CSS is left as is. If you add real routes and want snappy transitions, put `data-scroll-behavior="smooth"` on `<html>`.
- `next build` no longer prints `size` or `First Load JS`. Do not go looking for them.
- lucide-react in this version ships **no brand icons**. There is no `Github` export. Use `Code2` or similar.
- Async request APIs are fully async now. This app touches none of them, being statically prerendered.

Note: the block above the marker is tool managed. It originally contained an em dash, which this project bans, so it was replaced with a colon. If tooling regenerates that block, re-check it.

---

# Fieldbox landing page: build notes and handoff

Live: **https://fieldbox-sensor-eda.vercel.app**
Vercel project `fieldbox-sensor-eda`, scope `hershs-projects-1af6c1c1`.

## What this is

A browser port of the repo's Python EDA pipeline, running on the real committed dataset. Five interactive elements, each a port of a specific function, sharing one analysis state so changing any control rewrites every downstream surface including the generated prose.

## Efficient phase order

This ordering avoids the time sinks hit on this build:

1. **Verify auth before designing anything.** `vercel whoami --token ...` plus a GitHub API call. On this box `vercel whoami` with no token *hangs until timeout* rather than failing, and there is no `auth.json` in `~/.local/share/com.vercel.cli/`, so missing credentials look like a network problem. Check for the file, do not infer from the hang.
2. **Compute ground truth in Python first, with no third party deps.** pandas is not installed here and is not worth installing. `ground_truth.py` mirrors the repo's numerics in pure stdlib Python and runs in 0.5s. Everything downstream is diffed against its output.
3. **Encode the dataset behind a gate that proves decoding reproduces ground truth exactly.** Do not hand tune an encoding and hope.
4. **Port the logic to TS, then diff the port against Python before building any UI.** Compile only `src/lib/*.ts` with `tsc --outDir` and run a plain node script against it. Catching a numeric mismatch here takes minutes. Catching it after the UI exists takes hours.
5. UI, then `tsc --noEmit`, then `next build`, then deploy, then media, then README.

## Construction skeleton

```
src/lib/fieldbox-payload.ts          generated, do not hand edit: dictionary encoded dataset
src/lib/fieldbox.ts                  the port: decode, stats, gaps, quality, anomalies, correlations, narrator
src/lib/chart.ts                     rendering helpers: min/max envelope, scales, ticks, histogram
src/components/FieldboxContext.tsx   one shared analysis state, useMemo derived
src/components/ui.tsx                Section, Panel, Stat, Slider, Toggle, NarrativeText
src/components/*.tsx                 one file per interactive element
```

The single shared context is what makes the page read as a system rather than a set of widgets: the narrator consumes the same params as the anomaly lab, so moving a slider in one section visibly rewrites prose in another.

## Numeric gotchas that will bite you

These are real divergences inside the repo's own code, not pedantry. Get them wrong and the numbers are subtly off:

- `pandas.Series.std()` is **ddof 1** (sample). Used for value stats and sampling jitter.
- `numpy.std()` is **ddof 0** (population). Used *only* in the z-score branch of `detect_anomalies`. Two different std conventions live in the same file.
- `numpy.percentile` defaults to **linear interpolation**, not nearest rank.
- `df["time"].diff()` yields n-1 intervals. An off by one here shifts the mean interval.
- Correlation is **not** computed on the raw series. `_plot_correlations` reindexes every sensor onto the union of all timestamps with `method="nearest"`, which is 12,349 rows versus 8,542 per sensor.

## Data encoding recipe

The five CSVs are 2.1MB. Naive delta encoding gzips to about 93KB and loses precision. The real win came from a property of the data: **only 558 distinct values exist across all 42,712 readings**, because the hardware quantises hard (Acceleration X has 16 distinct levels in 24 hours).

So per sensor, store a dictionary of unique values at **full float precision** plus a fixed width index string over an 84 character alphabet. Precision becomes nearly free and every recomputed statistic stays bit identical to pandas. About 99KB gzipped for the whole dataset.

Two traps the verification gate caught:

- Rounding values to 4, 5, or even 6dp **changes an anomaly count**, because one Gas value sits exactly on the IQR fence. Keep full precision in the dictionary.
- Quantising timestamps to 10ms preserves every per sensor statistic but **breaks the correlation matrix**, because it collapses near identical cross sensor timestamps and shrinks the 12,349 row union. 1ms is the coarsest safe precision. Verify the union size, not only the per sensor stats.

The alphabet must exclude `` ` ``, `$`, `\`, both quote characters, and the separators `| ; , :` so the payload sits safely in a TS string literal.

## Deploy recipe

Use the CLI from disk so the build runs remotely and local RAM is untouched. Never inline source into a deploy tool call.

```bash
# stage source only, in a folder named for the project, so the project name is clean
STAGE=/tmp/deploy/fieldbox-sensor-eda
mkdir -p $STAGE
cp package.json package-lock.json tsconfig.json next.config.ts postcss.config.mjs \
   eslint.config.mjs next-env.d.ts $STAGE/
cp -r src public $STAGE/
printf 'node_modules\n.next\n' > $STAGE/.gitignore

cd $STAGE && vercel deploy --prod --yes --token "$VC_TK" --scope hershs-projects-1af6c1c1
```

Then verify for real: status 200 plus a grep for values that can only appear if the computation ran.

## Browser free media recipe

There is no chromium and no ffmpeg on this box, and about 1.9GB RAM total. Do not try to install a headless browser.

`@napi-rs/canvas` plus `gifenc`, driven by the **compiled analysis engine** so figures in the media are recomputed rather than typed. Frames are quantised and written one at a time, so peak memory stays near one frame regardless of GIF length.

Fonts need no fontconfig entry, register the files directly. Available locally:
`/usr/share/fonts/adobe-source-code-pro/SourceCodePro-*.otf` (a good mono) and
`/usr/share/fonts/google-noto-vf/NotoSans[wght].ttf`.

Because a GIF cannot be previewed here, render sample frames as PNG and actually look at them:
`DUMP_FRAMES=1 node render.js <tsout> <outdir>` writes the first, middle, and last frames. Doing this caught three layout collisions that were invisible in the code.

## Repo gotchas

- There is **no root `.gitignore`** in this repo, despite the README listing one. Nothing stops `node_modules` from being committed. `web/.gitignore` is the only guard.
- `output/*.png` is committed but the JSON and Markdown reports are not, so `analysis_report.json` is absent on a fresh clone.
- The README's sample narrative was stale relative to the committed data. It claimed Temperature was flawless; the data has 13 stuck readings at 21.50 and scores 85/100. Recompute before quoting the repo's own docs.
- Em and en dashes are banned in this project's copy. They were present in `README.md`, `narrator.py`, `eda_template.py`, and all four shell scripts, and were replaced with commas or colons. `narrator.py`'s wording was aligned with the TS port so both narrators emit identical sentences. Grep before shipping:
  `grep -rnP '\x{2014}|\x{2013}' --include="*.md" --include="*.py" --include="*.sh" --include="*.ts" --include="*.tsx" .`
  (that pattern matches em dash U+2014 and en dash U+2013 by codepoint, so this file stays clean itself)

## Verification harness

Two gates, both cheap, both worth keeping:

- `ground_truth.py` plus `encode.py` prove the encoded payload decodes back to full precision ground truth (131 checks) before emitting the TS file.
- `verify_ts.js` proves the compiled TS port matches Python (157 checks: every statistic on all five sensors, all 25 correlation cells, the union size, and that the z-score fence uses population std).

Both live in the build scratchpad rather than the repo. If you change the encoding or the numerics, port them in and run them. They fail loudly, naming the field that drifted.

## Roadmap

**3x, templatise.** The shape generalises: establish truth in stdlib Python, encode behind a replay gate, port to `lib/<domain>.ts`, one shared context, one section per ported function. Extract the encoder and the two harnesses into a small reusable kit and the next repo is mostly writing sections.

**10x, run the repo's actual code.** Today the browser runs a faithful reimplementation, which is defensible but is a second implementation to keep in sync. In order of value:

1. **Pyodide or WASM.** Ship the real `eda_template.py` and `narrator.py` and execute them in the browser against the real CSVs. The port disappears, the sync risk disappears, and the claim becomes "this is the repo's code running", which is far stronger in an interview. Costs a few MB of wheels, so lazy load behind the first interaction and keep the TS port as the instant path.
2. **Content as data.** Section copy still hardcodes a few derived facts in prose. Derive them from the analysis object so the writing cannot drift from the numbers.
3. **Real capture.** On a machine with a browser, drive the live URL with Playwright for genuine screen recordings, keeping the canvas path as the fallback.
4. **Guided tour.** A scripted walkthrough that drives the controls on first visit, showing the 85 to 100 quality flip and the blackout zoom without the visitor needing to guess where to drag.
5. **Ingest a second box.** The pipeline is built around a watcher directory. Add a second dataset and the page gains a fleet comparison, which is where the correlation and uptime work starts to pay off.
