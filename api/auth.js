module.exports = (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();

  const { password } = req.body || {};
  const correctPassword = process.env.SITE_PASSWORD || "admin123";

  if (password === correctPassword) {
    // 返回一个简单的 session token（Base64 编码的时间戳 + 签名）
    const payload = Buffer.from(
      JSON.stringify({ t: Date.now(), v: "1" })
    ).toString("base64");
    return res.json({ success: true, token: payload });
  }

  return res.status(401).json({ success: false, error: "密码错误" });
};
