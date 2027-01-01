'use strict';
/* واجهة تطبيق تسيير مصلحة التكوين الحضوري — SPA عربية RTL، بيانات محلية عبر API */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CAT = window.CATALOG;
let DB = null;
const viewState = { q: '', filter: '' };
const SEMESTRES = ['السداسي 1', 'السداسي 2', 'السداسي 3', 'السداسي 4', 'السداسي 5'];
const STATUTS_STAG = ['مترشح', 'مسجل', 'موجه', 'في التكوين', 'مؤجل', 'محول', 'مفصول', 'منسحب', 'متخرج'];
const JOURS = CAT.joursSemaine;

function toast(msg, type = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + type; t.textContent = msg;
  $('#toastRoot').appendChild(t);
  setTimeout(() => t.remove(), 4200);
}
async function api(path, opts = {}) {
  const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || ('خطأ ' + res.status));
  return data;
}
async function loadState() { DB = await api('/api/state'); renderBrand(); }
const byId = (coll, id) => (DB[coll] || []).find(x => x.id === id);
const fullName = p => p ? `${p.nom || ''} ${p.prenom || ''}`.trim() : '—';
function sourceLabel(coll, rec) {
  if (!rec) return '—';
  if (coll === 'stagiaires') return `${fullName(rec)} (${rec.numeroInscription || 'بدون رقم'})`;
  if (coll === 'formateurs') return `${fullName(rec)}${rec.specialite ? ' — ' + rec.specialite : ''}`;
  if (coll === 'sections') return `${rec.code} — ${rec.specialite}`;
  if (coll === 'equipements') return `${rec.code || ''} ${rec.designation}`;
  if (coll === 'specialtyPrograms') return `${rec.specialite}${rec.codeSpecialite ? ' (' + rec.codeSpecialite + ')' : ''}`;
  return rec.code || rec.nom || '—';
}
const nameOf = (coll, id) => (id && byId(coll, id)) ? sourceLabel(coll, byId(coll, id)) : '—';
const r2 = v => (v == null || isNaN(v) ? '—' : (Math.round(Number(v) * 100) / 100).toString().replace('.', ','));
function renderBrand() {
  if (!DB || !DB.settings) return;
  $('#brandCentre').textContent = DB.settings.centre || 'مصلحة التكوين الحضوري';
  $('#brandAnnee').textContent = 'السنة التكوينية ' + (DB.settings.annee || '');
}
/* ---------- معالج التخطيط قبل الطباعة + تصدير Word/Excel/PDF ----------
 * أي زر طباعة في التطبيق يمر عبر doPrint() فيفتح معاينة A4 أولاً:
 * تكبير/اتجاه (عمودي-أفقي)/هوامش، ثم: طباعة، حفظ PDF (عبر حوار الطباعة)،
 * تنزيل Word (.doc) أو Excel (.xls) فعليين مولّدين من نفس HTML. */
let currentPrint = null;
const ppState = { zoom: 0.75, landscape: false, margin: 'normal' };
const TABLEISH = /(كشف|محضر لجنة|قائمة|مخطط|جدول|استمارة|مداولات|تعداد|حجم ساعي|نتائج الامتحان|بطاقة نتائج|حضور الامتحان|متابعة تطبيق)/;
function detectPrintKind(title, html) {
  return (TABLEISH.test(title) && /<table/.test(html)) ? 'excel' : 'word';
}
function doPrint(html) {
  const tmp = document.createElement('div'); tmp.innerHTML = html;
  const h2 = tmp.querySelector('h2');
  const title = h2 ? h2.textContent.trim() : 'وثيقة';
  currentPrint = { html, title, kind: detectPrintKind(title, html) };
  openPrintPreview();
}
const PP_CSS = 'body{font-family:Tahoma,Arial,sans-serif;direction:rtl;text-align:right;color:#000}' +
  'table{border-collapse:collapse;width:100%;font-size:13px}td,th{border:1px solid #444;padding:6px 8px;text-align:right;vertical-align:top}' +
  '.ph{border-bottom:2px solid #000000;padding-bottom:8px;margin-bottom:12px}.ph-center{text-align:center;font-size:16pt;line-height:1.5}.ph-center .r1{font-weight:bold}.ph-right{text-align:right;font-size:13pt;line-height:1.5;margin-top:6px}' +
  'h2{text-align:center;font-size:16pt}h3{font-size:13pt}.kv td{width:50%}.sig td{width:50%;text-align:center;height:52px}.note{font-size:10pt;color:#333}';
