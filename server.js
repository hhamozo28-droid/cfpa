'use strict';
/*
 * برنامج تسيير مصلحة التكوين الحضوري — خادم محلي (Node.js بدون أي مكتبة خارجية)
 * - التخزين: ملف JSON محلي data/db.json مع نسخة احتياطية data/db.backup.json
 * - الواجهة: مجلد public/ (HTML/CSS/JS عربي RTL يعمل دون إنترنت)
 * - الحسابات الموثقة هنا: معدل المادة، معدل الاستدراك، تقييم المذكرة (مستوى 5)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const BACKUP_FILE = path.join(DATA_DIR, 'db.backup.json');
/* نسخ مدوّرة بتوقيت: تُحتفظ بآخر 10 نسخ في data/backups/ كي لا تُدمَّر سلسلة
 * الاحتياط بحفظين متتاليين (مثل: مسح كل السجلات ثم تحميل بيانات تجريبية). */
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const BACKUP_RE = /^db\.\d{8}-\d{6}\.json$/;
const PORT = process.env.PORT || 3105; // 3000 مشغول بتطبيق Node آخر على هذا الجهاز
// مجلد مكتبة ملفات البرامج المحلية التي زوّد بها المستخدم (D:\برامج التكوين)
const PROGRAMS_LIB_DIR = process.env.PROGRAMS_LIB_DIR || 'D:\\برامج التكوين';
// ملف قائمة روابط التخصصات (جدول Word): يُبحث عنه في عدة مواقع
const LINKS_DOCX_CANDIDATES = [
  process.env.SPECIALTIES_LINKS_DOCX,
  path.join(DATA_DIR, 'specialties-links.docx'),
  'D:\\dordoc\\deliverables\\specialties-links.docx'
].filter(Boolean);

const COLLECTIONS = [
  'formateurs', 'stagiaires', 'sections', 'specialtyPrograms', 'seances', 'visites',
  'evaluations', 'memoires', 'deliberations', 'decisions',
  'registreEntries', 'equipements', 'maintenances', 'suivi',
  'presences', 'taches'
];

const AXES_S1 = [
  ['التنظيم الإداري', 'اعتماد البرنامج السنوي؛ ترقيم الوثائق؛ فتح السجلات؛ اجتماع تنصيب؛ لوح الإيضاح', 12, 'المدير + النائب التقني', 'برنامج معتمد + سجلات مفتوحة'],
  ['تسيير المكونين', 'بطاقات معلومات؛ جداول فردية (27 سا)؛ مخطط الزيارات؛ برنامج المجالس؛ توظيف المتعاقدين', 18, 'النائب التقني', 'جداول + مخطط زيارات + ملفات'],
  ['تسيير المتربصين', 'التسجيلات (دورة سبتمبر)؛ الفحص الطبي؛ التوجيه؛ فتح الفروع؛ بطاقات المتربصين؛ الشهادات المدرسية', 22, 'رئيس المصلحة + مستشار التوجيه', 'محاضر توجيه + محاضر فتح فرع'],
  ['تنظيم التعليم', 'منهاج التربصات؛ توزيع الحجرات؛ الجدول الزمني العام؛ البرامج الشكلية', 14, 'النائب التقني', 'جداول عامة معتمدة'],
  ['متابعة التعليم', 'الدفاتر اليومية؛ بطاقة متابعة البرنامج (مراقبة 1)؛ جرد التجهيزات؛ صيانة وقائية', 16, 'النائب + الأساتذة الوصيون', 'نسبة إنجاز البرنامج'],
  ['متابعة المكونين', 'زيارات بيداغوجية؛ مذكرات؛ رسكلة وتحسين مستوى؛ ساعات إضافية؛ كشف الحضور السنوي', 14, 'النائب التقني', 'مذكرات زيارة + كشف الحضور السنوي'],
  ['تنظيم المراقبات والامتحانات', 'برنامج التقييمات؛ مراقبة 1 و2؛ امتحان شامل؛ مداولات سداسية؛ استدراك؛ إعلان نتائج', 16, 'النائب + لجان المداولات', 'محاضر مداولات + كشوف نقاط'],
  ['تنظيم وصيانة المقرات', 'لوح الإيضاح؛ صيانة وقائية؛ تهوية/إنارة/تكييف؛ أمن وإطفاء؛ مخطط المركز', 8, 'النائب + المقتصد', 'مقرات جاهزة + محاضر صيانة']
];
const AXES_S2 = [
  ['التنظيم الإداري', 'تقييم السداسي الأول؛ تعديل البرنامج؛ حصيلة مرحلية؛ أرشفة', 10, 'المدير + النائب', 'حصيلة S1 + برنامج S2'],
  ['تسيير المكونين', 'زيارات S2؛ ندوات بيداغوجية؛ تقييم سنوي؛ ملفات كاملة', 14, 'النائب التقني', 'مذكرات + تقييمات'],
  ['تسيير المتربصين', 'تسجيلات دورة فيفري؛ توجيه؛ فتح فروع جديدة؛ متابعة التربصات التطبيقية', 18, 'رئيس المصلحة', 'محاضر توجيه وفتح فرع'],
  ['تنظيم التعليم', 'تعديل الجداول؛ برامج S2؛ توزيع حجرات؛ تحضير المذكرات (مستوى 5)', 12, 'النائب التقني', 'جداول S2 + مذكرات'],
  ['متابعة التعليم', 'بطاقة متابعة البرنامج (نهائية)؛ الدفاتر؛ صيانة علاجية؛ شهادات مطابقة', 14, 'النائب + الوصيون', 'نسبة إنجاز نهائية'],
  ['متابعة المكونين', 'كشف الحضور السنوي النهائي؛ ساعات إضافية؛ رسكلة؛ حصيلة المكونين', 10, 'النائب التقني', 'كشف الحضور السنوي + حصيلة'],
  ['تنظيم المراقبات والامتحانات', 'تقييمات S2؛ سداسي أخير؛ نهائي؛ مذكرات؛ شهادات تأهيل؛ إعلان نتائج', 13, 'النائب + اللجان', 'محاضر نهائية + شهادات'],
  ['تنظيم وصيانة المقرات', 'صيانة صيفية؛ جرد سنوي؛ مخطط المركز محدث', 4, 'النائب + المقتصد', 'جرد + مخطط محدث']
];

function seedTasks() {
  const mk = (sem, idx, a) => ({
    id: crypto.randomUUID(), semestre: sem, ordre: idx + 1, axe: a[0],
    taches: a[1], joursAlloues: a[2], responsable: a[3], livrable: a[4],
    statut: 'لم يبدأ', avancement: 0, dateDebut: '', dateFin: '', notes: '',
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  });
  return [...AXES_S1.map((a, i) => mk('السداسي الأول', i, a)), ...AXES_S2.map((a, i) => mk('السداسي الثاني', i, a))];
}

function defaultDb() {
  const db = { settings: defaultSettings(), createdAt: new Date().toISOString() };
  for (const c of COLLECTIONS) db[c] = [];
  db.taches = seedTasks();
  return db;
}
function defaultSettings() {
  return {
    centre: 'مركز التكوين المهني والتمهين أحمد بوهادف سيدي عامر',
    wilaya: 'بوسعادة', direction: 'مديرية التكوين والتعليم المهنيين لولاية',
    annee: '2026/2027',
    droitsInscription: 40,
    droitsNote: 'المبلغ 40 دج وارد في دليل 2017 ويجب تحديثه حسب التنظيم الساري قبل أي اعتماد.',
    seuilMoyenne: 10,
    diviseurMoyenne: 3,
    diviseurNote: 'الملحق (د) D-45: المعدل = (مراقبة1 + مراقبة2 + الشامل) ÷ 3. ملاحظة D-59 في الدليل تذكر ÷ 4 — عند الشك يُعتمد القرار الوزاري الساري. غيّر القاسم من الإعدادات إن لزم.',
    rattrapageNote: 'المعدل النهائي بعد الاستدراك = (المعدل الأول + نقطة الاستدراك ÷ 2) ÷ 2 — صيغة توضيحية قابلة للتعديل من لجنة المداولات؛ القرار النهائي يدوي.',
    chargeHebdoFormateur: 27,
    chargeTP: 36, chargeTA: 16
  };
}

