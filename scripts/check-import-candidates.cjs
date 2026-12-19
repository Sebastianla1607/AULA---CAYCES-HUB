const fs = require("fs");
const path = require("path");
const { Client } = require("pg");

const appDirectory = process.argv[2];
if (!appDirectory) throw new Error("Falta el directorio de la aplicación local.");

const envFile = fs.readFileSync(path.join(appDirectory, ".env"), "utf8");
const env = Object.fromEntries(
  envFile
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith("#") && line.includes("="))
    .map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index), line.slice(index + 1).trim().replace(/^['"]|['"]$/g, "")];
    }),
);

const names = [
  "Abigael Cotilde Manco Escobar",
  "Diego Martín Barrientos Espinoza",
  "Bertha Rosaura Marchal Villegas",
  "Jessenia Alejandra Arzapalo Taquire",
  "María Gracia Paz Álvarez",
  "Ruth Arroyo Soto",
  "Diana Carolina Ríos Vásquez",
  "Sandy Catherine Palomino León",
  "Ananí Santos Hipólito",
];

const client = new Client({
  host: env.DB_HOST,
  port: Number(env.DB_PORT || 5432),
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,
  ssl: env.DB_HOST.includes("supabase") || env.DB_HOST.includes("neon") ? { rejectUnauthorized: false } : undefined,
});

(async () => {
  await client.connect();
  const result = await client.query("SELECT full_name FROM users WHERE full_name = ANY($1)", [names]);
  console.log(JSON.stringify({ found: result.rowCount, names: result.rows.map((row) => row.full_name) }));
  await client.end();
})().catch(async (error) => {
  console.error(error.message);
  await client.end().catch(() => undefined);
  process.exit(1);
});
