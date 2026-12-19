const { getUserFromToken } = require("../services/supabaseService");
const { supabaseClient } = require("../services/supabaseService");

// Express middleware to authenticate requests using Supabase access token.
// Expects `Authorization: Bearer <access_token>` header.
module.exports = async function supabaseAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || req.headers.Authorization;
    if (!authHeader || typeof authHeader !== "string") {
      return res.status(401).json({ error: "Missing Authorization header" });
    }

    const parts = authHeader.split(" ");
    if (parts.length !== 2 || parts[0] !== "Bearer") {
      return res.status(401).json({ error: "Invalid Authorization header format" });
    }

    const token = parts[1];

    if (process.env.NODE_ENV !== "production" && token === "dev-access-token") {
      const DEV_USER_ID = '11111111-1111-1111-1111-111111111111';
      req.user = {
        id: DEV_USER_ID,
        email: "dev@vericore.local",
        raw: { id: DEV_USER_ID, email: "dev@vericore.local", dev: true },
      };

      return next();
    }

    const user = await getUserFromToken(token);
    if (!user) {
      return res.status(401).json({ error: "Invalid or expired token" });
    }

    // Attach minimal user info to the request
    req.user = {
      id: user.id,
      email: user.email || null,
      raw: user,
    };

    return next();
  } catch (err) {
    console.error("Auth middleware error:", err.message || err);
    return res.status(401).json({ error: "Authentication failed" });
  }
};
