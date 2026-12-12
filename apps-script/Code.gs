const APPOINTMENT_HOLD_MINUTES = 60;
const APPOINTMENT_REQUESTS_SHEET_NAME = "Appointment Requests";
const APPOINTMENT_CONFIRMED_SHEET_NAME = "Confirmed Appointments";
const APPOINTMENT_CHANGE_REQUESTS_SHEET_NAME = "Appointment Change Requests";
const APPOINTMENT_REMINDER_LOG_SHEET_NAME = "Appointment Reminder Log";
const APPOINTMENT_COMPLETION_LOG_SHEET_NAME = "Appointment Completion Email Log";
const APPOINTMENT_CONFIRMATION_QUEUE_SHEET_NAME = "Appointment Confirmation Email Queue";
const LEGACY_MASTER_SHEET_NAME = "All Details";
const APPOINTMENT_STATUSES = ["PENDING", "CONFIRMED", "DECLINED", "CANCELLED", "EXPIRED", "CONFLICT"];
const CONFIRMED_SHEET_STATUSES = ["CONFIRMED", "CANCELLED", "COMPLETED", "DECLINED"];
const APPOINTMENT_COMPLETION_LOG_HEADERS = ["Booking ID", "Attempted At", "Patient Email", "Status"];
const APPOINTMENT_CONFIRMATION_QUEUE_HEADERS = ["Booking ID", "Scheduled At", "Status", "Updated At"];
const APPOINTMENT_PENDING_ALERT_LOG_SHEET_NAME = "Pending Booking Reminder Log";
const APPOINTMENT_PENDING_ALERT_LOG_HEADERS = ["Booking ID", "Status", "Attempts", "Updated At"];
const APPOINTMENT_CONFIRMATION_DELAY_MINUTES = 5;
const APPOINTMENT_PENDING_ALERT_AFTER_MINUTES = 30;
const APPOINTMENT_CHANGE_REQUEST_HEADERS = [
  "Request ID", "Booking ID", "Requested At", "Patient Email", "Request Type",
  "Current Date", "Current Time", "Preferred Date", "Preferred Time", "Status"
];
const APPOINTMENT_REMINDER_HEADERS = [
  "Reminder Key", "Booking ID", "Appointment Date", "Slot Key", "Status", "Attempts", "Updated At"
];
const APPOINTMENT_REMINDER_WINDOW_HOURS = 24;
const APPOINTMENT_HEADERS = [
  "Booking ID", "Created At", "Patient Name", "Phone", "Patient Email", "Condition / Service",
  "Concern Duration", "Pain Level", "Appointment Date", "Slot Key", "Time Slot",
  "Home Address", "Map Link", "Plan", "Status", "Hold Expires At", "Status Token"
];
const LEGACY_APPOINTMENT_HEADERS = [
  "Booking ID", "Created At", "Patient Name", "Phone", "Condition / Service",
  "Concern Duration", "Pain Level", "Appointment Date", "Slot Key", "Time Slot",
  "Home Address", "Map Link", "Plan", "Status", "Hold Expires At"
];
const CONFIRMED_HEADERS = APPOINTMENT_HEADERS.concat(["Confirmed At"]);
const LEGACY_CONFIRMED_HEADERS = LEGACY_APPOINTMENT_HEADERS.concat(["Confirmed At"]);
const BOOKING_ID_INDEX = APPOINTMENT_HEADERS.indexOf("Booking ID");
const DATE_INDEX = APPOINTMENT_HEADERS.indexOf("Appointment Date");
const SLOT_KEY_INDEX = APPOINTMENT_HEADERS.indexOf("Slot Key");
const SLOT_LABEL_INDEX = APPOINTMENT_HEADERS.indexOf("Time Slot");
const STATUS_INDEX = APPOINTMENT_HEADERS.indexOf("Status");
const HOLD_EXPIRES_INDEX = APPOINTMENT_HEADERS.indexOf("Hold Expires At");
const EMAIL_INDEX = APPOINTMENT_HEADERS.indexOf("Patient Email");
const STATUS_TOKEN_INDEX = APPOINTMENT_HEADERS.indexOf("Status Token");
const STATUS_COLUMN = STATUS_INDEX + 1;
const APPOINTMENT_SLOTS = [
  ["08:00-09:00", "8:00 AM - 9:00 AM"],
  ["09:00-10:00", "9:00 AM - 10:00 AM"],
  ["10:00-11:00", "10:00 AM - 11:00 AM"],
  ["11:00-12:00", "11:00 AM - 12:00 PM"],
  ["12:00-13:00", "12:00 PM - 1:00 PM"],
  ["13:00-14:00", "1:00 PM - 2:00 PM"],
  ["14:00-15:00", "2:00 PM - 3:00 PM"],
  ["15:00-16:00", "3:00 PM - 4:00 PM"],
  ["16:00-17:00", "4:00 PM - 5:00 PM"],
  ["17:00-18:00", "5:00 PM - 6:00 PM"],
  ["18:00-19:00", "6:00 PM - 7:00 PM"],
  ["19:00-20:00", "7:00 PM - 8:00 PM"],
  ["20:00-20:30", "8:00 PM - 8:30 PM"]
];

function setupAppointmentsSheet() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) {
    throw new Error("Open this script from the clinic's Google Sheet before running setup.");
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    spreadsheet.setSpreadsheetTimeZone("Asia/Kolkata");
    PropertiesService.getScriptProperties().setProperty("SPREADSHEET_ID", spreadsheet.getId());

    const requestsSheet = getOrCreateAppointmentSheet_(
      spreadsheet, APPOINTMENT_REQUESTS_SHEET_NAME, APPOINTMENT_HEADERS
    );
    const confirmedSheet = getOrCreateAppointmentSheet_(
      spreadsheet, APPOINTMENT_CONFIRMED_SHEET_NAME, CONFIRMED_HEADERS
    );
    const legacyMaster = spreadsheet.getSheetByName(LEGACY_MASTER_SHEET_NAME);
    if (legacyMaster) spreadsheet.deleteSheet(legacyMaster);
    formatAppointmentSheet_(requestsSheet, APPOINTMENT_HEADERS, false);
    formatAppointmentSheet_(confirmedSheet, CONFIRMED_HEADERS, true);

    const statusRule = SpreadsheetApp.newDataValidation()
      .requireValueInList(APPOINTMENT_STATUSES, true)
      .setAllowInvalid(false)
      .build();
    requestsSheet.getRange(2, STATUS_COLUMN, Math.max(requestsSheet.getMaxRows() - 1, 1), 1).setDataValidation(statusRule);
    const confirmedStatusRule = SpreadsheetApp.newDataValidation()
      .requireValueInList(CONFIRMED_SHEET_STATUSES, true)
      .setAllowInvalid(false)
      .build();
    confirmedSheet.getRange(2, STATUS_COLUMN, Math.max(confirmedSheet.getMaxRows() - 1, 1), 1)
      .setDataValidation(confirmedStatusRule);
    const hasEditTrigger = ScriptApp.getProjectTriggers().some((trigger) =>
      trigger.getHandlerFunction() === "handleAppointmentStatusEdit"
    );
    if (!hasEditTrigger) {
      ScriptApp.newTrigger("handleAppointmentStatusEdit")
        .forSpreadsheet(spreadsheet)
        .onEdit()
        .create();
    }
    const hasExpiryTrigger = ScriptApp.getProjectTriggers().some((trigger) =>
      trigger.getHandlerFunction() === "expirePendingAppointmentRequests"
    );
    if (!hasExpiryTrigger) {
      ScriptApp.newTrigger("expirePendingAppointmentRequests")
        .timeBased()
        .everyMinutes(5)
        .create();
    }
    ensureAppointmentAutomationTriggers_();
    return "Appointment Requests and Confirmed Appointments tabs are ready; the All Details tab was removed.";
  } finally {
    lock.releaseLock();
  }
}

function enableCompletedAppointmentStatus() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) {
    throw new Error("Open this script from the clinic's Google Sheet before running this helper.");
  }
  const confirmedSheet = spreadsheet.getSheetByName(APPOINTMENT_CONFIRMED_SHEET_NAME);
  if (!confirmedSheet) {
    throw new Error('The "' + APPOINTMENT_CONFIRMED_SHEET_NAME + '" tab was not found.');
  }
  const headers = confirmedSheet.getRange(1, 1, 1, CONFIRMED_HEADERS.length).getDisplayValues()[0];
  const previousHeaders = CONFIRMED_HEADERS.slice(0, -2).concat(["Confirmed At"]);
  const hasCurrentHeaders = CONFIRMED_HEADERS.every((header, index) => headers[index] === header);
  const hasPreviousHeaders = previousHeaders.every((header, index) => headers[index] === header);
  if (!hasCurrentHeaders && !hasPreviousHeaders) {
    throw new Error("The confirmed appointments columns do not match the expected layout.");
  }
  const statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(CONFIRMED_SHEET_STATUSES, true)
    .setAllowInvalid(false)
    .build();
  confirmedSheet.getRange(2, STATUS_COLUMN, Math.max(confirmedSheet.getMaxRows() - 1, 1), 1)
    .setDataValidation(statusRule);
  confirmedSheet.getRange(1, STATUS_COLUMN).setNote(
    "Set to DECLINED to undo an accidental confirmation and return the booking to Appointment Requests. Set to COMPLETED only after the session is finished. Completed appointments cannot be reopened or cancelled."
  );
  return 'The Confirmed Appointments status dropdown now includes "DECLINED" and "COMPLETED".';
}

function enablePrivateBookingReferences() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) {
    throw new Error("Open this script from the clinic's Google Sheet before running this helper.");
  }
  const requestsSheet = spreadsheet.getSheetByName(APPOINTMENT_REQUESTS_SHEET_NAME);
  const confirmedSheet = spreadsheet.getSheetByName(APPOINTMENT_CONFIRMED_SHEET_NAME);
  if (!requestsSheet || !confirmedSheet) {
    throw new Error("The appointment request and confirmed tabs must exist before upgrading booking references.");
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const previousRequestHeaders = APPOINTMENT_HEADERS.slice(0, -1);
    const previousConfirmedHeaders = previousRequestHeaders.concat(["Confirmed At"]);
    ensureStatusTokenColumn_(requestsSheet, previousRequestHeaders, APPOINTMENT_HEADERS, false);
    ensureStatusTokenColumn_(confirmedSheet, previousConfirmedHeaders, CONFIRMED_HEADERS, true);
    return "Private booking references are enabled. Existing bookings and their IDs were preserved.";
  } finally {
    lock.releaseLock();
  }
}

