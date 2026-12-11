const APPOINTMENT_HOLD_MINUTES = 60;
const APPOINTMENT_REQUESTS_SHEET_NAME = "Appointment Requests";
const APPOINTMENT_CONFIRMED_SHEET_NAME = "Confirmed Appointments";
const APPOINTMENT_MASTER_SHEET_NAME = "All Details";
const APPOINTMENT_STATUSES = ["PENDING", "CONFIRMED", "DECLINED", "CANCELLED", "EXPIRED", "CONFLICT"];
const CONFIRMED_STATUSES = ["CONFIRMED", "CANCELLED"];
const APPOINTMENT_HEADERS = [
  "Booking ID", "Created At", "Patient Name", "Phone", "Patient Email", "Condition / Service",
  "Concern Duration", "Pain Level", "Appointment Date", "Slot Key", "Time Slot",
  "Home Address", "Map Link", "Plan", "Status", "Hold Expires At"
];
const LEGACY_APPOINTMENT_HEADERS = [
  "Booking ID", "Created At", "Patient Name", "Phone", "Condition / Service",
  "Concern Duration", "Pain Level", "Appointment Date", "Slot Key", "Time Slot",
  "Home Address", "Map Link", "Plan", "Status", "Hold Expires At"
];
const CONFIRMED_HEADERS = APPOINTMENT_HEADERS.concat(["Confirmed At"]);
const LEGACY_CONFIRMED_HEADERS = LEGACY_APPOINTMENT_HEADERS.concat(["Confirmed At"]);
const MASTER_HEADERS = APPOINTMENT_HEADERS.concat(["Confirmed At", "Status Updated At"]);
const BOOKING_ID_INDEX = APPOINTMENT_HEADERS.indexOf("Booking ID");
const DATE_INDEX = APPOINTMENT_HEADERS.indexOf("Appointment Date");
const SLOT_KEY_INDEX = APPOINTMENT_HEADERS.indexOf("Slot Key");
const SLOT_LABEL_INDEX = APPOINTMENT_HEADERS.indexOf("Time Slot");
const STATUS_INDEX = APPOINTMENT_HEADERS.indexOf("Status");
const HOLD_EXPIRES_INDEX = APPOINTMENT_HEADERS.indexOf("Hold Expires At");
const EMAIL_INDEX = APPOINTMENT_HEADERS.indexOf("Patient Email");
const STATUS_COLUMN = STATUS_INDEX + 1;
const CONFIRMED_AT_INDEX = MASTER_HEADERS.indexOf("Confirmed At");
const STATUS_UPDATED_AT_INDEX = MASTER_HEADERS.indexOf("Status Updated At");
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
    const master = getOrCreateMasterSheet_(spreadsheet);
    syncMasterEntries_(master, requestsSheet, confirmedSheet);

    const statusRule = SpreadsheetApp.newDataValidation()
      .requireValueInList(APPOINTMENT_STATUSES, true)
      .setAllowInvalid(false)
      .build();
    requestsSheet.getRange(2, STATUS_COLUMN, Math.max(requestsSheet.getMaxRows() - 1, 1), 1).setDataValidation(statusRule);
    const confirmedStatusRule = SpreadsheetApp.newDataValidation()
      .requireValueInList(CONFIRMED_STATUSES, true)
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
    return "All Details, Appointment Requests, and Confirmed Appointments tabs are ready.";
  } finally {
    lock.releaseLock();
  }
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

function getOrCreateMasterSheet_(spreadsheet) {
  let sheet = spreadsheet.getSheetByName(APPOINTMENT_MASTER_SHEET_NAME);
  if (!sheet) sheet = spreadsheet.insertSheet(APPOINTMENT_MASTER_SHEET_NAME);
  const existingStart = findHeaderSequence_(sheet, MASTER_HEADERS);
  if (existingStart) return { sheet: sheet, startColumn: existingStart };

  const wasEmpty = sheet.getLastRow() === 0;
  const startColumn = Math.max(sheet.getLastColumn(), 0) + 1;
  sheet.getRange(1, startColumn, 1, MASTER_HEADERS.length).setValues([MASTER_HEADERS]);
  sheet.getRange(1, startColumn, 1, MASTER_HEADERS.length).setFontWeight("bold");
  if (wasEmpty) sheet.setFrozenRows(1);
  return { sheet: sheet, startColumn: startColumn };
}

