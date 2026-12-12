# Appointment schedule backend setup

The website's static frontend cannot safely reserve a slot by reading a private Google Sheet directly. This Apps Script provides the availability check and nearby-date suggestions, atomic slot hold, automatic expiry, minimal booking-status lookup, cancellation/rescheduling requests, immediate patient request receipts, a five-minute confirmation-email grace period, pre-expiry pending alerts, a daily appointment summary, a 24-hour appointment reminder, admin request emails, and patient status emails.

## 1. Add the script to the clinic spreadsheet

1. Open the Google Sheet that should receive booking requests.
2. Select **Extensions → Apps Script**.
3. Replace the editor's `Code.gs` contents with [`Code.gs`](./Code.gs), then save.
4. In **Project Settings**, set the time zone to `Asia/Kolkata`.
5. Select and run `setupAppointmentsSheet`. It prepares `Appointment Requests` and `Confirmed Appointments`, applies filters and status colors, installs the status-edit, five-minute expiry, one-minute confirmation-email, and daily summary triggers, and removes the `All Details` tab. Review and approve the Sheets, email, and trigger permissions.
6. The booking alert defaults to `stepupphysioathome@gmail.com`. In **Project Settings → Script properties**, add or update `ADMIN_EMAIL` to this address to replace any previously saved admin address.

Running setup permanently deletes the `All Details` tab and all data in it, as requested. Existing `Appointment Requests` and `Confirmed Appointments` tabs are upgraded by adding a blank `Patient Email` column; their current rows are preserved. Do not delete those tabs or share the spreadsheet publicly.

For an existing installation, update the script and deploy a new web-app version; do not rerun `setupAppointmentsSheet` just to enable these features. It can delete the legacy `All Details` tab. To enable `DECLINED` and `COMPLETED` in the existing `Confirmed Appointments` dropdown, select and run `enableCompletedAppointmentStatus` once from the Apps Script editor. To enable the new booking reference format, select and run `enablePrivateBookingReferences` once; it inserts a `Status Token` column into the two appointment tabs and preserves existing rows and IDs. These helpers do not delete appointment data. The confirmation and daily-summary triggers are installed automatically the next time the existing five-minute automation runs after this update. The auxiliary tabs described below are created automatically when first needed.

## 2. Deploy the web app

1. Select **Deploy → New deployment → Web app**.
2. Set **Execute as** to the spreadsheet owner (the account that can edit the sheet).
3. Set **Who has access** to **Anyone** so the public website can request availability and bookings.
4. Deploy, approve the requested permissions, and copy the web app URL ending in `/exec`.

The public endpoint exposes busy time slots and nearby available dates, accepts validated booking requests, and supports a limited status lookup. New booking IDs use the format `last four phone digits/DDMMYY/serial`, for example `1837/131226/0001`; the date is the appointment date and the four-digit serial increments for each booking on that date. The ID is a readable reference, not a secret. The private status link contains a separate random token and returns only status, date and time. If checking manually, the patient must enter both the booking ID and the email used for the request. Anyone with the private link can see these limited details, so patients should not share it. After submitting, the patient sees the booking ID and status link on the page. Existing bookings keep their previous IDs. The patient is emailed only after a booking decision; each decision email includes the appointment details and status link. New bookings go to `Appointment Requests` as `PENDING`. Pending rows hold a slot for 60 minutes; a five-minute time trigger marks expired rows `EXPIRED`, leaves them in `Appointment Requests`, and releases the slot. A status lookup also checks for an elapsed hold.

Patients receive an email receipt after a booking request is saved; it includes the booking reference, requested date/time, and a status link. It explicitly says the appointment is not confirmed until the clinic approves it. After approval, the confirmation email waits five minutes to give the clinic a chance to correct an accidental confirmation; a one-minute trigger sends it on its next run after the delay. If the appointment is cancelled while the queue is still `PENDING`, the queued confirmation and cancellation emails are both suppressed because the patient was never told the appointment was confirmed. Once the queue is `SENDING`, the email process has started and cancellation follows the normal notification flow. Queued emails and their delivery status are recorded in `Appointment Confirmation Email Queue`. Change-request receipts likewise confirm only that the request was received, not that the existing appointment was cancelled or changed.

