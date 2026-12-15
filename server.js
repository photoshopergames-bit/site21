require("dotenv").config();

const express = require("express");
const session = require("express-session");
const SQLiteStore = require("connect-sqlite3")(session);
const Database = require("better-sqlite3");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const SESSION_SECRET = process.env.SESSION_SECRET;

if (!ADMIN_PASSWORD || ADMIN_PASSWORD.length < 12) {
  console.error("Set ADMIN_PASSWORD in .env (at least 12 characters).");
  process.exit(1);
}
if (!SESSION_SECRET || SESSION_SECRET.length < 32) {
  console.error("Set SESSION_SECRET in .env (at least 32 characters).");
  process.exit(1);
}

const db = new Database(path.join(__dirname, "votes.sqlite"));
db.pragma("journal_mode = WAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS stats (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    votes INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  INSERT OR IGNORE INTO stats (id, votes) VALUES (1, 0);
  CREATE TABLE IF NOT EXISTS vote_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: ["'self'", "data:"],
      scriptSrc: ["'self'"],
      connectSrc: ["'self'"]
    }
  }
}));
app.use(express.json({ limit: "10kb" }));
app.use(session({
  name: "egorov_admin",
  secret: SESSION_SECRET,
  store: new SQLiteStore({ db: "sessions.sqlite", dir: __dirname }),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    maxAge: 2 * 60 * 60 * 1000
  }
}));

const voteLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Слишком много запросов. Попробуйте позже." }
});
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Слишком много попыток входа. Попробуйте позже." }
});

function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) return next();
  return res.status(401).json({ error: "Требуется вход администратора." });
}

app.post("/api/vote", voteLimiter, (req, res) => {
  const transaction = db.transaction(() => {
    db.prepare("INSERT INTO vote_events DEFAULT VALUES").run();
    db.prepare("UPDATE stats SET votes = votes + 1, updated_at = CURRENT_TIMESTAMP WHERE id = 1").run();
    return db.prepare("SELECT votes FROM stats WHERE id = 1").get().votes;
  });
  const votes = transaction();
  res.json({ ok: true, message: "Голос учтён. Спасибо!", votes });
});

app.get("/api/admin/stats", requireAdmin, (req, res) => {
  const total = db.prepare("SELECT votes FROM stats WHERE id = 1").get().votes;
  const today = db.prepare(
    "SELECT COUNT(*) AS count FROM vote_events WHERE date(created_at, 'localtime') = date('now', 'localtime')"
  ).get().count;
  const last7 = db.prepare(
    "SELECT COUNT(*) AS count FROM vote_events WHERE created_at >= datetime('now', '-7 days')"
  ).get().count;
  const updatedAt = db.prepare("SELECT updated_at FROM stats WHERE id = 1").get().updated_at;
  res.json({ total, today, last7, updatedAt });
});

app.post("/api/admin/login", loginLimiter, (req, res) => {
  const password = String(req.body?.password || "");
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Неверный пароль." });
  }
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: "Не удалось создать сессию." });
    req.session.isAdmin = true;
    res.json({ ok: true });
  });
});

app.post("/api/admin/logout", requireAdmin, (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("egorov_admin", { sameSite: "strict" });
    res.json({ ok: true });
  });
});

app.post("/api/admin/reset", requireAdmin, (req, res) => {
  const transaction = db.transaction(() => {
    db.prepare("DELETE FROM vote_events").run();
    db.prepare("UPDATE stats SET votes = 0, updated_at = CURRENT_TIMESTAMP WHERE id = 1").run();
  });
  transaction();
  res.json({ ok: true });
});

app.use(express.static(path.join(__dirname, "public")));
app.get("/admin", (req, res) => res.sendFile(path.join(__dirname, "public", "admin.html")));
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.listen(PORT, () => console.log(`Campaign site running on http://localhost:${PORT}`));
