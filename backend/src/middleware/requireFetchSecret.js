const crypto = require("crypto");

// Guards the routes that start a fetch or touch the newsdata.io keys, so a
// stranger who finds the URL cannot burn the daily API quota. Callers send
// "Authorization: Bearer <FETCH_SECRET>" (the GitHub workflow does).
//
// While FETCH_SECRET is unset the routes stay open and every call logs a
// warning: that keeps the 3-hourly fetch running between deploying this and
// setting the variable on Render. Set it, and the check is enforced.
const requireFetchSecret = (req, res, next) => {
  const secret = process.env.FETCH_SECRET;
  if (!secret) {
    console.warn("⚠️ FETCH_SECRET is not set: fetch routes are unprotected");
    return next();
  }
  const header = req.get("authorization") || "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(secret).digest();
  if (!crypto.timingSafeEqual(a, b)) {
    return res.status(401).send("Unauthorized");
  }
  next();
};

module.exports = { requireFetchSecret };
