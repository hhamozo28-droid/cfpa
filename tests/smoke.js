'use strict';
/* اختبار دخاني: شغّل الخادم أولاً (node server.js) ثم: node tests/smoke.js
 * يتحقق من: الصحة، البرنامج السنوي 215 يوماً، حساب المعدل والاستدراك،
 * رفض نقطة خارج المجال، فرادة رقم التسجيل، مزامنة المقرر الإداري. */
const BASE = process.env.BASE_URL || 'http://localhost:3105';
let failed = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name} ${extra}`); if (!cond) failed++; };
async function api(path, opts = {}) {
  const res = await fetch(BASE + path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}
(async () => {
  const h = await api('/api/health'); check('health', h.status === 200 && h.data.ok === true);
  const st = await api('/api/state'); check('state', st.status === 200 && !!st.data.settings);
  const jours = (st.data.taches || []).reduce((a, t) => a + (Number(t.joursAlloues) || 0), 0);
  check('البرنامج السنوي 215 يوماً', st.data.taches.length === 16 && jours === 215, `(${st.data.taches.length} نشاطاً، ${jours} يوماً)`);
  const suffix = Date.now().toString().slice(-6);
  const ens = await api('/api/collections/formateurs', { method: 'POST', body: JSON.stringify({ nom: 'اختبار', prenom: 'أستاذ', specialite: 'إعلام آلي', type: 'دائم' }) });
  check('إنشاء مكوّن', ens.status === 201);
  const sec = await api('/api/collections/sections', { method: 'POST', body: JSON.stringify({ code: 'FR-TEST-' + suffix, specialite: 'إعلام آلي', niveau: 'المستوى الثالث', tuteurId: ens.data.id }) });
  check('إنشاء فرع', sec.status === 201);
  const stag = await api('/api/collections/stagiaires', { method: 'POST', body: JSON.stringify({ nom: 'طالب', prenom: 'تجريبي', numeroInscription: 'TEST-' + suffix, statut: 'في التكوين', sectionId: sec.data.id }) });
  check('إنشاء متربص', stag.status === 201);
  // قواعد الإسناد والتدريس: وصاية فرعين كحد أقصى، تدريس في عدة فروع، فرع بعدة أساتذة
  // الفرع الأول (sec) أُسند فيه هذا الأستاذ وصياً عند إنشائه أعلاه
  const secB = await api('/api/collections/sections', { method: 'POST', body: JSON.stringify({ code: 'FR-T2-' + suffix, specialite: 'اختبار ب', tuteurId: ens.data.id }) });
  check('وصاية فرع ثانٍ مقبولة (الحد الأقصى فرعان)', secB.status === 201);
  const secC = await api('/api/collections/sections', { method: 'POST', body: JSON.stringify({ code: 'FR-T3-' + suffix, specialite: 'اختبار ج', tuteurId: ens.data.id }) });
  check('رفض وصاية فرع ثالث', secC.status === 400, `(${secC.status}: ${(secC.data && secC.data.error) || ''})`);
  const prog = await api('/api/collections/specialtyPrograms', { method: 'POST', body: JSON.stringify({ specialite: 'تخصص اختبار', codeSpecialite: 'TEST-PROG', niveau: 'المستوى الأول', dureeMois: 12, contenu: 'مادة اختبار ×2', programmeFile: { name: 'prog.pdf', mime: 'application/pdf', size: 4, data: 'data:application/pdf;base64,JVBERi0=' } }) });
  check('رفع برنامج تخصص بملف', prog.status === 201, `(${prog.status})`);
  const progBig = await api('/api/collections/specialtyPrograms', { method: 'POST', body: JSON.stringify({ specialite: 'تخصص كبير', programmeFile: { name: 'big.pdf', mime: 'application/pdf', size: 9000000, data: 'data:application/pdf;base64,' + 'A'.repeat(8000000) } }) });
  check('رفض ملف برنامج أكبر من 5 ميغابايت', progBig.status === 400);
  const secProg = await api('/api/collections/sections', { method: 'POST', body: JSON.stringify({ code: 'FR-PROG-' + suffix, specialite: 'تخصص اختبار', programId: prog.data.id }) });
  check('فتح فرع مرتبط ببرنامج تخصص', secProg.status === 201 && secProg.data.programId === prog.data.id);
  const seance1 = await api('/api/collections/seances', { method: 'POST', body: JSON.stringify({ formateurId: ens.data.id, sectionId: sec.data.id, matiere: 'مادة اختبار', jour: 'الأحد', heureDebut: '08:00', heureFin: '10:00' }) });
  const seance2 = await api('/api/collections/seances', { method: 'POST', body: JSON.stringify({ formateurId: ens.data.id, sectionId: secB.data.id, matiere: 'مادة اختبار', jour: 'الاثنين', heureDebut: '08:00', heureFin: '10:00' }) });
  check('تدريس الأستاذ في عدة فروع مسموح', seance1.status === 201 && seance2.status === 201);
  const dup = await api('/api/collections/stagiaires', { method: 'POST', body: JSON.stringify({ nom: 'آخر', prenom: 'تجريبي', numeroInscription: 'TEST-' + suffix }) });
  check('رفض رقم تسجيل مكرر', dup.status === 400, `(${dup.status})`);
  const ev = await api('/api/collections/evaluations', { method: 'POST', body: JSON.stringify({ stagiaireId: stag.data.id, sectionId: sec.data.id, enseignantId: ens.data.id, matiere: 'خوارزميات', coefficient: 2, semestre: 'السداسي 1', m1: 12, m2: 14, examen: 16, rattrapage: 24 }) });
  check('معدل المادة (12+14+16)/3 = 14', ev.status === 201 && ev.data.moyMatiere === 14, `(حصل: ${ev.data.moyMatiere})`);
  check('معدل الاستدراك (14+24/2)/2 = 13', ev.data.moyFinale === 13, `(حصل: ${ev.data.moyFinale})`);
  const bad = await api('/api/collections/evaluations', { method: 'POST', body: JSON.stringify({ stagiaireId: stag.data.id, matiere: 'س', m1: 25 }) });
  check('رفض علامة > 20', bad.status === 400);
  const memoBad = await api('/api/collections/memoires', { method: 'POST', body: JSON.stringify({ stagiaireId: stag.data.id, sujet: 'اختبار', formeUtilisation: 5 }) });
  check('رفض بند مذكرة فوق حده الأقصى', memoBad.status === 400);
  const memo = await api('/api/collections/memoires', { method: 'POST', body: JSON.stringify({ stagiaireId: stag.data.id, sujet: 'مذكرة اختبار', formeUtilisation: 1, formePolice: 1, formeTermes: 1.5, formeDocs: 1.5, fondChoix: 3, fondClarite: 3, fondErreurs: 3, fondEnrichissement: 3, fondNormes: 3, presExpression: 4, presSupports: 4, presTermes: 4, presPlan: 4, questSituation: 12, questReponses: 12 }) });
  check('مذكرة كاملة: محتوى 20 وعرض 40', memo.status === 201 && memo.data.scoreContenu === 20 && memo.data.scorePresentation === 40, `(محتوى=${memo.data.scoreContenu} عرض=${memo.data.scorePresentation})`);
  const dec = await api('/api/collections/decisions', { method: 'POST', body: JSON.stringify({ stagiaireId: stag.data.id, type: 'فصل', motif: 'اختبار المزامنة', date: '2026-10-01' }) });
  const after = await api('/api/state');
  const stagAfter = (after.data.stagiaires || []).find(x => x.id === stag.data.id);
  check('مقرر الفصل يزامن وضعية المتربص', dec.status === 201 && stagAfter && stagAfter.statut === 'مفصول', `(الوضعية: ${stagAfter && stagAfter.statut})`);
  const sampleTxt = 'Programme de formation\nSpécialité : Électrotechnique industrielle\nCode : ELT-204\nNiveau : 3\nDurée de formation : 18 mois\nModule | Volume horaire global | Coefficient | Enseignant\nÉlectrotechnique | 120 | 3 | Ahmed Benali\nTravaux pratiques | 80 | 2 | Ahmed Benali\nMathématiques | 60 | 2 | Sara Mansouri';
  const ext = await api('/api/extract-program', { method: 'POST', body: JSON.stringify({ file: { name: 'prog.txt', mime: 'text/plain', data: 'data:text/plain;base64,' + Buffer.from(sampleTxt, 'utf8').toString('base64') } }) });
  check('استخراج اسم ورمز ومستوى ومدة من ملف فرنسي', ext.status === 200 && ext.data.codeSpecialite === 'ELT-204' && ext.data.niveau === 3 && ext.data.dureeMois === 18, JSON.stringify(ext.data).slice(0, 160));
  check('استخراج المواد وحجومها وأساتذتها وترجمتها', ext.data.matieres && ext.data.matieres.length === 3 && ext.data.matieres[0].heures === 120 && ext.data.matieres[0].enseignant === 'Ahmed Benali' && ext.data.matieres[1].nomArabe === 'أشغال تطبيقية');
  check('اقتراح الاسم الرسمي الأقرب', !!(ext.data.official && ext.data.official.nameAr === 'كهروتقنية'));
  const mesTxt = 'INFEP/MES0701 - Coiffures dames - CAP\nSpécialité : coiffure dames Durée de la formation : 12 mois (952 h) Code N°: MES0701 MQ1 Accueil 51 h MQ2 Le shampooing 104 h MC1 communication 28 h Stage pratique 3 semaines 84 h';
  const ext2 = await api('/api/extract-program', { method: 'POST', body: JSON.stringify({ file: { name: 'mes.txt', mime: 'text/plain', data: 'data:text/plain;base64,' + Buffer.from(mesTxt, 'utf8').toString('base64') } }) });
  check('برنامج MES: رمز ومدة ووحدات مرقمة', ext2.status === 200 && ext2.data.codeSpecialite === 'MES0701' && ext2.data.dureeMois === 12 && ext2.data.matieres.length >= 4 && ext2.data.matieres[0].matiere.startsWith('MQ1'), JSON.stringify(ext2.data.matieres).slice(0, 160));
  const ext3 = await api('/api/extract-program', { method: 'POST', body: JSON.stringify({ file: { name: 'CMS0713PE.pdf', mime: 'text/plain', data: 'data:text/plain;base64,' + Buffer.from('Programme de formation\nSpécialité : Test Sans Code\nDurée : 6 mois', 'utf8').toString('base64') } }) });
  check('رمز التخصص من اسم الملف عند غيابه في المحتوى', ext3.status === 200 && ext3.data.codeFromFilename === 'CMS0713' && ext3.data.codeSpecialite === 'CMS0713');
  const home = await fetch(BASE + '/');
  const html = await home.text();
  check('الصفحة الرئيسية تُقدَّم مع print.js', html.includes('/js/print.js') && html.includes('id="printArea"'));
  const appJs = await (await fetch(BASE + '/js/app.js')).text();
  check('معالج التخطيط قبل الطباعة موجود', appJs.includes('معاينة التخطيط قبل الطباعة') && appJs.includes('openPrintPreview'));
  check('تصدير Word/Excel/PDF موجود', appJs.includes('downloadWord') && appJs.includes('downloadExcel') && appJs.includes('حفظ بصيغة PDF'));
  const catalogJs = await (await fetch(BASE + '/js/catalog.js')).text();
  check('فصل وثائق المتربص عن المكوّن في الكتالوج', catalogJs.includes("f.aud = STAG.has(f.code)") && appJs.includes('docAudVisible'));
  check('عرض مجمّع: وثائق الطرف أولاً ثم المشتركة', appJs.includes('وثائق مشتركة مع المتربص') && appJs.includes('وثائق مشتركة مع الأستاذ'));
  const printJs = await (await fetch(BASE + '/js/print.js')).text();
  check('استكمال الجدول حتى يملأ الصفحة', printJs.includes('padLastTable'));
  check('ترويسة رسمية: يمين + وسط 16 بلا سنة تكوينية', printJs.includes('ph-center') && printJs.includes('ph-right') && !printJs.slice(printJs.indexOf('function header'), printJs.indexOf('function padLastTable')).includes('السنة التكوينية'));
  check('حذف سطر المديرية من الترويسة', !printJs.includes('dirLine'));
  check('كشف الحضور السنوي ببنية الدليل (شهر × أسابيع ورموز ح/ع/م/غ) بلا مصطلحات أجنبية', printJs.includes('ح: حاضر، ع: عطلة، م: مريض، غ: غياب') && !printJs.includes('كارداكس') && !printJs.includes('Kardex'));
  check('عرض الأعمدة حسب محتوى البيانات', printJs.includes('colgroup'));
  check('حذف رمز النموذج والسطر السفلي من الوثائق', !printJs.includes('رمز النموذج') && !printJs.includes('وثيقة مولّدة من برنامج'));
  const cssText = await (await fetch(BASE + '/css/style.css')).text();
  check('إخفاء معلومات المتصفح الجانبية في الهوامش', cssText.includes('@top-left{content:none}') && cssText.includes('@bottom-center{content:none}'));
  console.log(failed ? `\n${failed} فشل` : '\nكل الاختبارات ناجحة');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error('خطأ اتصال/تشغيل:', e.message); process.exit(2); });
