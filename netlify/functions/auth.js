exports.handler = async (event) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Content-Type": "application/json",
  };

  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  const body = JSON.parse(event.body || "{}");
  const correctPassword = process.env.SITE_PASSWORD || "admin123";

  if (body.password === correctPassword) {
    const payload = Buffer.from(JSON.stringify({ t: Date.now(), v: "1" })).toString("base64");
    return { statusCode: 200, headers, body: JSON.stringify({ success: true, token: payload }) };
  }

  return { statusCode: 401, headers, body: JSON.stringify({ success: false, error: "Password incorrect" }) };
};
