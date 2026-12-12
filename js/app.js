const APPOINTMENT_API_URL = window.STEPUP_APPOINTMENT_API_URL || "";
let appointmentWizardController = null;

function bookingText(key, fallback, values) {
  return window.stepUpText ? window.stepUpText(key, values, fallback) : fallback;
}

function showBookingStatusLink(element, message, bookingId, statusToken) {
  element.textContent = message;
  if (!bookingId) return;

  element.appendChild(document.createElement("br"));
  element.appendChild(document.createTextNode(
    bookingText("booking.reference", "Booking ID") + ": " + bookingId + " · "
  ));
  const link = document.createElement("a");
  const statusUrl = new URL("booking-status.html", window.location.href);
  statusUrl.searchParams.set("bookingId", bookingId);
  if (statusToken) statusUrl.searchParams.set("statusToken", statusToken);
  link.href = statusUrl.toString();
  link.textContent = bookingText("booking.checkStatus", "Check booking status");
  link.className = "font-bold underline underline-offset-2";
  element.appendChild(link);
}

// 1. Saare modular HTML sections ko index.html me load karne ka function
async function loadSections() {
  const sections = [
    { id: "sec-navbar", file: "sections/navbar.html" },
    { id: "sec-hero", file: "sections/hero.html" },
    { id: "sec-about", file: "sections/about.html" },
    { id: "sec-specialities", file: "sections/specialities.html" },
    { id: "sec-health-support", file: "sections/health-support.html" },
    { id: "sec-progress-tracker", file: "sections/progress-tracker.html" },
    { id: "sec-process", file: "sections/process.html" },
    { id: "sec-pricing", file: "sections/pricing.html" },
    { id: "sec-reviews", file: "sections/reviews.html" },
    { id: "sec-faq", file: "sections/faq.html" },
    { id: "sec-appointment", file: "sections/appointment.html" },
    { id: "sec-footer", file: "sections/footer.html" }
  ];

  await Promise.all(sections.map(async (sec) => {
    try {
      const container = document.getElementById(sec.id);
      if (!container) return;
      // Production builds include section markup in index.html for crawlers and no-JS visitors.
      if (container.innerHTML.trim()) return;
      const response = await fetch(sec.file);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} while loading ${sec.file}`);
      }
      const html = await response.text();
      container.innerHTML = html;
    } catch (err) {
      console.error(`Error loading ${sec.file}:`, err);
      const container = document.getElementById(sec.id);
      if (container) container.textContent = "This section could not be loaded. Please refresh the page or contact us by phone.";
    }
  }));

  if (window.applyStepUpLanguage) window.applyStepUpLanguage(document);
  appointmentWizardController = initAppointmentWizard();
  // Load the map library only when the booking map is close to the viewport.
  initLazyInteractiveMap();
  initCardSliders();
  initPainChecker();
  initRecoveryTracker();
  initConnectivityStatus();
  const dateInput = document.getElementById("patientDate");
  if (dateInput) dateInput.min = localDateString();
  initBookingSchedule();
  const progressDate = document.getElementById("progressDate");
  if (progressDate) progressDate.value = localDateString();
}

// Page load hote hi sections link karein
window.addEventListener("DOMContentLoaded", () => {
  if (document.getElementById("bookingStatusLookupForm")) {
    initBookingStatus();
    return;
  }
  loadSections();
});

function localDateString() {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 10);
}

function initConnectivityStatus() {
  const statusEl = document.getElementById("networkStatus");
  if (!statusEl) return;

  const updateStatus = () => {
    if (!navigator.onLine) {
      statusEl.dataset.wasOffline = "true";
      statusEl.textContent = bookingText("booking.offline", "You are offline. Booking needs an internet connection; your form details will stay on this page.");
      statusEl.classList.remove("hidden");
      return;
    }

    if (statusEl.dataset.wasOffline === "true") {
      statusEl.textContent = bookingText("booking.online", "Connection restored. You can continue your booking.");
      statusEl.classList.remove("hidden");
      statusEl.dataset.wasOffline = "false";
      window.setTimeout(() => statusEl.classList.add("hidden"), 5000);
    } else {
      statusEl.classList.add("hidden");
    }
  };

  window.addEventListener("offline", () => {
    statusEl.dataset.wasOffline = "true";
    updateStatus();
  });
  window.addEventListener("online", updateStatus);
  updateStatus();
}

function initBookingSchedule() {
  const dateInput = document.getElementById("patientDate");
  const slotSelect = document.getElementById("patientSlot");
  const statusEl = document.getElementById("slotAvailabilityStatus");
  if (!dateInput || !slotSelect || !statusEl) return;

  if (!APPOINTMENT_API_URL) {
    slotSelect.disabled = true;
    statusEl.textContent = bookingText("booking.scheduleUnavailable", "Online slot requests are temporarily unavailable while the clinic schedule is being connected. Please call the clinic.");
    return;
  }

  dateInput.addEventListener("change", () => refreshAvailableSlots(dateInput.value));
  document.addEventListener("stepup-language-change", () => {
    if (dateInput.value) {
      refreshAvailableSlots(dateInput.value, true);
    } else {
      statusEl.textContent = bookingText("booking.chooseDate", "Choose a date to check available times.");
    }
  });
}

let availabilityRequestSequence = 0;

function requestAvailableSlots(date) {
  return new Promise((resolve, reject) => {
    const randomHex = Math.random().toString(16).slice(2).padEnd(16, "0").slice(0, 16);
    const callbackName = `stepUpAvailabilityCallback_${randomHex}`;
    const script = document.createElement("script");
    const timeoutId = window.setTimeout(() => {
      cleanup();
      reject(new Error("Availability request timed out."));
    }, 10000);

    function cleanup() {
      window.clearTimeout(timeoutId);
      delete window[callbackName];
      script.remove();
    }

    window[callbackName] = (result) => {
      cleanup();
      if (!result || !result.ok || result.date !== date || !Array.isArray(result.slots)) {
        reject(new Error(result && result.error ? result.error : "Could not load available times."));
        return;
      }
      resolve({
        slots: result.slots,
        suggestions: Array.isArray(result.suggestions) ? result.suggestions : []
      });
    };
    script.onerror = () => {
      cleanup();
      reject(new Error("Could not connect to the appointment schedule."));
    };
    script.src = `${APPOINTMENT_API_URL}?action=availability&date=${encodeURIComponent(date)}&callback=${callbackName}&_=${Date.now()}`;
    document.head.appendChild(script);
  });
}

function renderNearbyDateSuggestions(suggestions) {
  const container = document.getElementById("nearbyDateSuggestions");
  const options = document.getElementById("nearbyDateOptions");
  const dateInput = document.getElementById("patientDate");
  if (!container || !options || !dateInput) return;

  options.replaceChildren();
  if (!suggestions.length) {
    container.classList.add("hidden");
    return;
  }

  const language = window.stepUpLanguage ? window.stepUpLanguage() : "en";
  suggestions.forEach((suggestion) => {
    const button = document.createElement("button");
    const date = new Date(`${suggestion.date}T12:00:00`);
    const dateLabel = date.toLocaleDateString(language === "hi" ? "hi-IN" : "en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short"
    });
    const slotLabel = bookingText("booking.nearbySlots", `${suggestion.slotCount} slots`, suggestion.slotCount);
    button.type = "button";
    button.textContent = `${dateLabel} · ${slotLabel}`;
    button.className = "rounded-lg border border-teal-500/60 px-3 py-2 text-xs font-bold text-teal-100 hover:bg-teal-800";
    button.addEventListener("click", () => {
      dateInput.value = suggestion.date;
      dateInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    options.appendChild(button);
  });
  container.classList.remove("hidden");
}

async function refreshAvailableSlots(date, preserveSelection = false) {
  const slotSelect = document.getElementById("patientSlot");
  const statusEl = document.getElementById("slotAvailabilityStatus");
  if (!slotSelect || !statusEl) return;

  renderNearbyDateSuggestions([]);
  const selectedSlot = preserveSelection ? slotSelect.value : "";
  const requestSequence = ++availabilityRequestSequence;
  slotSelect.disabled = true;
  slotSelect.replaceChildren(new Option(bookingText("booking.checking", "Checking available times..."), ""));
  statusEl.textContent = bookingText("booking.checking", "Checking the schedule...");

  if (!date) {
    slotSelect.replaceChildren(new Option(bookingText("booking.slotFirst", "Select a date first"), ""));
    statusEl.textContent = bookingText("booking.chooseDate", "Choose a date to check available times.");
    return;
  }

  try {
    const availability = await requestAvailableSlots(date);
    if (requestSequence !== availabilityRequestSequence) return;
    const slots = availability.slots;
    slotSelect.replaceChildren(new Option(bookingText("booking.slotSelect", "Select an available time"), ""));
    slots.forEach((slot) => {
      slotSelect.add(new Option(slot.label, slot.value));
    });
    if (selectedSlot && slots.some((slot) => slot.value === selectedSlot)) {
      slotSelect.value = selectedSlot;
    }
    slotSelect.disabled = slots.length === 0;
    renderNearbyDateSuggestions(slots.length ? [] : availability.suggestions);
    statusEl.textContent = slots.length
      ? bookingText(
        "booking.available",
        `${slots.length} time ${slots.length === 1 ? "slot is" : "slots are"} available. A request holds a selected time for up to 60 minutes pending clinic approval.`,
        slots.length
      )
      : bookingText("booking.noneAvailable", "No times are available on this date. Please choose another date or call the clinic.");
  } catch (error) {
    if (requestSequence !== availabilityRequestSequence) return;
    slotSelect.replaceChildren(new Option(bookingText("booking.availabilityError", "Availability unavailable"), ""));
    statusEl.textContent = bookingText("booking.availabilityError", "We couldn't check the schedule. Please try again or call the clinic.");
    console.error("Schedule availability failed:", error);
  }
}

function submitAppointmentRequest(booking, action = "booking") {
  return new Promise((resolve, reject) => {
    if (!APPOINTMENT_API_URL) {
      reject(new Error("The clinic schedule has not been connected yet."));
      return;
    }

    const requestId = `booking_${Date.now()}_${Math.random().toString(16).slice(2)}`;
    const frameName = `stepUpBookingFrame_${requestId}`;
    const iframe = document.createElement("iframe");
    iframe.name = frameName;
    iframe.title = "Booking request response";
    iframe.hidden = true;
    iframe.setAttribute("aria-hidden", "true");
    document.body.appendChild(iframe);

    const form = document.createElement("form");
    form.method = "POST";
    form.action = APPOINTMENT_API_URL;
    form.target = frameName;
    form.hidden = true;
    [
      ["action", action],
      ["requestId", requestId],
      ["payload", JSON.stringify(booking)],
      ["website", ""]
    ].forEach(([name, value]) => {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = name;
      input.value = value;
      form.appendChild(input);
    });
    document.body.appendChild(form);

    const timeoutId = window.setTimeout(() => finish(new Error("The clinic schedule did not respond. Please try again.")), 15000);
    const handleMessage = (event) => {
      // Apps Script responds from a nested Google sandbox frame, not iframe.contentWindow.
      const trustedGoogleOrigin = event.origin === "https://script.google.com" ||
        /^https:\/\/(?:[a-z0-9-]+-)?script\.googleusercontent\.com$/i.test(event.origin);
      if (!trustedGoogleOrigin) return;
      const message = event.data;
      if (!message || message.source !== "stepup-appointment-api" || message.requestId !== requestId) return;
      finish(null, message.result);
    };

    function finish(error, result) {
      window.clearTimeout(timeoutId);
      window.removeEventListener("message", handleMessage);
      form.remove();
      iframe.remove();
      if (error) reject(error);
      else resolve(result);
    }

    window.addEventListener("message", handleMessage);
    form.submit();
  });
}

function initBookingStatus() {
  const form = document.getElementById("bookingStatusLookupForm");
  if (!form) return;

  const bookingIdInput = document.getElementById("bookingReference");
  const emailInput = document.getElementById("statusEmail");
  const statusMessage = document.getElementById("statusLookupMessage");
  const details = document.getElementById("bookingStatusDetails");
  const changeForm = document.getElementById("bookingChangeRequestForm");
  const changeType = document.getElementById("statusChangeType");
  const preferredFields = document.getElementById("statusChangePreferredFields");
  const preferredDate = document.getElementById("statusChangeDate");
  const preferredTime = document.getElementById("statusChangeTime");
  const changeEmail = document.getElementById("statusChangeEmail");
  const changeMessage = document.getElementById("statusChangeRequestMessage");
  const submitButton = form.querySelector('button[type="submit"]');
  const changeSubmitButton = changeForm && changeForm.querySelector('button[type="submit"]');
  const queryParameters = new URLSearchParams(window.location.search);
  const queryBookingId = queryParameters.get("bookingId");
  const queryStatusToken = queryParameters.get("statusToken");
  const emailField = emailInput && emailInput.closest("div");
  if (bookingIdInput && queryBookingId) {
    bookingIdInput.value = queryBookingId;
    const isLegacyPrivateLink = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(queryBookingId);
    if (queryStatusToken || isLegacyPrivateLink) {
      if (emailInput) emailInput.required = false;
      if (emailField) emailField.classList.add("hidden");
    }
  }
  const localized = (key, fallback) => window.stepUpText
    ? window.stepUpText(key, undefined, fallback)
    : fallback;
  const statusCopy = {
    PENDING: ["status.pending", "Your request is waiting for the clinic's review. It is not confirmed yet."],
    CONFIRMED: ["status.confirmed", "Your appointment is confirmed by the clinic."],
    COMPLETED: ["status.completed", "The clinic has marked your physiotherapy session as complete. We hope your visit went well."],
    DECLINED: ["status.declined", "The clinic could not approve this request. Contact the clinic if you need help choosing another time."],
    CANCELLED: ["status.cancelled", "This appointment has been cancelled. Contact the clinic if you need help rescheduling."],
    EXPIRED: ["status.expired", "The request hold expired before confirmation. Please submit a new request to choose an available time."],
    CONFLICT: ["status.conflict", "This time could not be confirmed because it was no longer available."]
  };
  const renderStatusCopy = () => {
    if (!details || !details.dataset.status) return;
    const copy = statusCopy[details.dataset.status] || ["status.unknown", "The clinic has updated this booking. Contact the clinic if you need help."];
    document.getElementById("bookingStatusValue").textContent = localized(copy[0], copy[1]);
  };
  const updatePreferredFields = () => {
    const needsPreferredTime = changeType && changeType.value === "RESCHEDULE";
    if (preferredFields) preferredFields.classList.toggle("hidden", !needsPreferredTime);
    if (preferredDate) {
      preferredDate.required = Boolean(needsPreferredTime);
      if (needsPreferredTime) preferredDate.min = localDateString();
    }
    if (preferredTime) preferredTime.required = Boolean(needsPreferredTime);
  };
  if (changeType) {
    changeType.addEventListener("change", updatePreferredFields);
    updatePreferredFields();
  }
  document.addEventListener("stepup-language-change", renderStatusCopy);

  const checkStatus = async () => {
    if (!statusMessage || !details || !bookingIdInput || !emailInput) return;

    details.classList.add("hidden");
    statusMessage.textContent = localized("status.loading", "Checking your booking...");
    statusMessage.classList.remove("hidden");
    if (submitButton) submitButton.disabled = true;

    try {
      const result = await submitAppointmentRequest({
        bookingId: bookingIdInput.value.trim(),
        email: emailInput.value.trim(),
        statusToken: queryStatusToken || ""
      }, "status");
      if (!result || !result.ok) {
        statusMessage.textContent = result && result.code === "SLOT_UNAVAILABLE"
          ? localized("status.slotUnavailable", "That time is no longer available. Submit a new request to choose another time.")
          : localized(
            "status.error",
            result && result.error ? result.error : "We couldn't check the booking. Please verify the details and try again."
          );
        return;
      }
      if (!result.found) {
        statusMessage.textContent = localized("status.notFound", "We couldn't find a matching booking. Check the booking ID and the email used for the request.");
        return;
      }

      details.dataset.status = result.status;
      renderStatusCopy();
      document.getElementById("bookingDateValue").textContent = result.date;
      document.getElementById("bookingTimeValue").textContent = result.slot;
      if (changeForm) {
        const canRequestChange = result.status === "PENDING" || result.status === "CONFIRMED";
        changeForm.classList.toggle("hidden", !canRequestChange);
        if (changeEmail && emailInput.value.trim()) changeEmail.value = emailInput.value.trim();
      }
      details.classList.remove("hidden");
      statusMessage.classList.add("hidden");

      const calendarLink = document.getElementById("statusCalendarLink");
      const calendarUrl = result.status === "CONFIRMED"
        ? buildGoogleCalendarLink({ ...result, bookingId: bookingIdInput.value.trim() })
        : "";
      if (calendarLink && calendarUrl) {
        calendarLink.href = calendarUrl;
        calendarLink.classList.remove("hidden");
      } else if (calendarLink) {
        calendarLink.classList.add("hidden");
      }
    } catch (error) {
      console.error("Booking status lookup failed:", error);
      statusMessage.textContent = localized("status.error", "We couldn't reach the clinic schedule. Please try again or call the clinic.");
    } finally {
      if (submitButton) submitButton.disabled = false;
    }
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    await checkStatus();
  });

  if (changeForm) {
    changeForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!bookingIdInput || !changeType || !changeEmail || !changeMessage) return;

      changeMessage.textContent = localized("status.changeSending", "Sending your request...");
      changeMessage.classList.remove("hidden");
      if (changeSubmitButton) changeSubmitButton.disabled = true;
      try {
        const result = await submitAppointmentRequest({
          bookingId: bookingIdInput.value.trim(),
          email: changeEmail.value.trim(),
          requestType: changeType.value,
          preferredDate: preferredDate ? preferredDate.value : "",
          preferredSlot: preferredTime ? preferredTime.value : "",
          consent: document.getElementById("statusChangeConsent").checked
        }, "changeRequest");
        if (!result || !result.ok) {
          changeMessage.textContent = result && result.code === "CHANGE_REQUEST_PENDING"
            ? localized("status.changePending", "A request for this booking is already waiting for the clinic. Please wait for their response.")
            : localized(
              "status.changeError",
              result && result.error ? result.error : "We couldn't send the request. Check the details or call the clinic."
            );
          return;
        }

        const patientReceiptFailed = result.patientReceiptSent !== true;
        const adminNotificationFailed = result.notificationSent === false;
        if (patientReceiptFailed && adminNotificationFailed) {
          changeMessage.textContent = localized(
            "status.changeBothEmailError",
            "Your request was saved, but neither email could be confirmed. Please call the clinic to verify it was received."
          );
        } else if (patientReceiptFailed) {
          changeMessage.textContent = localized(
            "status.changeReceiptError",
            "Your request was sent to the clinic, but we couldn't confirm a receipt email to you. The existing booking is unchanged."
          );
        } else if (adminNotificationFailed) {
          changeMessage.textContent = localized(
            "status.changeDoneNoEmail",
            "Your request is recorded and a receipt was emailed to you, but the clinic may not have received an alert. Please call to confirm."
          );
        } else {
          changeMessage.textContent = localized(
            "status.changeDone",
            "Your request was sent to the clinic and a receipt email was sent to you. The existing booking has not changed."
          );
        }
        changeForm.reset();
        updatePreferredFields();
      } catch (error) {
        console.error("Booking change request failed:", error);
        changeMessage.textContent = localized("status.changeError", "We couldn't send the request. Check the details or call the clinic.");
      } finally {
        if (changeSubmitButton) changeSubmitButton.disabled = false;
      }
    });
  }

  if (queryBookingId && bookingIdInput && bookingIdInput.checkValidity()) checkStatus();
}

function buildGoogleCalendarLink(booking) {
  const slot = String(booking.slotKey || "").split("-");
  if (slot.length !== 2 || !/^\d{2}:\d{2}$/.test(slot[0]) || !/^\d{2}:\d{2}$/.test(slot[1])) return "";
  const formatDateTime = (time) => booking.date.replace(/-/g, "") + "T" + time.replace(":", "") + "00";
  const query = [
    ["action", "TEMPLATE"],
    ["text", "Physiotherapy appointment - Step Up Physio At Home"],
    ["dates", formatDateTime(slot[0]) + "/" + formatDateTime(slot[1])],
    ["details", "Booking reference: " + (booking.bookingId || "")],
    ["ctz", "Asia/Kolkata"]
  ].map(([key, value]) => encodeURIComponent(key) + "=" + encodeURIComponent(value)).join("&");
  return "https://calendar.google.com/calendar/render?" + query;
}

function initRecoveryTracker() {
  const form = document.getElementById("progressEntryForm");
  const scoreInput = document.getElementById("painScore");
  const scoreValue = document.getElementById("painScoreValue");
  const entriesList = document.getElementById("progressEntries");
  const statusEl = document.getElementById("progressStatus");
  const downloadButton = document.getElementById("downloadProgress");
  const clearButton = document.getElementById("clearProgress");
  if (!form || !scoreInput || !scoreValue || !entriesList || !statusEl || !downloadButton || !clearButton) return;

  const entries = [];
  scoreInput.addEventListener("input", () => {
    scoreValue.textContent = scoreInput.value;
  });

  const renderEntries = () => {
    entriesList.replaceChildren();
    entries.forEach((entry) => {
      const item = document.createElement("li");
      item.className = "flex flex-col gap-1 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between";
      const date = document.createElement("strong");
      date.className = "text-sm text-slate-900";
      date.textContent = entry.date;
      const details = document.createElement("span");
      details.className = "text-sm text-slate-600";
      details.textContent = `Pain score ${entry.painScore}/10${entry.note ? ` — ${entry.note}` : ""}`;
      item.append(date, details);
      entriesList.appendChild(item);
    });
    downloadButton.disabled = entries.length === 0;
    clearButton.disabled = entries.length === 0;
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (entries.length >= 30) {
      statusEl.textContent = "You can keep up to 30 entries at a time. Download or clear the current notes to continue.";
      return;
    }
    const formData = new FormData(form);
    entries.push({
      date: String(formData.get("date")),
      painScore: String(formData.get("painScore")),
      note: String(formData.get("note") || "").trim()
    });
    entries.sort((a, b) => a.date.localeCompare(b.date));
    renderEntries();
    statusEl.textContent = "Note added to this page only. It has not been sent or saved.";
    const noteInput = document.getElementById("progressNote");
    if (noteInput) noteInput.value = "";
  });

  downloadButton.addEventListener("click", () => {
    if (!entries.length) return;
    const escapeCsv = (value) => `"${String(value).replace(/"/g, '""')}"`;
    const csv = [
      ["Date", "Pain score (0-10)", "Activity or progress note"].map(escapeCsv).join(","),
      ...entries.map((entry) => [entry.date, entry.painScore, entry.note].map(escapeCsv).join(","))
    ].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const downloadLink = document.createElement("a");
    downloadLink.href = url;
    downloadLink.download = "recovery-notes.csv";
    document.body.appendChild(downloadLink);
    downloadLink.click();
    downloadLink.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  clearButton.addEventListener("click", () => {
    entries.length = 0;
    renderEntries();
    statusEl.textContent = "All temporary notes have been cleared.";
  });
}

// 2. Mobile Menu Toggle & Date Picker Helper
function toggleMenu() {
  const menu = document.getElementById("mobileMenu");
  const button = document.getElementById("mobileMenuBtn");
  if (menu) {
    const isOpening = menu.classList.contains("hidden");
    menu.classList.toggle("hidden", !isOpening);
    if (button) button.setAttribute("aria-expanded", String(isOpening));
  }
}

function openDateCalendar(inputEl) {
  if (!inputEl) return;
  if (typeof inputEl.showPicker === "function") {
    try {
      inputEl.showPicker();
    } catch (err) {
      // Fallback if browser blocks programmatic showPicker
    }
  }
}

// 3. Interactive Map Initialization (Noida & Delhi NCR)
let map;
let marker;
let leafletLoadPromise;
const defaultLat = 28.5823;
const defaultLng = 77.3100;

function loadLeaflet() {
  if (typeof L !== "undefined") return Promise.resolve();
  if (leafletLoadPromise) return leafletLoadPromise;

  leafletLoadPromise = new Promise((resolve, reject) => {
    const stylesheet = document.createElement("link");
    stylesheet.rel = "stylesheet";
    stylesheet.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
    document.head.appendChild(stylesheet);

    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.onload = () => resolve();
    script.onerror = () => {
      leafletLoadPromise = null;
      reject(new Error("The interactive map library could not be loaded."));
    };
    document.head.appendChild(script);
  });

  return leafletLoadPromise;
}

function initLazyInteractiveMap() {
  const mapEl = document.getElementById("mapPicker");
  if (!mapEl) return;

  let started = false;
  const startMap = async () => {
    if (started) return;
    started = true;
    try {
      await loadLeaflet();
      initInteractiveMap();
    } catch (error) {
      started = false;
      console.error("Interactive map initialization failed:", error);
      const statusEl = document.getElementById("locationStatus");
      if (statusEl) {
        statusEl.classList.remove("hidden");
        statusEl.textContent = "The map could not be loaded. You can still enter your address and book a visit.";
      }
    }
  };

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        startMap();
      }
    }, { rootMargin: "300px" });
    observer.observe(mapEl);
  } else {
    startMap();
  }
}

