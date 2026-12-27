# LeBA project page

Live at <https://zuodong-zhong.github.io/leba/>. Static page: `index.html` + `assets/`, no build step.

## Preview locally

From the repository root (the page loads `../analytics.js` and `../assets/vendor/katex/`):

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open http://127.0.0.1:8000/leba/.

## Editing

- After changing `assets/style.css` or `assets/main.js`, bump the `?v=` number on their links in `index.html`.
- The three formulas in the Method section are pre-rendered KaTeX HTML (from the repository's `katex` dev dependency) and use the shared `assets/vendor/katex/` stylesheet, so the page has no CDN dependency.
- Paper and Code are shown as "soon" buttons (`span.btn-soon`). When they are public, turn them back into `<a class="btn" href="...">` links and update the BibTeX.
- Images are WebP. `assets/img/og.jpg` (1200 × 630) is the link-preview image.
- Analytics use the site's shared `analytics.js` and Cloudflare token, with the same exclusions as the homepage.

## Where the numbers come from

All numbers are copied from the paper and its supplementary material:

| Section | Source |
|---|---|
| Accuracy chart + table | main Table 1 (`tab/main.tex`) |
| Needle meters | `tab/supp_needle_results.tex` |
| V-NIAH curve | `tab/abl_index.tex` |
| Efficiency numbers / charts | main `tab/train_8gpu.tex`, supplementary `tab/train_cost.tex`, `tab/prefill_serving.tex`, `tab/hyperparams.tex`, main `tab/efficiency.tex` |
| Budget curve | `tools/analysis_plot_data.json` (scaling.panel_a) |
| Logit-lens examples | `tools/logitlens_examples_data.json` and `fig/logitlens_routing.pdf` |
| Dense transfer table | `tab/dense_transfer.tex` |
| Ablation dot plots | `tab/abl_training.tex`, supplementary `tab/abl_router.tex` |