function transformForExport(html) {
  const docFrag = new DOMParser().parseFromString(html, 'text/html');
  /* الترويسة المكدّسة (وسط ثم يمين) تُترك كما هي: Word/Excel يعرضانها فقرات أصيلة دون الحاجة إلى جدول */
  docFrag.querySelectorAll('.kv').forEach(kv => {
    const t = document.createElement('table'); t.className = 'kv';
    const kids = [...kv.children];
    for (let i = 0; i < kids.length; i += 2) {
      const tr = document.createElement('tr');
      [kids[i], kids[i + 1]].forEach(c => {
        const td = document.createElement('td');
        if (c) td.innerHTML = c.innerHTML;
        tr.appendChild(td);
      });
      t.appendChild(tr);
    }
    kv.replaceWith(t);
  });
  docFrag.querySelectorAll('.sig').forEach(sig => {
    const t = document.createElement('table'); t.className = 'sig';
    const tr = document.createElement('tr');
    [...sig.children].forEach(c => { const td = document.createElement('td'); td.innerHTML = c.innerHTML; tr.appendChild(td); });
    t.appendChild(tr); sig.replaceWith(t);
  });
  return docFrag.body.innerHTML;
}
function exportFilename(ext) {
  const clean = (currentPrint.title || 'وثيقة').replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, '-');
  return clean + '-' + new Date().toISOString().slice(0, 10) + ext;
}
function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function downloadWord() {
  const inner = transformForExport(currentPrint.html);
  const html = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" dir="rtl"><head><meta charset="utf-8">' +
    `<title>${esc(currentPrint.title)}</title><style>@page{margin:1.2cm}${PP_CSS}</style></head><body>${inner}</body></html>`;
  downloadBlob(new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' }), exportFilename('.doc'));
  toast('تم تنزيل مستند Word (.doc)', 'ok');
}
function downloadExcel() {
  const inner = transformForExport(currentPrint.html);
  const html = '<html xmlns:x="urn:schemas-microsoft-com:office:excel" dir="rtl"><head><meta charset="utf-8">' +
    `<title>${esc(currentPrint.title)}</title><style>${PP_CSS} td{mso-number-format:"@"}</style></head><body>${inner}</body></html>`;
  downloadBlob(new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8' }), exportFilename('.xls'));
  toast('تم تنزيل جدول Excel (.xls)', 'ok');
}
function printNow() {
  const pa = $('#printArea');
  pa.innerHTML = currentPrint.html;
  pa.classList.toggle('landscape', ppState.landscape);
  pa.classList.toggle('margin-narrow', ppState.margin === 'narrow');
  pa.setAttribute('aria-hidden', 'false');
  // عنوان نظيف أثناء الطباعة (اسم الوثيقة بدل عنوان التطبيق في ترويسة المتصفح واسم ملف PDF)
  const oldTitle = document.title;
  if (currentPrint.title) document.title = currentPrint.title;
  const restore = () => { document.title = oldTitle; window.removeEventListener('afterprint', restore); };
  window.addEventListener('afterprint', restore);
  setTimeout(() => window.print(), 60);
}
function openPrintPreview() {
  renderPrintPreview();
}
function closePrintPreview() {
  const root = $('#printPreviewRoot'); if (root) root.innerHTML = '';
  const pa = $('#printArea'); pa.innerHTML = ''; pa.classList.remove('landscape', 'margin-narrow'); pa.setAttribute('aria-hidden', 'true');
}
function renderPrintPreview() {
  const root = $('#printPreviewRoot');
  if (!currentPrint) return;
  const rec = k => currentPrint.kind === k ? '<span class="rec-badge">مناسب لهذه الوثيقة</span>' : '';
  const seg = (act, val, label, active) => `<button type="button" class="seg ${active ? 'active' : ''}" data-pp="${act}" data-val="${val}">${label}</button>`;
  root.innerHTML = `<div class="pp-back" role="dialog" aria-modal="true" aria-label="معالج التخطيط قبل الطباعة">
    <div class="pp-head"><h2>معاينة التخطيط قبل الطباعة — ${esc(currentPrint.title)}</h2>
      <button type="button" class="btn btn-sm x" data-pp="close">إغلاق ✕</button></div>
    <div class="pp-tools">
      <div class="grp"><span>التكبير:</span>${seg('zoom', '0.5', '50٪', ppState.zoom === 0.5)}${seg('zoom', '0.75', '75٪', ppState.zoom === 0.75)}${seg('zoom', '1', '100٪', ppState.zoom === 1)}</div>
      <div class="grp"><span>الاتجاه:</span>${seg('orient', 'portrait', 'عمودي A4', !ppState.landscape)}${seg('orient', 'landscape', 'أفقي A4', ppState.landscape)}</div>
      <div class="grp"><span>الهوامش:</span>${seg('margin', 'normal', 'عادية', ppState.margin === 'normal')}${seg('margin', 'narrow', 'ضيقة', ppState.margin === 'narrow')}</div>
      <span class="muted small">راجع التخطيط ثم اطبع أو نزّل بالصيغة المناسبة.</span>
    </div>
    <div class="pp-stage"><div class="pp-sheet ${ppState.landscape ? 'landscape' : ''} ${ppState.margin === 'narrow' ? 'margin-narrow' : ''}" style="zoom:${ppState.zoom}">${currentPrint.html}</div></div>
    <div class="pp-foot">
      <button type="button" class="btn btn-primary" data-pp="print">🖨 طباعة</button>
      <button type="button" class="btn" data-pp="pdf">حفظ بصيغة PDF</button>
      <button type="button" class="btn" data-pp="word">⬇ تنزيل Word (.doc)${rec('word')}</button>
      <button type="button" class="btn" data-pp="excel">⬇ تنزيل Excel (.xls)${rec('excel')}</button>
      <span class="muted small">PDF: اختر «حفظ بصيغة PDF» من حوار الطباعة. Word/Excel: تنزيل فعلي للملف. إن ظهرت معلومات جانبية (تاريخ/وقت/رابط) فألغِ خيار «الرؤوس والتذييلات» في حوار الطباعة.</span>
      <span style="flex:1"></span>
      <button type="button" class="btn btn-ghost" data-pp="close">إلغاء</button>
    </div></div>`;
}
$('#printPreviewRoot').addEventListener('click', e => {
  const btn = e.target.closest('[data-pp]'); if (!btn || !currentPrint) return;
  const act = btn.dataset.pp;
  if (act === 'close') return closePrintPreview();
  if (act === 'zoom') { ppState.zoom = Number(btn.dataset.val); return renderPrintPreview(); }
  if (act === 'orient') { ppState.landscape = btn.dataset.val === 'landscape'; return renderPrintPreview(); }
  if (act === 'margin') { ppState.margin = btn.dataset.val; return renderPrintPreview(); }
  if (act === 'print' || act === 'pdf') return printNow();
  if (act === 'word') return downloadWord();
  if (act === 'excel') return downloadExcel();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && currentPrint && $('#printPreviewRoot').innerHTML) closePrintPreview(); });

/* ---------- حسابات محلية مطابقة للخادم ---------- */
function calcEval(r) {
  if (r.m1 == null || r.m1 === '' || r.m2 == null || r.m2 === '' || r.examen == null || r.examen === '') return { moy: null, finale: null };
  const div = Number(DB.settings.diviseurMoyenne) > 0 ? Number(DB.settings.diviseurMoyenne) : 3;
  const moy = (Number(r.m1) + Number(r.m2) + Number(r.examen)) / div;
  const finale = (r.rattrapage == null || r.rattrapage === '') ? moy : (moy + Number(r.rattrapage) / 2) / 2;
  return { moy, finale };
}
function semestreAvg(stagiaireId, semestre) {
  return window.PrintDocs.semestreAvg(DB, stagiaireId, semestre);
}
function sectionAvg(sectionId, semestre) {
  const st = DB.stagiaires.filter(x => x.sectionId === sectionId);
  const vals = st.map(x => semestreAvg(x.id, semestre)).filter(v => v != null);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}
function decisionSuggeree(avg) {
  if (avg == null) return '—';
  return avg >= (Number(DB.settings.seuilMoyenne) || 10) ? 'ناجح' : 'مستدرك';
}
function dossierRate(s) {
  const a = CAT.checklistStagiaireAdmin.filter(i => s.dossierAdmin && s.dossierAdmin[i]).length;
  const t = CAT.checklistStagiaireTech.filter(i => s.dossierTech && s.dossierTech[i]).length;
  return (a + t) / (CAT.checklistStagiaireAdmin.length + CAT.checklistStagiaireTech.length);
}

/* ---------- تعريف الحقول لكل كيان ---------- */
const F = (k, label, type = 'text', o = {}) => ({ k, label, type, ...o });
const ENT = {
  stagiaires: {
    title: 'المتربصون', icon: '🎓', add: 'متربص جديد', searchKeys: ['nom', 'prenom', 'numeroInscription', 'specialiteSouhaitee'],
    filter: { field: 'statut', label: 'كل الوضعيات', options: STATUTS_STAG },
    fields: [
      F('numeroInscription', 'رقم التسجيل', 'text', { req: 1, ph: 'مثال: 2026-001' }),
      F('nom', 'اللقب', 'text', { req: 1 }), F('prenom', 'الاسم', 'text', { req: 1 }),
      F('sexe', 'الجنس', 'select', { options: ['ذكر', 'أنثى'] }),
      F('dateNaissance', 'تاريخ الازدياد', 'date'), F('lieuNaissance', 'مكان الازدياد', 'text'),
      F('wilaya', 'الولاية'), F('telephone', 'الهاتف', 'tel'),
      F('adresse', 'العنوان الشخصي', 'text', { full: 1 }),
      F('niveauScolaire', 'المستوى الدراسي'), F('dernierEtablissement', 'آخر مؤسسة دراسية'),
      F('specialiteSouhaitee', 'الاختصاص المرغوب فيه'), F('cycle', 'الدورة', 'select', { options: ['سبتمبر', 'فيفري', 'أخرى'] }),
      F('sectionId', 'الفرع (بعد التوجيه)', 'source', { coll: 'sections' }),
      F('statut', 'الوضعية', 'select', { options: STATUTS_STAG }),
      F('handicap', 'من ذوي الإعاقة', 'select', { options: ['لا', 'نعم'] }),
      F('etranger', 'أجنبي', 'select', { options: ['لا', 'نعم'] }),
      F('moyenneOrientation', 'علامة التوجيه', 'number', { step: '0.01', min: 0, max: 20 }),
      F('rangOrientation', 'رتبة التوجيه', 'number', { min: 1 }),
      F('avisMedical', 'رأي الفحص الطبي', 'select', { options: ['', 'لائق', 'غير لائق', 'قيد الفحص'], labels: ['—', 'لائق', 'غير لائق', 'قيد الفحص'] }),
      F('dossierAdmin', 'الملف الإداري (6 وثائق)', 'checklist', { full: 1, items: CAT.checklistStagiaireAdmin }),
      F('dossierTech', 'الملف التقني (6 وثائق)', 'checklist', { full: 1, items: CAT.checklistStagiaireTech })
    ],
    columns: [
      { label: 'رقم التسجيل', fmt: r => esc(r.numeroInscription || '—') },
      { label: 'المتربص', fmt: r => `<strong>${esc(fullName(r))}</strong><br><span class="muted">${esc(r.dateNaissance || '')} ${r.lieuNaissance ? '— ' + esc(r.lieuNaissance) : ''}</span>` },
      { label: 'الاختصاص / الفرع', fmt: r => `${esc(r.specialiteSouhaitee || '')}<br><span class="muted">${esc(nameOf('sections', r.sectionId))}</span>` },
      { label: 'الوضعية', fmt: r => pill(r.statut) },
      { label: 'الملف', fmt: r => `${Math.round(dossierRate(r) * 100)} ٪ مكتمل` },
      { label: 'الهاتف', fmt: r => esc(r.telephone || '—') }
    ],
    prints: [
      { label: 'بطاقة المتربص D-17', fn: r => PrintDocs.ficheStagiaire(DB, r) },
      { label: 'شهادة التسجيل D-06', fn: r => PrintDocs.attestationInscription(DB, r) },
      { label: 'وصل الإيداع D-02', fn: r => PrintDocs.receptisse(DB, r) },
      { label: 'الشهادة المدرسية D-18', fn: r => PrintDocs.certificatScolarite(DB, r) },
      { label: 'كشف النقاط D-49', fn: r => PrintDocs.releveNotes(DB, r) },
      { label: 'كشف المسار D-50', fn: r => PrintDocs.releveParcours(DB, r) },
      { label: 'استدعاء', fn: r => PrintDocs.convocation(DB, r) }
    ]
  },
  formateurs: {
    title: 'المكونون', icon: '👨‍🏫', add: 'مكوّن جديد', searchKeys: ['nom', 'prenom', 'specialite', 'matricule'],
    filter: { field: 'type', label: 'كل الأنواع', options: ['دائم', 'متعاقد'] },
    fields: [
      F('nom', 'اللقب', 'text', { req: 1 }), F('prenom', 'الاسم', 'text', { req: 1 }),
      F('matricule', 'الرقم الوظيفي'), F('specialite', 'الاختصاص', 'text', { req: 1 }),
      F('type', 'النوع', 'select', { options: ['دائم', 'متعاقد'] }),
      F('grade', 'الرتبة / السلك'), F('dateRecrutement', 'تاريخ التعيين / التنصيب', 'date'),
      F('telephone', 'الهاتف', 'tel'), F('email', 'البريد الإلكتروني', 'email'),
      F('chargeCible', 'الحجم الأسبوعي المستهدف (سا)', 'number', { min: 0, step: '0.5', ph: '27 افتراضياً لغير المعيّن' }),
      F('dossier', 'محتوى الملف (الدائم: 12 وثيقة — المتعاقد: 7)', 'checklist', { full: 1, items: CAT.checklistEnsPermanent })
    ],
    columns: [
      { label: 'الأستاذ', fmt: r => `<strong>${esc(fullName(r))}</strong>` },
      { label: 'الاختصاص', fmt: r => esc(r.specialite) },
      { label: 'النوع', fmt: r => pill(r.type) },
      { label: 'وصي على فروع (الحد فرعان)', fmt: r => { const n = DB.sections.filter(s => s.tuteurId === r.id).length; return pill(n + ' فرع', n > 2 ? 'bad' : n === 2 ? 'warn' : ''); } },
      { label: 'يتدخل في فروع', fmt: r => teacherTaughtSectionIds(r).size + ' فرع' },
      { label: 'مواد يدرّسها', fmt: r => { const m = teacherSubjects(r); return m.length ? esc(m.join('، ')) : pill('لا يدرّس مادة بعد', 'bad'); } },
      { label: 'الحجم الأسبوعي', fmt: r => r2(DB.seances.filter(s => s.formateurId === r.id).reduce((a, x) => a + (Number(x.duree) || 0), 0)) + ' سا' },
      { label: 'الزيارات', fmt: r => DB.visites.filter(v => v.formateurId === r.id).length },
      { label: 'الهاتف', fmt: r => esc(r.telephone || '—') }
    ],
    prints: [
      { label: 'بطاقة الأستاذ D-12', fn: r => PrintDocs.ficheFormateur(DB, r) },
      { label: 'جدول فردي D-15', fn: r => PrintDocs.emploiIndividuel(DB, r) },
      { label: 'كشف الحضور السنوي D-41', fn: r => PrintDocs.cardax(DB, r) }
    ]
  },
  sections: {
    title: 'الفروع', icon: '🏫', add: 'فرع جديد', searchKeys: ['code', 'specialite'],
    fields: [
      F('code', 'رمز الفرع', 'text', { req: 1, ph: 'مثال: FR-INF-01' }),
      F('specialite', 'الاختصاص', 'text', { req: 1 }),
      F('programId', 'برنامج التخصص (عند فتح الفرع)', 'source', { coll: 'specialtyPrograms' }),
      F('niveau', 'مستوى التأهيل', 'select', { options: ['المستوى الأول', 'المستوى الثاني', 'المستوى الثالث', 'المستوى الرابع', 'المستوى الخامس'] }),
      F('mode', 'نمط التكوين', 'select', { options: ['إقامي', 'دروس مسائية', 'تمهين', 'تكوين متواصل', 'تكوين تعاقدي', 'عن بُعد', 'أخرى'] }),
      F('tuteurId', 'الأستاذ الوصي', 'source', { coll: 'formateurs' }),
      F('salle', 'القاعة / الورشة'), F('capaciteMax', 'السعة القصوى', 'number', { min: 0 }),
      F('dateDebut', 'بداية التكوين', 'date'), F('dateFin', 'نهاية التكوين', 'date')
    ],
    columns: [
      { label: 'الفرع', fmt: r => `<strong>${esc(r.code)}</strong><br>${esc(r.specialite)}` },
      { label: 'المستوى / النمط', fmt: r => `${esc(r.niveau || '—')}<br><span class="muted">${esc(r.mode || '')}</span>` },
      { label: 'الأستاذ الوصي', fmt: r => esc(nameOf('formateurs', r.tuteurId)) },
      { label: 'برنامج التخصص', fmt: r => { const p = byId('specialtyPrograms', r.programId); return p ? `${esc(p.specialite)}${p.programmeFile ? ` <button class="btn btn-sm" data-program-download="${p.id}" type="button" title="تنزيل ملف البرنامج">⬇</button>` : ''}` : '—'; } },
      { label: 'يُدرَّس من أساتذة', fmt: r => { const ids = sectionTeacherIds(r); return ids.size ? `${ids.size} أستاذ: <span class="small muted">${esc([...ids].slice(0, 3).map(id => nameOf('formateurs', id)).join('، '))}${ids.size > 3 ? '…' : ''}</span>` : '<span class="muted">لا تدريس مسجل</span>'; } },
      { label: 'العدد / السعة', fmt: r => `${DB.stagiaires.filter(x => x.sectionId === r.id).length} / ${r.capaciteMax || '—'}` },
      { label: 'القاعة', fmt: r => esc(r.salle || '—') },
      { label: 'المعدل العام', fmt: r => r2(sectionAvg(r.id, null)) + ' /20' }
    ],
    prints: [
      { label: 'محضر فتح الفرع D-07', fn: r => PrintDocs.ouvertureSection(DB, r) },
      { label: 'حضور الامتحان D-46', fn: r => PrintDocs.presenceExamen(DB, r.id) },
      { label: 'مخطط الفرع D-60', fn: r => PrintDocs.graphiqueSection(DB, r.id, null) }
    ]
  },
  specialtyPrograms: {
    title: 'برامج التخصصات', icon: '📘', add: 'رفع برنامج تخصص', searchKeys: ['specialite', 'codeSpecialite', 'contenu'],
    filter: { field: 'niveau', label: 'كل المستويات', options: ['المستوى الأول', 'المستوى الثاني', 'المستوى الثالث', 'المستوى الرابع', 'المستوى الخامس'] },
    fields: [
      F('specialite', 'اسم التخصص', 'text', { req: 1, full: 1 }),
      F('codeSpecialite', 'رمز التخصص / الاختصاص'),
      F('niveau', 'مستوى التأهيل', 'select', { options: ['المستوى الأول', 'المستوى الثاني', 'المستوى الثالث', 'المستوى الرابع', 'المستوى الخامس'] }),
      F('dureeMois', 'مدة التكوين (أشهر)', 'number', { min: 0 }),
      F('fileUpload', 'ملف البرنامج (PDF / Word / Excel)', 'file', { full: 1, storeKey: 'programmeFile' }),
      F('contenu', 'محتوى البرنامج: المواد ومعاملاتها والحجوم الساعية والتوزيع والتربصات', 'textarea', { full: 1 }),
      F('notes', 'ملاحظات', 'textarea', { full: 1 })
    ],
    columns: [
      { label: 'التخصص', fmt: r => `<strong>${esc(r.specialite)}</strong>${r.codeSpecialite ? `<br><span class="muted">${esc(r.codeSpecialite)}</span>` : ''}` },
      { label: 'المستوى / المدة', fmt: r => `${esc(r.niveau || '—')}<br><span class="muted">${r.dureeMois ? r.dureeMois + ' شهراً' : '—'}</span>` },
      { label: 'الملف المرفق', fmt: r => r.programmeFile ? `${esc(r.programmeFile.name || 'ملف')}<br><span class="muted">${r.programmeFile.size ? Math.round(r.programmeFile.size / 1024) + ' KB' : ''}</span> <button class="btn btn-sm" data-program-download="${r.id}" type="button">تنزيل</button> <button class="btn btn-sm btn-ghost" data-program-view="${r.id}" type="button">عرض</button>` : pill('لا ملف مرفق', 'warn') },
      { label: 'محتوى البرنامج', fmt: r => `<span class="small">${esc((r.contenu || '').slice(0, 100))}</span>` }
    ]
  },
  seances: {
    title: 'الحصص والجدول الزمني', icon: '🕐', add: 'حصة جديدة', searchKeys: ['matiere', 'jour'],
    filter: { field: 'jour', label: 'كل الأيام', options: JOURS },
    fields: [
      F('formateurId', 'الأستاذ', 'source', { coll: 'formateurs' }),
      F('sectionId', 'الفرع', 'source', { coll: 'sections' }),
      F('matiere', 'المادة'), F('jour', 'اليوم', 'select', { options: JOURS }),
      F('heureDebut', 'من الساعة', 'time'), F('heureFin', 'إلى الساعة', 'time'),
      F('duree', 'المدة (ساعات)', 'number', { step: '0.5', min: 0, ph: 'تُحسب تلقائياً من التوقيت إن تُركت فارغة' }),
      F('salle', 'القاعة / الورشة'), F('semestre', 'السداسي', 'select', { options: SEMESTRES }),
      F('typeSeance', 'النوع', 'select', { options: ['عادية', 'إضافية'] })
    ],
    columns: [
      { label: 'اليوم والتوقيت', fmt: r => `${esc(r.jour || '')}<br><span class="muted">${esc(r.heureDebut || '')} ← ${esc(r.heureFin || '')} (${r2(r.duree)} سا)</span>` },
      { label: 'المادة', fmt: r => `<strong>${esc(r.matiere || '')}</strong> ${r.typeSeance === 'إضافية' ? pill('إضافية', 'warn') : ''}` },
      { label: 'الفرع', fmt: r => esc(nameOf('sections', r.sectionId)) },
      { label: 'الأستاذ', fmt: r => esc(nameOf('formateurs', r.formateurId)) },
      { label: 'القاعة', fmt: r => esc(r.salle || '—') }
    ]
  },
  visites: {
    title: 'الزيارات البيداغوجية', icon: '🔍', add: 'زيارة جديدة', searchKeys: ['visiteur', 'appreciation'],
    fields: [
      F('formateurId', 'الأستاذ المزار', 'source', { coll: 'formateurs' }),
      F('sectionId', 'الفرع', 'source', { coll: 'sections' }),
      F('date', 'التاريخ', 'date'), F('type', 'النوع', 'select', { options: ['مخطط لها', 'فجائية', 'بطلب من الأستاذ'] }),
      F('visiteur', 'الزائر', 'text', { ph: 'النائب التقني والبيداغوجي' }),
      F('note', 'النقطة (اختياري /20)', 'number', { min: 0, max: 20, step: '0.25' }),
      F('appreciation', 'التقدير', 'textarea', { full: 1 }),
      F('recommandations', 'التوصيات', 'textarea', { full: 1 })
    ],
    columns: [
      { label: 'التاريخ', fmt: r => esc(r.date || '—') },
      { label: 'الأستاذ', fmt: r => esc(nameOf('formateurs', r.formateurId)) },
      { label: 'النوع', fmt: r => pill(r.type) },
      { label: 'الزائر', fmt: r => esc(r.visiteur || '—') },
      { label: 'النقطة', fmt: r => r.note == null ? '—' : r2(r.note) },
      { label: 'التقدير', fmt: r => `<span class="small">${esc((r.appreciation || '').slice(0, 80))}</span>` }
    ],
    prints: [{ label: 'مذكرة الزيارة D-38', fn: r => PrintDocs.noteVisite(DB, r) }]
  },
  evaluations: {
    title: 'التقييمات (النقاط)', icon: '📝', add: 'نقطة جديدة', searchKeys: ['matiere'],
    filter: { field: 'semestre', label: 'كل السداسيات', options: SEMESTRES },
    fields: [
      F('stagiaireId', 'المتربص', 'source', { coll: 'stagiaires', req: 1 }),
      F('sectionId', 'الفرع', 'source', { coll: 'sections' }),
      F('enseignantId', 'الأستاذ', 'source', { coll: 'formateurs' }),
      F('matiere', 'المادة', 'text', { req: 1 }),
      F('coefficient', 'المعامل', 'number', { min: 0.1, step: '0.5', ph: '1 افتراضياً' }),
      F('semestre', 'السداسي', 'select', { options: SEMESTRES }),
      F('m1', 'مراقبة 1 (/20)', 'number', { min: 0, max: 20, step: '0.25' }),
      F('m2', 'مراقبة 2 (/20)', 'number', { min: 0, max: 20, step: '0.25' }),
      F('examen', 'الامتحان الشامل (/20)', 'number', { min: 0, max: 20, step: '0.25' }),
      F('rattrapage', 'نقطة الاستدراك (/40) — عند الحاجة', 'number', { min: 0, max: 40, step: '0.5' }),
      F('appreciation', 'الملاحظة', 'text', { full: 1 })
    ],
    columns: [
      { label: 'المتربص', fmt: r => `<strong>${esc(nameOf('stagiaires', r.stagiaireId))}</strong><br><span class="muted">${esc(r.semestre || '')}</span>` },
      { label: 'المادة', fmt: r => `${esc(r.matiere)} <span class="muted">(×${r2(r.coefficient || 1)})</span>` },
      { label: 'م1 / م2 / شامل', fmt: r => `${fnum(r.m1)} / ${fnum(r.m2)} / ${fnum(r.examen)}` },
      { label: 'المعدل', fmt: r => r2(r.moyMatiere) },
      { label: 'المعدل النهائي', fmt: r => `<strong>${r2(r.moyFinale)}</strong>${r.rattrapage != null ? `<br><span class="muted">استدراك: ${r2(r.rattrapage)}/40</span>` : ''}` },
      { label: 'مقترح', fmt: r => pill(r.decisionSuggeree || '—', r.decisionSuggeree === 'ناجح' ? 'ok' : 'warn') }
    ],
    prints: [{ label: 'استمارة المادة D-47', fn: r => PrintDocs.formulaireEvaluation(DB, r.matiere, r.sectionId, r.semestre) }]
  },
  memoires: {
    title: 'مذكرات المستوى الخامس', icon: '📚', add: 'مذكرة جديدة', searchKeys: ['sujet'],
    fields: [
      F('stagiaireId', 'المتربص', 'source', { coll: 'stagiaires', req: 1 }),
      F('sujet', 'موضوع المذكرة', 'text', { req: 1, full: 1 }),
      F('dateSoutenance', 'تاريخ المناقشة', 'date'), F('session', 'الدورة'),
      F('encadreur', 'المؤطر'), F('correcteur', 'المصحح / المناقش'),
      F('formeUtilisation', 'شكل: سهولة الاستعمال /1', 'number', { min: 0, max: 1, step: '0.25' }),
      F('formePolice', 'شكل: نوعية الخط /1', 'number', { min: 0, max: 1, step: '0.25' }),
      F('formeTermes', 'شكل: عبارات ومصطلحات /1.5', 'number', { min: 0, max: 1.5, step: '0.25' }),
      F('formeDocs', 'شكل: الوثائق المنجزة /1.5', 'number', { min: 0, max: 1.5, step: '0.25' }),
      F('fondChoix', 'مضمون: اختيار الموضوع /3', 'number', { min: 0, max: 3, step: '0.25' }),
      F('fondClarite', 'مضمون: ملاءمة ووضوح /3', 'number', { min: 0, max: 3, step: '0.25' }),
      F('fondErreurs', 'مضمون: تقديم الأخطاء /3', 'number', { min: 0, max: 3, step: '0.25' }),
      F('fondEnrichissement', 'مضمون: إثراء الاقتراح /3', 'number', { min: 0, max: 3, step: '0.25' }),
      F('fondNormes', 'مضمون: احترام المقاييس /3', 'number', { min: 0, max: 3, step: '0.25' }),
      F('presExpression', 'عرض: التعبير /4', 'number', { min: 0, max: 4, step: '0.5' }),
      F('presSupports', 'عرض: استعمال الدعائم /4', 'number', { min: 0, max: 4, step: '0.5' }),
      F('presTermes', 'عرض: مصطلحات واضحة /4', 'number', { min: 0, max: 4, step: '0.5' }),
      F('presPlan', 'عرض: مخطط عمل ومتابعته /4', 'number', { min: 0, max: 4, step: '0.5' }),
      F('questSituation', 'أسئلة: وضعية العملية /12', 'number', { min: 0, max: 12, step: '0.5' }),
      F('questReponses', 'أسئلة: الإجابة /12', 'number', { min: 0, max: 12, step: '0.5' })
    ],
    columns: [
      { label: 'المتربص', fmt: r => `<strong>${esc(nameOf('stagiaires', r.stagiaireId))}</strong>` },
      { label: 'الموضوع', fmt: r => esc(r.sujet) },
      { label: 'المحتوى /20', fmt: r => r2(r.scoreContenu) },
      { label: 'العرض /40', fmt: r => r2(r.scorePresentation) },
      { label: 'مؤشر توضيحي /20', fmt: r => r2(r.indicateurMemoire20) },
      { label: 'تاريخ المناقشة', fmt: r => esc(r.dateSoutenance || '—') }
    ],
    prints: [{ label: 'بطاقة تقييم المذكرة D-57/58', fn: r => PrintDocs.memoireCard(DB, r) }]
  },
  suivi: {
    title: 'متابعة تطبيق البرنامج', icon: '📊', add: 'بطاقة متابعة جديدة', searchKeys: ['matiere'],
    filter: { field: 'semestre', label: 'كل السداسيات', options: SEMESTRES },
    fields: [
      F('sectionId', 'الفرع', 'source', { coll: 'sections' }),
      F('enseignantId', 'الأستاذ', 'source', { coll: 'formateurs' }),
      F('matiere', 'المادة'), F('semestre', 'السداسي', 'select', { options: SEMESTRES }),
      F('seancesPrevues', 'حصص مبرمجة', 'number', { min: 0 }), F('seancesRealisees', 'حصص منجزة', 'number', { min: 0 }),
      F('exercicesPrevus', 'تمارينات مبرمجة', 'number', { min: 0 }), F('exercicesRealises', 'تمارينات منجزة', 'number', { min: 0 }),
      F('absencesEnseignant', 'غيابات الأستاذ', 'number', { min: 0 }),
      F('materiel', 'توفر المادة الأولية والأجهزة', 'select', { options: ['متوفر', 'ناقص', 'معطل', 'غير متوفر'] }),
      F('notes', 'التصحيح المقترح / ملاحظات', 'textarea', { full: 1 })
    ],
    columns: [
      { label: 'الفرع / المادة', fmt: r => `${esc(nameOf('sections', r.sectionId))}<br><strong>${esc(r.matiere || '')}</strong> <span class="muted">${esc(r.semestre || '')}</span>` },
      { label: 'الحصص', fmt: r => `${fnum(r.seancesRealisees)}/${fnum(r.seancesPrevues)}` },
      { label: 'التمارينات', fmt: r => `${fnum(r.exercicesRealises)}/${fnum(r.exercicesPrevus)}` },
      { label: 'نسبة الإنجاز', fmt: r => { const p = tauxSuivi(r); return pill(p == null ? '—' : r2(p) + ' ٪', p == null ? '' : p >= 90 ? 'ok' : p >= 70 ? 'warn' : 'bad'); } },
      { label: 'التجهيز', fmt: r => pill(r.materiel || '—', r.materiel === 'متوفر' ? 'ok' : 'warn') }
    ],
    prints: [{ label: 'بطاقة المتابعة D-32', fn: () => PrintDocs.suiviPrint(DB) }]
  },
  presences: {
    title: 'سجل الحضور وكشف الحضور السنوي', icon: '✅', add: 'تسجيل حضور', searchKeys: ['motif'],
    filter: { field: 'typePersonne', label: 'كل الأشخاص', options: ['متربص', 'مكوّن'] },
    fields: [
      F('date', 'التاريخ', 'date', { req: 1 }),
      F('typePersonne', 'نوع الشخص', 'select', { options: ['متربص', 'مكوّن'] }),
      F('stagiaireId', 'المتربص', 'source', { coll: 'stagiaires' }),
      F('formateurId', 'المكوّن', 'source', { coll: 'formateurs' }),
      F('present', 'الحالة', 'select', { options: ['حاضر', 'غياب', 'مرض', 'عطلة'], labels: ['حاضر (ح)', 'غياب (غ)', 'مرض (م)', 'عطلة (ع)'] }),
      F('motif', 'سبب الغياب'), F('justifiee', 'مبرر', 'select', { options: ['نعم', 'لا', 'غير معني'] })
    ],
    columns: [
      { label: 'التاريخ', fmt: r => esc(r.date || '—') },
      { label: 'الشخص', fmt: r => esc(r.typePersonne === 'مكوّن' ? nameOf('formateurs', r.formateurId) : nameOf('stagiaires', r.stagiaireId)) },
      { label: 'الحالة', fmt: r => pill(r.present, r.present === 'حاضر' ? 'ok' : r.present === 'عطلة' ? 'warn' : 'bad') },
      { label: 'السبب', fmt: r => esc(r.motif || '—') },
      { label: 'مبرر', fmt: r => esc(r.justifiee || '—') }
    ]
  },
  decisions: {
    title: 'المقررات الإدارية', icon: '⚖️', add: 'مقرر جديد (يقترن بالسجل R-05)', searchKeys: ['reference', 'motif', 'destination'],
    filter: { field: 'type', label: 'كل المقررات', options: CAT.decisionsTypes },
    fields: [
      F('stagiaireId', 'المتربص المعني', 'source', { coll: 'stagiaires', req: 1 }),
      F('type', 'نوع المقرر', 'select', { options: CAT.decisionsTypes, req: 1 }),
      F('date', 'تاريخ المقرر', 'date'), F('reference', 'المرجع / الرقم'),
      F('destination', 'الوجهة (عند التحويل)'), F('autorite', 'الجهة المصدرة'),
      F('motif', 'الموضوع / الأسباب', 'textarea', { full: 1 })
    ],
    columns: [
      { label: 'المتربص', fmt: r => `<strong>${esc(nameOf('stagiaires', r.stagiaireId))}</strong>` },
      { label: 'المقرر', fmt: r => pill(r.type || '—', r.type === 'فصل' ? 'bad' : r.type === 'تأجيل التكوين' ? 'warn' : '') },
      { label: 'التاريخ / المرجع', fmt: r => `${esc(r.date || '—')}<br><span class="muted">${esc(r.reference || '')}</span>` },
      { label: 'الوجهة', fmt: r => esc(r.destination || '—') },
      { label: 'الموضوع', fmt: r => `<span class="small">${esc((r.motif || '').slice(0, 90))}</span>` }
    ],
    prints: [{ label: 'طباعة المقرر D-22..26', fn: r => PrintDocs.decisionPrint(DB, r) }]
  },
  equipements: {
    title: 'التجهيزات التقنية البيداغوجية', icon: '🛠️', add: 'تجهيز جديد', searchKeys: ['designation', 'code', 'specialite'],
    filter: { field: 'etat', label: 'كل الحالات', options: ['جديد', 'مستعمل', 'مثبت', 'غير مثبت', 'معطل'] },
    fields: [
      F('code', 'الرمز', 'text', { ph: 'EQ-...' }), F('designation', 'التعيين', 'text', { req: 1 }),
      F('specialite', 'الاختصاص'), F('fournisseur', 'المموّل'),
      F('dateReception', 'تاريخ الاستلام', 'date'),
      F('etat', 'الحالة', 'select', { options: ['جديد', 'مستعمل', 'مثبت', 'غير مثبت', 'معطل'] }),
      F('lieuInstallation', 'مكان التثبيت'), F('sectionId', 'الفرع المرتبط (اختياري)', 'source', { coll: 'sections' }),
      F('notes', 'ملاحظات', 'textarea', { full: 1 })
    ],
    columns: [
      { label: 'الرمز', fmt: r => `<strong>${esc(r.code || '—')}</strong>` },
      { label: 'التعيين', fmt: r => esc(r.designation) },
      { label: 'الاختصاص / المكان', fmt: r => `${esc(r.specialite || '')}<br><span class="muted">${esc(r.lieuInstallation || '')}</span>` },
      { label: 'الحالة', fmt: r => pill(r.etat || '—', r.etat === 'مثبت' || r.etat === 'جديد' ? 'ok' : r.etat === 'معطل' ? 'bad' : 'warn') },
      { label: 'الاستلام', fmt: r => esc(r.dateReception || '—') }
    ],
    prints: [{ label: 'قائمة التجهيزات D-34', fn: () => PrintDocs.equipementsPrint(DB) }]
  },
  maintenances: {
    title: 'الصيانة الوقائية والعلاجية', icon: '🔧', add: 'عملية صيانة', searchKeys: ['description', 'technicien'],
    fields: [
      F('equipementId', 'التجهيز', 'source', { coll: 'equipements' }),
      F('date', 'التاريخ', 'date'), F('type', 'النوع', 'select', { options: ['وقائية', 'علاجية'] }),
      F('description', 'الوصف', 'textarea', { full: 1 }),
      F('technicien', 'التقني / الجهة'), F('cout', 'التكلفة (دج)', 'number', { min: 0 }),
      F('statut', 'الحالة', 'select', { options: ['مبرمجة', 'قيد الإنجاز', 'منجزة'] })
    ],
    columns: [
      { label: 'التاريخ', fmt: r => esc(r.date || '—') },
      { label: 'التجهيز', fmt: r => esc(nameOf('equipements', r.equipementId)) },
      { label: 'النوع', fmt: r => pill(r.type || '—') },
      { label: 'الوصف', fmt: r => `<span class="small">${esc((r.description || '').slice(0, 90))}</span>` },
      { label: 'الحالة', fmt: r => pill(r.statut || '—', r.statut === 'منجزة' ? 'ok' : 'warn') }
    ],
    prints: [{ label: 'بطاقات الصيانة D-35', fn: () => PrintDocs.maintenancePrint(DB) }]
  },
  registreEntries: {
    title: 'قيود السجلات', icon: '📒', add: 'قيد جديد', searchKeys: ['personne', 'objet', 'reference'],
    fields: [
      F('registreCode', 'السجل', 'select', { options: CAT.registers.map(r => r[0]), labels: CAT.registers.map(r => `${r[0]} — ${r[1]}`) }),
      F('date', 'التاريخ', 'date'), F('reference', 'المرجع'),
      F('personne', 'الشخص المعني (اسم حر)'), F('stagiaireId', 'أو المتربص من القائمة', 'source', { coll: 'stagiaires' }),
      F('objet', 'الموضوع', 'text', { full: 1 }),
      F('decision', 'القرار / الإجراء', 'textarea', { full: 1 }),
      F('signePar', 'الموقّع / الجهة'), F('notes', 'ملاحظات', 'textarea', { full: 1 })
    ],
    columns: [
      { label: 'التاريخ', fmt: r => esc(r.date || '—') },
      { label: 'الشخص', fmt: r => esc(r.personne || nameOf('stagiaires', r.stagiaireId)) },
      { label: 'الموضوع', fmt: r => `<strong>${esc(r.objet || '')}</strong><br><span class="small muted">${esc((r.decision || '').slice(0, 80))}</span>` },
      { label: 'المرجع', fmt: r => esc(r.reference || '—') },
      { label: 'الموقّع', fmt: r => esc(r.signePar || '—') }
    ]
  },
  taches: {
    title: 'برنامج العمل السنوي', icon: '📅', add: 'نشاط جديد', searchKeys: ['axe', 'taches', 'responsable'],
    filter: { field: 'semestre', label: 'كل السداسيين', options: ['السداسي الأول', 'السداسي الثاني'] },
    fields: [
      F('semestre', 'السداسي', 'select', { options: ['السداسي الأول', 'السداسي الثاني'] }),
      F('axe', 'المحور (أحد المحاور الثمانية)'), F('taches', 'الأعمال المبرمجة للتنفيذ', 'textarea', { full: 1 }),
      F('joursAlloues', 'عدد الأيام', 'number', { min: 0 }), F('responsable', 'المكلف بالإنجاز'),
      F('livrable', 'المخرج المنتظر'), F('statut', 'الحالة', 'select', { options: ['لم يبدأ', 'قيد الإنجاز', 'مكتمل', 'مؤجل'] }),
      F('avancement', 'التقدم (٪)', 'number', { min: 0, max: 100 }),
      F('dateDebut', 'من', 'date'), F('dateFin', 'إلى', 'date'),
      F('notes', 'ملاحظات', 'textarea', { full: 1 })
    ],
    columns: [
      { label: 'المحور', fmt: r => `<strong>${esc(r.axe)}</strong><br><span class="small muted">${esc((r.taches || '').slice(0, 100))}</span>` },
      { label: 'الأيام', fmt: r => fnum(r.joursAlloues) },
      { label: 'المكلف', fmt: r => esc(r.responsable || '—') },
      { label: 'التقدم', fmt: r => `${r2(r.avancement || 0)} ٪` },
      { label: 'الحالة', fmt: r => pill(r.statut || '—', r.statut === 'مكتمل' ? 'ok' : r.statut === 'مؤجل' ? 'bad' : r.statut === 'قيد الإنجاز' ? 'warn' : '') }
    ]
  }
};
function fnum(v) { return v == null || v === '' ? '—' : v; }
function tauxSuivi(r) { const p = Number(r.seancesPrevues) || 0; return p ? (Number(r.seancesRealisees) || 0) / p * 100 : null; }
function pill(txt, kind = '') { return `<span class="badge-pill ${kind ? 'pill-' + kind : ''}">${esc(txt)}</span>`; }
/* قواعد الإسناد والتدريس: الوصاية فرعان كحد أقصى؛ التدريس في عدة فروع مسموح؛
 * الفرع قد يدرّسه عدة أساتذة؛ كل أستاذ يدرّس مادة واحدة على الأقل. */
function teacherSubjects(f) {
  return [...new Set([
    ...DB.seances.filter(x => x.formateurId === f.id).map(x => x.matiere),
    ...DB.evaluations.filter(x => x.enseignantId === f.id).map(x => x.matiere)
  ].filter(Boolean))];
}
function teacherTaughtSectionIds(f) {
  return new Set([
    ...DB.seances.filter(x => x.formateurId === f.id).map(x => x.sectionId),
    ...DB.evaluations.filter(x => x.enseignantId === f.id).map(x => x.sectionId)
  ].filter(Boolean));
}
function sectionTeacherIds(sec) {
  return new Set([
    ...DB.seances.filter(x => x.sectionId === sec.id).map(x => x.formateurId),
    ...DB.evaluations.filter(x => x.sectionId === sec.id).map(x => x.enseignantId)
  ].filter(Boolean));
}
function stripTags(s) { const d = document.createElement('div'); d.innerHTML = String(s || ''); return d.textContent.replace(/\s+/g, ' ').trim(); }

/* ---------- نموذج منبثق عام ---------- */
function fieldHTML(f, rec) {
  const v = rec ? rec[f.k] : '';
  const req = f.req ? ' <span class="req">*</span>' : '';
  const attrs = `${f.min != null ? `min="${f.min}"` : ''} ${f.max != null ? `max="${f.max}"` : ''} ${f.step ? `step="${f.step}"` : ''} ${f.ph ? `placeholder="${esc(f.ph)}"` : ''}`;
  let inner = '';
  if (f.type === 'textarea') inner = `<textarea name="${f.k}" ${attrs}>${esc(v ?? '')}</textarea>`;
  else if (f.type === 'select') {
    const opts = f.options.map((o, i) => {
      const val = o; const lab = (f.labels && f.labels[i]) || o;
      return `<option value="${esc(val)}" ${String(v ?? '') === String(val) ? 'selected' : (v == null && i === 0 ? 'selected' : '')}>${val === '' ? esc(lab || '—') : esc(lab)}</option>`;
    }).join('');
    inner = `<select name="${f.k}">${opts}</select>`;
  } else if (f.type === 'source') {
    const opts = [`<option value="">— اختر —</option>`].concat((DB[f.coll] || []).map(x => `<option value="${x.id}" ${String(v || '') === x.id ? 'selected' : ''}>${esc(sourceLabel(f.coll, x))}</option>`)).join('');
    inner = `<select name="${f.k}">${opts}</select>`;
  } else if (f.type === 'checklist') {
    const cur = (rec && rec[f.k]) || {};
    inner = `<div class="checkgrid">${f.items.map(it => `<label><input type="checkbox" name="chk::${f.k}" value="${esc(it)}" ${cur[it] ? 'checked' : ''}> ${esc(it)}</label>`).join('')}</div>`;
  } else if (f.type === 'file') {
    const cur = rec && rec[f.storeKey || f.k];
    inner = `<input type="file" name="${f.k}" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv">` + (cur ? `<div class="muted small" style="margin-top:4px">الملف الحالي: ${esc(cur.name || '')} — اتركه فارغاً للإبقاء عليه، أو اختر ملفاً جديداً للاستبدال</div>` : '');
  } else {
    inner = `<input type="${f.type}" name="${f.k}" value="${esc(v ?? '')}" ${attrs}>`;
  }
  return `<div class="${f.full ? 'full' : ''}"><label class="lab" for="">${esc(f.label)}${req}</label>${inner}</div>`;
}
function openForm(entityKey, rec = null, preset = {}) {
  const ent = ENT[entityKey];
  const base = { ...(rec || {}), ...preset };
  const title = (rec ? 'تعديل: ' : ent.add + ' — ') + ent.title;
  const root = $('#modalRoot');
  root.innerHTML = `<div class="modal-back" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal"><form id="entityForm" novalidate>
      <div class="modal-head"><h2>${esc(title)}</h2><button type="button" class="btn btn-sm x" data-close>إغلاق ✕</button></div>
      <div class="modal-body">
        <div class="form-grid">${ent.fields.map(f => fieldHTML(f, base)).join('')}</div>
        ${entityKey === 'specialtyPrograms' ? `<div id="extractBox" style="margin-top:12px"><button type="button" class="btn" id="extractBtn">🔍 استخراج المعلومات من الملف</button> <span class="muted small">يستخرج اسم التخصص ورمزه ومستواه ومدته والمواد وحجومها وأساتذتها من الملف المرفق (أو المختار الآن)، ويقارن الاسم بالأسماء الرسمية الشائعة. الحقول تبقى قابلة للتحرير قبل الحفظ.</span><div id="extractResult" style="margin-top:8px"></div></div>` : ''}
        <div id="calcPreview" style="margin-top:12px"></div>
        <div class="field-error" id="formError" role="alert"></div>
      </div>
      <div class="modal-foot"><button type="submit" class="btn btn-primary">${rec ? 'حفظ التعديلات' : 'حفظ'}</button><button type="button" class="btn" data-close>إلغاء</button></div>
    </form></div></div>`;
  const form = $('#entityForm');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(form);
    const data = { ...(rec || {}) };
    for (const f of ent.fields) {
      if (f.type === 'checklist') {
        const obj = {};
        $$(`input[name="chk::${f.k}"]:checked`, form).forEach(c => { obj[c.value] = true; });
        data[f.k] = obj;
      } else if (f.type === 'number') {
        const raw = fd.get(f.k); data[f.k] = raw === '' ? null : Number(raw);
      } else if (f.type === 'file') {
        const input = form.querySelector(`input[name="${f.k}"]`);
        const file = input && input.files && input.files[0];
        const key = f.storeKey || f.k;
        if (file) {
          if (file.size > 5 * 1024 * 1024) { $('#formError').textContent = 'حجم ملف البرنامج يتجاوز 5 ميغابايت — اختر ملفاً أصغر'; return; }
          data[key] = await new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve({ name: file.name, size: file.size, mime: file.type || '', data: String(r.result) });
            r.onerror = reject;
            r.readAsDataURL(file);
          });
        } else if (rec && rec[key]) data[key] = rec[key];
        else delete data[key];
      } else data[f.k] = (fd.get(f.k) ?? '').toString().trim();
    }
    // ربط المتربص بالفرع تلقائياً في التقييمات عند غياب الفرع
    if (entityKey === 'evaluations' && !data.sectionId && data.stagiaireId) {
      const st = byId('stagiaires', data.stagiaireId); if (st) data.sectionId = st.sectionId || '';
    }
    try {
      if (rec) await api(`/api/collections/${entityKey}/${rec.id}`, { method: 'PUT', body: JSON.stringify(data) });
      else await api(`/api/collections/${entityKey}`, { method: 'POST', body: JSON.stringify(data) });
      closeModal(); toast(rec ? 'تم حفظ التعديلات' : 'تمت الإضافة بنجاح', 'ok');
      await loadState(); route(false);
    } catch (err) {
      $('#formError').textContent = err.message;
    }
  });
  form.addEventListener('input', e => { if (e.target.name === 'specialite') e.target.dataset.dirty = '1'; if (e.target.name === 'code') e.target.dataset.dirty = '1'; updateCalcPreview(entityKey, form); });
  form.addEventListener('change', e => {
    if (entityKey !== 'sections') return;
    updateCalcPreview(entityKey, form);
    // جلب تلقائي للبرامج الناقصة (لا ملف مرفق ولا محتوى) بمجرد اختيارها
    if (e.target.name === 'programId') {
      const p = form.elements['programId'] ? byId('specialtyPrograms', form.elements['programId'].value) : null;
      if (p && !p.programmeFile && !(p.contenu || '').trim()) {
        setTimeout(() => { const b = form.querySelector('#fetchProgramLink'); if (b && !form.__fetching) b.click(); }, 300);
      }
    }
  });
  if (entityKey === 'sections') form.addEventListener('click', async e => {
    if (e.target.id !== 'extractForSection') return;
    const pid = form.elements['programId'] && form.elements['programId'].value;
    const prog = pid ? byId('specialtyPrograms', pid) : null;
    if (!prog || !prog.programmeFile) { toast('لا ملف مرفق بهذا البرنامج — ارفعه من تبويب برامج التخصصات أولاً', 'err'); return; }
    const box = $('#calcPreview');
    try {
      const res = await api('/api/extract-program', { method: 'POST', body: JSON.stringify({ file: prog.programmeFile }) });
      const baseCode = c => String(c || '').toUpperCase().replace(/\s+/g, '').replace(/(PEAPP|PE|Q|AR)$/, '');
      const codeEl = form.elements['code'];
      if (codeEl && !codeEl.value && !codeEl.dataset.dirty) {
        const cand = baseCode(res.codeFromFilename || res.codeSpecialite || prog.codeSpecialite || '');
        if (cand) codeEl.value = cand;
      }
      const specEl = form.elements['specialite'];
      if (specEl && !specEl.value) specEl.value = prog.specialite || res.specialite || '';
      if (res.niveau) { const nivEl = form.elements['niveau']; if (nivEl) nivEl.value = ['المستوى الأول', 'المستوى الثاني', 'المستوى الثالث', 'المستوى الرابع', 'المستوى الخامس'][res.niveau - 1] || nivEl.value; }
      const duree = res.dureeMois || prog.dureeMois;
      const debutEl = form.elements['dateDebut'], finEl = form.elements['dateFin'];
      if (duree && debutEl && debutEl.value && finEl) {
        const d = new Date(debutEl.value + 'T00:00:00');
        if (!isNaN(d)) { d.setMonth(d.getMonth() + Number(duree)); finEl.value = d.toISOString().slice(0, 10); }
      }
      // حفظ المعلومات الناقصة في سجل البرنامج نفسه عند فراغها
      const patch = {};
      if (!prog.codeSpecialite && (res.codeSpecialite || res.codeFromFilename)) patch.codeSpecialite = res.codeSpecialite || res.codeFromFilename;
      if (!prog.dureeMois && res.dureeMois) patch.dureeMois = res.dureeMois;
      if (!prog.niveau && res.niveau) patch.niveau = ['المستوى الأول', 'المستوى الثاني', 'المستوى الثالث', 'المستوى الرابع', 'المستوى الخامس'][res.niveau - 1];
      if ((!prog.contenu || !prog.contenu.trim()) && res.matieres && res.matieres.length) patch.contenu = contenuFromMatieres(res.matieres);
      if (Object.keys(patch).length) { await api(`/api/collections/specialtyPrograms/${prog.id}`, { method: 'PUT', body: JSON.stringify({ ...prog, ...patch }) }); await loadState(); }
      updateCalcPreview('sections', form);
      const warnTxt = (res.warnings || []).length ? `<br><span class="small">تنبيهات: ${esc(res.warnings.join('؛ '))}</span>` : '';
      const box2 = $('#calcPreview');
      if (box2) box2.innerHTML += `<div class="notice info" style="margin-top:8px">مستخرج من ملف البرنامج: الرمز ${esc(res.codeFromFilename || res.codeSpecialite || '—')} — المستوى ${esc(res.niveau || '—')} — المدة ${esc(res.dureeMois ? res.dureeMois + ' شهراً' : '—')} — المواد ${esc((res.matieres || []).length)}${warnTxt}</div>`;
      toast('تم جلب المعلومات الناقصة من ملف البرنامج', 'ok');
    } catch (err) {
      const box2 = $('#calcPreview');
      if (box2) box2.innerHTML = `<div class="notice danger" style="margin-top:8px">${esc(err.message)}</div>`;
    }
  });
  if (entityKey === 'sections') form.addEventListener('click', async e => {
    if (e.target.id !== 'fetchProgramLink') return;
    const pid = form.elements['programId'] && form.elements['programId'].value;
    const prog = pid ? byId('specialtyPrograms', pid) : null;
    const status = $('#fetchStatus');
    if (!prog) { toast('اختر برنامج التخصص أولاً', 'err'); return; }
    if (form.__fetching) return;
    form.__fetching = true;
    const setStatus = (t, bad) => { if (status) status.innerHTML = bad ? `<span style="color:#b3261e">${esc(t)}</span>` : esc(t); };
    setStatus('جارٍ البحث عن ملف البرنامج…');
    let data;
    try {
      data = await api('/api/specialty-links/fetch', { method: 'POST', body: JSON.stringify({ id: prog.id }) });
    } catch (err) { form.__fetching = false; setStatus('تعذّر الاتصال بالخادم', true); toast(err.message, 'err'); return; }
    const fillFromExtraction = res => {
      const bc = c => String(c || '').toUpperCase().replace(/\s+/g, '').replace(/(PEAPP|PE|Q|AR)$/, '');
      const codeEl = form.elements['code'];
      if (codeEl && !codeEl.value && !codeEl.dataset.dirty) { const cand = bc(res.codeFromFilename || res.codeSpecialite || prog.codeSpecialite || ''); if (cand) codeEl.value = cand; }
      const specEl = form.elements['specialite'];
      if (specEl && !specEl.value) specEl.value = prog.specialite || res.specialite || '';
      if (res.niveau) { const nivEl = form.elements['niveau']; if (nivEl) nivEl.value = ['المستوى الأول', 'المستوى الثاني', 'المستوى الثالث', 'المستوى الرابع', 'المستوى الخامس'][res.niveau - 1] || nivEl.value; }
      const duree = res.dureeMois || prog.dureeMois;
      const dEl = form.elements['dateDebut'], fEl = form.elements['dateFin'];
      if (duree && dEl && dEl.value && fEl) { const d = new Date(dEl.value + 'T00:00:00'); if (!isNaN(d)) { d.setMonth(d.getMonth() + Number(duree)); fEl.value = d.toISOString().slice(0, 10); } }
    };
    if (data.ok) {
      const res = data.extraction || {};
      fillFromExtraction(res);
      const patch = {};
      if (!prog.codeSpecialite && (res.codeSpecialite || res.codeFromFilename)) patch.codeSpecialite = res.codeSpecialite || res.codeFromFilename;
      if (!prog.dureeMois && res.dureeMois) patch.dureeMois = res.dureeMois;
      if (!prog.niveau && res.niveau) patch.niveau = ['المستوى الأول', 'المستوى الثاني', 'المستوى الثالث', 'المستوى الرابع', 'المستوى الخامس'][res.niveau - 1];
      if ((!prog.contenu || !prog.contenu.trim()) && res.matieres && res.matieres.length) patch.contenu = contenuFromMatieres(res.matieres);
      if (data.driveUrl && !prog.driveUrl) patch.driveUrl = data.driveUrl;
      if (data.archiveUrl && !prog.archiveUrl) patch.archiveUrl = data.archiveUrl;
      if (data.file) patch.programmeFile = data.file;
      try { if (Object.keys(patch).length) { await api(`/api/collections/specialtyPrograms/${prog.id}`, { method: 'PUT', body: JSON.stringify({ ...prog, ...patch }) }); await loadState(); } } catch { /* الحفظ اليدوي متاح */ }
      try {
        if (data.file && data.file.data) { const a = document.createElement('a'); a.href = data.file.data; a.download = data.fileName || 'programme'; document.body.appendChild(a); a.click(); a.remove(); }
        else if (data.downloadUrl) { const a = document.createElement('a'); a.href = data.downloadUrl; a.download = data.fileName || ''; document.body.appendChild(a); a.click(); a.remove(); }
      } catch { /* منع التنزيل التلقائي لا يؤثر على الاستخراج */ }
      setStatus(`✅ تم الجلب من ${data.sourceLabel || data.source}: ${data.fileName || ''} — المواد ${(res.matieres || []).length}`);
      const box = $('#calcPreview');
      if (box) box.insertAdjacentHTML('beforeend', `<div class="notice info" style="margin-top:8px">جُلب ملف البرنامج من <strong>${esc(data.sourceLabel || data.source)}</strong> (${esc(data.fileName || '')}) واستُخرجت: الرمز ${esc(res.codeFromFilename || res.codeSpecialite || '—')} — المستوى ${esc(res.niveau || '—')} — المدة ${esc(res.dureeMois ? res.dureeMois + ' شهراً' : '—')} — المواد ${esc((res.matieres || []).length)}.</div>`);
      toast('تم جلب ملف البرنامج واستخراج معلوماته', 'ok');
    } else {
      const box = $('#calcPreview');
      if (box) box.insertAdjacentHTML('beforeend', `<div class="notice warn" style="margin-top:8px" id="manualFetchBox">
          <strong>تعذّر الجلب التلقائي للملف.</strong> ${esc(data.message || '')}
          ${data.localFound ? `<div class="small">ملف محلي مطابق: ${esc(data.localFound)}${data.localTooLarge ? ' (كبير جداً للتخزين داخل التطبيق)' : ''}</div>` : ''}
          <div style="margin:6px 0;display:flex;gap:8px;flex-wrap:wrap">
            ${data.driveUrl ? `<a class="btn btn-sm" href="${esc(data.driveUrl)}" target="_blank" rel="noopener">📁 فتح مجلد Drive</a>` : ''}
            ${data.archiveUrl ? `<a class="btn btn-sm" href="${esc(data.archiveUrl)}" target="_blank" rel="noopener">🏛 فتح صفحة Archive</a>` : ''}
            <button type="button" class="btn btn-sm btn-primary" id="manualProgramUpload">📁 رفع البرنامج يدوياً</button>
          </div>
          <input type="file" id="manualProgramInput" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.csv" style="display:none">
        </div>`);
      setStatus('تعذّر الجلب التلقائي — افتح رابط المصدر أو ارفع الملف يدوياً', true);
      const pick = $('#manualProgramInput'), btnUp = $('#manualProgramUpload');
      if (btnUp && pick) btnUp.addEventListener('click', () => pick.click());
      if (pick) pick.addEventListener('change', async () => {
        const file = pick.files && pick.files[0]; if (!file) return;
        if (file.size > 5 * 1024 * 1024) { toast('حجم الملف يتجاوز 5 ميغابايت', 'err'); return; }
        const fileObj = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res({ name: file.name, size: file.size, mime: file.type || '', data: String(r.result) }); r.onerror = rej; r.readAsDataURL(file); });
        setStatus('جارٍ الاستخراج من الملف المرفوع…');
        try {
          const res = await api('/api/extract-program', { method: 'POST', body: JSON.stringify({ file: fileObj }) });
          fillFromExtraction(res);
          const patch = { programmeFile: fileObj };
          if (!prog.codeSpecialite && (res.codeSpecialite || res.codeFromFilename)) patch.codeSpecialite = res.codeSpecialite || res.codeFromFilename;
          if (!prog.dureeMois && res.dureeMois) patch.dureeMois = res.dureeMois;
          if (!prog.niveau && res.niveau) patch.niveau = ['المستوى الأول', 'المستوى الثاني', 'المستوى الثالث', 'المستوى الرابع', 'المستوى الخامس'][res.niveau - 1];
          if ((!prog.contenu || !prog.contenu.trim()) && res.matieres && res.matieres.length) patch.contenu = contenuFromMatieres(res.matieres);
          await api(`/api/collections/specialtyPrograms/${prog.id}`, { method: 'PUT', body: JSON.stringify({ ...prog, ...patch }) });
          await loadState(); updateCalcPreview('sections', form);
          setStatus('✅ تم الرفع والاستخراج');
          toast('تم رفع البرنامج واستخراج معلوماته', 'ok');
        } catch (err) { setStatus('', false); toast(err.message, 'err'); }
      });
      setTimeout(() => { try { pick && pick.click(); } catch { /* المتصفح قد يمنع الفتح التلقائي */ } }, 200);
    }
    form.__fetching = false;
  });
  updateCalcPreview(entityKey, form);
  const exBtn = $('#extractBtn');
  if (exBtn) exBtn.addEventListener('click', async () => {
    const resultBox = $('#extractResult');
    const input = form.querySelector('input[name="fileUpload"]');
    let fileObj = null;
    if (input && input.files && input.files[0]) {
      const file = input.files[0];
      if (file.size > 5 * 1024 * 1024) { resultBox.innerHTML = '<div class="notice danger">حجم الملف يتجاوز 5 ميغابايت</div>'; return; }
      fileObj = await new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve({ name: file.name, size: file.size, mime: file.type || '', data: String(r.result) }); r.onerror = reject; r.readAsDataURL(file); });
    } else if (rec && rec.programmeFile) fileObj = rec.programmeFile;
    else { resultBox.innerHTML = '<div class="notice danger">ارفع ملف البرنامج أولاً: اختر ملفاً في حقل «ملف البرنامج» أعلاه ثم اضغط استخراج المعلومات.</div>'; return; }
    resultBox.innerHTML = '<p class="muted">جارٍ استخراج المعلومات من الملف…</p>';
    try {
      const res = await api('/api/extract-program', { method: 'POST', body: JSON.stringify({ file: fileObj }) });
      const setVal = (k, v) => { const el = form.elements[k]; if (el && v !== null && v !== undefined && v !== '') el.value = v; };
      if (res.specialite) setVal('specialite', res.specialite);
      if (res.codeSpecialite) setVal('codeSpecialite', res.codeSpecialite);
      if (res.dureeMois) setVal('dureeMois', res.dureeMois);
      if (res.niveau) { const labels = ['المستوى الأول', 'المستوى الثاني', 'المستوى الثالث', 'المستوى الرابع', 'المستوى الخامس']; const sel = form.elements['niveau']; if (sel && labels[res.niveau - 1]) sel.value = labels[res.niveau - 1]; }
      if (res.matieres && res.matieres.length) {
        const cont = form.elements['contenu']; if (cont) cont.value = contenuFromMatieres(res.matieres);
      }
      const warnHtml = (res.warnings || []).map(w => `<li>${esc(w)}</li>`).join('');
      const matHtml = res.matieres && res.matieres.length ? `<div class="table-wrap" style="margin-top:8px"><table><thead><tr><th>المادة</th><th>الترجمة العربية</th><th>الحجم الساعي</th><th>المعامل</th><th>الأستاذ</th></tr></thead><tbody>${res.matieres.map(m => `<tr><td>${esc(m.matiere)}</td><td>${esc(m.nomArabe || '')}</td><td>${m.heures != null ? m.heures : '—'}</td><td>${m.coefficient != null ? m.coefficient : '—'}</td><td>${esc(m.enseignant || '—')}</td></tr>`).join('')}</tbody></table></div>` : '';
      const offHtml = res.official ? `<div class="notice info" style="margin-top:8px">الاسم الرسمي الأقرب في قائمة الأسماء الرسمية الشائعة: <strong>${esc(res.official.nameAr)}</strong> <span class="muted">(${esc(res.official.nameFr)} — تطابق ${Math.round(res.official.score * 100)}٪)</span> <button type="button" class="btn btn-sm btn-primary" id="acceptOfficial">اعتماد الاسم الرسمي</button></div>` : '<p class="muted small" style="margin-top:8px">لم يُعثر على اسم رسمي قريب في القائمة المدمجة — راجع الاسم يدوياً.</p>';
      resultBox.innerHTML = `<div class="notice info">تم الاستخراج: التخصص «${esc(res.specialite || '—')}» — الرمز: ${esc(res.codeSpecialite || '—')} — المستوى: ${res.niveau || '—'} — المدة: ${res.dureeMois ? res.dureeMois + ' شهراً' : '—'} — المواد المستخرجة: ${(res.matieres || []).length}</div>${offHtml}${matHtml}${warnHtml ? `<div class="notice" style="margin-top:8px"><strong>تنبيهات الاستخراج:</strong><ul style="margin:4px 0;padding-inline-start:20px">${warnHtml}</ul></div>` : ''}`;
      const acc = $('#acceptOfficial');
      if (acc) acc.addEventListener('click', () => { const s = form.elements['specialite']; if (s && res.official) { s.value = res.official.nameAr; s.dataset.dirty = '1'; } toast('اعتُمد الاسم الرسمي في حقل التخصص', 'ok'); });
    } catch (err) {
      resultBox.innerHTML = `<div class="notice danger">${esc(err.message)}</div>`;
    }
  });
  const first = $('input,select,textarea', form); if (first) first.focus();
}
function closeModal() { $('#modalRoot').innerHTML = ''; }
document.addEventListener('click', async e => {
  const btn = e.target.closest && e.target.closest('#syncLinksBtn');
  if (!btn) return;
  const oldHtml = btn.innerHTML;
  btn.disabled = true; btn.textContent = '…جارٍ المزامنة';
  try {
    const r = await api('/api/specialty-links/sync', { method: 'POST' });
    toast(`روابط التخصصات (${r.total}): جديد ${r.created} — محدّث ${r.updated}`, 'ok');
    await loadState(); route(false);
  } catch (err) {
    toast(err.message || 'فشلت المزامنة', 'err');
    btn.disabled = false; btn.innerHTML = oldHtml;
  }
});
function contenuFromMatieres(matieres) {
  return (matieres || []).map(m => {
    let s = m.matiere;
    if (m.nomArabe && m.nomArabe !== m.matiere) s += ` (${m.nomArabe})`;
    if (m.heures != null) s += ` — الحجم الساعي: ${m.heures} سا`;
    if (m.coefficient != null) s += ` — المعامل: ${m.coefficient}`;
    if (m.enseignant) s += ` — الأستاذ: ${m.enseignant}`;
    return s;
  }).join('\n');
}
function updateCalcPreview(entityKey, form) {
  const box = $('#calcPreview'); if (!box) return;
  const val = k => { const el = form.elements[k]; return el ? el.value : ''; };
  if (entityKey === 'evaluations') {
    const { moy, finale } = calcEval({ m1: val('m1'), m2: val('m2'), examen: val('examen'), rattrapage: val('rattrapage') });
    box.innerHTML = (moy != null) ? `<div class="notice info" style="margin:0">المعدل = <strong>${r2(moy)} /20</strong>${finale !== moy ? ` — النهائي بعد الاستدراك: <strong>${r2(finale)} /20</strong>` : ''} (القاسم ${esc(DB.settings.diviseurMoyenne)})</div>` : '';
  } else if (entityKey === 'memoires') {
    const sum = keys => keys.reduce((a, k) => a + (Number(val(k)) || 0), 0);
    const forme = sum(['formeUtilisation', 'formePolice', 'formeTermes', 'formeDocs']);
    const fond = sum(['fondChoix', 'fondClarite', 'fondErreurs', 'fondEnrichissement', 'fondNormes']);
    const pres = sum(['presExpression', 'presSupports', 'presTermes', 'presPlan']);
    const quest = sum(['questSituation', 'questReponses']);
    box.innerHTML = `<div class="notice info" style="margin:0">المحتوى: <strong>${r2(forme + fond)} /20</strong> (شكل ${r2(forme)}/5 + مضمون ${r2(fond)}/15) — العرض والمناقشة: <strong>${r2(pres + quest)} /40</strong> (عرض ${r2(pres)}/16 + أسئلة ${r2(quest)}/24)</div>`;
  } else if (entityKey === 'sections') {
    const pid = val('programId');
    const prog = pid ? byId('specialtyPrograms', pid) : null;
    const specEl = form.elements['specialite'];
    if (prog && prog.specialite && specEl && !specEl.dataset.dirty) specEl.value = prog.specialite;
    if (prog && prog.niveau) { const nivEl = form.elements['niveau']; if (nivEl) nivEl.value = prog.niveau; }
    const debutEl = form.elements['dateDebut'], finEl = form.elements['dateFin'];
    if (prog && prog.dureeMois && debutEl && debutEl.value && finEl) {
      const d = new Date(debutEl.value + 'T00:00:00');
      if (!isNaN(d)) { d.setMonth(d.getMonth() + Number(prog.dureeMois)); finEl.value = d.toISOString().slice(0, 10); }
      if (specEl && !specEl.dataset.dirty && prog.specialite) specEl.value = prog.specialite;
    }
    const modulesCount = prog && prog.contenu ? prog.contenu.split('\n').filter(Boolean).length : 0;
    box.innerHTML = prog ? `<div class="notice info" style="margin:0">سيرتبط الفرع ببرنامج تخصص: <strong>${esc(prog.specialite)}</strong>${prog.codeSpecialite ? ` (الرمز: ${esc(prog.codeSpecialite)})` : ''}${prog.niveau ? ` — ${esc(prog.niveau)}` : ''}${prog.dureeMois ? ` — المدة: ${esc(prog.dureeMois)} أشهر` : ''}${modulesCount ? ` — ${modulesCount} مادة/وحدة في محتوى البرنامج` : ''}${prog.programmeFile ? ` — الملف المرفق: ${esc(prog.programmeFile.name || '')} <button type="button" class="btn btn-sm btn-primary" id="extractForSection">🔍 استخراج المعلومات الناقصة من ملف البرنامج</button>` : '<br><span class="small">لا ملف مرفق بهذا البرنامج بعد: ارفع ملفه من تبويب «برامج التخصصات» ثم عد هنا لاستخراج المعلومات الناقصة (الرمز من اسم الملف، المستوى، المدة، الوحدات) تلقائياً أو أكملها يدوياً.</span>'}
        <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button type="button" class="btn btn-sm btn-primary" id="fetchProgramLink">🌐 جلب ملف البرنامج من المكتبة/الروابط</button>
          ${prog.driveUrl ? `<a class="btn btn-sm" href="${esc(prog.driveUrl)}" target="_blank" rel="noopener">📁 مجلد Drive</a>` : ''}
          ${prog.archiveUrl ? `<a class="btn btn-sm" href="${esc(prog.archiveUrl)}" target="_blank" rel="noopener">🏛 Archive</a>` : ''}
          <span class="small" id="fetchStatus"></span>
        </div>
      </div>` : '';
  } else if (entityKey === 'seances') {
    const d = val('duree');
    box.innerHTML = d && Number(d) > 0 ? `<div class="notice info" style="margin:0">المدة: <strong>${r2(d)} ساعة</strong> — تُحفظ أيضاً في الحجم الساعي الأسبوعي للأستاذ.</div>` : '';
  } else box.innerHTML = '';
}

