export default async function handler(req, res) {
  if (req.method !== "POST" && req.method !== "OPTIONS") return res.status(405).json({error:"Method not allowed."});
  if (req.method === "OPTIONS") return res.status(204).end();
  try {
    const upstream = await fetch("https://orrax.vercel.app/api/auth/google", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(req.body || {})});
    const body = await upstream.text();
    res.setHeader("Content-Type",upstream.headers.get("content-type") || "application/json");
    res.setHeader("Cache-Control","no-store");
    return res.status(upstream.status).send(body);
  } catch { return res.status(502).json({error:"Google sign-in service is temporarily unreachable."}); }
}