import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const output = path.join(root, "dist");
const sectionFiles = [
  ["sec-navbar", "navbar.html"],
  ["sec-hero", "hero.html"],
  ["sec-about", "about.html"],
  ["sec-specialities", "specialities.html"],
  ["sec-health-support", "health-support.html"],
  ["sec-progress-tracker", "progress-tracker.html"],
  ["sec-process", "process.html"],
  ["sec-pricing", "pricing.html"],
  ["sec-reviews", "reviews.html"],
  ["sec-faq", "faq.html"],
  ["sec-appointment", "appointment.html"],
  ["sec-footer", "footer.html"]
];

let html = await readFile(path.join(root, "index.html"), "utf8");
for (const [containerId, fileName] of sectionFiles) {
  const placeholder = `<div id="${containerId}"></div>`;
  if (!html.includes(placeholder)) {
    throw new Error(`Missing section placeholder: ${containerId}`);
  }
  const section = await readFile(path.join(root, "sections", fileName), "utf8");
  html = html.replace(placeholder, section.trim());
}
const tailwindCdn = '<script src="https://cdn.tailwindcss.com"></script>';
if (!html.includes(tailwindCdn)) {
  throw new Error("Tailwind CDN reference not found in index.html");
}
html = html.replace(tailwindCdn, '<link rel="stylesheet" href="assets/css/site.css">');

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await mkdir(path.join(output, "assets", "css"), { recursive: true });
await writeFile(path.join(output, "index.html"), html);
await Promise.all(["images", "js", "robots.txt", "sitemap.xml", "privacy.html", "services.html", "booking-status.html", "areas"].map((item) =>
  cp(path.join(root, item), path.join(output, item), { recursive: true })
));
console.log("Static site built in dist/");
