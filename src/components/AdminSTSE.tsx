import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Users, Search, Download, Edit2, Check, RefreshCw, Calendar,
  Award, Trophy, FileSpreadsheet, Printer, Trash2, Calculator,
  Lock, Unlock, FileText, Ban, CheckCircle2, AlertTriangle, Upload,
  SlidersHorizontal, QrCode, BarChart3, Grid3x3, MessageCircle
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid
} from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  getAllSTSERegistrations,
  updateSTSERegistrationMarks,
  updateSTSESubjectMarks,
  updateSTSERegistrationDetails,
  updateSTSEAttendance,
  updateSTSEFollowup,
  autoAllocateRoomsAndSeats,
  bulkAssignSTSESchedule,
  bulkImportSTSEMarks,
  getSTSEConfig,
  updateSTSEConfig,
  deleteSTSERegistration,
  recalculateSTSERanks,
  BulkMarksRow,
} from '../lib/stse';
import {
  generateAdmitCardPDF,
  generateResultCardPDF,
  generateMeritCertificatePDF,
  generateSTSEPosterPDF,
  cleanForPdf,
  STSERegistration,
  STSEConfig,
} from '../lib/admitCardPdf';
import STSEQRScannerModal from './STSEQRScannerModal';

const CLASS_OPTIONS = [
  'Class 8th (Batch 2028)',
  'Class 9th (Batch 2028)',
  'Class 10th (Matric 2028)',
];

function parseSimpleCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export default function AdminSTSE() {
  const [registrations, setRegistrations] = useState<STSERegistration[]>([]);
  const [config, setConfig] = useState<STSEConfig>({
    exam_date: '3 जनवरी 2027 (रविवार)',
    admit_card_date: '1 जनवरी 2027',
    result_date: '6 जनवरी 2027',
    admit_card_released: false,
    results_released: false,
    venue: 'Sunrise Classes & Academy, Champanagar, Nikhar Gramin Vikash Sansthan Building, Purnia (Bihar) - 854201',
    shifts: ['Shift 1: 09:30 AM - 10:30 AM', 'Shift 2: 11:30 AM - 12:30 PM'],
  });

  const [viewMode, setViewMode] = useState<'manage' | 'analytics'>('manage');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [selectedShift, setSelectedShift] = useState<string>('all');
  const [selectedSchool, setSelectedSchool] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'active' | 'suspect' | 'rejected'>('all');

  // Inline marks editing
  const [editingMarksId, setEditingMarksId] = useState<string | null>(null);
  const [marksInput, setMarksInput] = useState<string>('');
  const [savingMarks, setSavingMarks] = useState(false);

  // Fast Quick Marks Entry (Total OR Subject-wise M/S/R)
  const [quickMode, setQuickMode] = useState<'total' | 'subject'>('subject');
  const [quickRoll, setQuickRoll] = useState('');
  const [quickMarks, setQuickMarks] = useState('');
  const [quickMath, setQuickMath] = useState('');
  const [quickSci, setQuickSci] = useState('');
  const [quickReas, setQuickReas] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickFeedback, setQuickFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const quickRollRef = useRef<HTMLInputElement>(null);
  const quickMarksRef = useRef<HTMLInputElement>(null);
  const quickMathRef = useRef<HTMLInputElement>(null);

  // Actions
  const [calculatingRanks, setCalculatingRanks] = useState(false);
  const [allocatingRooms, setAllocatingRooms] = useState(false);
  const [togglingPhase, setTogglingPhase] = useState(false);
  const [uploadingCsv, setUploadingCsv] = useState(false);
  const csvInputRef = useRef<HTMLInputElement>(null);

  // Modals
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [configForm, setConfigForm] = useState<STSEConfig>(config);
  const [savingConfig, setSavingConfig] = useState(false);

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [showQRScanner, setShowQRScanner] = useState(false);
  const [bulkDate, setBulkDate] = useState('');
  const [bulkShift, setBulkShift] = useState('');
  const [savingBulk, setSavingBulk] = useState(false);

  const [editStudent, setEditStudent] = useState<STSERegistration | null>(null);
  const [savingStudent, setSavingStudent] = useState(false);

  const uniqueSchools = useMemo(
    () => Array.from(new Set(registrations.map((r) => r.school_name).filter(Boolean))),
    [registrations]
  );

  // Quick match student by exact Roll No OR numeric suffix (e.g. "105" -> STSE-2028-105)
  const quickMatch = useMemo(() => {
    const raw = quickRoll.trim().toUpperCase();
    if (!raw) return null;
    const exact = registrations.find((r) => r.roll_number?.toUpperCase() === raw);
    if (exact) return exact;
    if (/^\d+$/.test(raw)) {
      return registrations.find((r) => r.roll_number?.endsWith(`-${raw}`)) || null;
    }
    return registrations.find((r) => r.roll_number?.toUpperCase().includes(raw)) || null;
  }, [quickRoll, registrations]);

  // Fraud & duplicate detection
  const { phoneCounts, nameCounts } = useMemo(() => {
    const pCounts = new Map<string, number>();
    const nCounts = new Map<string, number>();
    for (const r of registrations) {
      if (r.status === 'rejected') continue;
      if (r.phone) pCounts.set(r.phone, (pCounts.get(r.phone) || 0) + 1);
      const nameKey = `${(r.student_name || '').trim().replace(/\s+/g, ' ').toLowerCase()}|${(r.father_name || '').trim().replace(/\s+/g, ' ').toLowerCase()}`;
      if (nameKey !== '|') nCounts.set(nameKey, (nCounts.get(nameKey) || 0) + 1);
    }
    return { phoneCounts: pCounts, nameCounts: nCounts };
  }, [registrations]);

  const isSuspect = (r: STSERegistration) => {
    if (r.status === 'rejected') return false;
    const pCount = phoneCounts.get(r.phone) || 0;
    const nameKey = `${(r.student_name || '').trim().replace(/\s+/g, ' ').toLowerCase()}|${(r.father_name || '').trim().replace(/\s+/g, ' ').toLowerCase()}`;
    return pCount > 1 || (nameCounts.get(nameKey) || 0) > 1;
  };

  const getDuplicateLabels = (r: STSERegistration) => {
    const labels: string[] = [];
    if (r.status === 'rejected') return labels;
    const pCount = phoneCounts.get(r.phone) || 0;
    if (pCount > 1) labels.push(`Same Phone (${pCount}x)`);
    const nameKey = `${(r.student_name || '').trim().replace(/\s+/g, ' ').toLowerCase()}|${(r.father_name || '').trim().replace(/\s+/g, ' ').toLowerCase()}`;
    const nCount = nameCounts.get(nameKey) || 0;
    if (nCount > 1) labels.push(`Duplicate Name (${nCount}x)`);
    return labels;
  };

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
      r.village_area?.toLowerCase().includes(q) ||
      r.room_number?.toLowerCase().includes(q) ||
      r.exam_date?.toLowerCase().includes(q);

    const matchesClass = selectedClass === 'all' || (r.class_target || '').includes(selectedClass);
    const matchesShift = selectedShift === 'all' || (r.shift_preference || '').includes(selectedShift);
    const matchesSchool = selectedSchool === 'all' || r.school_name === selectedSchool;

    const matchesStatus =
      selectedStatus === 'all' ||
      (selectedStatus === 'active' && r.status !== 'rejected') ||
      (selectedStatus === 'rejected' && r.status === 'rejected') ||
      (selectedStatus === 'suspect' && isSuspect(r));

    return matchesSearch && matchesClass && matchesShift && matchesSchool && matchesStatus;
  });

  // Core KPI stats
  const activeRegs = registrations.filter((r) => r.status !== 'rejected');
  const totalActive = activeRegs.length;
  const rejectedCount = registrations.filter((r) => r.status === 'rejected').length;
  const suspectCount = registrations.filter((r) => isSuspect(r)).length;
  const presentCount = activeRegs.filter((r) => r.attendance_status === 'present').length;
  const admittedCount = activeRegs.filter((r) => r.followup_status === 'admitted').length;
  const class8Count = activeRegs.filter((r) => (r.class_target || '').includes('8th')).length;
  const class9Count = activeRegs.filter((r) => (r.class_target || '').includes('9th')).length;
  const class10Count = activeRegs.filter((r) => !r.class_target || r.class_target.includes('10th')).length;
  const evaluatedCount = activeRegs.filter((r) => typeof r.marks_obtained === 'number').length;

  // Analytics datasets
  const villageChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of activeRegs) {
      const label = cleanForPdf(r.village_area || 'Other').slice(0, 16);
      map.set(label, (map.get(label) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [activeRegs]);

  const schoolChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of activeRegs) {
      const label = cleanForPdf(r.school_name || 'Other').slice(0, 18);
      map.set(label, (map.get(label) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);
  }, [activeRegs]);

  const funnelData = [
    { stage: 'Registered', count: totalActive },
    { stage: 'Present', count: presentCount },
    { stage: 'Evaluated', count: evaluatedCount },
    { stage: 'Admitted', count: admittedCount },
  ];

  const sendWhatsAppReminder = (r: STSERegistration) => {
    const phone = (r.whatsapp || r.phone || '').replace(/\D/g, '');
    const fullPhone = phone.length === 10 ? `91${phone}` : phone;
    const msg =
      `नमस्ते *${r.student_name}*!\n` +
      `आपकी *STSE 2027-28* (Sunrise Talent Search Exam) से जुड़ी जानकारी:\n` +
      `• रोल नंबर: *${r.roll_number}*\n` +
      `• कक्षा: *${(r.class_target || 'Class 10th').split(' (')[0]}*\n` +
      `• परीक्षा तिथि: *${r.exam_date || config.exam_date || '3 जनवरी 2027 (रविवार)'}*\n` +
      `• शिफ्ट: *${r.shift_preference || 'Shift 1'}*\n` +
      (r.room_number ? `• कमरा / सीट: *${r.room_number} / ${r.seat_number || '-'}*\n` : '') +
      `\nकृपया समय से 30 मिनट पहले एडमिट कार्ड + School ID / Aadhaar Card लेकर पहुंचें।\n` +
      `— Sunrise Classes & Academy, Champanagar`;
    window.open(`https://wa.me/${fullPhone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handleQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickFeedback(null);
    if (!quickMatch?.id) {
      setQuickFeedback({ type: 'err', msg: `"${quickRoll}" से कोई रोल नंबर नहीं मिला।` });
      return;
    }
    if (quickMatch.status === 'rejected') {
      setQuickFeedback({ type: 'err', msg: `${quickMatch.roll_number} Rejected है — अंक सेव नहीं हो सकते।` });
      return;
    }
    if (quickMatch.attendance_status !== 'present') {
      setQuickFeedback({
        type: 'err',
        msg: `${quickMatch.roll_number} अभी PRESENT नहीं है! पहले QR Scan या टेबल से Present मार्क करें, तभी रिजल्ट सेव होगा।`,
      });
      return;
    }

    setQuickSaving(true);
    let ok = false;
    let totalSaved = 0;

    if (quickMode === 'subject') {
      const m = parseFloat(quickMath || '0');
      const s = parseFloat(quickSci || '0');
      const rs = parseFloat(quickReas || '0');
      if (isNaN(m) || m < 0 || m > 20 || isNaN(s) || s < 0 || s > 20 || isNaN(rs) || rs < 0 || rs > 10) {
        setQuickSaving(false);
        setQuickFeedback({ type: 'err', msg: 'मान्य अंक डालें: Maths (0-20), Science (0-20), Reasoning (0-10)।' });
        return;
      }
      totalSaved = Math.round((m + s + rs) * 100) / 100;
      ok = await updateSTSESubjectMarks(quickMatch.id, m, s, rs);
      if (ok) {
        setRegistrations((prev) =>
          prev.map((r) =>
            r.id === quickMatch.id
              ? { ...r, math_marks: m, science_marks: s, reasoning_marks: rs, marks_obtained: totalSaved, status: 'evaluated' }
              : r
          )
        );
      }
    } else {
      const marksNum = parseFloat(quickMarks);
      if (isNaN(marksNum) || marksNum < 0 || marksNum > 50) {
        setQuickSaving(false);
        setQuickFeedback({ type: 'err', msg: 'कृपया 0 से 50 के बीच सही अंक दर्ज करें।' });
        quickMarksRef.current?.focus();
        return;
      }
      totalSaved = marksNum;
      ok = await updateSTSERegistrationMarks(quickMatch.id, marksNum);
      if (ok) {
        setRegistrations((prev) =>
          prev.map((r) => (r.id === quickMatch.id ? { ...r, marks_obtained: marksNum, status: 'evaluated' } : r))
        );
      }
    }

    setQuickSaving(false);
    if (ok) {
      setQuickFeedback({
        type: 'ok',
        msg: `सेव हो गया: ${quickMatch.roll_number} (${quickMatch.student_name}) — ${totalSaved} / 50`,
      });
      setQuickRoll('');
      setQuickMarks('');
      setQuickMath('');
      setQuickSci('');
      setQuickReas('');
      quickRollRef.current?.focus();
    } else {
      setQuickFeedback({ type: 'err', msg: 'अंक सेव करने में समस्या आई। कृपया दोबारा कोशिश करें।' });
    }
  };

  const handleAutoAllocateRooms = async () => {
    const capStr = window.prompt('एक कमरे (Room) में कितने छात्र बैठेंगे?', '30');
    if (capStr === null) return;
    const cap = parseInt(capStr, 10);
    if (isNaN(cap) || cap < 5 || cap > 200) {
      alert('कृपया 5 से 200 के बीच संख्या डालें।');
      return;
    }
    setAllocatingRooms(true);
    const res = await autoAllocateRoomsAndSeats(registrations, cap);
    setAllocatingRooms(false);
    if (res.error) {
      alert('Error: ' + res.error);
      return;
    }
    alert(`${res.updated} छात्रों को ${res.rooms} कमरों में Room & Seat नंबर मिल गए!`);
    fetchData();
  };

  const handleAttendanceToggle = async (r: STSERegistration) => {
    if (!r.id) return;
    const next: 'present' | 'absent' = r.attendance_status === 'present' ? 'absent' : 'present';
    setRegistrations((prev) => prev.map((x) => (x.id === r.id ? { ...x, attendance_status: next } : x)));
    await updateSTSEAttendance(r.id, next);
  };

  const handleFollowupChange = async (r: STSERegistration, next: 'pending' | 'called' | 'interested' | 'admitted') => {
    if (!r.id) return;
    setRegistrations((prev) => prev.map((x) => (x.id === r.id ? { ...x, followup_status: next } : x)));
    await updateSTSEFollowup(r.id, next);
  };

  const handleTogglePhase = async (field: 'admit_card_released' | 'results_released') => {
    const nextVal = !config[field];
    const label = field === 'admit_card_released' ? 'एडमिट कार्ड डाउनलोड' : 'ऑनलाइन रिजल्ट';
    const okConfirm = window.confirm(
      nextVal
        ? `क्या आप सभी स्वीकृत छात्रों के लिए "${label}" LIVE करना चाहते हैं?`
        : `क्या आप "${label}" को LOCK (बंद) करना चाहते हैं?`
    );
    if (!okConfirm) return;

    setTogglingPhase(true);
    const ok = await updateSTSEConfig({ [field]: nextVal });
    setTogglingPhase(false);
    if (ok) {
      setConfig((prev) => ({ ...prev, [field]: nextVal }));
      setConfigForm((prev) => ({ ...prev, [field]: nextVal }));
    } else {
      alert('सेटिंग बदलने में समस्या आई।');
    }
  };

  // 1-CLICK: Auto Room/Seat Allocate + Release ALL Admit Cards together
  const handleOneClickReleaseAdmitCards = async () => {
    if (config.admit_card_released) {
      return handleTogglePhase('admit_card_released');
    }
    const activeCount = registrations.filter((r) => r.status !== 'rejected').length;
    if (activeCount === 0) {
      alert('अभी कोई Active छात्र नहीं है।');
      return;
    }
    const okConfirm = window.confirm(
      `1-Click Admit Card Release:\n\n` +
      `• ${activeCount} Active छात्रों को अपने-आप Room & Seat नंबर मिल जाएंगे (30/Room)\n` +
      `• सभी के Admit Cards एक साथ LIVE हो जाएंगे\n\n` +
      `क्या आगे बढ़ें?`
    );
    if (!okConfirm) return;

    setTogglingPhase(true);
    const roomRes = await autoAllocateRoomsAndSeats(registrations, 30);
    if (roomRes.error) {
      setTogglingPhase(false);
      alert('Room/Seat देने में दिक्कत आई: ' + roomRes.error);
      return;
    }
    const ok = await updateSTSEConfig({ admit_card_released: true });
    setTogglingPhase(false);
    if (ok) {
      setConfig((prev) => ({ ...prev, admit_card_released: true }));
      setConfigForm((prev) => ({ ...prev, admit_card_released: true }));
      await fetchData();
      alert(`Done! ${roomRes.updated} छात्रों को ${roomRes.rooms} कमरों में Room/Seat मिल गए और सभी Admit Cards एक साथ LIVE हो गए!`);
    } else {
      alert('Admit Card LIVE करने में समस्या आई।');
    }
  };

  // 1-CLICK: Calculate Class-wise Ranks (Present only) + Publish ALL Results together
  const handleOneClickPublishResults = async () => {
    if (config.results_released) {
      return handleTogglePhase('results_released');
    }
    const readyList = registrations.filter(
      (r) => r.status !== 'rejected' && r.attendance_status === 'present' && typeof r.marks_obtained === 'number'
    );
    if (readyList.length === 0) {
      alert('अभी किसी भी Present छात्र के नंबर सेव नहीं हुए हैं। पहले Quick Marks Entry या Upload CSV से सभी के नंबर सेव करें, फिर यहाँ 1-Click Publish करें।');
      return;
    }
    const okConfirm = window.confirm(
      `1-Click Result Publish:\n\n` +
      `• ${readyList.length} Present छात्रों के नंबर Draft में तैयार हैं\n` +
      `• सभी की Class-wise Rank अपने-आप निकल जाएगी\n` +
      `• सभी Results एक साथ LIVE हो जाएंगे\n\n` +
      `क्या सभी Results अभी Publish करें?`
    );
    if (!okConfirm) return;

    setTogglingPhase(true);
    const rankRes = await recalculateSTSERanks(registrations);
    if (rankRes.error) {
      setTogglingPhase(false);
      alert('Rank निकालने में दिक्कत आई: ' + rankRes.error);
      return;
    }
    const ok = await updateSTSEConfig({ results_released: true });
    setTogglingPhase(false);
    if (ok) {
      setConfig((prev) => ({ ...prev, results_released: true }));
      setConfigForm((prev) => ({ ...prev, results_released: true }));
      await fetchData();
      alert(`Done! ${rankRes.updated} Present छात्रों की Class-wise Rank बन गई और सभी Results एक साथ LIVE हो गए!`);
    } else {
      alert('Result Publish करने में समस्या आई।');
    }
  };

  const handleRejectToggle = async (r: STSERegistration) => {
    if (!r.id) return;
    if (r.status === 'rejected') {
      if (!window.confirm(`"${r.student_name}" (${r.roll_number}) को फिर से Approve करें?`)) return;
      const res = await updateSTSERegistrationDetails(r.id, { status: 'registered', rejection_reason: '' });
      if (res.success) fetchData();
      else alert('Error: ' + res.error);
    } else {
      const reason = window.prompt(`"${r.student_name}" को Reject करने का कारण:`, 'Fake / Duplicate Entry');
      if (reason === null) return;
      const res = await updateSTSERegistrationDetails(r.id, {
        status: 'rejected',
        rejection_reason: reason.trim() || 'Invalid / Fraud Registration',
      });
      if (res.success) fetchData();
      else alert('Error: ' + res.error);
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
      setEditingMarksId(null);
      setMarksInput('');
      fetchData();
    } else {
      alert('अंक सेव करने में समस्या आई।');
    }
  };

  const handleSaveStudentEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editStudent?.id) return;
    setSavingStudent(true);
    const res = await updateSTSERegistrationDetails(editStudent.id, {
      student_name: editStudent.student_name,
      father_name: editStudent.father_name,
      phone: editStudent.phone,
      whatsapp: editStudent.whatsapp,
      class_target: editStudent.class_target,
      shift_preference: editStudent.shift_preference,
      exam_date: editStudent.exam_date,
      room_number: editStudent.room_number,
      seat_number: editStudent.seat_number,
      school_name: editStudent.school_name,
      village_area: editStudent.village_area,
      status: editStudent.status,
      rejection_reason: editStudent.rejection_reason,
      scholarship_percentage: editStudent.scholarship_percentage,
    });
    setSavingStudent(false);
    if (res.success) {
      setEditStudent(null);
      fetchData();
    } else {
      alert('Error: ' + res.error);
    }
  };

  const handleBulkAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetIds = filtered.filter((r) => r.id && r.status !== 'rejected').map((r) => r.id!);
    if (targetIds.length === 0) return alert('कोई सक्रिय छात्र नहीं है।');
    if (!bulkDate.trim() && !bulkShift.trim()) return alert('तारीख या शिफ्ट चुनें।');
    if (!window.confirm(`${targetIds.length} सक्रिय छात्रों पर लागू करें?`)) return;

    setSavingBulk(true);
    const res = await bulkAssignSTSESchedule(targetIds, bulkDate, bulkShift);
    setSavingBulk(false);
    if (res.error) alert('Error: ' + res.error);
    else {
      alert(`${res.updated} छात्रों की तिथि/शिफ्ट अपडेट हो गई!`);
      setShowBulkModal(false);
      setBulkDate('');
      setBulkShift('');
      fetchData();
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
      alert('STSE सेटिंग्स अपडेट हो गईं!');
    } else {
      alert('सेव करने में समस्या आई।');
    }
  };

  const handleRecalculateRanks = async () => {
    setCalculatingRanks(true);
    const res = await recalculateSTSERanks(registrations);
    setCalculatingRanks(false);
    if (res.error) alert('Error: ' + res.error);
    else {
      alert(`${res.updated} छात्रों की कक्षा-वार रैंक अपडेट हो गई!`);
      fetchData();
    }
  };

  const handleDelete = async (r: STSERegistration) => {
    if (!r.id) return;
    if (!window.confirm(`"${r.student_name}" (${r.roll_number}) को हमेशा के लिए हटाएं?`)) return;
    const ok = await deleteSTSERegistration(r.id);
    if (ok) fetchData();
    else alert('हटाने में समस्या आई।');
  };

  const handleExportCSV = () => {
    if (filtered.length === 0) return alert('कोई डेटा नहीं है।');
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Roll Number', 'Status', 'Attendance', 'Class', 'Room', 'Seat', 'Class Rank',
      'Student Name', 'Father Name', 'Phone', 'WhatsApp', 'School', 'Village',
      'Exam Date', 'Shift', 'Math/20', 'Science/20', 'Reasoning/10', 'Total/50',
      'Scholarship %', 'Follow-up', 'Rejection Reason'
    ];
    const rows = filtered.map((r) => [
      esc(r.roll_number),
      esc(r.status || 'registered'),
      esc(r.attendance_status || 'pending'),
      esc(r.class_target || 'Class 10th'),
      esc(r.room_number || ''),
      esc(r.seat_number || ''),
      r.rank ?? '',
      esc(r.student_name),
      esc(r.father_name),
      esc(r.phone),
      esc(r.whatsapp || r.phone),
      esc(r.school_name),
      esc(r.village_area),
      esc(r.exam_date || config.exam_date),
      esc(r.shift_preference),
      r.math_marks ?? '',
      r.science_marks ?? '',
      r.reasoning_marks ?? '',
      r.marks_obtained ?? '',
      r.scholarship_percentage ? `${r.scholarship_percentage}%` : '',
      esc(r.followup_status || 'pending'),
      esc(r.rejection_reason || ''),
    ]);
    const csvText = '\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `STSE_2028_Full_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadMarksTemplate = () => {
    const activeList = filtered.filter((r) => r.status !== 'rejected');
    if (activeList.length === 0) return alert('कोई सक्रिय छात्र नहीं है।');
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['roll_number', 'student_name', 'class_target', 'marks_obtained', 'scholarship_percentage'];
    const rows = activeList.map((r) => [
      esc(r.roll_number),
      esc(r.student_name),
      esc(r.class_target || 'Class 10th'),
      r.marks_obtained ?? '',
      r.scholarship_percentage ?? '',
    ]);
    const csvText = '\uFEFF' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'STSE_2028_Marks_Template.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCsvMarksUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCsv(true);
    try {
      const text = await file.text();
      const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) return alert('CSV फाइल खाली है।');
      const headers = parseSimpleCsvLine(lines[0]).map((h) => h.toLowerCase());
      const rollIdx = headers.findIndex((h) => h.includes('roll'));
      const marksIdx = headers.findIndex((h) => h.includes('mark'));
      const schIdx = headers.findIndex((h) => h.includes('scholar'));
      if (rollIdx === -1 || marksIdx === -1) {
        return alert('CSV में "roll_number" और "marks_obtained" कॉलम होने चाहिए।');
      }
      const rows: BulkMarksRow[] = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = parseSimpleCsvLine(lines[i]);
        const roll = cols[rollIdx];
        const rawMarks = cols[marksIdx];
        if (!roll || !rawMarks) continue;
        const marksNum = parseFloat(rawMarks);
        const schRaw = schIdx !== -1 ? cols[schIdx] : '';
        const schNum = schRaw ? parseFloat(schRaw) : undefined;
        rows.push({
          roll_number: roll,
          marks_obtained: marksNum,
          scholarship_percentage: schNum !== undefined && !isNaN(schNum) ? schNum : undefined,
        });
      }
      const res = await bulkImportSTSEMarks(rows);
      alert(`अपलोड पूरा हुआ! अपडेट: ${res.updated} | नहीं मिले: ${res.notFound.length}`);
      fetchData();
    } catch (err) {
      console.error(err);
      alert('CSV पढ़ने में समस्या आई।');
    } finally {
      setUploadingCsv(false);
      if (csvInputRef.current) csvInputRef.current.value = '';
    }
  };

  const handlePrintAttendanceSheet = () => {
    const activeList = filtered.filter((r) => r.status !== 'rejected');
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();

    doc.setFillColor(15, 42, 92);
    doc.rect(0, 0, pageW, 25, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13.5);
    doc.text('SUNRISE TALENT SEARCH EXAMINATION 2028 (STSE)', pageW / 2, 11, { align: 'center' });
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'normal');
    doc.text(`Attendance & ID Sheet  |  Approved: ${activeList.length}  |  Class: ${selectedClass === 'all' ? 'All' : selectedClass}`, pageW / 2, 18, { align: 'center' });

    const tableRows = activeList.map((r, i) => [
      i + 1,
      '',
      r.roll_number,
      r.seat_number || '-',
      `${cleanForPdf(r.student_name)}\nS/O: ${cleanForPdf(r.father_name)}`,
      `${(r.class_target || '10th').replace('Class ', '').split(' ')[0]}\n${r.shift_preference?.includes('Shift 1') ? 'S1' : 'S2'}`,
      '[ ] ID OK',
      '',
    ]);

    autoTable(doc, {
      startY: 30,
      head: [['#', 'Photo', 'Roll No', 'Seat', 'Student & Father', 'Cls/Sft', 'ID Check', 'Signature']],
      body: tableRows,
      theme: 'grid',
      headStyles: { fillColor: [15, 42, 92], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.5 },
      styles: { fontSize: 7.3, cellPadding: 2, minCellHeight: 16, valign: 'middle' },
      columnStyles: {
        0: { cellWidth: 7 },
        1: { cellWidth: 14 },
        2: { cellWidth: 23, fontStyle: 'bold' },
        3: { cellWidth: 15, fontStyle: 'bold' },
        4: { cellWidth: 50 },
        5: { cellWidth: 18 },
        6: { cellWidth: 19, halign: 'center' },
        7: { cellWidth: 42 },
      },
      didDrawCell: (data) => {
        if (data.section === 'body' && data.column.index === 1) {
          const student = activeList[data.row.index];
          if (student?.photo_base64) {
            try {
              const fmt = student.photo_base64.startsWith('data:image/png') ? 'PNG' : 'JPEG';
              doc.addImage(student.photo_base64, fmt, data.cell.x + 1.5, data.cell.y + 1, 11, 14);
            } catch {
              // ignore
            }
          }
        }
      },
    });
    doc.save(`STSE_2028_Attendance_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  return (
    <div className="space-y-5">
      <input ref={csvInputRef} type="file" accept=".csv,text/csv" onChange={handleCsvMarksUpload} className="hidden" />

      {/* Top Header */}
      <div className="bg-gradient-to-r from-[#0f2a5c] to-[#153e75] rounded-2xl p-6 text-white shadow-lg flex flex-col gap-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#f5a623] mb-1">
              <Trophy className="w-4 h-4" />
              STSE 2027-28 Command Center
            </div>
            <h2 className="text-2xl font-extrabold text-white">
              सनराइज प्रतिभा खोज परीक्षा 2028 (प्रबंधन)
            </h2>
            <p className="text-slate-200 text-xs sm:text-sm mt-1">
              एडमिट कार्ड: <strong>{config.admit_card_date || '1 जनवरी 2027'}</strong> | परीक्षा:{' '}
              <strong>{config.exam_date}</strong> | रिजल्ट: <strong>{config.result_date || '6 जनवरी 2027'}</strong>
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-center">
            <div className="flex bg-white/10 rounded-xl p-1 border border-white/15">
              <button
                onClick={() => setViewMode('manage')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  viewMode === 'manage' ? 'bg-[#f5a623] text-[#0f2a5c]' : 'text-slate-200'
                }`}
              >
                Management
              </button>
              <button
                onClick={() => setViewMode('analytics')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                  viewMode === 'analytics' ? 'bg-[#f5a623] text-[#0f2a5c]' : 'text-slate-200'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                Analytics
              </button>
            </div>
            <button onClick={fetchData} className="p-2 bg-white/10 hover:bg-white/20 rounded-xl text-slate-200" title="Refresh">
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowConfigModal(true)}
            className="px-3 py-2 bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl text-xs font-semibold flex items-center gap-1.5"
          >
            <Calendar className="w-3.5 h-3.5 text-[#f5a623]" />
            तिथि व सेटिंग्स
          </button>

          <button
            onClick={() => generateSTSEPosterPDF(config)}
            className="px-3 py-2 bg-pink-600 hover:bg-pink-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow"
          >
            <QrCode className="w-3.5 h-3.5" />
            Poster PDF (QR)
          </button>

          <button
            onClick={() => {
              setBulkDate(config.exam_date || '');
              setBulkShift('');
              setShowBulkModal(true);
            }}
            className="px-3 py-2 bg-indigo-500 hover:bg-indigo-600 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            2-दिन डेट/शिफ्ट
          </button>

          <button
            onClick={handleAutoAllocateRooms}
            disabled={allocatingRooms}
            className="px-3 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow disabled:opacity-60"
          >
            <Grid3x3 className="w-3.5 h-3.5" />
            {allocatingRooms ? 'सेटिंग...' : 'Auto Room/Seat'}
          </button>

          <button
            onClick={handleRecalculateRanks}
            disabled={calculatingRanks}
            className="px-3 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow disabled:opacity-60"
          >
            <Calculator className="w-3.5 h-3.5" />
            {calculatingRanks ? 'रैंक बन रही...' : 'कक्षा-वार रैंक निकालें'}
          </button>

          <button
            onClick={handleDownloadMarksTemplate}
            className="px-3 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow"
          >
            <Download className="w-3.5 h-3.5" />
            Template CSV
          </button>

          <button
            onClick={() => csvInputRef.current?.click()}
            disabled={uploadingCsv}
            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload CSV
          </button>

          <button
            onClick={handleExportCSV}
            className="px-3 py-2 bg-green-700 hover:bg-green-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel/CSV
          </button>

          <button
            onClick={() => setShowQRScanner(true)}
            className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 shadow"
          >
            <QrCode className="w-4 h-4" />
            QR Scan Attendance
          </button>

          <button
            onClick={handlePrintAttendanceSheet}
            className="px-3 py-2 bg-[#f5a623] hover:bg-[#d48806] text-[#0f2a5c] rounded-xl text-xs font-bold flex items-center gap-1.5 shadow"
          >
            <Printer className="w-3.5 h-3.5" />
            अटेंडेंस शीट
          </button>
        </div>
      </div>

      {/* 1-CLICK PHASE RELEASE CONTROLS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div
          className={`rounded-xl p-4 border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            config.admit_card_released ? 'bg-green-50 border-green-400' : 'bg-amber-50 border-amber-300'
          }`}
        >
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              1-Click Admit Card ({config.admit_card_date || '1 जनवरी 2027'})
            </div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5 flex items-center gap-1.5">
              {config.admit_card_released ? (
                <>
                  <Unlock className="w-4 h-4 text-green-700 shrink-0" />
                  <span className="text-green-800">LIVE — सभी छात्र डाउनलोड कर सकते हैं</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-amber-700 shrink-0" />
                  <span className="text-amber-900">LOCKED — {totalActive} छात्रों के तैयार</span>
                </>
              )}
            </div>
            {!config.admit_card_released && (
              <div className="text-[11px] text-amber-800 mt-0.5">
                एक क्लिक में Auto Room/Seat + सभी Admit Card LIVE
              </div>
            )}
          </div>
          <button
            disabled={togglingPhase}
            onClick={handleOneClickReleaseAdmitCards}
            className={`px-4 py-2.5 rounded-lg text-xs font-extrabold text-white shrink-0 shadow ${
              config.admit_card_released ? 'bg-amber-600 hover:bg-amber-700' : 'bg-green-700 hover:bg-green-800'
            }`}
          >
            {togglingPhase ? 'प्रोसेस...' : config.admit_card_released ? 'लॉक करें' : '1-Click ALL Release'}
          </button>
        </div>

        <div
          className={`rounded-xl p-4 border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            config.results_released ? 'bg-green-50 border-green-400' : 'bg-slate-50 border-slate-300'
          }`}
        >
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
              1-Click Result Publish ({config.result_date || '6 जनवरी 2027'})
            </div>
            <div className="text-sm font-extrabold text-slate-900 mt-0.5 flex items-center gap-1.5">
              {config.results_released ? (
                <>
                  <Unlock className="w-4 h-4 text-green-700 shrink-0" />
                  <span className="text-green-800">LIVE — सभी रिजल्ट ऑनलाइन दिख रहे हैं</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4 text-slate-600 shrink-0" />
                  <span className="text-slate-800">DRAFT — {evaluatedCount} / {presentCount} Present के नंबर सेव</span>
                </>
              )}
            </div>
            {!config.results_released && (
              <div className="text-[11px] text-slate-600 mt-0.5">
                पहले नंबर सेव करें, फिर एक क्लिक में Rank + Publish!
              </div>
            )}
          </div>
          <button
            disabled={togglingPhase}
            onClick={handleOneClickPublishResults}
            className={`px-4 py-2.5 rounded-lg text-xs font-extrabold text-white shrink-0 shadow ${
              config.results_released ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#0f2a5c] hover:bg-[#1a3a7a]'
            }`}
          >
            {togglingPhase ? 'प्रोसेस...' : config.results_released ? 'लॉक करें' : '1-Click Publish ALL'}
          </button>
        </div>
      </div>

      {/* ANALYTICS VIEW */}
      {viewMode === 'analytics' ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {funnelData.map((item) => (
              <div key={item.stage} className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
                <div className="text-xs font-bold text-slate-500 uppercase">{item.stage}</div>
                <div className="text-3xl font-black text-[#0f2a5c] mt-1">{item.count}</div>
                {item.stage !== 'Registered' && totalActive > 0 && (
                  <div className="text-xs font-semibold text-green-700 mt-0.5">
                    {((item.count / totalActive) * 100).toFixed(1)}% of registered
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
              <h3 className="text-sm font-bold text-[#0f2a5c] mb-4">गांव-वार रजिस्ट्रेशन (Top Villages)</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={villageChartData} margin={{ top: 5, right: 10, left: -15, bottom: 35 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-25} textAnchor="end" interval={0} />
                    <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#0f2a5c" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm">
              <h3 className="text-sm font-bold text-[#0f2a5c] mb-4">स्कूल-वार रजिस्ट्रेशन (Top Schools)</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={schoolChartData} margin={{ top: 5, right: 10, left: -15, bottom: 35 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-25} textAnchor="end" interval={0} />
                    <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#f5a623" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* FAST QUICK MARKS ENTRY BAR (Total OR Subject-wise M/S/R) */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border-2 border-[#0f2a5c]/20 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
              <div>
                <div className="text-sm font-extrabold text-[#0f2a5c]">
                  तेज़ नंबर एंट्री (Quick Marks Entry) — सीधा सेव!
                </div>
                <div className="text-[11px] text-slate-500">
                  रोल नंबर (सिर्फ़ <strong>101, 105...</strong>) लिखें → Enter → नंबर लिखें → Enter!
                </div>
              </div>
              <div className="inline-flex bg-slate-100 rounded-lg p-0.5 text-[11px] font-bold self-start">
                <button
                  type="button"
                  onClick={() => setQuickMode('subject')}
                  className={`px-2.5 py-1 rounded-md ${quickMode === 'subject' ? 'bg-[#0f2a5c] text-white' : 'text-slate-600'}`}
                >
                  Subject-wise (M/S/R)
                </button>
                <button
                  type="button"
                  onClick={() => setQuickMode('total')}
                  className={`px-2.5 py-1 rounded-md ${quickMode === 'total' ? 'bg-[#0f2a5c] text-white' : 'text-slate-600'}`}
                >
                  Direct Total /50
                </button>
              </div>
            </div>

            <form onSubmit={handleQuickSave} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-3">
                <label className="block text-[10px] font-bold text-slate-700 mb-1">रोल नंबर</label>
                <input
                  ref={quickRollRef}
                  type="text"
                  placeholder="जैसे: 101"
                  value={quickRoll}
                  onChange={(e) => {
                    setQuickRoll(e.target.value);
                    setQuickFeedback(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && quickMatch) {
                      e.preventDefault();
                      if (quickMode === 'subject') quickMathRef.current?.focus();
                      else quickMarksRef.current?.focus();
                    }
                  }}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-bold text-[#0f2a5c] focus:outline-none focus:border-[#0f2a5c]"
                />
              </div>

              {quickMode === 'subject' ? (
                <>
                  <div className="sm:col-span-1">
                    <label className="block text-[10px] font-bold text-slate-700 mb-1">Math /20</label>
                    <input
                      ref={quickMathRef}
                      type="number"
                      step="0.5"
                      min={0}
                      max={20}
                      value={quickMath}
                      onChange={(e) => setQuickMath(e.target.value)}
                      className="w-full px-2 py-2 border border-slate-300 rounded-xl text-sm font-bold text-center"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-[10px] font-bold text-slate-700 mb-1">Sci /20</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={20}
                      value={quickSci}
                      onChange={(e) => setQuickSci(e.target.value)}
                      className="w-full px-2 py-2 border border-slate-300 rounded-xl text-sm font-bold text-center"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <label className="block text-[10px] font-bold text-slate-700 mb-1">Reas /10</label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      max={10}
                      value={quickReas}
                      onChange={(e) => setQuickReas(e.target.value)}
                      className="w-full px-2 py-2 border border-slate-300 rounded-xl text-sm font-bold text-center"
                    />
                  </div>
                </>
              ) : (
                <div className="sm:col-span-3">
                  <label className="block text-[10px] font-bold text-slate-700 mb-1">कुल अंक (0–50)</label>
                  <input
                    ref={quickMarksRef}
                    type="number"
                    step="0.5"
                    min={0}
                    max={50}
                    placeholder="जैसे: 42"
                    value={quickMarks}
                    onChange={(e) => setQuickMarks(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm font-bold text-slate-900"
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={quickSaving || !quickMatch}
                  className="w-full py-2 bg-green-700 hover:bg-green-800 disabled:bg-slate-300 text-white font-bold rounded-xl text-sm transition-colors"
                >
                  {quickSaving ? 'सेव...' : 'सेव करें'}
                </button>
              </div>

              <div className="sm:col-span-4">
                {quickMatch ? (
                  <div
                    className={`px-3 py-1.5 rounded-xl border text-xs leading-tight ${
                      quickMatch.status === 'rejected'
                        ? 'bg-red-50 border-red-300 text-red-800'
                        : 'bg-blue-50 border-blue-200 text-[#0f2a5c]'
                    }`}
                  >
                    <div className="font-extrabold truncate flex items-center gap-1.5">
                      <span>{quickMatch.student_name}</span>
                      {quickMatch.attendance_status === 'present' ? (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-green-100 text-green-800 shrink-0">✓ Present</span>
                      ) : (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 shrink-0">⚠ Not Present</span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-600 truncate">
                      {quickMatch.roll_number} • {(quickMatch.class_target || '10th').split(' (')[0]}
                      {typeof quickMatch.marks_obtained === 'number' ? ` • अभी: ${quickMatch.marks_obtained}/50` : ''}
                    </div>
                  </div>
                ) : (
                  <div className="px-3 py-2 rounded-xl border border-dashed border-slate-200 text-[11px] text-slate-400 text-center">
                    {quickRoll.trim() ? 'कोई छात्र नहीं मिला' : 'यहाँ छात्र का नाम दिखेगा'}
                  </div>
                )}
              </div>
            </form>

            {quickFeedback && (
              <div
                className={`mt-2.5 px-3 py-2 rounded-lg text-xs font-bold ${
                  quickFeedback.type === 'ok'
                    ? 'bg-green-50 border border-green-300 text-green-800'
                    : 'bg-red-50 border border-red-300 text-red-800'
                }`}
              >
                {quickFeedback.msg}
              </div>
            )}
          </div>

          {/* Stats Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
            <div className="bg-white rounded-xl p-3 border border-slate-200 shadow-sm">
              <div className="text-[10px] font-bold text-slate-500 uppercase">Active</div>
              <div className="text-xl font-black text-[#0f2a5c]">{totalActive}</div>
            </div>
            <div className="bg-white rounded-xl p-3 border border-slate-200 shadow-sm">
              <div className="text-[10px] font-bold text-slate-500 uppercase">Class 8th</div>
              <div className="text-xl font-black text-indigo-700">{class8Count}</div>
            </div>
            <div className="bg-white rounded-xl p-3 border border-slate-200 shadow-sm">
              <div className="text-[10px] font-bold text-slate-500 uppercase">Class 9th</div>
              <div className="text-xl font-black text-purple-700">{class9Count}</div>
            </div>
            <div className="bg-white rounded-xl p-3 border border-slate-200 shadow-sm">
              <div className="text-[10px] font-bold text-slate-500 uppercase">Class 10th</div>
              <div className="text-xl font-black text-amber-600">{class10Count}</div>
            </div>
            <div className="bg-white rounded-xl p-3 border border-slate-200 shadow-sm">
              <div className="text-[10px] font-bold text-teal-700 uppercase">Present</div>
              <div className="text-xl font-black text-teal-700">{presentCount}</div>
            </div>
            <div className="bg-white rounded-xl p-3 border border-slate-200 shadow-sm">
              <div className="text-[10px] font-bold text-green-700 uppercase">Checked</div>
              <div className="text-xl font-black text-green-600">{evaluatedCount}</div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedStatus(selectedStatus === 'suspect' ? 'all' : 'suspect')}
              className={`text-left rounded-xl p-3 border shadow-sm ${
                selectedStatus === 'suspect' ? 'bg-amber-100 border-amber-500' : 'bg-white border-amber-200 hover:bg-amber-50'
              }`}
            >
              <div className="text-[10px] font-bold text-amber-700 uppercase flex items-center gap-0.5">
                <AlertTriangle className="w-3 h-3" /> Suspects
              </div>
              <div className="text-xl font-black text-amber-700">{suspectCount}</div>
            </button>
            <button
              type="button"
              onClick={() => setSelectedStatus(selectedStatus === 'rejected' ? 'all' : 'rejected')}
              className={`text-left rounded-xl p-3 border shadow-sm ${
                selectedStatus === 'rejected' ? 'bg-red-100 border-red-500' : 'bg-white border-red-200 hover:bg-red-50'
              }`}
            >
              <div className="text-[10px] font-bold text-red-700 uppercase flex items-center gap-0.5">
                <Ban className="w-3 h-3" /> Rejected
              </div>
              <div className="text-xl font-black text-red-700">{rejectedCount}</div>
            </button>
          </div>

          {/* Search & Filters */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col lg:flex-row items-center justify-between gap-3">
            <div className="relative w-full lg:w-72">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="नाम, रोल, मोबाइल, कमरा खोजें..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-[#0f2a5c]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
              <select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white"
              >
                <option value="all">All Status</option>
                <option value="active">Active Only</option>
                <option value="suspect">Suspects / Duplicates</option>
                <option value="rejected">Rejected</option>
              </select>
              <select
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white"
              >
                <option value="all">All Classes</option>
                <option value="8th">Class 8th</option>
                <option value="9th">Class 9th</option>
                <option value="10th">Class 10th</option>
              </select>
              <select
                value={selectedShift}
                onChange={(e) => setSelectedShift(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white"
              >
                <option value="all">All Shifts</option>
                <option value="Shift 1">Shift 1</option>
                <option value="Shift 2">Shift 2</option>
              </select>
              <select
                value={selectedSchool}
                onChange={(e) => setSelectedSchool(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white max-w-[170px]"
              >
                <option value="all">All Schools</option>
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
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                    <th className="py-3 px-3">रोल / सीट</th>
                    <th className="py-3 px-3">छात्र व स्टेटस</th>
                    <th className="py-3 px-3">कक्षा / शिफ्ट</th>
                    <th className="py-3 px-3">हाज़िरी</th>
                    <th className="py-3 px-3 text-center">अंक / 50</th>
                    <th className="py-3 px-3 text-center">रैंक / CRM</th>
                    <th className="py-3 px-3 text-right">PDF / कंट्रोल</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        कोई छात्र नहीं मिला।
                      </td>
                    </tr>
                  ) : (
                    filtered.map((r) => {
                      const marks = r.marks_obtained;
                      const isEditingMarks = editingMarksId === r.id;
                      const isRejected = r.status === 'rejected';
                      const dupLabels = getDuplicateLabels(r);
                      const clsShort = (r.class_target || 'Class 10th').split(' (')[0];

                      return (
                        <tr
                          key={r.id || r.roll_number}
                          className={
                            isRejected
                              ? 'bg-red-50/60 opacity-80'
                              : dupLabels.length > 0
                              ? 'bg-amber-50/40'
                              : 'hover:bg-slate-50/70'
                          }
                        >
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="font-extrabold text-[#0f2a5c]">{r.roll_number}</div>
                            {r.room_number && (
                              <div className="text-[10px] text-teal-700 font-bold">
                                {r.room_number} • {r.seat_number || '-'}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              {r.photo_base64 ? (
                                <img src={r.photo_base64} alt={r.student_name} className="w-8 h-10 object-cover rounded border border-slate-300 shrink-0" />
                              ) : (
                                <div className="w-8 h-10 rounded border border-dashed border-slate-300 bg-slate-100 flex items-center justify-center text-[8px] text-slate-400 shrink-0">
                                  No Pic
                                </div>
                              )}
                              <div>
                                <div className="font-bold text-slate-900">{r.student_name}</div>
                                <div className="text-[10px] text-slate-500">
                                  {r.phone} • {cleanForPdf(r.village_area)}
                                </div>
                                <div className="flex flex-wrap gap-1 mt-0.5">
                                  {isRejected && (
                                    <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-bold">
                                      REJECTED{r.rejection_reason ? `: ${r.rejection_reason}` : ''}
                                    </span>
                                  )}
                                  {dupLabels.map((lbl) => (
                                    <span key={lbl} className="px-1.5 py-0.5 rounded bg-amber-200 text-amber-900 text-[9px] font-bold">
                                      {lbl}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="font-bold text-[#0f2a5c]">{clsShort}</div>
                            <div className="text-[10px] text-slate-500">{r.exam_date || config.exam_date}</div>
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
                                r.shift_preference?.includes('Shift 1') ? 'bg-amber-100 text-amber-800' : 'bg-purple-100 text-purple-800'
                              }`}
                            >
                              {r.shift_preference?.includes('Shift 1') ? 'Shift 1' : 'Shift 2'}
                            </span>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            {!isRejected && (
                              <button
                                onClick={() => handleAttendanceToggle(r)}
                                className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-all ${
                                  r.attendance_status === 'present'
                                    ? 'bg-teal-600 text-white border-teal-600'
                                    : r.attendance_status === 'absent'
                                    ? 'bg-red-100 text-red-700 border-red-300'
                                    : 'bg-slate-50 text-slate-600 border-slate-300 hover:bg-teal-50'
                                }`}
                              >
                                {r.attendance_status === 'present'
                                  ? 'Present'
                                  : r.attendance_status === 'absent'
                                  ? 'Absent'
                                  : 'Mark P/A'}
                              </button>
                            )}
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            {isEditingMarks ? (
                              <div className="flex items-center justify-center gap-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={50}
                                  value={marksInput}
                                  onChange={(e) => setMarksInput(e.target.value)}
                                  className="w-12 px-1 py-1 border border-slate-300 rounded text-center font-bold text-xs"
                                />
                                <button
                                  onClick={() => handleSaveMarks(r.id)}
                                  disabled={savingMarks}
                                  className="p-1 bg-green-600 text-white rounded"
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <div>
                                <div className="flex items-center justify-center gap-1">
                                  {typeof marks === 'number' ? (
                                    <span className="font-extrabold text-sm text-[#0f2a5c]">{marks}</span>
                                  ) : (
                                    <span className="text-slate-400 italic text-[11px]">-</span>
                                  )}
                                  {!isRejected && (
                                    <button
                                      onClick={() => {
                                        setEditingMarksId(r.id || null);
                                        setMarksInput(typeof marks === 'number' ? String(marks) : '');
                                      }}
                                      className="p-0.5 text-slate-400 hover:text-blue-600"
                                    >
                                      <Edit2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                                {(typeof r.math_marks === 'number' || typeof r.science_marks === 'number') && (
                                  <div className="text-[9px] text-slate-500">
                                    M:{r.math_marks ?? 0} S:{r.science_marks ?? 0} R:{r.reasoning_marks ?? 0}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <div className="flex flex-col items-center gap-1">
                              {r.rank && (
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                    r.rank <= 10 ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  #{r.rank}{r.rank <= 10 ? ' Top10' : ''}
                                </span>
                              )}
                              {!isRejected && (
                                <select
                                  value={r.followup_status || 'pending'}
                                  onChange={(e) => handleFollowupChange(r, e.target.value as any)}
                                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                                    r.followup_status === 'admitted'
                                      ? 'bg-green-100 text-green-800 border-green-300'
                                      : r.followup_status === 'interested'
                                      ? 'bg-blue-100 text-blue-800 border-blue-300'
                                      : r.followup_status === 'called'
                                      ? 'bg-amber-100 text-amber-800 border-amber-300'
                                      : 'bg-white text-slate-500 border-slate-200'
                                  }`}
                                >
                                  <option value="pending">Pending</option>
                                  <option value="called">Called</option>
                                  <option value="interested">Interested</option>
                                  <option value="admitted">Admitted</option>
                                </select>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              {!isRejected && (
                                <button
                                  onClick={() => sendWhatsAppReminder(r)}
                                  className="p-1 text-green-600 hover:bg-green-50 rounded"
                                  title="WhatsApp Reminder"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                onClick={() => setEditStudent({ ...r })}
                                className="p-1 text-slate-500 hover:text-[#0f2a5c] hover:bg-blue-50 rounded"
                                title="Edit Details"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                              </button>
                              {!isRejected && (
                                <button
                                  onClick={() => generateAdmitCardPDF(r, config)}
                                  className="px-1.5 py-1 bg-slate-100 hover:bg-[#0f2a5c] hover:text-white text-slate-700 rounded text-[10px] font-semibold"
                                  title="Admit Card PDF"
                                >
                                  Admit
                                </button>
                              )}
                              {!isRejected && typeof marks === 'number' && (
                                <>
                                  <button
                                    onClick={() => generateResultCardPDF(r, config)}
                                    className="px-1.5 py-1 bg-green-50 hover:bg-green-700 hover:text-white text-green-800 rounded text-[10px] font-semibold"
                                    title="Scorecard PDF"
                                  >
                                    Res
                                  </button>
                                  <button
                                    onClick={() => generateMeritCertificatePDF(r, config)}
                                    className="px-1.5 py-1 bg-amber-50 hover:bg-amber-600 hover:text-white text-amber-800 rounded text-[10px] font-semibold"
                                    title="Certificate PDF"
                                  >
                                    Cert
                                  </button>
                                </>
                              )}
                              {r.id && (
                                <button
                                  onClick={() => handleRejectToggle(r)}
                                  className={`p-1 rounded ${
                                    isRejected ? 'text-green-700 hover:bg-green-100' : 'text-amber-600 hover:bg-amber-100'
                                  }`}
                                  title={isRejected ? 'Re-Approve' : 'Reject'}
                                >
                                  {isRejected ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                                </button>
                              )}
                              {r.id && (
                                <button
                                  onClick={() => handleDelete(r)}
                                  className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded"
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
        </>
      )}

      {/* BULK DATE/SHIFT MODAL */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-[#0f2a5c] mb-1">2-दिन डेट / शिफ्ट बल्क सेट करें</h3>
            <p className="text-xs text-slate-500 mb-4">
              फिल्टर में दिख रहे <strong>{filtered.filter((r) => r.status !== 'rejected').length} सक्रिय छात्रों</strong> पर लागू होगा।
            </p>
            <form onSubmit={handleBulkAssign} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">परीक्षा तिथि</label>
                <input
                  type="text"
                  placeholder="उदा: 3 जनवरी 2027 (रविवार)"
                  value={bulkDate}
                  onChange={(e) => setBulkDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">शिफ्ट (वैकल्पिक)</label>
                <select
                  value={bulkShift}
                  onChange={(e) => setBulkShift(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
                >
                  <option value="">-- शिफ्ट न बदलें --</option>
                  {(config.shifts || ['Shift 1: 09:30 AM - 10:30 AM', 'Shift 2: 11:30 AM - 12:30 PM']).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowBulkModal(false)} className="px-4 py-2 border border-slate-300 rounded-xl text-sm font-semibold">रद्द</button>
                <button type="submit" disabled={savingBulk} className="px-5 py-2 bg-[#0f2a5c] text-white rounded-xl text-sm font-bold">{savingBulk ? '...' : 'लागू करें'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* STUDENT EDIT MODAL */}
      {editStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-[#0f2a5c] mb-4">एडिट करें ({editStudent.roll_number})</h3>
            <form onSubmit={handleSaveStudentEdit} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">छात्र का नाम</label>
                  <input value={editStudent.student_name} onChange={(e) => setEditStudent({ ...editStudent, student_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">पिता का नाम</label>
                  <input value={editStudent.father_name} onChange={(e) => setEditStudent({ ...editStudent, father_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">मोबाइल</label>
                  <input value={editStudent.phone} onChange={(e) => setEditStudent({ ...editStudent, phone: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">कक्षा</label>
                  <select value={editStudent.class_target || CLASS_OPTIONS[2]} onChange={(e) => setEditStudent({ ...editStudent, class_target: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    {CLASS_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Exam Date</label>
                  <input value={editStudent.exam_date || ''} onChange={(e) => setEditStudent({ ...editStudent, exam_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Shift</label>
                  <select value={editStudent.shift_preference || ''} onChange={(e) => setEditStudent({ ...editStudent, shift_preference: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    {(config.shifts || ['Shift 1: 09:30 AM - 10:30 AM', 'Shift 2: 11:30 AM - 12:30 PM']).map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Room No</label>
                  <input value={editStudent.room_number || ''} onChange={(e) => setEditStudent({ ...editStudent, room_number: e.target.value })} placeholder="Room 1" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Seat No</label>
                  <input value={editStudent.seat_number || ''} onChange={(e) => setEditStudent({ ...editStudent, seat_number: e.target.value })} placeholder="R1-01" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Scholarship %</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={editStudent.scholarship_percentage ?? ''}
                    onChange={(e) => setEditStudent({ ...editStudent, scholarship_percentage: e.target.value === '' ? undefined : parseFloat(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
                  <select value={editStudent.status || 'registered'} onChange={(e) => setEditStudent({ ...editStudent, status: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                    <option value="registered">Registered</option>
                    <option value="evaluated">Evaluated</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
              </div>
              {editStudent.status === 'rejected' && (
                <div>
                  <label className="block text-xs font-bold text-red-700 mb-1">Reject Reason</label>
                  <input value={editStudent.rejection_reason || ''} onChange={(e) => setEditStudent({ ...editStudent, rejection_reason: e.target.value })} className="w-full px-3 py-2 border border-red-300 rounded-lg" />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setEditStudent(null)} className="px-4 py-2 border border-slate-300 rounded-xl font-semibold">रद्द</button>
                <button type="submit" disabled={savingStudent} className="px-5 py-2 bg-[#0f2a5c] text-white rounded-xl font-bold">{savingStudent ? '...' : 'अपडेट करें'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIG MODAL */}
      {showConfigModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-[#0f2a5c] mb-4 flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#f5a623]" />
              STSE 2027-28 सेटिंग्स
            </h3>
            <form onSubmit={handleSaveConfig} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">एडमिट कार्ड तिथि</label>
                <input type="text" value={configForm.admit_card_date || ''} onChange={(e) => setConfigForm({ ...configForm, admit_card_date: e.target.value })} className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">डिफ़ॉल्ट परीक्षा तिथि</label>
                <input type="text" value={configForm.exam_date || ''} onChange={(e) => setConfigForm({ ...configForm, exam_date: e.target.value })} className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">रिजल्ट तिथि</label>
                <input type="text" value={configForm.result_date || ''} onChange={(e) => setConfigForm({ ...configForm, result_date: e.target.value })} className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">परीक्षा केंद्र</label>
                <textarea rows={2} value={configForm.venue || ''} onChange={(e) => setConfigForm({ ...configForm, venue: e.target.value })} className="w-full px-3.5 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">शिफ्ट 1</label>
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
                <label className="block text-xs font-bold uppercase text-slate-700 mb-1">शिफ्ट 2</label>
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
                <button type="button" onClick={() => setShowConfigModal(false)} className="px-4 py-2 border border-slate-300 rounded-xl text-sm font-semibold">रद्द</button>
                <button type="submit" disabled={savingConfig} className="px-5 py-2 bg-[#0f2a5c] text-white rounded-xl text-sm font-bold">{savingConfig ? '...' : 'सेव करें'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showQRScanner && (
        <STSEQRScannerModal
          registrations={registrations}
          onClose={() => setShowQRScanner(false)}
          onMarkedPresent={(id) =>
            setRegistrations((prev) =>
              prev.map((x) => (x.id === id ? { ...x, attendance_status: 'present' } : x))
            )
          }
        />
      )}
    </div>
  );
}