function findHeaderSequence_(sheet, headers) {
  const lastColumn = sheet.getLastColumn();
  if (lastColumn < headers.length) return 0;
  const existingHeaders = sheet.getRange(1, 1, 1, lastColumn).getDisplayValues()[0].map(String);
  for (let start = 0; start <= existingHeaders.length - headers.length; start++) {
    if (headers.every((header, index) => existingHeaders[start + index] === header)) return start + 1;
  }
  return 0;
}

function syncMasterEntries_(master, requestsSheet, confirmedSheet) {
  [
    { sheet: requestsSheet, hasConfirmedAt: false },
    { sheet: confirmedSheet, hasConfirmedAt: true }
  ].forEach((source) => {
    const lastRow = source.sheet.getLastRow();
    if (lastRow < 2) return;
    const rows = source.sheet.getRange(2, 1, lastRow - 1, APPOINTMENT_HEADERS.length).getValues();
    rows.forEach((row, index) => {
      const bookingId = String(row[BOOKING_ID_INDEX] || "");
      if (!bookingId || findMasterRow_(master.sheet, master.startColumn, bookingId)) return;
      const confirmedAt = source.hasConfirmedAt
        ? source.sheet.getRange(index + 2, CONFIRMED_HEADERS.length).getValue()
        : "";
      const masterRow = master.sheet.getLastRow() + 1;
      master.sheet.getRange(masterRow, master.startColumn, 1, MASTER_HEADERS.length)
        .setValues([row.concat([confirmedAt, new Date()])]);
    });
  });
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
      expirePendingRows_(sheets.requests, sheets.master, sheets.masterStartColumn, requestRows, now);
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
    expirePendingRows_(sheets.requests, sheets.master, sheets.masterStartColumn, rows, now);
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
      safeCell_(booking.email),
      safeCell_(booking.problem), safeCell_(booking.painDuration), safeCell_(booking.painLevel),
      booking.date, booking.slotKey, slot[1], safeCell_(booking.location),
      safeCell_(booking.mapLink), safeCell_(booking.plan), "PENDING", expiresAt
    ];
    const masterRow = sheets.master.getLastRow() + 1;
    sheets.master.getRange(masterRow, sheets.masterStartColumn, 1, MASTER_HEADERS.length)
      .setValues([rowValues.concat(["", now])]);
    try {
      const newRow = sheets.requests.getLastRow() + 1;
      sheets.requests.getRange(newRow, 1, 1, rowValues.length).setValues([rowValues]);
    } catch (error) {
      sheets.master.deleteRow(masterRow);
      throw error;
    }
    return {
      ok: true,
      booking: {
        id: bookingId,
        name: booking.name,
        phone: booking.phone,
        email: booking.email,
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
  const master = spreadsheet.getSheetByName(APPOINTMENT_MASTER_SHEET_NAME);
  const masterStartColumn = master ? findHeaderSequence_(master, MASTER_HEADERS) : 0;
  if (!requests || !confirmed || !masterStartColumn) {
    throw new Error("Run setupAppointmentsSheet from the clinic spreadsheet before deploying.");
  }
  return {
    requests: requests,
    confirmed: confirmed,
    master: master,
    masterStartColumn: masterStartColumn
  };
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

function expirePendingRows_(sheet, master, masterStartColumn, rows, now) {
  rows.forEach((row) => {
    const expiry = row.expiresAt instanceof Date ? row.expiresAt.getTime() : new Date(row.expiresAt).getTime();
    if (row.status === "PENDING" && Number.isFinite(expiry) && expiry <= now.getTime()) {
      sheet.getRange(row.rowNumber, STATUS_COLUMN).setValue("EXPIRED");
      row.status = "EXPIRED";
      const masterRow = findMasterRow_(master, masterStartColumn, row.bookingId);
      if (masterRow) {
        master.getRange(masterRow, masterStartColumn + STATUS_INDEX).setValue("EXPIRED");
        master.getRange(masterRow, masterStartColumn + HOLD_EXPIRES_INDEX).setValue("");
        master.getRange(masterRow, masterStartColumn + STATUS_UPDATED_AT_INDEX).setValue(now);
        const masterValues = master.getRange(masterRow, masterStartColumn, 1, MASTER_HEADERS.length).getValues()[0];
        if (!notifyPatient_(bookingFromRow_(masterValues), "EXPIRED")) {
          sendAdminStatusAlert_(
            "The booking hold expired, but the patient could not be emailed. Please contact the patient directly."
          );
        }
      }
    }
  });
}

function findMasterRow_(master, startColumn, bookingId) {
  const lastRow = master.getLastRow();
  if (lastRow < 2) return 0;
  const bookingIds = master.getRange(2, startColumn + BOOKING_ID_INDEX, lastRow - 1, 1).getValues();
  for (let index = 0; index < bookingIds.length; index++) {
    if (String(bookingIds[index][0] || "") === bookingId) return index + 2;
  }
  return 0;
}

function updateMasterStatus_(sheets, bookingId, status, now, confirmedAt) {
  const masterRow = findMasterRow_(sheets.master, sheets.masterStartColumn, bookingId);
  if (!masterRow) throw new Error("The booking was not found in the All Details tab.");
  const start = sheets.masterStartColumn;
  const statusCell = sheets.master.getRange(masterRow, start + STATUS_INDEX);
  const previousStatus = String(statusCell.getValue() || "").toUpperCase();
  statusCell.setValue(status);
  sheets.master.getRange(masterRow, start + HOLD_EXPIRES_INDEX).setValue("");
  if (confirmedAt !== undefined) {
    sheets.master.getRange(masterRow, start + CONFIRMED_AT_INDEX).setValue(confirmedAt);
  }
  sheets.master.getRange(masterRow, start + STATUS_UPDATED_AT_INDEX).setValue(now);
  return previousStatus;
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
  if (!APPOINTMENT_STATUSES.includes(requestedStatus)) return;
  const bookingId = String(sheet.getRange(rowNumber, 1).getValue() || "");
  if (!bookingId) return;

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let alertMessage = "";
  let patientNotification = null;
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
      expirePendingRows_(sheets.requests, sheets.master, sheets.masterStartColumn, requestRows, now);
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
        updateMasterStatus_(sheets, bookingId, "EXPIRED", now);
        alertMessage = "A pending request expired before it could be confirmed. The slot may have been requested by someone else; check the Appointment Requests tab.";
        patientNotification = { booking: bookingFromRow_(rowValues), status: "EXPIRED" };
      } else if (hasConflictingBooking) {
        bookingSheet.getRange(currentRow, STATUS_COLUMN).setValue("CONFLICT");
        updateMasterStatus_(sheets, bookingId, "CONFLICT", now);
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
        const previousStatus = updateMasterStatus_(sheets, bookingId, "CONFIRMED", now, confirmedAt);
        bookingSheet.deleteRow(currentRow);
        if (previousStatus !== "CONFIRMED") {
          patientNotification = { booking: bookingFromRow_(rowValues), status: "CONFIRMED" };
        }
      }
    } else if (sheetName === APPOINTMENT_REQUESTS_SHEET_NAME) {
      if (!["DECLINED", "CANCELLED", "EXPIRED"].includes(requestedStatus)) return;
      bookingSheet.getRange(currentRow, HOLD_EXPIRES_INDEX + 1).setValue("");
      const previousStatus = updateMasterStatus_(sheets, bookingId, requestedStatus, now);
      if (previousStatus !== requestedStatus) {
        patientNotification = { booking: bookingFromRow_(rowValues), status: requestedStatus };
      }
    } else {
      if (!["CONFIRMED", "CANCELLED"].includes(requestedStatus)) return;
      const previousStatus = getMasterStatus_(sheets, bookingId);
      if (requestedStatus === "CONFIRMED" && previousStatus !== "CONFIRMED") {
        const requestRows = readAppointments_(sheets.requests);
        expirePendingRows_(sheets.requests, sheets.master, sheets.masterStartColumn, requestRows, now);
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
          updateMasterStatus_(sheets, bookingId, "CANCELLED", now);
          alertMessage = "A cancelled appointment could not be re-confirmed because the slot is no longer available.";
        } else {
          const previousStatus = updateMasterStatus_(sheets, bookingId, "CONFIRMED", now, now);
          if (previousStatus !== "CONFIRMED") {
            patientNotification = { booking: bookingFromRow_(rowValues), status: "CONFIRMED" };
          }
        }
      } else if (requestedStatus === "CANCELLED") {
        const previousStatus = updateMasterStatus_(sheets, bookingId, "CANCELLED", now);
        if (previousStatus !== "CANCELLED") {
          patientNotification = { booking: bookingFromRow_(rowValues), status: "CANCELLED" };
        }
      }
    }
  } finally {
    lock.releaseLock();
  }
  if (alertMessage) sendAdminStatusAlert_(alertMessage);
  if (patientNotification && !notifyPatient_(patientNotification.booking, patientNotification.status)) {
    sendAdminStatusAlert_(
      "The booking status was updated to " + patientNotification.status +
      ", but the patient email could not be sent. Please contact the patient directly."
    );
  }
}