The existing five-minute trigger sends at most one reminder email per run for a confirmed appointment whose start time is within the next 24 hours. Attempts and results are recorded in `Appointment Reminder Log`, and a successful reminder is not sent again. It also emails the admin a reminder when a booking is still pending about 30 minutes after submission and before its 60-minute hold expires; these reminders are recorded in `Pending Booking Reminder Log` and retried up to three times if delivery fails. A separate daily email, scheduled around 6 PM India time, summarizes confirmed visits for the following day; no email is sent when there are no visits. The automation triggers are installed automatically and no setup rerun is needed. A patient may submit a cancellation or rescheduling request from the status page after verifying the booking ID and email. Requests are stored in the automatically created `Appointment Change Requests` tab, and both the patient and admin receive an email receipt/alert. Submitting a request does not change or release the existing booking or reserve a replacement time.

Patient email is sent by Apps Script, not by the static website. By default, the sender is the Google account that owns/runs the script, displayed as **Step Up Physio At Home**. To use Google's generic no-reply sender:

1. Make sure the web app runs as a Google Workspace account; personal Gmail accounts do not support this option.
2. In Apps Script, open **Project Settings → Script Properties → Add script property**.
3. Set the property name to `PATIENT_EMAIL_NO_REPLY` and its value to `true`, then save.
4. Save the script and deploy a **New version** of the web app.

This uses Google's generic no-reply address, not a custom website/domain email. It discourages replies but cannot remove the recipient's Reply button. The requested `stepupphysioathome@gmail.com` address is a personal Gmail address, so it cannot use this no-reply option. Leave `PATIENT_EMAIL_NO_REPLY` unset or set it to `false` for that account. A custom `noreply@your-domain` address requires a verified email provider; a static website alone cannot send authenticated mail.

To move booking management to `stepupphysioathome@gmail.com`, first share the existing spreadsheet with that account, then use Google Drive's **Share → Transfer ownership** flow while signed in to the current owner. After the new account accepts ownership, sign in as the new owner, update `ADMIN_EMAIL` above, and deploy a new web-app version using **Execute as: Me**. Confirm `SPREADSHEET_ID` still points to the existing booking spreadsheet, and verify the sheet, installed triggers, and a test request before removing the old account's access. Do not copy/delete the old spreadsheet until the new deployment is verified.

## Optional: WhatsApp notification to the clinic

The booking backend can send the clinic/admin a WhatsApp Cloud API template message when a new request is saved. It sends only the booking reference, requested date, and time; patient contact, address, and health details stay out of WhatsApp. Email notification remains the fallback.

Before enabling it, set up a Meta developer app with the WhatsApp product, register the sending business phone number, and create an **approved Utility** message template in WhatsApp Manager. The template must have exactly three body placeholders in this order: booking reference (`{{1}}`), requested date (`{{2}}`), and time (`{{3}}`). For example: “New Step Up Physio booking request. Reference: {{1}}. Date: {{2}}. Time: {{3}}. Please review it in the appointment spreadsheet.” The configured admin recipient must be able to receive WhatsApp messages from the registered sending number.

In the bound Apps Script project, open **Project Settings → Script Properties** and add these properties. Never put the access token in website files, GitHub, or a chat message.

| Property | Value |
| --- | --- |
| `WHATSAPP_ACCESS_TOKEN` | Meta-issued access token with WhatsApp messaging permission |
| `WHATSAPP_PHONE_NUMBER_ID` | Numeric Phone Number ID for the registered sending number (not the displayed phone number) |
| `WHATSAPP_ADMIN_PHONE` | Admin recipient number in international format using digits only, e.g. `919876543210` |
| `WHATSAPP_TEMPLATE_NAME` | Exact approved Utility template name |
| `WHATSAPP_TEMPLATE_LANGUAGE` | Exact template language code, e.g. `en_US` |
| `WHATSAPP_GRAPH_API_VERSION` | A currently supported Meta Graph API version, e.g. `vXX.0` replaced with the version shown in Meta's current documentation |

