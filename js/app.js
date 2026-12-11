const APPOINTMENT_API_URL = window.STEPUP_APPOINTMENT_API_URL || "";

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
window.addEventListener("DOMContentLoaded", loadSections);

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
      statusEl.textContent = "You are offline. Booking needs an internet connection; your form details will stay on this page.";
      statusEl.classList.remove("hidden");
      return;
    }

    if (statusEl.dataset.wasOffline === "true") {
      statusEl.textContent = "Connection restored. You can continue your booking.";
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
    statusEl.textContent = "Online slot requests are temporarily unavailable while the clinic schedule is being connected. Please call the clinic.";
    return;
  }

  dateInput.addEventListener("change", () => refreshAvailableSlots(dateInput.value));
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
      resolve(result.slots);
    };
    script.onerror = () => {
      cleanup();
      reject(new Error("Could not connect to the appointment schedule."));
    };
    script.src = `${APPOINTMENT_API_URL}?action=availability&date=${encodeURIComponent(date)}&callback=${callbackName}&_=${Date.now()}`;
    document.head.appendChild(script);
  });
}

async function refreshAvailableSlots(date) {
  const slotSelect = document.getElementById("patientSlot");
  const statusEl = document.getElementById("slotAvailabilityStatus");
  if (!slotSelect || !statusEl) return;

  const requestSequence = ++availabilityRequestSequence;
  slotSelect.disabled = true;
  slotSelect.replaceChildren(new Option("Checking available times...", ""));
  statusEl.textContent = "Checking the schedule...";

  if (!date) {
    slotSelect.replaceChildren(new Option("Select a date first", ""));
    statusEl.textContent = "Choose a date to check available times.";
    return;
  }

  try {
    const slots = await requestAvailableSlots(date);
    if (requestSequence !== availabilityRequestSequence) return;
    slotSelect.replaceChildren(new Option("Select an available time", ""));
    slots.forEach((slot) => {
      slotSelect.add(new Option(slot.label, slot.value));
    });
    slotSelect.disabled = slots.length === 0;
    statusEl.textContent = slots.length
      ? `${slots.length} time ${slots.length === 1 ? "slot is" : "slots are"} available. A request holds a selected time for up to 60 minutes pending clinic approval.`
      : "No times are available on this date. Please choose another date or call the clinic.";
  } catch (error) {
    if (requestSequence !== availabilityRequestSequence) return;
    slotSelect.replaceChildren(new Option("Availability unavailable", ""));
    statusEl.textContent = "We couldn't check the schedule. Please try again or call the clinic.";
    console.error("Schedule availability failed:", error);
  }
}

function submitAppointmentRequest(booking) {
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
      if (event.source !== iframe.contentWindow) return;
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
  window.location.href = `mailto:bhushanshashiraj74@gmail.com?subject=${subject}&body=${body}`;
  e.target.reset();
  toggleReviewBox();
}

