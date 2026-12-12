const APPOINTMENT_HOLD_MINUTES = 60;
const DEFAULT_WHATSAPP_ADMIN_PHONE = "919508481837";
const APPOINTMENT_REQUESTS_SHEET_NAME = "Appointment Requests";
const APPOINTMENT_CONFIRMED_SHEET_NAME = "Confirmed Appointments";
const LEGACY_MASTER_SHEET_NAME = "All Details";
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
const BOOKING_ID_INDEX = APPOINTMENT_HEADERS.indexOf("Booking ID");
const DATE_INDEX = APPOINTMENT_HEADERS.indexOf("Appointment Date");
const SLOT_KEY_INDEX = APPOINTMENT_HEADERS.indexOf("Slot Key");
const SLOT_LABEL_INDEX = APPOINTMENT_HEADERS.indexOf("Time Slot");
const STATUS_INDEX = APPOINTMENT_HEADERS.indexOf("Status");
const HOLD_EXPIRES_INDEX = APPOINTMENT_HEADERS.indexOf("Hold Expires At");
const EMAIL_INDEX = APPOINTMENT_HEADERS.indexOf("Patient Email");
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
    const scriptProperties = PropertiesService.getScriptProperties();
    scriptProperties.setProperty("SPREADSHEET_ID", spreadsheet.getId());
    if (!scriptProperties.getProperty("WHATSAPP_ADMIN_PHONE")) {
      scriptProperties.setProperty("WHATSAPP_ADMIN_PHONE", DEFAULT_WHATSAPP_ADMIN_PHONE);
    }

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
    const hasExpiryTrigger = ScriptApp.getProjectTriggers().some((trigger) =>
      trigger.getHandlerFunction() === "expirePendingAppointmentRequests"
    );
    if (!hasExpiryTrigger) {
      ScriptApp.newTrigger("expirePendingAppointmentRequests")
        .timeBased()
        .everyMinutes(5)
        .create();
    }
    return "Appointment Requests and Confirmed Appointments tabs are ready; the All Details tab was removed.";
  } finally {
    lock.releaseLock();
  }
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
    ? "Confirmed appointments remain on this tab. Change to CANCELLED only when the visit is cancelled."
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
    ["EXPIRED", "#f1f5f9", "#475569"],
    ["CONFLICT", "#ffedd5", "#9a3412"]
  ];
  const rules = statusColors
    .filter(([status]) => !isConfirmedSheet || status === "CONFIRMED" || status === "CANCELLED")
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
    const sheets = getAppointmentSheets_();
    expirePendingRows_(sheets.requests, readAppointments_(sheets.requests), new Date());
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
  const action = String(parameters.action || "booking");
  let result;
  try {
    const payload = JSON.parse(String(parameters.payload || "{}"));
    if (action === "status") {
      result = lookupBookingStatus_(payload);
    } else if (action === "booking") {
      if (parameters.website) throw new Error("Invalid request.");
      result = reserveAppointment_(payload);
      if (result.ok) {
        result.notificationSent = notifyAdmin_(result.booking);
        result.whatsappNotification = notifyAdminWhatsApp_(result.booking);
        result.bookingId = result.booking.id;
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
      safeCell_(booking.email),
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
    throw new Error("Appointment sheet columns are outdated. Run setupAppointmentsSheet from the clinic spreadsheet.");
  }
  return { requests: requests, confirmed: confirmed };
}

function lookupBookingStatus_(input) {
  const bookingId = cleanText_(input && input.bookingId, 50).toLowerCase();
  const email = cleanText_(input && input.email, 254).toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId) ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))) {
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
  const adminPhone = properties.getProperty("WHATSAPP_ADMIN_PHONE") || DEFAULT_WHATSAPP_ADMIN_PHONE;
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
          patientNotification = { booking: bookingFromRow_(rowValues), status: "CONFIRMED" };
        }
      }
    } else if (sheetName === APPOINTMENT_REQUESTS_SHEET_NAME) {
      if (!["DECLINED", "CANCELLED", "EXPIRED"].includes(requestedStatus)) return;
      bookingSheet.getRange(currentRow, HOLD_EXPIRES_INDEX + 1).setValue("");
      if (String(event.oldValue || "").toUpperCase() !== requestedStatus) {
        patientNotification = { booking: bookingFromRow_(rowValues), status: requestedStatus };
      }
    } else {
      if (!["CONFIRMED", "CANCELLED"].includes(requestedStatus)) return;
      const previousStatus = String(event.oldValue || "").toUpperCase();
      if (requestedStatus === "CONFIRMED" && previousStatus !== "CONFIRMED") {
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
            patientNotification = { booking: bookingFromRow_(rowValues), status: "CONFIRMED" };
          }
        }
      } else if (requestedStatus === "CANCELLED") {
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
    }
  };
  const message = messages[status];
  if (!message || !booking.email) return false;
  try {
    const statusUrl = bookingStatusUrl_(booking.id);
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

function bookingStatusUrl_(bookingId) {
  return "https://stepup-physio-at-home.vercel.app/booking-status.html?bookingId=" +
    encodeURIComponent(bookingId);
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
