import fs from "fs";

let s = fs.readFileSync("server.ts", "utf8");

// Fix remaining Number() on UUID IDs
s = s.replace(
  /const careerId = req\.query\.careerId \? Number\(req\.query\.careerId\) : undefined;/g,
  'const careerId = req.query.careerId ? String(req.query.careerId) : undefined;'
);
s = s.replace(/const userId = Number\(req\.body\?\.userId\);/g, 'const userId = String(req.body?.userId || "");');
s = s.replace(/const groupId = Number\(req\.body\?\.groupId\);/g, 'const groupId = String(req.body?.groupId || "");');
s = s.replace(/classId:\s*Number\(i\.classId\)/g, 'classId: String(i.classId)');
s = s.replace(/const target = Number\(req\.body\?\.targetGroupId\);/g, 'const target = String(req.body?.targetGroupId || "");');
s = s.replace(/await setUserStatus\(Number\(req\.params\.id\)/g, 'await setUserStatus(String(req.params.id)');
s = s.replace(/await getUserDetail\(Number\(req\.params\.id\)\)/g, 'await getUserDetail(String(req.params.id))');
s = s.replace(/await adminUpdateUser\(Number\(req\.params\.id\),/g, 'await adminUpdateUser(String(req.params.id),');
s = s.replace(/const id = Number\(req\.params\.id\);\n(\s*)if \(me\.id === id\)/g, 'const id = String(req.params.id);\n$1if (String(me.id) === id)');
s = s.replace(/await adminDeleteUser\(Number\(req\.params\.id\)\)/g, 'await adminDeleteUser(String(req.params.id))');
s = s.replace(/await copyGroupContent\(Number\(req\.params\.id\),/g, 'await copyGroupContent(String(req.params.id),');
s = s.replace(/await listGroupStudents\(Number\(req\.params\.id\)\)/g, 'await listGroupStudents(String(req.params.id))');
s = s.replace(/await getGroupContent\(Number\(req\.params\.id\)\)/g, 'await getGroupContent(String(req.params.id))');
s = s.replace(/const groupId = Number\(req\.params\.id\);/g, 'const groupId = String(req.params.id);');

fs.writeFileSync("server.ts", s);
console.log("✅ server.ts - all Number(ID) fixed");

// Fix db.ts function signatures and internal Number() calls
let d = fs.readFileSync("db.ts", "utf8");

// Fix function signatures
d = d.replace(/export async function setUserStatus\(userId: number/g, "export async function setUserStatus(userId: string");
d = d.replace(/export async function getUserDetail\(userId: number\)/g, "export async function getUserDetail(userId: string)");
d = d.replace(/export async function listGroups\(careerId\?: number\)/g, "export async function listGroups(careerId?: string)");
d = d.replace(/export async function createGroup\(d:\ {\n\s*careerId: string/g, "export async function createGroup(d: {\n  careerId: string");
d = d.replace(/export async function updateGroup\(id: number/g, "export async function updateGroup(id: string");
d = d.replace(/export async function deleteGroup\(id: number\)/g, "export async function deleteGroup(id: string)");
d = d.replace(/export async function setGroupStatus\(id: number/g, "export async function setGroupStatus(id: string");
d = d.replace(/export async function listGroupStudents\(groupId: number\)/g, "export async function listGroupStudents(groupId: string)");
d = d.replace(/export async function assignUserToGroup\(userId: number, groupId: number\)/g, "export async function assignUserToGroup(userId: string, groupId: string)");
d = d.replace(/export async function unassignUserFromGroup\(userId: number\)/g, "export async function unassignUserFromGroup(userId: string)");
d = d.replace(/export async function getUserGroup\(userId: number\)/g, "export async function getUserGroup(userId: string)");
d = d.replace(/export async function getGroupContent\(groupId: number\)/g, "export async function getGroupContent(groupId: string)");
d = d.replace(/export async function setGroupContent\(\n\s*groupId: number/g, "export async function setGroupContent(\n  groupId: string");
d = d.replace(/export async function copyGroupContent\(sourceGroupId: number, targetGroupId: number\)/g, "export async function copyGroupContent(sourceGroupId: string, targetGroupId: string)");

// Fix internal Number() in WHERE clauses
d = d.replace(/WHERE ug\.group_id = \$1 AND ug\.is_current = 1/g, "WHERE ug.group_id = $1 AND ug.is_current = true");
d = d.replace(/WHERE ug\.user_id = \$1 AND ug\.is_current = 1/g, "WHERE ug.user_id = $1 AND ug.is_current = true");
d = d.replace(/is_current = 1/g, "is_current = true");
d = d.replace(/is_current = 0/g, "is_current = false");
d = d.replace(/can_video = VALUES\(can_video\)/gi, "can_video = EXCLUDED.can_video");
d = d.replace(/can_slides = VALUES\(can_slides\)/gi, "can_slides = EXCLUDED.can_slides");
d = d.replace(/can_apuntes = VALUES\(can_apuntes\)/gi, "can_apuntes = EXCLUDED.can_apuntes");
d = d.replace(/can_base_legal = VALUES\(can_base_legal\)/gi, "can_base_legal = EXCLUDED.can_base_legal");
d = d.replace(/can_exam = VALUES\(can_exam\)/gi, "can_exam = EXCLUDED.can_exam");

fs.writeFileSync("db.ts", d);
console.log("✅ db.ts fixed");