function toggleVisitingCardSide() {
  const front = document.getElementById("cardFrontSide");
  const back = document.getElementById("cardBackSide");
  const label = document.getElementById("cardSideLabel");
  if (!front || !back) return;

  const isBackShowing = !back.classList.contains("hidden");
  if (isBackShowing) {
    back.classList.add("hidden");
    front.classList.remove("hidden");
    if (label) label.innerText = "Front — Official Card";
  } else {
    front.classList.add("hidden");
    back.classList.remove("hidden");
    if (label) label.innerText = "Back — Our Services";
  }
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function generateVisitingCardBlob() {
  return new Promise((resolve) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1600;
    canvas.height = 900;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const lx = 70, ly = 110, lw = 690, lh = 680;
    drawRoundedRect(ctx, lx, ly, lw, lh, 36);
    const grad = ctx.createLinearGradient(lx, ly, lx + lw, ly + lh);
    grad.addColorStop(0, "#020617");
    grad.addColorStop(0.55, "#071226");
    grad.addColorStop(1, "#0b1d3a");
    ctx.fillStyle = grad;
    ctx.fill();

    drawRoundedRect(ctx, lx + 55, ly + 55, 220, 46, 10);
    ctx.fillStyle = "rgba(251, 191, 36, 0.14)";
    ctx.fill();
    ctx.fillStyle = "#fcd34d";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText("OFFICIAL CARD", lx + 82, ly + 85);

    ctx.fillStyle = "#ffffff";
    ctx.font = "900 58px sans-serif";
    ctx.fillText("STEP UP", lx + 55, ly + 175);

    ctx.fillStyle = "#fcd34d";
    ctx.font = "800 22px sans-serif";
    ctx.fillText("PHYSIO AT HOME", lx + 55, ly + 215);

    ctx.fillStyle = "#bae6fd";
    ctx.font = "italic 24px sans-serif";
    ctx.fillText("Move Better Live Stronger", lx + 55, ly + 255);

    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.fillRect(lx + 55, ly + 295, lw - 110, 2);

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 30px sans-serif";
    ctx.fillText("Dr. SHASHI BHUSHAN KUMAR (PT)", lx + 55, ly + 355);

    ctx.fillStyle = "#7dd3fc";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText("B.P.T, M.P.T (NEURO)", lx + 55, ly + 392);

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "600 24px sans-serif";
    ctx.fillText("📞  9508481837", lx + 55, ly + 475);
    ctx.fillText("✉️  bhushanshashiraj74@gmail.com", lx + 55, ly + 525);
    ctx.fillText("📍  Noida, Delhi", lx + 55, ly + 575);

    const rx = 840, ry = 110, rw = 690, rh = 680;
    drawRoundedRect(ctx, rx, ry, rw, rh, 36);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#e2e8f0";
    ctx.stroke();

    ctx.fillStyle = "#0b1d3a";
    ctx.font = "900 30px sans-serif";
    ctx.fillText("OUR SERVICES", rx + 55, ry + 82);

    drawRoundedRect(ctx, rx + rw - 210, ry + 48, 155, 44, 22);
    ctx.fillStyle = "#f0fdfa";
    ctx.fill();
    ctx.fillStyle = "#0f766e";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText("Home Visit", rx + rw - 178, ry + 77);

    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(rx + 55, ry + 112, rw - 110, 4);

    const services = [
      "Neck Pain & Back Pain",
      "Knee Pain & Shoulder Pain",
      "Frozen Shoulder",
      "Postoperative Rehab (TKR, THR)",
      "Orthopaedic Rehabilitation",
      "Neurological Rehab (Stroke, Parkinsonism)",
      "Ergonomic Training & Geriatric Care"
    ];

    services.forEach((srv, i) => {
      const yPos = ry + 172 + i * 56;
      ctx.beginPath();
      ctx.arc(rx + 66, yPos - 7, 7, 0, Math.PI * 2);
      ctx.fillStyle = "#1d4ed8";
      ctx.fill();

      ctx.fillStyle = "#1e293b";
      ctx.font = "600 24px sans-serif";
      ctx.fillText(srv, rx + 92, yPos);
    });

    ctx.fillStyle = "#0b1d3a";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText("Expert Care", rx + 55, ry + rh - 52);

    ctx.fillStyle = "#0f766e";
    ctx.fillText("Better Mobility", rx + rw - 215, ry + rh - 52);

    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

async function shareVisitingCard() {
  const cardText =
    "*STEP UP PHYSIO AT HOME*\n" +
    "_Move Better Live Stronger_\n\n" +
    "*Dr. SHASHI BHUSHAN KUMAR (PT)*\n" +
    "B.P.T, M.P.T (NEURO)\n\n" +
    "📞 Call/WhatsApp: 9508481837\n" +
    "✉️ Email: bhushanshashiraj74@gmail.com\n" +
    "📍 Location: Noida, Delhi\n\n" +
    "*OUR SERVICES (Home Visit):*\n" +
    "• Neck Pain & Back Pain\n" +
    "• Knee Pain & Shoulder Pain\n" +
    "• Frozen Shoulder\n" +
    "• Postoperative Rehab (TKR, THR)\n" +
    "• Orthopaedic Rehabilitation\n" +
    "• Neurological Rehab (Stroke, Parkinsonism)\n" +
    "• Ergonomic Training & Geriatric Care\n\n" +
    "Expert Care | Better Mobility";

  const blob = await generateVisitingCardBlob();
  if (blob && navigator.share) {
    try {
      const file = new File([blob], "Step-Up-Physio-Visiting-Card.png", { type: "image/png" });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: "Step Up Physio At Home — Visiting Card",
          text: cardText,
          files: [file]
        });
        return;
      }
    } catch (err) {
      // Fallback to WhatsApp share below
    }
  }

  window.open(`https://wa.me/?text=${encodeURIComponent(cardText)}`, "_blank");
}

