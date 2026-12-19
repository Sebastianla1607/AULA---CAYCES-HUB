const fs = require("fs");
const path = require("path");

const source = fs.readFileSync(path.join(__dirname, "..", "sql", "supabase_completo.sql"), "utf8");
let mysql = source;

mysql = mysql.replace(/CREATE EXTENSION[^;]+;\s*/gi, "");
mysql = mysql.replace(/-- SUPABASE POSTGRESQL[^\n]*\n-- Copiar TODO y pegar en: Supabase Dashboard → SQL Editor → Run\s*/gi, "");
mysql = mysql.replace(/DO \$\$[\s\S]*?\$\$;\s*/gi, "");
mysql = mysql.replace(/CREATE OR REPLACE FUNCTION[\s\S]*?\$\$ LANGUAGE plpgsql;\s*/gi, "");
mysql = mysql.replace(/DROP TRIGGER IF EXISTS[\s\S]*?EXECUTE FUNCTION [^;]+;\s*/gi, "");
mysql = mysql.replace(/BIGSERIAL/gi, "BIGINT UNSIGNED AUTO_INCREMENT");
mysql = mysql.replace(/UUID\[\]/gi, "JSON");
mysql = mysql.replace(/TEXT\[\]/gi, "JSON");
mysql = mysql.replace(/\bUUID\b/gi, "CHAR(36)");
mysql = mysql.replace(/JSONB/gi, "JSON");
mysql = mysql.replace(/TIMESTAMPTZ/gi, "TIMESTAMP");
mysql = mysql.replace(/\bBOOLEAN\b/gi, "TINYINT(1)");
mysql = mysql.replace(/uuid_generate_v4\(\)/gi, "UUID()");
mysql = mysql.replace(/DEFAULT UUID\(\)/gi, "DEFAULT (UUID())");
mysql = mysql.replace(/DEFAULT '\{\}'/g, "DEFAULT (JSON_OBJECT())");
mysql = mysql.replace(/DEFAULT '\[\]'/g, "DEFAULT (JSON_ARRAY())");
mysql = mysql.replace(/CREATE INDEX IF NOT EXISTS/gi, "CREATE INDEX");
mysql = mysql.replace(/INSERT INTO([\s\S]*?)ON CONFLICT(?:\s*\([^)]*\))?\s+DO NOTHING;/gi, "INSERT IGNORE INTO$1;");
mysql = mysql.replace(/ON CONFLICT(?:\s*\([^)]*\))?\s+DO UPDATE SET/gi, "ON DUPLICATE KEY UPDATE");
mysql = mysql.replace(/EXCLUDED\.([a-z_]+)/gi, "VALUES($1)");

mysql = `-- CAYCES Premium · Esquema MySQL/MariaDB para Hostinger\n-- Generado desde la versión PostgreSQL. Importar en una base vacía de Hostinger.\nSET NAMES utf8mb4;\nSET time_zone = '+00:00';\n\n${mysql}`;
fs.writeFileSync(path.join(__dirname, "..", "sql", "hostinger_mysql_schema.sql"), mysql);
