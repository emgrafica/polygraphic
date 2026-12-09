import {
  randomBytes,
  scrypt as derive,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { promisify } from "node:util";
import { TYPES, CATEGORIES } from "../src/content.js";
const scrypt = promisify(derive);
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${Buffer.from(await scrypt(password, salt, 64)).toString("hex")}`;
}
export async function checkPassword(password, hash) {
  const [salt, key] = hash.split(":");
  const derived = Buffer.from(await scrypt(password, salt, 64));
  return timingSafeEqual(derived, Buffer.from(key, "hex"));
}
export function validateStory(input) {
  if (!input || typeof input !== "object") {
    const error = new Error("Add your story details.");
    error.status = 400;
    throw error;
  }
  const invalid = (message) => {
    const error = new Error(message);
    error.status = 400;
    throw error;
  };
  const short = (v, max) =>
    typeof v === "string" && v.trim().length > 0 && v.length <= max;
  if (
    !short(input.title, 120) ||
    !short(input.description, 500) ||
    !Object.hasOwn(TYPES, input.type) ||
    !CATEGORIES.includes(input.category)
  )
    invalid("Add a title, description, story type, and category.");
  if (
    !Array.isArray(input.slides) ||
    input.slides.length < 2 ||
    input.slides.length > 40
  )
    invalid("A story needs 2–40 slides.");
  const slides = input.slides.map((s) => {
    if (
      !s ||
      !short(s.title, 180) ||
      typeof s.body !== "string" ||
      s.body.length > 3000 ||
      (s.notes !== undefined &&
        (typeof s.notes !== "string" || s.notes.length > 5000))
    )
      invalid("Check slide titles, body text, and speaker notes.");
    return {
      title: s.title.trim(),
      body: s.body.trim(),
      notes: s.notes?.trim() || "",
    };
  });
  return {
    title: input.title.trim(),
    description: input.description.trim(),
    type: input.type,
    category: input.category,
    slides,
  };
}
export function slideMarkup(story) {
  const theme = TYPES[story.type];
  return story.slides
    .map(
      (s, i) =>
        `<section data-background-color="${i % 2 ? "#f6f6f3" : theme.color}" style="color:${i % 2 ? "#141414" : theme.ink}"><div class="slide-kicker">${escape(story.type)} / emgrafica</div><h1>${escape(s.title)}</h1><p>${escape(s.body).replace(/\n/g, "<br>")}</p><aside class="notes">${escape(s.notes)}</aside></section>`,
    )
    .join("");
}
