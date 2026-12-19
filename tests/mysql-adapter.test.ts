import assert from "node:assert/strict";
import { adaptSql } from "../db.ts";

const random = adaptSql("SELECT * FROM questions ORDER BY RANDOM() LIMIT 10");
assert.equal(random.sql, "SELECT * FROM questions ORDER BY RAND() LIMIT 10");

const nextDay = adaptSql("WHERE requested_at < (?::date + INTERVAL '1 day')");
assert.equal(nextDay.sql, "WHERE requested_at < DATE_ADD(DATE(?), INTERVAL 1 DAY)");

const returning = adaptSql("INSERT INTO users(name) VALUES (?) RETURNING id");
assert.equal(returning.sql, "INSERT INTO users(name) VALUES (?)");
assert.equal(returning.returnsId, true);

const upsert = adaptSql(
  "INSERT INTO settings(id, value) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET value = EXCLUDED.value",
);
assert.equal(
  upsert.sql,
  "INSERT INTO settings(id, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)",
);

console.log("Adaptador MySQL: 4/4 casos correctos");
