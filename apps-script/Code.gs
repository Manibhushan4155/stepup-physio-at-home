const APPOINTMENT_HOLD_MINUTES = 60;
const APPOINTMENT_REQUESTS_SHEET_NAME = "Appointment Requests";
const APPOINTMENT_CONFIRMED_SHEET_NAME = "Confirmed Appointments";
const APPOINTMENT_STATUSES = ["PENDING", "CONFIRMED", "DECLINED", "CANCELLED", "EXPIRED", "CONFLICT"];
const CONFIRMED_STATUSES = ["CONFIRMED", "CANCELLED"];
const APPOINTMENT_HEADERS = [
  "Booking ID", "Created At", "Patient Name", "Phone", "Condition / Service",
  "Concern Duration", "Pain Level", "Appointment Date", "Slot Key", "Time Slot",
  "Home Address", "Map Link", "Plan", "Status", "Hold Expires At"
];
const CONFIRMED_HEADERS = APPOINTMENT_HEADERS.concat(["Confirmed At"]);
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
  spreadsheet.setSpreadsheetTimeZone("Asia/Kolkata");
  PropertiesService.getScriptProperties().setProperty("SPREADSHEET_ID", spreadsheet.getId());

  const requestsSheet = getOrCreateAppointmentSheet_(
    spreadsheet, APPOINTMENT_REQUESTS_SHEET_NAME, APPOINTMENT_HEADERS
  );
  const confirmedSheet = getOrCreateAppointmentSheet_(
    spreadsheet, APPOINTMENT_CONFIRMED_SHEET_NAME, CONFIRMED_HEADERS
  );

  const statusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(APPOINTMENT_STATUSES, true)
    .setAllowInvalid(false)
    .build();
  requestsSheet.getRange(2, 14, Math.max(requestsSheet.getMaxRows() - 1, 1), 1).setDataValidation(statusRule);
  const confirmedStatusRule = SpreadsheetApp.newDataValidation()
    .requireValueInList(CONFIRMED_STATUSES, true)
    .setAllowInvalid(false)
    .build();
  confirmedSheet.getRange(2, 14, Math.max(confirmedSheet.getMaxRows() - 1, 1), 1)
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
  return "Appointment Requests and Confirmed Appointments tabs are ready.";
}

function getOrCreateAppointmentSheet_(spreadsheet, sheetName, headers) {
  let sheet = spreadsheet.getSheetByName(sheetName);
  if (!sheet) sheet = spreadsheet.insertSheet(sheetName);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
  } else {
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
      const busySlots = {};
      requestRows.forEach((row) => {
        if (row.status === "PENDING" && row.date === date) busySlots[row.slotKey] = true;
      });
      confirmedRows.forEach((row) => {
        if (row.status === "CONFIRMED" && row.date === date) busySlots[row.slotKey] = true;
      });
      result = {
        ok: true,
        date: date,
        holdMinutes: APPOINTMENT_HOLD_MINUTES,
        slots: APPOINTMENT_SLOTS
          .filter((slot) => !busySlots[slot[0]] && isSlotInFuture_(date, slot[0], new Date()))
          .map((slot) => ({ value: slot[0], label: slot[1] }))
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
  let result;
  try {
    if (parameters.website) throw new Error("Invalid request.");
    const booking = JSON.parse(String(parameters.payload || "{}"));
    result = reserveAppointment_(booking);
    if (result.ok) {
      result.notificationSent = notifyAdmin_(result.booking);
      result.bookingId = result.booking.id;
      delete result.booking;
    }
  } catch (error) {
    result = { ok: false, error: safeMessage_(error) };
  }

  const message = JSON.stringify({
    source: "stepup-appointment-api",
    requestId: requestId,
    result: result
  }).replace(/</g, "\\u003c");
  const html = '<!doctype html><meta charset="utf-8"><script>window.parent.postMessage(' +
    message + ', "*");</script>';
  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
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
    const bookingId = Utilities.getUuid();
    const expiresAt = new Date(now.getTime() + APPOINTMENT_HOLD_MINUTES * 60 * 1000);
    const rowValues = [
      bookingId, now, safeCell_(booking.name), safeCell_(booking.phone),
      safeCell_(booking.problem), safeCell_(booking.painDuration), safeCell_(booking.painLevel),
      booking.date, booking.slotKey, slot[1], safeCell_(booking.location),
      safeCell_(booking.mapLink), safeCell_(booking.plan), "PENDING", expiresAt
    ];
    const newRow = sheets.requests.getLastRow() + 1;
    sheets.requests.getRange(newRow, 1, 1, rowValues.length).setValues([rowValues]);
    return {
      ok: true,
      booking: {
        id: bookingId,
        name: booking.name,
        phone: booking.phone,
        date: booking.date,
        slot: slot[1],
        expiresAt: expiresAt.toISOString()
      }
    };
  } finally {
    lock.releaseLock();
  }
}