/* ---------- عرض جدول عام ---------- */
function filteredRecords(entityKey, extraFilter) {
  const ent = ENT[entityKey];
  let list = [...(DB[entityKey] || [])];
  if (extraFilter) list = list.filter(extraFilter);
  const q = (viewState.q || '').trim().toLowerCase();
  if (q) list = list.filter(r => (ent.searchKeys || []).some(k => String(r[k] || '').toLowerCase().includes(q)) || String(nameOf('stagiaires', r.stagiaireId) || '').toLowerCase().includes(q));
  if (ent.filter && viewState.filter) list = list.filter(r => String(r[ent.filter.field] || '') === viewState.filter);
  return list;
}
function entityHTML(entityKey, opts = {}) {
  const ent = ENT[entityKey];
  const list = filteredRecords(entityKey, opts.filterFn);
  const prints = (ent.prints || []).map(p => `<button class="btn btn-sm" data-print-all="${entityKey}" data-print-idx="${(ent.prints || []).indexOf(p)}" type="button">${esc(p.label)}</button>`).join('');
  return `<div class="card">
    <div class="toolbar" role="search">
      <input type="search" id="entSearch" placeholder="بحث سريع…" value="${esc(viewState.q)}" aria-label="بحث">
      ${ent.filter ? `<select id="entFilter" aria-label="تصفية"><option value="">${esc(ent.filter.label)}</option>${ent.filter.options.map(o => `<option value="${esc(o)}" ${viewState.filter === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>` : ''}
      <span class="muted">${list.length} سجل</span>
      <span class="spacer"></span>
      ${prints}
      ${entityKey === 'specialtyPrograms' ? '<button class="btn btn-sm" id="syncLinksBtn" type="button" title="قراءة ملف specialties-links.docx ومزامنة الرموز وروابط Drive/Archive">🔗 مزامنة روابط التخصصات</button>' : ''}
      <button class="btn btn-sm" data-export="${entityKey}" type="button">تصدير CSV</button>
      <button class="btn btn-primary" data-add="${entityKey}" type="button">${esc(ent.add)}</button>
    </div>
    <div class="table-wrap"><table>
      <thead><tr>${ent.columns.map(c => `<th>${esc(c.label)}</th>`).join('')}<th>إجراءات</th></tr></thead>
      <tbody>${list.length ? list.map(r => `<tr>${ent.columns.map(c => `<td>${c.fmt(r)}</td>`).join('')}
        <td class="actions">
          ${(ent.prints || []).map((p, i) => `<button class="btn btn-sm btn-ghost" data-print-one="${entityKey}" data-print-idx="${i}" data-id="${r.id}" type="button" title="${esc(p.label)}">🖨</button>`).join('')}
          ${opts.noEdit ? '' : `<button class="btn btn-sm" data-edit="${entityKey}" data-id="${r.id}" type="button">تعديل</button>`}
          ${opts.noDelete ? '' : `<button class="btn btn-sm btn-danger" data-del="${entityKey}" data-id="${r.id}" type="button">حذف</button>`}
        </td></tr>`).join('') : `<tr><td colspan="${ent.columns.length + 1}"><div class="empty">لا توجد سجلات مطابقة. أضف أول سجل من الزر أعلاه.</div></td></tr>`}
      </tbody></table></div>
    ${opts.footer || ''}
  </div>`;
}
function bindEntity(container, entityKey) {
  const s = $('#entSearch', container);
  if (s) s.addEventListener('input', e => { viewState.q = e.target.value; const pos = e.target.selectionStart; route(false, true); const ns = $('#entSearch'); if (ns) { ns.focus(); ns.setSelectionRange(pos, pos); } });
  const fl = $('#entFilter', container);
  if (fl) fl.addEventListener('change', e => { viewState.filter = e.target.value; route(false); });
}
function exportCSV(entityKey) {
  const ent = ENT[entityKey];
  const rows = DB[entityKey] || [];
  const head = ent.columns.map(c => c.label);
  const lines = [head, ...rows.map(r => ent.columns.map(c => stripTags(c.fmt(r))))]
    .map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','));
  const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = entityKey + '.csv'; a.click();
  URL.revokeObjectURL(a.href);
}

/* ---------- الصفحات ---------- */
function pageHead(title, sub) { return `<div style="margin-bottom:16px"><h2 style="margin:0 0 4px;font-size:23px">${esc(title)}</h2>${sub ? `<p class="muted" style="margin:0">${esc(sub)}</p>` : ''}</div>`; }

function dashboardHTML() {
  const st = DB.stagiaires, fm = DB.formateurs, sec = DB.sections;
  const dels = DB.deliberations;
  const tauxReussite = dels.length ? dels.filter(d => d.decision === 'ناجح').length / dels.length * 100 : null;
  const abandon = st.filter(x => ['منسحب', 'مفصول'].includes(x.statut)).length;
  const tauxAbandon = st.length ? abandon / st.length * 100 : null;
  const integres = st.filter(x => x.sectionId).length;
  const tauxIntegra = st.length ? integres / st.length * 100 : null;
  const visCover = fm.length ? new Set(DB.visites.map(v => v.formateurId)).size / fm.length * 100 : null;
  const suivPrev = DB.suivi.reduce((a, x) => a + (Number(x.seancesPrevues) || 0), 0);
  const suivReal = DB.suivi.reduce((a, x) => a + (Number(x.seancesRealisees) || 0), 0);
  const tauxProg = suivPrev ? suivReal / suivPrev * 100 : null;
  const pres = DB.presences;
  const tauxPres = pres.length ? pres.filter(p => p.present === 'حاضر').length / pres.length * 100 : null;
  const tachesDone = DB.taches.reduce((a, t) => a + (Number(t.joursAlloues) || 0) * (Number(t.avancement) || 0) / 100, 0);
  const tachesTotal = DB.taches.reduce((a, t) => a + (Number(t.joursAlloues) || 0), 0);
  const kpi = (label, val, sub, cls = '') => `<div class="card kpi ${cls}"><div class="label">${label}</div><div class="value">${val}</div><div class="sub">${sub}</div></div>`;
  const alertes = [];
  fm.forEach(f => {
    const tut = DB.sections.filter(s => s.tuteurId === f.id).length;
    if (tut > 2) alertes.push(['#/sections', `الأستاذ ${fullName(f)} وصي على ${tut} فروع (الحد الأقصى فرعان)`, 'bad']);
    if (teacherSubjects(f).length === 0) alertes.push(['#/formateurs', `الأستاذ ${fullName(f)} لا يدرّس أي مادة بعد (كل أستاذ يدرّس مادة واحدة على الأقل)`, 'warn']);
  });
  fm.filter(f => !DB.visites.some(v => v.formateurId === f.id)).forEach(f => alertes.push(['#/visites', `لا توجد زيارة بيداغوجية مسجلة لـ ${fullName(f)}`, 'warn']));
  st.filter(x => x.statut === 'في التكوين' && !x.sectionId).forEach(x => alertes.push(['#/stagiaires', `${fullName(x)} في التكوين دون فرع موجّه`, 'bad']));
  DB.equipements.filter(e => e.etat === 'معطل').forEach(e => alertes.push(['#/equipements-tabs', `تجهيز معطل: ${e.designation}`, 'bad']));
  const bars = sec.map(s => {
    const avg = sectionAvg(s.id, null);
    return { label: `${s.code} — ${s.specialite}`, val: avg, pctOf20: avg == null ? 0 : avg / 20 * 100, cls: avg == null ? 'warn' : avg >= 10 ? '' : 'bad' };
  });
  return pageHead('لوحة القيادة', `مؤشرات مصلحة التكوين الحضوري — ${DB.settings.annee} (الأهداف من الخطة 3.5: نجاح ≥ 85٪، تسرب ≤ 10٪، إدماج ≥ 90٪، إنجاز برامج ≥ 90٪، زيارات 100٪)`) +
    (DB.stagiaires.length === 0 && DB.formateurs.length === 0 ? `<div class="notice info">ابدأ بتحميل <strong>البيانات التجريبية</strong> من الشريط العلوي لاكتشاف التطبيق، أو أضف المكونين والفروع والمتربصين من القوائم الجانبية. البرنامج السنوي (215 يوماً) مهيأ مسبقاً.</div>` : '') +
    `<div class="grid g4">
      ${kpi('المتربصون المسجلون', st.length, `${integres} مدمج في الفروع`)}
      ${kpi('المكونون', fm.length, `${fm.filter(f => f.type === 'دائم').length} دائم — ${fm.filter(f => f.type === 'متعاقد').length} متعاقد`)}
      ${kpi('الفروع المفتوحة', sec.length, 'بمحاضر فتح فرع D-07')}
      ${kpi('أيام البرنامج المنجزة', `${Math.round(tachesDone)} / ${tachesTotal}`, 'من أصل 215 يوماً سنوياً (120 + 95)')}
      ${kpi('نسبة النجاح', tauxReussite == null ? '—' : r2(tauxReussite) + ' ٪', dels.length ? `${dels.filter(d => d.decision === 'ناجح').length} ناجح من ${dels.length} قرار مداولة` : 'تُحسب بعد تسجيل المداولات', tauxReussite != null && tauxReussite >= 85 ? 'ok' : '')}
      ${kpi('نسبة التسرب', tauxAbandon == null ? '—' : r2(tauxAbandon) + ' ٪', `${abandon} منسحب/مفصول`, tauxAbandon != null && tauxAbandon > 10 ? 'bad' : 'ok')}
      ${kpi('نسبة الإدماج', tauxIntegra == null ? '—' : r2(tauxIntegra) + ' ٪', `${integres} موجّه في فرع`)}
      ${kpi('تغطية الزيارات البيداغوجية', visCover == null ? '—' : r2(visCover) + ' ٪', 'الهدف: 100٪ أستاذ/سداسي', visCover === 100 ? 'ok' : 'warn')}
      ${kpi('إنجاز البرامج المبرمجة', tauxProg == null ? '—' : r2(tauxProg) + ' ٪', suivPrev ? `${suivReal} من ${suivPrev} حصة` : 'من بطاقات متابعة البرنامج D-32', tauxProg != null && tauxProg >= 90 ? 'ok' : 'warn')}
      ${kpi('نسبة الحضور المسجلة', tauxPres == null ? '—' : r2(tauxPres) + ' ٪', pres.length ? `${pres.length} تسجيل حضور` : 'سجّل الحضور من صفحة سجل الحضور', tauxPres != null && tauxPres >= 90 ? 'ok' : 'warn')}
      ${kpi('التجهيزات', DB.equipements.length, `${DB.equipements.filter(e => e.etat === 'معطل').length} معطل حالياً`, DB.equipements.some(e => e.etat === 'معطل') ? 'bad' : 'ok')}
      ${kpi('المذكرات المسجلة (مستوى 5)', DB.memoires.length, 'بطاقتا تقييم D-57 وD-58')}
    </div>
    <div class="grid g2">
      <div class="card"><h3>المعدل العام للفروع (/20)</h3>
        ${bars.length ? bars.map(b => `<div class="bar-row"><span>${esc(b.label)}</span><div class="bar-track"><div class="bar-fill ${b.cls}" style="width:${b.pctOf20}%"></div></div><strong>${b.val == null ? '—' : r2(b.val)}</strong></div>`).join('') : '<p class="muted">لا فروع بعد.</p>'}
        <p class="muted small">معدل الفرع = مجموع معدلات المتربصين ÷ عدد المتربصين (مخطط تقييم الفرع D-60).</p>
      </div>
      <div class="card"><h3>تنبيهات تحتاج معالجة (${alertes.length})</h3>
        ${alertes.length ? alertes.slice(0, 12).map(a => `<p style="margin:7px 0">${pill(a[2] === 'bad' ? 'عاجل' : 'متابعة', a[2])} <a href="${a[0]}">${esc(a[1])}</a></p>`).join('') : '<p class="muted">لا تنبيهات مسجلة. واصل مسك السجلات والزيارات والمداولات في آجالها.</p>'}
        <p style="margin-top:14px"><button class="btn" data-print-doc="indicateurs" type="button">🖨 طباعة مخطط المؤشرات D-08</button>
        <a class="btn btn-ghost" href="#/documents">كل النماذج D-01…D-63</a></p>
      </div>
    </div>`;
}

function orientationHTML() {
  const cand = DB.stagiaires.filter(x => ['مترشح', 'مسجل', 'موجه'].includes(x.statut))
    .sort((a, b) => (Number(a.rangOrientation) || 9999) - (Number(b.rangOrientation) || 9999) || (Number(b.moyenneOrientation) || 0) - (Number(a.moyenneOrientation) || 0));
  const secOpts = DB.sections.map(s => `<option value="${s.id}">${esc(s.code)} — ${esc(s.specialite)} (${DB.stagiaires.filter(x => x.sectionId === s.id).length}/${s.capaciteMax || '؟'})</option>`).join('');
  return pageHead('التسجيل والتوجيه', 'دورة سبتمبر/فيفري: بطاقة التسجيل والرغبات ← وصل الإيداع ← الفحص الطبي ← محضر لجنة التوجيه ← شهادة التسجيل ← محضر فتح الفرع (D-01…D-08). وجّه المترشح باختيار الفرع ثم «توجيه».') +
    `<div class="notice">حقوق التسجيل الحالية في الإعدادات: <strong>${esc(DB.settings.droitsInscription)} دج</strong> — ${esc(DB.settings.droitsNote)} <a href="#/settings">تحديث من الإعدادات</a></div>
    <div class="card"><div class="toolbar"><strong>المترشحون بانتظار التوجيه (${cand.length})</strong><span class="spacer"></span>
      <button class="btn" data-print-doc="pvOrientation" type="button">🖨 محضر لجنة التوجيه D-05</button>
      <button class="btn" data-print-doc="effectifs" type="button">🖨 مخطط التعداد D-16</button></div>
    <div class="table-wrap"><table><thead><tr><th>الرتبة</th><th>المترشح</th><th>الاختصاص المرغوب</th><th>العلامة</th><th>الفحص الطبي</th><th>توجيه إلى فرع</th><th>إجراءات</th></tr></thead>
    <tbody>${cand.length ? cand.map((s, i) => `<tr><td>${s.rangOrientation || i + 1}</td>
      <td><strong>${esc(fullName(s))}</strong><br><span class="muted">${esc(s.numeroInscription)} — ${esc(s.cycle || '')}</span></td>
      <td>${esc(s.specialiteSouhaitee || '—')}</td><td>${fnum(s.moyenneOrientation)}</td><td>${esc(s.avisMedical || '—')}</td>
      <td><select class="assign-sec" data-id="${s.id}" aria-label="اختر الفرع"><option value="">— اختر الفرع —</option>${secOpts}</select></td>
      <td class="actions"><button class="btn btn-sm btn-primary" data-assign="${s.id}" type="button">توجيه</button>
      <button class="btn btn-sm" data-print-stag="convocation" data-id="${s.id}" type="button" title="استدعاء">🖨 استدعاء</button></td></tr>`).join('')
      : `<tr><td colspan="7"><div class="empty">لا مترشحين في وضعية «مترشح/مسجل/موجه». سجّلهم من صفحة المتربصين بوضعية «مترشح».</div></td></tr>`}
    </tbody></table></div></div>
    <div class="card"><h3>قائمة تحقق التسجيل والتوجيه (كل دورة)</h3>
      <ol style="margin:6px 0;padding-inline-start:22px">
      <li>فتح سجل التسجيلات وتسجيل كل مترشح برقم تسجيل فريد (من صفحة المتربصين).</li>
      <li>استلام ملف التسجيل كاملاً + تسليم وصل الإيداع (طباعة D-02 من بطاقة المتربص).</li>
      <li>برمجة الفحص الطبي واستدعاء المترشحين (D-03/D-04).</li>
      <li>عقد لجنة التوجيه وتحرير المحضر (رتبة/علامة/ملاحظات) — طباعة D-05 أعلاه.</li>
      <li>إصدار شهادات التسجيل (D-06) وفتح الفروع: محضر فتح فرع + قائمة المدمجين (D-07).</li>
      <li>مسك مخططات الإدماج والتسرب شهرياً (مؤشرات لوحة القيادة).</li></ol></div>`;
}

function programmeHTML() {
  const sem = (name) => DB.taches.filter(t => t.semestre === name);
  const sum = (arr, f) => arr.reduce((a, t) => a + (Number(t[f]) || 0), 0);
  const s1 = sem('السداسي الأول'), s2 = sem('السداسي الثاني');
  const card = (name, arr, cible) => {
    const jours = sum(arr, 'joursAlloues');
    const fait = arr.reduce((a, t) => a + (Number(t.joursAlloues) || 0) * (Number(t.avancement) || 0) / 100, 0);
    return `<div class="card"><h3>${name}: ${Math.round(fait)} من ${jours} يوم (المستهدف ${cible})</h3>
    <progress value="${jours ? fait / jours * 100 : 0}" max="100" aria-label="تقدم ${name}"></progress>
    ${arr.map(t => `<div class="bar-row"><span>${esc(t.axe)}</span><div class="bar-track"><div class="bar-fill ${Number(t.avancement) >= 100 ? '' : 'warn'}" style="width:${Number(t.avancement) || 0}%"></div></div><strong>${r2(t.avancement || 0)} ٪</strong></div>`).join('') || '<p class="muted">لا أنشطة.</p>'}</div>`;
  };
  return pageHead('البرنامج السنوي — 215 يوماً', 'السداسي الأول 120 يوماً (01/09 – 28/02) + السداسي الثاني 95 يوماً (01/03 – 20/07)، على 8 محاور. عدّل الأيام والتقدم والحالة من الجدول. يُعتمد البرنامج بقرار مدير المركز بالتشاور مع النائب التقني.') +
    `<div class="grid g2">${card('السداسي الأول', s1, 120)}${card('السداسي الثاني', s2, 95)}</div>` +
    entityHTML('taches');
}

function emploiHTML() {
  const totalSec = DB.seances.length;
  const charges = DB.formateurs.map(f => {
    const ss = DB.seances.filter(x => x.formateurId === f.id);
    const t = ss.reduce((a, x) => a + (Number(x.duree) || 0), 0);
    const cible = Number(f.chargeCible) || Number(DB.settings.chargeHebdoFormateur) || 27;
    return { f, t, cible, ss: ss.length };
  });
  let timetable = '';
  for (const j of JOURS) {
    const ss = DB.seances.filter(x => x.jour === j).sort((a, b) => String(a.heureDebut).localeCompare(String(b.heureDebut)));
    if (!ss.length) continue;
    timetable += `<div class="schedule-day"><h4>${esc(j)} (${ss.length} حصة)</h4><div class="table-wrap"><table><thead><tr><th>من ← إلى</th><th>المادة</th><th>الفرع</th><th>الأستاذ</th><th>القاعة</th></tr></thead><tbody>${ss.map(x => `<tr><td>${esc(x.heureDebut || '')} ← ${esc(x.heureFin || '')} <span class="muted">(${r2(x.duree)} سا)</span></td><td>${esc(x.matiere || '')}</td><td>${esc(nameOf('sections', x.sectionId))}</td><td>${esc(nameOf('formateurs', x.formateurId))}</td><td>${esc(x.salle || '')}</td></tr>`).join('')}</tbody></table></div></div>`;
  }
  return pageHead('الجدول الزمني والحجم الساعي', `الحجم المرجعي للمتربص: TP = ${esc(DB.settings.chargeTP)} سا/أسبوع، TA = ${esc(DB.settings.chargeTA)} سا/أسبوع. حجم الأستاذ المستهدف: ${esc(DB.settings.chargeHebdoFormateur)} سا/أسبوع. الحصص المبرمجة: ${totalSec}.`) +
    `<div class="grid g2">
      <div class="card"><h3>الحجم الساعي الأسبوعي للمكوّنين</h3>
        ${charges.map(c => `<div class="bar-row"><span>${esc(fullName(c.f))}</span><div class="bar-track"><div class="bar-fill ${c.t >= c.cible ? '' : c.t >= c.cible * 0.7 ? 'warn' : 'bad'}" style="width:${Math.min(100, c.cible ? c.t / c.cible * 100 : 0)}%"></div></div><strong>${r2(c.t)}/${r2(c.cible)} سا</strong></div>`).join('') || '<p class="muted">أضف مكونين أولاً.</p>'}
        <p class="muted small">حصص «إضافية» تُحسب ضمن الساعات الإضافية (D-40) وتُسجل في السجل R-04.</p></div>
      <div class="card"><h3>التوزيع الأسبوعي حسب اليوم</h3>
        ${JOURS.map(j => { const n = DB.seances.filter(x => x.jour === j).length; const mx = Math.max(1, ...JOURS.map(y => DB.seances.filter(x => x.jour === y).length)); return `<div class="bar-row"><span>${j}</span><div class="bar-track"><div class="bar-fill" style="width:${n / mx * 100}%"></div></div><strong>${n} حصة</strong></div>`; }).join('')}
        <p style="margin-top:12px"><button class="btn" data-print-doc="emploiGeneral" type="button">🖨 طباعة الجدول العام D-29/D-31</button>
        <button class="btn" data-print-doc="volumeHoraire" type="button">🖨 مخطط الحجم الساعي D-14</button></p></div>
    </div>
    <div class="card"><h2>الجدول الأسبوعي</h2>${timetable || '<p class="muted">لا حصص مبرمجة بعد. أضف الحصص من الجدول أدناه.</p>'}</div>` +
    entityHTML('seances');
}

let delibState = { sectionId: '', semestre: 'السداسي 1' };
function deliberationHTML() {
  const secId = delibState.sectionId || (DB.sections[0] && DB.sections[0].id) || '';
  const sem = delibState.semestre;
  const stagiaires = DB.stagiaires.filter(x => x.sectionId === secId);
  const rows = stagiaires.map(s => {
    const avg = semestreAvg(s.id, sem);
    const del = DB.deliberations.find(d => d.stagiaireId === s.id && d.sectionId === secId && d.semestre === sem);
    return { s, avg, del, sugg: decisionSuggeree(avg) };
  });
  const counts = { 'ناجح': 0, 'مستدرك': 0, 'راسب': 0, 'مفصول': 0 };
  rows.forEach(r => { const d = r.del ? r.del.decision : r.sugg; if (counts[d] != null) counts[d]++; });
  return pageHead('المداولات والنتائج', 'يُبنى المعدل الفصلي مرجحاً بمعاملات المواد من التقييمات المسجلة. راجع القرار المقترح ثم اختر قرار اللجنة واضغط «حفظ قرارات المداولة» لتوليد/تحديث قرارات هذا السداسي. تُطبع المحاضر D-51…D-59 وكشوف النقاط D-49 من هنا ومن بطاقات المتربصين.') +
    `<div class="card"><div class="toolbar">
      <label class="lab" style="margin:0">الفرع <select id="delibSection">${DB.sections.map(s => `<option value="${s.id}" ${s.id === secId ? 'selected' : ''}>${esc(s.code)} — ${esc(s.specialite)}</option>`).join('') || '<option value="">لا فروع</option>'}</select></label>
      <label class="lab" style="margin:0">السداسي <select id="delibSem">${SEMESTRES.map(x => `<option ${x === sem ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <span class="muted">المعدل العام للفرع: <strong>${r2(sectionAvg(secId, sem))} /20</strong> — ناجح ${counts['ناجح']} — مستدرك ${counts['مستدرك']} — راسب ${counts['راسب']} — مفصول ${counts['مفصول']}</span>
      <span class="spacer"></span>
      <button class="btn" data-print-doc="pvDelib" type="button">🖨 محضر المداولة</button>
      <button class="btn btn-primary" id="saveDelib" type="button">حفظ قرارات المداولة</button>
    </div>
    <div class="notice" style="margin-top:4px">تنبيه حسابي: قاسم معدل المادة الحالي = <strong>${esc(DB.settings.diviseurMoyenne)}</strong> (استمارة D-45). ملاحظة D-59 في الدليل تذكر ÷4 — غيّر القاسم من <a href="#/settings">الإعدادات</a> إن اعتمدت المديرية صيغة أخرى. نقطة الاستدراك تُدخل على /40 في صفحة التقييمات.</div>
    <div class="table-wrap"><table><thead><tr><th>رقم التسجيل</th><th>المتربص</th><th>مواد مقيّمة</th><th>المعدل الفصلي (/20)</th><th>القرار المقترح</th><th>قرار اللجنة</th><th>كشف النقاط</th></tr></thead>
    <tbody>${rows.length ? rows.map(r => `<tr>
      <td>${esc(r.s.numeroInscription)}</td>
      <td><strong>${esc(fullName(r.s))}</strong></td>
      <td>${DB.evaluations.filter(e => e.stagiaireId === r.s.id && e.semestre === sem).length}</td>
      <td><strong>${r2(r.avg)}</strong></td>
      <td>${pill(r.sugg, r.sugg === 'ناجح' ? 'ok' : 'warn')}</td>
      <td><select class="delib-dec" data-stag="${r.s.id}" aria-label="قرار اللجنة">
        ${['', 'ناجح', 'مستدرك', 'راسب', 'مفصول'].map(o => `<option value="${o}" ${String(r.del ? r.del.decision : r.sugg === '—' ? '' : r.sugg) === o ? 'selected' : ''}>${o || '— بلا قرار —'}</option>`).join('')}</select></td>
      <td><button class="btn btn-sm" data-print-stag="releve" data-id="${r.s.id}" type="button">🖨 D-49</button>
      <button class="btn btn-sm" data-print-stag="certificat" data-id="${r.s.id}" data-sem="${esc(sem)}" type="button">شهادة نجاح</button></td></tr>`).join('')
      : `<tr><td colspan="7"><div class="empty">لا متربصين في هذا الفرع بعد. وجّه المترشحين من صفحة «التسجيل والتوجيه».</div></td></tr>`}
    </tbody></table></div></div>
    <div class="grid g2">
      <div class="card"><h3>الاستدراك (D-52/D-53)</h3><p class="muted">المتربصون الحاصلون على نقطة استدراك مسجلة:</p>
        <button class="btn" data-print-doc="pvRattrapage" type="button">🖨 طباعة نتائج الاستدراك</button>
        <p class="small muted" style="margin-top:10px">${esc(DB.settings.rattrapageNote)}</p></div>
      <div class="card"><h3>المستوى الخامس والمذكرة</h3><p class="muted">تُقيَّم المذكرة ببطاقتين: محتوى /20 وعرض ومناقشة /40، من صفحة «مذكرات المستوى الخامس».</p>
        <button class="btn" data-print-doc="memoiresPrint" type="button">🖨 نتائج مذكرات السداسي الأخير D-56</button>
        <button class="btn" data-print-doc="controleContinu" type="button">🖨 المراقبة المستمرة D-55</button></div>
    </div>`;
}

let equipTab = 'equipements';
function equipementsHTML() {
  return pageHead('التجهيزات والصيانة', 'قائمة التجهيزات التقنية البيداغوجية D-34، بطاقة الصيانة الوقائية والعلاجية D-35، قوائم الصيانة الوقائية للمقرات D-62، وشهادة المطابقة D-37.') +
    `<div class="tabs" role="tablist">
      <button class="${equipTab === 'equipements' ? 'active' : ''}" data-equip-tab="equipements" type="button">التجهيزات D-34</button>
      <button class="${equipTab === 'maintenances' ? 'active' : ''}" data-equip-tab="maintenances" type="button">الصيانة D-35/D-62</button>
      <span style="flex:1"></span>
      <button class="btn" data-print-doc="certificatConformite" type="button">🖨 شهادة المطابقة D-37</button>
    </div>` + entityHTML(equipTab);
}

let selRegister = 'R-05';
function registresHTML() {
  const list = CAT.registers;
  const cur = list.find(r => r[0] === selRegister) || list[0];
  return pageHead('السجلات الأربعة عشر', 'كل سجل برقمه الموحد R-01…R-14 (الملحق ب). اختر السجل ثم أضف القيود. المقررات الإدارية تُسجل أيضاً من صفحة «المقررات الإدارية» وتزامن وضعية المتربص تلقائياً، بينما تبقى هذه القيود أرشيفاً حراً للسجل.') +
    `<div class="grid g2">
      <div class="card"><h3>اختر السجل</h3>
        ${list.map(r => `<button class="btn btn-sm" style="margin:3px;${r[0] === selRegister ? 'background:var(--ink2);color:#fff' : ''}" data-register="${r[0]}" type="button" title="${esc(r[2])}">${r[0]} — ${esc(r[1])} (${DB.registreEntries.filter(e => e.registreCode === r[0]).length})</button>`).join('')}
      </div>
      <div class="card"><h3>${esc(cur[0])} — ${esc(cur[1])}</h3><p class="muted">${esc(cur[2])}</p>
        <p class="small">ملفات مرتبطة: ملف المكوّن الدائم (12 وثيقة)، المتعاقد (7)، ملف الفرع (8: محضر بداية التربص، استمارات التنقيط، محاضر المداولات، الجدول العام، الدفتر اليومي)، ملف المتربص إداري (6) + تقني (6) + واجهة. تُتابَع الاكتمالات من بطاقات المتربص والمكوّن.</p></div>
    </div>` + entityHTML('registreEntries', { filterFn: r => r.registreCode === selRegister, footer: `<p class="muted small" style="margin-top:10px">زر الإضافة التالي يفتح النموذج بهذا السجل مسبقاً (${esc(selRegister)}).</p>` });
}

/* ---------- صفحة الوثائق: تدفّق «المستهدف أولاً» ----------
 * ① يُختار المستهدف: فرع / مكوّن / متربص / تخصص.
 * ② يُختار سجله من القائمة (يوفّر بيانات التعبئة الآلية عند الطباعة).
 * ③ ثم تظهر فقط الوثائق والنماذج المرتبطة بذلك المستهدف، مرتّبة:
 *    أولاً: المرتبطة بالهدف مباشرة (تُعبأ آلياً) — ثانياً: باقي وثائق الهدف —
 *    ثالثاً: الوثائق المشتركة والعامة. */
const DOC_TARGETS = {
  section: { icon: '📋', label: 'فرع', label2: 'الفرع', coll: 'sections', aud: 'section', ph: 'اختر الفرع…' },
  formateur: { icon: '👨‍🏫', label: 'مكوّن', label2: 'المكوّن', coll: 'formateurs', aud: 'formateur', ph: 'اختر الأستاذ/المكوّن…' },
  stagiaire: { icon: '🎓', label: 'متربص', label2: 'المتربص', coll: 'stagiaires', aud: 'stagiaire', ph: 'اختر المتربص…' },
  specialty: { icon: '📘', label: 'تخصص', label2: 'التخصص', coll: 'specialtyPrograms', aud: '', ph: 'اختر التخصص/البرنامج…' }
};
/* وثائق البرنامج/المواد (البرنامج الشكلي، متابعة التطبيق، استمارات المواد…)
 * تُعرض مع مستهدف «تخصص» بجانب الوثائق المشتركة */
const PROG_RE = /برنامج|مادة|مواد|تقييم/;
let docState = { target: '', id: '', q: '', group: '', semestre: 'السداسي 1',
  stagiaireId: '', formateurId: '', sectionId: '', specialtyId: '' };
/* الوثائق المرئية: لا شيء قبل اختيار نوع المستهدف؛ بعده وثائق نوعه + المشتركة
 * (وللتخصص: وثائق البرنامج/المواد + المشتركة). */
function docAudVisible(f) {
  if (!DOC_TARGETS[docState.target]) return false;
  const a = f.aud || 'general';
  if (docState.target === 'specialty') return a === 'general' || PROG_RE.test(f.title);
  return a === DOC_TARGETS[docState.target].aud || a === 'general';
}
/* درجة الترتيب داخل الصفحة: 0 مرتبطة بالهدف · 1 باقي وثائق الهدف · 2 مشتركة */
function docRank(f) {
  const a = f.aud || 'general';
  if (docState.target === 'specialty') return PROG_RE.test(f.title) ? (f.linked ? 0 : 1) : 2;
  if (a !== DOC_TARGETS[docState.target].aud) return 2;
  return f.linked ? 0 : 1;
}
/* عدد الوثائق التي ستظهر عند اختيار كل نوع مستهدف (لأزرار الخطوة ①) */
function targetCount(key) {
  return CAT.forms.filter(f => {
    const a = f.aud || 'general';
    return key === 'specialty' ? (a === 'general' || PROG_RE.test(f.title)) : (a === DOC_TARGETS[key].aud || a === 'general');
  }).length;
}
function documentsHTML() {
  const t = DOC_TARGETS[docState.target];
  const groups = [...new Set(CAT.forms.map(f => f.group))];
  const forms = CAT.forms.filter(f => docAudVisible(f) && (!docState.group || f.group === docState.group) && (!docState.q || (f.code + ' ' + f.title).toLowerCase().includes(docState.q.toLowerCase())));
  const opt = (coll, ph) => `<option value="">${esc(ph)}</option>` + (DB[coll] || []).map(x => `<option value="${x.id}">${esc(sourceLabel(coll, x))}</option>`).join('');
  const targetChip = (key, d) => `<button class="chip ${docState.target === key ? 'active' : ''}" data-doc-target="${key}" type="button">${d.icon} ${d.label} (${targetCount(key)})</button>`;
  /* الخطوة ① — نوع المستهدف ثم سجله */
  const step1 = `<div class="card">
    <h3 style="margin-bottom:10px">① اختر المستهدف</h3>
    <div class="tabs" role="tablist" aria-label="نوع المستهدف: فرع أو مكوّن أو متربص أو تخصص">
      ${Object.entries(DOC_TARGETS).map(([k, d]) => targetChip(k, d)).join('')}
    </div>
    ${t ? `<div class="toolbar" style="margin:12px 0 0">
      <label class="lab" style="margin:0">${t.icon} ${t.label} <select id="docTarget">${opt(t.coll, t.ph)}</select></label>
      <span class="muted small">اختر سجلاً محدّداً ليُستعمل في التعبئة الآلية للوثائق عند الطباعة.</span>
    </div>` : `<p class="muted" style="margin-top:10px">يتم اختيار المستهدف أولاً: <strong>فرع · مكوّن · متربص · تخصص</strong> — ثم تظهر فقط الوثائق والنماذج المرتبطة به.</p>`}
  </div>`;
  if (!t) {
    return pageHead('الوثائق والنماذج D-01…D-63', `تدفّق «المستهدف أولاً»: اختر (فرع / مكوّن / متربص / تخصص) ← ثم الوثيقة أو النموذج المرتبط به، مرتّبة: المرتبطة بالهدف أولاً، ثم وثائق الهدف، ثم المشتركة. كتالوج 67 نموذجاً (D-01…D-63 + P-01…P-04). ترقيم موحد من الملحق (أ) — ملاحظة انحراف الملحق (د) في README.`) + step1;
  }
  /* الخطوة ② — بطاقة سجل المستهدف المختار (مصدر البيانات للتعبئة الآلية) */
  const rec = docState.id ? byId(t.coll, docState.id) : null;
  const rows = [];
  const kv = (k, v) => { if (v) rows.push(`<span class="small"><span class="muted">${esc(k)}:</span> <strong>${v}</strong></span>`); };
  if (rec) {
    if (docState.target === 'section') {
      kv('الرمز', esc(rec.code || ''));
      kv('الاختصاص', esc(rec.specialite || ''));
      kv('السعة القصوى', rec.capaciteMax ? esc(String(rec.capaciteMax)) : '');
      kv('عدد المتربصين', String(DB.stagiaires.filter(x => x.sectionId === rec.id).length));
    } else if (docState.target === 'stagiaire') {
      kv('رقم التسجيل', esc(rec.numeroInscription || ''));
      kv('الاسم واللقب', esc(fullName(rec)));
      kv('الوضعية', esc(rec.statut || ''));
      kv('الفرع', esc(nameOf('sections', rec.sectionId)));
    } else if (docState.target === 'formateur') {
      kv('الاسم واللقب', esc(fullName(rec)));
      kv('التخصص', esc(rec.specialite || ''));
      kv('عدد الحصص المسجّلة', String(DB.seances.filter(x => x.formateurId === rec.id).length));
    } else {
      kv('رمز التخصص', esc(rec.codeSpecialite || ''));
      kv('المستوى', esc(rec.niveau || ''));
      kv('المدة', rec.dureeMois ? rec.dureeMois + ' شهراً' : '');
      kv('الفروع المطابقة', String(DB.sections.filter(s => (s.specialite || '').trim() === (rec.specialite || '').trim()).length));
    }
  }
  const step2 = rec ? `<div class="card">
    <h3 style="margin-bottom:10px">② المستهدف: ${t.icon} ${esc(t.label)}</h3>
    <div class="notice info">${t.icon} <strong>${esc(sourceLabel(t.coll, rec))}</strong> — الوثائق أدناه مرتبطة بهذا الهدف، وبياناته تُستعمل في تعبئتها آلياً.</div>
    ${rows.length ? `<div class="toolbar" style="margin-bottom:0">${rows.join('')}</div>` : ''}
    ${docState.target === 'specialty' && rec.programmeFile ? `<div class="toolbar" style="margin:10px 0 0"><button class="btn btn-sm" data-program-download="${rec.id}" type="button">⬇ تنزيل ملف البرنامج</button> <button class="btn btn-sm btn-ghost" data-program-view="${rec.id}" type="button">عرض الملف</button></div>` : ''}
  </div>` : `<div class="card"><div class="notice">الخطوة ②: اختر ${t.icon} <strong>${esc(t.label)}</strong> من القائمة أعلاه — السجل المحدّد يوفّر البيانات اللازمة للطباعة المعبأة.</div></div>`;
  const demo = typeof PrintDocs.isDemo === 'function' && PrintDocs.isDemo(DB);
  const cardHTML = f => {
    const hasDemo = demo && !f.linked && typeof PrintDocs.hasDemo === 'function' && PrintDocs.hasDemo(f.code);
    const metaTail = f.linked ? ' · يمكن تعبئته آلياً' : hasDemo ? ' · مثال تجريبي معبأ متاح' : ' · نموذج فارغ للملء اليدوي';
    const emptyBtn = demo
      ? `<button class="btn btn-sm" data-doc-empty="${esc(f.code)}" type="button">نموذج فارغ</button>`
      : `<button class="btn btn-sm" data-doc-blank="${esc(f.code)}" type="button">نموذج فارغ</button>`;
    return `<div class="doc-card" data-aud="${esc(f.aud)}">
      <span class="code">${esc(f.code)} — الفصل ${f.ch}</span>
      <span class="ttl">${esc(f.title)}</span>
      <span class="meta">${esc(CAT.audLabels[f.aud] || '')} · ${esc(f.group)}${esc(metaTail)}${hasDemo ? ' <span class="pill ok">مثال تجريبي</span>' : ''}</span>
      <div class="row">
        ${f.linked ? `<button class="btn btn-sm btn-primary" data-doc-print="${esc(f.code)}" type="button">طباعة معبأ</button>` : ''}
        ${hasDemo ? `<button class="btn btn-sm btn-primary" data-doc-blank="${esc(f.code)}" type="button">مثال تجريبي معبأ</button>` : ''}
        ${emptyBtn}
      </div></div>`;
  };
  /* الخطوة ③ — ترتيب العناصر: المرتبطة بالهدف أولاً، ثم وثائق الهدف، ثم المشتركة */
  const rankTitles = docState.target === 'specialty'
    ? ['📎 وثائق البرنامج المرتبطة (تعبئة آلية)', `📝 وثائق البرنامج والمواد${demo ? ' (أمثلة تجريبية معبأة)' : ''}`, '🏫 وثائق مشتركة وعامة']
    : [`📎 وثائق ${t.label2} المرتبطة (تعبئة آلية)`, `📝 باقي وثائق ${t.label2}${demo ? ' (أمثلة تجريبية معبأة)' : ' (نماذج فارغة)'}`, '🏫 وثائق مشتركة وعامة'];
  const sectionsHTML = [0, 1, 2].map(r => {
    const list = forms.filter(f => docRank(f) === r);
    if (!list.length) return '';
    return `<div class="card"><h3 style="margin-bottom:12px">${esc(rankTitles[r])} <span class="muted">(${list.length} نموذجاً)</span></h3><div class="doc-grid">${list.map(cardHTML).join('')}</div></div>`;
  }).join('');
  const step3 = `<div class="card">
    <h3 style="margin-bottom:10px">③ الوثائق المرتبطة بالهدف</h3>
    <div class="toolbar">
      <input type="search" id="docSearch" placeholder="بحث برقم النموذج أو الاسم…" value="${esc(docState.q)}" aria-label="بحث في النماذج">
      <label class="lab" style="margin:0">السداسي <select id="docSem">${SEMESTRES.map(s => `<option ${s === docState.semestre ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <span class="muted small">الترتيب: المرتبطة بالهدف ← باقي وثائق الهدف ← المشتركة (وداخل كل مجموعة ترتيب الأقسام D-01…D-63).</span>
    </div>
    <div class="tabs" style="margin-bottom:4px"><button class="chip ${!docState.group ? 'active' : ''}" data-doc-group="" type="button">كل المجموعات</button>
    ${groups.map(g => `<button class="chip ${docState.group === g ? 'active' : ''}" data-doc-group="${esc(g)}" type="button">${esc(g)}</button>`).join('')}</div></div>`;
  const demoNotice = demo
    ? `<div class="notice info">🧪 <strong>وضع البيانات التجريبية مفعّل:</strong> الوثائق المرتبطة تُطبع بأمثلة من السجلات التجريبية (الموسومة demo)، والنماذج غير المرتبطة تُطبع بمثال تجريبي معبأ <strong>للتدليل على المعنى فقط</strong>. استعمل زر «نموذج فارغ» للحصول على النموذج الرسمي الفارغ.</div>`
    : '';
  return pageHead('الوثائق والنماذج D-01…D-63', `تدفّق «المستهدف أولاً»: اختر (فرع / مكوّن / متربص / تخصص) ← ثم الوثيقة أو النموذج المرتبط به، مرتّبة: المرتبطة بالهدف أولاً، ثم وثائق الهدف، ثم المشتركة. كتالوج 67 نموذجاً (D-01…D-63 + P-01…P-04). ترقيم موحد من الملحق (أ) — ملاحظة انحراف الملحق (د) في README.`) +
    step1 + demoNotice + step2 + step3 +
    (sectionsHTML || '<div class="card"><p class="muted">لا نماذج مطابقة مع البحث/المجموعة الحاليين — جرّب مسح البحث أو «كل المجموعات».</p></div>');
}
/* سياق التعبئة الآلية: السجل المختار من المستهدف + بدائل تجريبية عند غياب الاختيار
 * في وضع البيانات التجريبية (demo:true) حتى تُطبع كل الوثائق بأمثلة للتدليل على المعنى. */
function docCtx() {
  const d = DB;
  const demo = typeof PrintDocs.isDemo === 'function' && PrintDocs.isDemo(d);
  const demoFirst = coll => (d[coll] || []).find(x => x && x.demo === true) || null;
  let stag = byId('stagiaires', docState.stagiaireId) || (docState.target === 'stagiaire' ? byId('stagiaires', docState.id) : null);
  let ens = byId('formateurs', docState.formateurId) || (docState.target === 'formateur' ? byId('formateurs', docState.id) : null);
  let sec = byId('sections', docState.sectionId) || (docState.target === 'section' ? byId('sections', docState.id) : null);
  let spec = byId('specialtyPrograms', docState.specialtyId) || (docState.target === 'specialty' ? byId('specialtyPrograms', docState.id) : null);
  if (demo) {
    if (!sec && stag && stag.sectionId) sec = byId('sections', stag.sectionId);
    if (!sec && ens) sec = (d.sections || []).find(x => x && x.demo === true && x.tuteurId === ens.id) || null;
    if (!sec && spec) sec = (d.sections || []).find(x => x && x.specialite === spec.specialite) || null;
    sec = sec || demoFirst('sections');
    if (!stag) {
      stag = (sec && (d.stagiaires || []).find(x => x && x.demo === true && x.sectionId === sec.id && x.statut !== 'مترشح'))
        || (d.stagiaires || []).find(x => x && x.demo === true && x.sectionId) || demoFirst('stagiaires');
    }
    ens = ens || (sec && byId('formateurs', sec.tuteurId)) || demoFirst('formateurs');
    spec = spec || (sec && byId('specialtyPrograms', sec.programId)) || demoFirst('specialtyPrograms');
  }
  return { demo, section: sec || null, formateur: ens || null, stagiaire: stag || null, specialty: spec || null, semestre: docState.semestre || 'السداسي 1' };
}
function printLinked(form) {
  const d = DB;
  const ctx = docCtx();
  const stag = ctx.stagiaire, ens = ctx.formateur, sec = ctx.section;
  const sem = ctx.semestre;
  const need = (cond, msg) => { if (!cond) { toast(msg, 'err'); return true; } return false; };
  switch (form.linked) {
    case 'ficheInscription': if (need(stag, 'اختر متربصاً أو مترشحاً أولاً')) return; return doPrint(PrintDocs.ficheInscription(d, stag));
    case 'ficheMedicale': if (need(stag, 'اختر متربصاً أو مترشحاً أولاً')) return; return doPrint(PrintDocs.ficheMedicale(d, stag));
    case 'receptisse': if (need(stag, 'اختر متربصاً من الأعلى أولاً')) return; return doPrint(PrintDocs.receptisse(d, stag));
    case 'attestationInscription': if (need(stag, 'اختر متربصاً أولاً')) return; return doPrint(PrintDocs.attestationInscription(d, stag));
    case 'ficheStagiaire': if (need(stag, 'اختر متربصاً أولاً')) return; return doPrint(PrintDocs.ficheStagiaire(d, stag));
    case 'couvertureDossier': if (need(stag, 'اختر متربصاً أولاً')) return; return doPrint(PrintDocs.couvertureDossier(d, stag));
    case 'certificatScolarite': if (need(stag, 'اختر متربصاً أولاً')) return; return doPrint(PrintDocs.certificatScolarite(d, stag));
    case 'releveNotes': if (need(stag, 'اختر متربصاً أولاً')) return; return doPrint(PrintDocs.releveNotes(d, stag));
    case 'releveParcours': if (need(stag, 'اختر متربصاً أولاً')) return; return doPrint(PrintDocs.releveParcours(d, stag));
    case 'certificatReussite': if (need(stag, 'اختر متربصاً أولاً')) return; return doPrint(PrintDocs.certificatReussite(d, stag, sem));
    case 'ouvertureSection': if (need(sec, 'اختر فرعاً أولاً')) return; return doPrint(PrintDocs.ouvertureSection(d, sec));
    case 'convocation': if (need(stag, 'اختر متربصاً أو مترشحاً أولاً')) return; return doPrint(PrintDocs.convocation(d, stag, '', form));
    case 'pvOrientation': return doPrint(PrintDocs.pvOrientation(d, form));
    case 'programmesDisponibles': return doPrint(PrintDocs.programmesDisponibles(d, form));
    case 'presenceExamen': return doPrint(PrintDocs.presenceExamen(d, sec ? sec.id : undefined, form));
    case 'ficheFormateur': if (need(ens, 'اختر مكوّناً أولاً')) return; return doPrint(PrintDocs.ficheFormateur(d, ens));
    case 'emploiIndividuel': if (need(ens, 'اختر مكوّناً أولاً')) return; return doPrint(PrintDocs.emploiIndividuel(d, ens));
    case 'cardax': if (need(ens, 'اختر مكوّناً أولاً')) return; return doPrint(PrintDocs.cardax(d, ens));
    case 'installationPrint': if (need(ens, 'اختر مكوّناً أولاً')) return; return doPrint(PrintDocs.installationPrint(d, ens, form));
    case 'stageStartPrint': if (need(sec, 'اختر فرعاً أولاً')) return; return doPrint(PrintDocs.stageStartPrint(d, sec, form));
    case 'volumeHoraire': return doPrint(PrintDocs.volumeHoraire(d));
    case 'emploiGeneral': return doPrint(PrintDocs.emploiGeneral(d, form));
    case 'salles': return doPrint(PrintDocs.salles(d));
    case 'planVisites': return doPrint(PrintDocs.planVisites(d));
    case 'noteVisite': {
      const v = (ens && DB.visites.find(x => x.formateurId === ens.id)) || DB.visites.find(x => x.demo) || DB.visites[0];
      if (need(v, 'لا زيارات مسجلة — اطبع مذكرة زيارة من صفحة الزيارات بعد تسجيلها')) return;
      return doPrint(PrintDocs.noteVisite(d, v));
    }
    case 'heuresSup': return doPrint(PrintDocs.heuresSup(d));
    case 'suiviPrint': return doPrint(PrintDocs.suiviPrint(d));
    case 'programmesFormels': return doPrint(PrintDocs.programmesFormels(d));
    case 'equipementsPrint': return doPrint(PrintDocs.equipementsPrint(d));
    case 'maintenancePrint': return doPrint(PrintDocs.maintenancePrint(d, form));
    case 'certificatConformite': return doPrint(PrintDocs.certificatConformite(d));
    case 'formulaireEvaluation': return doPrint(PrintDocs.formulaireEvaluation(d, '', sec ? sec.id : undefined, sem, form));
    case 'pvDeliberation': if (need(sec, 'اختر فرعاً أولاً')) return; return doPrint(PrintDocs.pvDeliberation(d, sec.id, sem, form));
    case 'pvRattrapage': return doPrint(PrintDocs.pvRattrapage(d, form));
    case 'controleContinu': return doPrint(PrintDocs.controleContinu(d, sec ? sec.id : undefined, sem));
    case 'memoiresPrint': return doPrint(PrintDocs.memoiresPrint(d));
    case 'memoireCard': {
      const m = (stag && DB.memoires.find(x => x.stagiaireId === stag.id)) || DB.memoires.find(x => x.demo) || DB.memoires[0];
      if (need(m, 'لا مذكرات مسجلة بعد')) return;
      return doPrint(PrintDocs.memoireCard(d, m, form));
    }
    case 'graphiqueSection': return doPrint(PrintDocs.graphiqueSection(d, sec ? sec.id : undefined, sem));
    case 'indicateurs': return doPrint(PrintDocs.indicateurs(d, form));
    case 'effectifs': return doPrint(PrintDocs.effectifs(d));
    case 'decisionPrint': {
      const DEC_TYPE = { 'D-22': 'تحويل', 'D-23': 'إدماج بعد التحويل', 'D-24': 'إعادة إدماج', 'D-25': 'فصل', 'D-26': 'تأجيل التكوين' };
      const wanted = DEC_TYPE[form.code];
      const dec = (stag && DB.decisions.find(x => x.stagiaireId === stag.id && (!wanted || x.type === wanted)))
        || DB.decisions.find(x => !wanted || x.type === wanted) || DB.decisions[0];
      if (need(dec, 'لا مقررات مسجلة — اطبع المقرر من صفحة المقررات الإدارية')) return;
      return doPrint(PrintDocs.decisionPrint(d, dec, form));
    }
    default: return doPrint(PrintDocs.blank(d, form, ctx));
  }
}

function settingsHTML() {
  const s = DB.settings;
  const counts = Object.fromEntries(Object.keys(DB).filter(k => Array.isArray(DB[k])).map(k => [k, DB[k].length]));
  const field = (id, label, val, extra = '') => `<div><label class="lab" for="set-${id}">${label}</label><input id="set-${id}" name="${id}" value="${esc(val ?? '')}" ${extra}></div>`;
  return pageHead('الإعدادات والنسخ الاحتياطي', 'تُحفظ الإعدادات في قاعدة البيانات المحلية (data/db.json). صدّر نسخة احتياطية JSON بعد كل جلسة عمل مهمة.') +
    `<div class="grid g2">
    <div class="card"><h3>بيانات المركز والمعايير</h3>
      <form id="settingsForm"><div class="form-grid">
        ${field('centre', 'اسم المركز', s.centre)} ${field('wilaya', 'الولاية', s.wilaya)}
        ${field('direction', 'المديرية', s.direction)} ${field('annee', 'السنة التكوينية', s.annee)}
        ${field('droitsInscription', 'حقوق التسجيل (دج)', s.droitsInscription, 'type="number" min="0"')}
        ${field('seuilMoyenne', 'عتبة النجاح (/20)', s.seuilMoyenne, 'type="number" step="0.5" min="0" max="20"')}
        <div><label class="lab" for="set-diviseurMoyenne">قاسم معدل المادة</label>
          <select id="set-diviseurMoyenne" name="diviseurMoyenne"><option value="3" ${String(s.diviseurMoyenne) === '3' ? 'selected' : ''}>3 — (م1+م2+شامل) ÷ 3 [استمارة D-45]</option><option value="4" ${String(s.diviseurMoyenne) === '4' ? 'selected' : ''}>4 — (م1+م2+شامل) ÷ 4 [ملاحظة D-59]</option></select></div>
        ${field('chargeHebdoFormateur', 'حجم الأستاذ الأسبوعي المستهدف (سا)', s.chargeHebdoFormateur, 'type="number" min="0" step="0.5"')}
        <div class="full"><label class="lab" for="set-droitsNote">ملاحظة حقوق التسجيل</label><textarea id="set-droitsNote" name="droitsNote">${esc(s.droitsNote || '')}</textarea></div>
        <div class="full"><label class="lab" for="set-diviseurNote">ملاحظة قاسم المعدل</label><textarea id="set-diviseurNote" name="diviseurNote">${esc(s.diviseurNote || '')}</textarea></div>
        <div class="full"><label class="lab" for="set-rattrapageNote">ملاحظة صيغة الاستدراك</label><textarea id="set-rattrapageNote" name="rattrapageNote">${esc(s.rattrapageNote || '')}</textarea></div>
      </div><p style="margin-top:14px"><button class="btn btn-primary" type="submit">حفظ الإعدادات</button></p></form></div>
    <div>
      <div class="card"><h3>النسخ الاحتياطي والاستيراد</h3>
        <p class="muted">يُحفظ العمل تلقائياً في <code>data/db.json</code> مع نسخة احتياطية <code>data/db.backup.json</code> عند كل حفظ، وتُدوَّر آخر 10 نسخ في <code>data/backups/</code> كي لا تُدمَّر بحفظين متتاليين.</p>
        <p><a class="btn btn-primary" href="/api/export" download>⬇ تنزيل نسخة احتياطية JSON</a></p>
        <label class="lab" for="importFile">استيراد نسخة احتياطية (تستبدل كل البيانات الحالية)</label>
        <input type="file" id="importFile" accept=".json,application/json">
        <div id="backupList" style="margin-top:12px"><span class="muted small">جارٍ تحميل النسخ المدوّرة…</span></div>
        <p class="small muted" style="margin-top:10px">محتويات القاعدة الحالية: ${Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join(' — ')}</p></div>
      <div class="card"><h3>بيانات تجريبية ومنطقة الخطر</h3>
        <p><button class="btn" id="demoBtn2" type="button">تحميل بيانات تجريبية شاملة (3 مكونون، 3 فروع، 16 متربصاً/مترشحاً، تقييمات، مداولات، مذكرات، زيارات، حضور، تجهيزات…)</button></p>
        <p class="muted small">كل سجل تجريبي موسوم داخلياً بـ <code>demo:true</code> وملاحظاته «مثال». إعادة التحميل تستبدل سجلات المثال السابقة فقط دون المساس بالسجلات الحقيقية. في هذا الوضع تُطبع جميع الوثائق D-01…D-63 بأمثلة للتدليل على المعنى فقط — ليست وثائق رسمية.</p>
        <p><button class="btn btn-danger" id="resetBtn" type="button">مسح كل السجلات (إعادة تهيئة)</button></p>
        <p class="muted small">يبقي الإعدادات والبرنامج السنوي الـ215 يوماً، ويحذف كل المتربصين والمكونين والتقييمات… لا يمكن التراجع إلا من النسخة الاحتياطية السابقة.</p></div>
    </div></div>`;
}

/* ---------- التنقل والتوجيه ---------- */
const NAV = [
  ['#/', 'لوحة القيادة', '🏠'],
  ['#/stagiaires', 'المتربصون', '🎓'],
  ['#/orientation', 'التسجيل والتوجيه', '🧭'],
  ['#/formateurs', 'المكونون', '👨‍🏫'],
  ['#/sections', 'الفروع', '🏫'],
  ['#/specialtyPrograms', 'برامج التخصصات', '📘'],
  ['#/emploi', 'الجدول والحجم الساعي', '🕐'],
  ['#/programme', 'البرنامج السنوي 215', '📅'],
  ['#/suivi', 'متابعة البرامج D-32', '📊'],
  ['#/visites', 'الزيارات البيداغوجية', '🔍'],
  ['#/presences', 'سجل الحضور', '✅'],
  ['#/evaluations', 'التقييمات', '📝'],
  ['#/memoires', 'مذكرات المستوى 5', '📚'],
  ['#/deliberation', 'المداولات والنتائج', '⚖️'],
  ['#/decisions', 'المقررات الإدارية', '🗂️'],
  ['#/registres', 'السجلات R-01…R-14', '📒'],
  ['#/equipements-tabs', 'التجهيزات والصيانة', '🛠️'],
  ['#/documents', 'الوثائق D-01…D-63', '🖨️'],
  ['#/settings', 'الإعدادات والنسخ', '⚙️']
];
function renderNav(route) {
  const nav = $('#mainNav');
  nav.innerHTML = NAV.map(([href, label, icon]) => {
    const active = (route === (href.replace('#', '') || '/')) || (href === '#/' && (route === '/' || route === '')) ? 'active' : '';
    const badge = href === '#/programme' ? `<span class="badge">215</span>` : href === '#/orientation' && DB ? `<span class="badge">${DB.stagiaires.filter(x => ['مترشح', 'مسجل', 'موجه'].includes(x.statut)).length || ''}</span>` : '';
    return `<button type="button" class="${active}" data-nav="${href}"><span class="ic" aria-hidden="true">${icon}</span><span>${esc(label)}</span>${badge && !badge.includes('></span>') ? badge : ''}</button>`;
  }).join('');
}
let currentRoute = '/';
function route(push = true, keepFocus = false) {
  if (!DB) return;
  const raw = (location.hash || '#/').replace(/^#/, '');
  currentRoute = raw || '/';
  renderNav(currentRoute);
  $('#sidebar').classList.remove('open');
  const app = $('#app');
  const titles = { '/': 'لوحة القيادة', '/stagiaires': 'المتربصون', '/orientation': 'التسجيل والتوجيه', '/formateurs': 'المكونون', '/sections': 'الفروع', '/specialtyPrograms': 'برامج التخصصات', '/emploi': 'الجدول الزمني والحجم الساعي', '/programme': 'البرنامج السنوي', '/suivi': 'متابعة تطبيق البرنامج', '/visites': 'الزيارات البيداغوجية', '/presences': 'سجل الحضور وكشف الحضور السنوي', '/evaluations': 'التقييمات والنقاط', '/memoires': 'مذكرات نهاية التكوين (المستوى الخامس)', '/deliberation': 'المداولات والنتائج', '/decisions': 'المقررات الإدارية', '/registres': 'السجلات', '/equipements-tabs': 'التجهيزات والصيانة', '/documents': 'الوثائق والنماذج', '/settings': 'الإعدادات والنسخ الاحتياطي' };
  $('#pageTitle').textContent = titles[currentRoute] || 'تسيير مصلحة التكوين الحضوري';
  if (currentRoute === '/') app.innerHTML = dashboardHTML();
  else if (currentRoute === '/orientation') app.innerHTML = orientationHTML();
  else if (currentRoute === '/programme') { app.innerHTML = programmeHTML(); bindEntity(app, 'taches'); }
  else if (currentRoute === '/emploi') { app.innerHTML = emploiHTML(); bindEntity(app, 'seances'); }
  else if (currentRoute === '/suivi') { app.innerHTML = pageHead('متابعة تطبيق البرنامج', 'بطاقة متابعة تطبيق البرنامج D-32: الحصص والتمارينات المبرمجة والمنجزة، غيابات الأستاذ، توفر المادة والأجهزة، والتصحيح المقترح. الهدف: إنجاز ≥ 90٪.') + entityHTML('suivi'); bindEntity(app, 'suivi'); }
  else if (currentRoute === '/deliberation') { app.innerHTML = deliberationHTML(); bindDeliberation(); }
  else if (currentRoute === '/equipements-tabs') { app.innerHTML = equipementsHTML(); bindEntity(app, equipTab); }
  else if (currentRoute === '/registres') { app.innerHTML = registresHTML(); bindEntity(app, 'registreEntries'); }
  else if (currentRoute === '/documents') { app.innerHTML = documentsHTML(); bindDocuments(); }
  else if (currentRoute === '/settings') { app.innerHTML = settingsHTML(); bindSettings(); }
  else {
    const key = currentRoute.replace(/^\//, '');
    if (ENT[key]) { app.innerHTML = pageHead(ENT[key].title, '') + entityHTML(key); bindEntity(app, key); }
    else app.innerHTML = dashboardHTML();
  }
  if (!keepFocus) app.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}
function bindDeliberation() {
  const sec = $('#delibSection'), sem = $('#delibSem');
  if (sec) sec.addEventListener('change', e => { delibState.sectionId = e.target.value; route(false); });
  if (sem) sem.addEventListener('change', e => { delibState.semestre = e.target.value; route(false); });
  const save = $('#saveDelib');
  if (save) save.addEventListener('click', async () => {
    const secId = delibState.sectionId || (DB.sections[0] && DB.sections[0].id);
    if (!secId) { toast('اختر فرعاً أولاً', 'err'); return; }
    const rows = $$('.delib-dec');
    try {
      for (const sel of rows) {
        const stagId = sel.dataset.stag;
        const dec = sel.value;
        const avg = semestreAvg(stagId, delibState.semestre);
        const payload = { stagiaireId: stagId, sectionId: secId, semestre: delibState.semestre, annee: DB.settings.annee, moyenne: avg, decision: dec || 'مستدرك', notes: '', date: new Date().toISOString().slice(0, 10) };
        const existing = DB.deliberations.find(d => d.stagiaireId === stagId && d.sectionId === secId && d.semestre === delibState.semestre);
        if (existing) await api(`/api/collections/deliberations/${existing.id}`, { method: 'PUT', body: JSON.stringify({ ...existing, ...payload }) });
        else await api(`/api/collections/deliberations`, { method: 'POST', body: JSON.stringify(payload) });
      }
      await loadState(); toast('تم حفظ قرارات المداولة', 'ok'); route(false);
    } catch (e) { toast(e.message, 'err'); }
  });
}
function bindDocuments() {
  const q = $('#docSearch');
  if (q) q.addEventListener('input', e => { docState.q = e.target.value; const p = e.target.selectionStart; route(false, true); const n = $('#docSearch'); if (n) { n.focus(); n.setSelectionRange(p, p); } });
  const tgt = $('#docTarget');
  if (tgt) {
    tgt.value = docState.id || '';
    tgt.addEventListener('change', e => {
      docState.id = e.target.value;
      // مزامنة معرّفات التعبئة الآلية حسب نوع المستهدف (يقرأها printLinked)
      docState.stagiaireId = docState.target === 'stagiaire' ? docState.id : '';
      docState.formateurId = docState.target === 'formateur' ? docState.id : '';
      docState.sectionId = docState.target === 'section' ? docState.id : '';
      docState.specialtyId = docState.target === 'specialty' ? docState.id : '';
      route(false);
    });
  }
  const sem = $('#docSem'); if (sem) sem.addEventListener('change', e => { docState.semestre = e.target.value; route(false); });
}
function bindSettings() {
  /* قائمة النسخ المدوّرة + استعادة بنقرة واحدة */
  const listBox = $('#backupList');
  if (listBox) {
    api('/api/backups').then(({ items }) => {
      const box = $('#backupList'); if (!box) return;
      if (!items || !items.length) { box.innerHTML = '<span class="muted small">لا نسخ مدوّرة بعد — تُنشأ تلقائياً مع كل حفظ (تُحتفظ بآخر 10).</span>'; return; }
      box.innerHTML = `<span class="muted small">النسخ المدوّرة (${items.length} من 10 — الأحدث أولاً):</span><ul style="margin:6px 0 0;padding-inline-start:18px">` +
        items.map(it => `<li class="small">${esc(it.file.replace(/^db\.|\.json$/g, ''))} — ${Math.round(it.size / 1024)} KB <button class="btn btn-sm" data-restore-backup="${esc(it.file)}" type="button">استعادة</button></li>`).join('') + '</ul>';
    }).catch(() => { const box = $('#backupList'); if (box) box.innerHTML = '<span class="muted small">تعذّر جلب قائمة النسخ.</span>'; });
    listBox.addEventListener('click', async e => {
      const b = e.target.closest('[data-restore-backup]');
      if (!b) return;
      if (!confirm('استعادة هذه النسخة؟ ستُستبدل كل البيانات الحالية — والحالة الحالية تُدوَّر أولاً ضمن النسخ المدوّرة فلا تضيع.')) return;
      try { await api('/api/restore', { method: 'POST', body: JSON.stringify({ file: b.dataset.restoreBackup }) }); await loadState(); toast('تمت استعادة النسخة الاحتياطية', 'ok'); route(false); }
      catch (err) { toast(err.message, 'err'); }
    });
  }
  const form = $('#settingsForm');
  if (form) form.addEventListener('submit', async e => {
    e.preventDefault();
    const fd = new FormData(form);
    const settings = {};
    for (const [k, v] of fd.entries()) settings[k] = ['droitsInscription', 'seuilMoyenne', 'chargeHebdoFormateur', 'chargeTP', 'chargeTA'].includes(k) ? Number(v) : (k === 'diviseurMoyenne' ? Number(v) : String(v).trim());
    try { await api('/api/settings', { method: 'POST', body: JSON.stringify({ settings }) }); await loadState(); toast('تم حفظ الإعدادات', 'ok'); route(false); }
    catch (err) { toast(err.message, 'err'); }
  });
  const imp = $('#importFile');
  if (imp) imp.addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    if (!confirm('سيتم استبدال كل البيانات الحالية بمحتوى هذا الملف. متابعة؟')) return;
    try {
      const body = JSON.parse(await f.text());
      await api('/api/import', { method: 'POST', body: JSON.stringify(body) });
      await loadState(); toast('تم الاستيراد بنجاح', 'ok'); route(false);
    } catch (err) { toast('ملف غير صالح: ' + err.message, 'err'); }
  });
  const demo = $('#demoBtn2');
  if (demo) demo.addEventListener('click', loadDemo);
  const reset = $('#resetBtn');
  if (reset) reset.addEventListener('click', async () => {
    if (!confirm('سيتم مسح كل السجلات نهائياً (يبقى البرنامج السنوي والإعدادات). هل أنت متأكد؟')) return;
    if (!confirm('تأكيد ثانٍ: لا يمكن التراجع إلا من نسخة احتياطية سابقة. مسح الآن؟')) return;
    try { await api('/api/reset', { method: 'POST', body: JSON.stringify({ confirm: true }) }); await loadState(); toast('تمت إعادة التهيئة', 'ok'); route(false); }
    catch (err) { toast(err.message, 'err'); }
  });
}
async function loadDemo() {
  if (!confirm('تحميل بيانات تجريبية شاملة؟\nستُستبدل سجلات المثال السابقة (الموسومة demo) وتُضاف أمثلة جديدة، دون المساس بالسجلات الحقيقية.\nتُطبع جميع الوثائق بأمثلة للتدليل على المعنى فقط.')) return;
  try { await api('/api/demo', { method: 'POST', body: '{}' }); await loadState(); toast('تم تحميل البيانات التجريبية — جميع الوثائق تُطبع بأمثلة توضيحية', 'ok'); route(false); }
  catch (e) { toast(e.message, 'err'); }
}

/* ---------- أحداث عامة ---------- */
document.addEventListener('click', async e => {
  const navBtn = e.target.closest('[data-nav]');
  if (navBtn) { location.hash = navBtn.dataset.nav || '#/'; return; }
  if (e.target.closest('[data-close]')) { closeModal(); return; }
  const add = e.target.closest('[data-add]');
  if (add) {
    const key = add.dataset.add;
    const preset = key === 'registreEntries' ? { registreCode: selRegister } : {};
    openForm(key, null, preset); return;
  }
  const edit = e.target.closest('[data-edit]');
  if (edit) { openForm(edit.dataset.edit, byId(edit.dataset.edit, edit.dataset.id)); return; }
  const del = e.target.closest('[data-del]');
  if (del) {
    const key = del.dataset.del, id = del.dataset.id;
    const rec = byId(key, id);
    if (!confirm(`حذف هذا السجل نهائياً؟${rec ? '\n' + (rec.designation || rec.sujet || fullName(rec) || rec.code || '') : ''}`)) return;
    try { await api(`/api/collections/${key}/${id}`, { method: 'DELETE' }); await loadState(); toast('تم الحذف', 'ok'); route(false); }
    catch (err) { toast(err.message, 'err'); }
    return;
  }
  const exp = e.target.closest('[data-export]');
  if (exp) { exportCSV(exp.dataset.export); return; }
  const pOne = e.target.closest('[data-print-one]');
  if (pOne) {
    const ent = ENT[pOne.dataset.printOne];
    const rec = byId(pOne.dataset.printOne, pOne.dataset.id);
    doPrint(ent.prints[Number(pOne.dataset.printIdx)].fn(rec)); return;
  }
  const pAll = e.target.closest('[data-print-all]');
  if (pAll) {
    const ent = ENT[pAll.dataset.printAll];
    doPrint(ent.prints[Number(pAll.dataset.printIdx)].fn(null)); return;
  }
  const assign = e.target.closest('[data-assign]');
  if (assign) {
    const id = assign.dataset.assign;
    const sel = document.querySelector(`.assign-sec[data-id="${id}"]`);
    if (!sel || !sel.value) { toast('اختر الفرع أولاً', 'err'); return; }
    const stag = byId('stagiaires', id);
    try {
      await api(`/api/collections/stagiaires/${id}`, { method: 'PUT', body: JSON.stringify({ ...stag, sectionId: sel.value, statut: 'في التكوين' }) });
      await loadState(); toast(`تم توجيه ${fullName(stag)} إلى الفرع المختار`, 'ok'); route(false);
    } catch (err) { toast(err.message, 'err'); }
    return;
  }
  const pStag = e.target.closest('[data-print-stag]');
  if (pStag) {
    const s = byId('stagiaires', pStag.dataset.id);
    const kind = pStag.dataset.printStag;
    if (kind === 'convocation') doPrint(PrintDocs.convocation(DB, s));
    else if (kind === 'releve') doPrint(PrintDocs.releveNotes(DB, s));
    else if (kind === 'certificat') doPrint(PrintDocs.certificatReussite(DB, s, pStag.dataset.sem || 'السداسي 1'));
    return;
  }
  const pDoc = e.target.closest('[data-print-doc]');
  if (pDoc) {
    const k = pDoc.dataset.printDoc;
    if (k === 'indicateurs') doPrint(PrintDocs.indicateurs(DB));
    else if (k === 'effectifs') doPrint(PrintDocs.effectifs(DB));
    else if (k === 'pvOrientation') doPrint(PrintDocs.pvOrientation ? PrintDocs.pvOrientation(DB) : PrintDocs.blank(DB, CAT.forms.find(f => f.code === 'D-05')));
    else if (k === 'emploiGeneral') doPrint(PrintDocs.emploiGeneral(DB));
    else if (k === 'volumeHoraire') doPrint(PrintDocs.volumeHoraire(DB));
    else if (k === 'pvDelib') doPrint(PrintDocs.pvDeliberation(DB, delibState.sectionId || (DB.sections[0] && DB.sections[0].id), delibState.semestre));
    else if (k === 'pvRattrapage') doPrint(PrintDocs.pvRattrapage(DB));
    else if (k === 'memoiresPrint') doPrint(PrintDocs.memoiresPrint(DB));
    else if (k === 'controleContinu') doPrint(PrintDocs.controleContinu(DB, delibState.sectionId || undefined, delibState.semestre));
    else if (k === 'certificatConformite') doPrint(PrintDocs.certificatConformite(DB));
    return;
  }
  const dEmpty = e.target.closest('[data-doc-empty]');
  if (dEmpty) { const f = CAT.forms.find(x => x.code === dEmpty.dataset.docEmpty); if (f) doPrint(PrintDocs.blank(DB, f, null, true)); return; }
  const dBlank = e.target.closest('[data-doc-blank]');
  if (dBlank) { const f = CAT.forms.find(x => x.code === dBlank.dataset.docBlank); if (f) doPrint(PrintDocs.blank(DB, f, docCtx())); return; }
  const dPrint = e.target.closest('[data-doc-print]');
  if (dPrint) { const f = CAT.forms.find(x => x.code === dPrint.dataset.docPrint); printLinked(f); return; }
  const dGroup = e.target.closest('[data-doc-group]');
  if (dGroup) { docState.group = dGroup.dataset.docGroup; route(false); return; }
  const dTgt = e.target.closest('[data-doc-target]');
  if (dTgt) {
    const k = dTgt.dataset.docTarget;
    if (k !== docState.target) {
      // تغيير نوع المستهدف يبدأ تدفّقاً جديداً: يُمحى السجل والأرقام المرتبطة به
      docState.target = k; docState.id = ''; docState.group = '';
      docState.stagiaireId = ''; docState.formateurId = ''; docState.sectionId = ''; docState.specialtyId = '';
      route(false);
    }
    return;
  }
  const reg = e.target.closest('[data-register]');
  if (reg) { selRegister = reg.dataset.register; viewState.q = ''; viewState.filter = ''; route(false); return; }
  const progDl = e.target.closest('[data-program-download]');
  if (progDl) {
    const prog = byId('specialtyPrograms', progDl.dataset.programDownload);
    if (prog && prog.programmeFile && prog.programmeFile.data) {
      const a = document.createElement('a');
      a.href = prog.programmeFile.data; a.download = prog.programmeFile.name || 'programme';
      document.body.appendChild(a); a.click(); a.remove();
    } else toast('لا ملف مرفق بهذا البرنامج', 'err');
    return;
  }
  const progView = e.target.closest('[data-program-view]');
  if (progView) {
    const prog = byId('specialtyPrograms', progView.dataset.programView);
    if (prog && prog.programmeFile && prog.programmeFile.data) window.open(prog.programmeFile.data, '_blank');
    else toast('لا ملف مرفق بهذا البرنامج', 'err');
    return;
  }
  const eqTab = e.target.closest('[data-equip-tab]');
  if (eqTab) { equipTab = eqTab.dataset.equipTab; viewState.q = ''; viewState.filter = ''; route(false); return; }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
$('#modalRoot').addEventListener('click', e => { if (e.target.classList.contains('modal-back')) closeModal(); });
$('#menuBtn').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
$('#backupBtn').addEventListener('click', () => { location.href = '/api/export'; });
$('#demoBtn').addEventListener('click', loadDemo);
window.addEventListener('hashchange', () => route(true));

(async function init() {
  try {
    await loadState();
    const today = new Date().toLocaleDateString('ar-DZ', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    $('#todayLabel').textContent = today;
    if (!location.hash) location.hash = '#/';
    route(false);
  } catch (e) {
    $('#app').innerHTML = `<div class="card"><h2>تعذر الاتصال بالخادم المحلي</h2><p>${esc(e.message)}</p><p>تأكد أن الخادم يعمل (node server.js) ثم حدّث الصفحة.</p></div>`;
    console.error(e);
  }
})();
