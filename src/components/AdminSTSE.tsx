import React, { useState, useEffect } from 'react';
import {
  Users, Search, Download, Edit2, Check, RefreshCw, Calendar,
  Clock, Award, Trophy, FileSpreadsheet, Printer, Trash2, Calculator,
  Lock, Unlock, FileText
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  getAllSTSERegistrations, updateSTSERegistrationMarks,
  getSTSEConfig, updateSTSEConfig, deleteSTSERegistration, recalculateSTSERanks
} from '../lib/stse';
import {
  generateAdmitCardPDF,
  generateResultCardPDF,
  cleanForPdf,
  STSERegistration,
  STSEConfig,
} from '../lib/admitCardPdf';

export default function AdminSTSE() {
  const [registrations, setRegistrations] = useState<STSERegistration[]>([]);
  const [config, setConfig] = useState<STSEConfig>({
    exam_date: '3 जनवरी 2027 (रविवार)',
    admit_card_date: '1 जनवरी 2027',
    result_date: '6 जनवरी 2027',
    admit_card_released: false,
    results_released: false,
    venue: 'Sunrise Classes & Academy, Main Market, Champanagar, Purnia',
    shifts: ['Shift 1: 09:30 AM - 10:30 AM', 'Shift 2: 11:30 AM - 12:30 PM'],
  });

  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedShift, setSelectedShift] = useState<string>('all');
  const [selectedSchool, setSelectedSchool] = useState<string>('all');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [marksInput, setMarksInput] = useState<string>('');
  const [savingMarks, setSavingMarks] = useState(false);
  const [calculatingRanks, setCalculatingRanks] = useState(false);
  const [togglingPhase, setTogglingPhase] = useState(false);

  const [showConfigModal, setShowConfigModal] = useState(false);
  const [configForm, setConfigForm] = useState<STSEConfig>(config);
  const [savingConfig, setSavingConfig] = useState(false);

  const uniqueSchools = Array.from(new Set(registrations.map((r) => r.school_name).filter(Boolean)));

  const fetchData = async () => {
    setLoading(true);
    try {
      const [regs, cfg] = await Promise.all([
        getAllSTSERegistrations(),
        getSTSEConfig(),
      ]);
      setRegistrations(regs);
      setConfig(cfg);
      setConfigForm(cfg);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filtered = registrations.filter((r) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !search ||
      r.student_name?.toLowerCase().includes(q) ||
      r.roll_number?.toLowerCase().includes(q) ||
      r.phone?.includes(q) ||
      r.father_name?.toLowerCase().includes(q) ||
      r.school_name?.toLowerCase().includes(q) ||
      r.village_area?.toLowerCase().includes(q);

    const matchesClass = selectedClass === 'all' || (r.class_target || '').includes(selectedClass);
    const matchesShift = selectedShift === 'all' || (r.shift_preference || '').includes(selectedShift);
    const matchesSchool = selectedSchool === 'all' || r.school_name === selectedSchool;

    return matchesSearch && matchesClass && matchesShift && matchesSchool;
  });

  // Statistics
  const totalCount = registrations.length;
  const class8Count = registrations.filter((r) => (r.class_target || '').includes('8th')).length;
  const class9Count = registrations.filter((r) => (r.class_target || '').includes('9th')).length;
  const class10Count = registrations.filter((r) => !r.class_target || r.class_target.includes('10th')).length;
  const evaluatedCount = registrations.filter((r) => typeof r.marks_obtained === 'number').length;

  const handleTogglePhase = async (field: 'admit_card_released' | 'results_released') => {
    const nextVal = !config[field];
    const label = field === 'admit_card_released' ? 'एडमिट कार्ड डाउनलोड' : 'ऑनलाइन रिजल्ट';
    const okConfirm = window.confirm(
      nextVal
        ? `क्या आप सभी छात्रों के लिए "${label}" LIVE (चालू) करना चाहते हैं?`
        : `क्या आप "${label}" को अस्थायी रूप से बंद (LOCK) करना चाहते हैं?`
    );
    if (!okConfirm) return;

    setTogglingPhase(true);
    const ok = await updateSTSEConfig({ [field]: nextVal });
    setTogglingPhase(false);
    if (ok) {
      setConfig((prev) => ({ ...prev, [field]: nextVal }));
      setConfigForm((prev) => ({ ...prev, [field]: nextVal }));
    } else {
      alert('सेटिंग बदलने में समस्या आई। कृपया पुनः प्रयास करें।');
    }
  };

  const handleSaveMarks = async (id?: string) => {
    if (!id) return;
    const marksNum = parseFloat(marksInput);
    if (isNaN(marksNum) || marksNum < 0 || marksNum > 50) {
      alert('कृपया 0 से 50 के बीच मान्य अंक दर्ज करें।');
      return;
    }

    setSavingMarks(true);
    const ok = await updateSTSERegistrationMarks(id, marksNum);
    setSavingMarks(false);

    if (ok) {
      setEditingId(null);
      setMarksInput('');
      fetchData();
    } else {
      alert('अंक सेव करने में समस्या आई।');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    const ok = await updateSTSEConfig(configForm);
    setSavingConfig(false);

    if (ok) {
      setConfig(configForm);
      setShowConfigModal(false);
      alert('STSE सेटिंग्स सफलतापूर्वक अपडेट हो गईं!');
    } else {
      alert('सेटिंग्स सेव करने में समस्या आई।');
    }
  };

  const handleRecalculateRanks = async () => {
    setCalculatingRanks(true);
    const res = await recalculateSTSERanks(registrations);
    setCalculatingRanks(false);
    if (res.error) {
      alert('रैंक निकालने में समस्या आई: ' + res.error);
      return;
    }
    alert(`${res.updated} छात्रों की कक्षा-वार (Class-wise) रैंक अपडेट हो गई!`);
    fetchData();
  };

  const handleDelete = async (r: STSERegistration) => {
    if (!r.id) return;
    const confirmed = window.confirm(`क्या आप वाकई "${r.student_name}" (${r.roll_number}) का रजिस्ट्रेशन हटाना चाहते हैं?`);
    if (!confirmed) return;
    const ok = await deleteSTSERegistration(r.id);
    if (ok) fetchData();
    else alert('रजिस्ट्रेशन हटाने में समस्या आई।');
  };

  const handleExportCSV = () => {
    if (filtered.length === 0) {
      alert('डाउनलोड के लिए कोई डेटा नहीं है।');
      return;
    }

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Roll Number', 'Class', 'Class Rank', 'Student Name', 'Father Name', 'Phone',
      'WhatsApp', 'School', 'Village/Area', 'Shift', 'Marks (out of 50)',
      'Scholarship %', 'Merit Status', 'Registered At'
    ];
    const rows = filtered.map((r) => [
      esc(r.roll_number),
      esc(r.class_target || 'Class 10th'),
      r.rank ?? '',
      esc(r.student_name),
      esc(r.father_name),
      esc(r.phone),
      esc(r.whatsapp || r.phone),
      esc(r.school_name),
      esc(r.village_area),
      esc(r.shift_preference),
      r.marks_obtained ?? '',
      r.scholarship_percentage ? `${r.scholarship_percentage}%` : '',
      esc(r.prize_won || ''),
      esc(r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN') : ''),
    ]);

    const csvText = '\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `STSE_2028_Registrations_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrintAttendanceSheet = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();

    doc.setFillColor(15, 42, 92);
    doc.rect(0, 0, pageW, 25, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('SUNRISE TALENT SEARCH EXAMINATION 2028 (STSE)', pageW / 2, 11, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Attendance Sheet  |  Exam: ${cleanForPdf(config.exam_date)}  |  Class Filter: ${selectedClass === 'all' ? 'All' : selectedClass}`,
      pageW / 2, 18, { align: 'center' }
    );

    const tableRows = filtered.map((r, i) => [
      i + 1,
      r.roll_number,
      (r.class_target || '10th').replace('Class ', '').split(' ')[0],
      cleanForPdf(r.student_name),
      cleanForPdf(r.father_name),
      cleanForPdf(r.school_name),
      r.shift_preference?.includes('Shift 1') ? 'S1' : 'S2',
      '',
    ]);

    autoTable(doc, {
      startY: 30,
      head: [['#', 'Roll No', 'Class', 'Student Name', 'Father Name', 'School', 'Shift', 'Signature']],
      body: tableRows,
      theme: 'grid',
      headStyles: { fillColor: [15, 42, 92], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
      styles: { fontSize: 7.8, cellPadding: 2.3 },
      columnStyles: {
        0: { cellWidth: 8 },
        1: { cellWidth: 25, fontStyle: 'bold' },
        2: { cellWidth: 12 },
        3: { cellWidth: 33 },
        4: { cellWidth: 30 },
        5: { cellWidth: 40 },
        6: { cellWidth: 11 },
        7: { cellWidth: 31 },
      },
    });

    doc.save(`STSE_2028_Attendance_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  return (
    <div className="space-y-5">
      {/* Top Header */}
      <div className="bg-gradient-to-r from-[#0f2a5c] to-[#153e75] rounded-2xl p-6 text-white shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#f5a623] mb-1">
            <Trophy className="w-4 h-4" />
            STSE 2028 Control Center (Class 8th, 9th &amp; 10th)
          </div>
          <h2 className="text-2xl font-extrabold text-white">
            सनराइज प्रतिभा खोज परीक्षा 2028 (प्रबंधन)
          </h2>
          <p className="text-slate-200 text-xs sm:text-sm mt-1">
            एडमिट कार्ड: <strong>{config.admit_card_date || '1 जनवरी 2027'}</strong> | परीक्षा:{' '}
            <strong>{config.exam_date}</strong> | रिजल्ट: <strong>{config.result_date || '6 जनवरी 2027'}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowConfigModal(true)}
            className="px-3.5 py-2 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5"
          >
            <Calendar className="w-4 h-4 text-[#f5a623]" />
            <span>तिथि व सेटिंग्स</span>
          </button>

          <button
            onClick={handleRecalculateRanks}
            disabled={calculatingRanks}
            className="px-3.5 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 shadow disabled:opacity-60"
          >
            <Calculator className="w-4 h-4" />
            <span>{calculatingRanks ? 'रैंक बन रही...' : 'कक्षा-वार रैंक निकालें'}</span>
          </button>

          <button
            onClick={handleExportCSV}
            className="px-3.5 py-2 bg-green-600 hover:bg-green-700 text-white rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 shadow"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Excel/CSV</span>
          </button>

          <button
            onClick={handlePrintAttendanceSheet}
            className="px-3.5 py-2 bg-[#f5a623] hover:bg-[#d48806] text-[#0f2a5c] rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow"
          >
            <Printer className="w-4 h-4" />
            <span>अटेंडेंस शीट</span>
          </button>

          <button
            onClick={fetchData}
            className="p-2 bg-white/10 hover:bg-white/20 rounded-xl text-slate-200 transition-all"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* PHASE RELEASE CONTROLS (1 Jan Admit Card | 6 Jan Results) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div
          className={`rounded-xl p-4 border-2 flex items-center justify-between gap-3 ${
            config.admit_card_released
              ? 'bg-green-50 border-green-400'
              : 'bg-amber-50 border-amber-300'
          }`}
        >
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Admit Card Release ({config.admit_card_date || '1 जनवरी 2027'})
            </div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5 flex items-center gap-1.5">
              {config.admit_card_released ? (
                <>
                  <Unlock className="w-4 h-4 text-green-700" />
                  <span className="text-green-800">LIVE — छात्र डाउनलोड कर सकते हैं</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-amber-700" />
                  <span className="text-amber-900">LOCKED — अभी रिलीज़ नहीं हुआ</span>
                </>
              )}
            </div>
          </div>
          <button
            disabled={togglingPhase}
            onClick={() => handleTogglePhase('admit_card_released')}
            className={`px-4 py-2 rounded-lg text-xs font-bold text-white transition-all shrink-0 ${
              config.admit_card_released
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-green-700 hover:bg-green-800'
            }`}
          >
            {config.admit_card_released ? 'लॉक करें' : 'LIVE करें'}
          </button>
        </div>

        <div
          className={`rounded-xl p-4 border-2 flex items-center justify-between gap-3 ${
            config.results_released
              ? 'bg-green-50 border-green-400'
              : 'bg-slate-50 border-slate-300'
          }`}
        >
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Online Result Release ({config.result_date || '6 जनवरी 2027'})
            </div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5 flex items-center gap-1.5">
              {config.results_released ? (
                <>
                  <Unlock className="w-4 h-4 text-green-700" />
                  <span className="text-green-800">LIVE — रिजल्ट ऑनलाइन दिख रहा है</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-slate-600" />
                  <span className="text-slate-700">LOCKED — अभी घोषित नहीं हुआ</span>
                </>
              )}
            </div>
          </div>
          <button
            disabled={togglingPhase}
            onClick={() => handleTogglePhase('results_released')}
            className={`px-4 py-2 rounded-lg text-xs font-bold text-white transition-all shrink-0 ${
              config.results_released
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-[#0f2a5c] hover:bg-[#1a3a7a]'
            }`}
          >
            {config.results_released ? 'लॉक करें' : 'रिजल्ट LIVE करें'}
          </button>
        </div>
      </div>

      {/* Stats Counter Row (Class-wise) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-semibold">कुल रजिस्ट्रेशन</span>
            <Users className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-[#0f2a5c]">{totalCount}</div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 mb-1">Class 8th</div>
          <div className="text-2xl font-black text-indigo-700">{class8Count}</div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 mb-1">Class 9th</div>
          <div className="text-2xl font-black text-purple-700">{class9Count}</div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
          <div className="text-[11px] font-semibold text-slate-500 mb-1">Class 10th</div>
          <div className="text-2xl font-black text-amber-600">{class10Count}</div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm col-span-2 sm:col-span-1">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-semibold">कॉपी जांची गईं</span>
            <Award className="w-4 h-4 text-green-600" />
          </div>
          <div className="text-2xl font-black text-green-600">
            {evaluatedCount} / {totalCount}
          </div>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col lg:flex-row items-center justify-between gap-3">
        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="नाम, रोल नंबर, मोबाइल या स्कूल खोजें..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-[#0f2a5c]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white"
          >
            <option value="all">सभी कक्षाएं (All Classes)</option>
            <option value="8th">Class 8th</option>
            <option value="9th">Class 9th</option>
            <option value="10th">Class 10th</option>
          </select>

          <select
            value={selectedShift}
            onChange={(e) => setSelectedShift(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white"
          >
            <option value="all">सभी शिफ्ट</option>
            <option value="Shift 1">Shift 1</option>
            <option value="Shift 2">Shift 2</option>
          </select>

          <select
            value={selectedSchool}
            onChange={(e) => setSelectedSchool(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white max-w-[210px]"
          >
            <option value="all">सभी स्कूल</option>
            {uniqueSchools.map((sch) => (
              <option key={sch} value={sch}>{sch}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4">रोल नंबर</th>
                <th className="py-3 px-4">छात्र व पिता</th>
                <th className="py-3 px-4">कक्षा / शिफ्ट</th>
                <th className="py-3 px-4">मोबाइल</th>
                <th className="py-3 px-4">स्कूल व गांव</th>
                <th className="py-3 px-4 text-center">अंक / 50</th>
                <th className="py-3 px-4 text-center">कक्षा रैंक</th>
                <th className="py-3 px-4 text-right">PDF / कार्रवाई</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    कोई छात्र नहीं मिला।
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const marks = r.marks_obtained;
                  const isEditing = editingId === r.id;
                  const clsShort = (r.class_target || 'Class 10th').split(' (')[0];

                  return (
                    <tr key={r.id || r.roll_number} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-extrabold text-[#0f2a5c] whitespace-nowrap">
                        {r.roll_number}
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          {r.photo_base64 ? (
                            <img
                              src={r.photo_base64}
                              alt={r.student_name}
                              className="w-8 h-10 object-cover rounded border border-slate-300 shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-10 rounded border border-dashed border-slate-300 bg-slate-100 flex items-center justify-center text-[9px] text-slate-400 shrink-0">
                              No Pic
                            </div>
                          )}
                          <div>
                            <div className="font-bold text-slate-900">{r.student_name}</div>
                            <div className="text-[11px] text-slate-500">पिता: {r.father_name}</div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-bold text-[#0f2a5c]">{clsShort}</div>
                        <span
                          className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            r.shift_preference?.includes('Shift 1')
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-purple-100 text-purple-800'
                          }`}
                        >
                          {r.shift_preference?.includes('Shift 1') ? 'Shift 1' : 'Shift 2'}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-800">{r.phone}</div>
                        {r.whatsapp && r.whatsapp !== r.phone && (
                          <div className="text-[11px] text-green-600 font-semibold">WA: {r.whatsapp}</div>
                        )}
                      </td>

                      <td className="py-3 px-4 max-w-[190px]">
                        <div className="truncate font-medium text-slate-800" title={r.school_name}>
                          {r.school_name}
                        </div>
                        <div className="text-[11px] text-slate-500">{r.village_area}</div>
                      </td>

                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {isEditing ? (
                          <div className="flex items-center justify-center gap-1">
                            <input
                              type="number"
                              min={0}
                              max={50}
                              value={marksInput}
                              onChange={(e) => setMarksInput(e.target.value)}
                              className="w-14 px-1.5 py-1 border border-slate-300 rounded text-center font-bold text-xs"
                            />
                            <button
                              onClick={() => handleSaveMarks(r.id)}
                              disabled={savingMarks}
                              className="p-1 bg-green-600 text-white rounded hover:bg-green-700"
                              title="Save"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-center gap-1.5">
                            {typeof marks === 'number' ? (
                              <span className="font-extrabold text-sm text-[#0f2a5c]">{marks}</span>
                            ) : (
                              <span className="text-slate-400 italic text-[11px]">-</span>
                            )}
                            <button
                              onClick={() => {
                                setEditingId(r.id || null);
                                setMarksInput(typeof marks === 'number' ? String(marks) : '');
                              }}
                              className="p-1 text-slate-400 hover:text-blue-600 rounded"
                              title="Enter Marks"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {r.rank ? (
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-black ${
                              r.rank <= 10
                                ? 'bg-amber-500 text-white shadow-sm'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            #{r.rank}{r.rank <= 10 ? ' (Top 10)' : ''}
                          </span>
                        ) : (
                          <span className="text-slate-300 text-[11px]">-</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => generateAdmitCardPDF(r, config)}
                            className="px-2 py-1 bg-slate-100 hover:bg-[#0f2a5c] hover:text-white text-slate-700 rounded text-[11px] font-semibold transition-all inline-flex items-center gap-1"
                            title="Admit Card PDF"
                          >
                            <Download className="w-3 h-3" />
                            <span>Admit</span>
                          </button>
                          {typeof marks === 'number' && (
                            <button
                              onClick={() => generateResultCardPDF(r, config)}
                              className="px-2 py-1 bg-green-50 hover:bg-green-700 hover:text-white text-green-800 rounded text-[11px] font-semibold transition-all inline-flex items-center gap-1"
                              title="Result Scorecard PDF"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Result</span>
                            </button>
                          )}
                          {r.id && (
                            <button
                              onClick={() => handleDelete(r)}
                              className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-all"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Config Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-[#0f2a5c] mb-4 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#f5a623]" />
              <span>STSE 2028 परीक्षा तिथियां व सेटिंग्स</span>
            </h3>

            <form onSubmit={handleSaveConfig} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  एडमिट कार्ड जारी तिथि (Admit Card Date)
                </label>
                <input
                  type="text"
                  placeholder="उदा: 1 जनवरी 2027"
                  value={configForm.admit_card_date || ''}
                  onChange={(e) => setConfigForm({ ...configForm, admit_card_date: e.target.value })}
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  परीक्षा की तारीख (Exam Date)
                </label>
                <input
                  type="text"
                  placeholder="उदा: 3 जनवरी 2027 (रविवार)"
                  value={configForm.exam_date || ''}
                  onChange={(e) => setConfigForm({ ...configForm, exam_date: e.target.value })}
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  रिजल्ट घोषणा तिथि (Result Date)
                </label>
                <input
                  type="text"
                  placeholder="उदा: 6 जनवरी 2027"
                  value={configForm.result_date || ''}
                  onChange={(e) => setConfigForm({ ...configForm, result_date: e.target.value })}
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  परीक्षा केंद्र (Venue Address)
                </label>
                <textarea
                  rows={2}
                  value={configForm.venue || ''}
                  onChange={(e) => setConfigForm({ ...configForm, venue: e.target.value })}
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  परीक्षा शिफ्ट 1
                </label>
                <input
                  type="text"
                  value={configForm.shifts?.[0] || ''}
                  onChange={(e) => {
                    const next = [...(configForm.shifts || [])];
                    next[0] = e.target.value;
                    setConfigForm({ ...configForm, shifts: next });
                  }}
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                  परीक्षा शिफ्ट 2
                </label>
                <input
                  type="text"
                  value={configForm.shifts?.[1] || ''}
                  onChange={(e) => {
                    const next = [...(configForm.shifts || [])];
                    next[1] = e.target.value;
                    setConfigForm({ ...configForm, shifts: next });
                  }}
                  className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowConfigModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-sm font-semibold hover:bg-slate-50"
                >
                  रद्द करें
                </button>
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="px-5 py-2 bg-[#0f2a5c] text-white rounded-xl text-sm font-bold hover:bg-[#153e75]"
                >
                  {savingConfig ? 'सेव हो रहा है...' : 'सेव करें'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
