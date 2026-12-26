import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Download, Search, AlertCircle, CheckCircle, Phone, MapPin, Clock,
  ArrowRight, Camera, X, Award, Share2, Users, FileCheck2, BarChart3,
  Calendar, Trophy, Lock, ShieldCheck, Ban
} from 'lucide-react';
import Seo from '../components/Seo';
import {
  registerForSTSE,
  getRegistrationsByRollOrPhone,
  getResultByNameAndRoll,
  getRegistrationForVerify,
  getSTSEConfig,
} from '../lib/stse';
import {
  generateAdmitCardPDF,
  generateResultCardPDF,
  generateMeritCertificatePDF,
  resizeImageToPassportSize,
  STSERegistration,
  STSEConfig,
} from '../lib/admitCardPdf';

const CLASS_OPTIONS = [
  'Class 8th (Batch 2028)',
  'Class 9th (Batch 2028)',
  'Class 10th (Matric 2028)',
];

const CLASS_DISPLAY: Record<string, { short: string; sub: string; tab: string }> = {
  'Class 8th (Batch 2028)': {
    short: 'Class 8th (नया सत्र)',
    sub: 'अभी 7वीं में हैं → 8वीं में जाएंगे',
    tab: '7वीं → 8वीं (Class 8th)',
  },
  'Class 9th (Batch 2028)': {
    short: 'Class 9th (नया सत्र)',
    sub: 'अभी 8वीं में हैं → 9वीं में जाएंगे',
    tab: '8वीं → 9वीं (Class 9th)',
  },
  'Class 10th (Matric 2028)': {
    short: 'Class 10th (मैट्रिक 2028)',
    sub: 'अभी 9वीं में हैं → 10वीं में जाएंगे',
    tab: '9वीं → 10वीं (Class 10th)',
  },
};

const LOCAL_SCHOOLS = [
  'राजकीय उच्च विद्यालय, चंपानगर (Govt High School Champanagar)',
  'उच्च माध्यमिक विद्यालय, श्रीनगर (High School Srinagar)',
  'उत्क्रमित माध्यमिक विद्यालय (Upgraded High School)',
  'आदर्श मध्य विद्यालय, चंपानगर',
  'एस.एन.एस. हाई स्कूल (SNS High School)',
  'संत जोसेफ / होली क्रॉस स्कूल',
  'ज्ञान भारती पब्लिक स्कूल',
  'डी.ए.वी. पब्लिक स्कूल / अन्य निजी विद्यालय',
  'अन्य स्कूल (Other School)',
];

const LOCAL_VILLAGES = [
  'चंपानगर (Champanagar)',
  'रामनगर (Ramnagar)',
  'मसूरिया (Masuraiya)',
  'प्राणपट्टी (Pranpatti)',
  'जगनी (Jagni)',
  'जगनी A (Jagni A)',
  'जगनी B (Jagni B)',
  'जगनी C (Jagni C)',
  'जयमंगला (Jaymangla)',
  'कोहबरा (Kohbara)',
  'कथा जगन्नाथपुर (Katha Jagannathpur)',
  'पोखरिया (Pokhariya)',
  'अशरफ नगर (Ashraf Nagar)',
  'प्रसादपुर (Prasadpur)',
  'मोगलाहा (Moghlaha)',
  'चड़िया रहिका (Chariya Rahika)',
  'अयोध्या नगर (Ayodhya Nagar)',
  'अन्य गांव / क्षेत्र (Other)',
];

const OTHER_VILLAGE_OPTION = 'अन्य गांव / क्षेत्र (Other)';

const SYLLABUS_BY_CLASS: Record<string, { basis: string; math: string; science: string; reasoning: string }> = {
  'Class 8th (Batch 2028)': {
    basis: 'कक्षा 7वीं के मुख्य अध्यायों पर आधारित',
    math: 'पूर्णांक, भिन्न एवं दशमलव, सरल समीकरण, रेखाएँ और कोण, परिमाप एवं क्षेत्रफल',
    science: 'ऊष्मा, अम्ल-क्षारक एवं लवण, भौतिक एवं रासायनिक परिवर्तन, गति एवं समय, प्रकाश',
    reasoning: 'नंबर सीरीज, पैटर्न पहचान, कोडिंग-डिकोडिंग, दिशा ज्ञान, सरल पहेलियाँ',
  },
  'Class 9th (Batch 2028)': {
    basis: 'कक्षा 8वीं के मुख्य अध्यायों पर आधारित',
    math: 'परिमेय संख्याएँ, एक चर वाले रैखिक समीकरण, चतुर्भुज, वर्ग-वर्गमूल, क्षेत्रमिति',
    science: 'बल एवं दाब, घर्षण, ध्वनि, प्रकाश, धातु एवं अधातु, कोशिका संरचना',
    reasoning: 'नंबर व अल्फाबेट सीरीज, कोडिंग-डिकोडिंग, मिसिंग नंबर, दिशा व तार्किक प्रश्न',
  },
  'Class 10th (Matric 2028)': {
    basis: 'कक्षा 9वीं के Bihar Board पाठ्यक्रम पर आधारित',
    math: 'संख्या पद्धति, बहुपद, दो चर वाले रैखिक समीकरण, त्रिभुज, पृष्ठीय क्षेत्रफल और आयतन',
    science: 'गति एवं बल के नियम, गुरुत्वाकर्षण, पदार्थ की संरचना, परमाणु-अणु, कोशिका एवं ऊतक',
    reasoning: 'नंबर सीरीज, कोडिंग-डिकोडिंग, मिसिंग नंबर, दिशा ज्ञान, तार्किक पैटर्न',
  },
};