function validateBooking_(input) {
  if (!input || input.consent !== true) throw new Error("Please accept the booking consent to continue.");
  const name = cleanText_(input.name, 100);
  const phone = cleanText_(input.phone, 24);
  const problem = cleanText_(input.problem, 500);
  const date = validateDate_(String(input.date || ""));
  const slotKey = String(input.slot || "");
  const location = cleanText_(input.location, 500);
  if (name.length < 2) throw new Error("Enter the patient's name.");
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
  return { requests: requests, confirmed: confirmed };
}

function readAppointments_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  return sheet.getRange(2, 1, lastRow - 1, APPOINTMENT_HEADERS.length).getValues().map((cells, index) => ({
    rowNumber: index + 2,
    bookingId: String(cells[0] || ""),
    date: dateCellString_(cells[7]),
    slotKey: String(cells[8] || ""),
    status: String(cells[13] || "").toUpperCase(),
    expiresAt: cells[14]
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
      sheet.getRange(row.rowNumber, 14).setValue("EXPIRED");
      row.status = "EXPIRED";
    }
  });
}

function notifyAdmin_(booking) {
  const properties = PropertiesService.getScriptProperties();
  const adminEmail = properties.getProperty("ADMIN_EMAIL") || "bhushanshashiraj74@gmail.com";
  if (!adminEmail) return false;
  try {
    const sheetUrl = SpreadsheetApp.openById(properties.getProperty("SPREADSHEET_ID")).getUrl();
    MailApp.sendEmail({
      to: adminEmail,
      subject: "Pending home physiotherapy booking: " + booking.date + " — " + booking.slot,
      body: [
        "A new appointment request is waiting for your decision.",
        "",
        "Patient: " + booking.name,
        "Phone: " + booking.phone,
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

function handleAppointmentStatusEdit(event) {
  if (!event || !event.range) return;
  const editedRange = event.range;
  const sheet = editedRange.getSheet();
  const rowNumber = editedRange.getRow();
  if (sheet.getName() !== APPOINTMENT_REQUESTS_SHEET_NAME || editedRange.getColumn() !== 14 || rowNumber < 2) return;

  const requestedStatus = String(event.value || editedRange.getValue() || "").toUpperCase();
  if (requestedStatus !== "CONFIRMED") return;
  const bookingId = String(sheet.getRange(rowNumber, 1).getValue() || "");
  if (!bookingId) return;

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let alertMessage = "";
  try {
    const requestRows = readAppointments_(sheet);
    const request = requestRows.find((row) => row.bookingId === bookingId);
    if (!request) return;
    const currentRow = request.rowNumber;
    const rowValues = sheet.getRange(currentRow, 1, 1, APPOINTMENT_HEADERS.length).getValues()[0];
    if (String(rowValues[13] || "").toUpperCase() !== "CONFIRMED") return;

    const expiresAt = rowValues[14] instanceof Date ? rowValues[14].getTime() : new Date(rowValues[14]).getTime();
    expirePendingRows_(sheet, requestRows, new Date());
    const confirmedSheet = getAppointmentSheets_().confirmed;
    const confirmedRows = readAppointments_(confirmedSheet);
    const hasConflictingBooking = requestRows.some((row) =>
      row.rowNumber !== currentRow &&
      row.date === dateCellString_(rowValues[7]) &&
      row.slotKey === String(rowValues[8]) &&
      row.status === "PENDING"
    ) || confirmedRows.some((row) =>
      row.date === dateCellString_(rowValues[7]) &&
      row.slotKey === String(rowValues[8]) &&
      row.status === "CONFIRMED"
    );

    if (Number.isFinite(expiresAt) && expiresAt <= Date.now()) {
      sheet.getRange(currentRow, 14).setValue("EXPIRED");
      alertMessage = "A pending request expired before it could be confirmed. The slot may have been requested by someone else; check the Appointment Requests tab before contacting the patient.";
    } else if (hasConflictingBooking) {
      sheet.getRange(currentRow, 14).setValue("CONFLICT");
      alertMessage = "A confirmation was blocked because another pending or confirmed booking already uses this slot. Review both appointment tabs before contacting either patient.";
    } else {
      const alreadyConfirmed = confirmedRows.some((row) => row.bookingId === bookingId);
      if (!alreadyConfirmed) {
        const confirmedValues = rowValues.slice();
        confirmedValues[14] = "";
        confirmedValues.push(new Date());
        const destinationRow = confirmedSheet.getLastRow() + 1;
        confirmedSheet.getRange(destinationRow, 1, 1, CONFIRMED_HEADERS.length)
          .setValues([confirmedValues]);
      }
      sheet.deleteRow(currentRow);
    }
  } finally {
    lock.releaseLock();
  }
  if (alertMessage) sendAdminStatusAlert_(alertMessage);
}

function sendAdminStatusAlert_(message) {
  const properties = PropertiesService.getScriptProperties();
  const adminEmail = properties.getProperty("ADMIN_EMAIL") || "bhushanshashiraj74@gmail.com";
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
