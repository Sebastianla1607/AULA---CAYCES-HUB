import fs from "fs";
let d = fs.readFileSync("db.ts", "utf8");

const fixes = [
  // [search_regex, replacement]
  [/ON CONFLICT \(email\) DO UPDATE SET progress_json = VALUES\(progress_json\), updated_at = NOW/g,
   "ON CONFLICT (user_id) DO UPDATE SET progress_json = EXCLUDED.progress_json, updated_at = NOW"],
  [/ON CONFLICT \(email\) DO UPDATE SET is_current = true, ended_at = NULL, assigned_at = NOW/g,
   "ON CONFLICT (user_id, group_id) DO UPDATE SET is_current = true, ended_at = NULL, assigned_at = NOW"],
  [/ON CONFLICT \(email\) DO UPDATE SET can_video = EXCLUDED\.can_video, can_slides = EXCLUDED\.can_slides,\s*can_apuntes = EXCLUDED\.can_apuntes, can_base_legal = EXCLUDED\.can_base_legal,\s*can_exam = EXCLUDED\.can_exam/g,
   "ON CONFLICT (group_id, class_id) DO UPDATE SET can_video = EXCLUDED.can_video, can_slides = EXCLUDED.can_slides, can_apuntes = EXCLUDED.can_apuntes, can_base_legal = EXCLUDED.can_base_legal, can_exam = EXCLUDED.can_exam"],
  [/ON CONFLICT \(email\) DO UPDATE SET name = VALUES\(name\)/g,
   "ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name"],
  [/ON CONFLICT \(email\) DO UPDATE SET name=VALUES\(name\), short_name=VALUES\(short_name\)/g,
   "ON CONFLICT (slug) DO UPDATE SET name=EXCLUDED.name, short_name=EXCLUDED.short_name"],
  [/ON CONFLICT \(email\) DO UPDATE SET prompt=VALUES\(prompt\), options=VALUES\(options\), correct_answer=VALUES\(correct_answer\)/g,
   "ON CONFLICT (question_key) DO UPDATE SET prompt=EXCLUDED.prompt, options=EXCLUDED.options, correct_answer=EXCLUDED.correct_answer"],
  [/ON CONFLICT \(email\) DO UPDATE SET title=VALUES\(title\), description=VALUES\(description\), category=VALUES\(category\),\s*type=VALUES\(type\), url=VALUES\(url\), thematic_area=VALUES\(thematic_area\), status=VALUES\(status\)/g,
   "ON CONFLICT (library_key) DO UPDATE SET title=EXCLUDED.title, description=EXCLUDED.description, category=EXCLUDED.category, type=EXCLUDED.type, url=EXCLUDED.url, thematic_area=EXCLUDED.thematic_area, status=EXCLUDED.status"],
  [/ON CONFLICT \(email\) DO UPDATE SET title=VALUES\(title\), description=VALUES\(description\), type=VALUES\(type\),\s*thumbnail_url=VALUES\(thumbnail_url\), estimated_minutes=VALUES\(estimated_minutes\), status=VALUES\(status\)/g,
   "ON CONFLICT (content_key) DO UPDATE SET title=EXCLUDED.title, description=EXCLUDED.description, type=EXCLUDED.type, thumbnail_url=EXCLUDED.thumbnail_url, estimated_minutes=EXCLUDED.estimated_minutes, status=EXCLUDED.status"],
  [/ON CONFLICT \(email\) DO UPDATE SET content = VALUES\(content\)/g,
   "ON CONFLICT (message_key) DO UPDATE SET content = EXCLUDED.content"],
];

let fixed = 0;
for (const [regex, replace] of fixes) {
  const before = d;
  d = d.replace(regex, replace);
  if (d !== before) fixed++;
}

// Fix remaining VALUES( references in ON CONFLICT clauses
d = d.replace(/ON CONFLICT.*?DO UPDATE SET.*VALUES\(/gs, (m) => m.replace(/VALUES\((\w+)\)/gi, "EXCLUDED.$1"));

fs.writeFileSync("db.ts", d);
console.log(`Fixed ${fixed} ON CONFLICT clauses`);