function ensureStatusTokenColumn_(sheet, previousHeaders, currentHeaders, insertBeforeConfirmedAt) {
  const currentValues = sheet.getRange(1, 1, 1, currentHeaders.length).getDisplayValues()[0];
  if (currentHeaders.every((header, index) => currentValues[index] === header)) return;

  const previousValues = sheet.getRange(1, 1, 1, previousHeaders.length).getDisplayValues()[0];
  if (!previousHeaders.every((header, index) => previousValues[index] === header)) {
    throw new Error('The "' + sheet.getName() + '" tab columns do not match the expected layout.');
  }

  const statusTokenColumn = insertBeforeConfirmedAt
    ? previousHeaders.length
    : previousHeaders.length + 1;
  if (insertBeforeConfirmedAt) {
    sheet.insertColumnBefore(statusTokenColumn);
  } else {
    sheet.insertColumnAfter(previousHeaders.length);
  }
  sheet.getRange(1, statusTokenColumn).setValue("Status Token");
}

function formatAppointmentSheet_(sheet, headers, isConfirmedSheet) {
  const widths = {
    "Booking ID": 180,
    "Created At": 155,
    "Patient Name": 160,
    "Phone": 130,
    "Patient Email": 220,
    "Condition / Service": 220,
    "Concern Duration": 145,
    "Pain Level": 110,
    "Appointment Date": 120,
    "Slot Key": 120,
    "Time Slot": 160,
    "Home Address": 280,
    "Map Link": 110,
    "Plan": 180,
    "Status": 125,
    "Hold Expires At": 165,
    "Confirmed At": 165
  };
  const headerRange = sheet.getRange(1, 1, 1, headers.length);
  headerRange
    .setBackground("#0f766e")
    .setFontColor("#ffffff")
    .setFontWeight("bold")
    .setWrap(true);
  sheet.setFrozenRows(1);
  headers.forEach((header, index) => sheet.setColumnWidth(index + 1, widths[header] || 140));
  ["Created At", "Hold Expires At", "Confirmed At"].forEach((header) => {
    const column = headers.indexOf(header) + 1;
    if (column > 0) sheet.getRange(2, column, sheet.getMaxRows() - 1, 1).setNumberFormat("yyyy-mm-dd hh:mm");
  });
  const appointmentDateColumn = headers.indexOf("Appointment Date") + 1;
  if (appointmentDateColumn > 0) {
    sheet.getRange(2, appointmentDateColumn, sheet.getMaxRows() - 1, 1).setNumberFormat("yyyy-mm-dd");
  }
  ["Condition / Service", "Home Address", "Plan"].forEach((header) => {
    const column = headers.indexOf(header) + 1;
    if (column > 0) sheet.getRange(2, column, sheet.getMaxRows() - 1, 1).setWrap(true);
  });
  const statusColumn = headers.indexOf("Status") + 1;
  sheet.getRange(1, statusColumn).setNote(isConfirmedSheet
    ? "Change to DECLINED to undo an accidental confirmation and return the booking to Appointment Requests. Use CANCELLED for a confirmed booking that is cancelled, or COMPLETED after the session."
    : "Set a pending request to CONFIRMED, DECLINED, or CANCELLED. Pending holds expire automatically after 60 minutes.");
  if (!sheet.getFilter()) {
    sheet.getRange(1, 1, sheet.getMaxRows(), headers.length).createFilter();
  }
  const statusRange = sheet.getRange(2, statusColumn, sheet.getMaxRows() - 1, 1);
  const statusColors = [
    ["PENDING", "#fef3c7", "#92400e"],
    ["CONFIRMED", "#dcfce7", "#166534"],
    ["DECLINED", "#fee2e2", "#991b1b"],
    ["CANCELLED", "#e2e8f0", "#334155"],
    ["COMPLETED", "#ccfbf1", "#115e59"],
    ["EXPIRED", "#f1f5f9", "#475569"],
    ["CONFLICT", "#ffedd5", "#9a3412"]
  ];
  const rules = statusColors
    .filter(([status]) => !isConfirmedSheet || status === "CONFIRMED" || status === "CANCELLED" || status === "COMPLETED" || status === "DECLINED")
    .map(([status, background, color]) => SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo(status)
      .setBackground(background)
      .setFontColor(color)
      .setRanges([statusRange])
      .build());
  if (sheet.getConditionalFormatRules().length === 0) sheet.setConditionalFormatRules(rules);
}

function expirePendingAppointmentRequests() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    ensureAppointmentAutomationTriggers_();
    const sheets = getAppointmentSheets_();
    expirePendingRows_(sheets.requests, readAppointments_(sheets.requests), new Date());
  } finally {
    lock.releaseLock();
  }
  sendOneAppointmentReminder_(new Date());
  sendPendingBookingReminder_(new Date());
}

function ensureAppointmentAutomationTriggers_() {
  ensureDelayedConfirmationEmailTrigger_();
  const hasDailySummaryTrigger = ScriptApp.getProjectTriggers().some((trigger) =>
    trigger.getHandlerFunction() === "sendTomorrowAppointmentSummary"
  );
  if (!hasDailySummaryTrigger) {
    ScriptApp.newTrigger("sendTomorrowAppointmentSummary")
      .timeBased()
      .everyDays(1)
      .atHour(18)
      .inTimezone("Asia/Kolkata")
      .create();
  }
}

function ensureDelayedConfirmationEmailTrigger_() {
  const hasTrigger = ScriptApp.getProjectTriggers().some((trigger) =>
    trigger.getHandlerFunction() === "sendDueConfirmationEmails"
  );
  if (!hasTrigger) {
    ScriptApp.newTrigger("sendDueConfirmationEmails")
      .timeBased()
      .everyMinutes(1)
      .create();
  }
}

function queueAppointmentConfirmationEmail_(spreadsheet, bookingId, now) {
  ensureAppointmentAutomationTriggers_();
  const queueSheet = getOrCreateAuxiliarySheet_(
    spreadsheet,
    APPOINTMENT_CONFIRMATION_QUEUE_SHEET_NAME,
    APPOINTMENT_CONFIRMATION_QUEUE_HEADERS
  );
  const lastRow = queueSheet.getLastRow();
  if (lastRow > 1) {
    const alreadyQueued = queueSheet.getRange(
      2, 1, lastRow - 1, APPOINTMENT_CONFIRMATION_QUEUE_HEADERS.length
    ).getValues().some((row) =>
      String(row[0] || "") === bookingId &&
      ["PENDING", "SENDING"].includes(String(row[2] || "").toUpperCase())
    );
    if (alreadyQueued) return;
  }
  const scheduledAt = new Date(now.getTime() + APPOINTMENT_CONFIRMATION_DELAY_MINUTES * 60 * 1000);
  queueSheet.getRange(lastRow + 1, 1, 1, APPOINTMENT_CONFIRMATION_QUEUE_HEADERS.length)
    .setValues([[bookingId, scheduledAt, "PENDING", now]]);
}

function cancelPendingConfirmationEmail_(spreadsheet, bookingId, now) {
  const queueSheet = spreadsheet.getSheetByName(APPOINTMENT_CONFIRMATION_QUEUE_SHEET_NAME);
  if (!queueSheet) return false;
  getOrCreateAuxiliarySheet_(
    spreadsheet,
    APPOINTMENT_CONFIRMATION_QUEUE_SHEET_NAME,
    APPOINTMENT_CONFIRMATION_QUEUE_HEADERS
  );
  const lastRow = queueSheet.getLastRow();
  if (lastRow < 2) return false;
  let cancelled = false;
  queueSheet.getRange(2, 1, lastRow - 1, APPOINTMENT_CONFIRMATION_QUEUE_HEADERS.length)
    .getValues()
    .forEach((row, index) => {
      if (String(row[0] || "") !== bookingId ||
          String(row[2] || "").toUpperCase() !== "PENDING") return;
      queueSheet.getRange(index + 2, 3).setValue("CANCELLED");
      queueSheet.getRange(index + 2, 4).setValue(now);
      cancelled = true;
    });
  return cancelled;
}

function sendDueConfirmationEmails() {
  const lock = LockService.getScriptLock();
  const jobs = [];
  const adminAlerts = [];
  let queueSheet;
  lock.waitLock(10000);
  try {
    const sheets = getAppointmentSheets_();
    queueSheet = getOrCreateAuxiliarySheet_(
      sheets.confirmed.getParent(),
      APPOINTMENT_CONFIRMATION_QUEUE_SHEET_NAME,
      APPOINTMENT_CONFIRMATION_QUEUE_HEADERS
    );
    const now = new Date();
    const lastRow = queueSheet.getLastRow();
    if (lastRow < 2) return;
    const queueRows = queueSheet.getRange(
      2, 1, lastRow - 1, APPOINTMENT_CONFIRMATION_QUEUE_HEADERS.length
    ).getValues();
    const seenBookingIds = new Set();
    queueRows.forEach((row, index) => {
      const queueRow = index + 2;
      const bookingId = String(row[0] || "");
      if (!bookingId || String(row[2] || "").toUpperCase() !== "PENDING") return;
      if (seenBookingIds.has(bookingId)) {
        queueSheet.getRange(queueRow, 3).setValue("CANCELLED");
        queueSheet.getRange(queueRow, 4).setValue(now);
        return;
      }
      seenBookingIds.add(bookingId);
      const scheduledAt = row[1] instanceof Date ? row[1].getTime() : new Date(row[1]).getTime();
      if (!Number.isFinite(scheduledAt)) {
        queueSheet.getRange(queueRow, 3).setValue("FAILED");
        queueSheet.getRange(queueRow, 4).setValue(now);
        adminAlerts.push("A delayed confirmation email has an invalid scheduled time. Check the Appointment Confirmation Email Queue tab.");
        return;
      }
      if (scheduledAt > now.getTime()) return;

      const record = findBookingRecord_(sheets, bookingId);
      if (!record || record.sheet !== sheets.confirmed ||
          String(record.values[STATUS_INDEX] || "").toUpperCase() !== "CONFIRMED") {
        queueSheet.getRange(queueRow, 3).setValue("CANCELLED");
        queueSheet.getRange(queueRow, 4).setValue(now);
        return;
      }
      queueSheet.getRange(queueRow, 3).setValue("SENDING");
      queueSheet.getRange(queueRow, 4).setValue(now);
      jobs.push({ booking: bookingFromRow_(record.values), queueRow: queueRow });
    });
  } finally {
    lock.releaseLock();
  }

  adminAlerts.forEach((message) => sendAdminStatusAlert_(message));
  jobs.forEach((job) => {
    const emailSent = notifyPatient_(job.booking, "CONFIRMED");
    let logError = "";
    lock.waitLock(10000);
    try {
      queueSheet.getRange(job.queueRow, 3).setValue(emailSent ? "SENT" : "FAILED");
      queueSheet.getRange(job.queueRow, 4).setValue(new Date());
    } catch (error) {
      logError = safeMessage_(error);
      console.error("Could not update the confirmation email queue: " + logError);
    } finally {
      lock.releaseLock();
    }
    if (!emailSent) {
      sendAdminStatusAlert_(
        "A confirmed appointment email could not be sent. Please contact the patient directly."
      );
    } else if (logError) {
      sendAdminStatusAlert_(
        "A confirmation email was sent, but its queue status could not be updated. Check the Appointment Confirmation Email Queue tab."
      );
    }
  });
}

