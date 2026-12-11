# Step Up Physio At Home

Website for home-visit physiotherapy and rehabilitation services in Noida and Delhi.

**Live website:** https://stepup-physio-at-home.vercel.app/

## Features

- Service information, pricing, service areas, FAQs, and contact details.
- Appointment availability lookup and temporary 60-minute slot holds.
- Admin approval workflow with patient email updates.
- Recovery notes tool that keeps entries in the current page and can export a CSV.
- Responsive layout and accessible booking status messages.

Appointment requests are not confirmed until the clinic approves them. Pending requests are stored in `Appointment Requests`; approved requests move to `Confirmed Appointments`. See the [Apps Script deployment and admin guide](apps-script/DEPLOYMENT.md) for setup details.

## Tech stack

- HTML, CSS, and vanilla JavaScript
- Tailwind CSS build
- Google Apps Script and Google Sheets for appointment scheduling
- Vercel static hosting

## Local development

Requirements: Node.js and npm.

```bash
npm ci
npm run build
```

The build combines the files in `sections/`, copies the site assets, and writes the deployable static site to `dist/`. The `dist/` folder is generated and is not committed. For local browser testing, serve `dist/` from a local HTTP server rather than opening the HTML file directly.

## Appointment configuration

`js/config.js` sets `window.STEPUP_APPOINTMENT_API_URL` to the deployed Google Apps Script web app URL. The URL is visible to website visitors, so it must not contain credentials or admin secrets. The Apps Script validates booking requests and uses the clinic spreadsheet for appointment data.

Booking flow:

1. A patient selects an available date and time and submits the form.
2. The request is saved as `PENDING` and the selected slot is held for up to 60 minutes.
3. The clinic changes the request status to `CONFIRMED`, `DECLINED`, or `CANCELLED`.
4. Confirmed bookings move to `Confirmed Appointments`; other request outcomes stay in `Appointment Requests`.
5. The patient receives an email when the clinic makes a decision or the request expires.

For initial setup, deployment, permissions, and status-management details, read [apps-script/DEPLOYMENT.md](apps-script/DEPLOYMENT.md).

## Deployment

Vercel uses the settings in `vercel.json`: run `npm run build` and publish `dist/`. When the GitHub repository is connected to Vercel, pushes to the configured production branch can trigger a deployment.

## Contributing and support

Before opening a pull request, read [CONTRIBUTING.md](CONTRIBUTING.md) and run `npm run build`. GitHub Actions also runs the production build for pull requests and pushes to `main`.

For appointment spreadsheet setup and admin procedures, use the [Apps Script guide](apps-script/DEPLOYMENT.md). For security-sensitive reports, see [SECURITY.md](SECURITY.md). Do not post patient or booking details in public issues or pull requests.

## Folder structure

```text
.
+-- .github/
|   +-- ISSUE_TEMPLATE/
|   |   +-- bug_report.yml
|   |   \-- feature_request.yml
|   +-- PULL_REQUEST_TEMPLATE.md
|   \-- workflows/
|       \-- build.yml
+-- apps-script/
|   +-- Code.gs
|   \-- DEPLOYMENT.md
+-- areas/
|   +-- delhi.html
|   \-- noida.html
+-- booking-status.html
+-- images/
|   +-- Cupping & Manual Therapy/
|   +-- Ergonomic Training/
|   +-- Geriatric Physiotherapy/
|   +-- Neurological Rehab/
|   +-- Orthopaedic Rehab/
|   \-- Post-Surgical Rehab/
+-- js/
|   +-- app.js
|   +-- config.js
|   \-- language.js
+-- sections/
|   +-- about.html
|   +-- appointment.html
|   +-- faq.html
|   +-- footer.html
|   +-- health-support.html
|   +-- hero.html
|   +-- navbar.html
|   +-- pricing.html
|   +-- process.html
|   +-- progress-tracker.html
|   +-- reviews.html
|   \-- specialities.html
+-- src/
|   \-- input.css
+-- services.html
+-- .gitignore
+-- build.mjs
+-- CONTRIBUTING.md
+-- index.html
+-- package.json
+-- package-lock.json
+-- privacy.html
+-- README.md
+-- SECURITY.md
+-- sitemap.xml
+-- tailwind.config.cjs
\-- vercel.json
```

### What the main folders contain

| Path | Details |
| --- | --- |
| `sections/` | Source HTML fragments for the navigation, hero, about, services, pricing, reviews, FAQs, appointment form, and footer. |
| `areas/` | Separate service-area pages for Delhi and Noida. |
| `services.html` | English/Hindi guide to the six home-visit service categories and visit preparation checklist. |
| `booking-status.html` | English/Hindi, privacy-limited patient booking status lookup. |
| `images/` | Images grouped by physiotherapy service category. |
| `js/app.js` | Loads page sections and handles booking, availability, private status lookup, map, and other interactive features. |
| `js/config.js` | Public Google Apps Script appointment API URL; never put credentials here. |
| `js/language.js` | Local English/Hindi translations for the booking flow, service guide, and status page. |
| `src/input.css` | Tailwind CSS input file used to generate the production stylesheet. |
| `apps-script/Code.gs` | Appointment backend: slot holds, automatic expiry, status lookup, sheet views, and patient/admin emails. |
| `apps-script/DEPLOYMENT.md` | Instructions for deploying the backend and managing appointment statuses. |
| `.github/` | Build workflow, issue forms, and pull request checklist. |
| `dist/` | Generated production website output; ignored by Git and recreated by `npm run build`. |
| `node_modules/` | Installed npm dependencies; ignored by Git. |

### Build flow

1. `index.html` provides the page shell and section placeholders.
2. `build.mjs` inserts the files from `sections/` into those placeholders and copies static assets into `dist/`.
3. The `build` npm script compiles `src/input.css` with Tailwind into `dist/assets/css/site.css`.
4. Vercel publishes `dist/` according to `vercel.json`.
