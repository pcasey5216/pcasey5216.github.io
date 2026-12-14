# The Cost Workbench

Patrick Casey’s portfolio of browser-based tools, teaching experiments, and research for cost analysts. The homepage has a 3D tool browser, a searchable project explorer, and links to papers and talks.

[Open The Cost Workbench](https://pcasey5216.github.io/)

## Tools

| Tool | What it’s for | Live link |
|---|---|---|
| **Cost Risk Lab** | Test how a budget or deadline changes the chance of meeting both targets. | [Open Cost Risk Lab](https://cost-risk-lab-pilot.pcasey5216.chatgpt.site/) |
| **Scope Creep** | Interview a fictional program team and use what you learn to defend the estimate. | [Play Scope Creep](https://pcasey5216.github.io/Scope-Creep/) |
| **AI Bias Sandbox** | Rules-based sandbox for thinking through bias exposure, traceability, and governance readiness in AI/analytics workflows. | https://pcasey5216.github.io/AI_Bias_Sandbox.html |
| **Galton Board Distribution Lab** | Build distribution intuition (Galton board) and connect sampling to PDF/CDF (S-curve) results. | https://pcasey5216.github.io/Galton_Board_Distribution_Lab.html |
| **K-Means Clustering Lab** | Interactive K-means explainer with diagnostics; great for “t-shirt bucket” intuition. | https://pcasey5216.github.io/KMeans_Clustering_Lab.html |
| **CARE — Cost Analysis Regression Engine** | Interactive regression lab for comparing model forms, transforms, fit quality, and minimization choices. | https://pcasey5216.github.io/CARE_Cost_Analysis_Regression_Engine.html |
| **CASE — Cost Analysis & Simulation Engine** | WBS-driven estimating workflow + uncertainty + correlation + phasing + simulation + exports. | https://pcasey5216.github.io/Cost_Analysis_Simulation_Engine.html |

---

## AI Bias Sandbox (`AI_Bias_Sandbox.html`)

A rules-based training sandbox (not a statistical fairness score) for exploring how AI + analytics workflow choices can increase bias exposure and governance risk.

**Highlights**
- Guided tour + tooltip definitions throughout
- Lifecycle inputs: use case, data/training, prompt/context, evaluation/monitoring, governance/use
- Outputs: exposure/reliability/governance readiness, key drivers, mitigations
- Save & compare scenarios (stored locally in your browser)

---

## Galton Board Distribution Lab (`Galton_Board_Distribution_Lab.html`)

A visual lab that connects Galton-board intuition to sampling and risk outputs (PDF + CDF / S-curve).

**Highlights**
- Drop balls to populate a histogram; optional Monte Carlo or Latin Hypercube sampling
- Common distributions (e.g., normal/lognormal/triangular/uniform/weibull/exponential)
- Visualize resulting PDF + CDF

---

## K-Means Clustering Lab (`KMeans_Clustering_Lab.html`)

An interactive K-means sandbox: add points, step through iterations, and use diagnostics (elbow/silhouette) to pick **k**.

**Highlights**
- Teaching vs analysis workflow
- Step / auto-run, initialization options, repeatability via seed (if enabled)
- Optional CSV upload and exports (if enabled)
- Diagnostics: elbow + silhouette-style helpers (if enabled)

---

## CARE — Cost Analysis Regression Engine (`CARE_Cost_Analysis_Regression_Engine.html`)

A browser-based regression lab for exploring candidate equations, transforms, fit metrics, and best-fit behavior across multiple model forms.

**Highlights**
- Guided tours + built-in diagnostics/self-check (if enabled)
- Compare regression forms, transforms, and best-fit candidates in one place
- Visualize data, trend lines, residual behavior, and fit-quality metrics
- Support training, demos, and estimator intuition-building around CER development

---

## CASE — Cost Analysis & Simulation Engine (`Cost_Analysis_Simulation_Engine.html`)

Build a WBS estimate, phase costs by fiscal year, simulate uncertainty and compare a candidate with a pinned baseline. Use fictional data only.

Open **Privacy & sharing** before importing or sharing a file. **Download summary only** exports aggregate results. The full decision report includes an editable model. Read the [data handling guidance](SECURITY.md) and [workbench guide](CASE-workbench.md) for backup, reset, testing and local training build instructions.

**Highlights**
- Guided tours + built-in diagnostics/self-check (if enabled)
- Inputs for sampling approach, base/then-year output basis, correlation modes, scenario save/load + export
- WBS mapping + schedule phasing + risk configuration feeding outputs

---

## What these tools are (and are not)

These tools are designed for education, demos, and communicating assumptions. They are not validated pricing engines or compliance audit instruments.

## Run locally

Serve the repository root to preview the homepage and its bundled assets:

```bash
python -m http.server 8000
```

Open [localhost:8000](http://localhost:8000/). The Workbench homepage is published from `index.html` with files in `assets/`. Keep the standalone tool files and the `Scope-Creep/` directory at their existing paths when updating the homepage.