function initInteractiveMap() {
  const mapEl = document.getElementById("mapPicker");
  if (!mapEl || typeof L === "undefined") return;

  if (map) {
    map.remove();
    map = null;
    marker = null;
  }

  map = L.map("mapPicker").setView([defaultLat, defaultLng], 12);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors"
  }).addTo(map);

  marker = L.marker([defaultLat, defaultLng], { draggable: true }).addTo(map);

  marker.on("dragend", function () {
    const pos = marker.getLatLng();
    updatePinnedLocation(pos.lat, pos.lng, true);
  });

  map.on("click", function (e) {
    marker.setLatLng(e.latlng);
    updatePinnedLocation(e.latlng.lat, e.latlng.lng, true);
  });

  setTimeout(() => {
    map.invalidateSize();
  }, 250);
}

async function updatePinnedLocation(lat, lng, fetchAddress = true) {
  const fixedLat = Number(lat).toFixed(6);
  const fixedLng = Number(lng).toFixed(6);
  const googleMapsUrl = `https://www.google.com/maps?q=${fixedLat},${fixedLng}`;

  const gpsInput = document.getElementById("gpsMapLink");
  if (gpsInput) {
    gpsInput.value = googleMapsUrl;
  }

  const statusEl = document.getElementById("locationStatus");
  if (statusEl) {
    statusEl.classList.remove("hidden");
    statusEl.textContent = "Map pin saved. Navigation link attached to your booking.";
  }

  if (fetchAddress) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${fixedLat}&lon=${fixedLng}`
      );
      const data = await res.json();
      const locInput = document.getElementById("patientLocation");
      if (data && data.display_name && locInput) {
        locInput.value = data.display_name;
      }
    } catch (err) {
      console.log("Reverse geocode skipped:", err);
    }
  }
}

function focusCityOnMap(city) {
  const locInput = document.getElementById("patientLocation");
  if (locInput && (!locInput.value.trim() || locInput.value === "Noida - " || locInput.value === "Delhi - ")) {
    locInput.value = `${city} - `;
    locInput.focus();
  }

  if (map && marker) {
    if (city === "Noida") {
      map.setView([28.5355, 77.3910], 13);
      marker.setLatLng([28.5355, 77.3910]);
    } else {
      map.setView([28.6139, 77.2090], 12);
      marker.setLatLng([28.6139, 77.2090]);
    }
    setTimeout(() => map.invalidateSize(), 300);
  }
}

function toggleOtherPlanInput() {
  const planSelect = document.getElementById("selectedPlan");
  const otherBox = document.getElementById("otherPlanBox");
  const otherInput = document.getElementById("otherPlanText");
  if (!planSelect || !otherBox || !otherInput) return;

  if (planSelect.value === "Other") {
    otherBox.classList.remove("hidden");
    otherInput.required = true;
    otherInput.focus();
  } else {
    otherBox.classList.add("hidden");
    otherInput.required = false;
    otherInput.value = "";
  }
}

function selectPlan(planName) {
  const planInput = document.getElementById("selectedPlan");
  if (!planInput) return;

  if (planInput.tagName === "SELECT") {
    const cleanName = planName.toLowerCase();
    const matchedOption = Array.from(planInput.options).find(
      (opt) =>
        opt.value !== "Other" &&
        (opt.value.toLowerCase().includes(cleanName) || opt.text.toLowerCase().includes(cleanName))
    );

    if (matchedOption) {
      planInput.value = matchedOption.value;
      toggleOtherPlanInput();
      return;
    }

    planInput.value = "Other";
    toggleOtherPlanInput();
    const otherInput = document.getElementById("otherPlanText");
    if (otherInput) {
      otherInput.value = planName;
    }
  } else {
    planInput.value = planName;
  }
}

function toggleOtherInput() {
  const check = document.getElementById("otherProblemCheck");
  const box = document.getElementById("otherProblemBox");
  const input = document.getElementById("otherProblemText");
  if (!check || !box || !input) return;

  if (check.checked) {
    box.classList.remove("hidden");
    input.required = true;
    input.focus();
  } else {
    box.classList.add("hidden");
    input.required = false;
    input.value = "";
  }
}

function detectCurrentLocation() {
  const statusEl = document.getElementById("locationStatus");
  const gpsBtn = document.getElementById("gpsBtn");

  if (!navigator.geolocation) {
    if (statusEl) {
      statusEl.classList.remove("hidden");
      statusEl.innerText = "GPS not supported by browser. Please tap on the map to pin your location.";
    }
    return;
  }

  if (gpsBtn) {
    gpsBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Detecting...';
  }
  if (statusEl) {
    statusEl.classList.remove("hidden");
    statusEl.innerText = "Fetching your current GPS location...";
  }

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;

      if (map && marker) {
        map.setView([lat, lng], 16);
        marker.setLatLng([lat, lng]);
      }

      await updatePinnedLocation(lat, lng, true);

      if (gpsBtn) {
        gpsBtn.innerHTML = '<i class="fa-solid fa-check"></i> Current Location Pinned';
      }
    },
    () => {
      if (gpsBtn) {
        gpsBtn.innerHTML = '<i class="fa-solid fa-location-crosshairs"></i> Use Current Location';
      }
      if (statusEl) {
        statusEl.classList.remove("hidden");
        statusEl.innerText = "Location permission blocked. Please tap/drag the pin directly on the map above.";
      }
    },
    { enableHighAccuracy: true, timeout: 10000 }
  );
}

// 4. Pain Area Recommendation Checker
let recommendedProblemValue = "";

const painRecommendations = {
  neck: {
    title: "Orthopaedic Rehabilitation",
    text: "Usually suitable for neck pain, back pain, stiffness and posture-related musculoskeletal problems.",
    problemValue: "Neck Pain & Back Pain"
  },
  knee: {
    title: "Orthopaedic Rehabilitation",
    text: "Usually suitable for knee pain, joint stiffness, arthritis and mobility problems.",
    problemValue: "Orthopaedic Rehabilitation"
  },
  shoulder: {
    title: "Frozen Shoulder & Joint Care",
    text: "Usually suitable for shoulder stiffness, restricted movement or frozen shoulder.",
    problemValue: "Frozen Shoulder"
  },
  "post-surgery": {
    title: "Post-Surgical Rehabilitation",
    text: "Usually suitable for TKR, THR, fracture or other orthopaedic surgery recovery.",
    problemValue: "Postoperative Rehab (TKR, THR)"
  },
  neurological: {
    title: "Neurological Rehabilitation",
    text: "Usually suitable for stroke, Parkinsonism, weakness, balance problems or neurological recovery.",
    problemValue: "Neurological Rehab (Stroke, Parkinsonism)"
  },
  mobility: {
    title: "Ergonomic Training & Geriatric Care",
    text: "Usually suitable for posture correction, work ergonomics, aging-related weakness and fall prevention.",
    problemValue: "Ergonomic Training & Geriatric Care"
  }
};

function initPainChecker() {
  document.querySelectorAll(".pain-area-button").forEach((button) => {
    button.addEventListener("click", () => showPainRecommendation(button.dataset.painArea));
  });
}

function showPainRecommendation(area) {
  const recommendation = painRecommendations[area];
  if (!recommendation) return;

  recommendedProblemValue = recommendation.problemValue;

  document.querySelectorAll(".pain-area-button").forEach((button) => {
    const isSelected = button.dataset.painArea === area;
    button.classList.toggle("border-teal-600", isSelected);
    button.classList.toggle("bg-teal-50", isSelected);
    button.classList.toggle("text-teal-800", isSelected);
  });

  const titleEl = document.getElementById("painRecommendationTitle");
  const textEl = document.getElementById("painRecommendationText");
  const panelEl = document.getElementById("painRecommendation");
  if (titleEl) titleEl.textContent = recommendation.title;
  if (textEl) textEl.textContent = recommendation.text;
  if (panelEl) panelEl.classList.remove("hidden");
}

function bookRecommendedService() {
  if (!recommendedProblemValue) return;

  document.querySelectorAll('input[name="problemOption"]').forEach((checkbox) => {
    checkbox.checked = checkbox.value === recommendedProblemValue;
  });

  const otherCheck = document.getElementById("otherProblemCheck");
  const otherBox = document.getElementById("otherProblemBox");
  const otherInput = document.getElementById("otherProblemText");
  if (otherCheck) otherCheck.checked = false;
  if (otherBox) otherBox.classList.add("hidden");
  if (otherInput) {
    otherInput.required = false;
    otherInput.value = "";
  }

  const appointment = document.getElementById("appointment");
  if (appointment) {
    appointment.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

// 4. Reviews & Visiting Card Functions
function toggleReviewBox() {
  const box = document.getElementById("reviewFormBox");
  const button = document.querySelector('[aria-controls="reviewFormBox"]');
  if (box) {
    const isOpening = box.classList.contains("hidden");
    box.classList.toggle("hidden", !isOpening);
    if (button) button.setAttribute("aria-expanded", String(isOpening));
  }
}

function addPatientReview(e) {
  e.preventDefault();
  const name = document.getElementById("revName").value.trim();
  const condition = document.getElementById("revCondition").value.trim();
  const stars = parseInt(document.getElementById("revStars").value, 10) || 5;
  const text = document.getElementById("revText").value.trim();

  const subject = encodeURIComponent("Patient review for Step Up Physio At Home");
  const body = encodeURIComponent(`Name: ${name}\nCondition and city: ${condition}\nRating: ${stars}/5\n\nReview:\n${text}`);
  window.location.href = `mailto:stepupphysioathome@gmail.com?subject=${subject}&body=${body}`;
  e.target.reset();
  toggleReviewBox();
}

function getSelectedProblemSummary() {
  const selectedProblems = [];
  document.querySelectorAll('input[name="problemOption"]:checked').forEach((checkbox) => {
    selectedProblems.push(checkbox.value);
  });

  const otherCheck = document.getElementById("otherProblemCheck");
  const otherTextEl = document.getElementById("otherProblemText");
  const otherText = otherTextEl ? otherTextEl.value.trim() : "";
  if (otherCheck && otherCheck.checked && otherText) {
    selectedProblems.push(`Other: ${otherText}`);
  }

  return selectedProblems.join(", ");
}

function initAppointmentWizard() {
  const form = document.getElementById("appointmentForm");
  if (!form) return null;

  const steps = Array.from(form.querySelectorAll("[data-booking-step]"));
  const stepLabel = document.getElementById("bookingStepLabel");
  const progressTrack = document.getElementById("bookingProgressTrack");
  const progressBar = document.getElementById("bookingProgressBar");
  const backButton = document.getElementById("bookingBackButton");
  const nextButton = document.getElementById("bookingNextButton");
  const submitButton = document.getElementById("bookingSubmitButton");
  if (!steps.length || !stepLabel || !progressTrack || !progressBar || !backButton || !nextButton || !submitButton) {
    return null;
  }

  let currentStep = 0;
  const problemError = document.getElementById("bookingProblemError");
  const slotError = document.getElementById("bookingSlotError");

  const updateReview = () => {
    const selectedPlan = document.getElementById("selectedPlan");
    const otherPlan = document.getElementById("otherPlanText");
    const dateInput = document.getElementById("patientDate");
    const slotSelect = document.getElementById("patientSlot");
    const dateValue = dateInput ? dateInput.value : "";
    const language = window.stepUpLanguage ? window.stepUpLanguage() : "en";
    const formattedDate = dateValue
      ? new Date(dateValue + "T00:00:00").toLocaleDateString(language === "hi" ? "hi-IN" : "en-IN", {
        year: "numeric",
        month: "long",
        day: "numeric"
      })
      : "";
    const planValue = selectedPlan && selectedPlan.value
      ? selectedPlan.value === "Other"
        ? (otherPlan && otherPlan.value.trim() ? otherPlan.value.trim() : "Other")
        : selectedPlan.value
      : bookingText("booking.review.noPlan", "No plan selected");
    const slotValue = slotSelect && slotSelect.selectedIndex >= 0
      ? slotSelect.options[slotSelect.selectedIndex].textContent
      : "";
    const values = {
      bookingReviewName: document.getElementById("patientName").value.trim(),
      bookingReviewPhone: document.getElementById("patientPhone").value.trim(),
      bookingReviewEmail: document.getElementById("patientEmail").value.trim(),
      bookingReviewProblem: getSelectedProblemSummary(),
      bookingReviewDate: [formattedDate, slotValue].filter(Boolean).join(" · "),
      bookingReviewPlan: planValue,
      bookingReviewAddress: document.getElementById("patientLocation").value.trim()
    };

    Object.keys(values).forEach((id) => {
      const target = document.getElementById(id);
      if (target) target.textContent = values[id];
    });
  };

  const showStep = (index) => {
    currentStep = Math.max(0, Math.min(index, steps.length - 1));
    steps.forEach((step, stepIndex) => {
      const isCurrent = stepIndex === currentStep;
      step.hidden = !isCurrent;
      step.classList.toggle("hidden", !isCurrent);
      if (isCurrent) {
        step.setAttribute("aria-current", "step");
      } else {
        step.removeAttribute("aria-current");
      }
    });

    const title = steps[currentStep].querySelector("[data-booking-step-title]");
    const titleText = title ? title.textContent.trim() : "";
    stepLabel.textContent = bookingText(
      "booking.stepProgress",
      `Step ${currentStep + 1} of ${steps.length}: ${titleText}`,
      { current: currentStep + 1, total: steps.length, title: titleText }
    );
    progressTrack.setAttribute("aria-valuemax", String(steps.length));
    progressTrack.setAttribute("aria-valuenow", String(currentStep + 1));
    progressBar.style.width = `${((currentStep + 1) / steps.length) * 100}%`;
    backButton.hidden = currentStep === 0;
    backButton.classList.toggle("hidden", currentStep === 0);
    nextButton.hidden = currentStep === steps.length - 1;
    nextButton.classList.toggle("hidden", currentStep === steps.length - 1);
    submitButton.hidden = currentStep !== steps.length - 1;
    submitButton.classList.toggle("hidden", currentStep !== steps.length - 1);

    if (currentStep === 2 && map) {
      window.setTimeout(() => map.invalidateSize(), 300);
    }
    if (currentStep === steps.length - 1) updateReview();
  };

  const validateCurrentStep = () => {
    const controls = steps[currentStep].querySelectorAll("input, select, textarea");
    for (const control of controls) {
      if (control.required && !control.disabled && !control.reportValidity()) return false;
    }

    if (currentStep === 1 && !getSelectedProblemSummary()) {
      if (problemError) {
        problemError.textContent = bookingText(
          "booking.chooseProblem",
          "Please select at least one service/condition or specify under 'Other'."
        );
        problemError.classList.remove("hidden");
      }
      const firstProblem = form.querySelector('input[name="problemOption"]');
      if (firstProblem) firstProblem.focus();
      return false;
    }

    if (currentStep === 2) {
      const slotSelect = document.getElementById("patientSlot");
      if (slotSelect && !slotSelect.value) {
        if (slotError) {
          slotError.textContent = bookingText(
            "booking.selectSlot",
            "Choose an available time slot before requesting an appointment."
          );
          slotError.classList.remove("hidden");
        }
        const dateInput = document.getElementById("patientDate");
        if (slotSelect.disabled && dateInput) dateInput.focus();
        else slotSelect.focus();
        return false;
      }
    }

    return true;
  };

  const advance = () => {
    if (!validateCurrentStep()) return false;
    if (currentStep < steps.length - 1) showStep(currentStep + 1);
    return true;
  };

  nextButton.addEventListener("click", advance);
  backButton.addEventListener("click", () => showStep(currentStep - 1));
  form.querySelectorAll('input[name="problemOption"]').forEach((checkbox) => {
    checkbox.addEventListener("change", () => {
      if (problemError) problemError.classList.add("hidden");
    });
  });
  const slotSelect = document.getElementById("patientSlot");
  const dateInput = document.getElementById("patientDate");
  [slotSelect, dateInput].forEach((control) => {
    if (control) control.addEventListener("change", () => {
      if (slotError) slotError.classList.add("hidden");
    });
  });
  document.addEventListener("stepup-language-change", () => {
    showStep(currentStep);
  });
  showStep(0);

  return {
    advance,
    isFinalStep: () => currentStep === steps.length - 1,
    validateCurrentStep,
    reset: () => showStep(0)
  };
}

// 5. Appointment request handler (pending clinic approval)
async function handleAppointmentSubmit(e) {
  e.preventDefault();

  if (appointmentWizardController && !appointmentWizardController.isFinalStep()) {
    appointmentWizardController.advance();
    return;
  }
  if (appointmentWizardController && !appointmentWizardController.validateCurrentStep()) return;

  if (!navigator.onLine) {
    const statusEl = document.getElementById("bookingStatus");
    if (statusEl) {
      statusEl.classList.remove("hidden");
      statusEl.textContent = bookingText("booking.offline", "You are offline. Your details remain in the form; reconnect before requesting the visit.");
    }
    return;
  }

  const problemSummary = getSelectedProblemSummary();
  if (!problemSummary) {
    alert(bookingText("booking.chooseProblem", "Please select at least one service/condition or specify under 'Other'."));
    return;
  }

  const submitBtn = e.target.querySelector('button[type="submit"]');
  const submitBtnLabel = submitBtn && submitBtn.querySelector('[data-i18n="booking.submit"]');
  const originalBtnText = submitBtnLabel ? submitBtnLabel.textContent : "Request Appointment";

  const name = document.getElementById("patientName").value.trim();
  const phone = document.getElementById("patientPhone").value.trim();
  const email = document.getElementById("patientEmail").value.trim();
  const compactPhone = phone.replace(/[\s()-]/g, "");
  const normalizedPhone = compactPhone.replace(/^\+91/, "").replace(/^91(?=[0-9]{10}$)/, "");
  if (!/^[6-9][0-9]{9}$/.test(normalizedPhone)) {
    const phoneInput = document.getElementById("patientPhone");
    phoneInput.setCustomValidity(bookingText("booking.phoneError", "Enter a valid 10-digit Indian mobile number, optionally starting with +91."));
    phoneInput.reportValidity();
    phoneInput.setCustomValidity("");
    return;
  }
  const date = document.getElementById("patientDate").value;
  const slotSelect = document.getElementById("patientSlot");
  const slot = slotSelect.value;
  const painDuration = document.getElementById("painDuration").value;
  const painLevel = document.getElementById("painLevel").value;
  const location = document.getElementById("patientLocation").value.trim();
  const gpsInput = document.getElementById("gpsMapLink");
  let gpsLink = gpsInput ? gpsInput.value : "";

  if (!gpsLink && location) {
    gpsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;
  }

  const planEl = document.getElementById("selectedPlan");
  const otherPlanEl = document.getElementById("otherPlanText");
  const otherPlanVal = otherPlanEl ? otherPlanEl.value.trim() : "";

  let plan = "Not specified";
  if (planEl && planEl.value) {
    plan = planEl.value === "Other"
      ? (otherPlanVal ? `Other: ${otherPlanVal}` : "Other")
      : planEl.value;
  }

  if (!slot) {
    const slotStatus = document.getElementById("slotAvailabilityStatus");
    if (slotStatus) {
      slotStatus.textContent = bookingText("booking.selectSlot", "Choose an available time slot before requesting an appointment.");
    }
    document.getElementById("patientSlot").focus();
    return;
  }

  const formData = {
    name,
    phone,
    email,
    problem: problemSummary,
    painDuration,
    painLevel,
    date,
    slot,
    location,
    mapLink: gpsLink,
    plan
  };

  const bookingFeedback = document.getElementById("bookingStatus");
  if (!APPOINTMENT_API_URL) {
    if (bookingFeedback) {
      bookingFeedback.classList.remove("hidden");
      bookingFeedback.textContent = bookingText("booking.scheduleUnavailable", "Online schedule requests are not connected yet. Please call the clinic to check availability.");
    }
    return;
  }

  if (submitBtn) {
    if (submitBtnLabel) submitBtnLabel.textContent = bookingText("booking.checking", "Checking the schedule...");
    submitBtn.disabled = true;
  }
  if (bookingFeedback) {
    bookingFeedback.classList.remove("hidden");
    bookingFeedback.textContent = bookingText("booking.checking", "Checking availability and sending your request to the clinic...");
  }

  try {
    const result = await submitAppointmentRequest({
      ...formData,
      consent: true
    });

    if (!result || !result.ok) {
      if (bookingFeedback) {
        bookingFeedback.textContent = result && result.code === "SLOT_UNAVAILABLE"
          ? bookingText("booking.slotUnavailable", "That time was just requested by someone else. Choose another available time.")
          : result && result.error
            ? result.error
            : "The request could not be processed. Please choose another time or call the clinic.";
      }
      if (result && result.code === "SLOT_UNAVAILABLE") {
        await refreshAvailableSlots(date);
      }
      return;
    }

    if (bookingFeedback) {
      const patientReceiptFailed = result.patientReceiptSent !== true;
      const adminNotificationFailed = result.notificationSent === false;
      if (patientReceiptFailed && adminNotificationFailed) {
        showBookingStatusLink(
          bookingFeedback,
          bookingText(
            "booking.bothEmailError",
            "Your request was saved, but neither email could be confirmed. Save your booking ID and call the clinic to verify it was received."
          ),
          result.bookingId,
          result.bookingStatusToken
        );
      } else if (patientReceiptFailed) {
        showBookingStatusLink(
          bookingFeedback,
          bookingText(
            "booking.receiptEmailError",
            "Your request was saved, but we couldn't confirm that a receipt email was sent. Save your booking ID and call the clinic if needed."
          ),
          result.bookingId,
          result.bookingStatusToken
        );
      } else if (adminNotificationFailed) {
        showBookingStatusLink(
          bookingFeedback,
          bookingText(
            "booking.receivedEmailError",
            "Your request was saved, but the clinic email alert could not be sent. Please call the clinic to confirm it was received."
          ),
          result.bookingId,
          result.bookingStatusToken
        );
      } else {
        showBookingStatusLink(
          bookingFeedback,
          bookingText(
            "booking.received",
            "Your request was sent to the clinic and a receipt email was sent. The selected time is held for up to 60 minutes. This is not an appointment confirmation; the clinic will email its decision."
          ),
          result.bookingId,
          result.bookingStatusToken
        );
      }
    }

    e.target.reset();
    const dateInput = document.getElementById("patientDate");
    const slotSelect = document.getElementById("patientSlot");
    if (dateInput) dateInput.min = localDateString();
    if (slotSelect) {
      slotSelect.replaceChildren(new Option(bookingText("booking.slotFirst", "Select a date first"), ""));
      slotSelect.disabled = true;
    }
    const slotStatus = document.getElementById("slotAvailabilityStatus");
    if (slotStatus) slotStatus.textContent = bookingText("booking.chooseDate", "Choose a date to check available times.");

    const otherBox = document.getElementById("otherProblemBox");
    const otherPlanBox = document.getElementById("otherPlanBox");
    const statusEl = document.getElementById("locationStatus");
    if (otherBox) otherBox.classList.add("hidden");
    if (otherPlanBox) otherPlanBox.classList.add("hidden");
    if (statusEl) statusEl.classList.add("hidden");
    if (gpsInput) gpsInput.value = "";
    if (appointmentWizardController) appointmentWizardController.reset();
  } catch (error) {
    console.error("Booking request failed:", error);
    if (bookingFeedback) {
      bookingFeedback.textContent = bookingText("booking.requestFailed", "We couldn't reach the clinic schedule. Your request was not confirmed; please try again or call the clinic.");
    }
  } finally {
    if (submitBtn) {
      if (submitBtnLabel) submitBtnLabel.textContent = originalBtnText;
      submitBtn.disabled = false;
    }
  }
}

// 6. Auto-Changing 5-Image Slideshow for Speciality Cards
function initCardSliders() {
  const sliders = document.querySelectorAll(".auto-slider");
  sliders.forEach((slider, sliderIdx) => {
    const imgs = slider.querySelectorAll(".slide-img");
    const dotsBox = slider.querySelector(".slider-dots");
    if (imgs.length <= 1 || !dotsBox) return;

    let current = 0;
    dotsBox.innerHTML = "";

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let paused = prefersReducedMotion;

    imgs.forEach((_, idx) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.setAttribute("aria-label", `Show image ${idx + 1}`);
      if (idx === 0) dot.setAttribute("aria-current", "true");
      dot.className = "h-10 w-8 flex items-center justify-center rounded-full cursor-pointer";
      dot.innerHTML = `<span class="block h-2 rounded-full transition-all ${idx === 0 ? "w-4 bg-white" : "w-2 bg-white/50"}"></span>`;
      dot.addEventListener("click", () => goToSlide(idx));
      dotsBox.appendChild(dot);
    });

    const dots = dotsBox.querySelectorAll("button");

    function goToSlide(index) {
      imgs[current].classList.remove("opacity-100");
      imgs[current].classList.add("opacity-0");
      if (dots[current]) {
        const dotIndicator = dots[current].querySelector("span");
        if (dotIndicator) {
          dotIndicator.className = "block w-2 h-2 rounded-full transition-all bg-white/50";
        }
        dots[current].removeAttribute("aria-current");
      }

      current = index;

      imgs[current].classList.remove("opacity-0");
      imgs[current].classList.add("opacity-100");
      if (dots[current]) {
        const dotIndicator = dots[current].querySelector("span");
        if (dotIndicator) {
          dotIndicator.className = "block w-4 h-2 rounded-full transition-all bg-white";
        }
        dots[current].setAttribute("aria-current", "true");
      }
    }

    const toggleButton = document.createElement("button");
    toggleButton.type = "button";
    toggleButton.className = "text-white text-[10px] font-bold px-1.5 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-white";
    toggleButton.setAttribute("aria-pressed", String(paused));
    const updateToggleButton = () => {
      toggleButton.textContent = paused ? "Play" : "Pause";
      toggleButton.setAttribute("aria-label", paused ? "Resume automatic image rotation" : "Pause automatic image rotation");
      toggleButton.setAttribute("aria-pressed", String(paused));
    };
    updateToggleButton();
    toggleButton.addEventListener("click", () => {
      paused = !paused;
      updateToggleButton();
    });
    dotsBox.appendChild(toggleButton);

    setTimeout(() => setInterval(() => {
      if (!paused && !document.hidden) goToSlide((current + 1) % imgs.length);
    }, 3000), sliderIdx * 500);
  });
}
