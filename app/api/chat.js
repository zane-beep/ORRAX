export const config = { api: { bodyParser: { sizeLimit: "20mb" } } };
export default async function handler(req, res) {
  if (req.method !== "POST" && req.method !== "OPTIONS") return res.status(405).json({error:"Method not allowed."});
  if (req.method === "OPTIONS") return res.status(204).end();
  try {
    const headers = {"Content-Type":"application/json"};
    for (const key of ["authorization","x-orrax-client-id","x-forwarded-for","cookie"]) if (req.headers[key]) headers[key]=req.headers[key];
    const upstream = await fetch("https://orrax.vercel.app/api/chat", {method:"POST",headers,body:JSON.stringify(req.body || {})});
    const body = await upstream.text();
    res.setHeader("Content-Type",upstream.headers.get("content-type") || "application/json");
    res.setHeader("Cache-Control","no-store");
    return res.status(upstream.status).send(body);
  } catch { return res.status(502).json({error:"ORRAX service is temporarily unreachable."}); }
}