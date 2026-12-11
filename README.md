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

## Project layout

| Path | Purpose |
| --- | --- |
| `index.html` | Main page shell and SEO metadata |
| `sections/` | Modular website sections included in the production build |
| `js/app.js` | Page behavior, schedule lookup, and appointment submission |
| `js/config.js` | Public appointment API URL |
| `apps-script/Code.gs` | Google Apps Script appointment backend |
| `apps-script/DEPLOYMENT.md` | Backend setup and clinic admin guide |
| `.github/workflows/build.yml` | Pull request and main-branch build check |
| `build.mjs` | Static-site build script |
| `privacy.html` | Website privacy notice |
| `vercel.json` | Vercel build and output configuration |
