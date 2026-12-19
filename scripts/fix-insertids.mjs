import fs from "fs";
let d = fs.readFileSync("db.ts", "utf8");

// Fix saveGlobalExam - INSERT INTO exams
d = d.replace(
  "INSERT INTO exams (exam_key, title, description, thematic_area, segmentation_type, time_limit_minutes, source_doc_name, date_created, status)\n       VALUES (?,?,?,?,?,?,?,?,?)",
  "INSERT INTO exams (exam_key, title, description, thematic_area, segmentation_type, time_limit_minutes, source_doc_name, date_created, status)\n       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id"
);
d = d.replace("examId = ins.insertId;", "examId = ins.rows[0].id;");

// Fix saveDeck - INSERT INTO flashcard_decks
d = d.replace(
  "INSERT INTO flashcard_decks (deck_key, title, description, total_cards, due_date, category)\n       VALUES (?,?,?,?,?,?)",
  "INSERT INTO flashcard_decks (deck_key, title, description, total_cards, due_date, category)\n       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id"
);
d = d.replace("deckId = ins.insertId;", "deckId = ins.rows[0].id;");

// Fix saveClinicalBatch - INSERT INTO clinical_batches
d = d.replace(
  "INSERT INTO clinical_batches (slug, title, description, area_slug, estimated_minutes, total_cases)\n       VALUES (?,?,?,?,?,?)",
  "INSERT INTO clinical_batches (slug, title, description, area_slug, estimated_minutes, total_cases)\n       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id"
);
d = d.replace("batchId = ins.insertId;", "batchId = ins.rows[0].id;");

fs.writeFileSync("db.ts", d);
console.log("✅ All insertId references fixed");