function bookingFromRow_(rowValues) {
  return {
    id: String(rowValues[BOOKING_ID_INDEX] || ""),
    name: String(rowValues[2] || ""),
    email: String(rowValues[EMAIL_INDEX] || ""),
    date: dateCellString_(rowValues[DATE_INDEX]),
    slot: String(rowValues[SLOT_LABEL_INDEX] || "")
  };
}

function getMasterStatus_(sheets, bookingId) {
  const row = findMasterRow_(sheets.master, sheets.masterStartColumn, bookingId);
  if (!row) throw new Error("The booking was not found in the All Details tab.");
  return String(sheets.master.getRange(row, sheets.masterStartColumn + STATUS_INDEX).getValue() || "")
    .toUpperCase();
}

function notifyPatient_(booking, status) {
  const messages = {
    CONFIRMED: {
      subject: "Your physiotherapy appointment is confirmed",
      body: "The clinic has confirmed your home physiotherapy appointment."
    },
    DECLINED: {
      subject: "Update on your physiotherapy appointment request",
      body: "The clinic could not approve your appointment request. Please contact the clinic if you would like to choose another time."
    },
    CONFLICT: {
      subject: "Update: your appointment time could not be confirmed",
      body: "Your requested time is no longer available, so the clinic could not confirm this appointment. Please contact the clinic to choose another time."
    },
    CANCELLED: {
      subject: "Your physiotherapy appointment was cancelled",
      body: "Your home physiotherapy appointment has been cancelled. Please contact the clinic if you need help rescheduling."
    },
    EXPIRED: {
      subject: "Your physiotherapy appointment request expired",
      body: "The clinic did not confirm your request within the 60-minute hold period. Please submit a new request to choose an available time."
    }
  };
  const message = messages[status];
  if (!message || !booking.email) return false;
  try {
    MailApp.sendEmail({
      to: booking.email,
      subject: message.subject,
      body: [
        "Hello " + booking.name + ",",
        "",
        message.body,
        "",
        "Requested date: " + booking.date,
        "Requested time: " + booking.slot,
        "",
        "Step Up Physio At Home"
      ].join("\n")
    });
    return true;
  } catch (error) {
    console.error("Patient status email failed: " + safeMessage_(error));
    return false;
  }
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
