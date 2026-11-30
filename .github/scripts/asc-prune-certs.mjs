// Every CI build runs on a fresh Mac, so Xcode's automatic signing makes a new
// "Created via API" DEVELOPMENT certificate each time — and its private key is
// thrown away with the machine. Apple caps how many a team can hold ("Your
// account has reached the maximum number of certificates"), so before each
// archive revoke those leftover CI development certificates. NEVER touches
// distribution certificates (App Store / TestFlight signing).
import crypto from "crypto";

const { ASC_KEY_P8, ASC_KEY_ID, ASC_ISSUER_ID } = process.env;
const b64u = (x) => Buffer.from(x).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const head = b64u(JSON.stringify({ alg: "ES256", kid: ASC_KEY_ID, typ: "JWT" }));
const body = b64u(JSON.stringify({ iss: ASC_ISSUER_ID, iat: now, exp: now + 600, aud: "appstoreconnect-v1" }));
const sig = crypto.sign("sha256", Buffer.from(`${head}.${body}`), { key: ASC_KEY_P8.replace(/\\n/g, "\n"), dsaEncoding: "ieee-p1363" });
const auth = { Authorization: `Bearer ${head}.${body}.${b64u(sig)}`, "Content-Type": "application/json" };

const DEV_TYPES = new Set(["IOS_DEVELOPMENT", "DEVELOPMENT"]);
const r = await fetch("https://api.appstoreconnect.apple.com/v1/certificates?limit=200", { headers: auth });
if (!r.ok) { console.error("Couldn't list certificates:", r.status, await r.text()); process.exit(0); }
const certs = (await r.json()).data || [];
const ci = certs.filter((c) => DEV_TYPES.has(c.attributes.certificateType) && /created via api/i.test(`${c.attributes.displayName || ""} ${c.attributes.name || ""}`));
console.log(`Certificates on the team: ${certs.length} (${ci.length} leftover CI development ones).`);
// Each revoke emails Elie ("Your Certificate Has Been Revoked"), so only clear
// them in one batch when the pile gets near Apple's cap (it blocked at ~11).
const BATCH_AT = 7;
if (ci.length < BATCH_AT) { console.log(`Fewer than ${BATCH_AT} — leaving them for now.`); process.exit(0); }
for (const c of ci) {
  const d = await fetch(`https://api.appstoreconnect.apple.com/v1/certificates/${c.id}`, { method: "DELETE", headers: auth });
  console.log(`${d.ok ? "Revoked" : "Couldn't revoke"} ${c.attributes.certificateType} "${c.attributes.displayName || c.attributes.name}" (expires ${c.attributes.expirationDate || "?"})${d.ok ? "" : ` — ${d.status}`}`);
}
