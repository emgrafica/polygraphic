import {
  randomBytes,
  scrypt as derive,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { promisify } from "node:util";
export { escape, validateStory, slideMarkup } from "../shared/story.js";
const scrypt = promisify(derive);
export const digest = (value) =>
  createHash("sha256").update(value).digest("hex");
export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${Buffer.from(await scrypt(password, salt, 64)).toString("hex")}`;
}
export async function checkPassword(password, hash) {
  const [salt, key] = hash.split(":");
  const derived = Buffer.from(await scrypt(password, salt, 64));
  return timingSafeEqual(derived, Buffer.from(key, "hex"));
}
