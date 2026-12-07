import crypto from "node:crypto";

const MAX_BODY = 12_000;
const ALLOWED = new Set(["partnership", "advertising"]);

function clean(value, max = 3000) {
  return String(value ?? "").trim().replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").slice(0, max);
}
function b64url(value) {
  return Buffer.from(value).toString("base64url");
}
async function sendViaGmail(fields) {
  const { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN, ORRAX_APPLICATION_TO, GMAIL_SENDER_EMAIL } = process.env;
  if (!GMAIL_CLIENT_ID || !GMAIL_CLIENT_SECRET || !GMAIL_REFRESH_TOKEN || !ORRAX_APPLICATION_TO || !GMAIL_SENDER_EMAIL) {
    const error = new Error("Application email is not configured yet. Please contact ORRAX support.");
    error.status = 503;
    throw error;
  }
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: GMAIL_CLIENT_ID,
      client_secret: GMAIL_CLIENT_SECRET,
      refresh_token: GMAIL_REFRESH_TOKEN,
      grant_type: "refresh_token"
    })
  });
  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenData.access_token) throw new Error("Gmail authorization is unavailable.");
  const subject = fields.kind === "partnership" ? "New ORRAX Partnership Application" : "New ORRAX Advertising Application";
  const text = [
    subject,
    "",
    ...Object.entries(fields.data).map(([key, value]) => key + ": " + value),
    "",
    "Received: " + new Date().toISOString(),
    "Reference: " + fields.reference
  ].join("\n");
  const mime = [
    "From: ORRAX App <" + GMAIL_SENDER_EMAIL + ">",
    "To: " + ORRAX_APPLICATION_TO,
    "Subject: " + subject,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(text, "utf8").toString("base64")
  ].join("\r\n");
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: "Bearer " + tokenData.access_token, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: b64url(mime) })
  });
  if (!response.ok) throw new Error("Gmail could not accept the application email.");
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  try {
    const rawLength = Number(req.headers["content-length"] || 0);
    if (rawLength > MAX_BODY) return res.status(413).json({ error: "Application is too large." });
    const body = req.body && typeof req.body === "object" ? req.body : {};
    if (clean(body.company_website, 200)) return res.status(200).json({ ok: true });
    const kind = clean(body.kind, 30);
    if (!ALLOWED.has(kind)) return res.status(400).json({ error: "Invalid application type." });
    const email = clean(body.email, 160);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Enter a valid contact email." });
    const data = {};
    const allowedFields = kind === "partnership"
      ? ["name", "organization", "type", "email", "contact", "message"]
      : ["name", "brand", "website", "email", "message"];
    for (const key of allowedFields) data[key] = clean(body[key], key === "message" ? 3000 : 240);
    if (!data.name || !data.message || (kind === "advertising" && !data.brand) || (kind === "partnership" && !data.type)) {
      return res.status(400).json({ error: "Please complete all required fields." });
    }
    if (kind === "advertising" && body.consent !== "on" && body.consent !== "true") return res.status(400).json({ error: "Please confirm the contact consent checkbox." });
    if (data.website && !/^https?:\/\//i.test(data.website)) return res.status(400).json({ error: "Website must begin with https:// or http://." });
    const reference = crypto.randomUUID();
    await sendViaGmail({ kind, data, reference });
    return res.status(200).json({ ok: true, reference });
  } catch (error) {
    const status = error.status || 502;
    return res.status(status).json({ error: status === 503 ? error.message : "Application could not be emailed right now. Please try again later." });
  }
}