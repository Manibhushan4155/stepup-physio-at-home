# Contributing

Thanks for helping improve Step Up Physio At Home.

## Before making changes

1. Create a branch for your change.
2. Install the project dependencies with `npm ci`.
3. Make the smallest focused change that addresses the issue.
4. Run `npm run build` and confirm it completes successfully.
5. Open a pull request with a short summary and the build result.

The production build combines the HTML fragments in `sections/` into `dist/index.html`. Edit the source fragments, not generated files in `dist/`.

## Appointment workflow changes

The website and appointment backend deploy separately:

- Website changes are built from this repository and published to `dist/` by Vercel.
- Apps Script changes are in `apps-script/Code.gs` and require a separate Google Apps Script update. Follow [the deployment guide](apps-script/DEPLOYMENT.md).

Do not test changes by creating or changing real patient appointments. Use a test spreadsheet and test email addresses. Never commit passwords, tokens, spreadsheet credentials, or patient data.

## Pull request checklist

- [ ] The change is limited to the described purpose.
- [ ] `npm run build` completes successfully.
- [ ] Booking and privacy text matches the actual behavior.
- [ ] No patient information, credentials, or private spreadsheet data is included.
- [ ] If `apps-script/Code.gs` changed, the separate Apps Script deployment requirement is noted.
