# Appointment schedule backend setup

The website's static frontend cannot safely reserve a slot by reading a private Google Sheet directly. This Apps Script provides the availability check, atomic slot hold, admin request email, and patient status emails.

## 1. Add the script to the clinic spreadsheet

1. Open the Google Sheet that should receive booking requests.
2. Select **Extensions → Apps Script**.
3. Replace the editor's `Code.gs` contents with [`Code.gs`](./Code.gs), then save.
4. In **Project Settings**, set the time zone to `Asia/Kolkata`.
5. Select and run `setupAppointmentsSheet`. It prepares `All Details`, `Appointment Requests`, and `Confirmed Appointments`. Review and approve the Sheets, email, and trigger permissions.
6. The booking alert defaults to `bhushanshashiraj74@gmail.com`. If the administrator uses a different address, set `ADMIN_EMAIL` in **Project Settings → Script properties**.

Existing appointment tabs are upgraded by adding a blank `Patient Email` column; their current rows are preserved and copied into the master table. If `All Details` already has other columns or data, the booking table is added to the right rather than overwriting them. Do not delete existing tabs or share the spreadsheet publicly.

## 2. Deploy the web app

1. Select **Deploy → New deployment → Web app**.
2. Set **Execute as** to the spreadsheet owner (the account that can edit the sheet).
3. Set **Who has access** to **Anyone** so the public website can request availability and bookings.
4. Deploy, approve the requested permissions, and copy the web app URL ending in `/exec`.

The public endpoint only exposes which time slots are busy and accepts validated booking requests. The booking form now requires the patient's email so the clinic can send decision updates. New bookings go to `Appointment Requests` and `All Details` as `PENDING`. Pending rows hold a slot for 60 minutes; after expiry, the next availability check marks the row `EXPIRED`, releases it, and emails the patient.

## 3. Connect the website

Put the deployed `/exec` URL in `js/config.js` as `window.STEPUP_APPOINTMENT_API_URL`. Do not put an administrator password or Google credentials in that file. Then rebuild and deploy the website. Do not publish the website with the URL blank; online slot requests remain disabled until this setup is complete.

For an existing web app deployment, select **Deploy → Manage deployments**, edit the web app deployment, choose **New version**, and deploy the update. Keep the resulting `/exec` URL configured on the website.

## Admin workflow

- New booking requests are saved in `Appointment Requests` as `PENDING` and trigger an email containing the patient contact and requested time.
- `All Details` keeps one master row per booking and updates its status and status-change time. Existing request and confirmation rows are copied into it when setup runs.
- Change a request's status to `CONFIRMED` to move it to `Confirmed Appointments`; it is removed from `Appointment Requests` and its hold-expiry value is cleared.
- Change a request to `DECLINED` or `CANCELLED` to release the slot immediately. The request remains in `Appointment Requests`, and `All Details` records its outcome.
- To cancel an already-confirmed appointment, change its status to `CANCELLED` in `Confirmed Appointments`; the record stays there for reference, the slot is released, and `All Details` is updated.
- The patient receives an email when the request is confirmed, declined, cancelled, cannot be confirmed because the time was taken, or expires. If an email cannot be sent, the admin receives an alert to contact the patient.
- If no decision is made within 60 minutes, the slot becomes available again on the next availability check.
- The website does not send automated WhatsApp messages.

The installed status-edit trigger uses the same script lock as booking requests. It blocks moving expired requests or requests whose time has already been taken, and emails the admin to review the conflict.