function sendPendingBookingReminder_(now) {
  const lock = LockService.getScriptLock();
  const dueBookings = [];
  let reminderLogSheet;
  lock.waitLock(10000);
  try {
    const sheets = getAppointmentSheets_();
    reminderLogSheet = getOrCreateAuxiliarySheet_(
      sheets.requests.getParent(),
      APPOINTMENT_PENDING_ALERT_LOG_SHEET_NAME,
      APPOINTMENT_PENDING_ALERT_LOG_HEADERS
    );
    const logByBookingId = new Map();
    const lastLogRow = reminderLogSheet.getLastRow();
    if (lastLogRow > 1) {
      reminderLogSheet.getRange(2, 1, lastLogRow - 1, APPOINTMENT_PENDING_ALERT_LOG_HEADERS.length)
        .getValues()
        .forEach((row, index) => {
          logByBookingId.set(String(row[0] || ""), {
            rowNumber: index + 2,
            status: String(row[1] || "").toUpperCase(),
            attempts: Number(row[2] || 0),
            updatedAt: row[3]
          });
        });
    }

    const lastRequestRow = sheets.requests.getLastRow();
    if (lastRequestRow < 2) return;
    const requestRows = sheets.requests.getRange(
      2, 1, lastRequestRow - 1, APPOINTMENT_HEADERS.length
    ).getValues();
    const reminderAgeMs = APPOINTMENT_PENDING_ALERT_AFTER_MINUTES * 60 * 1000;
    const retryDelayMs = 5 * 60 * 1000;
    requestRows.forEach((row) => {
      const bookingId = String(row[BOOKING_ID_INDEX] || "");
      if (!bookingId || String(row[STATUS_INDEX] || "").toUpperCase() !== "PENDING") return;
      const createdAt = row[1] instanceof Date ? row[1].getTime() : new Date(row[1]).getTime();
      const expiresAt = row[HOLD_EXPIRES_INDEX] instanceof Date
        ? row[HOLD_EXPIRES_INDEX].getTime()
        : new Date(row[HOLD_EXPIRES_INDEX]).getTime();
      if (!Number.isFinite(createdAt) || !Number.isFinite(expiresAt) ||
          now.getTime() - createdAt < reminderAgeMs || expiresAt <= now.getTime()) return;

      const existing = logByBookingId.get(bookingId);
      if (existing && (existing.status === "SENT" || existing.status === "FAILED")) return;
      const lastAttempt = existing ? new Date(existing.updatedAt).getTime() : 0;
      if (existing && existing.status === "SENDING" && Number.isFinite(lastAttempt) &&
          now.getTime() - lastAttempt < 10 * 60 * 1000) return;
      if (existing && existing.status === "RETRY" && Number.isFinite(lastAttempt) &&
          now.getTime() - lastAttempt < retryDelayMs) return;

      const attempts = existing ? existing.attempts : 0;
      if (attempts >= 3) {
        if (existing) {
          reminderLogSheet.getRange(existing.rowNumber, 2).setValue("FAILED");
          reminderLogSheet.getRange(existing.rowNumber, 4).setValue(now);
        }
        return;
      }

      const nextAttempt = attempts + 1;
      const logRow = existing ? existing.rowNumber : reminderLogSheet.getLastRow() + 1;
      reminderLogSheet.getRange(logRow, 1, 1, APPOINTMENT_PENDING_ALERT_LOG_HEADERS.length)
        .setValues([[bookingId, "SENDING", nextAttempt, now]]);
      logByBookingId.set(bookingId, {
        rowNumber: logRow,
        status: "SENDING",
        attempts: nextAttempt,
        updatedAt: now
      });
      dueBookings.push({ row: row, logRow: logRow, attempts: nextAttempt });
    });
  } finally {
    lock.releaseLock();
  }
  if (!dueBookings.length) return;

  const body = [
    "These appointment requests are still pending and their 60-minute holds are approaching expiry.",
    "Please review each request in the Appointment Requests tab.",
    "",
    dueBookings.map((item, index) => {
      const row = item.row;
      const expiry = new Date(row[HOLD_EXPIRES_INDEX]);
      return [
        (index + 1) + ". Booking ID: " + String(row[BOOKING_ID_INDEX] || ""),
        "Patient: " + String(row[2] || ""),
        "Phone: " + String(row[3] || ""),
        "Requested visit: " + dateCellString_(row[DATE_INDEX]) + ", " + String(row[SLOT_LABEL_INDEX] || ""),
        "Hold expires: " + Utilities.formatDate(expiry, "Asia/Kolkata", "dd MMM yyyy, hh:mm a")
      ].join("\n");
    }).join("\n\n"),
    "",
    "This is an admin reminder only; the patient has not been sent a confirmation."
  ].join("\n");
  const sent = sendAdminOperationsEmail_(
    "Reminder: appointment requests still pending",
    body
  );
  const followUpNeeded = !sent && dueBookings.some((item) => item.attempts >= 3);

  lock.waitLock(10000);
  try {
    dueBookings.forEach((item) => {
      const status = sent ? "SENT" : item.attempts >= 3 ? "FAILED" : "RETRY";
      reminderLogSheet.getRange(item.logRow, 2).setValue(status);
      reminderLogSheet.getRange(item.logRow, 4).setValue(new Date());
    });
  } finally {
    lock.releaseLock();
  }
  if (followUpNeeded) {
    sendAdminStatusAlert_(
      "A pending-booking reminder email could not be sent after three attempts. Check the Pending Booking Reminder Log and review pending requests."
    );
  }
}

function sendTomorrowAppointmentSummary() {
  const lock = LockService.getScriptLock();
  let summaryDate;
  let appointments = [];
  lock.waitLock(10000);
  try {
    const sheets = getAppointmentSheets_();
    summaryDate = Utilities.formatDate(
      new Date(Date.now() + 24 * 60 * 60 * 1000),
      "Asia/Kolkata",
      "yyyy-MM-dd"
    );
    const lastRow = sheets.confirmed.getLastRow();
    if (lastRow < 2) return;
    appointments = sheets.confirmed.getRange(
      2, 1, lastRow - 1, APPOINTMENT_HEADERS.length
    ).getValues()
      .filter((row) =>
        String(row[STATUS_INDEX] || "").toUpperCase() === "CONFIRMED" &&
        dateCellString_(row[DATE_INDEX]) === summaryDate
      )
      .sort((left, right) => String(left[SLOT_KEY_INDEX] || "").localeCompare(String(right[SLOT_KEY_INDEX] || "")));
  } finally {
    lock.releaseLock();
  }
  if (!appointments.length) return;

  const addressIndex = APPOINTMENT_HEADERS.indexOf("Home Address");
  const body = [
    "Confirmed home physiotherapy appointments for " + summaryDate + ":",
    "",
    appointments.map((row, index) => [
      (index + 1) + ". " + String(row[2] || ""),
      "Time: " + String(row[SLOT_LABEL_INDEX] || ""),
      "Phone: " + String(row[3] || ""),
      "Address: " + String(row[addressIndex] || ""),
      "Booking ID: " + String(row[BOOKING_ID_INDEX] || "")
    ].join("\n")).join("\n\n")
  ].join("\n");
  if (!sendAdminOperationsEmail_(
    "Tomorrow's confirmed appointment schedule — " + summaryDate,
    body
  )) {
    sendAdminStatusAlert_("The daily appointment schedule email could not be sent. Please check the Apps Script execution log.");
  }
}

function getOrCreateAuxiliarySheet_(spreadsheet, sheetName, headers) {
  let sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length)
      .setBackground("#0f766e")
      .setFontColor("#ffffff")
      .setFontWeight("bold")
      .setWrap(true);
    sheet.getRange(1, 1, sheet.getMaxRows(), headers.length).createFilter();
  } else {
    const currentHeaders = sheet.getRange(1, 1, 1, headers.length).getDisplayValues()[0];
    if (headers.some((header, index) => currentHeaders[index] !== header)) {
      throw new Error('The "' + sheetName + '" tab already contains different columns.');
    }
  }
  return sheet;
}

