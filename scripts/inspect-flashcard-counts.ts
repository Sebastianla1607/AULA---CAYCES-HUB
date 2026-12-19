import { getPool } from "../db.ts";

const [rows] = await getPool().execute(`
  SELECT d.deck_key, d.title, d.total_cards,
         COUNT(f.id)::int AS active_cards
  FROM flashcard_decks d
  LEFT JOIN flashcards f ON f.deck_id = d.id AND f.status = 'active'
  GROUP BY d.id, d.deck_key, d.title, d.total_cards
  ORDER BY d.created_at DESC
`);

console.table(rows);
process.exit(0);