export default function ScholarshipPage() {
  const [config, setConfig] = useState<STSEConfig>({
    exam_date: '3 जनवरी 2027 (रविवार)',
    admit_card_date: '1 जनवरी 2027',
    result_date: '6 जनवरी 2027',
    admit_card_released: false,
    results_released: false,
    venue: 'Sunrise Classes & Academy, Champanagar, Nikhar Gramin Vikash Sansthan Building, Purnia (Bihar) - 854201',
    shifts: ['Shift 1: 09:30 AM - 10:30 AM', 'Shift 2: 11:30 AM - 12:30 PM'],
  });

  const [activeTab, setActiveTab] = useState<'register' | 'admit' | 'result'>('register');
  const [syllabusClass, setSyllabusClass] = useState<string>(CLASS_OPTIONS[2]);

  const [formData, setFormData] = useState({
    student_name: '',
    father_name: '',
    phone: '',
    whatsapp: '',
    school_name: LOCAL_SCHOOLS[0],
    custom_school: '',
    village_area: LOCAL_VILLAGES[0],
    custom_village: '',
    shift_preference: 'Shift 1: 09:30 AM - 10:30 AM',
    class_target: CLASS_OPTIONS[2],
  });

  const [photoBase64, setPhotoBase64] = useState<string>('');
  const [photoLoading, setPhotoLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(false);
  const [successRegistration, setSuccessRegistration] = useState<STSERegistration | null>(null);
  const [duplicateRegistration, setDuplicateRegistration] = useState<STSERegistration | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  // Lookup state for Admit Card tab
  const [searchQuery, setSearchQuery] = useState('');
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<STSERegistration[]>([]);
  const [searchError, setSearchError] = useState('');

  // Strict lookup state for Result tab (Name + Unique Roll Number)
  const [resultName, setResultName] = useState('');
  const [resultRoll, setResultRoll] = useState('');
  const [resultLoading, setResultLoading] = useState(false);
  const [resultRecord, setResultRecord] = useState<STSERegistration | null>(null);
  const [resultError, setResultError] = useState('');

  const jumpToPortal = (tab: 'register' | 'admit' | 'result') => {
    setActiveTab(tab);
    setSearchError('');
    setSearchResults([]);
    setTimeout(() => {
      document.getElementById('register-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const shareOnWhatsApp = (rollNo?: string, studentName?: string, cls?: string) => {
    const shareUrl = `${window.location.origin}/stse`;
    const msg = rollNo
      ? `मैंने *STSE 2027-28 (Sunrise Talent Search Exam)* में बिल्कुल FREE रजिस्ट्रेशन कर लिया है!\nमेरा रोल नंबर: *${rollNo}*${studentName ? ` (${studentName}` : ''}${cls ? ` - ${cls})` : studentName ? ')' : ''}\n\n📅 एडमिट कार्ड: *${config.admit_card_date || '1 जनवरी 2027'}*\n📝 ऑफलाइन परीक्षा: *${config.exam_date || '3 जनवरी 2027'}*\n🏆 ऑनलाइन रिजल्ट: *${config.result_date || '6 जनवरी 2027'}*\n\nClass 8th, 9th & 10th के छात्रों के लिए — *Top 10 को Up to 100% तक Scholarship*!\nतुम भी अभी फ्री फॉर्म भरो:\n${shareUrl}`
      : `*STSE 2027-28 — Sunrise Classes, Champanagar*\nकक्षा 8वीं, 9वीं और 10वीं के छात्रों के लिए 100% निःशुल्क प्रतिभा खोज परीक्षा!\n\n📅 एडमिट कार्ड: ${config.admit_card_date || '1 जनवरी 2027'}\n📝 परीक्षा तिथि: ${config.exam_date || '3 जनवरी 2027'}\n🏆 ऑनलाइन रिजल्ट: ${config.result_date || '6 जनवरी 2027'}\n\n*Top 10 को Up to 100% तक Scholarship* (Class-wise)!\nअभी फ्री रजिस्ट्रेशन करें:\n${shareUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMessage('कृपया मान्य फोटो फाइल (JPG, PNG या WEBP) चुनें।');
      return;
    }

    try {
      setPhotoLoading(true);
      const resized = await resizeImageToPassportSize(file);
      setPhotoBase64(resized);
      setErrorMessage('');
    } catch (err) {
      console.error('Photo resize error', err);
      setErrorMessage('फोटो लोड करने में समस्या आई। कृपया दूसरी फोटो चुनें।');
    } finally {
      setPhotoLoading(false);
    }
  };

  const removePhoto = () => {
    setPhotoBase64('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // Gate QR Code verification state (/stse?verify=STSE-2028-101)
  const [searchParams] = useSearchParams();
  const verifyRoll = searchParams.get('verify');
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyRecord, setVerifyRecord] = useState<STSERegistration | null>(null);

  useEffect(() => {
    getSTSEConfig().then((cfg) => {
      setConfig(cfg);
      if (cfg.shifts && cfg.shifts.length > 0) {
        setFormData((prev) => ({ ...prev, shift_preference: cfg.shifts![0] }));
      }
    });
  }, []);

  useEffect(() => {
    if (!verifyRoll) return;
    setVerifyLoading(true);
    getRegistrationForVerify(verifyRoll).then((rec) => {
      setVerifyRecord(rec);
      setVerifyLoading(false);
    });
  }, [verifyRoll]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setDuplicateRegistration(null);

    if (!formData.student_name.trim() || !formData.father_name.trim() || !formData.phone.trim()) {
      setErrorMessage('कृपया सभी आवश्यक जानकारी (नाम, पिता का नाम और मोबाइल नंबर) भरें।');
      return;
    }
    if (formData.phone.trim().length < 10) {
      setErrorMessage('कृपया मान्य 10-अंकों का मोबाइल नंबर दर्ज करें।');
      return;
    }
    if (formData.village_area === OTHER_VILLAGE_OPTION && !formData.custom_village.trim()) {
      setErrorMessage('कृपया अपने गांव या मोहल्ले का नाम लिखें।');
      return;
    }
    if (!photoBase64) {
      setErrorMessage('कृपया अपनी साफ़ पासपोर्ट साइज फोटो अपलोड करें (एडमिट कार्ड एवं परीक्षा वेरिफिकेशन के लिए अनिवार्य)।');
      document.getElementById('passport-photo-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    setLoading(true);
    const finalSchool =
      formData.school_name === 'अन्य स्कूल (Other School)' && formData.custom_school.trim()
        ? formData.custom_school.trim()
        : formData.school_name;
    const finalVillage =
      formData.village_area === OTHER_VILLAGE_OPTION
        ? formData.custom_village.trim()
        : formData.village_area;

    const res = await registerForSTSE({
      student_name: formData.student_name.trim(),
      father_name: formData.father_name.trim(),
      phone: formData.phone.trim(),
      whatsapp: formData.whatsapp.trim() || formData.phone.trim(),
      school_name: finalSchool,
      village_area: finalVillage,
      shift_preference: formData.shift_preference,
      class_target: formData.class_target,
      exam_date: config.exam_date,
      photo_base64: photoBase64 || undefined,
    });

    setLoading(false);
    if (res.success && res.registration) {
      setSuccessRegistration(res.registration);
      // Only auto-download PDF if Admit Card release toggle is ON
      if (config.admit_card_released) {
        setTimeout(() => {
          generateAdmitCardPDF(res.registration!, config);
        }, 700);
      }
    } else if (res.isDuplicate && res.registration) {
      setDuplicateRegistration(res.registration);
      setErrorMessage(res.error || 'इस नाम एवं मोबाइल नंबर से पहले ही रजिस्ट्रेशन हो चुका है।');
    } else {
      setErrorMessage(res.error || 'रजिस्ट्रेशन में समस्या आई। कृपया पुनः प्रयास करें।');
    }
  };

  const handleSearchLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearchError('');
    setSearchResults([]);
    if (!searchQuery.trim()) {
      setSearchError('कृपया रोल नंबर या मोबाइल नंबर दर्ज करें।');
      return;
    }
    setSearchLoading(true);
    const results = await getRegistrationsByRollOrPhone(searchQuery.trim());
    setSearchLoading(false);
    if (results.length > 0) {
      setSearchResults(results);
    } else {
      setSearchError('कोई रजिस्ट्रेशन नहीं मिला। कृपया सही रोल नंबर या 10-अंकों का मोबाइल नंबर दर्ज करें।');
    }
  };

  const handleResultLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setResultError('');
    setResultRecord(null);
    if (!resultName.trim() || !resultRoll.trim()) {
      setResultError('कृपया अपना पूरा नाम और यूनिक रोल नंबर (दोनों) दर्ज करें।');
      return;
    }
    setResultLoading(true);
    const record = await getResultByNameAndRoll(resultName.trim(), resultRoll.trim());
    setResultLoading(false);
    if (record) {
      setResultRecord(record);
    } else {
      setResultError('कोई रिजल्ट नहीं मिला। कृपया ठीक वही नाम और रोल नंबर डालें जो आपके एडमिट कार्ड पर लिखा है।');
    }
  };

  const activeSyllabus = SYLLABUS_BY_CLASS[syllabusClass] || SYLLABUS_BY_CLASS[CLASS_OPTIONS[2]];

  const timelineSteps = [
    {
      step: 'चरण 1',
      title: 'ऑनलाइन रजिस्ट्रेशन',
      date: 'अभी जारी (Open)',
      desc: 'फ्री फॉर्म भरें व रोल नंबर पाएं',
      status: 'active' as const,
    },
    {
      step: 'चरण 2',
      title: 'एडमिट कार्ड जारी',
      date: config.admit_card_date || '1 जनवरी 2027',
      desc: config.admit_card_released ? 'डाउनलोड चालू है' : 'इसी पोर्टल पर उपलब्ध होगा',
      status: config.admit_card_released ? ('active' as const) : ('upcoming' as const),
    },
    {
      step: 'चरण 3',
      title: 'ऑफलाइन परीक्षा',
      date: config.exam_date || '3 जनवरी 2027 (रविवार)',
      desc: 'सनराइज कैंपस, चंपानगर (OMR)',
      status: 'upcoming' as const,
    },
    {
      step: 'चरण 4',
      title: 'ऑनलाइन रिजल्ट',
      date: config.result_date || '6 जनवरी 2027',
      desc: config.results_released ? 'रिजल्ट लाइव है' : 'घर बैठे रोल नंबर से देखें',
      status: config.results_released ? ('active' as const) : ('upcoming' as const),
    },
  ];

  // ─── GATE QR VERIFICATION VIEW (/stse?verify=STSE-2028-101) ───
  if (verifyRoll) {
    const isRejected = verifyRecord?.status === 'rejected';
    return (
      <div className="min-h-screen bg-[#f7f7f5] flex flex-col items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl border-2 border-[#0f2a5c] overflow-hidden">
          <div className={`p-5 text-white text-center ${!verifyRecord ? 'bg-slate-700' : isRejected ? 'bg-red-700' : 'bg-green-700'}`}>
            {verifyLoading ? (
              <div className="text-sm font-bold">Checking Admit Card...</div>
            ) : !verifyRecord ? (
              <>
                <AlertCircle className="w-10 h-10 mx-auto mb-1" />
                <div className="text-lg font-extrabold">INVALID ROLL NUMBER</div>
                <div className="text-xs opacity-90">{verifyRoll}</div>
              </>
            ) : isRejected ? (
              <>
                <Ban className="w-10 h-10 mx-auto mb-1" />
                <div className="text-lg font-extrabold">REJECTED / BLOCKED</div>
                <div className="text-xs opacity-90">{verifyRecord.rejection_reason || 'Entry Not Allowed'}</div>
              </>
            ) : (
              <>
                <ShieldCheck className="w-10 h-10 mx-auto mb-1" />
                <div className="text-lg font-extrabold">VERIFIED ADMIT CARD</div>
                <div className="text-xs opacity-90">STSE 2027-28 — Sunrise Classes, Champanagar</div>
              </>
            )}
          </div>

          {verifyRecord && (
            <div className="p-5 space-y-3 text-sm">
              <div className="flex items-center gap-4">
                {verifyRecord.photo_base64 ? (
                  <img src={verifyRecord.photo_base64} alt={verifyRecord.student_name} className="w-20 h-24 object-cover rounded border-2 border-[#0f2a5c] shrink-0" />
                ) : (
                  <div className="w-20 h-24 border-2 border-dashed border-gray-300 rounded flex items-center justify-center text-[10px] text-gray-400 text-center p-1 shrink-0">
                    Check Original ID
                  </div>
                )}
                <div className="space-y-1 text-xs">
                  <div className="text-base font-extrabold text-[#0f2a5c]">{verifyRecord.student_name}</div>
                  <div><strong>Roll:</strong> {verifyRecord.roll_number}</div>
                  <div><strong>Father:</strong> {verifyRecord.father_name}</div>
                  <div><strong>Class:</strong> {verifyRecord.class_target || 'Class 10th'}</div>
                </div>
              </div>
              <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-xs space-y-1">
                <div><strong>Exam Date:</strong> {verifyRecord.exam_date || config.exam_date}</div>
                <div><strong>Shift:</strong> {verifyRecord.shift_preference}</div>
                <div><strong>Room / Seat:</strong> {verifyRecord.room_number ? `${verifyRecord.room_number} / ${verifyRecord.seat_number || '-'}` : 'As per gate list'}</div>
                <div><strong>School:</strong> {verifyRecord.school_name}</div>
              </div>
            </div>
          )}

          <div className="px-5 pb-5">
            <Link to="/stse" className="block w-full py-2.5 text-center bg-[#0f2a5c] text-white font-bold rounded-lg text-sm hover:bg-[#1a3a7a]">
              Back to STSE 2027-28 Portal
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f3ee] text-[#1f2937] font-sans antialiased">
      <Seo
        title="STSE 2027-28 | Class 8th, 9th & 10th Scholarship Test - Sunrise Classes"
        description="Free offline OMR scholarship test (STSE 2027-28) for Class 8th, 9th & 10th students in Champanagar, Purnia. Exam: 3 Jan 2027, Admit Card: 1 Jan 2027, Result: 6 Jan 2027. Top 10 eligible for up to 100% scholarship."
        keywords="STSE 2027-28, Sunrise Classes Champanagar, Class 8 9 10 scholarship exam Purnia, free talent search test Bihar, STSE admit card, STSE result"
        url="/stse"
      />

      {/* ═══════════════════════════════════════════════
          INSTITUTIONAL MASTHEAD
      ═══════════════════════════════════════════════ */}
      <header className="bg-[#0b1f44] text-white">
        <div className="max-w-5xl mx-auto px-4 py-3.5 sm:py-4 flex flex-col sm:flex-row items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-3.5 flex-1 w-full sm:w-auto">
            <img
              src="/sunrise-logo.png"
              alt="Sunrise Classes Logo"
              className="w-11 h-11 sm:w-14 sm:h-14 object-contain rounded-sm bg-white p-1 shrink-0 ring-1 ring-white/20"
              onError={(e) => {
                (e.target as HTMLImageElement).style.display = 'none';
              }}
            />
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-semibold tracking-[0.18em] uppercase text-[#e5b342]">
                Sunrise Classes &amp; Academy
              </div>
              <div className="text-base sm:text-xl font-bold leading-tight text-white truncate">
                सनराइज क्लासेज एवं अकादमी
              </div>
              <div className="text-[11px] text-slate-300 mt-0.5 truncate">
                Nikhar Gramin Vikash Sansthan Building, Champanagar, Purnia — 854201
              </div>
            </div>
          </div>
          <div className="w-full sm:w-auto flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0 border-t border-white/10 sm:border-0 pt-2 sm:pt-0">
            <a
              href="tel:9973152070"
              className="inline-flex items-center gap-1.5 text-[#f3ca65] font-semibold text-xs sm:text-sm hover:text-white transition-colors tabular-nums"
            >
              <Phone className="w-3.5 h-3.5" />
              +91 99731 52070
            </a>
            <div className="text-[10px] sm:text-[11px] text-slate-400">सोम–शनि · 7:00 AM – 7:00 PM</div>
          </div>
        </div>
        <div className="h-[3px] bg-[#c98e17]" />
      </header>

      {/* ═══════════════════════════════════════════════
          OFFICIAL EXAMINATION BULLETIN HERO
      ═══════════════════════════════════════════════ */}
      <section className="bg-white border-b border-[#ddd9ce]">
        <div className="max-w-5xl mx-auto px-4 py-7 sm:py-11">
          <div className="max-w-3xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 text-[10px] sm:text-[11px] font-bold tracking-[0.16em] uppercase text-[#0b1f44] border-b-2 border-[#c98e17] pb-1 mb-4">
              आधिकारिक परीक्षा सूचना · STSE 2027-28
            </div>
            <h1 className="text-2xl sm:text-[2.5rem] font-extrabold text-[#0b1f44] leading-[1.2] tracking-tight mb-2">
              सनराइज प्रतिभा खोज एवं छात्रवृत्ति परीक्षा
            </h1>
            <div className="text-xs sm:text-base font-semibold text-[#8f640d] tracking-wide mb-4">
              Sunrise Talent Search Examination · Class 8th, 9th &amp; 10th
            </div>
            <p className="max-w-2xl mx-auto text-xs sm:text-[15px] text-slate-600 leading-relaxed">
              चंपानगर एवं आसपास के 8 KM क्षेत्र के छात्र-छात्राओं के लिए पूर्णतः निःशुल्क ऑफलाइन OMR परीक्षा।
              प्रत्येक कक्षा की अलग मेरिट सूची — <strong className="text-[#0b1f44]">Top 10 छात्रों को Up to 100% तक Scholarship</strong> एवं ऑनलाइन स्कोरकार्ड।
            </p>

            {/* Primary Actions — Clean, crisp geometry, zero emojis */}
            <div className="mt-6 sm:mt-8 grid grid-cols-2 sm:inline-flex items-center justify-center gap-2.5 sm:gap-3 w-full sm:w-auto">
              <button
                onClick={() => jumpToPortal('register')}
                className="col-span-2 sm:w-auto px-7 py-3 bg-[#0b1f44] hover:bg-[#152f61] text-white font-bold rounded-md text-sm transition-colors inline-flex items-center justify-center gap-2 border border-[#0b1f44]"
              >
                निःशुल्क पंजीकरण करें
                <ChevronRight className="w-4 h-4 text-[#e5b342]" />
              </button>
              <button
                onClick={() => jumpToPortal('admit')}
                className="w-full sm:w-auto px-5 py-3 bg-white border border-[#0b1f44]/30 text-[#0b1f44] font-semibold rounded-md text-xs sm:text-sm hover:border-[#0b1f44] hover:bg-[#f5f3ee] transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                एडमिट कार्ड
              </button>
              <button
                onClick={() => jumpToPortal('result')}
                className="w-full sm:w-auto px-5 py-3 bg-white border border-[#ddd9ce] text-slate-700 font-semibold rounded-md text-xs sm:text-sm hover:border-[#0b1f44] hover:text-[#0b1f44] transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <Trophy className="w-3.5 h-3.5 text-[#c98e17]" />
                रिजल्ट देखें
              </button>
            </div>
          </div>

          {/* Editorial Key-Facts Strip (Hairline grid — zero AI pills) */}
          <div className="mt-8 sm:mt-10 border-t border-b border-[#ddd9ce] grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 divide-x divide-[#ddd9ce]">
            {[
              { label: 'परीक्षा शुल्क', value: '₹0 (निःशुल्क)', sub: 'सभी छात्रों के लिए' },
              { label: 'पात्र कक्षाएं', value: '8वीं, 9वीं, 10वीं', sub: 'अलग-अलग मेरिट' },
              { label: 'छात्रवृत्ति', value: 'Up to 100%', sub: 'Top 10 · कक्षा-वार' },
              { label: 'परीक्षा माध्यम', value: 'Offline OMR', sub: '3 जनवरी 2027' },
            ].map((stat) => (
              <div key={stat.label} className="px-3 py-3.5 sm:py-4 text-center bg-[#faf9f6]">
                <div className="text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
                  {stat.label}
                </div>
                <div className="text-sm sm:text-base font-extrabold text-[#0b1f44] mt-0.5 tabular-nums">
                  {stat.value}
                </div>
                <div className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5">{stat.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-3 sm:px-4 py-6 sm:py-9 space-y-6 sm:space-y-8">

        {/* ═══════════════════════════════════════════════
            OFFICIAL 4-STEP EXAM TIMELINE (Editorial Grid)
        ═══════════════════════════════════════════════ */}
        <section className="bg-white border border-[#ddd9ce] rounded-md overflow-hidden">
          <div className="bg-[#0b1f44] text-white px-4 sm:px-5 py-2.5 text-[11px] sm:text-xs font-bold uppercase tracking-[0.14em] flex items-center gap-2 border-b-2 border-[#c98e17]">
            <Calendar className="w-3.5 h-3.5 text-[#e5b342] shrink-0" />
            परीक्षा कार्यक्रम · Official Exam Schedule
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-[#ddd9ce]">
            {timelineSteps.map((item) => (
              <div
                key={item.step}
                className={`p-3.5 sm:p-4 ${
                  item.status === 'active' ? 'bg-[#faf8f1]' : 'bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    {item.step}
                  </span>
                  {item.status === 'active' && (
                    <span className="inline-flex items-center gap-1 text-[9px] font-bold tracking-wider uppercase text-emerald-700">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                      LIVE
                    </span>
                  )}
                </div>
                <div className="text-xs sm:text-sm font-bold text-[#0b1f44] leading-snug">{item.title}</div>
                <div className="text-[11px] sm:text-xs font-bold text-[#8f640d] mt-1 tabular-nums">{item.date}</div>
                <div className="text-[11px] text-slate-500 mt-1 leading-snug hidden sm:block">{item.desc}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ═══════════════════════════════════════════════
            WHY PARTICIPATE (Clean Editorial Columns)
        ═══════════════════════════════════════════════ */}
        <section className="bg-white border border-[#ddd9ce] rounded-md grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-[#ddd9ce]">
          {[
            { icon: Award, title: 'Class-wise Top 10', desc: '8th, 9th और 10th — तीनों में अलग रैंक और Up to 100% तक Scholarship' },
            { icon: FileCheck2, title: 'असली OMR अनुभव', desc: 'बोर्ड परीक्षा से पहले OMR शीट व समय प्रबंधन का सीधा अभ्यास' },
            { icon: BarChart3, title: 'ऑनलाइन स्कोरकार्ड', desc: '6 जनवरी को मोबाइल से रोल नंबर डालकर अपना रिजल्ट डाउनलोड करें' },
            { icon: Users, title: 'पूर्णतः निःशुल्क', desc: 'कोई फॉर्म शुल्क नहीं — चंपानगर व आसपास के सभी छात्रों के लिए खुला' },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="p-4 sm:p-5">
              <Icon className="w-5 h-5 text-[#c98e17] mb-2.5" strokeWidth={1.75} />
              <div className="text-xs sm:text-sm font-bold text-[#0b1f44] mb-1">{title}</div>
              <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">{desc}</p>
            </div>
          ))}
        </section>

        {/* ═══════════════════════════════════════════════
            DIRECTOR'S MESSAGE
        ═══════════════════════════════════════════════ */}
        <section className="bg-white border border-[#ddd9ce] rounded-md overflow-hidden">
          <div className="bg-[#0b1f44] text-white px-5 py-2.5 text-[11px] sm:text-xs font-bold uppercase tracking-[0.14em] border-b-2 border-[#c98e17]">
            निदेशक महोदय का संदेश · Director's Message
          </div>
          <div className="p-5 sm:p-7 flex flex-col sm:flex-row gap-6 items-start">
            <div className="shrink-0 mx-auto sm:mx-0">
              <img
                src="/director_photo.jpg"
                alt="Director — Sunrise Classes"
                className="w-24 h-24 sm:w-28 sm:h-28 object-cover rounded-sm border border-[#ddd9ce] ring-1 ring-[#c98e17]/40 ring-offset-2"
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
              <div className="text-center mt-2 text-[11px] text-slate-500 leading-tight">
                <div className="font-bold text-[#0b1f44]">निदेशक</div>
                <div>सनराइज क्लासेज</div>
              </div>
            </div>
            <div className="border-l-0 sm:border-l sm:border-[#e6e3da] sm:pl-6">
              <p className="text-sm font-semibold text-[#0b1f44] mb-2.5">
                प्रिय अभिभावक एवं छात्र-छात्राओं,
              </p>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-3">
                STSE 2027-28 का उद्देश्य हमारे क्षेत्र — चंपानगर एवं आसपास के गांवों — के{' '}
                <strong className="text-slate-800">कक्षा 8वीं, 9वीं और 10वीं</strong> के प्रतिभाशाली बच्चों को एक सही मंच देना है।
                हर कक्षा की अलग मेरिट लिस्ट बनेगी ताकि मुकाबला पूरी तरह निष्पक्ष हो।
                हर कक्षा के <strong className="text-[#0b1f44]">Top 10 छात्रों को Up to 100% तक Scholarship</strong> का अवसर मिलेगा।
              </p>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                अभी अपना निःशुल्क फॉर्म भरकर रोल नंबर प्राप्त करें। <strong className="text-slate-800">{config.admit_card_date || '1 जनवरी 2027'}</strong> से एडमिट कार्ड
                और परीक्षा के बाद <strong className="text-slate-800">{config.result_date || '6 जनवरी 2027'}</strong> को अपना ऑनलाइन रिजल्ट घर बैठे इसी पेज पर देख सकेंगे।
              </p>
              <div className="mt-4 pt-3 border-t border-[#eeeae0] text-[11px] text-slate-500 font-semibold">
                — निदेशक, सनराइज क्लासेज एवं अकादमी, चंपानगर (पूर्णिया)
              </div>
            </div>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════
            SCHOLARSHIP & MERIT BENEFITS TABLE
        ═══════════════════════════════════════════════ */}
        <section className="bg-white border border-[#ddd9ce] rounded-md overflow-hidden">
          <div className="bg-[#0b1f44] text-white px-5 py-2.5 text-[11px] sm:text-xs font-bold uppercase tracking-[0.14em] border-b-2 border-[#c98e17]">
            छात्रवृत्ति एवं सम्मान विवरण · Scholarship &amp; Benefits
          </div>
          <div className="p-4 sm:p-6">
            <p className="text-[11px] sm:text-xs text-slate-500 mb-3.5">
              * अंतिम छात्रवृत्ति प्रतिशत व विशेष सम्मान की घोषणा परीक्षा परिणाम ({config.result_date || '6 जनवरी 2027'}) एवं सम्मान समारोह में रैंक व योग्यता के आधार पर की जाएगी।
            </p>
            <div className="overflow-x-auto border border-[#ddd9ce] rounded-sm">
              <table className="w-full text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="bg-[#f5f3ee] text-[#0b1f44] border-b border-[#ddd9ce]">
                    <th className="px-3.5 py-2.5 text-left font-bold w-44 border-r border-[#e6e3da]">श्रेणी (Category)</th>
                    <th className="px-3.5 py-2.5 text-left font-bold border-r border-[#e6e3da]">छात्रवृत्ति (Scholarship)</th>
                    <th className="px-3.5 py-2.5 text-left font-bold">विशेष लाभ व सम्मान</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6e3da]">
                  <tr className="bg-[#fcfaf4]">
                    <td className="px-3.5 py-3 font-bold text-[#0b1f44] border-r border-[#e6e3da]">
                      प्रत्येक कक्षा के Top 10
                    </td>
                    <td className="px-3.5 py-3 font-bold text-emerald-700 border-r border-[#e6e3da]">
                      Up to 100% तक Scholarship
                    </td>
                    <td className="border border-gray-300 px-3 py-3 text-gray-700">
                      Class 8th, 9th &amp; 10th तीनों में अलग-अलग मेरिट लिस्ट, विशेष सम्मान एवं पुरस्कार (रिजल्ट के दिन घोषित)
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-gray-300 px-3 py-3 font-bold text-gray-800">
                      सभी उपस्थित परीक्षार्थी
                    </td>
                    <td className="border border-gray-300 px-3 py-3 text-gray-600">
                      प्रदर्शन अनुसार मार्गदर्शन
                    </td>
                    <td className="border border-gray-300 px-3 py-3 text-gray-700">
                      ऑनलाइन स्कोरकार्ड (PDF), कक्षा-वार रैंक एवं आधिकारिक सहभागिता प्रमाण-पत्र
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 bg-amber-50 border border-amber-200 rounded p-3 text-xs text-amber-900">
              <span>
                <strong>सलाह:</strong> अपने स्कूल के दोस्तों को भी बताएं ताकि एक साथ परीक्षा देकर असली मुकाबले का अनुभव मिले।
              </span>
              <button
                type="button"
                onClick={() => shareOnWhatsApp()}
                className="shrink-0 px-4 py-2 bg-green-600 hover:bg-green-700 text-white font-bold rounded flex items-center gap-1.5 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                WhatsApp पर शेयर करें
              </button>
            </div>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════
            CLASS-WISE EXAM PATTERN & SYLLABUS
        ═══════════════════════════════════════════════ */}
        <section className="bg-white border border-gray-200 rounded shadow-sm overflow-hidden">
          <div className="bg-[#0f2a5c] text-white px-5 py-2.5 text-sm font-bold uppercase tracking-wider">
            परीक्षा पैटर्न एवं पाठ्यक्रम — Class-wise Syllabus
          </div>
          <div className="p-4 sm:p-5">
            {/* Class Tabs */}
            <div className="flex flex-wrap gap-2 mb-4">
              {CLASS_OPTIONS.map((cls) => (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setSyllabusClass(cls)}
                  className={`px-4 py-1.5 rounded text-xs font-bold border transition-colors ${
                    syllabusClass === cls
                      ? 'bg-[#0f2a5c] text-white border-[#0f2a5c]'
                      : 'bg-gray-50 text-gray-700 border-gray-300 hover:bg-gray-100'
                  }`}
                >
                  {CLASS_DISPLAY[cls]?.tab || cls.split(' (')[0]}
                </button>
              ))}
            </div>

            <p className="text-xs text-gray-600 mb-3">
              <strong>{CLASS_DISPLAY[syllabusClass]?.short || syllabusClass}:</strong> ({CLASS_DISPLAY[syllabusClass]?.sub}) — {activeSyllabus.basis}। प्रश्न-पत्र हिंदी एवं अंग्रेजी दोनों माध्यम में होगा।
            </p>
            <div className="overflow-x-auto mb-4">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-[#f5a623]/15 text-[#0f2a5c]">
                    <th className="border border-gray-300 px-3 py-2.5 text-left font-bold">विषय (Subject)</th>
                    <th className="border border-gray-300 px-3 py-2.5 text-center font-bold w-28">प्रश्न संख्या</th>
                    <th className="border border-gray-300 px-3 py-2.5 text-left font-bold">मुख्य अध्याय (Topics)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-gray-300 px-3 py-2.5 font-semibold text-[#0f2a5c]">गणित (Mathematics)</td>
                    <td className="border border-gray-300 px-3 py-2.5 font-bold text-center">20</td>
                    <td className="border border-gray-300 px-3 py-2.5 text-gray-600 text-xs">{activeSyllabus.math}</td>
                  </tr>
                  <tr className="bg-gray-50">
                    <td className="border border-gray-300 px-3 py-2.5 font-semibold text-[#0f2a5c]">विज्ञान (Science)</td>
                    <td className="border border-gray-300 px-3 py-2.5 font-bold text-center">20</td>
                    <td className="border border-gray-300 px-3 py-2.5 text-gray-600 text-xs">{activeSyllabus.science}</td>
                  </tr>
                  <tr>
                    <td className="border border-gray-300 px-3 py-2.5 font-semibold text-[#0f2a5c]">तर्कशक्ति (Mental Ability)</td>
                    <td className="border border-gray-300 px-3 py-2.5 font-bold text-center">10</td>
                    <td className="border border-gray-300 px-3 py-2.5 text-gray-600 text-xs">{activeSyllabus.reasoning}</td>
                  </tr>
                  <tr className="bg-[#f5a623]/10 font-bold">
                    <td className="border border-gray-300 px-3 py-2.5 text-[#0f2a5c]">कुल (Total)</td>
                    <td className="border border-gray-300 px-3 py-2.5 text-center text-[#0f2a5c]">50</td>
                    <td className="border border-gray-300 px-3 py-2.5 text-gray-700 text-xs">
                      OMR शीट आधारित | समय: 60 मिनट | नेगेटिव मार्किंग: नहीं
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-center">
              {[
                { label: 'कुल प्रश्न', value: '50 MCQ' },
                { label: 'परीक्षा समय', value: '60 मिनट' },
                { label: 'माध्यम', value: 'OMR शीट' },
                { label: 'नेगेटिव मार्किंग', value: 'बिल्कुल नहीं' },
              ].map((f) => (
                <div key={f.label} className="bg-gray-50 border border-gray-200 rounded p-2.5">
                  <div className="text-gray-500 mb-0.5">{f.label}</div>
                  <div className="font-bold text-[#0f2a5c]">{f.value}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════
            3-TAB PORTAL: REGISTER | ADMIT CARD | RESULT
        ═══════════════════════════════════════════════ */}
        <section className="bg-white border border-gray-200 rounded shadow-sm overflow-hidden" id="register-section">
          <div className="grid grid-cols-3 border-b border-gray-200">
            <button
              onClick={() => { setActiveTab('register'); setSearchError(''); }}
              className={`py-3 px-1.5 sm:px-2 text-[11px] sm:text-sm font-bold whitespace-nowrap transition-colors ${
                activeTab === 'register'
                  ? 'bg-[#0f2a5c] text-white border-b-2 border-[#f5a623]'
                  : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
              }`}
            >
              1. रजिस्टर
            </button>
            <button
              onClick={() => { setActiveTab('admit'); setSearchError(''); setSearchResults([]); }}
              className={`py-3 px-1.5 sm:px-2 text-[11px] sm:text-sm font-bold whitespace-nowrap transition-colors ${
                activeTab === 'admit'
                  ? 'bg-[#0f2a5c] text-white border-b-2 border-[#f5a623]'
                  : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
              }`}
            >
              2. एडमिट कार्ड
            </button>
            <button
              onClick={() => { setActiveTab('result'); setSearchError(''); setSearchResults([]); }}
              className={`py-3 px-1.5 sm:px-2 text-[11px] sm:text-sm font-bold whitespace-nowrap transition-colors ${
                activeTab === 'result'
                  ? 'bg-[#0f2a5c] text-white border-b-2 border-[#f5a623]'
                  : 'bg-gray-50 text-gray-600 hover:bg-gray-100'
              }`}
            >
              3. रिजल्ट
            </button>
          </div>

          <div className="p-4 sm:p-7">
            {/* ─── TAB 1: REGISTRATION ─── */}
            {activeTab === 'register' && (
              <>
                {successRegistration ? (
                  <div className="max-w-lg mx-auto text-center">
                    <div className="w-14 h-14 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-3">
                      <CheckCircle className="w-8 h-8 text-green-600" />
                    </div>
                    <h3 className="text-xl font-bold text-green-800 mb-1">पंजीकरण सफल!</h3>
                    <p className="text-gray-600 text-sm mb-4">
                      अपना <strong>रोल नंबर</strong> स्क्रीनशॉट लेकर सुरक्षित रखें।
                    </p>

                    <div className="bg-gray-50 border border-gray-200 rounded text-left p-4 mb-4 text-sm flex flex-col sm:flex-row gap-4 items-center sm:items-start">
                      {successRegistration.photo_base64 && (
                        <div className="w-20 h-24 border border-[#0f2a5c] rounded overflow-hidden bg-white shrink-0 shadow-sm">
                          <img src={successRegistration.photo_base64} alt="Student" className="w-full h-full object-cover" />
                        </div>
                      )}
                      <div className="flex-1 w-full space-y-2">
                        <div className="flex justify-between border-b border-gray-200 pb-2">
                          <span className="text-gray-500">रोल नंबर:</span>
                          <span className="font-extrabold text-[#0f2a5c] text-base">{successRegistration.roll_number}</span>
                        </div>
                        <div className="flex justify-between border-b border-gray-100 pb-2">
                          <span className="text-gray-500">छात्र का नाम:</span>
                          <span className="font-semibold">{successRegistration.student_name}</span>
                        </div>
                        <div className="flex justify-between border-b border-gray-100 pb-2">
                          <span className="text-gray-500">कक्षा:</span>
                          <span className="font-semibold">{successRegistration.class_target}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-500">परीक्षा शिफ्ट:</span>
                          <span className="font-semibold">{successRegistration.shift_preference}</span>
                        </div>
                      </div>
                    </div>

                    {/* Next step schedule notice */}
                    {!config.admit_card_released ? (
                      <div className="bg-amber-50 border border-amber-300 rounded p-3.5 text-xs text-amber-950 text-left mb-5 space-y-1">
                        <div className="font-bold flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-amber-700" />
                          अगले चरण (Important Dates):
                        </div>
                        <div>• एडमिट कार्ड डाउनलोड: <strong>{config.admit_card_date || '1 जनवरी 2027'}</strong> से इसी पोर्टल पर</div>
                        <div>• ऑफलाइन परीक्षा तिथि: <strong>{config.exam_date || '3 जनवरी 2027 (रविवार)'}</strong></div>
                        <div>• ऑनलाइन रिजल्ट घोषणा: <strong>{config.result_date || '6 जनवरी 2027'}</strong></div>
                      </div>
                    ) : (
                      <button
                        onClick={() => generateAdmitCardPDF(successRegistration, config)}
                        className="w-full mb-3 flex items-center justify-center gap-2 px-6 py-3 bg-[#0f2a5c] text-white font-bold rounded text-sm hover:bg-[#1a3a7a] transition-colors"
                      >
                        <Download className="w-4 h-4" />
                        एडमिट कार्ड PDF डाउनलोड करें
                      </button>
                    )}

                    <div className="flex flex-col sm:flex-row gap-3 justify-center">
                      <button
                        onClick={() =>
                          shareOnWhatsApp(
                            successRegistration.roll_number,
                            successRegistration.student_name,
                            successRegistration.class_target
                          )
                        }
                        className="flex items-center justify-center gap-2 px-5 py-3 bg-green-600 text-white font-bold rounded text-sm hover:bg-green-700 transition-colors"
                      >
                        <Share2 className="w-4 h-4" />
                        दोस्तों को WhatsApp पर भेजें
                      </button>
                      <button
                        onClick={() => {
                          setSuccessRegistration(null);
                          setPhotoBase64('');
                          if (fileInputRef.current) fileInputRef.current.value = '';
                          setFormData({
                            student_name: '',
                            father_name: '',
                            phone: '',
                            whatsapp: '',
                            school_name: LOCAL_SCHOOLS[0],
                            custom_school: '',
                            village_area: LOCAL_VILLAGES[0],
                            custom_village: '',
                            shift_preference: config.shifts?.[0] || 'Shift 1: 09:30 AM - 10:30 AM',
                            class_target: CLASS_OPTIONS[2],
                          });
                        }}
                        className="px-5 py-3 border border-gray-300 text-gray-700 font-semibold rounded text-sm hover:bg-gray-50 transition-colors"
                      >
                        दूसरे छात्र का फॉर्म भरें
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="mb-5 pb-4 border-b border-gray-100">
                      <h2 className="text-base font-bold text-[#0f2a5c]">STSE 2027-28 — निःशुल्क पंजीकरण प्रपत्र</h2>
                      <p className="text-xs text-gray-500 mt-0.5">
                        अभी फॉर्म भरकर रोल नंबर प्राप्त करें। एडमिट कार्ड <strong>{config.admit_card_date || '1 जनवरी 2027'}</strong> से जारी होगा।
                      </p>
                    </div>

                    {duplicateRegistration && (
                      <div className="mb-4 p-4 rounded-lg border-2 border-amber-400 bg-amber-50 text-amber-900 text-sm shadow-sm">
                        <div className="flex items-start gap-2.5">
                          <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <div className="font-bold text-base text-amber-950 mb-1">
                              पंजीकरण पहले से मौजूद है!
                            </div>
                            <p className="text-xs text-amber-800 leading-relaxed mb-3">
                              छात्र <strong>{duplicateRegistration.student_name}</strong> ({duplicateRegistration.class_target}) का मोबाइल नंबर{' '}
                              <strong>{formData.phone}</strong> से पहले ही पंजीकरण हो चुका है। रोल नंबर:{' '}
                              <strong>{duplicateRegistration.roll_number}</strong>।
                            </p>
                            {config.admit_card_released ? (
                              <button
                                type="button"
                                onClick={() => generateAdmitCardPDF(duplicateRegistration, config)}
                                className="px-4 py-2 bg-[#0f2a5c] text-white font-bold rounded text-xs hover:bg-[#1a3a7a] transition-colors flex items-center gap-1.5"
                              >
                                <Download className="w-4 h-4 text-[#f5a623]" />
                                एडमिट कार्ड PDF डाउनलोड करें
                              </button>
                            ) : (
                              <div className="text-xs font-semibold text-amber-900">
                                एडमिट कार्ड {config.admit_card_date || '1 जनवरी 2027'} को एडमिट कार्ड टैब में उपलब्ध होगा।
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {errorMessage && !duplicateRegistration && (
                      <div className="mb-4 p-3 rounded border border-red-300 bg-red-50 text-red-700 text-sm flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{errorMessage}</span>
                      </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-4">
                      {/* Class Selection (Clear current → next class labels) */}
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          आप अभी किस कक्षा में हैं / अगली किस कक्षा में जा रहे हैं? <span className="text-red-500">*</span>
                        </label>
                        <p className="text-[11px] text-gray-500 mb-2">
                          ध्यान से चुनें — जैसे जो छात्र अभी 9वीं में हैं और अब 10वीं में जाएंगे, वे <strong>"9वीं → 10वीं"</strong> चुनें।
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {CLASS_OPTIONS.map((cls) => {
                            const info = CLASS_DISPLAY[cls];
                            return (
                              <label
                                key={cls}
                                className={`flex items-start gap-2.5 p-3 border rounded cursor-pointer transition-colors ${
                                  formData.class_target === cls
                                    ? 'border-[#0f2a5c] bg-blue-50 text-[#0f2a5c] ring-1 ring-[#0f2a5c]/20'
                                    : 'border-gray-300 hover:bg-gray-50 text-gray-700'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name="class_target"
                                  checked={formData.class_target === cls}
                                  onChange={() => setFormData({ ...formData, class_target: cls })}
                                  className="w-4 h-4 mt-0.5 shrink-0"
                                />
                                <div className="leading-tight">
                                  <div className="text-sm font-bold">{info?.short || cls.split(' (')[0]}</div>
                                  <div className="text-[11px] text-gray-600 mt-0.5">{info?.sub}</div>
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {/* Name & Father's Name */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            छात्र / छात्रा का नाम <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="जैसे: Rahul Kumar"
                            value={formData.student_name}
                            onChange={(e) => setFormData({ ...formData, student_name: e.target.value })}
                            className="w-full px-3 py-2.5 border border-gray-300 rounded text-sm focus:outline-none focus:border-[#0f2a5c] focus:ring-1 focus:ring-[#0f2a5c]/30"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            पिता का नाम <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="जैसे: Shri Rajesh Kumar"
                            value={formData.father_name}
                            onChange={(e) => setFormData({ ...formData, father_name: e.target.value })}
                            className="w-full px-3 py-2.5 border border-gray-300 rounded text-sm focus:outline-none focus:border-[#0f2a5c] focus:ring-1 focus:ring-[#0f2a5c]/30"
                          />
                        </div>
                      </div>

                      {/* Phone & WhatsApp */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            मोबाइल नंबर <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="tel"
                            required
                            maxLength={10}
                            placeholder="10 अंकों का नंबर"
                            value={formData.phone}
                            onChange={(e) => setFormData({ ...formData, phone: e.target.value.replace(/\D/g, '') })}
                            className="w-full px-3 py-2.5 border border-gray-300 rounded text-sm focus:outline-none focus:border-[#0f2a5c] focus:ring-1 focus:ring-[#0f2a5c]/30"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            WhatsApp नंबर <span className="text-gray-400 font-normal">(यदि अलग है)</span>
                          </label>
                          <input
                            type="tel"
                            maxLength={10}
                            placeholder="WhatsApp नंबर"
                            value={formData.whatsapp}
                            onChange={(e) => setFormData({ ...formData, whatsapp: e.target.value.replace(/\D/g, '') })}
                            className="w-full px-3 py-2.5 border border-gray-300 rounded text-sm focus:outline-none focus:border-[#0f2a5c] focus:ring-1 focus:ring-[#0f2a5c]/30"
                          />
                        </div>
                      </div>

                      {/* School */}
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          वर्तमान विद्यालय का नाम <span className="text-red-500">*</span>
                        </label>
                        <select
                          value={formData.school_name}
                          onChange={(e) => setFormData({ ...formData, school_name: e.target.value })}
                          className="w-full px-3 py-2.5 border border-gray-300 rounded text-sm focus:outline-none focus:border-[#0f2a5c] bg-white"
                        >
                          {LOCAL_SCHOOLS.map((sch, i) => (
                            <option key={i} value={sch}>{sch}</option>
                          ))}
                        </select>
                        {formData.school_name === 'अन्य स्कूल (Other School)' && (
                          <input
                            type="text"
                            placeholder="अपने स्कूल का पूरा नाम लिखें"
                            value={formData.custom_school}
                            onChange={(e) => setFormData({ ...formData, custom_school: e.target.value })}
                            className="w-full mt-2 px-3 py-2 border border-gray-300 rounded text-sm focus:outline-none focus:border-[#0f2a5c]"
                          />
                        )}
                      </div>

                      {/* Village */}
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-1">
                          गांव / मोहल्ला / क्षेत्र <span className="text-red-500">*</span>
                        </label>
                        <select
                          value={formData.village_area}
                          onChange={(e) => setFormData({ ...formData, village_area: e.target.value })}
                          className="w-full px-3 py-2.5 border border-gray-300 rounded text-sm focus:outline-none focus:border-[#0f2a5c] bg-white"
                        >
                          {LOCAL_VILLAGES.map((v, i) => (
                            <option key={i} value={v}>{v}</option>
                          ))}
                        </select>
                        {formData.village_area === OTHER_VILLAGE_OPTION && (
                          <input
                            type="text"
                            required
                            placeholder="अपने गांव / मोहल्ले का पूरा नाम लिखें *"
                            value={formData.custom_village}
                            onChange={(e) => setFormData({ ...formData, custom_village: e.target.value })}
                            className="w-full mt-2 px-3 py-2.5 border-2 border-[#0f2a5c]/40 rounded text-sm focus:outline-none focus:border-[#0f2a5c] bg-blue-50/30"
                          />
                        )}
                      </div>

                      {/* Shift Preference */}
                      <div>
                        <label className="block text-xs font-bold text-gray-700 mb-2">
                          पसंदीदा परीक्षा शिफ्ट (Shift Preference)
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {(config.shifts || ['Shift 1: 09:30 AM - 10:30 AM', 'Shift 2: 11:30 AM - 12:30 PM']).map((s, idx) => (
                            <label
                              key={idx}
                              className={`flex items-center gap-3 p-3 border rounded cursor-pointer text-sm transition-colors ${
                                formData.shift_preference === s
                                  ? 'border-[#0f2a5c] bg-blue-50 font-semibold text-[#0f2a5c]'
                                  : 'border-gray-300 hover:bg-gray-50 text-gray-700'
                              }`}
                            >
                              <input
                                type="radio"
                                name="shift"
                                checked={formData.shift_preference === s}
                                onChange={() => setFormData({ ...formData, shift_preference: s })}
                                className="w-4 h-4"
                              />
                              {s}
                            </label>
                          ))}
                        </div>
                      </div>

                      {/* Passport Photo Upload (Mandatory) */}
                      <div id="passport-photo-box" className="border-2 border-[#0f2a5c]/30 rounded-lg p-4 bg-blue-50/40">
                        <label className="block text-xs font-bold text-gray-800 mb-1">
                          पासपोर्ट साइज फोटो (Passport Photo)
                          <span className="text-red-600 font-extrabold ml-1">* अनिवार्य (Required)</span>
                        </label>
                        <p className="text-[11px] text-gray-600 mb-2">
                          एडमिट कार्ड, QR स्कैन हाज़िरी और परीक्षा वेरिफिकेशन के लिए साफ़ चेहरे वाली फोटो (या फोन से सीधी सेल्फी) अपलोड करें।
                        </p>

                        <input
                          type="file"
                          ref={fileInputRef}
                          accept="image/*"
                          onChange={handlePhotoSelect}
                          className="hidden"
                          id="passport-photo-input"
                        />

                        {photoBase64 ? (
                          <div className="flex items-center gap-4 mt-2">
                            <div className="relative w-20 h-24 sm:w-24 sm:h-32 border-2 border-[#0f2a5c] rounded overflow-hidden bg-white shadow-sm shrink-0">
                              <img src={photoBase64} alt="Student Preview" className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={removePhoto}
                                className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-1 hover:bg-red-700 shadow"
                                title="फोटो हटाएं"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <div className="text-xs text-gray-600 space-y-1">
                              <div className="font-semibold text-green-700 flex items-center gap-1">
                                <CheckCircle className="w-4 h-4" />
                                फोटो सफलतापूर्वक लोड हो गया
                              </div>
                              <p className="text-gray-500">
                                यह फोटो आपके एडमिट कार्ड और स्कोरकार्ड पर प्रिंट होगा।
                              </p>
                              <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="text-[#0f2a5c] underline font-medium hover:text-[#1a3a7a]"
                              >
                                दूसरी फोटो बदलें
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div
                            onClick={() => fileInputRef.current?.click()}
                            className="mt-2 border-2 border-dashed border-[#0f2a5c]/50 bg-white rounded-lg cursor-pointer p-4 text-center hover:border-[#0f2a5c] hover:bg-blue-50/40 transition-all"
                          >
                            <Camera className="w-7 h-7 text-[#0f2a5c] mx-auto mb-1.5" />
                            <div className="text-xs font-extrabold text-[#0f2a5c]">
                              {photoLoading ? 'फोटो प्रोसेस हो रही है...' : 'फोटो अपलोड करें या कैमरा से खींचें *'}
                            </div>
                            <p className="text-[11px] text-gray-500 mt-0.5">JPG या PNG चुनें — अपने आप सही साइज में सेट हो जाएगा</p>
                          </div>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3.5 bg-[#0f2a5c] text-white font-bold rounded text-sm hover:bg-[#1a3a7a] active:scale-[0.99] transition-all mt-2 flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        {loading ? (
                          'पंजीकरण हो रहा है... कृपया प्रतीक्षा करें'
                        ) : (
                          <>
                            <span>निःशुल्क पंजीकरण करें एवं रोल नंबर प्राप्त करें</span>
                            <ArrowRight className="w-4 h-4 text-[#f5a623]" />
                          </>
                        )}
                      </button>
                      <p className="text-center text-xs text-gray-500 mt-1">
                        आपकी जानकारी सुरक्षित रहेगी। फॉर्म भरने में दिक्कत हो तो कॉल करें:{' '}
                        <a href="tel:9973152070" className="font-bold text-[#0f2a5c] hover:underline">
                          +91 99731 52070
                        </a>
                      </p>
                    </form>
                  </>
                )}
              </>
            )}

            {/* ─── TAB 2: ADMIT CARD ─── */}
            {activeTab === 'admit' && (
              <div className="max-w-md mx-auto">
                <div className="mb-4 pb-4 border-b border-gray-100">
                  <h2 className="text-base font-bold text-[#0f2a5c]">एडमिट कार्ड डाउनलोड</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {config.admit_card_released
                      ? 'अपना रोल नंबर या पंजीकृत मोबाइल नंबर दर्ज करके एडमिट कार्ड PDF डाउनलोड करें।'
                      : `एडमिट कार्ड ${config.admit_card_date || '1 जनवरी 2027'} को जारी होगा। अभी आप अपना रजिस्ट्रेशन स्टेटस जांच सकते हैं।`}
                  </p>
                </div>

                {!config.admit_card_released && (
                  <div className="mb-4 p-3.5 rounded border border-amber-300 bg-amber-50 text-xs text-amber-900 flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <strong>एडमिट कार्ड अभी जारी नहीं हुआ है।</strong><br />
                      रिलीज़ तिथि: <strong>{config.admit_card_date || '1 जनवरी 2027'}</strong> | परीक्षा तिथि:{' '}
                      <strong>{config.exam_date || '3 जनवरी 2027 (रविवार)'}</strong>
                    </div>
                  </div>
                )}

                <form onSubmit={handleSearchLookup} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      रोल नंबर या मोबाइल नंबर दर्ज करें
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Roll No. या 10-अंकों का मोबाइल नंबर"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="flex-grow px-3 py-2.5 border border-gray-300 rounded text-sm focus:outline-none focus:border-[#0f2a5c]"
                      />
                      <button
                        type="submit"
                        disabled={searchLoading}
                        className="px-5 py-2.5 bg-[#0f2a5c] text-white font-bold rounded text-sm hover:bg-[#1a3a7a] transition-colors flex items-center gap-1.5 shrink-0"
                      >
                        <Search className="w-4 h-4" />
                        {searchLoading ? 'खोज रहे...' : 'खोजें'}
                      </button>
                    </div>
                  </div>
                </form>

                {searchError && (
                  <div className="mt-4 p-3 border border-red-200 bg-red-50 rounded text-sm text-red-700 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    {searchError}
                  </div>
                )}

                {searchResults.length > 0 && (
                  <div className="mt-5 space-y-3">
                    {searchResults.length > 1 && (
                      <div className="text-xs font-semibold text-[#0f2a5c] bg-blue-50 border border-blue-200 rounded px-3 py-2">
                        इस नंबर से {searchResults.length} रजिस्ट्रेशन मिले हैं — अपना नाम चुनें:
                      </div>
                    )}
                    {searchResults.map((res) => (
                      <div key={res.roll_number} className="border border-gray-200 rounded bg-gray-50 p-4">
                        <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start mb-3">
                          {res.photo_base64 && (
                            <div className="w-20 h-24 border border-[#0f2a5c] rounded overflow-hidden bg-white shrink-0 shadow-sm">
                              <img src={res.photo_base64} alt="Student" className="w-full h-full object-cover" />
                            </div>
                          )}
                          <div className="flex-1 w-full">
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <span className="font-bold text-[#0f2a5c]">{res.student_name}</span>
                              <span className="text-xs font-bold px-2 py-0.5 bg-[#0f2a5c] text-white rounded shrink-0">
                                {res.roll_number}
                              </span>
                            </div>
                            <div className="text-xs text-gray-600 space-y-1">
                              <div>कक्षा: <span className="font-semibold text-gray-800">{res.class_target || 'Class 10th'}</span></div>
                              <div>पिता का नाम: <span className="font-medium text-gray-800">{res.father_name}</span></div>
                              <div>परीक्षा तिथि: <span className="font-semibold text-[#0f2a5c]">{res.exam_date || config.exam_date}</span></div>
                              <div>परीक्षा शिफ्ट: <span className="font-medium text-gray-800">{res.shift_preference}</span></div>
                              {(res.room_number || res.seat_number) && (
                                <div>कमरा / सीट: <span className="font-bold text-teal-700">{res.room_number || '-'} / {res.seat_number || '-'}</span></div>
                              )}
                            </div>
                          </div>
                        </div>

                        {res.status === 'rejected' ? (
                          <div className="w-full py-2.5 px-3 bg-red-50 border border-red-300 text-red-800 font-semibold rounded text-xs text-center">
                            यह आवेदन अस्वीकार (Rejected) कर दिया गया है।
                            {res.rejection_reason ? ` कारण: ${res.rejection_reason}।` : ''} जानकारी के लिए कॉल करें: +91 99731 52070
                          </div>
                        ) : config.admit_card_released ? (
                          <button
                            onClick={() => generateAdmitCardPDF(res, config)}
                            className="w-full py-2.5 bg-[#f5a623] text-[#0f2a5c] font-bold rounded text-sm hover:bg-amber-400 transition-colors flex items-center justify-center gap-2"
                          >
                            <Download className="w-4 h-4" />
                            एडमिट कार्ड PDF डाउनलोड करें
                          </button>
                        ) : (
                          <div className="w-full py-2.5 px-3 bg-green-50 border border-green-300 text-green-800 font-semibold rounded text-xs text-center">
                            रजिस्ट्रेशन कन्फर्म! एडमिट कार्ड {config.admit_card_date || '1 जनवरी 2027'} को डाउनलोड होगा।
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ─── TAB 3: RESULT (Released 6 Jan 2027) ─── */}
            {activeTab === 'result' && (
              <div className="max-w-lg mx-auto">
                <div className="mb-4 pb-4 border-b border-gray-100">
                  <h2 className="text-base font-bold text-[#0f2a5c] flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-[#f5a623]" />
                    STSE 2027-28 ऑनलाइन रिजल्ट (Scorecard)
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {config.results_released
                      ? 'अपना पूरा नाम और यूनिक रोल नंबर दर्ज करके अपना रिजल्ट और स्कोरकार्ड PDF डाउनलोड करें।'
                      : `STSE 2027-28 का परिणाम ${config.result_date || '6 जनवरी 2027'} को इसी पोर्टल पर घोषित किया जाएगा।`}
                  </p>
                </div>

                {!config.results_released ? (
                  <div className="p-6 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 text-center space-y-2">
                    <Clock className="w-9 h-9 text-[#0f2a5c] mx-auto" />
                    <div className="text-base font-bold text-[#0f2a5c]">
                      रिजल्ट घोषणा तिथि: {config.result_date || '6 जनवरी 2027'}
                    </div>
                    <p className="text-xs text-gray-600 max-w-sm mx-auto">
                      परीक्षा ({config.exam_date || '3 जनवरी 2027'}) के बाद सभी छात्र-छात्राएं अपना पूरा नाम और यूनिक रोल नंबर डालकर घर बैठे रिजल्ट व स्कोरकार्ड PDF डाउनलोड कर सकेंगे।
                    </p>
                  </div>
                ) : (
                  <>
                    <form onSubmit={handleResultLookup} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            छात्र / छात्रा का पूरा नाम <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="जैसे: Rahul Kumar"
                            value={resultName}
                            onChange={(e) => setResultName(e.target.value)}
                            className="w-full px-3 py-2.5 border border-gray-300 rounded text-sm focus:outline-none focus:border-[#0f2a5c]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-700 mb-1">
                            यूनिक रोल नंबर <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="जैसे: STSE-2028-101"
                            value={resultRoll}
                            onChange={(e) => setResultRoll(e.target.value.toUpperCase())}
                            className="w-full px-3 py-2.5 border border-gray-300 rounded text-sm uppercase focus:outline-none focus:border-[#0f2a5c]"
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={resultLoading}
                        className="w-full py-2.5 bg-[#0f2a5c] text-white font-bold rounded text-sm hover:bg-[#1a3a7a] transition-colors flex items-center justify-center gap-1.5"
                      >
                        <Search className="w-4 h-4" />
                        {resultLoading ? 'खोज रहे हैं...' : 'रिजल्ट देखें व PDF डाउनलोड करें'}
                      </button>
                    </form>

                    {resultError && (
                      <div className="mt-4 p-3 border border-red-200 bg-red-50 rounded text-sm text-red-700 flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        {resultError}
                      </div>
                    )}

                    {resultRecord && (() => {
                      const res = resultRecord;
                      if (res.status === 'rejected') {
                        return (
                          <div className="mt-5 border-2 border-red-300 rounded-xl bg-red-50 p-4 text-xs text-red-800">
                            <div className="font-bold text-sm mb-1">{res.student_name} ({res.roll_number})</div>
                            यह आवेदन अस्वीकार (Rejected) कर दिया गया है।
                            {res.rejection_reason ? ` कारण: ${res.rejection_reason}।` : ''} अधिक जानकारी के लिए संपर्क करें: +91 99731 52070
                          </div>
                        );
                      }
                      if (res.attendance_status !== 'present') {
                        return (
                          <div className="mt-5 border-2 border-amber-300 rounded-xl bg-amber-50 p-4 text-xs text-amber-950 space-y-1">
                            <div className="font-bold text-sm text-amber-900">
                              {res.student_name} ({res.roll_number}) — अनुपस्थित / Absent
                            </div>
                            <p>
                              इस रोल नंबर की परीक्षा उपस्थिति (Attendance) <strong>Present</strong> दर्ज नहीं है।
                              केवल परीक्षा में उपस्थित (Present) छात्रों का ही रिजल्ट एवं स्कोरकार्ड जारी किया जाता है।
                            </p>
                            <p className="text-amber-800 pt-1">
                              यदि आप परीक्षा में शामिल हुए थे, तो तुरंत कॉल करें: <strong>+91 99731 52070</strong>
                            </p>
                          </div>
                        );
                      }
                      const hasMarks = typeof res.marks_obtained === 'number';
                      const pct = hasMarks ? ((res.marks_obtained! / 50) * 100).toFixed(1) : null;
                      const isTop10 = Boolean(res.rank && res.rank <= 10);

                      return (
                        <div
                          className={`mt-5 border-2 rounded-xl overflow-hidden bg-white shadow-sm ${
                            isTop10 ? 'border-[#f5a623]' : 'border-gray-200'
                          }`}
                        >
                          <div className="bg-[#0f2a5c] text-white px-4 py-2.5 flex items-center justify-between">
                            <div>
                              <div className="font-bold text-sm">{res.student_name}</div>
                              <div className="text-[11px] text-blue-200">{res.class_target || 'Class 10th'}</div>
                            </div>
                            <span className="text-xs font-bold px-2.5 py-1 bg-[#f5a623] text-[#0f2a5c] rounded">
                              {res.roll_number}
                            </span>
                          </div>

                          <div className="p-4 space-y-3">
                            <div className="grid grid-cols-3 gap-2 text-center">
                              <div className="bg-gray-50 border border-gray-200 rounded p-2.5">
                                <div className="text-[10px] font-bold text-gray-500 uppercase">अंक</div>
                                <div className="text-lg font-extrabold text-[#0f2a5c]">
                                  {hasMarks ? `${res.marks_obtained}/50` : 'N/A'}
                                </div>
                              </div>
                              <div className="bg-gray-50 border border-gray-200 rounded p-2.5">
                                <div className="text-[10px] font-bold text-gray-500 uppercase">प्रतिशत</div>
                                <div className="text-lg font-extrabold text-green-700">
                                  {pct ? `${pct}%` : '-'}
                                </div>
                              </div>
                              <div className={`border rounded p-2.5 ${isTop10 ? 'bg-amber-50 border-amber-300' : 'bg-gray-50 border-gray-200'}`}>
                                <div className="text-[10px] font-bold text-gray-500 uppercase">कक्षा रैंक</div>
                                <div className={`text-lg font-extrabold ${isTop10 ? 'text-amber-700' : 'text-[#0f2a5c]'}`}>
                                  {res.rank ? `#${res.rank}` : '-'}
                                </div>
                              </div>
                            </div>

                            {(typeof res.math_marks === 'number' || typeof res.science_marks === 'number' || typeof res.reasoning_marks === 'number') && (
                              <div className="grid grid-cols-3 gap-2 text-center text-xs bg-slate-50 border border-slate-200 rounded p-2">
                                <div><span className="text-gray-500">Maths:</span> <strong className="text-[#0f2a5c]">{res.math_marks ?? 0}/20</strong></div>
                                <div><span className="text-gray-500">Science:</span> <strong className="text-[#0f2a5c]">{res.science_marks ?? 0}/20</strong></div>
                                <div><span className="text-gray-500">Reasoning:</span> <strong className="text-[#0f2a5c]">{res.reasoning_marks ?? 0}/10</strong></div>
                              </div>
                            )}

                            <div
                              className={`p-3 rounded text-xs font-semibold text-center ${
                                isTop10
                                  ? 'bg-amber-50 border border-amber-300 text-amber-900'
                                  : 'bg-blue-50 border border-blue-200 text-[#0f2a5c]'
                              }`}
                            >
                              {isTop10
                                ? res.scholarship_percentage
                                  ? `बधाई हो! आप Top 10 में हैं — ${res.scholarship_percentage}% Scholarship स्वीकृत।`
                                  : 'बधाई हो! आप अपनी कक्षा के Top 10 में हैं — Up to 100% Scholarship के लिए पात्र!'
                                : hasMarks
                                ? 'परीक्षा में शामिल होने के लिए धन्यवाद! अपना स्कोरकार्ड व प्रमाण-पत्र डाउनलोड करें।'
                                : 'इस रोल नंबर का परिणाम अभी अपलोड नहीं हुआ है।'}
                            </div>

                            {hasMarks && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <button
                                  onClick={() => generateResultCardPDF(res, config)}
                                  className="w-full py-2.5 bg-green-700 hover:bg-green-800 text-white font-bold rounded text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5"
                                >
                                  <Download className="w-4 h-4" />
                                  स्कोरकार्ड PDF
                                </button>
                                <button
                                  onClick={() => generateMeritCertificatePDF(res, config)}
                                  className="w-full py-2.5 bg-[#f5a623] hover:bg-amber-400 text-[#0f2a5c] font-bold rounded text-xs sm:text-sm transition-colors flex items-center justify-center gap-1.5"
                                >
                                  <Award className="w-4 h-4" />
                                  सर्टिफिकेट PDF
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Helpdesk & Campus Address */}
        <section className="bg-[#0f2a5c] text-white rounded shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            <Phone className="w-4 h-4 text-[#f5a623] shrink-0" />
            <span className="text-blue-200">किसी भी जानकारी के लिए संपर्क करें:</span>
            <a href="tel:9973152070" className="font-bold text-white hover:text-[#f5a623] transition-colors">
              +91 99731 52070
            </a>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <MapPin className="w-4 h-4 text-[#f5a623] shrink-0" />
            <span className="text-blue-200">Sunrise Classes &amp; Academy, Champanagar, Nikhar Gramin Vikash Sansthan Building, Purnia - 854201</span>
          </div>
        </section>

        <div className="text-center text-xs text-gray-400 pb-20 sm:pb-4">
          © Sunrise Classes &amp; Academy, Champanagar, Purnia, Bihar — STSE 2027-28
        </div>
      </div>

      {/* Sticky Mobile Bottom Quick Bar */}
      <div className="fixed bottom-0 inset-x-0 z-40 sm:hidden bg-white/95 backdrop-blur border-t border-[#ddd9ce] shadow-[0_-2px_12px_rgba(11,31,68,0.08)] px-3 py-2 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => jumpToPortal('register')}
          className={`py-2.5 rounded-md text-[11px] font-bold transition-colors ${
            activeTab === 'register'
              ? 'bg-[#0b1f44] text-white'
              : 'bg-[#f5f3ee] text-[#0b1f44] border border-[#ddd9ce]'
          }`}
        >
          फ्री रजिस्टर
        </button>
        <button
          type="button"
          onClick={() => jumpToPortal('admit')}
          className={`py-2.5 rounded-md text-[11px] font-bold transition-colors ${
            activeTab === 'admit'
              ? 'bg-[#0b1f44] text-white'
              : 'bg-[#f5f3ee] text-[#0b1f44] border border-[#ddd9ce]'
          }`}
        >
          एडमिट कार्ड
        </button>
        <button
          type="button"
          onClick={() => jumpToPortal('result')}
          className={`py-2.5 rounded-md text-[11px] font-bold transition-colors ${
            activeTab === 'result'
              ? 'bg-[#0b1f44] text-white'
              : 'bg-[#f5f3ee] text-[#0b1f44] border border-[#ddd9ce]'
          }`}
        >
          रिजल्ट देखें
        </button>
      </div>
    </div>
  );
}
