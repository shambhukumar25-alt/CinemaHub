// api/proxy.js
export default async function handler(req, res) {
  // CORS Headers allow karein
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  // Multi-platform Environment Variable Check
  // const scriptUrl = process.env.APPS_SCRIPT_URL || process.env.GOOGLE_API_URL;
  const scriptUrl = process.env.VITE_API_URL;

  if (!scriptUrl) {
    return res.status(500).json({ 
      status: "error", 
      message: "API URL Environment Variable missing on host platform." 
    });
  }

  try {
    let targetUrl = scriptUrl;
    const fetchOptions = {
      redirect: "follow",
    };

    if (req.method === "GET") {
      const queryString = new URLSearchParams(req.query).toString();
      if (queryString) {
        targetUrl += (targetUrl.includes("?") ? "&" : "?") + queryString;
      }
      fetchOptions.method = "GET";
    } else if (req.method === "POST") {
      fetchOptions.method = "POST";
      fetchOptions.headers = {
        "Content-Type": "text/plain;charset=utf-8",
      };
      fetchOptions.body = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
    }

    const response = await fetch(targetUrl, fetchOptions);
    const textData = await response.text();

    if (!textData) {
      return res.status(500).json({ status: "error", message: "Empty response from backend." });
    }

    try {
      const jsonResponse = JSON.parse(textData);
      return res.status(200).json(jsonResponse);
    } catch (e) {
      return res.status(500).json({ status: "error", message: "Invalid JSON response", raw: textData });
    }
  } catch (err) {
    return res.status(500).json({ status: "error", message: err.message });
  }
}