function sendOneAppointmentReminder_(now) {
  const lock = LockService.getScriptLock();
  let reminderJob = null;
  let reminderNeedsAdminFollowUp = false;
  let logSheet;
  let reminderLogRow;

  lock.waitLock(10000);
  try {
    const properties = PropertiesService.getScriptProperties();
    const spreadsheet = SpreadsheetApp.openById(properties.getProperty("SPREADSHEET_ID"));
    const sheets = getAppointmentSheets_();
    logSheet = getOrCreateAuxiliarySheet_(
      spreadsheet,
      APPOINTMENT_REMINDER_LOG_SHEET_NAME,
      APPOINTMENT_REMINDER_HEADERS
    );
    const logByKey = new Map();
    const lastLogRow = logSheet.getLastRow();
    if (lastLogRow > 1) {
      logSheet.getRange(2, 1, lastLogRow - 1, APPOINTMENT_REMINDER_HEADERS.length)
        .getValues()
        .forEach((row, index) => {
          logByKey.set(String(row[0] || ""), {
            rowNumber: index + 2,
            status: String(row[4] || "").toUpperCase(),
            attempts: Number(row[5] || 0),
            updatedAt: row[6]
          });
        });
    }

    const lastConfirmedRow = sheets.confirmed.getLastRow();
    if (lastConfirmedRow < 2) return;
    const confirmedRows = sheets.confirmed.getRange(
      2, 1, lastConfirmedRow - 1, APPOINTMENT_HEADERS.length
    ).getValues();
    const retryDelayMs = 15 * 60 * 1000;
    const reminderWindowMs = APPOINTMENT_REMINDER_WINDOW_HOURS * 60 * 60 * 1000;

    for (const row of confirmedRows) {
      if (String(row[STATUS_INDEX] || "").toUpperCase() !== "CONFIRMED") continue;
      const booking = bookingFromRow_(row);
      if (!booking.email) continue;
      const appointmentStart = appointmentStartDate_(booking.date, booking.slotKey);
      if (!appointmentStart) continue;
      const timeUntilAppointment = appointmentStart.getTime() - now.getTime();
      if (timeUntilAppointment <= 0 || timeUntilAppointment > reminderWindowMs) continue;

      const reminderKey = [booking.id, booking.date, booking.slotKey].join("|");
      const existing = logByKey.get(reminderKey);
      if (existing && (existing.status === "SENT" || existing.status === "FAILED")) continue;
      const lastAttempt = existing ? new Date(existing.updatedAt).getTime() : 0;
      if (existing && Number.isFinite(lastAttempt) &&
          now.getTime() - lastAttempt < retryDelayMs) {
        continue;
      }
      const attempts = existing ? existing.attempts : 0;
      if (attempts >= 3) {
        logSheet.getRange(existing.rowNumber, 5).setValue("FAILED");
        reminderNeedsAdminFollowUp = true;
        break;
      }

      const nextAttempt = attempts + 1;
      const logValues = [
        reminderKey, booking.id, booking.date, booking.slotKey,
        "SENDING", nextAttempt, now
      ];
      reminderLogRow = existing ? existing.rowNumber : logSheet.getLastRow() + 1;
      logSheet.getRange(reminderLogRow, 1, 1, logValues.length).setValues([logValues]);
      reminderJob = { booking: booking, attempts: nextAttempt };
      break;
    }
  } finally {
    lock.releaseLock();
  }

  if (reminderNeedsAdminFollowUp) {
    sendAdminStatusAlert_(
      "A confirmed appointment reminder could not be emailed after three attempts. Please contact the patient."
    );
    return;
  }
  if (!reminderJob) return;

  const sent = notifyPatientReminder_(reminderJob.booking);
  const status = sent ? "SENT" : reminderJob.attempts >= 3 ? "FAILED" : "RETRY";
  lock.waitLock(10000);
  try {
    logSheet.getRange(reminderLogRow, 5, 1, 3)
      .setValues([[status, reminderJob.attempts, new Date()]]);
  } finally {
    lock.releaseLock();
  }
  if (!sent && status === "FAILED") {
    sendAdminStatusAlert_(
      "A confirmed appointment reminder could not be emailed after three attempts. Please contact the patient."
    );
  }
}

function appointmentStartDate_(date, slotKey) {
  const dateParts = String(date || "").split("-").map(Number);
  const timeParts = String(slotKey || "").split("-")[0].split(":").map(Number);
  if (dateParts.length !== 3 || timeParts.length !== 2 ||
      !dateParts.every(Number.isFinite) || !timeParts.every(Number.isFinite) ||
      timeParts[0] > 23 || timeParts[1] > 59) {
    return null;
  }
  return new Date(dateParts[0], dateParts[1] - 1, dateParts[2], timeParts[0], timeParts[1]);
}

function getOrCreateAppointmentSheet_(spreadsheet, sheetName, headers) {
  let sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) sheet = spreadsheet.insertSheet(sheetName);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  } else {
    const legacyHeaders = sheetName === APPOINTMENT_CONFIRMED_SHEET_NAME
      ? LEGACY_CONFIRMED_HEADERS
      : LEGACY_APPOINTMENT_HEADERS;
    const legacyValues = sheet.getRange(1, 1, 1, legacyHeaders.length).getDisplayValues()[0];
    if (legacyHeaders.every((header, index) => legacyValues[index] === header)) {
      sheet.insertColumnBefore(5);
      sheet.getRange(1, 5).setValue("Patient Email");
    }
    const currentHeaders = sheet.getRange(1, 1, 1, headers.length).getDisplayValues()[0];
    if (headers.some((header, index) => currentHeaders[index] !== header)) {
      throw new Error('The "' + sheetName + '" tab already contains different columns. Rename it or create a blank tab with that name.');
    }
  }
  return sheet;
}

function doGet(event) {
  const parameters = event && event.parameter ? event.parameter : {};
  const callback = String(parameters.callback || "");
  if (!/^stepUpAvailabilityCallback_[a-f0-9]{16}$/.test(callback)) {
    return ContentService.createTextOutput("Invalid availability callback.")
      .setMimeType(ContentService.MimeType.TEXT);
  }

  let result;
  try {
    if (parameters.action !== "availability") throw new Error("Unsupported action.");
    const date = validateDate_(String(parameters.date || ""));
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sheets = getAppointmentSheets_();
      const requestRows = readAppointments_(sheets.requests);
      const confirmedRows = readAppointments_(sheets.confirmed);
      const now = new Date();
      expirePendingRows_(sheets.requests, requestRows, now);
      const slots = availableSlotsForDate_(date, requestRows, confirmedRows, now);
      result = {
        ok: true,
        date: date,
        holdMinutes: APPOINTMENT_HOLD_MINUTES,
        slots: slots,
        suggestions: slots.length
          ? []
          : findNearbyAvailableDates_(date, requestRows, confirmedRows, now)
      };
    } finally {
      lock.releaseLock();
    }
  } catch (error) {
    result = { ok: false, error: safeMessage_(error) };
  }

  return ContentService.createTextOutput(callback + "(" + JSON.stringify(result) + ");")
    .setMimeType(ContentService.MimeType.JAVASCRIPT);
}

function doPost(event) {
  const parameters = event && event.parameter ? event.parameter : {};
  const requestId = String(parameters.requestId || "");
  const action = String(parameters.action || "booking");
  let result;
  try {
    const payload = JSON.parse(String(parameters.payload || "{}"));
    if (action === "status") {
      result = lookupBookingStatus_(payload);
    } else if (action === "changeRequest") {
      if (parameters.website) throw new Error("Invalid request.");
      result = submitBookingChangeRequest_(payload);
    } else if (action === "booking") {
      if (parameters.website) throw new Error("Invalid request.");
      result = reserveAppointment_(payload);
      if (result.ok) {
        result.patientReceiptSent = notifyPatientBookingReceipt_(result.booking);
        result.notificationSent = notifyAdmin_(result.booking);
        result.whatsappNotification = notifyAdminWhatsApp_(result.booking);
        result.bookingId = result.booking.id;
        result.bookingStatusToken = result.booking.statusToken;
        delete result.booking;
      }
    } else {
      throw new Error("Unsupported action.");
    }
  } catch (error) {
    result = { ok: false, error: safeMessage_(error) };
  }

  const message = JSON.stringify({
    source: "stepup-appointment-api",
    requestId: requestId,
    result: result
  }).replace(/</g, "\\u003c");
  const html = '<!doctype html><meta charset="utf-8"><script>window.top.postMessage(' +
    message + ', "*");</script>';
  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function availableSlotsForDate_(date, requestRows, confirmedRows, now) {
  const busySlots = new Set();
  requestRows.forEach((row) => {
    if (row.status === "PENDING" && row.date === date) busySlots.add(row.slotKey);
  });
  confirmedRows.forEach((row) => {
    if (row.status === "CONFIRMED" && row.date === date) busySlots.add(row.slotKey);
  });
  return APPOINTMENT_SLOTS
    .filter((slot) => !busySlots.has(slot[0]) && isSlotInFuture_(date, slot[0], now))
    .map((slot) => ({ value: slot[0], label: slot[1] }));
}

function findNearbyAvailableDates_(date, requestRows, confirmedRows, now) {
  const parts = date.split("-").map(Number);
  const suggestions = [];
  for (let offset = 1; offset <= 14 && suggestions.length < 3; offset += 1) {
    const candidate = new Date(parts[0], parts[1] - 1, parts[2] + offset);
    const candidateDate = Utilities.formatDate(candidate, Session.getScriptTimeZone(), "yyyy-MM-dd");
    const slots = availableSlotsForDate_(candidateDate, requestRows, confirmedRows, now);
    if (slots.length) suggestions.push({ date: candidateDate, slotCount: slots.length });
  }
  return suggestions;
}

function reserveAppointment_(input) {
  const booking = validateBooking_(input);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheets = getAppointmentSheets_();
    const rows = readAppointments_(sheets.requests);
    const confirmedRows = readAppointments_(sheets.confirmed);
    const now = new Date();
    expirePendingRows_(sheets.requests, rows, now);
    const isBusy = rows.concat(confirmedRows).some((row) =>
      row.date === booking.date &&
      row.slotKey === booking.slotKey &&
      (row.status === "PENDING" || row.status === "CONFIRMED")
    );
    if (isBusy) {
      return { ok: false, code: "SLOT_UNAVAILABLE", error: "That time was just requested by someone else. Choose another available time." };
    }

    const slot = APPOINTMENT_SLOTS.find((item) => item[0] === booking.slotKey);
    const bookingId = nextBookingId_(booking.phone, booking.date, sheets);
    const statusToken = Utilities.getUuid();
    const expiresAt = new Date(now.getTime() + APPOINTMENT_HOLD_MINUTES * 60 * 1000);
    const rowValues = [
      bookingId, now, safeCell_(booking.name), safeCell_(booking.phone),
      safeCell_(booking.email),
      safeCell_(booking.problem), safeCell_(booking.painDuration), safeCell_(booking.painLevel),
      booking.date, booking.slotKey, slot[1], safeCell_(booking.location),
      safeCell_(booking.mapLink), safeCell_(booking.plan), "PENDING", expiresAt, statusToken
    ];
    const newRow = sheets.requests.getLastRow() + 1;
    sheets.requests.getRange(newRow, 1, 1, rowValues.length).setValues([rowValues]);
    return {
      ok: true,
      booking: {
        id: bookingId,
        statusToken: statusToken,
        name: booking.name,
        phone: booking.phone,
        email: booking.email,
        date: booking.date,
        slot: slot[1],
        slotKey: booking.slotKey,
        expiresAt: expiresAt.toISOString()
      }
    };
  } finally {
    lock.releaseLock();
  }
}

function nextBookingId_(phone, appointmentDate, sheets) {
  const datePart = appointmentDate.slice(8, 10) +
    appointmentDate.slice(5, 7) +
    appointmentDate.slice(2, 4);
  let highestSerial = 0;
  [sheets.requests, sheets.confirmed].forEach((sheet) => {
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return;
    sheet.getRange(2, 1, lastRow - 1, APPOINTMENT_HEADERS.length)
      .getValues()
      .forEach((row) => {
        const match = /^(\d{4})\/(\d{6})\/(\d{4,})$/.exec(String(row[BOOKING_ID_INDEX] || ""));
        if (match && match[2] === datePart) {
          highestSerial = Math.max(highestSerial, Number(match[3]));
        }
      });
  });
  const normalizedPhone = String(phone).replace(/[^\d]/g, "").replace(/^91(?=\d{10}$)/, "");
  const phoneSuffix = normalizedPhone.slice(-4);
  return phoneSuffix + "/" + datePart + "/" + String(highestSerial + 1).padStart(4, "0");
}

