export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "OPTIONS") return res.status(405).json({error:"Method not allowed."});
  if (req.method === "OPTIONS") return res.status(204).end();
  try {
    const upstream = await fetch("https://orrax.vercel.app/api/config", {headers:{"Accept":"application/json","Cache-Control":"no-cache"}});
    const body = await upstream.text();
    res.setHeader("Content-Type",upstream.headers.get("content-type") || "application/json");
    res.setHeader("Cache-Control","no-store");
    return res.status(upstream.status).send(body);
  } catch { return res.status(502).json({error:"ORRAX configuration service is temporarily unreachable."}); }
}