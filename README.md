Psychohistory Predictor: tested country forecasts of coups, new conflicts and democratic decline, from open data, with every answer scored later. Made by M. K. Gad.

Live app: https://psychohistory-predictor.pages.dev

![Psychohistory Predictor on psychohistory-predictor.pages.dev: the world map of forecast risk, shaded from under 5% to over 45%](docs/preview.png)

## What it does

Pick a country and an event and the app shows a forecast with a published
error rate, the associations behind it, and how the same method did on past
years. You can then ask your own question: the app finds open sources
(Wikipedia and the GDELT news index), a model reads and grades them, and the
arithmetic is done in front of you. Every answer can be scored later against
what actually happened.

![Asking the app its own question: the sand globe while it works through the five stages](docs/preview-ask.png)

It is experimental research output. Do not use it for travel, investment,
legal or security decisions.

## Run it locally

Open `index.html` in a browser. Everything the forecasts, the simulator and
the backtest need is in the files, so they work offline.

To serve it on a local address instead:

    python3 -m http.server 8000

Then open http://localhost:8000.

The public site also has a small function, `_worker.js`, that lets a visitor
ask a question on a free shared model with no key of their own. In free mode the
question text is sent to blockrun.ai, the third-party endpoint behind the shared
model. It is for
Cloudflare Pages: the file answers `/api/chat` and `/api/health`, and serves
the rest as static files. Without it the app still works, using the keyless
path or a key the visitor adds in the app.

## What is in the tree

| Path | What it is |
| --- | --- |
| `index.html` | the page |
| `app.js` | forecasts, simulator, backtest, the page's own logic |
| `analyst.js` | the question pipeline: sources, likelihood ratios, scoring |
| `provider.js` | the model connection: free shared chain, or the visitor's own key |
| `data.js` | the country series the forecasts are built from, produced by the reproduction package |
| `i18n.js`, `globe.js`, `dune.js`, `sand.js`, `app.css` | text, map, animation and styling |
| `prompt/` | the analyst's instructions as plain text, to copy into any assistant |
| `vendor/` | KaTeX and the fonts, vendored so the app works offline |
| `_worker.js` | the Cloudflare Pages function for the free shared model |
| `LICENSE` | MIT, for the code |
| `DATA-CREDITS.md` | the data sources, their licences and the citations they require |
| `CITATION.cff` | how to cite this software |

## Using a model

With no key, the app finds open sources and you judge them; the app does the
arithmetic. With a key, a model reads and grades the evidence for you. Add a
key with the "+ API" button in the header. It stays in that browser and goes
only to the provider you choose. Google Gemini, Groq, Mistral, Together,
OpenRouter and any OpenAI-compatible base URL work.

## Data and credits

The app redistributes an aggregation of UCDP data, which is CC BY 4.0, so the
citations travel with it. The full notices are in [DATA-CREDITS.md](DATA-CREDITS.md).
In short:

- **UCDP Georeferenced Event Dataset (GED) 26.1**, Uppsala Conflict Data
  Program, CC BY 4.0. Cite Davies, Pettersson and Öberg, *Journal of Peace
  Research* 2026, [doi:10.1093/jopres/xjag046](https://doi.org/10.1093/jopres/xjag046),
  and Sundberg and Melander 2013, *Journal of Peace Research* 50(4).
  Downloads and terms: https://ucdp.uu.se/downloads
- **UCDP/PRIO Armed Conflict Dataset 26.1**, CC BY 4.0.
- **V-Dem**, Varieties of Democracy, version 16.
- **Powell and Thyne**, coup d'état dataset.
- **Population series**: Our World in Data, CC BY 4.0.
- **Global Macro Database**.

The 2025 Benin coup attempt was added by hand from news reports. V-Dem codes
the past with hindsight, which can flatter any backtest. Inspired by Asimov's
fictional psychohistory.

## Licence

The code is MIT, see [LICENSE](LICENSE). The data keep their own
licences, listed in [DATA-CREDITS.md](DATA-CREDITS.md); the MIT licence does
not apply to them.