function validateBooking_(input) {
  if (!input || input.consent !== true) throw new Error("Please accept the booking consent to continue.");
  const name = cleanText_(input.name, 100);
  const phone = cleanText_(input.phone, 24);
  const email = cleanText_(input.email, 254);
  const problem = cleanText_(input.problem, 500);
  const date = validateDate_(String(input.date || ""));
  const slotKey = String(input.slot || "");
  const location = cleanText_(input.location, 500);
  if (name.length < 2) throw new Error("Enter the patient's name.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error("Enter a valid email address for appointment updates.");
  const normalizedPhone = phone.replace(/[^\d]/g, "").replace(/^91(?=\d{10}$)/, "");
  if (!/^[6-9]\d{9}$/.test(normalizedPhone)) throw new Error("Enter a valid Indian mobile number.");
  if (!problem) throw new Error("Select at least one service or condition.");
  if (!APPOINTMENT_SLOTS.some((slot) => slot[0] === slotKey) || !isSlotInFuture_(date, slotKey, new Date())) {
    throw new Error("Choose a valid future available time.");
  }
  if (location.length < 4) throw new Error("Enter the home address.");

  return {
    name: name,
    phone: phone,
    email: email,
    problem: problem,
    painDuration: cleanText_(input.painDuration, 80),
    painLevel: cleanText_(input.painLevel, 40),
    date: date,
    slotKey: slotKey,
    location: location,
    mapLink: cleanText_(input.mapLink, 500),
    plan: cleanText_(input.plan, 100)
  };
}

function validateDate_(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Choose a valid appointment date.");
  const parts = value.split("-").map(Number);
  const candidate = new Date(parts[0], parts[1] - 1, parts[2]);
  if (candidate.getFullYear() !== parts[0] || candidate.getMonth() !== parts[1] - 1 || candidate.getDate() !== parts[2]) {
    throw new Error("Choose a valid appointment date.");
  }
  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
  if (value < today) throw new Error("Choose today or a future date.");
  return value;
}

function getAppointmentSheets_() {
  const spreadsheetId = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if (!spreadsheetId) throw new Error("Appointment sheet is not configured.");
  const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  const requests = spreadsheet.getSheetByName(APPOINTMENT_REQUESTS_SHEET_NAME);
  const confirmed = spreadsheet.getSheetByName(APPOINTMENT_CONFIRMED_SHEET_NAME);
  if (!requests || !confirmed) {
    throw new Error("Run setupAppointmentsSheet from the clinic spreadsheet before deploying.");
  }
  const requestHeaders = requests.getRange(1, 1, 1, APPOINTMENT_HEADERS.length).getDisplayValues()[0];
  const confirmedHeaders = confirmed.getRange(1, 1, 1, CONFIRMED_HEADERS.length).getDisplayValues()[0];
  if (APPOINTMENT_HEADERS.some((header, index) => requestHeaders[index] !== header) ||
      CONFIRMED_HEADERS.some((header, index) => confirmedHeaders[index] !== header)) {
    throw new Error("Appointment sheet columns are outdated. Run enablePrivateBookingReferences from the clinic spreadsheet.");
  }
  return { requests: requests, confirmed: confirmed };
}

function lookupBookingStatus_(input) {
  const bookingId = cleanText_(input && input.bookingId, 50).toLowerCase();
  const email = cleanText_(input && input.email, 254).toLowerCase();
  const statusToken = cleanText_(input && input.statusToken, 50);
  const isLegacyBookingId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId);
  const isPrivateBookingId = /^\d{4}\/\d{6}\/\d{4,}$/.test(bookingId);
  if ((!isLegacyBookingId && !isPrivateBookingId) ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) ||
      (statusToken && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(statusToken)) ||
      (isPrivateBookingId && !email && !statusToken)) {
    throw new Error("Enter a valid booking reference and, if requested, the email address used for the request.");
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheets = getAppointmentSheets_();
    expirePendingRows_(sheets.requests, readAppointments_(sheets.requests), new Date());
    for (const sheet of [sheets.requests, sheets.confirmed]) {
      const lastRow = sheet.getLastRow();
      if (lastRow < 2) continue;
      const rows = sheet.getRange(2, 1, lastRow - 1, APPOINTMENT_HEADERS.length).getValues();
      for (const row of rows) {
        if (String(row[BOOKING_ID_INDEX] || "").toLowerCase() !== bookingId) continue;
        if (statusToken && String(row[STATUS_TOKEN_INDEX] || "") !== statusToken) {
          return { ok: true, found: false };
        }
        if (email && String(row[EMAIL_INDEX] || "").trim().toLowerCase() !== email) {
          return { ok: true, found: false };
        }
        return {
          ok: true,
          found: true,
          status: String(row[STATUS_INDEX] || "").toUpperCase(),
          date: dateCellString_(row[DATE_INDEX]),
          slot: String(row[SLOT_LABEL_INDEX] || ""),
          slotKey: String(row[SLOT_KEY_INDEX] || "")
        };
      }
    }
    return { ok: true, found: false };
  } finally {
    lock.releaseLock();
  }
}

function findBookingRecord_(sheets, bookingId) {
  for (const sheet of [sheets.requests, sheets.confirmed]) {
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) continue;
    const rows = sheet.getRange(2, 1, lastRow - 1, APPOINTMENT_HEADERS.length).getValues();
    for (let index = 0; index < rows.length; index += 1) {
      if (String(rows[index][BOOKING_ID_INDEX] || "").toLowerCase() === bookingId) {
        return {
          sheet: sheet,
          rowNumber: index + 2,
          values: rows[index]
        };
      }
    }
  }
  return null;
}

function isValidBookingId_(bookingId) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId) ||
    /^\d{4}\/\d{6}\/\d{4,}$/.test(bookingId);
}

