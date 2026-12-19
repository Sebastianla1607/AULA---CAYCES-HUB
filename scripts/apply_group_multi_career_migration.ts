import { getPool } from "../db.ts";

const pool = getPool();
await pool.execute(`CREATE TABLE IF NOT EXISTS career_group_careers (
  group_id UUID NOT NULL REFERENCES career_groups(id) ON DELETE CASCADE,
  career_id UUID NOT NULL REFERENCES careers(id) ON DELETE CASCADE,
  PRIMARY KEY (group_id, career_id)
)`);
await pool.execute(`INSERT INTO career_group_careers (group_id, career_id)
  SELECT id, career_id FROM career_groups WHERE career_id IS NOT NULL
  ON CONFLICT DO NOTHING`);
await pool.execute(`CREATE INDEX IF NOT EXISTS idx_career_group_careers_career
  ON career_group_careers(career_id)`);
console.log("Migración de grupos multicarrera aplicada correctamente.");
