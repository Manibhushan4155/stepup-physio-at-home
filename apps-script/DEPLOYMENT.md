# Appointment schedule backend setup

The website's static frontend cannot safely reserve a slot by reading a private Google Sheet directly. This Apps Script provides the availability check, atomic slot hold, automatic expiry, minimal booking-status lookup, admin request email, and patient status emails.

## 1. Add the script to the clinic spreadsheet

1. Open the Google Sheet that should receive booking requests.
2. Select **Extensions → Apps Script**.
3. Replace the editor's `Code.gs` contents with [`Code.gs`](./Code.gs), then save.
4. In **Project Settings**, set the time zone to `Asia/Kolkata`.
5. Select and run `setupAppointmentsSheet`. It prepares `Appointment Requests` and `Confirmed Appointments`, applies filters and status colors, installs the status-edit and five-minute expiry triggers, and removes the `All Details` tab. Review and approve the Sheets, email, and trigger permissions.
6. The booking alert defaults to `stepupphysioathome@gmail.com`. In **Project Settings → Script properties**, add or update `ADMIN_EMAIL` to this address to replace any previously saved admin address.

Running setup permanently deletes the `All Details` tab and all data in it, as requested. Existing `Appointment Requests` and `Confirmed Appointments` tabs are upgraded by adding a blank `Patient Email` column; their current rows are preserved. Do not delete those tabs or share the spreadsheet publicly.

## 2. Deploy the web app

1. Select **Deploy → New deployment → Web app**.
2. Set **Execute as** to the spreadsheet owner (the account that can edit the sheet).
3. Set **Who has access** to **Anyone** so the public website can request availability and bookings.
4. Deploy, approve the requested permissions, and copy the web app URL ending in `/exec`.

The public endpoint exposes busy time slots, accepts validated booking requests, and supports a limited status lookup. Opening the private status link checks the random booking ID automatically and returns only status, date and time. If checking manually, the patient must enter both the booking ID and the email used for the request. Anyone with the private link can see these limited details, so patients should not share it. After submitting, the patient sees the booking ID and status link on the page. The patient is emailed only after a booking decision; each decision email includes the appointment details and status link. New bookings go to `Appointment Requests` as `PENDING`. Pending rows hold a slot for 60 minutes; a five-minute time trigger marks expired rows `EXPIRED`, leaves them in `Appointment Requests`, and releases the slot. A status lookup also checks for an elapsed hold.

Patient email is sent by Apps Script, not by the static website. By default, the sender is the Google account that owns/runs the script, displayed as **Step Up Physio At Home**. To use Google's generic no-reply sender:

1. Make sure the web app runs as a Google Workspace account; personal Gmail accounts do not support this option.
2. In Apps Script, open **Project Settings → Script Properties → Add script property**.
3. Set the property name to `PATIENT_EMAIL_NO_REPLY` and its value to `true`, then save.
4. Save the script and deploy a **New version** of the web app.

This uses Google's generic no-reply address, not a custom website/domain email. It discourages replies but cannot remove the recipient's Reply button. The requested `stepupphysioathome@gmail.com` address is a personal Gmail address, so it cannot use this no-reply option. Leave `PATIENT_EMAIL_NO_REPLY` unset or set it to `false` for that account. A custom `noreply@your-domain` address requires a verified email provider; a static website alone cannot send authenticated mail.

To move booking management to `stepupphysioathome@gmail.com`, first share the existing spreadsheet with that account, then use Google Drive's **Share → Transfer ownership** flow while signed in to the current owner. After the new account accepts ownership, sign in as the new owner, update `ADMIN_EMAIL` above, and deploy a new web-app version using **Execute as: Me**. Confirm `SPREADSHEET_ID` still points to the existing booking spreadsheet, and verify the sheet, installed triggers, and a test request before removing the old account's access. Do not copy/delete the old spreadsheet until the new deployment is verified.

## 3. Connect the website

Put the deployed `/exec` URL in `js/config.js` as `window.STEPUP_APPOINTMENT_API_URL`. Do not put an administrator password or Google credentials in that file. Then rebuild and deploy the website. Do not publish the website with the URL blank; online slot requests remain disabled until this setup is complete.

For an existing web app deployment, select **Deploy → Manage deployments**, edit the web app deployment, choose **New version**, and deploy the update. Keep the resulting `/exec` URL configured on the website.

## Admin workflow

- New booking requests are saved in `Appointment Requests` as `PENDING` and trigger one admin email. The patient sees the booking ID and private status-check link on the submission page; a patient email is sent only after a status decision.
- Change a request's status to `CONFIRMED` to move it to `Confirmed Appointments`; it is removed from `Appointment Requests` and its hold-expiry value is cleared.
- Requests marked `DECLINED`, `CANCELLED`, `EXPIRED`, or `CONFLICT` stay in `Appointment Requests` with that status. Declined, cancelled, and expired requests release the slot.
- To cancel an already-confirmed appointment, change its status to `CANCELLED` in `Confirmed Appointments`; the record stays there for reference and the slot is released.
- The patient receives an email when the request is confirmed, declined, cancelled, cannot be confirmed because the time was taken, or expires. Confirmed emails include an optional Google Calendar link. If an email cannot be sent, the admin receives an alert to contact the patient.
- Patient emails use the display name **Step Up Physio At Home**. Configure `PATIENT_EMAIL_NO_REPLY=true` only for Google Workspace; see the sender limitation above.
- If no decision is made within 60 minutes, the time trigger releases the slot within about five minutes.
- The website does not send automated WhatsApp messages.

The installed status-edit and expiry triggers use the same script lock as booking requests. The status-edit trigger blocks moving expired requests or requests whose time has already been taken, and emails the admin to review the conflict.