function submitBookingChangeRequest_(input) {
  if (!input || input.consent !== true) {
    throw new Error("Please confirm that the clinic must review this request.");
  }
  const bookingId = cleanText_(input.bookingId, 50).toLowerCase();
  const email = cleanText_(input.email, 254).toLowerCase();
  const requestType = cleanText_(input.requestType, 20).toUpperCase();
  if (!isValidBookingId_(bookingId) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ||
      !["CANCEL", "RESCHEDULE"].includes(requestType)) {
    throw new Error("Check the booking reference, email and requested change.");
  }

  let preferredDate = "";
  let preferredSlot = "";
  if (requestType === "RESCHEDULE") {
    preferredDate = validateDate_(String(input.preferredDate || ""));
    preferredSlot = String(input.preferredSlot || "");
    if (!APPOINTMENT_SLOTS.some((slot) => slot[0] === preferredSlot) ||
        !isSlotInFuture_(preferredDate, preferredSlot, new Date())) {
      throw new Error("Choose a valid future preferred date and time.");
    }
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let requestRecord;
  try {
    const sheets = getAppointmentSheets_();
    expirePendingRows_(sheets.requests, readAppointments_(sheets.requests), new Date());
    const bookingRecord = findBookingRecord_(sheets, bookingId);
    if (!bookingRecord ||
        String(bookingRecord.values[EMAIL_INDEX] || "").trim().toLowerCase() !== email) {
      throw new Error("We couldn't verify that booking. Check the booking ID and email address.");
    }

    const booking = bookingFromRow_(bookingRecord.values);
    const status = String(bookingRecord.values[STATUS_INDEX] || "").toUpperCase();
    if (!["PENDING", "CONFIRMED"].includes(status) ||
        !isSlotInFuture_(booking.date, booking.slotKey, new Date())) {
      throw new Error("This booking can no longer be changed online. Please contact the clinic.");
    }

    const spreadsheetId = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
    const spreadsheet = SpreadsheetApp.openById(spreadsheetId);
    const changeSheet = getOrCreateAuxiliarySheet_(
      spreadsheet,
      APPOINTMENT_CHANGE_REQUESTS_SHEET_NAME,
      APPOINTMENT_CHANGE_REQUEST_HEADERS
    );
    const statusColumn = APPOINTMENT_CHANGE_REQUEST_HEADERS.indexOf("Status") + 1;
    changeSheet.getRange(2, statusColumn, changeSheet.getMaxRows() - 1, 1)
      .setDataValidation(SpreadsheetApp.newDataValidation()
        .requireValueInList(["PENDING", "COMPLETED", "DECLINED"], true)
        .setAllowInvalid(false)
        .build());

    const lastChangeRow = changeSheet.getLastRow();
    if (lastChangeRow > 1) {
      const existingRequests = changeSheet.getRange(
        2, 1, lastChangeRow - 1, APPOINTMENT_CHANGE_REQUEST_HEADERS.length
      ).getValues();
      const bookingIdColumn = APPOINTMENT_CHANGE_REQUEST_HEADERS.indexOf("Booking ID");
      const requestStatusColumn = APPOINTMENT_CHANGE_REQUEST_HEADERS.indexOf("Status");
      if (existingRequests.some((row) =>
        String(row[bookingIdColumn] || "").toLowerCase() === bookingId &&
        String(row[requestStatusColumn] || "").toUpperCase() === "PENDING"
      )) {
        return { ok: false, code: "CHANGE_REQUEST_PENDING" };
      }
    }

    const preferredSlotInfo = APPOINTMENT_SLOTS.find((slot) => slot[0] === preferredSlot);
    requestRecord = {
      requestId: Utilities.getUuid(),
      bookingId: booking.id,
      email: email,
      requestType: requestType,
      statusToken: booking.statusToken,
      currentDate: booking.date,
      currentTime: booking.slot,
      preferredDate: preferredDate,
      preferredTime: preferredSlotInfo ? preferredSlotInfo[1] : "",
      spreadsheetUrl: spreadsheet.getUrl()
    };
    const rowValues = [
      requestRecord.requestId,
      requestRecord.bookingId,
      new Date(),
      safeCell_(requestRecord.email),
      requestRecord.requestType,
      requestRecord.currentDate,
      requestRecord.currentTime,
      requestRecord.preferredDate,
      requestRecord.preferredTime,
      "PENDING"
    ];
    changeSheet.getRange(changeSheet.getLastRow() + 1, 1, 1, rowValues.length)
      .setValues([rowValues]);
  } finally {
    lock.releaseLock();
  }

  const patientReceiptSent = notifyPatientChangeRequestReceipt_(requestRecord);
  const notificationSent = notifyAdminChangeRequest_(requestRecord);
  return {
    ok: true,
    requestId: requestRecord.requestId,
    patientReceiptSent: patientReceiptSent,
    notificationSent: notificationSent
  };
}

function notifyAdminChangeRequest_(request) {
  const properties = PropertiesService.getScriptProperties();
  const adminEmail = properties.getProperty("ADMIN_EMAIL") || "stepupphysioathome@gmail.com";
  try {
    MailApp.sendEmail({
      to: adminEmail,
      subject: "Appointment change request: " + request.requestType,
      body: [
        "A patient has requested an appointment change. The existing booking has not been changed.",
        "",
        "Request ID: " + request.requestId,
        "Booking ID: " + request.bookingId,
        "Request: " + request.requestType,
        "Patient email: " + request.email,
        "Current appointment: " + request.currentDate + ", " + request.currentTime,
        request.preferredDate
          ? "Preferred new time: " + request.preferredDate + ", " + request.preferredTime
          : "",
        "",
        "Review the Appointment Change Requests tab, then update the booking in the appropriate appointment tab.",
        "Mark the change request COMPLETED or DECLINED after processing.",
        request.spreadsheetUrl
      ].filter((line) => line !== "").join("\n")
    });
    return true;
  } catch (error) {
    console.error("Admin booking change notification failed: " + safeMessage_(error));
    return false;
  }
}

function notifyPatientBookingReceipt_(booking) {
  return sendPatientReceiptEmail_({
    to: booking.email,
    subject: "We received your physiotherapy appointment request",
    body: [
      "Hello " + booking.name + ",",
      "",
      "We received your home physiotherapy appointment request.",
      "हमें घर पर फिजियोथेरेपी अपॉइंटमेंट के लिए आपका अनुरोध मिल गया है।",
      "",
      "This is a request receipt, not an appointment confirmation. Your selected time is held for up to " +
        APPOINTMENT_HOLD_MINUTES + " minutes while the clinic reviews it.",
      "यह केवल अनुरोध मिलने की पुष्टि है, अपॉइंटमेंट पक्की होने की नहीं। क्लिनिक की समीक्षा के दौरान आपका चुना समय अधिकतम " +
        APPOINTMENT_HOLD_MINUTES + " मिनट तक रोका जाएगा।",
      "",
      "Booking ID / बुकिंग ID: " + booking.id,
      "Requested date / तारीख: " + booking.date,
      "Requested time / समय: " + booking.slot,
      "",
      "Check your booking status / अपनी बुकिंग की स्थिति देखें: " + bookingStatusUrl_(booking.id, booking.statusToken),
      "",
      "Step Up Physio At Home"
    ].join("\n"),
    name: "Step Up Physio At Home"
  }, "Patient booking receipt email failed");
}

function notifyPatientChangeRequestReceipt_(request) {
  const requestLabel = request.requestType === "CANCEL"
    ? "cancellation"
    : "rescheduling";
  const requestLabelHindi = request.requestType === "CANCEL"
    ? "रद्द करने"
    : "समय बदलने";
  return sendPatientReceiptEmail_({
    to: request.email,
    subject: "We received your appointment change request",
    body: [
      "Hello,",
      "",
      "We received your " + requestLabel + " request. This is a receipt only; it does not cancel or change your existing appointment. The clinic will review the request and contact you.",
      "हमें आपका अपॉइंटमेंट " + requestLabelHindi + " का अनुरोध मिल गया है। यह केवल मिलने की पुष्टि है; आपकी मौजूदा अपॉइंटमेंट अभी नहीं बदली है। क्लिनिक अनुरोध की समीक्षा करके आपसे संपर्क करेगा।",
      "",
      "Request ID / अनुरोध ID: " + request.requestId,
      "Booking ID / बुकिंग ID: " + request.bookingId,
      "Current appointment / मौजूदा अपॉइंटमेंट: " + request.currentDate + ", " + request.currentTime,
      request.preferredDate
        ? "Preferred new time / नया पसंदीदा समय: " + request.preferredDate + ", " + request.preferredTime
        : "",
      "",
      "Check your booking status / अपनी बुकिंग की स्थिति देखें: " + bookingStatusUrl_(request.bookingId, request.statusToken),
      "",
      "Step Up Physio At Home"
    ].filter((line) => line !== "").join("\n"),
    name: "Step Up Physio At Home"
  }, "Patient booking change receipt email failed");
}

function sendPatientReceiptEmail_(emailOptions, failureMessage) {
  try {
    if (PropertiesService.getScriptProperties().getProperty("PATIENT_EMAIL_NO_REPLY") === "true") {
      emailOptions.noReply = true;
    }
    MailApp.sendEmail(emailOptions);
    return true;
  } catch (error) {
    console.error(failureMessage + ": " + safeMessage_(error));
    return false;
  }
}

function readAppointments_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  return sheet.getRange(2, 1, lastRow - 1, APPOINTMENT_HEADERS.length).getValues().map((cells, index) => ({
    rowNumber: index + 2,
    bookingId: String(cells[BOOKING_ID_INDEX] || ""),
    date: dateCellString_(cells[DATE_INDEX]),
    slotKey: String(cells[SLOT_KEY_INDEX] || ""),
    status: String(cells[STATUS_INDEX] || "").toUpperCase(),
    expiresAt: cells[HOLD_EXPIRES_INDEX]
  }));
}

function dateCellString_(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  return String(value || "").slice(0, 10);
}

function isSlotInFuture_(date, slotKey, now) {
  const today = Utilities.formatDate(now, Session.getScriptTimeZone(), "yyyy-MM-dd");
  if (date > today) return true;
  if (date < today) return false;
  const start = slotKey.split("-")[0].split(":").map(Number);
  const currentMinutes = Number(Utilities.formatDate(now, Session.getScriptTimeZone(), "H")) * 60 +
    Number(Utilities.formatDate(now, Session.getScriptTimeZone(), "m"));
  return start[0] * 60 + start[1] > currentMinutes;
}

function expirePendingRows_(sheet, rows, now) {
  rows.forEach((row) => {
    const expiry = row.expiresAt instanceof Date ? row.expiresAt.getTime() : new Date(row.expiresAt).getTime();
    if (row.status === "PENDING" && Number.isFinite(expiry) && expiry <= now.getTime()) {
      sheet.getRange(row.rowNumber, STATUS_COLUMN).setValue("EXPIRED");
      row.status = "EXPIRED";
      sheet.getRange(row.rowNumber, HOLD_EXPIRES_INDEX + 1).setValue("");
      const rowValues = sheet.getRange(row.rowNumber, 1, 1, APPOINTMENT_HEADERS.length).getValues()[0];
      if (!notifyPatient_(bookingFromRow_(rowValues), "EXPIRED")) {
        sendAdminStatusAlert_(
          "The booking hold expired, but the patient could not be emailed. Please contact the patient directly."
        );
      }
    }
  });
}

function notifyAdmin_(booking) {
  const properties = PropertiesService.getScriptProperties();
  const adminEmail = properties.getProperty("ADMIN_EMAIL") || "stepupphysioathome@gmail.com";
  if (!adminEmail) return false;
  try {
    const sheetUrl = SpreadsheetApp.openById(properties.getProperty("SPREADSHEET_ID")).getUrl();
    MailApp.sendEmail({
      to: adminEmail,
      subject: "Pending home physiotherapy booking: " + booking.date + " — " + booking.slot,
      body: [
        "A new appointment request is waiting for your decision.",
        "",
        "Booking ID: " + booking.id,
        "Patient: " + booking.name,
        "Phone: " + booking.phone,
        "Patient email: " + booking.email,
        "Requested time: " + booking.date + ", " + booking.slot,
        "Hold expires: " + booking.expiresAt,
        "",
        "Open the Appointment Requests tab and change Status from PENDING to CONFIRMED, DECLINED, or CANCELLED.",
        "Only confirm if the slot is still available.",
        sheetUrl
      ].join("\n")
    });
    return true;
  } catch (error) {
    console.error("Admin notification failed: " + safeMessage_(error));
    return false;
  }
}