// 5. Appointment request handler (pending clinic approval)
async function handleAppointmentSubmit(e) {
  e.preventDefault();

  if (!navigator.onLine) {
    const statusEl = document.getElementById("bookingStatus");
    if (statusEl) {
      statusEl.classList.remove("hidden");
      statusEl.textContent = "You are offline. Your details remain in the form; reconnect before requesting the visit.";
    }
    return;
  }

  const selectedProblems = [];
  document.querySelectorAll('input[name="problemOption"]:checked').forEach((cb) => {
    selectedProblems.push(cb.value);
  });

  const otherCheck = document.getElementById("otherProblemCheck");
  const otherTextEl = document.getElementById("otherProblemText");
  const otherText = otherTextEl ? otherTextEl.value.trim() : "";

  if (otherCheck && otherCheck.checked && otherText) {
    selectedProblems.push(`Other: ${otherText}`);
  }

  if (selectedProblems.length === 0) {
    alert("Please select at least one service/condition or specify under 'Other'.");
    return;
  }

  const problemSummary = selectedProblems.join(", ");
  const submitBtn = e.target.querySelector('button[type="submit"]');
  const originalBtnText = submitBtn ? submitBtn.innerText : "Book a Home Visit on WhatsApp";

  const name = document.getElementById("patientName").value.trim();
  const phone = document.getElementById("patientPhone").value.trim();
  const email = document.getElementById("patientEmail").value.trim();
  const compactPhone = phone.replace(/[\s()-]/g, "");
  const normalizedPhone = compactPhone.replace(/^\+91/, "").replace(/^91(?=[0-9]{10}$)/, "");
  if (!/^[6-9][0-9]{9}$/.test(normalizedPhone)) {
    const phoneInput = document.getElementById("patientPhone");
    phoneInput.setCustomValidity("Enter a valid 10-digit Indian mobile number, optionally starting with +91.");
    phoneInput.reportValidity();
    phoneInput.setCustomValidity("");
    return;
  }
  const date = document.getElementById("patientDate").value;
  const slotSelect = document.getElementById("patientSlot");
  const slot = slotSelect.value;
  const slotLabel = slotSelect.selectedOptions.length ? slotSelect.selectedOptions[0].textContent : slot;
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
      slotStatus.textContent = "Choose an available time slot before requesting an appointment.";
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

  const whatsappText =
    `Hello Dr. Shashi Bhushan Kumar, I submitted a home physiotherapy appointment request from Step Up Physio At Home.\n\n` +
    `👤 Name: ${name}\n📞 Phone: ${phone}\n🩺 Condition(s): ${problemSummary}\n` +
    `${painDuration ? `🕒 Concern duration: ${painDuration}\n` : ""}${painLevel ? `📊 Pain level: ${painLevel}\n` : ""}` +
    `📅 Date: ${date}\n⏰ Time Slot: ${slotLabel}\n📍 Address: ${location}\n` +
    `🗺️ Google Maps Navigation Link: ${gpsLink}\n💼 Plan: ${plan}\n\nPlease confirm or decline this pending request.`;
  const whatsappUrl = `https://wa.me/919508481837?text=${encodeURIComponent(whatsappText)}`;
  const bookingFeedback = document.getElementById("bookingStatus");
  if (!APPOINTMENT_API_URL) {
    if (bookingFeedback) {
      bookingFeedback.classList.remove("hidden");
      bookingFeedback.textContent = "Online schedule requests are not connected yet. Please call the clinic to check availability.";
    }
    return;
  }

  const whatsappWindow = window.open("about:blank", "_blank");
  if (submitBtn) {
    submitBtn.innerText = "Checking the schedule...";
    submitBtn.disabled = true;
  }
  if (bookingFeedback) {
    bookingFeedback.classList.remove("hidden");
    bookingFeedback.textContent = "Checking availability and sending your request to the clinic...";
  }

  try {
    const result = await submitAppointmentRequest({
      ...formData,
      consent: true
    });

    if (!result || !result.ok) {
      if (whatsappWindow) whatsappWindow.close();
      if (bookingFeedback) {
        bookingFeedback.textContent = result && result.error
          ? result.error
          : "The request could not be processed. Please choose another time or call the clinic.";
      }
      if (result && result.code === "SLOT_UNAVAILABLE") {
        await refreshAvailableSlots(date);
      }
      return;
    }

    if (whatsappWindow) {
      whatsappWindow.opener = null;
      whatsappWindow.location.href = whatsappUrl;
    }
    if (bookingFeedback) {
      bookingFeedback.textContent = result.notificationSent === false
        ? `Your request is pending in the clinic's schedule, but the admin email alert failed. Please call the clinic to confirm they received it. We will email you when a decision is made. Request ID: ${result.bookingId || "saved"}.`
        : "Your request is pending in the clinic's schedule. We will email you when the clinic confirms, declines, cancels, or cannot confirm it. WhatsApp is open—press Send to message the clinic. Your appointment is not confirmed yet.";
      if (!whatsappWindow) {
        const link = document.createElement("a");
        link.href = whatsappUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.className = "underline font-bold ml-1";
        link.textContent = "Open WhatsApp";
        bookingFeedback.append(" ", link);
      }
    }

    e.target.reset();
    const dateInput = document.getElementById("patientDate");
    const slotSelect = document.getElementById("patientSlot");
    if (dateInput) dateInput.min = localDateString();
    if (slotSelect) {
      slotSelect.replaceChildren(new Option("Select a date first", ""));
      slotSelect.disabled = true;
    }
    const slotStatus = document.getElementById("slotAvailabilityStatus");
    if (slotStatus) slotStatus.textContent = "Choose a date to check available times.";

    const otherBox = document.getElementById("otherProblemBox");
    const otherPlanBox = document.getElementById("otherPlanBox");
    const statusEl = document.getElementById("locationStatus");
    if (otherBox) otherBox.classList.add("hidden");
    if (otherPlanBox) otherPlanBox.classList.add("hidden");
    if (statusEl) statusEl.classList.add("hidden");
    if (gpsInput) gpsInput.value = "";
  } catch (error) {
    console.error("Booking request failed:", error);
    if (whatsappWindow) whatsappWindow.close();
    if (bookingFeedback) {
      bookingFeedback.textContent = "We couldn't reach the clinic schedule. Your request was not confirmed; please try again or call the clinic.";
    }
  } finally {
    if (submitBtn) {
      submitBtn.innerText = originalBtnText;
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
