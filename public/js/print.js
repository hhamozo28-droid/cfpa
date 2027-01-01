'use strict';
/* توليد وثائق الطباعة (النماذج D-01..D-63) من بيانات قاعدة البيانات المحلية.
 * النماذج المعبأة: تُبنى من سجلات حقيقية. النماذج الأخرى: نموذج فارغ رسمي البنية
 * (ترويسة + حقول + جدول بيانات + إمضاءات) جاهز للملء اليدوي — موثق في صفحة الوثائق. */
window.PrintDocs = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const full = p => p ? `${esc(p.nom || '')} ${esc(p.prenom || '')}`.trim() : '—';
  const find = (db, coll, id) => (db[coll] || []).find(x => x.id === id);
  const fnum = v => (v == null || v === '' ? '—' : v);
  const r2 = v => (v == null || isNaN(v) ? '—' : (Math.round(v * 100) / 100).toString().replace('.', ','));
  const pct = (n, d) => d > 0 ? r2(n / d * 100) + ' ٪' : '—';
  /* هل قاعدة البيانات تحوي بيانات تجريبية؟ (تُوسم سجلات المثال بـ demo:true في الخادم)
   * عندها تُطبع النماذج بأمثلة للتدليل على المعنى فقط. */
  const DEMO_COLLS = ['formateurs', 'stagiaires', 'sections', 'specialtyPrograms', 'seances', 'visites', 'evaluations', 'memoires', 'deliberations', 'decisions', 'registreEntries', 'equipements', 'maintenances', 'suivi', 'presences'];
  function isDemo(db) { return !!db && DEMO_COLLS.some(c => (db[c] || []).some(x => x && x.demo === true)); }
  const blankDay = db => isDemo(db) ? '2027-01-15 (مثال)' : '................';
  const demoSection = db => (db.sections || []).find(s => s.demo) || (db.sections || [])[0] || null;
  const demoFormateur = db => (db.formateurs || []).find(x => x.demo) || (db.formateurs || [])[0] || null;
  const demoStagiaire = db => (db.stagiaires || []).find(x => x.demo) || (db.stagiaires || [])[0] || null;

  /* ترويسة رسمية: أقصى اليمين المديرية/المركز/المصلحة، وفي الوسط
   * «الجمهورية الجزائرية الديمقراطية الشعبية / وزارة التكوين والتعليم
   * المهنيين» بحجم 16. بدون سطر السنة التكوينية. */
  function header(db) {
    const s = db.settings || {};
    return `<div class="ph">
      <div class="ph-center">
        <div class="r1">الجمهورية الجزائرية الديمقراطية الشعبية</div>
        <div>وزارة التكوين والتعليم المهنيين</div>
      </div>
      <div class="ph-right">
        <div>${esc(s.centre || 'مركز التكوين المهني والتمهين')}</div>
        <div>مصلحة التكوين الحضوري</div>
      </div>
      <div class="ph-left" aria-hidden="true"></div>
    </div>`;
  }
  /* استكمال الجدول الأخير في الوثيقة بصفوف فارغة حتى يملأ الصفحة،
   * حتى لو لم يحتوي على بيانات (نماذج فارغة وقوائم قصيرة). */
  function padLastTable(html, minBodyRows = 21) {
    const end = html.lastIndexOf('</tbody>');
    if (end < 0) return html;
    const start = html.lastIndexOf('<table', end);
    if (start < 0) return html;
    const seg = html.slice(start, end);
    const bodyRows = Math.max(0, (seg.match(/<tr[\s>]/g) || []).length - 1);
    const pad = minBodyRows - bodyRows;
    if (pad <= 0) return html;
    const headMatch = seg.match(/<thead>[\s\S]*?<\/thead>/);
    const cols = headMatch ? (headMatch[0].match(/<th[\s>]/g) || []).length : 1;
    const emptyRow = `<tr class="blank-row">${'<td></td>'.repeat(Math.max(1, cols))}</tr>`;
    return html.slice(0, end) + emptyRow.repeat(pad) + html.slice(end);
  }
  function doc(db, code, title, body, note, noDemoNote) {
    body = padLastTable(body);
    const demoNote = (!noDemoNote && isDemo(db)) ? 'مثال توضيحي — بيانات تجريبية للتدليل على المعنى فقط (ليست وثيقة رسمية).' : '';
    const allNote = [note, demoNote].filter(Boolean).join(' ');
    return `<div class="print-doc">${header(db)}<h2>${esc(title)}</h2>${body}
      ${allNote ? `<div class="note">${esc(allNote)}</div>` : ''}</div>`;
  }
  function kv(pairs) {
    return `<div class="kv">${pairs.map(([k, v]) => `<div><b>${esc(k)}:</b> ${v === '' || v == null ? '<span class="dots">&nbsp;</span>' : v}</div>`).join('')}</div>`;
  }
  function tbl(heads, rows, blankRows) {
    // عرض كل عمود محسوب من محتوى بياناته (أطول خلية) لا من عنوانه
    const plain = v => String(v ?? '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;|&amp;/g, ' ').trim();
    const weights = heads.map((hd, i) => {
      let mx = 5;
      rows.forEach(r => { mx = Math.max(mx, plain(r[i]).length); });
      return Math.min(mx, 45);
    });
    const sumW = weights.reduce((a, b) => a + b, 0) || 1;
    const cols = `<colgroup>${weights.map(w => `<col style="width:${(w / sumW * 100).toFixed(1)}%">`).join('')}</colgroup>`;
    let h = `<table>${cols}<thead><tr>${heads.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>`;
    rows.forEach(r => { h += `<tr>${r.map(c => `<td>${c ?? ''}</td>`).join('')}</tr>`; });
    for (let i = 0; i < (blankRows || 0); i++) h += `<tr class="blank-row">${heads.map(() => '<td></td>').join('')}</tr>`;
    return h + '</tbody></table>';
  }
  function sigs(a, b) { return `<div class="sig"><div>${esc(a)}:<br><br>........................</div><div>${esc(b)}:<br><br>........................</div></div>`; }
  const stagName = (db, id) => full(find(db, 'stagiaires', id));
  const secCode = (db, id) => { const s = find(db, 'sections', id); return s ? esc(s.code) + ' — ' + esc(s.specialite) : esc(id || '—'); };
  const ensName = (db, id) => full(find(db, 'formateurs', id));

  function blank(db, form, ctx, forceEmpty) {
    /* عند تحميل البيانات التجريبية تُطبع النماذج غير المرتبطة بمثال معبأ
     * (DEMO_BLANK) للتدليل على المعنى؛ وforceEmpty يطبع النموذج الفارغ الرسمي. */
    if (!forceEmpty && isDemo(db) && DEMO_BLANK[form.code]) return DEMO_BLANK[form.code](db, form, ctx || {});
    const cols = ['الرقم', 'البيان', 'التاريخ', 'الجهة / المسؤول', 'الملاحظات'];
    return doc(db, form.code, form.title,
      kv([['الفرع / الاختصاص', ''], ['السنة التكوينية', esc(db.settings.annee || '')], ['الرقم', ''], ['التاريخ', '']]) +
      (form.criteria ? `<p>${esc(form.criteria)}</p>` : '') +
      tbl(cols, [], 10) + sigs('النائب التقني والبيداغوجي للتكوين الحضوري', 'مدير المركز'),
      '', !!forceEmpty);
  }

  /* بطاقة التسجيل والرغبات D-01 */
  function ficheInscription(db, s) {
    const sec = find(db, 'sections', s.sectionId);
    const wishes = [
      [1, esc(s.specialiteSouhaitee || (sec && sec.specialite) || '—'), esc(sec ? sec.niveau : (s.niveauVise || '—')), 'الرغبة الأولى'],
      [2, '—', '—', ''],
      [3, '—', '—', '']
    ];
    return doc(db, 'D-01', 'بطاقة التسجيل والرغبات',
      kv([['رقم التسجيل', esc(s.numeroInscription || '—')], ['اللقب', esc(s.nom || '—')], ['الاسم', esc(s.prenom || '—')],
        ['تاريخ ومكان الازدياد', `${esc(s.dateNaissance || '—')} بـ ${esc(s.lieuNaissance || '—')}`], ['الجنس', esc(s.sexe || '—')],
        ['الولاية / العنوان', `${esc(s.wilaya || '—')} — ${esc(s.adresse || '—')}`], ['الهاتف', esc(s.telephone || '—')],
        ['المستوى الدراسي', esc(s.niveauScolaire || '—')], ['آخر مؤسسة دراسية', esc(s.dernierEtablissement || '—')],
        ['الدورة', esc(s.cycle || '—')], ['نمط التكوين', 'حضوري'], ['الوضعية', esc(s.statut || '—')]]) +
      '<h3>التخصصات المرغوبة حسب الأولوية</h3>' +
      tbl(['الأولوية', 'التخصص المرغوب فيه', 'المستوى', 'الملاحظات'], wishes) +
      '<p>أقرّ(ت) بصحة المعلومات المذكورة أعلاه وألتزم بالنظام الداخلي للمركز.</p>' +
      sigs('المترشح(ة) / المتربص(ة)', 'مصلحة التوجيه والتكوين الحضوري'));
  }

  /* بطاقة الفحص الطبي D-03 */
  function ficheMedicale(db, s) {
    const demo = isDemo(db);
    const examRows = demo
      ? [['الفحص العام', 'حالة عامة جيدة (مثال)', 'لائق'], ['الرؤية', 'رؤية سليمة (مثال)', 'لائق'], ['السمع', 'سمع سليم (مثال)', 'لائق'], ['الأمراض المزمنة/المعدية', 'لا توجد (مثال)', '—'], ['القرار الطبي', '', esc(s.avisMedical || 'لائق')]]
      : [['الفحص العام', '', ''], ['الرؤية', '', ''], ['السمع', '', ''], ['الأمراض المزمنة/المعدية', '', ''], ['القرار الطبي', '', esc(s.avisMedical || '')]];
    return doc(db, 'D-03', 'بطاقة الفحص الطبي',
      kv([['رقم التسجيل', esc(s.numeroInscription || '—')], ['الاسم واللقب', full(s)], ['تاريخ ومكان الازدياد', `${esc(s.dateNaissance || '—')} بـ ${esc(s.lieuNaissance || '—')}`],
        ['الاختصاص / التخصص', esc(s.specialiteSouhaitee || '—')], ['الدورة', esc(s.cycle || '—')], ['نتيجة الفحص', esc(s.avisMedical || (demo ? 'لائق' : '—'))]]) +
      tbl(['عنصر الفحص', 'النتيجة / الملاحظة', 'الرأي'], examRows) +
      sigs('الطبيب الفاحص (الختم والتوقيع)', 'رئيس مصلحة التوجيه والتكوين الحضوري والمتواصل'));
  }

  /* قائمة البرامج المتوفرة D-36 */
  function programmesDisponibles(db) {
    const progs = db.specialtyPrograms || [];
    return doc(db, 'D-36', 'قائمة البرامج المتوفرة',
      tbl(['الرقم', 'رمز التخصص', 'التخصص', 'المستوى', 'المدة', 'الملف المرفق'],
        progs.map((p, i) => [i + 1, esc(p.codeSpecialite || '—'), esc(p.specialite || ''), esc(p.niveau || '—'), p.dureeMois ? p.dureeMois + ' شهراً' : '—', p.programmeFile ? esc(p.programmeFile.name || 'ملف') : '—'])) +
      sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }

  /* محضر التنصيب P-01 */
  function installationPrint(db, f) {
    const demo = isDemo(db);
    const sections = db.sections.filter(s => s.tuteurId === f.id);
    const seances = db.seances.filter(x => x.formateurId === f.id);
    const heures = seances.reduce((a, x) => a + (Number(x.duree) || 0), 0);
    const matieres = [...new Set(seances.map(x => x.matiere))].filter(Boolean).join('، ') || '—';
    const dateInst = f.dateRecrutement || (demo ? '2020-09-01' : '........');
    return doc(db, 'P-01', 'محضر التنصيب (مكوّن دائم) — مقترح',
      kv([['المؤسسة', esc(db.settings.centre)], ['الرقم الوظيفي', esc(f.matricule || '—')],
        ['الاسم واللقب', full(f)], ['الرتبة / السلك', esc(f.grade || '—')], ['الاختصاص', esc(f.specialite || '—')],
        ['تاريخ التنصيب / التعيين', esc(dateInst)], ['نوع التعيين', esc(f.type || 'دائم')],
        ['المواد المكلف بها', esc(matieres)], ['الحجم الساعي الأسبوعي', r2(heures) + ' سا'],
        ['الفروع تحت الوصاية', sections.length ? sections.map(s => esc(s.code)).join('، ') : '—']]) +
      `<p>بعد الاطلاع على المقرر الإداري للتعيين وعلى القانون الأساسي لمستخدمي مؤسسات التكوين المهني، تم تنصيب المعني(ة) أعلاه في منصبِه(ها) بداية من تاريخ ${esc(dateInst)}، وقد وقّع على محضر التنصيب وأقرّ باستلام المهام الموكلة إليه(ها).</p>` +
      sigs('المعني(ة) بالتنصيب', 'مدير المركز'));
  }

  /* محضر بداية التربص P-03 */
  function stageStartPrint(db, sec) {
    const demo = isDemo(db);
    const membres = db.stagiaires.filter(x => x.sectionId === sec.id);
    const ens = [...new Set(db.seances.filter(x => x.sectionId === sec.id).map(x => x.formateurId))]
      .map(id => ensName(db, id)).join('، ') || '—';
    return doc(db, 'P-03', 'محضر بداية التربص — مقترح',
      kv([['الفرع', `${esc(sec.code)} — ${esc(sec.specialite)}`], ['مستوى التأهيل', esc(sec.niveau || '—')],
        ['المؤسسة المستقبلة', demo ? 'مؤسسة النجاح للكهرباء — سيدي عامر (مثال)' : '................'],
        ['التوقيت', demo ? 'الأحد إلى الخميس — 08:00 إلى 16:00 (مثال)' : '................'],
        ['تاريخ بداية التربص', sec.dateDebut || (demo ? '2027-03-01' : '................')],
        ['تاريخ نهاية التربص', sec.dateFin || (demo ? '2027-03-31' : '................')],
        ['المؤطرون', esc(ens)], ['عدد المتربصين', membres.length]]) +
      tbl(['الرقم', 'رقم التسجيل', 'الاسم واللقب', 'المستوى الدراسي', 'الملاحظات'],
        membres.map((x, i) => [i + 1, esc(x.numeroInscription), full(x), esc(x.niveauScolaire || ''), demo ? 'متابعة عادية (مثال)' : '']), Math.max(0, 8 - membres.length)) +
      '<p>حرر محضر بداية التربص التطبيقي في الوسط المهني بين المركز والمؤسسة المستقبلة أعلاه، وحدّدت فيه مدة التربص وتوقيته وشروط متابعته وتقييمه.</p>' +
      sigs('مؤطر التربص (المركز)', 'المؤسسة المستقبلة'));
  }

  function ficheStagiaire(db, s) {
    const sec = find(db, 'sections', s.sectionId);
    return doc(db, 'D-17', 'بطاقة المتربص',
      kv([['رقم التسجيل', esc(s.numeroInscription)], ['الاسم واللقب', full(s)], ['تاريخ ومكان الازدياد', `${esc(s.dateNaissance || '—')} بـ ${esc(s.lieuNaissance || '—')}`],
        ['الجنس', esc(s.sexe || '—')], ['الولاية / العنوان', `${esc(s.wilaya || '—')} — ${esc(s.adresse || '—')}`], ['الهاتف', esc(s.telephone || '—')],
        ['المستوى الدراسي', esc(s.niveauScolaire || '—')], ['آخر مؤسسة دراسية', esc(s.dernierEtablissement || '—')],
        ['الاختصاص', esc(s.specialiteSouhaitee || (sec && sec.specialite) || '—')], ['الفرع', sec ? `${esc(sec.code)} — ${esc(sec.specialite)}` : 'غير موجّه بعد'],
        ['الدورة', esc(s.cycle || '—')], ['الوضعية الحالية', esc(s.statut || '—')]]) +
      tbl(['الملف الإداري (6 وثائق)', 'الحالة', 'الملف التقني (6 وثائق)', 'الحالة'],
        (window.CATALOG.checklistStagiaireAdmin).map((a, i) => [esc(a), (s.dossierAdmin && s.dossierAdmin[a]) ? '☑ موجود' : '☐ ناقص', esc(CATALOG.checklistStagiaireTech[i] || ''), (s.dossierTech && CATALOG.checklistStagiaireTech[i] && s.dossierTech[CATALOG.checklistStagiaireTech[i]]) ? '☑ موجود' : '☐ ناقص'])) +
      sigs('رئيس مصلحة التوجيه والتكوين الحضوري والمتواصل', 'مدير المركز'));
  }
  function couvertureDossier(db, s) {
    return doc(db, 'D-21', 'واجهة ملف المتربص (التكوين الإقامي)',
      kv([['رقم التسجيل', esc(s.numeroInscription)], ['الاسم واللقب', full(s)], ['تاريخ الازدياد', esc(s.dateNaissance || '—')], ['الاختصاص المرغوب فيه', esc(s.specialiteSouhaitee || '—')], ['الفرع', secCode(db, s.sectionId)], ['الوضعية', esc(s.statut || '')]]) +
      `<p>محتوى الملف: إداري (6 وثائق) + تقني (6 وثائق) + واجهة. تفاصيل الاكتمال في بطاقة المتربص D-17.</p>` + sigs('المكلف بالملف', 'النائب التقني والبيداغوجي'));
  }
  function receptisse(db, s) {
    return doc(db, 'D-02', 'وصل إيداع ملف التسجيل',
      kv([['رقم التسجيل', esc(s.numeroInscription)], ['الاسم واللقب', full(s)], ['التخصص', esc(s.specialiteSouhaitee || '—')], ['نمط التكوين', 'حضوري'], ['الدورة', esc(s.cycle || '')]]) +
      `<p><b>الوثائق المودعة:</b> شهادة ميلاد أصلية (02)، بطاقة الحالة المدنية (02)، شهادة مدرسية، عقد التمهين المصادق عليه عند الاقتضاء (04)، صور شمسية (04)، أظرفة وطوابع بريدية مع العنوان (04)، حقوق التسجيل (${esc(db.settings.droitsInscription ?? '—')} دج — ${esc(db.settings.droitsNote || '')}).</p>` +
      sigs('الموظف المستلم (الختم والتوقيع)', 'المترشح'));
  }
  function attestationInscription(db, s) {
    const sec = find(db, 'sections', s.sectionId);
    return doc(db, 'D-06', 'شهادة التسجيل',
      `<p>يشهد مدير المركز أن <b>${full(s)}</b> المولود(ة) بتاريخ ${esc(s.dateNaissance || '........')} بـ ${esc(s.lieuNaissance || '........')} مسجل(ة) تحت رقم <b>${esc(s.numeroInscription)}</b> في اختصاص <b>${esc(s.specialiteSouhaitee || (sec && sec.specialite) || '........')}</b>${sec ? ` فرع ${esc(sec.code)} (مستوى التأهيل: ${esc(sec.niveau)}، من ${esc(sec.dateDebut || '...')} إلى ${esc(sec.dateFin || '...')})` : ''}، دورة ${esc(s.cycle || '........')}، نمط التكوين الحضوري.</p><p>حرر بـ ${esc(db.settings.centre)} يوم: ${blankDay(db)}</p>` +
      sigs('مدير المركز', 'رئيس مصلحة التوجيه والتكوين الحضوري والمتواصل'));
  }
  function certificatScolarite(db, s) {
    const sec = find(db, 'sections', s.sectionId);
    return doc(db, 'D-18', 'الشهادة المدرسية',
      `<p>يشهد مدير المركز أن المتربص(ة) <b>${full(s)}</b> رقم التسجيل <b>${esc(s.numeroInscription)}</b> يدرس(تدرس) فعلياً في اختصاص ${esc((sec && sec.specialite) || s.specialiteSouhaitee || '........')} ${sec ? `فرع ${esc(sec.code)}` : ''} خلال السنة التكوينية ${esc(db.settings.annee)}، ووضعيته الحالية: ${esc(s.statut || 'في التكوين')}.</p><p>سلمت بطلب من المعني(ة) يوم: ${blankDay(db)}</p>` +
      sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function ouvertureSection(db, sec) {
    const membres = db.stagiaires.filter(x => x.sectionId === sec.id);
    const filles = membres.filter(x => x.sexe === 'أنثى').length;
    const handi = membres.filter(x => x.handicap === 'نعم').length;
    const etr = membres.filter(x => x.etranger === 'نعم').length;
    return doc(db, 'D-07', 'محضر فتح الفرع + قائمة المتربصين المدمجين',
      kv([['رقم الفرع', esc(sec.code)], ['الاختصاص', esc(sec.specialite)], ['مستوى التأهيل', esc(sec.niveau)], ['نمط تنظيم/تسيير التكوين', esc(sec.mode || 'حضوري')],
        ['تاريخ بداية التكوين', esc(sec.dateDebut)], ['تاريخ نهاية التكوين', esc(sec.dateFin)], ['القاعة / الورشة', esc(sec.salle || '—')],
        ['الأستاذ الوصي على الفرع', ensName(db, sec.tuteurId)], ['عدد المتربصين', membres.length], ['منهم بنات', filles], ['منهم ذوو إعاقة', handi], ['منهم أجانب', etr]]) +
      tbl(['الرقم', 'رقم التسجيل', 'الاسم واللقب', 'تاريخ ومكان الازدياد', 'المستوى الدراسي', 'العنوان'],
        membres.map((x, i) => [i + 1, esc(x.numeroInscription), full(x), `${esc(x.dateNaissance || '')} — ${esc(x.lieuNaissance || '')}`, esc(x.niveauScolaire || ''), esc(x.adresse || '')]), Math.max(0, 8 - membres.length)) +
      sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function ficheFormateur(db, f) {
    const items = f.type === 'متعاقد' ? CATALOG.checklistEnsContractuel : CATALOG.checklistEnsPermanent;
    const liste = (f.type === 'متعاقد' ? CATALOG.checklistEnsContractuel : CATALOG.checklistEnsPermanent);
    const seances = db.seances.filter(x => x.formateurId === f.id);
    const heures = seances.reduce((a, x) => a + (Number(x.duree) || 0), 0);
    const visites = db.visites.filter(x => x.formateurId === f.id).length;
    return doc(db, 'D-12', 'بطاقة معلومات الأستاذ' + (f.type === 'دائم' ? ' — ملف المكوّن الدائم' : ''),
      kv([['الاسم واللقب', full(f)], ['الرقم الوظيفي (Matricule)', esc(f.matricule || '—')], ['الاختصاص', esc(f.specialite)], ['النوع', esc(f.type || '')],
        ['الرتبة / السلك', esc(f.grade || '—')], ['تاريخ التعيين', esc(f.dateRecrutement || '—')], ['الهاتف', esc(f.telephone || '—')], ['البريد الإلكتروني', esc(f.email || '—')],
        ['الحجم الساعي الأسبوعي الحالي', r2(heures) + ' سا'], ['الحجم المستهدف', r2(f.chargeCible || db.settings.chargeHebdoFormateur) + ' سا'], ['عدد الزيارات المسجلة', visites]]) +
      `<h3>محتويات الملف (${f.type === 'متعاقد' ? '7 وثائق' : '12 وثيقة'})</h3>` +
      tbl(['الوثيقة', 'الحالة'], liste.map(it => [esc(it), (f.dossier && f.dossier[it]) ? '☑ متوفر' : '☐ ناقص'])) +
      sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function emploiIndividuel(db, f) {
    const seances = db.seances.filter(x => x.formateurId === f.id);
    const total = seances.reduce((a, x) => a + (Number(x.duree) || 0), 0);
    return doc(db, 'D-15', 'الجدول التوزيع الزمني الفردي للأستاذ',
      kv([['الأستاذ', full(f)], ['الاختصاص', esc(f.specialite)], ['الحجم الأسبوعي', r2(total) + ' سا (المستهدف: ' + r2(f.chargeCible || db.settings.chargeHebdoFormateur) + ' سا)'], ['السنة التكوينية', esc(db.settings.annee)]]) +
      tbl(['اليوم', 'من', 'إلى', 'المدة (سا)', 'المادة', 'الفرع', 'القاعة', 'النوع'], seances.map(x => [esc(x.jour), esc(x.heureDebut), esc(x.heureFin), r2(x.duree), esc(x.matiere), secCode(db, x.sectionId), esc(x.salle || ''), esc(x.typeSeance || 'عادية')])) +
      sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function volumeHoraire(db) {
    const rows = db.formateurs.map(f => {
      const ss = db.seances.filter(x => x.formateurId === f.id);
      const t = ss.reduce((a, x) => a + (Number(x.duree) || 0), 0);
      const cible = Number(f.chargeCible) || Number(db.settings.chargeHebdoFormateur) || 27;
      return [full(f), esc(f.specialite), esc(f.type || ''), ss.length + ' حصة', r2(t) + ' سا', r2(cible) + ' سا', t >= cible ? 'مكتمل' : 'في حدود ' + r2(t / cible * 100) + ' ٪'];
    });
    return doc(db, 'D-14', 'مخطط الحجم الساعي للمكونين',
      `<p>الحجم المرجعي الأسبوعي للمتربص: أشغال تطبيقية ${esc(db.settings.chargeTP)} سا، أنشطة تطبيقية موجهة ${esc(db.settings.chargeTA)} سا. الحجم الأسبوعي للأستاذ في نموذج الجدول الفردي بالدليل: ${esc(db.settings.chargeHebdoFormateur)} سا.</p>` +
      tbl(['الأستاذ', 'الاختصاص', 'النوع', 'الحصص', 'المجموع', 'المستهدف', 'الحالة'], rows, 4) + sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function emploiGeneral(db, form) {
    let body = kv([['السنة التكوينية', esc(db.settings.annee)], ['عدد الحصص المبرمجة', db.seances.length]]);
    for (const j of CATALOG.joursSemaine) {
      const ss = db.seances.filter(x => x.jour === j);
      if (!ss.length) continue;
      body += `<h3>${esc(j)}</h3>` + tbl(['من', 'إلى', 'المادة', 'الفرع', 'الأستاذ', 'القاعة'], ss.map(x => [esc(x.heureDebut), esc(x.heureFin), esc(x.matiere), secCode(db, x.sectionId), ensName(db, x.formateurId), esc(x.salle || '')]));
    }
    if (!db.seances.length) body += `<p>لا توجد حصص مبرمجة بعد. أضف الحصص من صفحة «الجدول الزمني والحجم الساعي».</p>`;
    return doc(db, form ? form.code : 'D-29/D-31', form ? form.title : 'الجدول الزمني العام للمواد / التوزيع الزمني الأسبوعي', body + sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function salles(db) {
    return doc(db, 'D-28', 'جدول التوزيع العام للحجرات',
      tbl(['الفرع', 'الاختصاص', 'القاعة / الورشة', 'الأستاذ الوصي', 'العدد الحالي', 'السعة القصوى'],
        db.sections.map(s => [esc(s.code), esc(s.specialite), esc(s.salle || '—'), ensName(db, s.tuteurId), db.stagiaires.filter(x => x.sectionId === s.id).length, fnum(s.capaciteMax)]), 3) +
      sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function planVisites(db) {
    const mois = ['سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر', 'جانفي', 'فيفري', 'مارس', 'أفريل', 'ماي', 'جوان'];
    const rows = db.formateurs.map(f => {
      const vs = db.visites.filter(v => v.formateurId === f.id);
      return [full(f), ...mois.map(m => {
        const idx = mois.indexOf(m); const moisNum = idx < 5 ? idx + 9 : idx - 4;
        return vs.some(v => { const mm = Number(String(v.date || '').slice(5, 7)); return mm === moisNum; }) ? '☑' : '☐';
      })];
    });
    return doc(db, 'D-09', 'مخطط الزيارات البيداغوجية للأساتذة', tbl(['الأستاذ', ...mois], rows, 3) + `<p>الهدف: زيارة بيداغوجية واحدة على الأقل لكل أستاذ في كل سداسي (تغطية 100٪).</p>` + sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function noteVisite(db, v) {
    const f = find(db, 'formateurs', v.formateurId);
    return doc(db, 'D-38', 'مذكرة الزيارة البيداغوجية',
      kv([['الأستاذ الزائر', esc(v.visiteur || 'النائب التقني والبيداغوجي')], ['الأستاذ المزار', ensName(db, v.formateurId)], ['الفرع', secCode(db, v.sectionId)], ['التاريخ', esc(v.date)], ['النوع', esc(v.type || '')], ['النقطة (إن قيّمت)', fnum(v.note)]]) +
      `<p><b>التقدير:</b> ${esc(v.appreciation || '—')}</p><p><b>التوصيات:</b> ${esc(v.recommandations || '—')}</p>` +
      sigs('النائب التقني والبيداغوجي', 'الأستاذ المزار'));
  }
  /* كشف الحضور السنوي للأستاذ — جدول شهري × أسابيع 1-5
   * برموز الدليل: ح حاضر، ع عطلة، م مريض، غ غياب. يُبنى من سجلات الحضور. */
  function cardax(db, f) {
    const pres = db.presences.filter(p => p.typePersonne === 'مكوّن' && p.formateurId === f.id);
    const codeOf = p => {
      if (p.present === 'حاضر') return 'ح';
      if (p.present === 'مرض') return 'م';
      if (p.present === 'عطلة') return 'ع';
      if (p.present === 'غياب' || p.present === 'غائب') {
        const m = String(p.motif || '');
        if (/مرض|طبيب|شهادة طبية/.test(m)) return 'م';
        if (/عطلة|عيد|رسمية/.test(m)) return 'ع';
        return 'غ';
      }
      return 'غ';
    };
    const priority = { 'غ': 4, 'م': 3, 'ع': 2, 'ح': 1 };
    const mois = [['سبتمبر', 9], ['أكتوبر', 10], ['نوفمبر', 11], ['ديسمبر', 12], ['جانفي', 1], ['فيفري', 2], ['مارس', 3], ['أفريل', 4], ['ماي', 5], ['جوان', 6]];
    const rows = mois.map(([label, num]) => {
      const cells = { 1: '', 2: '', 3: '', 4: '', 5: '' };
      let absences = 0;
      pres.filter(p => Number(String(p.date || '').slice(5, 7)) === num).forEach(p => {
        const day = Number(String(p.date).slice(8, 10)) || 1;
        const week = Math.min(5, Math.max(1, Math.ceil(day / 7)));
        const code = codeOf(p);
        if (!cells[week] || priority[code] > priority[cells[week]]) cells[week] = code;
      });
      [1, 2, 3, 4, 5].forEach(w => { if (cells[w] === 'غ' || cells[w] === 'م') absences++; });
      return [label, cells[1], cells[2], cells[3], cells[4], cells[5], absences, ''];
    });
    const sections = [...new Set(db.seances.filter(x => x.formateurId === f.id).map(x => x.sectionId))]
      .map(id => secCode(db, id)).join('، ') || '—';
    const note = 'الرموز: ح: حاضر، ع: عطلة، م: مريض، غ: غياب. مجموع الغيابات = مجموع رمزي غ وم في الشهر.';
    return doc(db, 'D-41', 'كشف الحضور السنوي للأستاذ',
      kv([['الأستاذ', full(f)], ['الاختصاص', esc(f.specialite)], ['السنة الدراسية', esc(db.settings.annee || '........')], ['الفروع المدرَّسة', sections]]) +
      tbl(['الشهر', 'الأسبوع 1', 'الأسبوع 2', 'الأسبوع 3', 'الأسبوع 4', 'الأسبوع 5', 'مجموع الغيابات', 'الملاحظات'], rows) +
      `<div class="note">${esc(note)}</div>` +
      sigs('إمضاء الأستاذ', 'النائب التقني والبيداغوجي'));
  }
  function heuresSup(db) {
    const ss = db.seances.filter(x => x.typeSeance === 'إضافية');
    const by = {};
    ss.forEach(x => { by[x.formateurId] = (by[x.formateurId] || 0) + (Number(x.duree) || 0); });
    return doc(db, 'D-40', 'بطاقة تسجيل الساعات الإضافية',
      tbl(['الأستاذ', 'اليوم', 'المادة', 'الفرع', 'المدة (سا)'], ss.map(x => [ensName(db, x.formateurId), esc(x.jour), esc(x.matiere), secCode(db, x.sectionId), r2(x.duree)]), 3) +
      (Object.keys(by).length ? `<p><b>المجموع لكل أستاذ:</b> ${Object.entries(by).map(([id, t]) => `${ensName(db, id)}: ${r2(t)} سا`).join(' — ')}</p>` : '<p>لا توجد ساعات إضافية مسجلة (حصص «إضافية» في الجدول الزمني).</p>') +
      sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function suiviPrint(db) {
    return doc(db, 'D-32', 'بطاقة متابعة تطبيق البرنامج',
      tbl(['الفرع', 'المادة', 'السداسي', 'الحصص (منجزة/مبرمجة)', 'التمارينات (منجزة/مبرمجة)', 'نسبة الإنجاز', 'غيابات الأستاذ', 'المادة الأولية/التجهيز'],
        db.suivi.map(x => { const p = Number(x.seancesPrevues) > 0 ? r2(Number(x.seancesRealisees || 0) / Number(x.seancesPrevues) * 100) + ' ٪' : '—'; return [secCode(db, x.sectionId), esc(x.matiere), esc(x.semestre), `${fnum(x.seancesRealisees)}/${fnum(x.seancesPrevues)}`, `${fnum(x.exercicesRealises)}/${fnum(x.exercicesPrevus)}`, p, fnum(x.absencesEnseignant), esc(x.materiel || '')]; }), 3) +
      sigs('النائب التقني والبيداغوجي', 'الأستاذ الوصي'));
  }
  function programmesFormels(db) {
    const map = {};
    db.suivi.forEach(x => { const k = x.matiere + '|' + x.semestre; if (!map[k]) map[k] = { m: x.matiere, sem: x.semestre, prev: 0, real: 0 }; map[k].prev += Number(x.seancesPrevues) || 0; map[k].real += Number(x.seancesRealisees) || 0; });
    return doc(db, 'D-30', 'البرنامج الشكلي للمواد',
      `<p>مثال الدليل: مادة تمهين سداسي أول 48 سا = 6×4×2، سداسي ثانٍ 32 سا = 4×4×2، المجموع 80 سا. تُبنى الأرقام أدناه من بطاقات متابعة البرنامج المسجلة.</p>` +
      tbl(['المادة', 'السداسي', 'الساعات المبرمجة', 'الساعات المنجزة'], Object.values(map).map(x => [esc(x.m), esc(x.sem), x.prev, x.real]), 4) +
      sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function equipementsPrint(db) {
    return doc(db, 'D-34', 'قائمة التجهيزات التقنية البيداغوجية',
      tbl(['الرمز', 'التعيين', 'الاختصاص', 'المموّل', 'تاريخ الاستلام', 'الحالة', 'مكان التثبيت'],
        db.equipements.map(e => [esc(e.code), esc(e.designation), esc(e.specialite || ''), esc(e.fournisseur || ''), esc(e.dateReception || ''), esc(e.etat || ''), esc(e.lieuInstallation || '')]), 3) +
      sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function maintenancePrint(db, form) {
    return doc(db, form ? form.code : 'D-35/D-62', form ? form.title : 'بطاقة الصيانة الوقائية والعلاجية / قوائم الصيانة الوقائية للمقرات',
      tbl(['التاريخ', 'التجهيز', 'النوع', 'الوصف', 'التقني', 'التكلفة (دج)', 'الحالة'],
        db.maintenances.map(m => [esc(m.date), esc((find(db, 'equipements', m.equipementId) || {}).designation || m.equipementId || ''), esc(m.type), esc(m.description), esc(m.technicien || ''), fnum(m.cout), esc(m.statut || '')]), 4) +
      `<p>الصيانة الوقائية تشمل: نوافذ/أبواب/أقفال، تهوية وإنارة وتكييف، أمن وإطفاء.</p>` + sigs('النائب التقني والبيداغوجي', 'المقتصد'));
  }
  function certificatConformite(db) {
    return doc(db, 'D-37', 'شهادة المطابقة',
      `<p>نشهد أن التجهيزات المدرجة في قائمة التجهيزات التقنية البيداغوجية (D-34) مطابقة للبرامج المبرمجة، وحالتها الحالية كما يلي:</p>` +
      tbl(['الرمز', 'التعيين', 'الحالة', 'مكان التثبيت'], db.equipements.map(e => [esc(e.code), esc(e.designation), esc(e.etat), esc(e.lieuInstallation || '')]), 3) +
      `<p>حرر بـ ${esc(db.settings.centre)} يوم: ${blankDay(db)}</p>` + sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function semestreAvg(db, stagiaireId, semestre) {
    const evs = db.evaluations.filter(e => e.stagiaireId === stagiaireId && (!semestre || e.semestre === semestre) && (e.moyFinale != null));
    if (!evs.length) return null;
    const den = evs.reduce((a, e) => a + (Number(e.coefficient) || 1), 0);
    return den ? evs.reduce((a, e) => a + (Number(e.moyFinale) * (Number(e.coefficient) || 1)), 0) / den : null;
  }
  function releveNotes(db, s) {
    const evs = db.evaluations.filter(e => e.stagiaireId === s.id);
    const sems = [...new Set(evs.map(e => e.semestre))];
    let body = kv([['الاسم واللقب', full(s)], ['رقم التسجيل', esc(s.numeroInscription)], ['الاختصاص', esc(s.specialiteSouhaitee || '')], ['الفرع', secCode(db, s.sectionId)]]);
    if (!evs.length) body += '<p>لا توجد تقييمات مسجلة لهذا المتربص بعد.</p>';
    sems.forEach(sem => {
      const list = evs.filter(e => e.semestre === sem);
      body += `<h3>${esc(sem)} — المعدل الفصلي المرجح: ${r2(semestreAvg(db, s.id, sem))} /20</h3>` +
        tbl(['المادة', 'المعامل', 'مراقبة 1', 'مراقبة 2', 'الشامل', 'معدل المادة', 'الاستدراك (/40)', 'المعدل النهائي', 'الأستاذ'],
          list.map(e => [esc(e.matiere), fnum(e.coefficient), fnum(e.m1), fnum(e.m2), fnum(e.examen), r2(e.moyMatiere), fnum(e.rattrapage), r2(e.moyFinale), ensName(db, e.enseignantId)]));
    });
    body += `<p class="muted">معدل المادة = (مراقبة1 + مراقبة2 + الشامل) ÷ ${esc(db.settings.diviseurMoyenne)} — ${esc(db.settings.diviseurNote || '')}</p>`;
    return doc(db, 'D-49', 'كشف النقاط', body + sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function releveParcours(db, s) {
    const evs = db.evaluations.filter(e => e.stagiaireId === s.id);
    const sems = [...new Set(evs.map(e => e.semestre))];
    const memos = db.memoires.filter(m => m.stagiaireId === s.id);
    const avgs = sems.map(sem => semestreAvg(db, s.id, sem)).filter(v => v != null);
    const gen = avgs.length ? avgs.reduce((a, b) => a + b, 0) / avgs.length : null;
    return doc(db, 'D-50', 'كشف النقاط لمسار التكوين',
      kv([['الاسم واللقب', full(s)], ['رقم التسجيل', esc(s.numeroInscription)], ['الاختصاص', esc(s.specialiteSouhaitee || '')], ['فترة التكوين', `${esc((find(db, 'sections', s.sectionId) || {}).dateDebut || '...')} إلى ${esc((find(db, 'sections', s.sectionId) || {}).dateFin || '...')}`]]) +
      tbl(['السداسي', 'المعدل الفصلي المرجح (/20)'], sems.map(sem => [esc(sem), r2(semestreAvg(db, s.id, sem))])) +
      `<p>المعدل العام للسداسيات: <b>${r2(gen)} /20</b>${memos.length ? ` — معدل مذكرة نهاية التكوين (مؤشر توضيحي): ${r2(memos[0].indicateurMemoire20)} /20` : ''}</p><p>يُمنح هذا الكشف عند الطلب المبرر.</p>` +
      sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function formulaireEvaluation(db, matiere, sectionId, semestre, form) {
    const demo = isDemo(db);
    let evs = db.evaluations.filter(e => (!matiere || e.matiere === matiere) && (!sectionId || e.sectionId === sectionId) && (!semestre || e.semestre === semestre));
    let mat = matiere || '';
    if (!mat && evs.length) {
      mat = evs[0].matiere || '';
      evs = evs.filter(e => e.matiere === mat);
    }
    const semLabel = semestre || (evs[0] && evs[0].semestre) || (demo ? 'السداسي 1 (مثال)' : '........');
    const secId = sectionId || (evs[0] && evs[0].sectionId);
    const ens = evs.length ? ensName(db, evs[0].enseignantId) : '—';
    return doc(db, form ? form.code : 'D-47', form ? form.title : 'استمارة التقييم السداسي',
      kv([['المادة', esc(mat || (demo ? 'الخوارزميات (مثال)' : '........'))], ['الفرع', secId ? secCode(db, secId) : (demo ? secCode(db, (demoSection(db) || {}).id) : '........')], ['السداسي', esc(semLabel)], ['الأستاذ', esc(ens)]]) +
      tbl(['الرقم', 'الاسم واللقب', 'مراقبة 1 (/20)', 'مراقبة 2 (/20)', 'الشامل (/20)', 'المجموع', 'المعدل (/20)', 'الملاحظات'],
        evs.map((e, i) => [i + 1, stagName(db, e.stagiaireId), fnum(e.m1), fnum(e.m2), fnum(e.examen), (e.m1 != null && e.m2 != null && e.examen != null) ? r2(Number(e.m1) + Number(e.m2) + Number(e.examen)) : '—', r2(e.moyMatiere), esc(e.appreciation || '')]), Math.max(0, 8 - evs.length)) +
      `<p>المعدل = (مراقبة1 + مراقبة2 + الشامل) ÷ ${esc(db.settings.diviseurMoyenne)} (ويُحسب بالمعاملات حسب القرار الساري).</p>` + sigs('الأستاذ', 'النائب التقني والبيداغوجي'));
  }
  function pvDeliberation(db, sectionId, semestre, form) {
    const demo = isDemo(db);
    const sec = find(db, 'sections', sectionId);
    const stagiaires = db.stagiaires.filter(x => x.sectionId === sectionId);
    const dels = db.deliberations.filter(d => d.sectionId === sectionId && (!semestre || d.semestre === semestre));
    const counts = { 'ناجح': 0, 'مستدرك': 0, 'راسب': 0, 'مفصول': 0 };
    dels.forEach(d => { if (counts[d.decision] != null) counts[d.decision]++; });
    const rows = stagiaires.map((s, i) => {
      const avg = semestreAvg(db, s.id, semestre);
      const del = dels.find(d => d.stagiaireId === s.id);
      return [i + 1, esc(s.numeroInscription), full(s), esc(s.dateNaissance || ''), esc(s.lieuNaissance || ''), r2(avg), del ? esc(del.decision) : '—', esc((del && del.notes) || '')];
    });
    return doc(db, form ? form.code : 'D-51/D-54/D-59', (form ? form.title : 'محضر لجنة مداولات التقييم') + (semestre ? ' — ' + semestre : ''),
      kv([['الفرع', sec ? `${esc(sec.code)} — ${esc(sec.specialite)}` : '........'], ['مستوى التأهيل', sec ? esc(sec.niveau) : '........'], ['فترة التكوين', `${esc(sec && sec.dateDebut || '...')} إلى ${esc(sec && sec.dateFin || '...')}`], ['عدد المتكونين', stagiaires.length], ['منهم بنات', stagiaires.filter(x => x.sexe === 'أنثى').length], ['الناجحون', counts['ناجح']], ['المستدركون', counts['مستدرك']], ['الراسبون', counts['راسب']], ['المفصولون', counts['مفصول']]]) +
      tbl(['الرقم', 'رقم التسجيل', 'الاسم واللقب', 'تاريخ الازدياد', 'مكان الازدياد', 'المعدل الفصلي (/20)', 'قرار اللجنة', 'الملاحظات'], rows, Math.max(0, 6 - rows.length)) +
      `<p>أعضاء لجنة المداولات: ${demo ? '(مثال) رئيس المجلس التنسيقي الولائي — النائب التقني والبيداغوجي — أستاذ التخصص — مدير المركز.' : '(الوظيفة، الصفة، الإمضاء) — رئيس المجلس التنسيقي الولائي — رئيس اللجنة.'} حرر في: ${blankDay(db)}</p>` +
      sigs('رئيس لجنة المداولات', 'مدير المركز'));
  }
  function pvRattrapage(db, form) {
    const demo = isDemo(db);
    const evs = db.evaluations.filter(e => e.rattrapage != null);
    const table = tbl(['المتربص', 'المادة', 'المعامل', 'المعدل الأول', 'نقطة الاستدراك (/40)', 'المعدل النهائي', 'القرار المقترح'],
      evs.map(e => [stagName(db, e.stagiaireId), esc(e.matiere), fnum(e.coefficient), r2(e.moyMatiere), fnum(e.rattrapage), r2(e.moyFinale), esc(e.decisionSuggeree || '')]), 4);
    const code = form ? form.code : 'D-52/D-53/P-04';
    const title = form ? form.title : 'محاضر وبطاقات نتائج الامتحان الاستدراكي';
    const nb = evs.length;
    const nbAdmis = evs.filter(e => e.decisionSuggeree === 'ناجح').length;
    const head = code === 'D-52'
      ? kv([['المؤسسة', esc(db.settings.centre)], ['السنة التكوينية', esc(db.settings.annee || '')], ['عدد المواد المعنية', nb], ['عدد الناجحين بعد الاستدراك', nbAdmis], ['عدد الذين لم يستوفوا', Math.max(0, nb - nbAdmis)], ['تاريخ المداولات', demo ? '2027-02-05 (مثال)' : '........']])
      : kv([['المؤسسة', esc(db.settings.centre)], ['السنة التكوينية', esc(db.settings.annee || '')], ['دورة الاستدراك', demo ? 'فيفري 2027 (مثال)' : '........'], ['عدد المواد المعنية', nb], ['ملاحظة', 'المعدل النهائي = (المعدل الأول + نقطة الاستدراك ÷ 2) ÷ 2 (مثال)']]);
    return doc(db, code, title,
      head + table +
      `<p>${esc(db.settings.rattrapageNote || '')}</p>` + sigs('رئيس لجنة المداولات', 'النائب التقني والبيداغوجي'));
  }
  function certificatReussite(db, s, semestre, avg) {
    const del = db.deliberations.find(d => d.stagiaireId === s.id && d.decision === 'ناجح' && (!semestre || d.semestre === semestre));
    const a = avg != null ? avg : (del ? del.moyenne : semestreAvg(db, s.id, semestre));
    return doc(db, 'D-20', 'شهادة نجاح السداسي',
      `<p>يشهد مدير المركز أن المتربص(ة) <b>${full(s)}</b> رقم التسجيل <b>${esc(s.numeroInscription)}</b> في اختصاص ${esc(s.specialiteSouhaitee || '')} قد اجتاز(ت) بنجاح ${esc(semestre || 'السداسي')} بمعدل <b>${r2(a)} /20</b>، حسب محضر لجنة المداولات.</p>` +
      (del && del.decision !== 'ناجح' ? `<p><b>تنبيه:</b> قرار اللجنة المسجل لهذا السداسي هو «${esc(del.decision)}» — تحقق قبل التسليم.</p>` : '') +
      `<p>حرر يوم: ${blankDay(db)}</p>` + sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function controleContinu(db, sectionId, semestre) {
    const evs = db.evaluations.filter(e => (!sectionId || e.sectionId === sectionId) && (!semestre || e.semestre === semestre));
    const byS = {};
    evs.forEach(e => { (byS[e.stagiaireId] = byS[e.stagiaireId] || []).push(e); });
    return doc(db, 'D-55', 'بطاقة تقييم المراقبة المستمرة',
      tbl(['المتربص', 'عدد المواد', 'معدل المراقبة المستمرة المرجح (/20)', 'الملاحظة'],
        Object.entries(byS).map(([id, list]) => { const den = list.reduce((a, e) => a + (Number(e.coefficient) || 1), 0); const avg = den ? list.reduce((a, e) => a + (Number(e.moyMatiere || 0) * (Number(e.coefficient) || 1)), 0) / den : null; return [stagName(db, id), list.length, r2(avg), 'المعدل = (م1+م2+شامل) ÷ القاسم، مرجحاً بالمعاملات']; }), 4) +
      sigs('الأستاذ', 'النائب التقني والبيداغوجي'));
  }
  function memoireCard(db, m, form) {
    const s = find(db, 'stagiaires', m.stagiaireId);
    const code = form ? form.code : 'D-57/D-58';
    const title = form ? form.title : 'بطاقة تقييم المذكرة — المستوى الخامس';
    const head = kv([['المتربص', s ? full(s) : ''], ['رقم التسجيل', s ? esc(s.numeroInscription) : ''], ['الاختصاص', esc(s && s.specialiteSouhaitee || '')], ['الفرع', s ? secCode(db, s.sectionId) : '—'], ['موضوع المذكرة', esc(m.sujet)], ['تاريخ المناقشة', esc(m.dateSoutenance || '')], ['الدورة', esc(m.session || db.settings.annee)], ['المؤطر', esc(m.encadreur || '—')], ['المصحح', esc(m.correcteur || '—')]]);
    const presSum = Number(m.presExpression || 0) + Number(m.presSupports || 0) + Number(m.presTermes || 0) + Number(m.presPlan || 0);
    const questSum = Number(m.questSituation || 0) + Number(m.questReponses || 0);
    let body;
    if (code === 'D-57') {
      body = tbl(['بند تقييم محتوى المذكرة', 'العلامة القصوى', 'العلامة الممنوحة'], [
        ['الشكل: استعمال المخطط والترقيم والفهرس', 1, r2(m.formeUtilisation)],
        ['الشكل: نوعية الخط', 1, r2(m.formePolice)],
        ['الشكل: العبارات والأخطاء والمصطلحات التقنية', 1.5, r2(m.formeTermes)],
        ['الشكل: الوثائق المنجزة', 1.5, r2(m.formeDocs)],
        ['المضمون: اختيار الموضوع', 3, r2(m.fondChoix)],
        ['المضمون: الملاءمة التقنية والوضوح', 3, r2(m.fondClarite)],
        ['المضمون: تقديم الأخطاء', 3, r2(m.fondErreurs)],
        ['المضمون: إثراء الاقتراح', 3, r2(m.fondEnrichissement)],
        ['المضمون: احترام المقاييس والقوانين', 3, r2(m.fondNormes)],
        ['مجموع المعايير الشكلية (من 5)', 5, '<b>' + r2(m.scoreForme) + '</b>'],
        ['مجموع المعايير المضمونية (من 15)', 15, '<b>' + r2(m.scoreFond) + '</b>'],
        ['مجموع محتوى المذكرة (/20)', 20, '<b>' + r2(m.scoreContenu) + '</b>']
      ]);
    } else if (code === 'D-58') {
      body = tbl(['بند تقييم عرض ومناقشة المذكرة', 'العلامة القصوى', 'العلامة الممنوحة'], [
        ['العرض: التعبير', 4, r2(m.presExpression)],
        ['العرض: استعمال الدعائم', 4, r2(m.presSupports)],
        ['العرض: مصطلحات واضحة ودقيقة', 4, r2(m.presTermes)],
        ['العرض: تقديم مخطط عمل ومتابعته', 4, r2(m.presPlan)],
        ['الأسئلة: وضعية العملية داخل المؤسسة', 12, r2(m.questSituation)],
        ['الأسئلة: الإجابة على الأسئلة', 12, r2(m.questReponses)],
        ['مجموع العرض والمناقشة (/40)', 40, '<b>' + r2(m.scorePresentation) + '</b>'],
        ['مؤشر المذكرة التوضيحي على 20', 20, r2(m.indicateurMemoire20)]
      ]);
    } else {
      body = tbl(['البند', 'العلامة'],
        [['المعايير الشكلية (من 5)', r2(m.scoreForme)], ['المعايير المضمونية (من 15)', r2(m.scoreFond)], ['مجموع محتوى المذكرة (/20)', '<b>' + r2(m.scoreContenu) + '</b>'],
        ['معايير العرض (من 16)', r2(presSum)],
        ['معايير الأسئلة (من 24)', r2(questSum)],
        ['مجموع العرض والمناقشة (/40)', '<b>' + r2(m.scorePresentation) + '</b>'],
        ['مؤشر المذكرة التوضيحي على 20', r2(m.indicateurMemoire20)]]);
    }
    return doc(db, code, title,
      head + body +
      `<p>تفصيل المعايير: الشكل 5 (استعمال 1، خط 1، عبارات 1.5، وثائق 1.5)؛ المضمون 15 (موضوع 3، وضوح 3، أخطاء 3، إثراء 3، مقاييس 3)؛ العرض 16 (تعبير 4، دعائم 4، مصطلحات 4، مخطط 4)؛ الأسئلة 24 (وضعية 12، إجابة 12).</p>` +
      sigs('رئيس اللجنة / المصحح', 'المؤطر'));
  }
  function memoiresPrint(db) {
    return doc(db, 'D-56', 'نتائج السداسي الأخير للمستوى الخامس — تقييم المذكرة',
      tbl(['رقم التسجيل', 'الاسم واللقب', 'موضوع المذكرة', 'محتوى المذكرة (/20)', 'عرض المذكرة (/40)', 'مؤشر توضيحي (/20)'],
        db.memoires.map(m => { const s = find(db, 'stagiaires', m.stagiaireId); return [s ? esc(s.numeroInscription) : '', s ? full(s) : '', esc(m.sujet), r2(m.scoreContenu), r2(m.scorePresentation), r2(m.indicateurMemoire20)]; }), 3) +
      sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function graphiqueSection(db, sectionId, semestre) {
    const stagiaires = db.stagiaires.filter(x => !sectionId || x.sectionId === sectionId);
    const rows = stagiaires.map(s => [full(s), r2(semestreAvg(db, s.id, semestre))]);
    const vals = rows.map(r => parseFloat(String(r[1]).replace(',', '.'))).filter(v => !isNaN(v));
    const avgSec = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    return doc(db, 'D-60', 'مخطط تقييم المتربص / الفرع',
      kv([['الفرع', sectionId ? secCode(db, sectionId) : 'كل الفروع'], ['السداسي', esc(semestre || '........')], ['المعدل العام للفرع', r2(avgSec) + ' /20'], ['صيغة معدل الفرع', 'مجموع معدلات المتربصين ÷ عدد المتربصين']]) +
      tbl(['المتربص', 'المعدل الفصلي (/20)'], rows) +
      `<p>يُرسم المنحنى البياني الفردي والجماعي على الورق المليمتري أو يُستخرج من جدول البيانات. ملاحظة الدليل (D-59) تذكر المعدل العام للمتربص = (م1+م2+إش) ÷ 4 بينما استمارة التقييم D-45 تذكر ÷ 3 — القاسم الحالي في الإعدادات: ${esc(db.settings.diviseurMoyenne)}.</p>` +
      sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function indicateurs(db, form) {
    const total = db.stagiaires.length;
    const orient = db.stagiaires.filter(x => x.sectionId).length;
    const abandon = db.stagiaires.filter(x => ['مفصول', 'منسحب', 'محول'].includes(x.statut)).length;
    const dels = db.deliberations;
    const suivis = db.suivi;
    const progPrev = suivis.reduce((a, x) => a + (Number(x.seancesPrevues) || 0), 0);
    const progReal = suivis.reduce((a, x) => a + (Number(x.seancesRealisees) || 0), 0);
    return doc(db, form ? form.code : 'D-08 + مؤشرات 3.5', form ? form.title : 'مخططات الإدماج والتسرب ومؤشرات الأداء',
      tbl(['المؤشر', 'العدد', 'النسبة', 'الهدف الاسترشادي'],
        [['المسجلون', total, '100 ٪', '—'],
        ['المدمجون في الفروع', orient, pct(orient, total), '≥ 90 ٪'],
        ['المتسربون/المفصولون/المحولون', abandon, pct(abandon, total), 'التسرب ≤ 10 ٪'],
        ['الناجحون (مداولات مسجلة)', dels.filter(d => d.decision === 'ناجح').length, pct(dels.filter(d => d.decision === 'ناجح').length, dels.length), '≥ 85 ٪'],
        ['إنجاز البرامج (حصص)', `${progReal}/${progPrev}`, pct(progReal, progPrev), '≥ 90 ٪'],
        ['تغطية الزيارات', db.visites.length + ' زيارة', db.formateurs.length ? pct(new Set(db.visites.map(v => v.formateurId)).size, db.formateurs.length) : '—', '100 ٪ أستاذ/سداسي']]) +
      `<p>أي انحراف يفوق 10٪ عن الهدف يستلزم خطة تصحيح مكتوبة خلال أسبوعين (آلية المتابعة في الخطة 3.5). تُراجع هذه المؤشرات في الاجتماع التنسيقي الشهري.</p>` +
      sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function effectifs(db) {
    return doc(db, 'D-16', 'مخطط تعداد المتربصين',
      tbl(['الفرع', 'الاختصاص', 'المجموع', 'بنات', 'ذكور', 'ذوو إعاقة', 'أجانب', 'السعة القصوى'],
        db.sections.map(sec => { const m = db.stagiaires.filter(x => x.sectionId === sec.id); return [esc(sec.code), esc(sec.specialite), m.length, m.filter(x => x.sexe === 'أنثى').length, m.filter(x => x.sexe !== 'أنثى').length, m.filter(x => x.handicap === 'نعم').length, m.filter(x => x.etranger === 'نعم').length, fnum(sec.capaciteMax)]; }), 3) +
      sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
  }
  function presenceExamen(db, sectionId, form) {
    const demo = isDemo(db);
    const sec = find(db, 'sections', sectionId);
    const stagiaires = db.stagiaires.filter(x => !sectionId || x.sectionId === sectionId);
    const mat = demo ? (sec ? (/كهرباء/.test(sec.specialite || '') ? 'تركيبات كهربائية (مثال)' : /هندسة/.test(sec.specialite || '') ? 'هندسة البرمجيات (مثال)' : 'الخوارزميات (مثال)') : 'الخوارزميات (مثال)') : '';
    return doc(db, form ? form.code : 'D-46', form ? form.title : 'كشف حضور الامتحان',
      kv([['الفرع', sectionId ? secCode(db, sectionId) : '........'], ['التاريخ', demo ? '2027-01-18 (مثال)' : ''], ['المادة / الامتحان', mat]]) +
      tbl(['الرقم', 'رقم التسجيل', 'الاسم واللقب', 'الحضور (إمضاء)', 'الملاحظات'], stagiaires.map((s, i) => [i + 1, esc(s.numeroInscription), full(s), demo ? 'حاضر (مثال)' : '', demo && i === 0 ? 'ملاحظة نموذجية (مثال)' : '']), 4) +
      sigs('المراقبون', 'النائب التقني والبيداغوجي'));
  }
  function decisionPrint(db, dec, form) {
    const s = find(db, 'stagiaires', dec.stagiaireId);
    const title = form ? form.title : ('مقرر إداري — ' + (dec.type || ''));
    const typeLine = (form && dec.type && !title.includes(dec.type)) ? `<p class="muted">نوع المقرر: ${esc(dec.type)}</p>` : '';
    return doc(db, form ? form.code : 'D-22..D-26', title,
      kv([['المرجع', esc(dec.reference || '........')], ['التاريخ', esc(dec.date || '........')], ['المتربص', s ? full(s) : '........'], ['رقم التسجيل', s ? esc(s.numeroInscription) : '........'], ['الفرع الحالي', s ? secCode(db, s.sectionId) : '........'], ['الجهة الجديدة / الوجهة', esc(dec.destination || '—')]]) +
      typeLine +
      `<p><b>الموضوع:</b> ${esc(dec.motif || '—')}</p><p>بناء على القانون الداخلي لمؤسسات التكوين المهني (القرار الوزاري 90-07 المؤرخ في 30/07/1990) ودراسة وضعية المعني(ة) أعلاه، يُقرَّر ما يلي: <b>${esc(dec.type)}</b> ${dec.destination ? `باتجاه: ${esc(dec.destination)}` : ''}.</p>` +
      sigs('رئيس مصلحة التوجيه والتكوين الحضوري والمتواصل (تحضير)', 'مدير المركز (اعتماد وتوقيع)'));
  }
  function pvOrientation(db, form) {
    const demo = isDemo(db);
    const cand = db.stagiaires.filter(x => ['مترشح', 'مسجل', 'موجه'].includes(x.statut))
      .sort((a, b) => (Number(a.rangOrientation) || 9999) - (Number(b.rangOrientation) || 9999));
    const specs = [...new Set(cand.map(s => s.specialiteSouhaitee).filter(Boolean))];
    const datePick = demo ? '2027-01-05 (مثال)' : '........';
    return doc(db, form ? form.code : 'D-05', form ? form.title : 'محضر لجنة مداولات توجيه المترشحين',
      kv([['الاختصاص', demo ? esc(specs.join(' / ') || 'إعلام آلي — تطوير برمجيات (مثال)') : '........'], ['المؤسسة', esc(db.settings.centre)], ['تاريخ أيام الانتقاء', datePick], ['مستوى التأهيل', demo ? 'المستوى الثالث (مثال)' : '........'], ['عدد المترشحين', cand.length], ['التاريخ', demo ? '2027-01-05 (مثال)' : '']]) +
      tbl(['الرقم', 'الرتبة', 'رقم التسجيل', 'الاسم واللقب', 'العلامة', 'الفرع الموجَّه إليه', 'الملاحظات'],
        cand.map((s, i) => [i + 1, s.rangOrientation || i + 1, esc(s.numeroInscription), full(s), fnum(s.moyenneOrientation), s.sectionId ? secCode(db, s.sectionId) : (demo ? 'قيد التوجيه (مثال)' : '—'), esc(s.avisMedical || (demo ? 'لائق (مثال)' : ''))]), Math.max(0, 8 - cand.length)) +
      `<p>${demo ? 'أعضاء اللجنة (مثال): رئيس مصلحة التوجيه والتكوين الحضوري والمتواصل — مستشار الإعلام والتوجيه — أستاذ الاختصاص — مدير المركز.' : 'أعضاء اللجنة: (الرقم، الاسم، الوظيفة، الصفة، الإمضاء) — تُملأ يدوياً عند انعقاد اللجنة.'}</p>` +
      sigs('رئيس لجنة التوجيه', 'مدير المركز'));
  }
  function convocation(db, s, motif, form) {
    const demo = isDemo(db);
    const isCand = form && form.code === 'D-04';
    const title = form ? form.title : 'استدعاء';
    const reason = motif || (isCand
      ? 'المقابلة مع مستشار الإعلام والتوجيه (مثال)'
      : (/كهرباء/.test((s && s.specialiteSouhaitee) || '') ? 'تركيبات كهربائية (مثال)' : 'الخوارزميات (مثال)'));
    const chk = (on, label) => (demo ? (on ? '☑ ' : '☐ ') : '☐ ') + label;
    return doc(db, form ? form.code : 'D-04/D-19', title,
      kv([['المطلوب من المترشح/المتربص', full(s)], ['رقم التسجيل', esc(s.numeroInscription)], ['في الاختصاص', esc(s.specialiteSouhaitee || '')], ['التاريخ', demo ? '2027-01-12 (مثال)' : ''], ['الساعة', demo ? '09:00 (مثال)' : '']]) +
      `<p>الحضور إلى المركز للأسباب التالية: ${chk(isCand, 'المشاركة في الامتحان الكتابي')} &nbsp; ${chk(isCand, 'المقابلة مع مستشار الإعلام والتوجيه')} &nbsp; ${chk(false, 'الفحص الطبي')} &nbsp; ${chk(!isCand, 'سبب آخر')}: ${esc(demo ? (isCand ? '—' : reason) : (motif || '................'))}</p><p>تاريخ إعلان النتائج: ${demo ? '2027-01-20 (مثال)' : '............'} &nbsp; تاريخ الدخول الرسمي: ${demo ? '2027-02-01 (مثال)' : '............'}</p>` +
      (demo ? `<p class="muted">مثال توضيحي للاستدعاء (${esc(form ? form.title : 'استدعاء')}) — يُطبع ويُسلَّم للمعني(ة).</p>` : '') +
      sigs('مستشار الإعلام والتوجيه', 'رئيس مصلحة التوجيه والتكوين الحضوري والمتواصل'));
  }
  /* ==== أمثلة النماذج غير المرتبطة آلياً (تُطبع في وضع البيانات التجريبية فقط) ====
   * كل ما يلي أمثلة للتدليل على المعنى فقط، ويُذيّل تلقائياً بتنبية «بيانات تجريبية». */
  const ctxRec = (db, ctx) => ({
    f: (ctx && ctx.formateur) || demoFormateur(db),
    sec: (ctx && ctx.section) || demoSection(db),
    s: (ctx && ctx.stagiaire) || demoStagiaire(db),
    sem: (ctx && ctx.semestre) || 'السداسي 1'
  });
  const sectionLabel = sec => sec ? `${esc(sec.code || '')} — ${esc(sec.specialite || '')}` : '—';
  const demoMatOf = sec => {
    const txt = `${(sec && sec.specialite) || ''} ${(sec && sec.niveau) || ''}`;
    return /كهرباء|إلكترو/.test(txt) ? 'تركيبات كهربائية' : /هندسة البرمجيات/.test(txt) ? 'هندسة البرمجيات' : 'الخوارزميات';
  };
  const DEMO_BLANK = {
    'D-10': (db, form, ctx) => {
      const { f, sec } = ctxRec(db, ctx);
      return doc(db, form.code, form.title,
        kv([['المؤسسة', esc(db.settings.centre)], ['السنة التكوينية', esc(db.settings.annee || '')], ['المسؤول عن البرنامج', full(f)], ['الفرع المرجعي', sectionLabel(sec)], ['تاريخ المصادقة', '2026-10-15 (مثال)']]) +
        tbl(['الرقم', 'المجلس / اللجنة', 'الموضوع / النشاط', 'التاريخ المبرمج', 'المكان', 'المسؤول', 'الحالة'], [
          [1, 'مجلس التوجيه التقني والبيداغوجي', 'المصادقة على البرنامج السنوي وتوزيع الحجم الساعي (مثال)', '2026-10-15', 'قاعة الاجتماعات', 'مدير المركز', 'منجز (مثال)'],
          [2, 'مجلس المكونين', 'متابعة تطبيق البرامج وتقييم السداسي الأول (مثال)', '2026-12-17', 'قاعة الاجتماعات', 'النائب التقني والبيداغوجي', 'منجز (مثال)'],
          [3, 'مجلس التوجيه', 'دراسة نتائج السداسي الأول والتوجيه للسنة الموالية (مثال)', '2027-01-28', 'قاعة الاجتماعات', 'مدير المركز', 'مبرمج (مثال)'],
          [4, 'اللجنة التقنية للفرع', 'متابعة التجهيزات والوسائل البيداغوجية (مثال)', '2027-02-18', esc((sec && sec.salle) || 'قاعة الاجتماعات'), 'الأستاذ الوصي', 'مبرمج (مثال)'],
          [5, 'مجلس المكونين', 'تقييم السداسي الثاني والمذكرات (مثال)', '2027-05-20', 'قاعة الاجتماعات', 'النائب التقني والبيداغوجي', 'مبرمج (مثال)'],
          [6, 'اللجنة الاستشارية للتوجيه', 'استقبال المترشحين وانتقاؤهم للدورة القادمة (مثال)', '2027-06-10', 'قاعة الاستقبال', 'مستشار التوجيه', 'مبرمج (مثال)']
        ]) +
        `<p>يُعرض هذا البرنامج على مجلس التوجيه للمصادقة، وتُسجَّل محاضر الاجتماعات في السجلات R-11 إلى R-14 (مثال توضيحي).</p>` +
        sigs('النائب التقني والبيداغوجي (إعداد)', 'مدير المركز (المصادقة)'));
    },
    'D-11': (db, form, ctx) => {
      const { f, sec } = ctxRec(db, ctx);
      return doc(db, form.code, form.title,
        kv([['المصلحة', 'التوجيه والتكوين الحضوري والمتواصل'], ['رئيس المصلحة / المنشط', full(f)], ['الفرع المرجعي', sectionLabel(sec)], ['السنة التكوينية', esc(db.settings.annee || '')], ['دورية الاجتماع', 'شهرياً — الخميس الأول من كل شهر (مثال)']]) +
        tbl(['الرقم', 'الدورة', 'التاريخ', 'الموضوع الرئيسي', 'الأعضاء الحاضرون', 'المقرر'], [
          [1, 'أكتوبر 2026', '2026-10-08', 'تنظيم الدخول التكويني وتوزيع الحجم الساعي (مثال)', 'كل الأساتذة والأساتذة المتعاقدون (مثال)', 'النائب التقني والبيداغوجي'],
          [2, 'نوفمبر 2026', '2026-11-12', 'متابعة تطبيق البرنامج والزيارات البيداغوجية (مثال)', 'كل الأساتذة (مثال)', 'النائب التقني والبيداغوجي'],
          [3, 'ديسمبر 2026', '2026-12-10', 'تحضير امتحانات السداسي الأول (مثال)', 'كل الأساتذة (مثال)', 'رئيس المصلحة'],
          [4, 'فيفري 2027', '2027-02-11', 'نتائج السداسي الأول وخطة الدعم (مثال)', 'كل الأساتذة (مثال)', 'النائب التقني والبيداغوجي'],
          [5, 'أفريل 2027', '2027-04-15', 'متابعة التربصات والمذكرات (مثال)', 'أساتذة المستوى الخامس (مثال)', 'رئيس المصلحة'],
          [6, 'جوان 2027', '2027-06-17', 'الحصيلة السنوية والتحضير للسنة القادمة (مثال)', 'كل الأساتذة (مثال)', 'رئيس المصلحة']
        ]) +
        `<p>تُدوَّن محاضر الاجتماعات في السجل R-13 للسجلات الأربعة عشر، وتُتابَع التوصيات في الاجتماع الموالي (مثال توضيحي).</p>` +
        sigs('مقرر الاجتماع', 'رئيس المصلحة'));
    },
    'D-27': (db, form, ctx) => {
      const { f, sec } = ctxRec(db, ctx);
      const demoSecs = (db.sections || []).filter(x => x && x.demo === true);
      const list = demoSecs.length ? demoSecs.slice() : (sec ? [sec] : []);
      if (sec && !list.some(x => x.id === sec.id)) list.unshift(sec);
      const hostOf = x => /كهرباء/.test(x.specialite || '') ? 'مؤسسة النجاح للكهرباء — سيدي عامر (مثال)' : (/هندسة البرمجيات/.test(x.specialite || '') || /الخامس/.test(x.niveau || '')) ? 'مؤسسة الأمل للخدمات الرقمية — بسكرة (مثال)' : 'مؤسسة النجاح للإعلام الآلي — بسكرة (مثال)';
      const sujetOf = x => /كهرباء/.test(x.specialite || '') ? 'تركيب وصيانة اللوحات الكهربائية (مثال)' : (/هندسة البرمجيات/.test(x.specialite || '') || /الخامس/.test(x.niveau || '')) ? 'إعداد مذكرة نهاية التكوين (مثال)' : 'تطوير تطبيق ويب لتسيير المخزون (مثال)';
      const periodOf = x => (/هندسة البرمجيات/.test(x.specialite || '') || /الخامس/.test(x.niveau || '')) ? '2027-04-01 إلى 2027-04-30' : '2027-03-01 إلى 2027-03-31';
      const rows = list.map(x => [esc(x.code || '—'), esc(x.specialite || '—'), esc(x.niveau || '—'), esc(hostOf(x)), esc(periodOf(x) + ' (مثال)'), '4 أسابيع (مثال)', esc(sujetOf(x)), full(find(db, 'formateurs', x.tuteurId))]);
      if (!rows.length) rows.push(['—', '—', '—', 'مؤسسة النجاح للإعلام الآلي — بسكرة (مثال)', '2027-03-01 إلى 2027-03-31 (مثال)', '4 أسابيع (مثال)', 'تطوير تطبيق ويب لتسيير المخزون (مثال)', full(f)]);
      return doc(db, form.code, form.title,
        kv([['المؤسسة', esc(db.settings.centre)], ['السنة التكوينية', esc(db.settings.annee || '')], ['المسؤول البيداغوجي', full(f)], ['عدد الفروع المعنية', list.length || 1], ['فترة التربص التطبيقي', 'مارس — أفريل 2027 (مثال)']]) +
        tbl(['الفرع', 'الاختصاص', 'المستوى', 'المؤسسة المستقبلة', 'فترة التربص', 'المدة', 'الموضوع / المهام', 'المؤطر'], rows) +
        `<p>يهدف التربص التطبيقي في الوسط المهني إلى تمكين المتربصين من إدماج المعارف النظرية في وضعيات مهنية حقيقية، ويُقيَّم عبر بطاقة متابعة التربص ومذكرة نهاية التكوين (مثال توضيحي).</p>` +
        sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
    },
    'D-33': (db, form, ctx) => {
      const { f, sec, sem } = ctxRec(db, ctx);
      const membres = db.stagiaires.filter(x => sec && x.sectionId === sec.id);
      const mat = demoMatOf(sec);
      const tit = ensName(db, sec && sec.tuteurId);
      const present = (membres.length ? membres.length : 24) + '/' + (membres.length ? membres.length : 25);
      return doc(db, form.code, form.title,
        kv([['الفرع', sectionLabel(sec)], ['الأستاذ', tit !== '—' ? tit : full(f)], ['المادة', esc(mat)], ['السداسي', esc(sem)], ['القاعة / الورشة', esc((sec && sec.salle) || '—')], ['عدد المتربصين', membres.length || '—']]) +
        tbl(['التاريخ', 'اليوم', 'المادة', 'الموضوع المنجز', 'الحضور', 'التمارين / الأعمال التطبيقية', 'ملاحظات'], [
          ['2026-09-20', 'الأحد', esc(mat), 'تقديم المقياس وتوزيع الأعمال التطبيقية (مثال)', esc(present + ' (مثال)'), 'تمرين 1 — تهيئة بيئة العمل (مثال)', '—'],
          ['2026-09-27', 'الأحد', esc(mat), 'المفاهيم الأساسية والتطبيق الأول (مثال)', esc(present + ' (مثال)'), 'تمرين 2 — تطبيق موجه (مثال)', 'متابعة فردية (مثال)'],
          ['2026-10-04', 'الأحد', esc(mat), 'الأعمال التطبيقية: الحالة العملية 1 (مثال)', esc(present + ' (مثال)'), 'تمرين 3 — عمل ثنائي (مثال)', '—'],
          ['2026-10-11', 'الأحد', esc(mat), 'الأعمال التطبيقية: الحالة العملية 2 (مثال)', esc(present + ' (مثال)'), 'تمرين 4 — تصحيح جماعي (مثال)', 'دعم للمتعثرين (مثال)'],
          ['2026-10-18', 'الأحد', esc(mat), 'تقييم الأعمال التطبيقية (مثال)', esc(present + ' (مثال)'), 'فرض تطبيقي قصير (مثال)', '—']
        ]) +
        `<p>الدفتر اليومي يُملأ بعد كل حصة ويُصادق عليه الأستاذ والوصي البيداغوجي، وتُرصد فيه الحصص المنجزة والمتأخرة (مثال توضيحي).</p>` +
        sigs('الأستاذ', 'النائب التقني والبيداغوجي'));
    },
    'D-39': (db, form, ctx) => {
      const { f } = ctxRec(db, ctx);
      const demoEns = (db.formateurs || []).filter(x => x && x.demo === true);
      const list = demoEns.length ? demoEns.slice() : (f ? [f] : []);
      if (f && !list.some(x => x.id === f.id)) list.unshift(f);
      const prog = [
        ['بيداغوجيا المقاربة بالكفاءات', 'حضوري', '2026-11-22 إلى 2026-11-26', '30 سا', 'المعهد الوطني للتكوين المهني — بسكرة (مثال)', 'منجز (مثال)'],
        ['السلامة الكهربائية والصيانة الصناعية', 'حضوري', '2027-01-10 إلى 2027-01-14', '30 سا', 'المركز الجهوي للتكوين (مثال)', 'قيد الإنجاز (مثال)'],
        ['تسيير القسم والتقييم بالكفاءات', 'عن بعد', '2027-02-07 إلى 2027-02-10', '18 سا', 'المنصة الوطنية للتكوين عن بعد (مثال)', 'مبرمج (مثال)'],
        ['إدماج الرقمنة في التكوين المهني', 'ورشة', '2027-03-15', '6 سا', 'مركز التكوين (مثال)', 'مبرمج (مثال)']
      ];
      const rows = list.map((x, i) => { const p = prog[i % prog.length]; return [full(x), esc(x.specialite || '—'), esc(p[0]), esc(p[1]), esc(p[2] + ' (مثال)'), esc(p[3]), esc(p[4]), esc(p[5])]; });
      return doc(db, form.code, form.title,
        kv([['المؤسسة', esc(db.settings.centre)], ['السنة التكوينية', esc(db.settings.annee || '')], ['المسؤول عن المتابعة', full(f)], ['عدد الأساتذة المعنيين', list.length || 1]]) +
        tbl(['الأستاذ', 'الاختصاص', 'الدورة / الموضوع', 'الصيغة', 'الفترة', 'المدة', 'المؤسسة المنظمة', 'الحالة'], rows) +
        `<p>تُتابع الرسكلة وتحسين المستوى لكل أستاذ مرة واحدة في السنة على الأقل، وتُرفق الشهادات بملفه الإداري (مثال توضيحي).</p>` +
        sigs('الأستاذ المعني', 'النائب التقني والبيداغوجي'));
    },
    'D-42': (db, form, ctx) => {
      const { f, sec } = ctxRec(db, ctx);
      return doc(db, form.code, form.title,
        kv([['المؤسسة', esc(db.settings.centre)], ['السنة التكوينية', esc(db.settings.annee || '')], ['المنشط الرئيسي', full(f)], ['الفرع المرجعي', sectionLabel(sec)], ['الجمهور المستهدف', 'الأساتذة والمكونون (مثال)']]) +
        tbl(['الرقم', 'التاريخ', 'الموضوع / الندوة', 'النوع', 'المكان', 'المنشط / المتدخل', 'الفئة المستهدفة', 'الحالة'], [
          [1, '2026-10-01', 'الندوة الافتتاحية: تنظيم السنة التكوينية (مثال)', 'ندوة', 'قاعة المحاضرات', 'مدير المركز', 'كل المكونين', 'منجز (مثال)'],
          [2, '2026-11-19', 'المقاربة بالكفاءات في التكوين الحضوري (مثال)', 'ورشة', 'قاعة الاجتماعات', 'النائب التقني والبيداغوجي', 'الأساتذة', 'منجز (مثال)'],
          [3, '2027-01-14', 'تقييم السداسي الأول وتحليل النتائج (مثال)', 'ندوة', 'قاعة المحاضرات', 'النائب البيداغوجي', 'كل المكونين', 'منجز (مثال)'],
          [4, '2027-03-11', 'المذكرة والتربص التطبيقي: المنهجية والتقييم (مثال)', 'ورشة', 'قاعة الاجتماعات', full(f), 'أساتذة المستوى الخامس', 'مبرمج (مثال)'],
          [5, '2027-05-13', 'الحصيلة البيداغوجية للسنة التكوينية (مثال)', 'ندوة', 'قاعة المحاضرات', 'مدير المركز', 'كل المكونين', 'مبرمج (مثال)']
        ]) +
        `<p>تُبرمج الندوات والورشات البيداغوجية وفق حاجات التكوين، وتُسجَّل محاضرها في السجل R-13 (مثال توضيحي).</p>` +
        sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
    },
    'D-43': (db, form, ctx) => {
      const { sem, sec } = ctxRec(db, ctx);
      const evs = (db.evaluations || []).filter(e => e.semestre === sem);
      const seen = new Set(); const groups = [];
      evs.forEach(e => {
        const k = (e.sectionId || '') + '|' + (e.matiere || '');
        if (seen.has(k)) return; seen.add(k);
        groups.push({ sx: find(db, 'sections', e.sectionId), matiere: e.matiere, ens: ensName(db, e.enseignantId) });
      });
      const ordered = sec ? [...groups.filter(g => g.sx && g.sx.id === sec.id), ...groups.filter(g => !g.sx || g.sx.id !== sec.id)] : groups;
      const rows = ordered.map((g, i) => [
        sectionLabel(g.sx), esc((g.sx && g.sx.niveau) || '—'), esc(g.matiere || '—'), 'مراقبة مستمرة + امتحان سداسي',
        '2027-01-' + String(18 + (i % 5)).padStart(2, '0') + ' (مثال)',
        (i % 2 ? '13:00 – 15:00' : '08:00 – 10:00') + ' (مثال)',
        esc((g.sx && g.sx.salle) || 'قاعة الامتحانات'), esc(g.ens || '—')
      ]);
      if (!rows.length) rows.push([sectionLabel(sec), '—', esc(demoMatOf(sec)), 'مراقبة مستمرة + امتحان سداسي', '2027-01-18 (مثال)', '08:00 – 10:00 (مثال)', esc((sec && sec.salle) || 'قاعة الامتحانات'), ensName(db, sec && sec.tuteurId)]);
      return doc(db, form.code, form.title,
        kv([['المؤسسة', esc(db.settings.centre)], ['السنة التكوينية', esc(db.settings.annee || '')], ['السداسي', esc(sem)], ['فترة التقييمات', 'من 18 إلى 25 جانفي 2027 (مثال)'], ['المسؤول', 'النائب التقني والبيداغوجي (مثال)']]) +
        tbl(['الفرع', 'المستوى', 'المادة', 'نوع التقييم', 'تاريخ الامتحان', 'التوقيت', 'المكان', 'الأستاذ'], rows) +
        `<p>تُنظَّم التقييمات وفق رزنامة معلنة مسبقاً، وتُحفظ المواضيع في أظرفة مغلقة إلى حين موعد الامتحان (مثال توضيحي).</p>` +
        sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
    },
    'D-44': (db, form, ctx) => {
      const { sem, sec } = ctxRec(db, ctx);
      const evs = (db.evaluations || []).filter(e => e.semestre === sem);
      const seen = new Set(); const groups = [];
      evs.forEach(e => {
        const k = (e.sectionId || '') + '|' + (e.matiere || '');
        if (seen.has(k)) return; seen.add(k);
        groups.push({ sx: find(db, 'sections', e.sectionId), matiere: e.matiere });
      });
      const ordered = sec ? [...groups.filter(g => g.sx && g.sx.id === sec.id), ...groups.filter(g => !g.sx || g.sx.id !== sec.id)] : groups;
      const ensList = (db.formateurs || []).map(x => full(x)).filter(x => x && x !== '—');
      const rows = ordered.map((g, i) => {
        const nb = db.stagiaires.filter(x => g.sx && x.sectionId === g.sx.id).length;
        const h1 = ensList.length ? ensList[i % ensList.length] : 'أستاذ (مثال)';
        const h2 = ensList.length ? ensList[(i + 1) % ensList.length] : 'عون إدارة (مثال)';
        return [
          '2027-01-' + String(18 + (i % 5)).padStart(2, '0') + ' (مثال)',
          (i % 2 ? '13:00 – 15:00' : '08:00 – 10:00') + ' (مثال)',
          sectionLabel(g.sx), esc(g.matiere || '—'), esc((g.sx && g.sx.salle) || 'قاعة الامتحانات'),
          nb || '—', esc(h1 + ' — ' + h2 + ' (مثال)'), i % 2 ? 'قاعة احتياطية (مثال)' : '—'
        ];
      });
      if (!rows.length) rows.push(['2027-01-18 (مثال)', '08:00 – 10:00 (مثال)', sectionLabel(sec), esc(demoMatOf(sec)), esc((sec && sec.salle) || 'قاعة الامتحانات'), db.stagiaires.length || '—', 'الأساتذة المعنيون (مثال)', '—']);
      return doc(db, form.code, form.title,
        kv([['المؤسسة', esc(db.settings.centre)], ['السنة التكوينية', esc(db.settings.annee || '')], ['السداسي', esc(sem)], ['فترة الامتحانات', 'من 18 إلى 25 جانفي 2027 (مثال)'], ['رئيس مركز الامتحان', 'النائب التقني والبيداغوجي (مثال)']]) +
        tbl(['التاريخ', 'التوقيت', 'الفرع', 'المادة', 'القاعة', 'عدد المتربصين', 'الحراس المعيّنون', 'ملاحظات'], rows) +
        `<p>يُمنع على الحارس مغادرة القاعة قبل نهاية الامتحان، وتُحرَّر محاضر الحضور D-46 لكل قاعة (مثال توضيحي).</p>` +
        sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
    },
    'D-45': (db, form, ctx) => {
      const { sec, sem } = ctxRec(db, ctx);
      const membres = db.stagiaires.filter(x => sec && x.sectionId === sec.id);
      const list = membres.length ? membres : [{ numeroInscription: 'DEMO-001', nom: 'زروقي', prenom: 'أحمد' }];
      const rows = list.map((s, i) => [i + 1, esc(s.numeroInscription || '—'), full(s), 'سليم (مثال)', (4 + (i % 2)) + ' ورقات (مثال)', '—']);
      return doc(db, form.code, form.title,
        kv([['المؤسسة', esc(db.settings.centre)], ['السنة التكوينية', esc(db.settings.annee || '')], ['الفرع', sectionLabel(sec)], ['المادة', esc(demoMatOf(sec))], ['السداسي', esc(sem)], ['تاريخ فتح الأظرفة', '2027-01-18 (مثال)'], ['الساعة', '08:30 (مثال)'], ['عدد الأظرفة', rows.length + 2], ['رئيس اللجنة', 'النائب التقني والبيداغوجي (مثال)']]) +
        tbl(['الرقم', 'رقم التسجيل', 'الاسم واللقب', 'حالة الظرف', 'عدد الأوراق', 'ملاحظات'], rows) +
        `<p>فُتحت الأظرفة بحضور أعضاء اللجنة، وتبيّن أن محتواها مطابق لعدد المتربصين المسجلين؛ حُرِّر هذا المحضر للإثبات (مثال توضيحي).</p>` +
        sigs('رئيس اللجنة', 'عضو اللجنة / مدير المركز'));
    },
    'D-48': (db, form, ctx) => {
      const { sec, sem } = ctxRec(db, ctx);
      const s = (ctx && ctx.stagiaire) || (sec && (db.stagiaires || []).find(x => x.demo && x.sectionId === sec.id)) || demoStagiaire(db);
      const sSec = (s && s.sectionId && find(db, 'sections', s.sectionId)) || sec;
      const mat = 'الأعمال التطبيقية — ' + demoMatOf(sSec);
      const rowDefs = [
        ['2026-09-27', 'التمرين التطبيقي 1: تهيئة بيئة العمل (مثال)', 'الإنجاز 7/10 — التنظيم 8/10 (مثال)', 16, 'عمل فردي (مثال)'],
        ['2026-10-11', 'التمرين التطبيقي 2: تطبيق موجه (مثال)', 'الإنجاز 7/10 — الدقة 7/10 (مثال)', 14.5, '—'],
        ['2026-10-25', 'التمرين التطبيقي 3: حالة عملية (مثال)', 'الإنجاز 8/10 — التنظيم 8/10 (مثال)', 15.5, 'عمل ثنائي (مثال)'],
        ['2026-11-08', 'التمرين التطبيقي 4: إنجاز مشروع مصغر (مثال)', 'الإنجاز 7/10 — الدقة 7/10 (مثال)', 13.5, 'متابعة فردية (مثال)'],
        ['2026-11-22', 'التمرين التطبيقي 5: عرض ومناقشة (مثال)', 'التقديم 8/10 — الدقة 8/10 (مثال)', 17, 'عرض شفوي (مثال)']
      ];
      const avg = rowDefs.reduce((a, r) => a + r[3], 0) / rowDefs.length;
      return doc(db, form.code, form.title,
        kv([['المتربص', full(s)], ['رقم التسجيل', esc((s && s.numeroInscription) || '—')], ['الفرع', sectionLabel(sSec)], ['المادة', esc(mat)], ['السداسي', esc(sem)], ['الأستاذ', ensName(db, sSec && sSec.tuteurId)], ['معدل الأعمال التطبيقية', r2(avg) + ' /20 (مثال)']]) +
        tbl(['التاريخ', 'العمل التطبيقي / التمرين', 'معايير التقييم', 'العلامة (/20)', 'ملاحظات'], rowDefs) +
        `<p>تُقيَّم الأعمال التطبيقية وفق شبكة معايير (الإنجاز، الدقة، التنظيم، العمل الجماعي) وتُدرج ضمن معدل المادة (مثال توضيحي).</p>` +
        sigs('الأستاذ', 'النائب التقني والبيداغوجي'));
    },
    'D-61': (db, form, ctx) => {
      const { f, sec } = ctxRec(db, ctx);
      const tit = ensName(db, sec && sec.tuteurId);
      return doc(db, form.code, form.title,
        kv([['المؤسسة', esc(db.settings.centre)], ['الفرع المرجعي', sectionLabel(sec)], ['المسؤول عن اللوح', tit !== '—' ? tit : full(f)], ['مكان التثبيت', 'بهو الاستقبال — الطابق الأرضي (مثال)'], ['تاريخ آخر تحديث', '2027-01-15 (مثال)']]) +
        tbl(['الخانة / اللوحة', 'المحتوى المقترح', 'الجهة المكلفة بالتحديث', 'الدورية'], [
          ['التعريف بالمركز', 'اسم المركز، العنوان، الهاتف، أوقات العمل (مثال)', 'الأمانة', 'عند كل تغيير'],
          ['التنظيم البيداغوجي', 'الفروع، المستويات، الحجم الساعي، رزنامة العطل (مثال)', 'النائب التقني والبيداغوجي', 'كل سداسي'],
          ['التوجيه والتسجيل', 'شروط الالتحاق، الوثائق المطلوبة، حقوق التسجيل (مثال)', 'مصلحة التوجيه والتكوين الحضوري', 'كل دورة'],
          ['الحياة المدرسية', 'النظام الداخلي، الغيابات، التأديب (مثال)', 'مستشار التوجيه', 'سنوياً'],
          ['التربصات والمذكرات', 'مواعيد التربص، منهجية المذكرة، لجان المناقشة (مثال)', 'الأستاذ الوصي', 'كل سداسي'],
          ['التجهيزات والورشات', 'قائمة الورشات والقاعات والتجهيزات (مثال)', 'المقتصد', 'عند كل تغيير'],
          ['النتائج والامتحانات', 'رزنامة الامتحانات وطريقة إعلان النتائج (مثال)', 'الأمانة', 'كل سداسي'],
          ['معلومات الصحة والسلامة', 'أرقام الطوارئ، مخارج النجاة، تعليمات السلامة (مثال)', 'النائب التقني', 'كل سداسي']
        ]) +
        `<p>يُحدَّث محتوى لوح الإيضاح دورياً بالمعلومات الصحيحة والواضحة لفائدة المتربصين والزوار (مثال توضيحي).</p>` +
        sigs('المكلف باللوح', 'مدير المركز'));
    },
    'D-63': (db, form, ctx) => {
      const { sec } = ctxRec(db, ctx);
      return doc(db, form.code, form.title,
        kv([['المؤسسة', esc(db.settings.centre)], ['العنوان', 'حي النصر — بسكرة (مثال)'], ['المساحة الإجمالية', '2 500 م² (مثال)'], ['عدد الطوابق', 'طابق أرضي + طابقان (مثال)'], ['الفرع المرجعي', sectionLabel(sec)], ['المسؤول', 'المقتصد / مدير المركز (مثال)']]) +
        tbl(['الرمز', 'الفضاء / المرفق', 'الطابق', 'السعة / المساحة', 'الاستعمال', 'الحالة'], [
          ['A-01', 'قاعة الإعلام الآلي 1', 'الطابق الأرضي', '30 مقعداً / 60 م² (مثال)', 'دروس الإعلام الآلي والأشغال التطبيقية (مثال)', 'جيدة (مثال)'],
          ['A-02', 'قاعة الإعلام الآلي 2', 'الطابق الأول', '20 مقعداً / 45 م² (مثال)', 'المستوى الخامس ومشاريع المذكرات (مثال)', 'جيدة (مثال)'],
          ['A-03', 'ورشة الكهرباء', 'الجناح الشرقي', '25 مقعداً / 120 م² (مثال)', 'الأشغال التطبيقية في الكهرباء (مثال)', 'جيدة (مثال)'],
          ['A-04', 'قاعة المحاضرات', 'الطابق الأول', '100 مقعداً / 150 م² (مثال)', 'الندوات والاجتماعات (مثال)', 'جيدة (مثال)'],
          ['A-05', 'المكتبة', 'الطابق الأول', '40 مقعداً / 80 م² (مثال)', 'المطالعة والبحث (مثال)', 'جيدة (مثال)'],
          ['A-06', 'الإدارة والأمانة', 'الطابق الأرضي', '40 م² (مثال)', 'الاستقبال وتسيير الملفات (مثال)', 'جيدة (مثال)'],
          ['A-07', 'المخزن', 'الطابق السفلي', '50 م² (مثال)', 'التجهيزات والوسائل البيداغوجية (مثال)', 'جيدة (مثال)'],
          ['A-08', 'الساحة والملعب', 'الخارج', '400 م² (مثال)', 'الأنشطة الرياضية والاستراحة (مثال)', 'جيدة (مثال)']
        ]) +
        `<p>يُبيّن هذا المخطط توزيع الفضاءات ومخارج النجاة ونقاط التجميع؛ يُعلَّق بنسخة مبسطة عند مدخل المركز (مثال توضيحي).</p>` +
        sigs('المقتصد', 'مدير المركز'));
    },
    'P-02': (db, form, ctx) => {
      const { f, sec } = ctxRec(db, ctx);
      const seances = (db.seances || []).filter(x => f && x.formateurId === f.id).slice(0, 6);
      const rows = (seances.length ? seances : [{ jour: 'الأحد', heureDebut: '08:00', heureFin: '11:00', matiere: demoMatOf(sec), sectionId: sec && sec.id, salle: sec && sec.salle }])
        .map(x => [esc(x.jour || '—'), esc((x.heureDebut || '08:00') + ' – ' + (x.heureFin || '10:00')), secCode(db, x.sectionId), esc(x.matiere || '—'), esc(x.salle || '—'), 'معوّضة بحصة إضافية (مثال)']);
      const other = (db.formateurs || []).find(x => f && x.id !== f.id);
      return doc(db, form.code, form.title,
        kv([['المعني(ة) بالطلب', full(f)], ['الرقم الوظيفي', esc((f && f.matricule) || '—')], ['الرتبة / السلك', esc((f && f.grade) || '—')], ['الاختصاص', esc((f && f.specialite) || '—')], ['المؤسسة', esc(db.settings.centre)], ['نوع الغياب', '☑ غياب استثنائي (مثال) &nbsp; ☐ عطلة سنوية &nbsp; ☐ غياب مرض']]) +
        kv([['من', '2027-02-15 (مثال)'], ['إلى', '2027-02-17 (مثال)'], ['عدد الأيام', '3 أيام (مثال)'], ['السبب', 'أسباب عائلية (مثال)'], ['البديل المقترح', full(other) + ' (مثال)'], ['تعويض الحصص', '☑ نعم — حصة إضافية (مثال) &nbsp; ☐ لا']]) +
        `<h3>الحصص المتأثرة بالغياب</h3>` +
        tbl(['اليوم', 'التوقيت', 'الفرع', 'المادة', 'القاعة', 'التعويض المقترح'], rows) +
        `<p>ألتمس من سيادتكم منحي ترخيصاً بالغياب للفترة المذكورة أعلاه، مع التكفّل بتعويض الحصص حفاظاً على سير البرنامج البيداغوجي (مثال توضيحي).</p>` +
        `<p><b>رأي النائب التقني والبيداغوجي:</b> موافق مع تعويض الحصص (مثال).</p>` +
        sigs('المعني(ة) بالطلب', 'مدير المركز (الموافقة)'));
    }
  };

  return {
    blank, ficheInscription, ficheMedicale, programmesDisponibles, installationPrint, stageStartPrint,
    ficheStagiaire, couvertureDossier, receptisse, attestationInscription, certificatScolarite,
    ouvertureSection, ficheFormateur, emploiIndividuel, volumeHoraire, emploiGeneral, salles,
    planVisites, noteVisite, cardax, heuresSup, suiviPrint, programmesFormels, equipementsPrint,
    maintenancePrint, certificatConformite, releveNotes, releveParcours, formulaireEvaluation,
    pvDeliberation, pvRattrapage, certificatReussite, controleContinu, memoireCard, memoiresPrint,
    graphiqueSection, indicateurs, effectifs, presenceExamen, decisionPrint, convocation, pvOrientation,
    semestreAvg, isDemo, hasDemo: code => !!DEMO_BLANK[code]
  };
})();