function notifyAdminWhatsApp_(booking) {
  const properties = PropertiesService.getScriptProperties();
  const accessToken = properties.getProperty("WHATSAPP_ACCESS_TOKEN");
  const phoneNumberId = properties.getProperty("WHATSAPP_PHONE_NUMBER_ID");
  const adminPhone = properties.getProperty("WHATSAPP_ADMIN_PHONE");
  const templateName = properties.getProperty("WHATSAPP_TEMPLATE_NAME");
  const templateLanguage = properties.getProperty("WHATSAPP_TEMPLATE_LANGUAGE");
  const graphApiVersion = properties.getProperty("WHATSAPP_GRAPH_API_VERSION");
  if (!accessToken || !phoneNumberId || !adminPhone || !templateName || !templateLanguage || !graphApiVersion) {
    return { configured: false, sent: false };
  }
  if (!/^\d+$/.test(phoneNumberId) ||
      !/^\d{10,15}$/.test(adminPhone) ||
      !/^[a-z0-9_]{1,128}$/.test(templateName) ||
      !/^[a-z]{2}_[A-Z]{2}$/.test(templateLanguage) ||
      !/^v\d+\.\d+$/.test(graphApiVersion)) {
    console.error("WhatsApp notification configuration is invalid; check the WhatsApp Script Properties.");
    return { configured: true, sent: false };
  }

  const payload = {
    messaging_product: "whatsapp",
    to: adminPhone,
    type: "template",
    template: {
      name: templateName,
      language: { code: templateLanguage },
      components: [{
        type: "body",
        parameters: [
          { type: "text", text: booking.id },
          { type: "text", text: booking.date },
          { type: "text", text: booking.slot }
        ]
      }]
    }
  };
  const url = "https://graph.facebook.com/" + graphApiVersion + "/" + phoneNumberId + "/messages";
  try {
    const response = UrlFetchApp.fetch(url, {
      method: "post",
      contentType: "application/json",
      headers: { Authorization: "Bearer " + accessToken },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    const responseCode = response.getResponseCode();
    if (responseCode < 200 || responseCode >= 300) {
      console.error("WhatsApp notification failed (HTTP " + responseCode + "): " +
        response.getContentText().slice(0, 300));
      return { configured: true, sent: false };
    }
    return { configured: true, sent: true };
  } catch (error) {
    console.error("WhatsApp notification request failed: " + safeMessage_(error));
    return { configured: true, sent: false };
  }
}

function handleAppointmentStatusEdit(event) {
  if (!event || !event.range) return;
  const editedRange = event.range;
  const sheet = editedRange.getSheet();
  const rowNumber = editedRange.getRow();
  const sheetName = sheet.getName();
  if (
    (sheetName !== APPOINTMENT_REQUESTS_SHEET_NAME && sheetName !== APPOINTMENT_CONFIRMED_SHEET_NAME) ||
    editedRange.getColumn() !== STATUS_COLUMN ||
    rowNumber < 2
  ) return;

  const requestedStatus = String(event.value || editedRange.getValue() || "").toUpperCase();
  const allowedStatuses = sheetName === APPOINTMENT_CONFIRMED_SHEET_NAME
    ? CONFIRMED_SHEET_STATUSES
    : APPOINTMENT_STATUSES;
  if (!allowedStatuses.includes(requestedStatus)) return;
  const bookingId = String(sheet.getRange(rowNumber, 1).getValue() || "");
  if (!bookingId) return;

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let alertMessage = "";
  let patientNotification = null;
  let completionLogSheet = null;
  let completionLogRow = 0;
  try {
    const sheets = getAppointmentSheets_();
    const now = new Date();
    const bookingSheet = sheetName === APPOINTMENT_REQUESTS_SHEET_NAME ? sheets.requests : sheets.confirmed;
    const currentRows = readAppointments_(bookingSheet);
    const bookingRow = currentRows.find((row) => row.bookingId === bookingId);
    if (!bookingRow) return;
    const currentRow = bookingRow.rowNumber;
    const rowValues = bookingSheet.getRange(currentRow, 1, 1, APPOINTMENT_HEADERS.length).getValues()[0];
    if (String(rowValues[STATUS_INDEX] || "").toUpperCase() !== requestedStatus) return;

    if (sheetName === APPOINTMENT_REQUESTS_SHEET_NAME && requestedStatus === "CONFIRMED") {
      const expiresAt = rowValues[HOLD_EXPIRES_INDEX] instanceof Date
        ? rowValues[HOLD_EXPIRES_INDEX].getTime()
        : new Date(rowValues[HOLD_EXPIRES_INDEX]).getTime();
      const requestRows = readAppointments_(sheets.requests);
      expirePendingRows_(sheets.requests, requestRows, now);
      const confirmedRows = readAppointments_(sheets.confirmed);
      const hasConflictingBooking = requestRows.some((row) =>
        row.bookingId !== bookingId &&
        row.date === dateCellString_(rowValues[DATE_INDEX]) &&
        row.slotKey === String(rowValues[SLOT_KEY_INDEX]) &&
        row.status === "PENDING"
      ) || confirmedRows.some((row) =>
        row.bookingId !== bookingId &&
        row.date === dateCellString_(rowValues[DATE_INDEX]) &&
        row.slotKey === String(rowValues[SLOT_KEY_INDEX]) &&
        row.status === "CONFIRMED"
      );

      if (!Number.isFinite(expiresAt) || expiresAt <= now.getTime()) {
        bookingSheet.getRange(currentRow, STATUS_COLUMN).setValue("EXPIRED");
        bookingSheet.getRange(currentRow, HOLD_EXPIRES_INDEX + 1).setValue("");
        alertMessage = "A pending request expired before it could be confirmed. The slot may have been requested by someone else; check the Appointment Requests tab.";
        patientNotification = { booking: bookingFromRow_(rowValues), status: "EXPIRED" };
      } else if (hasConflictingBooking) {
        bookingSheet.getRange(currentRow, STATUS_COLUMN).setValue("CONFLICT");
        bookingSheet.getRange(currentRow, HOLD_EXPIRES_INDEX + 1).setValue("");
        alertMessage = "A confirmation was blocked because another pending or confirmed booking already uses this slot. Review both appointment tabs.";
        patientNotification = { booking: bookingFromRow_(rowValues), status: "CONFLICT" };
      } else {
        const alreadyConfirmed = confirmedRows.some((row) => row.bookingId === bookingId);
        const confirmedAt = new Date();
        if (!alreadyConfirmed) {
          const confirmedValues = rowValues.slice();
          confirmedValues[HOLD_EXPIRES_INDEX] = "";
          confirmedValues.push(confirmedAt);
          const destinationRow = sheets.confirmed.getLastRow() + 1;
          sheets.confirmed.getRange(destinationRow, 1, 1, CONFIRMED_HEADERS.length)
            .setValues([confirmedValues]);
        }
        bookingSheet.deleteRow(currentRow);
        if (String(event.oldValue || "").toUpperCase() !== "CONFIRMED") {
          try {
            queueAppointmentConfirmationEmail_(bookingSheet.getParent(), bookingId, now);
          } catch (error) {
            console.error("Could not schedule the confirmation email: " + safeMessage_(error));
            alertMessage = "The appointment was confirmed, but its delayed confirmation email could not be scheduled. Please contact the patient directly.";
          }
        }
      }
    } else if (sheetName === APPOINTMENT_REQUESTS_SHEET_NAME) {
      if (!["DECLINED", "CANCELLED", "EXPIRED"].includes(requestedStatus)) return;
      bookingSheet.getRange(currentRow, HOLD_EXPIRES_INDEX + 1).setValue("");
      if (String(event.oldValue || "").toUpperCase() !== requestedStatus) {
        patientNotification = { booking: bookingFromRow_(rowValues), status: requestedStatus };
      }
    } else {
      const previousStatus = String(event.oldValue || "").toUpperCase();
      if (previousStatus === "COMPLETED") {
        if (requestedStatus !== "COMPLETED") {
          bookingSheet.getRange(currentRow, STATUS_COLUMN).setValue("COMPLETED");
          alertMessage = "A completed appointment cannot be reopened or cancelled. The status was restored to COMPLETED.";
        }
      } else if (requestedStatus === "COMPLETED" && previousStatus !== "CONFIRMED") {
        bookingSheet.getRange(currentRow, STATUS_COLUMN)
          .setValue(previousStatus === "CANCELLED" ? "CANCELLED" : "CONFIRMED");
        alertMessage = "Only a confirmed appointment can be marked COMPLETED. The previous status was restored.";
      } else if (requestedStatus === "COMPLETED") {
        try {
          const spreadsheet = bookingSheet.getParent();
          completionLogSheet = getOrCreateAuxiliarySheet_(
            spreadsheet,
            APPOINTMENT_COMPLETION_LOG_SHEET_NAME,
            APPOINTMENT_COMPLETION_LOG_HEADERS
          );
          const lastLogRow = completionLogSheet.getLastRow();
          const matchingLog = lastLogRow > 1
            ? completionLogSheet.getRange(2, 1, lastLogRow - 1, APPOINTMENT_COMPLETION_LOG_HEADERS.length)
              .getValues()
              .find((logRow) => String(logRow[0] || "") === bookingId)
            : null;
          if (!matchingLog) {
            completionLogRow = lastLogRow + 1;
            completionLogSheet.getRange(completionLogRow, 1, 1, APPOINTMENT_COMPLETION_LOG_HEADERS.length)
              .setValues([[bookingId, new Date(), String(rowValues[EMAIL_INDEX] || ""), "SENDING"]]);
            patientNotification = { booking: bookingFromRow_(rowValues), status: "COMPLETED" };
          }
        } catch (error) {
          bookingSheet.getRange(currentRow, STATUS_COLUMN).setValue("CONFIRMED");
          console.error("Could not prepare the completion email log: " + safeMessage_(error));
          alertMessage = "The completion email log could not be prepared, so the appointment status was restored to CONFIRMED. Please try again or contact support.";
        }
      } else if (requestedStatus === "DECLINED") {
        if (previousStatus !== "CONFIRMED") {
          bookingSheet.getRange(currentRow, STATUS_COLUMN)
            .setValue(previousStatus === "CANCELLED" ? "CANCELLED" : "CONFIRMED");
          alertMessage = "Only a confirmed appointment can be returned to DECLINED. The previous status was restored.";
        } else {
          try {
            cancelPendingConfirmationEmail_(bookingSheet.getParent(), bookingId, now);
          } catch (error) {
            console.error("Could not cancel the delayed confirmation email: " + safeMessage_(error));
            alertMessage = "The request was returned as DECLINED, but its delayed confirmation queue could not be checked.";
          }
          const requestValues = rowValues.slice(0, APPOINTMENT_HEADERS.length);
          requestValues[STATUS_INDEX] = "DECLINED";
          requestValues[HOLD_EXPIRES_INDEX] = "";
          const destinationRow = sheets.requests.getLastRow() + 1;
          sheets.requests.getRange(destinationRow, 1, 1, APPOINTMENT_HEADERS.length)
            .setValues([requestValues]);
          bookingSheet.deleteRow(currentRow);
          patientNotification = { booking: bookingFromRow_(rowValues), status: "DECLINED" };
        }
      } else if (requestedStatus === "CONFIRMED" && previousStatus !== "CONFIRMED") {
        const requestRows = readAppointments_(sheets.requests);
        expirePendingRows_(sheets.requests, requestRows, now);
        const confirmedRows = readAppointments_(sheets.confirmed);
        const hasConflictingBooking = requestRows.some((row) =>
          row.date === dateCellString_(rowValues[DATE_INDEX]) &&
          row.slotKey === String(rowValues[SLOT_KEY_INDEX]) &&
          row.status === "PENDING"
        ) || confirmedRows.some((row) =>
          row.bookingId !== bookingId &&
          row.date === dateCellString_(rowValues[DATE_INDEX]) &&
          row.slotKey === String(rowValues[SLOT_KEY_INDEX]) &&
          row.status === "CONFIRMED"
        );
        if (hasConflictingBooking) {
          bookingSheet.getRange(currentRow, STATUS_COLUMN).setValue("CANCELLED");
          alertMessage = "A cancelled appointment could not be re-confirmed because the slot is no longer available.";
        } else {
          if (previousStatus !== "CONFIRMED") {
            try {
              queueAppointmentConfirmationEmail_(bookingSheet.getParent(), bookingId, now);
            } catch (error) {
              console.error("Could not schedule the confirmation email: " + safeMessage_(error));
              alertMessage = "The appointment was re-confirmed, but its delayed confirmation email could not be scheduled. Please contact the patient directly.";
            }
          }
        }
      } else if (requestedStatus === "CANCELLED") {
        if (previousStatus !== "CANCELLED") {
          let confirmationWasPending = false;
          try {
            confirmationWasPending = cancelPendingConfirmationEmail_(
              bookingSheet.getParent(), bookingId, now
            );
          } catch (error) {
            console.error("Could not check the delayed confirmation queue: " + safeMessage_(error));
            alertMessage = "The appointment was cancelled, but its delayed confirmation queue could not be checked. Please verify the email queue.";
          }
          if (!confirmationWasPending) {
            patientNotification = { booking: bookingFromRow_(rowValues), status: "CANCELLED" };
          }
        }
      }
    }
  } finally {
    lock.releaseLock();
  }
  if (alertMessage) sendAdminStatusAlert_(alertMessage);
  if (patientNotification) {
    const emailSent = notifyPatient_(patientNotification.booking, patientNotification.status);
    if (patientNotification.status === "COMPLETED") {
      try {
        completionLogSheet.getRange(completionLogRow, 4).setValue(emailSent ? "SENT" : "FAILED");
      } catch (error) {
        console.error("Could not update the completion email log: " + safeMessage_(error));
        sendAdminStatusAlert_("A completion email was attempted, but its log could not be updated. Check the completion email log and contact the patient if needed.");
      }
    }
    if (!emailSent) {
      sendAdminStatusAlert_(
        "The booking status was updated to " + patientNotification.status +
        ", but the patient email could not be sent. Please contact the patient directly."
      );
    }
  }
}

function bookingFromRow_(rowValues) {
  return {
    id: String(rowValues[BOOKING_ID_INDEX] || ""),
    statusToken: String(rowValues[STATUS_TOKEN_INDEX] || ""),
    name: String(rowValues[2] || ""),
    email: String(rowValues[EMAIL_INDEX] || ""),
    problem: String(rowValues[APPOINTMENT_HEADERS.indexOf("Condition / Service")] || ""),
    date: dateCellString_(rowValues[DATE_INDEX]),
    slot: String(rowValues[SLOT_LABEL_INDEX] || ""),
    slotKey: String(rowValues[SLOT_KEY_INDEX] || ""),
    location: String(rowValues[APPOINTMENT_HEADERS.indexOf("Home Address")] || ""),
    plan: String(rowValues[APPOINTMENT_HEADERS.indexOf("Plan")] || "")
  };
}

function notifyPatient_(booking, status) {
  const messages = {
    CONFIRMED: {
      subject: "Your physiotherapy appointment is confirmed",
      body: "The clinic has confirmed your home physiotherapy appointment.",
      bodyHindi: "क्लिनिक ने आपकी घर पर फिजियोथेरेपी अपॉइंटमेंट पक्की कर दी है।"
    },
    DECLINED: {
      subject: "Update on your physiotherapy appointment request",
      body: "The clinic could not approve your appointment request. Please contact the clinic if you would like to choose another time.",
      bodyHindi: "क्लिनिक आपका अपॉइंटमेंट अनुरोध स्वीकार नहीं कर सका। दूसरा समय चुनने के लिए क्लिनिक से संपर्क करें।"
    },
    CONFLICT: {
      subject: "Update: your appointment time could not be confirmed",
      body: "Your requested time is no longer available, so the clinic could not confirm this appointment. Please contact the clinic to choose another time.",
      bodyHindi: "आपका चुना हुआ समय अब उपलब्ध नहीं है, इसलिए क्लिनिक अपॉइंटमेंट पक्की नहीं कर सका। दूसरा समय चुनने के लिए क्लिनिक से संपर्क करें।"
    },
    CANCELLED: {
      subject: "Your physiotherapy appointment was cancelled",
      body: "Your home physiotherapy appointment has been cancelled. Please contact the clinic if you need help rescheduling.",
      bodyHindi: "आपकी घर पर फिजियोथेरेपी अपॉइंटमेंट रद्द कर दी गई है। नया समय लेने के लिए क्लिनिक से संपर्क करें।"
    },
    EXPIRED: {
      subject: "Your physiotherapy appointment request expired",
      body: "The clinic did not confirm your request within the 60-minute hold period. Please submit a new request to choose an available time.",
      bodyHindi: "क्लिनिक ने 60 मिनट की अवधि में अनुरोध की पुष्टि नहीं की। उपलब्ध समय चुनने के लिए नया अनुरोध भेजें।"
    },
    COMPLETED: {
      subject: "Your physiotherapy session is complete",
      body: "The clinic has marked your physiotherapy session as complete. If you wish, please share honest feedback about your experience.",
      bodyHindi: "क्लिनिक ने आपका फिजियोथेरेपी सेशन पूरा दर्ज किया है। यदि आप चाहें, तो अपने अनुभव के बारे में ईमानदार प्रतिक्रिया साझा करें।"
    }
  };
  const message = messages[status];
  if (!message || !booking.email) return false;
  try {
    if (status === "COMPLETED") {
      return sendPatientReceiptEmail_({
        to: booking.email,
        subject: message.subject,
        body: [
          "Hello " + booking.name + ",",
          "",
          message.body,
          message.bodyHindi,
          "",
          "Share feedback (optional) / अपनी प्रतिक्रिया दें (वैकल्पिक):",
          "https://stepup-physio-at-home.vercel.app/#testimonials",
          "",
          "The review form opens an email to the clinic. Your feedback is not published automatically.",
          "समीक्षा फ़ॉर्म क्लिनिक को ईमेल खोलेगा। आपकी प्रतिक्रिया अपने-आप वेबसाइट पर प्रकाशित नहीं होगी।",
          "",
          "Step Up Physio At Home"
        ].join("\n"),
        name: "Step Up Physio At Home"
      }, "Patient completion email failed");
    }
    const statusUrl = bookingStatusUrl_(booking.id, booking.statusToken);
    const calendarUrl = status === "CONFIRMED" ? googleCalendarUrl_(booking) : "";
    const emailOptions = {
      to: booking.email,
      subject: message.subject,
      body: [
        "Hello " + booking.name + ",",
        "",
        message.body,
        message.bodyHindi,
        "",
        "Booking ID / बुकिंग ID: " + booking.id,
        "Patient / मरीज़: " + booking.name,
        "Service / सेवा: " + booking.problem,
        "Appointment date / तारीख: " + booking.date,
        "Appointment time / समय: " + booking.slot,
        booking.plan ? "Plan / प्लान: " + booking.plan : "",
        booking.location ? "Home visit address / घर का पता: " + booking.location : "",
        "",
        "Check your booking status / अपनी बुकिंग की स्थिति देखें: " + statusUrl,
        calendarUrl ? "Add to Google Calendar / कैलेंडर में जोड़ें: " + calendarUrl : "",
        "",
        "Step Up Physio At Home"
      ].filter((line) => line !== "").join("\n"),
      name: "Step Up Physio At Home"
    };
    if (PropertiesService.getScriptProperties().getProperty("PATIENT_EMAIL_NO_REPLY") === "true") {
      emailOptions.noReply = true;
    }
    MailApp.sendEmail(emailOptions);
    return true;
  } catch (error) {
    console.error("Patient status email failed: " + safeMessage_(error));
    return false;
  }
}

function notifyPatientReminder_(booking) {
  if (!booking.email) return false;
  try {
    MailApp.sendEmail({
      to: booking.email,
      subject: "Reminder: your physiotherapy appointment is coming up",
      body: [
        "Hello " + booking.name + ",",
        "",
        "This is a reminder about your confirmed home physiotherapy appointment.",
        "यह आपकी पक्की घर पर फिजियोथेरेपी अपॉइंटमेंट के लिए एक रिमाइंडर है।",
        "",
        "Appointment date / तारीख: " + booking.date,
        "Appointment time / समय: " + booking.slot,
        "Booking ID / बुकिंग ID: " + booking.id,
        "",
        "Check your booking status / अपनी बुकिंग की स्थिति देखें: " + bookingStatusUrl_(booking.id, booking.statusToken),
        "",
        "Step Up Physio At Home"
      ].join("\n"),
      name: "Step Up Physio At Home"
    });
    return true;
  } catch (error) {
    console.error("Appointment reminder email failed: " + safeMessage_(error));
    return false;
  }
}

function bookingStatusUrl_(bookingId, statusToken) {
  const parameters = [["bookingId", bookingId]];
  if (statusToken) parameters.push(["statusToken", statusToken]);
  return "https://stepup-physio-at-home.vercel.app/booking-status.html?" +
    parameters.map(([key, value]) => encodeURIComponent(key) + "=" + encodeURIComponent(value)).join("&");
}

function googleCalendarUrl_(booking) {
  const slot = String(booking.slotKey || "").split("-");
  if (slot.length !== 2 || !/^\d{2}:\d{2}$/.test(slot[0]) || !/^\d{2}:\d{2}$/.test(slot[1])) {
    return "";
  }
  const formatDateTime = (time) => booking.date.replace(/-/g, "") + "T" + time.replace(":", "") + "00";
  const query = [
    ["action", "TEMPLATE"],
    ["text", "Physiotherapy appointment - Step Up Physio At Home"],
    ["dates", formatDateTime(slot[0]) + "/" + formatDateTime(slot[1])],
    ["details", "Booking reference: " + booking.id],
    ["ctz", "Asia/Kolkata"]
  ].map(([key, value]) => encodeURIComponent(key) + "=" + encodeURIComponent(value)).join("&");
  return "https://calendar.google.com/calendar/render?" + query;
}

function sendAdminOperationsEmail_(subject, body) {
  const properties = PropertiesService.getScriptProperties();
  const adminEmail = properties.getProperty("ADMIN_EMAIL") || "stepupphysioathome@gmail.com";
  if (!adminEmail) return false;
  try {
    const sheetUrl = SpreadsheetApp.openById(properties.getProperty("SPREADSHEET_ID")).getUrl();
    MailApp.sendEmail({
      to: adminEmail,
      subject: subject,
      body: body + "\n\nOpen the appointment spreadsheet:\n" + sheetUrl
    });
    return true;
  } catch (error) {
    console.error("Admin operations email failed: " + safeMessage_(error));
    return false;
  }
}

function sendAdminStatusAlert_(message) {
  const properties = PropertiesService.getScriptProperties();
  const adminEmail = properties.getProperty("ADMIN_EMAIL") || "stepupphysioathome@gmail.com";
  if (!adminEmail) return;
  try {
    MailApp.sendEmail({
      to: adminEmail,
      subject: "Action needed: appointment slot was not confirmed",
      body: message + "\n\n" + SpreadsheetApp.openById(properties.getProperty("SPREADSHEET_ID")).getUrl()
    });
  } catch (error) {
    console.error("Admin status alert failed: " + safeMessage_(error));
  }
}

function cleanText_(value, maxLength) {
  return String(value == null ? "" : value).trim().slice(0, maxLength);
}

function safeCell_(value) {
  const text = String(value == null ? "" : value).trim();
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function safeMessage_(error) {
  return error && error.message ? String(error.message).slice(0, 240) : "The appointment request could not be processed.";
}
