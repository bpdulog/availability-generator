# Availability Image Generator

A static, GitHub Pages-ready web app that recreates the `Availability` tab from `Job App Tracker.xlsx` and renders a crisp PNG schedule image you can paste directly into interview and call replies. Plain HTML, CSS, and JavaScript with no dependencies, backend, or build step.

[Open the generator](https://bpdulog.github.io/availability-generator/) · [Source repository](https://github.com/bpdulog/availability-generator)

## Features

- **Excel-faithful layout**: Matches the `Times are in ET` banner, navy weekday header (`Monday`–`Friday`), `d-mmm` date row, alternating 1-hour white/gray zebra bands from `9:00 AM` to `7:30 PM` in 30-minute increments, and `#00B050` green available blocks.
- **Fast click-and-drag editing**: Click a cell to toggle it or drag a rectangle to add or clear blocks across days and time slots. Keyboard navigation (`Space` / `Enter`) is also supported.
- **Flexible scheduling controls**:
  - Navigate weeks with `<` / `>` or pick any start date.
  - Switch between `1 Week` and `2 Weeks` side-by-side.
  - Toggle `Mon – Fri` or `Mon – Sun`.
  - Choose `ET`, `CT`, `MT`, `PT`, `UTC`, or a custom time zone label.
  - Use preset time windows (`9:00 AM – 7:30 PM`, `9:00 AM – 5:00 PM`, `8:00 AM – 8:00 PM`) or a custom range.
  - Switch between `Classic Excel` and `Modern Clean` card styles.
- **One-click reply outputs**:
  - **Copy Image**: Copies a 2&times; resolution PNG directly to your clipboard to paste into Gmail, Outlook, LinkedIn, or Slack.
  - **Download PNG**: Saves `availability-YYYY-MM-DD.png`.
  - **Copy Text**: Summarizes contiguous green slots into clean text ranges per day.
- **Recurring template & auto-save**: Saves your selections automatically in `localStorage`, plus **Save Template** / **Apply Template** to stamp your usual weekly hours onto future weeks.

## Preview Locally

Open `index.html` directly in your browser, or run a local static server from this folder:

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Then visit `http://localhost:8000`. Note that some browsers require HTTPS (`github.io`) or `http://localhost` for clipboard image writing (`Copy Image`), while `Download PNG` works everywhere.

## Publish on GitHub Pages

1. Create a GitHub repository named `availability-generator` (public if using GitHub Free).
2. Push this folder's contents to the `main` branch (including `.nojekyll` and `index.html` at the root):

```powershell
git init -b main
git add .
git commit -m "Create availability image generator"
git remote add origin https://github.com/YOUR-USERNAME/availability-generator.git
git push -u origin main
```

3. Open **Settings → Pages** in the GitHub repository.
4. Under **Build and deployment**, select **Deploy from a branch**, choose **main** and **/(root)**, and click **Save**.
5. Your site will be published at `https://YOUR-USERNAME.github.io/availability-generator/`.

## Validation

Run the unit tests with Node.js:

```powershell
node --test tests/schedule.test.cjs
```

Run the optional headless Chrome/Edge browser smoke test:

```powershell
node tests/browser.cjs
```

Set `CHROME_PATH` if your browser executable is not in a standard Windows location.

## Files

- `index.html` — Page structure and controls.
- `styles.css` — Responsive UI and spreadsheet grid styling.
- `schedule.js` — Date math, 30-minute slot generation, text summarization, and template helpers.
- `renderer.js` — High-DPI HTML5 Canvas PNG renderer.
- `app.js` — Interactive drag selection, `localStorage` persistence, and clipboard/PNG export.
- `.nojekyll` — Direct static publishing on GitHub Pages.