let db;
function loadDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
    catch (e) { console.error('قاعدة البيانات تالفة، الرجوع للنسخة الاحتياطية:', e.message); db = JSON.parse(fs.readFileSync(BACKUP_FILE, 'utf8')); }
    // تأكد من وجود كل المجموعات (ترقية قاعدة قديمة)
    const d = defaultDb();
    for (const c of COLLECTIONS) if (!Array.isArray(db[c])) db[c] = d[c];
    if (!db.settings) db.settings = d.settings;
    if (!db.taches || !db.taches.length) db.taches = d.taches;
  } else {
    db = defaultDb();
    saveDb();
  }
}
function rotateBackup() {
  try {
    if (!fs.existsSync(BACKUP_FILE)) return;
    const cur = fs.readFileSync(BACKUP_FILE);
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const list = () => fs.readdirSync(BACKUP_DIR).filter(f => BACKUP_RE.test(f)).sort();
    const all = list();
    const last = all[all.length - 1];
    // لا تُكرَّر نسخة مطابقة لآخر نسخة مدوّرة (كل حفظ بلا تغيير لا يضيف ملفاً)
    if (last && fs.readFileSync(path.join(BACKUP_DIR, last)).equals(cur)) return;
    const d = new Date(); const p2 = n => String(n).padStart(2, '0');
    const name = `db.${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.json`;
    fs.writeFileSync(path.join(BACKUP_DIR, name), cur);
    const after = list();
    while (after.length > 10) { try { fs.unlinkSync(path.join(BACKUP_DIR, after.shift())); } catch (e) { break; } }
  } catch (e) { /* لا نعطل الحفظ بسبب التدوير */ }
}
function saveDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  if (fs.existsSync(DB_FILE)) { try { fs.copyFileSync(DB_FILE, BACKUP_FILE); rotateBackup(); } catch (e) { /* تجاهل */ } }
  fs.renameSync(tmp, DB_FILE);
}

const now = () => new Date().toISOString();
const num = v => (v === '' || v == null ? null : Number(v));
const round2 = v => (v == null || isNaN(v) ? null : Math.round(v * 100) / 100);

/* ===== استخراج معلومات برنامج التخصص من الملف المرفوع (PDF/Word/Excel/نص) ===== */
function unzipEntries(buf) {
  const entries = {};
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) { if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; } }
  if (eocd < 0) return entries;
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (off + 46 > buf.length || buf.readUInt32LE(off) !== 0x02014b50) break;
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28), extraLen = buf.readUInt16LE(off + 30), commentLen = buf.readUInt16LE(off + 31);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.toString('utf8', off + 46, off + 46 + nameLen);
    try {
      const lhExtra = buf.readUInt16LE(localOff + 28);
      const dataStart = localOff + 30 + buf.readUInt16LE(localOff + 26) + lhExtra;
      const comp = buf.subarray(dataStart, dataStart + compSize);
      entries[name] = method === 8 ? zlib.inflateRawSync(comp) : Buffer.from(comp);
    } catch (e) { /* تخطي العنصر التالف */ }
    off += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}
function xmlDecode(s) { return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&'); }
function docxText(buf) {
  const e = unzipEntries(buf);
  const xml = e['word/document.xml'] ? e['word/document.xml'].toString('utf8') : '';
  return xmlDecode(xml.replace(/<w:tab[^>]*\/?>/g, '\t').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, ''));
}