Save the properties, then deploy a new Apps Script web-app version. Until all six properties are configured, no WhatsApp message is attempted and booking requests continue to work with the admin email notification. After setup, submit one test booking and check the Apps Script execution log and the admin phone. Meta may charge for template messages according to its current pricing.

## 3. Connect the website

Put the deployed `/exec` URL in `js/config.js` as `window.STEPUP_APPOINTMENT_API_URL`. Do not put an administrator password or Google credentials in that file. Then rebuild and deploy the website. Do not publish the website with the URL blank; online slot requests remain disabled until this setup is complete.

For an existing web app deployment, select **Deploy → Manage deployments**, edit the web app deployment, choose **New version**, and deploy the update. Keep the resulting `/exec` URL configured on the website.

## Admin workflow

- New booking requests are saved in `Appointment Requests` as `PENDING` and trigger one admin email plus an immediate patient receipt email. The patient sees the booking ID and private status-check link on the submission page and receives another email after a status decision.
- Change a request's status to `CONFIRMED` to move it to `Confirmed Appointments`; it is removed from `Appointment Requests` and its hold-expiry value is cleared. The patient confirmation email is queued for five minutes later, then sent by the one-minute trigger only if the booking is still `CONFIRMED`. Cancelling while the queue is still `PENDING` cancels the queued confirmation without sending a separate cancellation email. The queue is recorded in `Appointment Confirmation Email Queue`.
- If a request was confirmed by mistake, change its status to `DECLINED` in `Confirmed Appointments`. The booking moves back to `Appointment Requests` as `DECLINED`, its pending confirmation email is cancelled, and the patient receives the decline email. Use this only to undo a mistaken confirmation; use `CANCELLED` for an appointment that was actually confirmed and later cancelled.
- Requests marked `DECLINED`, `CANCELLED`, `EXPIRED`, or `CONFLICT` stay in `Appointment Requests` with that status. Declined, cancelled, and expired requests release the slot.
- To cancel an already-confirmed appointment, change its status to `CANCELLED` in `Confirmed Appointments`; the record stays there for reference and the slot is released.
- After a confirmed session is finished, change its status to `COMPLETED` in `Confirmed Appointments`. The patient receives one optional, honest-feedback email linking to the website review form. Completed appointments cannot be reopened or cancelled through the status dropdown. Attempts and delivery results are recorded in `Appointment Completion Email Log`; if delivery fails, the admin is alerted to contact the patient.
- Review patient-submitted changes in `Appointment Change Requests`. For a rescheduling request, check the preferred time against the schedule, then update the original appointment yourself. For cancellation, update the original booking's status to `CANCELLED`. Mark each request `COMPLETED` or `DECLINED`; the request action alone never changes the booking.
- Reminder attempts and results are recorded in `Appointment Reminder Log`. Check this tab if a patient reports not receiving a reminder; after three failed attempts, the admin is emailed to contact the patient.
- Pending-request alerts are recorded in `Pending Booking Reminder Log`. The daily summary contains the next day's confirmed patient names, phone numbers, visit times and home addresses; keep the admin email account private.
- The patient receives an email when the request is confirmed (after the five-minute grace period), declined, cancelled, cannot be confirmed because the time was taken, or expires. Confirmed emails include an optional Google Calendar link. If an email cannot be sent, the admin receives an alert to contact the patient.
- Patient emails use the display name **Step Up Physio At Home**. Configure `PATIENT_EMAIL_NO_REPLY=true` only for Google Workspace; see the sender limitation above.
- If WhatsApp Cloud API is configured, one Utility template notification is sent to the clinic/admin for each new request; booking failures do not block saving the request.
- If no decision is made within 60 minutes, the time trigger releases the slot within about five minutes.
- WhatsApp patient messages are not sent by this integration.

The installed status-edit and expiry triggers use the same script lock as booking requests. The status-edit trigger blocks moving expired requests or requests whose time has already been taken, and emails the admin to review the conflict.
