# Appointment schedule backend setup

The website's static frontend cannot safely reserve a slot by reading a private Google Sheet directly. This Apps Script provides the availability check, atomic slot hold, pending-request email, and admin status workflow.

## 1. Add the script to the clinic spreadsheet

1. Open the Google Sheet that should receive booking requests.
2. Select **Extensions → Apps Script**.
3. Replace the editor's `Code.gs` contents with [`Code.gs`](./Code.gs), then save.
4. In **Project Settings**, set the time zone to `Asia/Kolkata`.
5. Select and run `setupAppointmentsSheet` once. It creates two tabs in this spreadsheet: `Appointment Requests` and `Confirmed Appointments`. Review and approve the Google Sheets, email, and trigger permissions.
6. The booking alert defaults to `bhushanshashiraj74@gmail.com`. If the administrator uses a different address, set `ADMIN_EMAIL` in **Project Settings → Script properties**.

The script only creates or configures those two named tabs; it does not overwrite your existing tabs or booking data. Do not share the spreadsheet publicly.

## 2. Deploy the web app

1. Select **Deploy → New deployment → Web app**.
2. Set **Execute as** to the spreadsheet owner (the account that can edit the sheet).
3. Set **Who has access** to **Anyone** so the public website can request availability and bookings.
4. Deploy, approve the requested permissions, and copy the web app URL ending in `/exec`.

The public endpoint only exposes which time slots are busy and accepts validated booking requests. New bookings go to `Appointment Requests` as `PENDING`. Pending rows hold a slot for 60 minutes; after expiry, the next availability check marks the row `EXPIRED` and releases it.

## 3. Connect the website

Put the deployed `/exec` URL in `js/config.js` as `window.STEPUP_APPOINTMENT_API_URL`. Do not put an administrator password or Google credentials in that file. Then rebuild and deploy the website. Do not publish the website with the URL blank; online slot requests remain disabled until this setup is complete.

## Admin workflow

- New booking requests are saved in `Appointment Requests` as `PENDING` and trigger an email containing the patient contact and requested time.
- Change a request's status to `CONFIRMED` to move it to `Confirmed Appointments`; it is removed from `Appointment Requests` and its hold-expiry value is cleared.
- Change a request to `DECLINED` or `CANCELLED` to release the slot immediately. Those unapproved requests remain in `Appointment Requests`.
- To cancel an already-confirmed appointment, change its status to `CANCELLED` in `Confirmed Appointments`; the record stays there for reference and the slot is released.
- If no decision is made within 60 minutes, the slot becomes available again on the next availability check.
- When a request is declined, contact the patient directly. The website does not send automated WhatsApp messages.

The installed status-edit trigger uses the same script lock as booking requests. It blocks moving expired requests or requests whose time has already been taken, and emails the admin to review the conflict.