/* ===== قائمة روابط التخصصات من specialties-links.docx (جدول: الرقم/الرمز/التخصص/درايف/أرشيف) ===== */
function parseLinksDocx(buf) {
  const e = unzipEntries(buf);
  const entry = e['word/document.xml'];
  if (!entry) return [];
  const xml = entry.toString('utf8');
  const cellText = tc => {
    const withBreaks = tc.replace(/<\/w:p>/g, '\n');
    // ملاحظة: <w:t...> يجب ألا يطابق <w:tcPr>/<w:tcW> لذا نطلب مسافة أو إغلاق بعد w:t
    const txt = [...withBreaks.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m => m[1]).join('');
    return xmlDecode(txt).replace(/[ \t ]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
  };
  const rows = [];
  for (const rm of xml.matchAll(/<w:tr[\s>][\s\S]*?<\/w:tr>/g)) {
    const cells = [...rm[0].matchAll(/<w:tc[\s>][\s\S]*?<\/w:tc>/g)].map(cm => cellText(cm[0]));
    if (cells.length) rows.push(cells);
  }
  let codeIdx = 1, nameIdx = 2, driveIdx = 3, archIdx = 4;
  const hi = rows.findIndex(r => r.some(c => /الرمز/.test(c)));
  if (hi >= 0) {
    const h = rows[hi].map(c => c.toLowerCase());
    const ci = h.findIndex(c => /رمز/.test(c));
    const ni = h.findIndex(c => /تخصص|التسمية|الاسم/.test(c));
    const di = h.findIndex(c => /درايف|drive/.test(c));
    const ai = h.findIndex(c => /archive|أرشيف|ارشيف/.test(c));
    if (ci >= 0) codeIdx = ci;
    if (ni >= 0) nameIdx = ni;
    if (di >= 0) driveIdx = di;
    if (ai >= 0) archIdx = ai;
  }
  const out = [];
  for (const r of rows.slice(hi >= 0 ? hi + 1 : 0)) {
    const joined = r.join(' ');
    const cm = joined.toUpperCase().match(/\b([A-Z]{2,}\s?\d{2,5}[A-Z0-9]{0,6})\b/);
    let code = (r[codeIdx] && /[A-Z]{2,}\s?\d{2,5}/.test(r[codeIdx]) ? r[codeIdx] : (cm ? cm[1] : '')).replace(/\s+/g, '').toUpperCase();
    if (!code) continue;
    const drive = (joined.match(/https?:\/\/drive\.google\.com[^\s"')\]]+/) || [])[0] || (r[driveIdx] || '').match(/https?:\/\/\S+/)?.[0] || '';
    const arch = (joined.match(/https?:\/\/archive\.org\/[^\s"')\]]+/) || [])[0] || '';
    let name = (r[nameIdx] || '').trim();
    if (!name || /^https?:/.test(name) || /^\d+$/.test(name)) {
      name = r.find(c => c && c !== code && !/^https?:/.test(c) && !/^\d+$/.test(c) && /[\u0600-\u06FFa-zA-Z]/.test(c)) || '';
    }
    out.push({ n: out.length + 1, code, name: name.replace(/\s+/g, ' ').trim(), driveUrl: drive, archiveUrl: arch });
  }
  return out;
}
let linksCache = { file: '', mtimeMs: -1, items: [] };
function loadSpecialtyLinks() {
  const docx = LINKS_DOCX_CANDIDATES.find(f => { try { return f && fs.existsSync(f); } catch { return false; } });
  if (docx) {
    try {
      const mt = fs.statSync(docx).mtimeMs;
      if (linksCache.file === docx && linksCache.mtimeMs === mt) return { file: docx, items: linksCache.items };
      const items = parseLinksDocx(fs.readFileSync(docx));
      linksCache = { file: docx, mtimeMs: mt, items };
      return { file: docx, items };
    } catch (e) { console.error('فشل تحليل ملف روابط التخصصات:', e.message); }
  }
  const jsonFallback = path.join(DATA_DIR, 'specialty-links.json');
  if (fs.existsSync(jsonFallback)) {
    try { const j = JSON.parse(fs.readFileSync(jsonFallback, 'utf8')); return { file: jsonFallback, items: j.items || [] }; } catch { /* تجاهل */ }
  }
  return { file: '', items: [] };
}
const normCode = c => String(c || '').toUpperCase().replace(/\s+/g, '');
const baseCode = c => normCode(c).replace(/(PEAPP|PE|AR)$/, '');
const normName = s => String(s || '').toLowerCase().replace(/[إآأ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim();
function guessMime(name) {
  const e = path.extname(name).toLowerCase();
  return { '.pdf': 'application/pdf', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.doc': 'application/msword', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.txt': 'text/plain' }[e] || 'application/octet-stream';
}
/* البحث عن ملف البرنامج الرسمي داخل مجلد D:\برامج التكوين بحسب رمز التخصص */
function findLocalProgramFile(code) {
  if (!code || !fs.existsSync(PROGRAMS_LIB_DIR)) return null;
  const target = normCode(code), tb = baseCode(code);
  let best = null;
  for (const f of fs.readdirSync(PROGRAMS_LIB_DIR)) {
    if (!/\.(pdf|docx?|xlsx?|txt)$/i.test(f)) continue;
    const fm = f.toUpperCase().match(/([A-Z]{2,}\s?\d{2,5}[A-Z0-9]{0,6})/);
    if (!fm) continue;
    const fc = normCode(fm[1]), fb = baseCode(fc);
    let score = 0;
    if (fc === target) score = 100;
    else if (fb === tb && tb) score = 80;
    else if (tb && fc.startsWith(tb) && /^(PEAPP|PE|AR|Q|N\d*)?$/.test(fc.slice(tb.length))) score = 60;
    if (!score) continue;
    if (/\(\d+\)/.test(f)) score -= 5;
    if (/PEAPP/.test(fc) && !/PEAPP/.test(target)) score -= 3;
    try {
      const st = fs.statSync(path.join(PROGRAMS_LIB_DIR, f));
      const tooLarge = st.size > 20 * 1024 * 1024;
      if (tooLarge) score -= 50;
      const cand = { name: f, path: path.join(PROGRAMS_LIB_DIR, f), size: st.size, score, tooLarge };
      if (!best || score > best.score) best = cand;
    } catch { /* ملف غير قابل للوصول */ }
  }
  return best;
}
/* محاولة إيجاد ملف البرنامج الرسمي داخل عنصر Archive (وليست مذكرات/مخططات الدروس) */
async function fetchArchiveProgram(archiveUrl, code) {
  const m = String(archiveUrl || '').match(/archive\.org\/details\/([^/?#]+)/i);
  if (!m) return { ok: false, reason: 'no-archive' };
  const id = decodeURIComponent(m[1]);
  let meta;
  try {
    const r = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return { ok: false, reason: 'archive-http', status: r.status };
    meta = await r.json();
  } catch (e) { return { ok: false, reason: 'network', error: e.message }; }
  const files = (meta.files || []).filter(f => f && /\.(pdf|docx?|xlsx?|txt)$/i.test(f.name || ''));
  const cb = baseCode(code);
  const scored = files.map(f => {
    const n = f.name || '';
    let s = 0;
    if (cb && normCode(n).includes(cb)) s += 100;
    if (/programme?|برنامج/i.test(n)) s += 40;
    if (/(^|[/_-])(PE|PEAPP)([._-]|$)/i.test(n)) s += 8;
    if (/مذكرة|مخطط|درس|lesson|cours|module|_M\d+_|MQ\d|MC\d/i.test(n)) s -= 80;
    if (/\.pdf$/i.test(n)) s += 4;
    return { f, s };
  }).sort((a, b) => b.s - a.s);
  const best = scored[0];
  if (!best || best.s < 60) {
    return { ok: false, reason: 'no-program-file', archiveId: id, total: files.length, candidates: files.filter(x => !/مذكرة|مخطط/.test(x.name || '')).slice(0, 12).map(x => x.name) };
  }
  const fileName = (best.f.name || '').split('/').pop();
  const dl = `https://archive.org/download/${encodeURIComponent(id)}/${best.f.name.split('/').map(encodeURIComponent).join('/')}`;
  let ab;
  try {
    const r = await fetch(dl, { signal: AbortSignal.timeout(45000) });
    if (!r.ok) return { ok: false, reason: 'download-http', status: r.status };
    ab = await r.arrayBuffer();
  } catch (e) { return { ok: false, reason: 'download-network', error: e.message }; }
  if (ab.byteLength > 25 * 1024 * 1024) return { ok: false, reason: 'too-large', size: ab.byteLength };
  return { ok: true, source: 'archive', fileName, mime: guessMime(fileName), buffer: Buffer.from(ab) };
}
function xlsxText(buf) {
  const e = unzipEntries(buf);
  const shared = [];
  if (e['xl/sharedStrings.xml']) {
    const sx = e['xl/sharedStrings.xml'].toString('utf8');
    for (const m of sx.matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(xmlDecode(m[1].replace(/<[^>]+>/g, '')));
  }
  const lines = [];
  const sheetNames = Object.keys(e).filter(k => /xl\/worksheets\/sheet\d+\.xml/.test(k)).sort();
  for (const name of sheetNames) {
    const xml = e[name].toString('utf8');
    for (const rm of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells = [];
      for (const cm of rm[1].matchAll(/<c[^>]*?(?:\st="([^"]*)")?[^>]*>([\s\S]*?)<\/c>/g)) {
        const inner = cm[2];
        const vm = inner.match(/<v>([\s\S]*?)<\/v>/);
        const tm = inner.match(/<t[^>]*>([\s\S]*?)<\/t>/g);
        if (cm[1] === 's' && vm) cells.push(shared[Number(vm[1])] || '');
        else if (tm) cells.push(xmlDecode(tm.map(x => x.replace(/<[^>]+>/g, '')).join('')));
        else if (vm) cells.push(xmlDecode(vm[1]));
        else cells.push('');
      }
      if (cells.join('').trim()) lines.push(cells.join('\t'));
    }
  }
  return lines.join('\n');
}
function pdfLiteralDecode(lit) {
  return lit.replace(/\\([nrtbf()\\])/g, (m, c) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' }[c]))
    .replace(/\\([0-7]{1,3})/g, (m, o) => String.fromCharCode(parseInt(o, 8)));
}
function pdfText(buf) {
  const s = buf.toString('latin1');
  const out = [];
  const re = /stream\r?\n/g;
  let m;
  const decodeHex = hex => {
    const h = hex.replace(/\s+/g, '');
    return h.startsWith('FEFF') ? Buffer.from(h.slice(4), 'hex').toString('utf16le') : Buffer.from(h, 'hex').toString('latin1');
  };
  while ((m = re.exec(s))) {
    const start = m.index + m[0].length;
    const end = s.indexOf('endstream', start);
    if (end < 0) break;
    re.lastIndex = end + 9;
    let txt;
    try { txt = zlib.inflateSync(Buffer.from(s.slice(start, end), 'latin1')).toString('latin1'); } catch (e) { continue; }
    if (!/Tj|TJ/.test(txt)) continue;
    // إعادة بناء الكلمات: داخل مصفوفات TJ الرقم السالب الكبير يعني فجوة كلمة،
    // وغيره تقريب حروف فقط فلا تُضاف مسافة (يصلح ملفات الحروف المتباعدة)
    const tok = /\[[\s\S]*?\]\s*TJ|\((?:\\.|[^\\()])*\)|<([0-9A-Fa-f\s]+)>|(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+T[dD]|T\*/g;
    let line = '', tm;
    const pushLine = () => {
      const clean = line.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
      if (clean) out.push(clean);
      line = '';
    };
    while ((tm = tok.exec(txt))) {
      if (tm[0] === 'T*') { pushLine(); continue; }
      if (tm[2] !== undefined && tm[3] !== undefined) {
        if (parseFloat(tm[3]) !== 0) pushLine(); else if (parseFloat(tm[2]) !== 0) line += ' ';
        continue;
      }
      if (tm[0].startsWith('[')) {
        const inner = tm[0].slice(1, tm[0].lastIndexOf(']'));
        const it = /\((?:\\.|[^\\()])*\)|<([0-9A-Fa-f\s]+)>|-?\d+(?:\.\d+)?/g;
        let im;
        while ((im = it.exec(inner))) {
          if (im[0].startsWith('(')) line += pdfLiteralDecode(im[0].slice(1, -1));
          else if (im[1] !== undefined) line += decodeHex(im[1]);
          else if (Number(im[0]) < -150) line += ' ';
        }
        continue;
      }
      if (tm[1] !== undefined) { line += decodeHex(tm[1]); continue; }
      line += pdfLiteralDecode(tm[0].slice(1, -1));
    }
    pushLine();
  }
  return out.join('\n');
}
const FR_AR_GLOSSARY = [
  ['travaux pratiques', 'أشغال تطبيقية'], ['travaux dirigés', 'أعمال موجهة'], ['travaux d\'atelier', 'أشغال الورشة'],
  ['électrotechnique', 'كهروتقنية'], ['électricité industrielle', 'كهرباء صناعية'], ['électricité', 'كهرباء'],
  ['électronique', 'إلكترونيك'], ['informatique', 'إعلام آلي'], ['programmation', 'برمجة'], ['algorithmique', 'خوارزميات'],
  ['bases de données', 'قواعد بيانات'], ['réseaux informatiques', 'شبكات إعلام آلي'], ['systèmes d\'exploitation', 'أنظمة الاستغلال'],
  ['mécanique automobile', 'ميكانيك السيارات'], ['mécanique', 'ميكانيك'], ['maintenance industrielle', 'صيانة صناعية'],
  ['bâtiment et travaux publics', 'البناء والأشغال العمومية'], ['maçonnerie', 'بناء'], ['plomberie', 'سباكة'],
  ['menuiserie', 'نجارة'], ['soudure', 'لحام'], ['comptabilité', 'محاسبة'], ['mathématiques', 'رياضيات'],
  ['physique', 'فيزياء'], ['chimie', 'كيمياء'], ['dessin technique', 'رسم تقني'], ['technologie', 'تكنولوجيا'],
  ['évaluation', 'تقييم'], ['examen', 'امتحان'], ['stage en entreprise', 'تربص في مؤسسة'], ['stage', 'تربص'],
  ['atelier', 'ورشة'], ['laboratoire', 'مخبر'], ['théorie', 'نظري'], ['pratique', 'تطبيقي'],
  ['stage pratique', 'تربص تطبيقي'], ['coiffure', 'حلاقة'], ['shampooing', 'غسل الشعر'], ['coupe', 'قص الشعر'],
  ['coloration', 'صباغة'], ['décoloration', 'تفتيح اللون'], ['maquillage', 'مكياج'], ['ongles', 'أظافر'],
  ['visage', 'الوجه'], ['accueil', 'استقبال'], ['communication', 'تواصل'], ['hygiène', 'نظافة'],
  ['sécurité', 'سلامة'], ['environnement', 'بيئة'], ['dessin', 'رسم'], ['protection du consommateur', 'حماية المستهلك']
];
function translateSubject(name) {
  if (!name || /[\u0600-\u06FF]/.test(name)) return '';
  const low = name.toLowerCase();
  let ar = name;
  for (const [fr, t] of FR_AR_GLOSSARY) {
    if (low.includes(fr)) ar = ar.replace(new RegExp(fr.replace(/[.*+?^${}()|[\]\\]/g, '\\/* حساب معدل المادة: (م1 + م2 + شامل) / القاسم (إعداد، افتراضي 3) */'), 'i'), t);
  }
  return ar !== name ? ar.trim() : '';
}
const OFFICIAL_SPECIALTIES = [
  ['Électrotechnique', 'كهروتقنية'], ['Électricité industrielle', 'كهرباء صناعية'], ['Électronique', 'إلكترونيك'],
  ['Informatique de gestion', 'إعلام آلي التسيير'], ['Développement informatique', 'تطوير البرمجيات المعلوماتية'],
  ['Réseaux informatiques', 'شبكات الإعلام الآلي'], ['Mécanique automobile', 'ميكانيك السيارات'],
  ['Maintenance industrielle', 'الصيانة الصناعية'], ['Mécanique générale', 'الميكانيك العام'],
  ['Bâtiment', 'البناء'], ['Travaux publics', 'الأشغال العمومية'], ['Maçonnerie', 'البناء بالطوب والحجارة'],
  ['Plomberie sanitaire', 'السباكة الصحية'], ['Menuiserie', 'النجارة'], ['Soudure', 'اللحام'],
  ['Comptabilité', 'المحاسبة'], ['Commerce', 'التجارة'], ['Secrétariat', 'الأمانة المكتبية'],
  ['Coupe et couture', 'الخياطة'], ['Coiffure dames', 'حلاقة السيدات'], ['Coiffure', 'الحلاقة'], ['Esthétique', 'التجميل'],
  ['Pâtisserie', 'صناعة الحلويات'], ['Cuisine', 'الطبخ'], ['Hôtellerie', 'الفندقة'],
  ['Agronomie', 'الزراعة'], ['Soins infirmiers', 'التمريض'], ['Sage-femme', 'القبالة'],
  ['Peinture bâtiment', 'دهان المباني'], ['Plâtrerie', 'الجبس والترميم'], ['Froid et climatisation', 'التبريد والتكييف'],
  ['Plomberie', 'السباكة'], ['Ébénisterie', 'صناعة الأثاث الخشبي'], ['Chaudière', 'الغلايات'],
  ['Carrosserie', 'هياكل السيارات'], ['Sanitaire', 'الصحة العمومية'], ['Assistance sociale', 'المساعدة الاجتماعية']
];
function normKey(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[إآأ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[^a-z\u0600-\u06FF0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}
function nameSimilarity(a, b) {
  const na = normKey(a), nb = normKey(b);
  if (!na || !nb) return 0;
  if (na.includes(nb) || nb.includes(na)) return 0.95;
  const A = new Set(na.split(' ').filter(Boolean)), B = new Set(nb.split(' ').filter(Boolean));
  const inter = [...A].filter(x => B.has(x)).length;
  const jac = inter / new Set([...A, ...B]).size;
  return Math.round(jac * 100) / 100;
}
function parseProgramText(text) {
  const lines = String(text || '').split(/\r?\n/)
    .map(s => s.replace(/\b(ar-SA|ar-DZ)\b/g, ' ').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const joined = lines.join('\n');
  const warnings = [];
  let specialite = '';
  const specPatterns = [
    /(?:sp[ée]cialit[ée]|fili[èe]re|intitul[ée](?:\s+de\s+la\s+formation)?|d[ée]nomination)\s*[:\-]\s*(.{3,90})/i,
    /(?:التخصص|الشعبة|اسم التخصص)\s*[:\-]\s*(.{3,90})/
  ];
  for (const p of specPatterns) { const mm = joined.match(p); if (mm) { specialite = mm[1].trim(); break; } }
  if (specialite) specialite = specialite.split(/\s+(?:Dur[ée]e|Code|Designation|D[ée]signation)\b/i)[0].replace(/\s+/g, ' ').trim();
  if (!specialite) {
    const pm = joined.match(/programme\s+de\s+formation[^\n]{0,80}/i);
    if (pm) specialite = pm[0].replace(/programme\s+de\s+formation/i, '').replace(/^[\s:\-]+/, '').trim();
  }
  if (!specialite && lines.length) specialite = lines[0].slice(0, 90);
  if (!specialite) warnings.push('لم يُعثر على اسم التخصص في الملف — املأه يدوياً');
  let codeSpecialite = '';
  const codeMatch = joined.match(/code\s*n[°ºo]?\s*[:\-]?\s*([A-Za-z]{2,}\s*\d[\d\s]{1,8})/i) ||
    joined.match(/(?:code|رمز)[^\w\n]{0,12}([A-Za-z]{2,5}[-_]?\d{2,6}|\d{3,6})/i) ||
    joined.match(/\b([A-Z]{2,5}[-_]\d{2,5})\b/);
  if (codeMatch) codeSpecialite = codeMatch[1].replace(/\s+/g, '').trim();
  if (!codeSpecialite) warnings.push('لم يُعثر على رمز التخصص في الملف');
  let niveau = null;
  const nivNum = joined.match(/(?:niveau|المستوى|مستوى التأهيل)[^\d\n]{0,25}([1-5])/i) ||
    joined.match(/المستوى\s+(الأول|الثاني|الثالث|الرابع|الخامس)/);
  if (nivNum) {
    const words = { 'الأول': 1, 'الثاني': 2, 'الثالث': 3, 'الرابع': 4, 'الخامس': 5, premier: 1, deuxième: 2, '2e': 2, troisième: 3, quatrième: 4, cinquième: 5 };
    niveau = /^\d$/.test(nivNum[1]) ? Number(nivNum[1]) : (words[nivNum[1].toLowerCase()] || null);
  }
  const nivWord = joined.match(/\b(premier|deuxième|troisième|quatrième|cinquième)\s+(?:niveau|degré)/i);
  if (!niveau && nivWord) niveau = { premier: 1, 'deuxième': 2, troisième: 3, quatrième: 4, cinquième: 5 }[nivWord[1].toLowerCase()] || null;
  if (!niveau) {
    const dip = joined.match(/\b(CAP|BEP|BTS)\s*(IV|V|III|II|I|5|4|3|2|1)?\b/);
    if (dip) {
      const roman = { I: 1, II: 2, III: 3, IV: 4, V: 5 };
      niveau = dip[2] ? (roman[dip[2].toUpperCase()] || Number(dip[2]) || null) : ({ CAP: 2, BEP: 3, BTS: 4 }[dip[1].toUpperCase()] || null);
      if (niveau) warnings.push(`المستوى مستخرج من شهادة ${dip[1]} (${dip[2] || 'بلا رقم'}) — راجع الصحيح`);
    }
  }
  if (!niveau) warnings.push('لم يُعثر على مستوى التأهيل في الملف');
  let dureeMois = null;
  const dMo = joined.match(/(\d{1,3})\s*mois\s*\(\s*\d{3,4}\s*h\)/i) || joined.match(/(?:dur[ée]e|مدة)[^\d\n]{0,40}(\d{1,3})\s*(mois|شهر)/i) || joined.match(/(\d{1,3})\s*(?:mois|شهراً|شهرا|أشهر|اشهر)/);
  if (dMo) dureeMois = Number(dMo[1]);
  else { const dSe = joined.match(/(\d{1,3})\s*(?:semaines|أسبوعاً|أسابيع)/); if (dSe) { dureeMois = Math.round(Number(dSe[1]) / 4); warnings.push('المدة مستخرجة من الأسابيع (تقريب ÷4) — راجعها'); } }
  if (!dureeMois) warnings.push('لم يُعثر على مدة التكوين في الملف');
  // المواد: جدول بعناوين إن وجد، وإلا أسطر (مادة ... عدد ساعات)
  const matieres = [];
  const splitCells = l => l.split(/\t|;|\||\s{2,}/).map(x => x.trim()).filter(x => x !== '');
  let headerIdx = -1, colMap = null;
  for (let i = 0; i < lines.length; i++) {
    const low = lines[i].toLowerCase();
    const hasSubject = /mati[èe]re|module|المادة|المواد|الوحدة/.test(low);
    const hasHours = /horaire|heures|الحجم|ساعات|ساعة|coef|معامل|enseignant|أستاذ/.test(low);
    if (hasSubject && hasHours) {
      const cells = splitCells(lines[i]);
      colMap = { matiere: cells.findIndex(c => /mati[èe]re|module|المادة|المواد|الوحدة/.test(c.toLowerCase())),
        heures: cells.findIndex(c => /global|إجمالي|المجموع|total/i.test(c)) };
      if (colMap.heures < 0) colMap.heures = cells.findIndex(c => /horaire|الحجم|heures|ساعات|VH/i.test(c));
      colMap.coef = cells.findIndex(c => /coef|معامل/i.test(c));
      colMap.enseignant = cells.findIndex(c => /enseignant|أستاذ|مدرس/i.test(c));
      if (colMap.matiere >= 0) headerIdx = i;
      break;
    }
  }
  const numOf = s => { const mm = String(s || '').replace(',', '.').match(/\d+(?:\.\d+)?/); return mm ? Number(mm[0]) : null; };
  // قائمة وحدات مرقمة (MQ1.. / MC1..) في النص المتصل — برامج INFEP/MES
  const cleanModuleName = s => s.replace(/ar-(SA|DZ)/g, ' ')
    .replace(/[^\u0600-\u06FFA-Za-zÀ-ÿ0-9 ',\-]/g, ' ').replace(/\s+/g, ' ').trim();
  const mqList = [];
  {
    const modRe = /\bM\s?\.?\s*([QC])\s?(\d{1,2})\b\s+([^\d]{3,70}?)\s+(\d{2,4})(?:\s*h\b)?/gi;
    const seenCodes = new Set();
    const normCode = (t, n) => `M${t}${Number(n)}`;
    let mm;
    while ((mm = modRe.exec(joined))) {
      const nm = cleanModuleName(mm[3]);
      if (nm.length < 2 || /^total/i.test(nm) || /dur[ée]e/i.test(nm) || /objectif|fiche de pr/i.test(nm)) continue;
      const code = normCode(mm[1], mm[2]);
      if (seenCodes.has(code)) continue;
      seenCodes.add(code);
      mqList.push({ matiere: `${code} ${nm}`, nomArabe: translateSubject(nm), heures: Number(mm[4]), coefficient: null, enseignant: '' });
    }
    if (mqList.length < 3) {
      // بطاقات الوحدات: Intitulé du module : X ... Code : MQ01 Durée : 272 heures
      const ficheNames = {}, ficheDur = {};
      for (const fm2 of joined.matchAll(/(?:intitul[ée] du module|module\s*:|MQ\s*:)\s*([^\n]{3,80}?)(?=\s+Code\s*:|\s+Dur[ée]e\s*:|\s+OBJECTIF)/gi)) {
        const seg = joined.slice(fm2.index, fm2.index + 400);
        const cm = seg.match(/Code\s*:\s*(M[QC]\d{1,2})/i);
        if (cm) { const c2 = normCode(cm[1][1], cm[1].slice(2)); if (!ficheNames[c2]) ficheNames[c2] = cleanModuleName(fm2[1]); }
      }
      for (const dm of joined.matchAll(/Code\s*:\s*(M[QC]\d{1,2})\b[^\d]{0,60}?(\d{2,4})\s*heures/gi)) {
        const c2 = normCode(dm[1][1], dm[1].slice(2));
        if (!ficheDur[c2]) ficheDur[c2] = Number(dm[2]);
      }
      for (const c2 of Object.keys(ficheDur)) {
        if (seenCodes.has(c2)) continue;
        seenCodes.add(c2);
        const nm = ficheNames[c2] || '';
        mqList.push({ matiere: `${c2} ${nm}`.trim(), nomArabe: translateSubject(nm), heures: ficheDur[c2], coefficient: null, enseignant: '' });
      }
    }
    const stg = joined.match(/stage\s+pratique\s+(\d+)\s*semaines?\s+(\d{2,3})\s*h/i);
    if (stg) mqList.push({ matiere: 'Stage pratique', nomArabe: translateSubject('stage pratique'), heures: Number(stg[2]), coefficient: null, enseignant: '' });
  }
  if (mqList.length >= 3) {
    matieres.push(...mqList);
  } else if (headerIdx >= 0) {
    for (let i = headerIdx + 1; i < lines.length; i++) {
      const cells = splitCells(lines[i]);
      const mat = cells[colMap.matiere];
      if (!mat || mat.length < 2 || mat.length > 80 || /objectif|fiche de pr/i.test(mat) || /^total|المجموع/i.test(mat)) { if (mat && /^total|المجموع/i.test(mat)) break; else continue; }
      matieres.push({
        matiere: mat, nomArabe: translateSubject(mat),
        heures: colMap.heures >= 0 ? numOf(cells[colMap.heures]) : null,
        coefficient: colMap.coef >= 0 ? numOf(cells[colMap.coef]) : null,
        enseignant: colMap.enseignant >= 0 ? (cells[colMap.enseignant] || '') : ''
      });
    }
  }
  if (!matieres.length) {
    let currentTeacher = '';
    for (const line of lines) {
      const tm = line.match(/(?:enseignant|الأستاذ|المدرس)\s*[:\-]\s*(.{2,50})/i);
      if (tm) { currentTeacher = tm[1].trim(); continue; }
      const mm = line.match(/^(.{3,70}?)\s{2,}(\d+(?:[.,]\d+)?)\s*(?:h|heures?|سا|ساعة|ساعات)?\s*$/i);
      if (mm && !/total|المجموع|dur[ée]e|مدة|niveau|المستوى/i.test(mm[1])) {
        matieres.push({ matiere: mm[1].trim(), nomArabe: translateSubject(mm[1].trim()), heures: numOf(mm[2]), coefficient: null, enseignant: currentTeacher });
      }
    }
  }
  if (!matieres.length) warnings.push('لم تُستخرج مواد من الملف — اكتبها يدوياً في حقل المحتوى (المادة — الحجم الساعي)');
  let official = null;
  if (specialite) {
    let best = null;
    for (const [fr, ar] of OFFICIAL_SPECIALTIES) {
      const score = Math.max(nameSimilarity(specialite, fr), nameSimilarity(specialite, ar), nameSimilarity(translateSubject(specialite) || specialite, ar));
      if (!best || score > best.score) best = { nameFr: fr, nameAr: ar, score };
    }
    if (best && best.score >= 0.35) official = best;
  }
  return { specialite, codeSpecialite, niveau, dureeMois, matieres, official, warnings, rawPreview: joined.slice(0, 3000) };
}
function extractProgram(file) {
  const warnings = [];
  if (!file || !file.data) return { error: 'لا ملف مرفق للاستخراج' };
  const name = String(file.name || '').toLowerCase();
  const mime = String(file.mime || '');
  let buf;
  try { buf = Buffer.from(String(file.data).split(',').slice(1).join(','), 'base64'); } catch (e) { return { error: 'بيانات الملف غير صالحة' }; }
  let text = '';
  let supported = true;
  if (mime.startsWith('text/') || name.endsWith('.txt') || name.endsWith('.csv')) text = buf.toString('utf8');
  else if (name.endsWith('.docx') || mime.includes('wordprocessingml')) text = docxText(buf);
  else if (name.endsWith('.xlsx') || mime.includes('spreadsheetml')) text = xlsxText(buf);
  else if (name.endsWith('.pdf') || mime === 'application/pdf') text = pdfText(buf);
  else if (name.endsWith('.doc') || name.endsWith('.xls')) { supported = false; warnings.push('صيغة الملف القديمة غير مدعومة للاستخراج التلقائي — حوّله إلى docx أو pdf أو txt'); }
  else { text = buf.toString('utf8'); if (!text.trim()) { supported = false; warnings.push('تعذر قراءة نص الملف بهذه الصيغة'); } }
  const parsed = parseProgramText(text);
  // رمز التخصص غالباً موجود في اسم ملف البرنامج (مثال: CMS0713PE.pdf)
  const fm = name.toUpperCase().match(/([A-Z]{2,}\d{3,5})/);
  const codeFromFilename = fm ? fm[1] : '';
  if (!parsed.codeSpecialite && codeFromFilename) {
    parsed.codeSpecialite = codeFromFilename;
    parsed.warnings = parsed.warnings.filter(w => !w.includes('رمز التخصص'));
  }
  return { supported, codeFromFilename, ...parsed, warnings: [...warnings, ...parsed.warnings] };
}

/* حساب معدل المادة: (م1 + م2 + شامل) / القاسم (إعداد، افتراضي 3) */
function computeEvaluation(rec, settings) {
  const m1 = num(rec.m1), m2 = num(rec.m2), ex = num(rec.examen);
  const div = Number(settings.diviseurMoyenne) > 0 ? Number(settings.diviseurMoyenne) : 3;
  if (m1 == null || m2 == null || ex == null) { rec.moyMatiere = null; rec.moyFinale = null; rec.decisionSuggeree = ''; return rec; }
  rec.moyMatiere = round2((m1 + m2 + ex) / div);
  const rat = num(rec.rattrapage);
  rec.moyFinale = rat == null ? rec.moyMatiere : round2((rec.moyMatiere + rat / 2) / 2);
  const seuil = Number(settings.seuilMoyenne) || 10;
  rec.decisionSuggeree = rec.moyFinale >= seuil ? 'ناجح' : 'مستدرك';
  return rec;
}
/* مذكرة المستوى الخامس: محتوى /20 (شكل 5 + مضمون 15)، عرض ومناقشة /40 (عرض 16 + أسئلة 24) */
const MEMOIRE_FIELDS = {
  formeUtilisation: 1, formePolice: 1, formeTermes: 1.5, formeDocs: 1.5,
  fondChoix: 3, fondClarite: 3, fondErreurs: 3, fondEnrichissement: 3, fondNormes: 3,
  presExpression: 4, presSupports: 4, presTermes: 4, presPlan: 4,
  questSituation: 12, questReponses: 12
};
function computeMemoire(rec) {
  let contenu = 0, presentation = 0, forme = 0, fond = 0;
  for (const k of Object.keys(MEMOIRE_FIELDS)) {
    const v = num(rec[k]) || 0;
    if (k.startsWith('forme')) forme += v; else if (k.startsWith('fond')) fond += v;
    else presentation += v;
    contenu = forme + fond;
  }
  rec.scoreForme = round2(forme); rec.scoreFond = round2(fond);
  rec.scoreContenu = round2(contenu);           // على 20
  rec.scorePresentation = round2(presentation); // على 40
  rec.indicateurMemoire20 = round2((contenu + presentation / 2) / 2); // مؤشر توضيحي على 20
  return rec;
}
function validateMemoire(rec) {
  for (const [k, max] of Object.entries(MEMOIRE_FIELDS)) {
    const v = num(rec[k]);
    if (v != null && (isNaN(v) || v < 0 || v > max)) return `القيمة ${k} يجب أن تكون بين 0 و ${max}`;
  }
  return null;
}
function validateNotes(rec) {
  for (const k of ['m1', 'm2', 'examen']) {
    const v = num(rec[k]);
    if (v != null && (isNaN(v) || v < 0 || v > 20)) return `علامة ${k} يجب أن تكون بين 0 و 20`;
  }
  const r = num(rec.rattrapage);
  if (r != null && (isNaN(r) || r < 0 || r > 40)) return 'نقطة الاستدراك يجب أن تكون بين 0 و 40';
  const c = num(rec.coefficient);
  if (c != null && (isNaN(c) || c <= 0)) return 'المعامل يجب أن يكون أكبر من صفر';
  return null;
}
/* قاعدة الإسناد: الأستاذ الوصي على فرعين كحد أقصى.
 * أما التدريس (الحصص/التقييمات) فغير محدود: الأستاذ قد يتدخل في عدة فروع،
 * والفرع الواحد قد يدرّسه عدة أساتذة — لا قيد عليهما هنا. */
function validateTutor(rec, selfId) {
  if (!rec.tuteurId) return null;
  const others = db.sections.filter(s => s.tuteurId === rec.tuteurId && s.id !== selfId).length;
  return others >= 2 ? 'لا يمكن إسناد هذا الأستاذ وصياً على أكثر من فرعين كحد أقصى' : null;
}
const UNIQUE = { stagiaires: 'numeroInscription', sections: 'code', formateurs: 'matricule', equipements: 'code' };
function checkUnique(coll, rec, selfId) {
  const field = UNIQUE[coll];
  if (!field || !rec[field]) return null;
  const dup = db[coll].find(x => String(x[field]).trim() === String(rec[field]).trim() && x.id !== selfId);
  return dup ? `القيمة «${rec[field]}» مستعملة من قبل في ${field}` : null;
}
function validateProgrammeFile(rec) {
  const pf = rec.programmeFile;
  if (!pf) return null;
  if (typeof pf.data !== 'string' || !pf.data.startsWith('data:')) return 'ملف برنامج التخصص غير صالح';
  if (pf.data.length > 7500000) return 'حجم ملف برنامج التخصص يتجاوز 5 ميغابايت';
  return null;
}
const REQUIRED = {
  stagiaires: ['nom', 'prenom'], formateurs: ['nom', 'prenom'],
  sections: ['code', 'specialite'], evaluations: ['stagiaireId', 'matiere'],
  memoires: ['stagiaireId', 'sujet'], equipements: ['designation'],
  specialtyPrograms: ['specialite']
};
function cleanRecord(coll, rec) {
  const out = { ...rec };
  for (const k of Object.keys(out)) if (typeof out[k] === 'string') out[k] = out[k].trim();
  out.id = rec.id || crypto.randomUUID();
  out.createdAt = rec.createdAt || now();
  out.updatedAt = now();
  // تحويل الحقول الرقمية المعروفة
  for (const k of ['m1', 'm2', 'examen', 'rattrapage', 'coefficient', 'joursAlloues', 'avancement', 'duree', 'cout', 'note', 'seancesPrevues', 'seancesRealisees', 'exercicesPrevus', 'exercicesRealises', ...Object.keys(MEMOIRE_FIELDS)]) {
    if (k in out) out[k] = num(out[k]);
  }
  if (coll === 'evaluations') computeEvaluation(out, db.settings);
  if (coll === 'memoires') computeMemoire(out);
  if (coll === 'seances' && out.heureDebut && out.heureFin && out.duree == null) {
    const [h1, m1] = out.heureDebut.split(':').map(Number), [h2, m2] = out.heureFin.split(':').map(Number);
    const d = (h2 * 60 + m2 - (h1 * 60 + m1)) / 60;
    if (d > 0) out.duree = round2(d);
  }
  return out;
}
function applyDecisionSync(dec) {
  // مزامنة وضعية المتربص مع المقرر الإداري
  const stag = db.stagiaires.find(s => s.id === dec.stagiaireId);
  if (!stag) return;
  const map = { 'تحويل': 'محول', 'إدماج بعد التحويل': 'في التكوين', 'إعادة إدماج': 'في التكوين', 'فصل': 'مفصول', 'تأجيل التكوين': 'مؤجل' };
  if (map[dec.type]) { stag.statut = map[dec.type]; stag.updatedAt = now(); }
}

function demoData() {
  const d = [];
  const F = (nom, prenom, specialite, type) => ({ id: crypto.randomUUID(), nom, prenom, specialite, type, matricule: '', grade: 'أستاذ تكوين مهني', dateRecrutement: '2020-09-01', telephone: '', email: '', chargeCible: 27, dossier: {}, createdAt: now(), updatedAt: now() });
  const f1 = F('بن عمر', 'خديجة', 'إعلام آلي', 'دائم'); const f2 = F('حمداني', 'يوسف', 'كهرباء', 'دائم'); const f3 = F('مرابط', 'سارة', 'إعلام آلي', 'متعاقد');
  db.formateurs.push(f1, f2, f3);
  const s1 = { id: crypto.randomUUID(), code: 'FR-INF-01', specialite: 'إعلام آلي — تطوير برمجيات', niveau: 'المستوى الثالث', mode: 'إقامي', tuteurId: f1.id, salle: 'قاعة 12', dateDebut: '2026-09-20', dateFin: '2027-06-30', capaciteMax: 30, createdAt: now(), updatedAt: now() };
  const s2 = { id: crypto.randomUUID(), code: 'FR-ELE-01', specialite: 'كهرباء صناعية', niveau: 'المستوى الثاني', mode: 'إقامي', tuteurId: f2.id, salle: 'ورشة الكهرباء', dateDebut: '2026-09-20', dateFin: '2027-06-30', capaciteMax: 25, createdAt: now(), updatedAt: now() };
  db.sections.push(s1, s2);
  const noms = [['أحمد', 'زروقي'], ['مريم', 'بلقاسم'], ['ياسين', 'حداد'], ['فاطمة', 'بوقرة'], ['سفيان', 'عمراني'], ['نور الهدى', 'سعدي'], ['محمد أمين', 'رحماني'], ['أمينة', 'شريف'], ['إسلام', 'قادري'], ['خولة', 'منصوري']];
  noms.forEach((n, i) => {
    const sec = i < 6 ? s1 : s2;
    db.stagiaires.push({
      id: crypto.randomUUID(), numeroInscription: '2026-' + String(i + 1).padStart(3, '0'),
      nom: n[1], prenom: n[0], sexe: i % 2 ? 'أنثى' : 'ذكر', dateNaissance: '2008-03-14', lieuNaissance: 'بسكرة',
      wilaya: 'بسكرة', adresse: 'حي تجريبي — بيانات مثال', telephone: '066100010' + i,
      niveauScolaire: 'سنة ثالثة ثانوي', dernierEtablissement: 'ثانوية التجريب',
      specialiteSouhaitee: sec.specialite, cycle: 'سبتمبر', statut: 'في التكوين',
      sectionId: sec.id, handicap: 'لا', dossierAdmin: {}, dossierTech: {},
      createdAt: now(), updatedAt: now()
    });
  });
  const mats = [['الخوارزميات', f1], ['قواعد البيانات', f3], ['أنظمة الاستغلال', f1]];
  db.stagiaires.filter(s => s.sectionId === s1.id).forEach(st => {
    mats.forEach(([m, f], j) => {
      const e = { id: crypto.randomUUID(), stagiaireId: st.id, sectionId: s1.id, enseignantId: f.id, matiere: m, coefficient: j === 0 ? 2 : 1, semestre: 'السداسي 1', m1: 10 + (st.nom.length + j) % 8, m2: 11 + (st.prenom.length + j) % 7, examen: 12 + j % 5, rattrapage: null, appreciation: '', createdAt: now(), updatedAt: now() };
      computeEvaluation(e, db.settings); db.evaluations.push(e);
    });
  });
  db.visites.push({ id: crypto.randomUUID(), formateurId: f1.id, sectionId: s1.id, date: '2026-11-10', type: 'مخطط لها', visiteur: 'النائب التقني والبيداغوجي', note: 14, appreciation: 'درس منظم، تفاعل جيد للمتربصين مع الأعمال التطبيقية.', recommandations: 'تعزيز العمل الثنائي في الورشة ومراقبة توقيت التمارين.', createdAt: now(), updatedAt: now() });
  db.seances.push({ id: crypto.randomUUID(), formateurId: f2.id, sectionId: s2.id, matiere: 'تركيبات كهربائية', jour: 'الأحد', heureDebut: '08:00', heureFin: '12:00', duree: 4, salle: 'ورشة الكهرباء', semestre: 'السداسي 1', typeSeance: 'عادية', createdAt: now(), updatedAt: now() });
  db.equipements.push({ id: crypto.randomUUID(), code: 'EQ-001', designation: 'حاسوب مكتبي للورشة (مثال)', specialite: 'إعلام آلي', fournisseur: 'ممول تجريبي', dateReception: '2025-01-15', etat: 'مثبت', lieuInstallation: 'قاعة 12', sectionId: s1.id, notes: 'بيانات تجريبية — احذفها قبل الاستعمال الحقيقي', createdAt: now(), updatedAt: now() });
  db.suivi.push({ id: crypto.randomUUID(), sectionId: s1.id, enseignantId: f1.id, matiere: 'الخوارزميات', semestre: 'السداسي 1', seancesPrevues: 48, seancesRealisees: 42, exercicesPrevus: 20, exercicesRealises: 17, absencesEnseignant: 1, materiel: 'متوفر', notes: '', createdAt: now(), updatedAt: now() });
}

function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', c => { data += c; if (data.length > 20 * 1024 * 1024) { reject(new Error('حجم الطلب كبير جداً')); req.destroy(); } });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(new Error('JSON غير صالح')); } });
    req.on('error', reject);
  });
}
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
function serveStatic(req, res, urlPath) {
  let rel = decodeURIComponent(urlPath === '/' ? '/index.html' : urlPath);
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    // SPA fallback
    const idx = path.join(PUBLIC_DIR, 'index.html');
    res.writeHead(200, { 'Content-Type': MIME['.html'] }); return res.end(fs.readFileSync(idx, 'utf8'));
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  res.end(fs.readFileSync(file));
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/api/health') return sendJson(res, 200, { ok: true, version: '1.0.0' });
    if (url.pathname === '/api/state' && req.method === 'GET') return sendJson(res, 200, db);
    if (url.pathname === '/api/export' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="tasir-takwin-backup.json"' });
      return res.end(JSON.stringify(db, null, 2));
    }
    if (url.pathname === '/api/import' && req.method === 'POST') {
      const body = await readBody(req);
      if (!body || typeof body !== 'object' || !body.settings) return sendJson(res, 400, { error: 'ملف الاستيراد غير صالح: يجب أن يحتوي الإعدادات والمجموعات' });
      const fresh = defaultDb();
      for (const c of COLLECTIONS) fresh[c] = Array.isArray(body[c]) ? body[c] : [];
      fresh.settings = { ...defaultSettings(), ...body.settings };
      db = fresh; saveDb(); return sendJson(res, 200, { ok: true });
    }
    if (url.pathname === '/api/backups' && req.method === 'GET') {
      let items = [];
      try {
        items = fs.readdirSync(BACKUP_DIR).filter(f => BACKUP_RE.test(f)).sort().reverse().map(f => {
          const st = fs.statSync(path.join(BACKUP_DIR, f));
          return { file: f, mtime: st.mtime.toISOString(), size: st.size };
        });
      } catch (e) { items = []; }
      return sendJson(res, 200, { items });
    }
    if (url.pathname === '/api/restore' && req.method === 'POST') {
      const body = await readBody(req);
      const f = body && typeof body.file === 'string' ? body.file : '';
      if (!BACKUP_RE.test(f)) return sendJson(res, 400, { error: 'اسم نسخة احتياطية غير صالح' });
      const p = path.join(BACKUP_DIR, f);
      if (!fs.existsSync(p)) return sendJson(res, 404, { error: 'النسخة الاحتياطية غير موجودة' });
      let data;
      try { data = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return sendJson(res, 400, { error: 'النسخة تالفة: ' + e.message }); }
      if (!data || typeof data !== 'object' || !data.settings) return sendJson(res, 400, { error: 'النسخة لا تحوي إعدادات صالحة' });
      const fresh = defaultDb();
      for (const c of COLLECTIONS) fresh[c] = Array.isArray(data[c]) ? data[c] : [];
      fresh.settings = { ...defaultSettings(), ...data.settings };
      // الحفظ بعد الاستعادة يدوّر الحالة الحالية أولاً ضمن النسخ المدوّرة فلا يضيع شيء
      db = fresh; saveDb();
      return sendJson(res, 200, { ok: true });
    }
    if (url.pathname === '/api/settings' && req.method === 'POST') {
      const body = await readBody(req);
      db.settings = { ...db.settings, ...body.settings };
      saveDb(); return sendJson(res, 200, { ok: true, settings: db.settings });
    }
    if (url.pathname === '/api/demo' && req.method === 'POST') { demoData(); saveDb(); return sendJson(res, 200, { ok: true }); }
    if (url.pathname === '/api/reset' && req.method === 'POST') {
      const body = await readBody(req);
      if (!body.confirm) return sendJson(res, 400, { error: 'يلزم confirm=true' });
      const settings = db.settings; db = defaultDb(); db.settings = settings; saveDb();
      return sendJson(res, 200, { ok: true });
    }
    if (url.pathname === '/api/extract-program' && req.method === 'POST') {
      const body = await readBody(req);
      const out = extractProgram(body.file || {});
      if (out.error) return sendJson(res, 400, { error: out.error });
      return sendJson(res, 200, out);
    }
    if (url.pathname === '/api/specialty-links' && req.method === 'GET') {
      const { file, items } = loadSpecialtyLinks();
      return sendJson(res, 200, { source: file, count: items.length, localLibDir: PROGRAMS_LIB_DIR, localLibExists: fs.existsSync(PROGRAMS_LIB_DIR), items });
    }
    if (url.pathname === '/api/specialty-links/sync' && req.method === 'POST') {
      const { items } = loadSpecialtyLinks();
      if (!items.length) return sendJson(res, 400, { error: 'تعذّر العثور على specialties-links.docx أو تحليله — ضعه في D:\\dordoc\\deliverables أو في مجلد data بالتطبيق' });
      let created = 0, updated = 0;
      const ambiguous = [];
      for (const it of items) {
        // مطابقة بالرمز الدقيق فقط: متغيرات المسار (PE/PEAPP/Q/N2...) تبقى سجلات مستقلة
        const codeN = normCode(it.code);
        const rec = db.specialtyPrograms.find(p => normCode(p.codeSpecialite) === codeN);
        if (rec) {
          let changed = false;
          if (it.driveUrl && rec.driveUrl !== it.driveUrl) { rec.driveUrl = it.driveUrl; changed = true; }
          if (it.archiveUrl && rec.archiveUrl !== it.archiveUrl) { rec.archiveUrl = it.archiveUrl; changed = true; }
          if (!rec.linksSyncedAt) { rec.linksSyncedAt = now(); changed = true; }
          if (changed) { rec.updatedAt = now(); updated++; }
        } else {
          db.specialtyPrograms.push(cleanRecord('specialtyPrograms', {
            specialite: it.name || it.code,
            codeSpecialite: it.code,
            driveUrl: it.driveUrl || '',
            archiveUrl: it.archiveUrl || '',
            notes: 'من قائمة روابط التخصصات specialties-links.docx',
            linksSyncedAt: now()
          }));
          created++;
        }
      }
      saveDb();
      return sendJson(res, 200, { ok: true, total: items.length, created, updated, ambiguous: ambiguous.slice(0, 30) });
    }
    if (url.pathname === '/api/specialty-links/fetch' && req.method === 'POST') {
      const body = await readBody(req);
      const rec = body.id ? db.specialtyPrograms.find(p => p.id === body.id)
        : db.specialtyPrograms.find(p => normCode(p.codeSpecialite) === normCode(body.code));
      if (!rec) return sendJson(res, 404, { error: 'سجل التخصص غير موجود' });
      const code = rec.codeSpecialite || body.code || '';
      const links = loadSpecialtyLinks();
      const link = links.items.find(i => normCode(i.code) === normCode(code))
        || links.items.find(i => baseCode(i.code) === baseCode(code) && baseCode(code));
      const driveUrl = rec.driveUrl || (link && link.driveUrl) || '';
      const archiveUrl = rec.archiveUrl || (link && link.archiveUrl) || '';
      const lf = findLocalProgramFile(code);
      // 1) ملف البرنامج الرسمي من المكتبة المحلية D:\برامج التكوين
      if (lf && !lf.tooLarge) {
        const buf = fs.readFileSync(lf.path);
        const mime = guessMime(lf.name);
        const fileObj = { name: lf.name, mime, data: `data:${mime};base64,${buf.toString('base64')}` };
        const extraction = extractProgram(fileObj);
        return sendJson(res, 200, {
          ok: true, source: 'local', sourceLabel: 'مكتبة البرامج المحلية (D:\\برامج التكوين)',
          fileName: lf.name, fileSize: lf.size,
          file: fileObj.data.length <= 7200000 ? fileObj : null,
          downloadUrl: `/api/specialty-links/local-file?code=${encodeURIComponent(code)}`,
          extraction, driveUrl, archiveUrl
        });
      }
      // 2) ملف البرنامج من Archive.org إن وُجد كملف مستقل (وليس مجلد دروس)
      if (archiveUrl) {
        const ar = await fetchArchiveProgram(archiveUrl, code);
        if (ar.ok) {
          const fileObj = { name: ar.fileName, mime: ar.mime, data: `data:${ar.mime};base64,${ar.buffer.toString('base64')}` };
          const extraction = extractProgram(fileObj);
          return sendJson(res, 200, {
            ok: true, source: 'archive', sourceLabel: 'Archive.org',
            fileName: ar.fileName, fileSize: ar.buffer.length,
            file: fileObj.data.length <= 7200000 ? fileObj : null,
            extraction, driveUrl, archiveUrl
          });
        }
        if (ar.reason === 'no-program-file' || ar.reason === 'too-large' || ar.reason === 'download-network') {
          return sendJson(res, 200, {
            ok: false, reason: ar.reason, candidates: ar.candidates || [],
            message: 'رابط الأرشيف يحتوي على مذكرات ومخططات دروس وليس ملف البرنامج الرسمي غالباً.',
            driveUrl, archiveUrl, localFound: lf ? lf.name : '', localTooLarge: !!(lf && lf.tooLarge)
          });
        }
      }
      // 3) تعذّر الجلب (مجلد Drive أو انقطاع شبكة أو ملف كبير) → رفع يدوي
      return sendJson(res, 200, {
        ok: false,
        reason: lf && lf.tooLarge ? 'local-too-large' : (driveUrl ? 'drive-folder' : 'not-found'),
        message: 'لم يُعثر على ملف البرنامج تلقائياً — افتح رابط المصدر أو ارفع الملف يدوياً.',
        driveUrl, archiveUrl,
        localFound: lf ? lf.name : '', localTooLarge: !!(lf && lf.tooLarge),
        localLibExists: fs.existsSync(PROGRAMS_LIB_DIR)
      });
    }
    if (url.pathname === '/api/specialty-links/local-file' && req.method === 'GET') {
      const code = url.searchParams.get('code') || '';
      const lf = findLocalProgramFile(code);
      if (!lf || lf.tooLarge) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('الملف المحلي غير موجود أو كبير جداً'); }
      res.writeHead(200, {
        'Content-Type': guessMime(lf.name),
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(lf.name)}`
      });
      return fs.createReadStream(lf.path).pipe(res);
    }
    const collMatch = url.pathname.match(/^\/api\/collections\/([a-zA-Z]+)(?:\/([^/]+))?$/);
    if (collMatch) {
      const coll = collMatch[1], id = collMatch[2];
      if (!COLLECTIONS.includes(coll)) return sendJson(res, 404, { error: 'مجموعة غير معروفة' });
      if (req.method === 'GET' && !id) return sendJson(res, 200, db[coll]);
      if (req.method === 'POST' && !id) {
        const body = await readBody(req);
        const rec = cleanRecord(coll, body);
        const err = validateNotes(rec) || validateMemoire(rec) || checkUnique(coll, rec, null) || (coll === 'sections' ? validateTutor(rec, null) : null) || (coll === 'specialtyPrograms' ? validateProgrammeFile(rec) : null) ||
          (REQUIRED[coll] || []).map(f => rec[f] ? null : `الحقل «${f}» إجباري`).find(Boolean);
        if (err) return sendJson(res, 400, { error: err });
        db[coll].push(rec); saveDb();
        if (coll === 'decisions') { applyDecisionSync(rec); saveDb(); }
        return sendJson(res, 201, rec);
      }
      if (req.method === 'PUT' && id) {
        const idx = db[coll].findIndex(x => x.id === id);
        if (idx < 0) return sendJson(res, 404, { error: 'غير موجود' });
        const body = await readBody(req);
        const rec = cleanRecord(coll, { ...db[coll][idx], ...body, id });
        const err = validateNotes(rec) || validateMemoire(rec) || checkUnique(coll, rec, id) || (coll === 'sections' ? validateTutor(rec, id) : null) || (coll === 'specialtyPrograms' ? validateProgrammeFile(rec) : null);
        if (err) return sendJson(res, 400, { error: err });
        db[coll][idx] = rec; saveDb();
        if (coll === 'decisions') { applyDecisionSync(rec); saveDb(); }
        return sendJson(res, 200, rec);
      }
      if (req.method === 'DELETE' && id) {
        const before = db[coll].length;
        db[coll] = db[coll].filter(x => x.id !== id);
        if (db[coll].length === before) return sendJson(res, 404, { error: 'غير موجود' });
        saveDb(); return sendJson(res, 200, { ok: true });
      }
      return sendJson(res, 405, { error: 'Method not allowed' });
    }
    if (url.pathname.startsWith('/api/')) return sendJson(res, 404, { error: 'مسار غير موجود' });
    if (req.method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed' });
    serveStatic(req, res, url.pathname);
  } catch (e) {
    console.error(e);
    sendJson(res, 500, { error: e.message || 'خطأ خادم داخلي' });
  }
});

loadDb();
server.listen(PORT, () => console.log(`برنامج تسيير مصلحة التكوين الحضوري يعمل على http://localhost:${PORT}`));
