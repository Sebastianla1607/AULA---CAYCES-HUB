import fs from "fs";

// === FIX SERVER.TS: remove Number() on UUID IDs ===
let s = fs.readFileSync("server.ts", "utf8");
s = s.replace(/Number\(req\.params\.id\)/g, "req.params.id");
s = s.replace(/Number\(req\.params\.userId\)/g, "req.params.userId");
s = s.replace(/Number\(careerId\)/g, "String(careerId)");
s = s.replace(/careerId:\s*Number\(c\.id\)/g, "careerId: c.id");
fs.writeFileSync("server.ts", s);
console.log("✅ server.ts fixed");

// === FIX DB.TS: change ID types from number to string ===
let d = fs.readFileSync("db.ts", "utf8");

// Type signatures
d = d.replace(/careerId:\s*number/g, "careerId: string");
d = d.replace(/\bid:\s*number\b(?!\s*AS)/g, "id: string");
d = d.replace(/groupId:\s*number/g, "groupId: string");
d = d.replace(/userId:\s*number/g, "userId: string");
d = d.replace(/insertId:\s*number/g, "insertId: string");
d = d.replace(/areaId:\s*number/g, "areaId: string");

// createGroup - use RETURNING id
d = d.replace(
  /INSERT INTO career_groups \(career_id, name, description, status, start_date, end_date, image_url\)\n     VALUES \(\?, \?, \?, \?, \?, \?, \?\)`/,
  `INSERT INTO career_groups (career_id, name, description, status, start_date, end_date, image_url)\n     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id\``
);

// career_id in INSERT params
d = d.replace(/\[d\.careerId,/g, "[d.careerId,");
d = d.replace(/career\.rows\[0\]\.id/g, 'career.rows[0].id');

fs.writeFileSync("db.ts", d);
console.log("✅ db.ts fixed");
