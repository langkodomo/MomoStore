require("dotenv").config();
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const readline = require("readline");

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = q => new Promise(resolve => rl.question(q, resolve));

(async () => {
  const username = (await ask("New admin username (not Gmail): momo_admin ")).trim();
  const password = await ask("New admin password (12+ characters): momostore2025 ");
  rl.close();
  if (!/^[A-Za-z0-9_-]{4,60}$/.test(username) || password.length < 12) {
    console.error("Username must be 4–60 characters; password must be at least 12 characters.");
    process.exit(1);
  }
  const required = ["DB_HOST", "DB_USER", "DB_PASSWORD", "DB_NAME"];
  const missing = required.filter(key => !process.env[key]);
  if (!process.env.SESSION_SECRET || missing.length) {
    console.error(`Configure .env first. Missing: ${[...missing, !process.env.SESSION_SECRET ? "SESSION_SECRET" : ""].filter(Boolean).join(", ")}`);
    process.exit(1);
  }
  const db = await mysql.createConnection({
    host: process.env.DB_HOST, port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME
  });
  const hash = await bcrypt.hash(password, 12);
  await db.execute("INSERT INTO admins(username,password_hash) VALUES(?,?)", [username, hash]);
  await db.end();
  console.log("Admin created. Keep the password private.");
})().catch(e => { console.error(e.message); process.exit(1); });
