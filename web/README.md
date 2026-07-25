# web

The interactive landing page for `fieldbox-sensor-eda`, live at
**https://fieldbox-sensor-eda.vercel.app**

It ports the analytical stages of the Python pipeline to the browser and runs them
against the repo's real dataset: 5 sensors, 42,712 readings, no backend, no API keys.

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build gate
```

Start with [`AGENTS.md`](AGENTS.md). It documents the numeric conventions that must be
matched, the data encoding and its two precision traps, the deploy and media recipes,
and the roadmap. Read it before changing anything in `src/lib/`.

Layout:

| Path | Role |
|---|---|
| `src/lib/fieldbox-payload.ts` | generated, dictionary encoded dataset, do not hand edit |
| `src/lib/fieldbox.ts` | the port: stats, gaps, quality, anomalies, correlations, narrator |
| `src/lib/chart.ts` | SVG rendering helpers |
| `src/components/FieldboxContext.tsx` | the single shared analysis state |
| `src/components/*.tsx` | one component per interactive element |
