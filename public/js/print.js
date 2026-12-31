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
  function doc(db, code, title, body, note) {
    body = padLastTable(body);
    return `<div class="print-doc">${header(db)}<h2>${esc(title)}</h2>${body}
      ${note ? `<div class="note">${esc(note)}</div>` : ''}</div>`;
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

  function blank(db, form) {
    const cols = ['الرقم', 'البيان', 'التاريخ', 'الجهة / المسؤول', 'الملاحظات'];
    return doc(db, form.code, form.title,
      kv([['الفرع / الاختصاص', ''], ['السنة التكوينية', esc(db.settings.annee || '')], ['الرقم', ''], ['التاريخ', '']]) +
      (form.criteria ? `<p>${esc(form.criteria)}</p>` : '') +
      tbl(cols, [], 10) + sigs('النائب التقني والبيداغوجي للتكوين الحضوري', 'مدير المركز'));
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
      `<p>يشهد مدير المركز أن <b>${full(s)}</b> المولود(ة) بتاريخ ${esc(s.dateNaissance || '........')} بـ ${esc(s.lieuNaissance || '........')} مسجل(ة) تحت رقم <b>${esc(s.numeroInscription)}</b> في اختصاص <b>${esc(s.specialiteSouhaitee || (sec && sec.specialite) || '........')}</b>${sec ? ` فرع ${esc(sec.code)} (مستوى التأهيل: ${esc(sec.niveau)}، من ${esc(sec.dateDebut || '...')} إلى ${esc(sec.dateFin || '...')})` : ''}، دورة ${esc(s.cycle || '........')}، نمط التكوين الحضوري.</p><p>حرر بـ ${esc(db.settings.centre)} يوم: ................</p>` +
      sigs('مدير المركز', 'رئيس مصلحة التوجيه والتكوين الحضوري والمتواصل'));
  }
  function certificatScolarite(db, s) {
    const sec = find(db, 'sections', s.sectionId);
    return doc(db, 'D-18', 'الشهادة المدرسية',
      `<p>يشهد مدير المركز أن المتربص(ة) <b>${full(s)}</b> رقم التسجيل <b>${esc(s.numeroInscription)}</b> يدرس(تدرس) فعلياً في اختصاص ${esc((sec && sec.specialite) || s.specialiteSouhaitee || '........')} ${sec ? `فرع ${esc(sec.code)}` : ''} خلال السنة التكوينية ${esc(db.settings.annee)}، ووضعيته الحالية: ${esc(s.statut || 'في التكوين')}.</p><p>سلمت بطلب من المعني(ة) يوم: ................</p>` +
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
  function emploiGeneral(db) {
    let body = kv([['السنة التكوينية', esc(db.settings.annee)], ['عدد الحصص المبرمجة', db.seances.length]]);
    for (const j of CATALOG.joursSemaine) {
      const ss = db.seances.filter(x => x.jour === j);
      if (!ss.length) continue;
      body += `<h3>${esc(j)}</h3>` + tbl(['من', 'إلى', 'المادة', 'الفرع', 'الأستاذ', 'القاعة'], ss.map(x => [esc(x.heureDebut), esc(x.heureFin), esc(x.matiere), secCode(db, x.sectionId), ensName(db, x.formateurId), esc(x.salle || '')]));
    }
    if (!db.seances.length) body += `<p>لا توجد حصص مبرمجة بعد. أضف الحصص من صفحة «الجدول الزمني والحجم الساعي».</p>`;
    return doc(db, 'D-29/D-31', 'الجدول الزمني العام للمواد / التوزيع الزمني الأسبوعي', body + sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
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
  function maintenancePrint(db) {
    return doc(db, 'D-35/D-62', 'بطاقة الصيانة الوقائية والعلاجية / قوائم الصيانة الوقائية للمقرات',
      tbl(['التاريخ', 'التجهيز', 'النوع', 'الوصف', 'التقني', 'التكلفة (دج)', 'الحالة'],
        db.maintenances.map(m => [esc(m.date), esc((find(db, 'equipements', m.equipementId) || {}).designation || m.equipementId || ''), esc(m.type), esc(m.description), esc(m.technicien || ''), fnum(m.cout), esc(m.statut || '')]), 4) +
      `<p>الصيانة الوقائية تشمل: نوافذ/أبواب/أقفال، تهوية وإنارة وتكييف، أمن وإطفاء.</p>` + sigs('النائب التقني والبيداغوجي', 'المقتصد'));
  }
  function certificatConformite(db) {
    return doc(db, 'D-37', 'شهادة المطابقة',
      `<p>نشهد أن التجهيزات المدرجة في قائمة التجهيزات التقنية البيداغوجية (D-34) مطابقة للبرامج المبرمجة، وحالتها الحالية كما يلي:</p>` +
      tbl(['الرمز', 'التعيين', 'الحالة', 'مكان التثبيت'], db.equipements.map(e => [esc(e.code), esc(e.designation), esc(e.etat), esc(e.lieuInstallation || '')]), 3) +
      `<p>حرر بـ ${esc(db.settings.centre)} يوم: ................</p>` + sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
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
  function formulaireEvaluation(db, matiere, sectionId, semestre) {
    const evs = db.evaluations.filter(e => (!matiere || e.matiere === matiere) && (!sectionId || e.sectionId === sectionId) && (!semestre || e.semestre === semestre));
    return doc(db, 'D-47', 'استمارة التقييم السداسي',
      kv([['المادة', esc(matiere || '........')], ['الفرع', sectionId ? secCode(db, sectionId) : '........'], ['السداسي', esc(semestre || '........')]]) +
      tbl(['الرقم', 'الاسم واللقب', 'مراقبة 1 (/20)', 'مراقبة 2 (/20)', 'الشامل (/20)', 'المجموع', 'المعدل (/20)', 'الملاحظات'],
        evs.map((e, i) => [i + 1, stagName(db, e.stagiaireId), fnum(e.m1), fnum(e.m2), fnum(e.examen), (e.m1 != null && e.m2 != null && e.examen != null) ? r2(Number(e.m1) + Number(e.m2) + Number(e.examen)) : '—', r2(e.moyMatiere), esc(e.appreciation || '')]), Math.max(0, 8 - evs.length)) +
      `<p>المعدل = (مراقبة1 + مراقبة2 + الشامل) ÷ ${esc(db.settings.diviseurMoyenne)} (ويُحسب بالمعاملات حسب القرار الساري).</p>` + sigs('الأستاذ', 'النائب التقني والبيداغوجي'));
  }
  function pvDeliberation(db, sectionId, semestre) {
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
    return doc(db, 'D-51/D-54/D-59', 'محضر لجنة مداولات التقييم' + (semestre ? ' — ' + semestre : ''),
      kv([['الفرع', sec ? `${esc(sec.code)} — ${esc(sec.specialite)}` : '........'], ['مستوى التأهيل', sec ? esc(sec.niveau) : '........'], ['فترة التكوين', `${esc(sec && sec.dateDebut || '...')} إلى ${esc(sec && sec.dateFin || '...')}`], ['عدد المتكونين', stagiaires.length], ['منهم بنات', stagiaires.filter(x => x.sexe === 'أنثى').length], ['الناجحون', counts['ناجح']], ['المستدركون', counts['مستدرك']], ['الراسبون', counts['راسب']], ['المفصولون', counts['مفصول']]]) +
      tbl(['الرقم', 'رقم التسجيل', 'الاسم واللقب', 'تاريخ الازدياد', 'مكان الازدياد', 'المعدل الفصلي (/20)', 'قرار اللجنة', 'الملاحظات'], rows, Math.max(0, 6 - rows.length)) +
      `<p>أعضاء لجنة المداولات: (الوظيفة، الصفة، الإمضاء) — رئيس المجلس التنسيقي الولائي — رئيس اللجنة. حرر في: ..............</p>` +
      sigs('رئيس لجنة المداولات', 'مدير المركز'));
  }
  function pvRattrapage(db) {
    const evs = db.evaluations.filter(e => e.rattrapage != null);
    return doc(db, 'D-52/D-53/P-04', 'محاضر وبطاقات نتائج الامتحان الاستدراكي',
      tbl(['المتربص', 'المادة', 'المعامل', 'المعدل الأول', 'نقطة الاستدراك (/40)', 'المعدل النهائي', 'القرار المقترح'],
        evs.map(e => [stagName(db, e.stagiaireId), esc(e.matiere), fnum(e.coefficient), r2(e.moyMatiere), fnum(e.rattrapage), r2(e.moyFinale), esc(e.decisionSuggeree || '')]), 4) +
      `<p>${esc(db.settings.rattrapageNote || '')}</p>` + sigs('رئيس لجنة المداولات', 'النائب التقني والبيداغوجي'));
  }
  function certificatReussite(db, s, semestre, avg) {
    const del = db.deliberations.find(d => d.stagiaireId === s.id && d.decision === 'ناجح' && (!semestre || d.semestre === semestre));
    const a = avg != null ? avg : (del ? del.moyenne : semestreAvg(db, s.id, semestre));
    return doc(db, 'D-20', 'شهادة نجاح السداسي',
      `<p>يشهد مدير المركز أن المتربص(ة) <b>${full(s)}</b> رقم التسجيل <b>${esc(s.numeroInscription)}</b> في اختصاص ${esc(s.specialiteSouhaitee || '')} قد اجتاز(ت) بنجاح ${esc(semestre || 'السداسي')} بمعدل <b>${r2(a)} /20</b>، حسب محضر لجنة المداولات.</p>` +
      (del && del.decision !== 'ناجح' ? `<p><b>تنبيه:</b> قرار اللجنة المسجل لهذا السداسي هو «${esc(del.decision)}» — تحقق قبل التسليم.</p>` : '') +
      `<p>حرر يوم: ................</p>` + sigs('النائب التقني والبيداغوجي', 'مدير المركز'));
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
  function memoireCard(db, m) {
    const s = find(db, 'stagiaires', m.stagiaireId);
    return doc(db, 'D-57/D-58', 'بطاقة تقييم المذكرة — المستوى الخامس',
      kv([['المتربص', s ? full(s) : ''], ['رقم التسجيل', s ? esc(s.numeroInscription) : ''], ['الاختصاص', esc(s && s.specialiteSouhaitee || '')], ['موضوع المذكرة', esc(m.sujet)], ['تاريخ المناقشة', esc(m.dateSoutenance || '')], ['الدورة', esc(m.session || db.settings.annee)]]) +
      tbl(['البند', 'العلامة'],
        [['المعايير الشكلية (من 5)', r2(m.scoreForme)], ['المعايير المضمونية (من 15)', r2(m.scoreFond)], ['مجموع محتوى المذكرة (/20)', '<b>' + r2(m.scoreContenu) + '</b>'],
        ['معايير العرض (من 16)', r2((Number(m.presExpression || 0) + Number(m.presSupports || 0) + Number(m.presTermes || 0) + Number(m.presPlan || 0)))],
        ['معايير الأسئلة (من 24)', r2((Number(m.questSituation || 0) + Number(m.questReponses || 0)))],
        ['مجموع العرض والمناقشة (/40)', '<b>' + r2(m.scorePresentation) + '</b>'],
        ['مؤشر المذكرة التوضيحي على 20', r2(m.indicateurMemoire20)]]) +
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
  function indicateurs(db) {
    const total = db.stagiaires.length;
    const orient = db.stagiaires.filter(x => x.sectionId).length;
    const abandon = db.stagiaires.filter(x => ['مفصول', 'منسحب', 'محول'].includes(x.statut)).length;
    const dels = db.deliberations;
    const suivis = db.suivi;
    const progPrev = suivis.reduce((a, x) => a + (Number(x.seancesPrevues) || 0), 0);
    const progReal = suivis.reduce((a, x) => a + (Number(x.seancesRealisees) || 0), 0);
    return doc(db, 'D-08 + مؤشرات 3.5', 'مخططات الإدماج والتسرب ومؤشرات الأداء',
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
  function presenceExamen(db, sectionId) {
    const stagiaires = db.stagiaires.filter(x => !sectionId || x.sectionId === sectionId);
    return doc(db, 'D-46', 'كشف حضور الامتحان',
      kv([['الفرع', sectionId ? secCode(db, sectionId) : '........'], ['التاريخ', ''], ['المادة / الامتحان', '']]) +
      tbl(['الرقم', 'رقم التسجيل', 'الاسم واللقب', 'الحضور (إمضاء)', 'الملاحظات'], stagiaires.map((s, i) => [i + 1, esc(s.numeroInscription), full(s), '', '']), 4) +
      sigs('المراقبون', 'النائب التقني والبيداغوجي'));
  }
  function decisionPrint(db, dec) {
    const s = find(db, 'stagiaires', dec.stagiaireId);
    return doc(db, 'D-22..D-26', 'مقرر إداري — ' + dec.type,
      kv([['المرجع', esc(dec.reference || '........')], ['التاريخ', esc(dec.date || '........')], ['المتربص', s ? full(s) : '........'], ['رقم التسجيل', s ? esc(s.numeroInscription) : '........'], ['الفرع الحالي', s ? secCode(db, s.sectionId) : '........'], ['الجهة الجديدة / الوجهة', esc(dec.destination || '—')]]) +
      `<p><b>الموضوع:</b> ${esc(dec.motif || '—')}</p><p>بناء على القانون الداخلي لمؤسسات التكوين المهني (القرار الوزاري 90-07 المؤرخ في 30/07/1990) ودراسة وضعية المعني(ة) أعلاه، يُقرَّر ما يلي: <b>${esc(dec.type)}</b> ${dec.destination ? `باتجاه: ${esc(dec.destination)}` : ''}.</p>` +
      sigs('رئيس مصلحة التوجيه والتكوين الحضوري والمتواصل (تحضير)', 'مدير المركز (اعتماد وتوقيع)'));
  }
  function pvOrientation(db) {
    const cand = db.stagiaires.filter(x => ['مترشح', 'مسجل', 'موجه'].includes(x.statut))
      .sort((a, b) => (Number(a.rangOrientation) || 9999) - (Number(b.rangOrientation) || 9999));
    return doc(db, 'D-05', 'محضر لجنة مداولات توجيه المترشحين',
      kv([['الاختصاص', '........'] , ['المؤسسة', esc(db.settings.centre)], ['تاريخ أيام الانتقاء', '........'], ['مستوى التأهيل', '........'], ['عدد المترشحين', cand.length], ['التاريخ', '']]) +
      tbl(['الرقم', 'الرتبة', 'رقم التسجيل', 'الاسم واللقب', 'العلامة', 'الفرع الموجَّه إليه', 'الملاحظات'],
        cand.map((s, i) => [i + 1, s.rangOrientation || i + 1, esc(s.numeroInscription), full(s), fnum(s.moyenneOrientation), secCode(db, s.sectionId), esc(s.avisMedical || '')]), Math.max(0, 8 - cand.length)) +
      `<p>أعضاء اللجنة: (الرقم، الاسم، الوظيفة، الصفة، الإمضاء) — تُملأ يدوياً عند انعقاد اللجنة.</p>` +
      sigs('رئيس لجنة التوجيه', 'مدير المركز'));
  }
  function convocation(db, s, motif) {
    return doc(db, 'D-04/D-19', 'استدعاء',
      kv([['المطلوب من المترشح/المتربص', full(s)], ['رقم التسجيل', esc(s.numeroInscription)], ['في الاختصاص', esc(s.specialiteSouhaitee || '')], ['التاريخ', ''], ['الساعة', '']]) +
      `<p>الحضور إلى المركز للأسباب التالية: ☐ المشاركة في الامتحان الكتابي &nbsp; ☐ المقابلة مع مستشار الإعلام والتوجيه &nbsp; ☐ الفحص الطبي &nbsp; ☐ سبب آخر: ${esc(motif || '................')}</p><p>تاريخ إعلان النتائج: ............ &nbsp; تاريخ الدخول الرسمي: ............</p>` +
      sigs('مستشار الإعلام والتوجيه', 'رئيس مصلحة التوجيه والتكوين الحضوري والمتواصل'));
  }
  return {
    blank, ficheStagiaire, couvertureDossier, receptisse, attestationInscription, certificatScolarite,
    ouvertureSection, ficheFormateur, emploiIndividuel, volumeHoraire, emploiGeneral, salles,
    planVisites, noteVisite, cardax, heuresSup, suiviPrint, programmesFormels, equipementsPrint,
    maintenancePrint, certificatConformite, releveNotes, releveParcours, formulaireEvaluation,
    pvDeliberation, pvRattrapage, certificatReussite, controleContinu, memoireCard, memoiresPrint,
    graphiqueSection, indicateurs, effectifs, presenceExamen, decisionPrint, convocation, pvOrientation,
    semestreAvg
  };
})();
