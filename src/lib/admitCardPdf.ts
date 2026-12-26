import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';

export interface STSERegistration {
  id?: string;
  roll_number: string;
  student_name: string;
  father_name: string;
  phone: string;
  whatsapp?: string;
  school_name: string;
  village_area: string;
  class_target?: string;
  shift_preference?: string;
  exam_date?: string;
  room_number?: string;
  seat_number?: string;
  attendance_status?: 'pending' | 'present' | 'absent';
  math_marks?: number;
  science_marks?: number;
  reasoning_marks?: number;
  marks_obtained?: number;
  rank?: number;
  scholarship_percentage?: number;
  prize_won?: string;
  followup_status?: 'pending' | 'called' | 'interested' | 'admitted';
  status?: string;
  rejection_reason?: string;
  created_at?: string;
  photo_base64?: string;
}

export interface STSEConfig {
  exam_date?: string;
  admit_card_date?: string;
  result_date?: string;
  admit_card_released?: boolean;
  results_released?: boolean;
  venue?: string;
  shifts?: string[];
  instructions?: string[];
}

// Convert and crop image file to standard 3:4 passport size JPEG base64
export function resizeImageToPassportSize(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 300;
        canvas.height = 400;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }
        const hRatio = canvas.width / img.width;
        const vRatio = canvas.height / img.height;
        const ratio = Math.max(hRatio, vRatio);
        const centerShiftX = (canvas.width - img.width * ratio) / 2;
        const centerShiftY = (canvas.height - img.height * ratio) / 2;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(
          img,
          0,
          0,
          img.width,
          img.height,
          centerShiftX,
          centerShiftY,
          img.width * ratio,
          img.height * ratio
        );
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = reject;
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Generate QR code PNG data URL cleanly inside the browser
async function generateQRDataUrl(value: string): Promise<string | null> {
  try {
    return await QRCode.toDataURL(value, {
      margin: 1,
      width: 240,
      color: { dark: '#0f2a5c', light: '#ffffff' },
    });
  } catch {
    return null;
  }
}

// Clean and convert text to pure ASCII for jsPDF
export function cleanForPdf(str?: string): string {
  if (!str) return '';

  let s = str;
  const wordReplacements: [RegExp, string][] = [
    [/जनवरी/g, 'January'],
    [/फरवरी|फ़रवरी/g, 'February'],
    [/मार्च/g, 'March'],
    [/अप्रैल/g, 'April'],
    [/मई/g, 'May'],
    [/जून/g, 'June'],
    [/जुलाई/g, 'July'],
    [/अगस्त/g, 'August'],
    [/सितंबर|सितम्बर/g, 'September'],
    [/अक्टूबर|अक्तूबर/g, 'October'],
    [/नवंबर|नवम्बर/g, 'November'],
    [/दिसंबर|दिसम्बर/g, 'December'],
    [/रविवार\s*को/g, 'Sunday'],
    [/रविवार/g, 'Sunday'],
    [/सोमवार/g, 'Monday'],
    [/मंगलवार/g, 'Tuesday'],
    [/बुधवार/g, 'Wednesday'],
    [/गुरुवार/g, 'Thursday'],
    [/शुक्रवार/g, 'Friday'],
    [/शनिवार/g, 'Saturday'],
    [/शीघ्र घोषित होगी/g, 'To Be Announced'],
    [/शीघ्र घोषित/g, 'To Be Announced'],
  ];

  const isDateLike = /\d{1,2}\s*(जनवरी|फरवरी|फ़रवरी|मार्च|अप्रैल|मई|जून|जुलाई|अगस्त|सितंबर|सितम्बर|अक्टूबर|अक्तूबर|नवंबर|नवम्बर|दिसंबर|दिसम्बर|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i.test(str);
  if (!isDateLike) {
    const bracketMatch = str.match(/\(([^)]*[a-zA-Z][^)]*)\)/);
    if (bracketMatch && bracketMatch[1]) {
      return bracketMatch[1].replace(/[—–]/g, '-').trim();
    }
  }

  for (const [regex, replacement] of wordReplacements) {
    s = s.replace(regex, replacement);
  }

  const knownMaps: [RegExp, string][] = [
    [/राजकीय उच्च विद्यालय|उच्च विद्यालय|चंपानगर हाई/i, 'Govt High School, Champanagar'],
    [/श्रीनगर हाई|उच्च माध्यमिक विद्यालय.*श्रीनगर/i, 'High School, Srinagar'],
    [/उत्क्रमित माध्यमिक विद्यालय/i, 'Upgraded High School'],
    [/आदर्श मध्य विद्यालय/i, 'Adarsh Middle School, Champanagar'],
    [/एस\.?एन\.?एस/i, 'SNS High School'],
    [/संत जोसेफ|होली क्रॉस/i, 'St. Joseph / Holy Cross School'],
    [/ज्ञान भारती/i, 'Gyan Bharti Public School'],
    [/डी\.?ए\.?वी/i, 'DAV Public School'],
    [/अन्य स्कूल/i, 'Other School'],
    [/चंपानगर/i, 'Champanagar'],
    [/रामनगर/i, 'Ramnagar'],
    [/मसूरिया/i, 'Masuraiya'],
    [/प्राणपट्टी/i, 'Pranpatti'],
    [/जगनी/i, 'Jagni'],
    [/जयमंगला/i, 'Jaymangla'],
    [/कोहबरा/i, 'Kohbara'],
    [/कथा जगन्नाथपुर/i, 'Katha Jagannathpur'],
    [/पोखरिया/i, 'Pokhariya'],
    [/अशरफ नगर/i, 'Ashraf Nagar'],
    [/प्रसादपुर/i, 'Prasadpur'],
    [/मोगलाहा/i, 'Moghlaha'],
    [/चड़िया रहिका/i, 'Chariya Rahika'],
    [/अयोध्या नगर/i, 'Ayodhya Nagar'],
  ];

  if (/[\u0900-\u097F]/.test(s)) {
    for (const [regex, replacement] of knownMaps) {
      if (regex.test(s)) return replacement;
    }
  }

  let cleaned = s.replace(/[\u0900-\u097F]/g, '').replace(/[—–]/g, '-').trim();
  cleaned = cleaned.replace(/\(\s*\)/g, '').replace(/\s{2,}/g, ' ').replace(/^[-/,:\s]+|[-/,:\s]+$/g, '').trim();
  return cleaned || 'As announced';
}

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const res = await fetch('/sunrise-logo.png');
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function drawInstitutionalHeader(
  doc: jsPDF,
  pageW: number,
  logoDataUrl: string | null,
  bannerText: string,
  bannerColor: [number, number, number]
) {
  const NAVY: [number, number, number] = [15, 42, 92];
  const GOLD: [number, number, number] = [200, 140, 20];
  const WHITE: [number, number, number] = [255, 255, 255];
  const pageH = doc.internal.pageSize.getHeight();

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(1.5);
  doc.rect(6, 6, pageW - 12, pageH - 12);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.5);
  doc.rect(8.5, 8.5, pageW - 17, pageH - 17);

  doc.setFillColor(...NAVY);
  doc.rect(9, 9, pageW - 18, 40, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(9, 49, pageW - 18, 2.5, 'F');

  if (logoDataUrl) {
    try {
      doc.setFillColor(...WHITE);
      doc.roundedRect(14, 15, 24, 24, 2, 2, 'F');
      doc.addImage(logoDataUrl, 'PNG', 15, 16, 22, 22);
    } catch {
      // ignore logo error
    }
  }

  const textX = logoDataUrl ? pageW / 2 + 6 : pageW / 2;

  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('SUNRISE CLASSES & ACADEMY', textX, 21, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(200, 215, 240);
  doc.text('Nikhar Gramin Vikash Sansthan Building, Champanagar, Purnia - 854201  |  +91 99731 52070', textX, 28, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...GOLD);
  doc.text('SUNRISE TALENT SEARCH EXAMINATION - STSE 2027-28', textX, 37, { align: 'center' });

  doc.setFillColor(...bannerColor);
  doc.rect(9, 51.5, pageW - 18, 7, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(bannerText, pageW / 2, 56.5, { align: 'center' });
}

function drawSignatures(doc: jsPDF, pageW: number, pageH: number, leftLabel: string, rightLabel: string) {
  const NAVY: [number, number, number] = [15, 42, 92];
  const GOLD: [number, number, number] = [200, 140, 20];
  const MID: [number, number, number] = [80, 80, 80];
  const LIGHT: [number, number, number] = [245, 247, 250];
  const sigBaseY = pageH - 28;

  doc.setDrawColor(140, 145, 160);
  doc.setFillColor(...LIGHT);
  doc.setLineWidth(0.4);
  doc.rect(14, sigBaseY - 11, 52, 11, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...MID);
  doc.text(leftLabel, 40, sigBaseY + 4, { align: 'center' });

  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.6);
  doc.rect(pageW / 2 - 22, sigBaseY - 14, 44, 18);
  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('SUNRISE CLASSES', pageW / 2, sigBaseY - 7.5, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text('Official Seal / Stamp', pageW / 2, sigBaseY - 2, { align: 'center' });

  doc.setDrawColor(140, 145, 160);
  doc.setFillColor(...LIGHT);
  doc.setLineWidth(0.4);
  doc.rect(pageW - 66, sigBaseY - 11, 52, 11, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  doc.text(rightLabel, pageW - 40, sigBaseY + 4, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...MID);
  doc.text('Sunrise Classes & Academy', pageW - 40, sigBaseY + 8.5, { align: 'center' });
}

function drawPhotoAndRoll(doc: jsPDF, pageW: number, reg: STSERegistration, infoStartY: number) {
  const NAVY: [number, number, number] = [15, 42, 92];
  const GOLD: [number, number, number] = [200, 140, 20];
  const GOLD_BG: [number, number, number] = [253, 246, 220];
  const MID: [number, number, number] = [80, 80, 80];
  const LIGHT: [number, number, number] = [245, 247, 250];
  const WHITE: [number, number, number] = [255, 255, 255];

  const photoW = 33;
  const photoH = 40;
  const photoX = pageW - 9 - photoW - 6;
  const photoY = infoStartY;

  doc.setFillColor(...LIGHT);
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.6);
  doc.rect(photoX, photoY, photoW, photoH);

  if (reg.photo_base64) {
    try {
      const fmt = reg.photo_base64.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(reg.photo_base64, fmt, photoX, photoY, photoW, photoH);
    } catch {
      doc.setTextColor(...MID);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text('Paste Passport', photoX + photoW / 2, photoY + 18, { align: 'center' });
      doc.text('Size Photo', photoX + photoW / 2, photoY + 23, { align: 'center' });
    }
  } else {
    doc.setTextColor(...MID);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text('Paste Passport', photoX + photoW / 2, photoY + 18, { align: 'center' });
    doc.text('Size Photo', photoX + photoW / 2, photoY + 23, { align: 'center' });
    doc.text('Here', photoX + photoW / 2, photoY + 28, { align: 'center' });
  }

  doc.setFillColor(...NAVY);
  doc.rect(photoX, photoY + photoH, photoW, 5, 'F');
  doc.setTextColor(...WHITE);
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'bold');
  doc.text("Candidate's Photo", photoX + photoW / 2, photoY + photoH + 3.5, { align: 'center' });

  const rollX = photoX;
  const rollY = photoY + photoH + 8;
  doc.setFillColor(...GOLD_BG);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.7);
  doc.roundedRect(rollX, rollY, photoW, 16, 1.5, 1.5, 'FD');
  doc.setTextColor(...MID);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('ROLL NUMBER', rollX + photoW / 2, rollY + 5, { align: 'center' });
  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text(reg.roll_number || 'STSE-2028-101', rollX + photoW / 2, rollY + 12, { align: 'center' });

  return { photoX, photoY, photoH };
}

// ═══════════════════════════════════════════════════════
// 1. OFFICIAL ADMIT CARD PDF (with QR Verification + Room/Seat)
// ═══════════════════════════════════════════════════════
export async function generateAdmitCardPDF(
  reg: STSERegistration,
  config?: STSEConfig
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const NAVY: [number, number, number] = [15, 42, 92];
  const GOLD: [number, number, number] = [200, 140, 20];
  const GOLD_BG: [number, number, number] = [253, 246, 220];
  const DARK: [number, number, number] = [30, 30, 30];
  const LIGHT: [number, number, number] = [245, 247, 250];
  const WHITE: [number, number, number] = [255, 255, 255];
  const RED_DARK: [number, number, number] = [160, 20, 20];

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://sunriseclasses.in';
  const verifyUrl = `${origin}/stse?verify=${encodeURIComponent(reg.roll_number)}`;
  const [logoDataUrl, qrDataUrl] = await Promise.all([
    loadLogoDataUrl(),
    generateQRDataUrl(verifyUrl),
  ]);

  drawInstitutionalHeader(doc, pageW, logoDataUrl, 'OFFICIAL ADMIT CARD', RED_DARK);

  const infoStartY = 64;
  const { photoX, photoY, photoH } = drawPhotoAndRoll(doc, pageW, reg, infoStartY);

  const tableRightMargin = pageW - photoX + 2;
  const studentData = [
    ['Candidate Name', cleanForPdf(reg.student_name).toUpperCase()],
    ["Father's Name", cleanForPdf(reg.father_name).toUpperCase()],
    ['Mobile / Contact', reg.phone || 'N/A'],
    ['Target Class', cleanForPdf(reg.class_target) || 'Class 10th (Batch 2028)'],
    ['School Name', cleanForPdf(reg.school_name) || 'N/A'],
    ['Village / Area', cleanForPdf(reg.village_area) || 'Champanagar'],
    ['Room / Seat No.', reg.room_number || reg.seat_number ? `${reg.room_number || '-'} / ${reg.seat_number || '-'}` : 'Allocated at Gate'],
  ];

  autoTable(doc, {
    startY: infoStartY,
    margin: { left: 12, right: tableRightMargin },
    theme: 'grid',
    body: studentData,
    styles: {
      fontSize: 8.8,
      cellPadding: { top: 2.5, bottom: 2.5, left: 3, right: 3 },
      lineColor: [210, 215, 225],
      lineWidth: 0.3,
    },
    columnStyles: {
      0: { fontStyle: 'bold', textColor: NAVY, fillColor: LIGHT, cellWidth: 36 },
      1: { fontStyle: 'bold', textColor: DARK, fillColor: WHITE },
    },
  });

  const examY = Math.max((doc as any).lastAutoTable.finalY + 6, photoY + photoH + 32);

  doc.setFillColor(...NAVY);
  doc.rect(12, examY, pageW - 24, 7, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('EXAMINATION DETAILS & SCHEDULE', pageW / 2, examY + 4.8, { align: 'center' });

  const cleanExamDate = cleanForPdf(reg.exam_date || config?.exam_date || '3 January 2027 (Sunday)');
  const cleanResultDate = cleanForPdf(config?.result_date || '6 January 2027');
  const shift = cleanForPdf(reg.shift_preference) || 'Shift 1: 09:30 AM - 10:30 AM';
  const venue = cleanForPdf(config?.venue) || 'Sunrise Classes & Academy, Champanagar, Nikhar Gramin Vikash Sansthan Building, Purnia - 854201';

  const examDetails = [
    ['Exam Date', cleanExamDate, 'Exam Mode', 'Offline (OMR Sheet)'],
    ['Exam Shift', shift, 'Reporting Time', '30 min. before shift'],
    ['Duration', '60 Minutes (1 Hour)', 'Result Date', cleanResultDate],
  ];

  autoTable(doc, {
    startY: examY + 7,
    margin: { left: 12, right: 12 },
    theme: 'grid',
    body: examDetails,
    styles: {
      fontSize: 8.4,
      cellPadding: { top: 2.3, bottom: 2.3, left: 3, right: 3 },
      lineColor: [210, 215, 225],
      lineWidth: 0.3,
    },
    columnStyles: {
      0: { fontStyle: 'bold', textColor: NAVY, fillColor: LIGHT, cellWidth: 36 },
      1: { fontStyle: 'bold', textColor: DARK, fillColor: WHITE, cellWidth: 56 },
      2: { fontStyle: 'bold', textColor: NAVY, fillColor: LIGHT, cellWidth: 36 },
      3: { fontStyle: 'bold', textColor: DARK, fillColor: WHITE },
    },
  });

  const venueY = (doc as any).lastAutoTable.finalY;
  autoTable(doc, {
    startY: venueY,
    margin: { left: 12, right: 12 },
    theme: 'grid',
    body: [['Exam Center', venue]],
    styles: {
      fontSize: 8.4,
      cellPadding: { top: 2.3, bottom: 2.3, left: 3, right: 3 },
      lineColor: [210, 215, 225],
      lineWidth: 0.3,
    },
    columnStyles: {
      0: { fontStyle: 'bold', textColor: NAVY, fillColor: LIGHT, cellWidth: 36 },
      1: { fontStyle: 'bold', textColor: DARK, fillColor: WHITE },
    },
  });

  // Scholarship & QR verification strip side by side
  const prizeSectionY = (doc as any).lastAutoTable.finalY + 5;
  const qrBoxW = 30;
  const prizeBoxW = pageW - 24 - qrBoxW - 4;

  doc.setFillColor(...GOLD_BG);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.5);
  doc.rect(12, prizeSectionY, prizeBoxW, 25, 'FD');
  doc.setFillColor(...GOLD);
  doc.rect(12, prizeSectionY, prizeBoxW, 6, 'F');
  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text('SCHOLARSHIP & MERIT BENEFITS', 12 + prizeBoxW / 2, prizeSectionY + 4.2, { align: 'center' });

  const prizeLines = [
    '- Top 10 Rankers (Class-wise): Eligible for Up to 100% Scholarship.',
    '- All Appearing Students: Online Scorecard & Merit Certificate.',
    `- Check Result Online: ${cleanResultDate} (Name + Roll Number).`,
  ];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...DARK);
  prizeLines.forEach((line, i) => {
    doc.text(line, 15, prizeSectionY + 10.5 + i * 5);
  });

  // QR Verification Box
  const qrX = 12 + prizeBoxW + 4;
  doc.setFillColor(...WHITE);
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.5);
  doc.rect(qrX, prizeSectionY, qrBoxW, 25, 'FD');
  if (qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', qrX + 5.5, prizeSectionY + 1.5, 19, 19);
  }
  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.8);
  doc.text('SCAN TO VERIFY', qrX + qrBoxW / 2, prizeSectionY + 23, { align: 'center' });

  // Instructions
  const instrY = prizeSectionY + 30;
  doc.setFillColor(...NAVY);
  doc.rect(12, instrY, pageW - 24, 6, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('IMPORTANT INSTRUCTIONS FOR CANDIDATES', pageW / 2, instrY + 4.2, { align: 'center' });

  const instructions = [
    '1. Carry a printed copy of this Admit Card along with ORIGINAL School ID Card / Aadhaar Card (mandatory).',
    '2. Bring your own blue or black ballpoint pen for filling the OMR sheet.',
    '3. Mobile phones, calculators, and electronic devices are strictly NOT allowed in the exam hall.',
    '4. Report at the examination center at least 30 minutes before the start of your shift.',
    '5. Impersonation or unfair means will lead to immediate disqualification.',
    "6. Follow the invigilator's instructions inside the examination hall.",
  ];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...DARK);
  instructions.forEach((inst, i) => {
    doc.text(inst, 15, instrY + 10 + i * 4.5);
  });

  // Invigilator anti-impersonation verification box
  const verY = instrY + 40;
  doc.setFillColor(...LIGHT);
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.5);
  doc.roundedRect(12, verY, pageW - 24, 16, 1.5, 1.5, 'FD');
  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('EXAM HALL VERIFICATION (TO BE FILLED BY INVIGILATOR ONLY)', 15, verY + 5);

  doc.setTextColor(...DARK);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.rect(15, verY + 8.5, 3.5, 3.5);
  doc.text('Face / Photo Matched', 20, verY + 11.5);
  doc.rect(62, verY + 8.5, 3.5, 3.5);
  doc.text('ID Proof Verified (Aadhaar / School ID)', 67, verY + 11.5);
  doc.line(pageW - 60, verY + 12, pageW - 16, verY + 12);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('Invigilator Signature', pageW - 38, verY + 14.8, { align: 'center' });

  drawSignatures(doc, pageW, pageH, "Candidate's Signature", 'Controller of Examinations');

  doc.setFillColor(...NAVY);
  doc.rect(9, pageH - 13, pageW - 18, 4, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(
    `Roll No: ${reg.roll_number}  |  Generated on: ${new Date().toLocaleDateString('en-IN')}  |  STSE 2027-28 - Sunrise Classes & Academy, Champanagar`,
    pageW / 2, pageH - 10.5, { align: 'center' }
  );

  doc.save(`STSE-2028-AdmitCard-${reg.roll_number || '101'}.pdf`);
}

// ═══════════════════════════════════════════════════════
// 2. OFFICIAL RESULT / SUBJECT-WISE SCORECARD PDF
// ═══════════════════════════════════════════════════════
export async function generateResultCardPDF(
  reg: STSERegistration,
  config?: STSEConfig
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const NAVY: [number, number, number] = [15, 42, 92];
  const GREEN: [number, number, number] = [21, 128, 61];
  const GOLD: [number, number, number] = [200, 140, 20];
  const GOLD_BG: [number, number, number] = [253, 246, 220];
  const DARK: [number, number, number] = [30, 30, 30];
  const LIGHT: [number, number, number] = [245, 247, 250];
  const WHITE: [number, number, number] = [255, 255, 255];

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://sunriseclasses.in';
  const [logoDataUrl, qrDataUrl] = await Promise.all([
    loadLogoDataUrl(),
    generateQRDataUrl(`${origin}/stse?verify=${encodeURIComponent(reg.roll_number)}`),
  ]);

  drawInstitutionalHeader(doc, pageW, logoDataUrl, 'OFFICIAL RESULT & MERIT SCORECARD', GREEN);

  const infoStartY = 64;
  const { photoX, photoY, photoH } = drawPhotoAndRoll(doc, pageW, reg, infoStartY);

  const tableRightMargin = pageW - photoX + 2;
  const studentData = [
    ['Candidate Name', cleanForPdf(reg.student_name).toUpperCase()],
    ["Father's Name", cleanForPdf(reg.father_name).toUpperCase()],
    ['Class / Category', cleanForPdf(reg.class_target) || 'Class 10th'],
    ['School Name', cleanForPdf(reg.school_name) || 'N/A'],
    ['Village / Area', cleanForPdf(reg.village_area) || 'Champanagar'],
    ['Exam Date', cleanForPdf(reg.exam_date || config?.exam_date || '3 January 2027 (Sunday)')],
    ['Result Date', cleanForPdf(config?.result_date || '6 January 2027')],
  ];

  autoTable(doc, {
    startY: infoStartY,
    margin: { left: 12, right: tableRightMargin },
    theme: 'grid',
    body: studentData,
    styles: {
      fontSize: 8.8,
      cellPadding: { top: 2.3, bottom: 2.3, left: 3, right: 3 },
      lineColor: [210, 215, 225],
      lineWidth: 0.3,
    },
    columnStyles: {
      0: { fontStyle: 'bold', textColor: NAVY, fillColor: LIGHT, cellWidth: 36 },
      1: { fontStyle: 'bold', textColor: DARK, fillColor: WHITE },
    },
  });

  const scoreY = Math.max((doc as any).lastAutoTable.finalY + 8, photoY + photoH + 32);

  const marks = typeof reg.marks_obtained === 'number' ? reg.marks_obtained : null;
  const percentage = marks !== null ? ((marks / 50) * 100).toFixed(1) : 'N/A';
  const rankText = reg.rank ? `Rank #${reg.rank}` : 'Pending';
  const isTop10 = Boolean(reg.rank && reg.rank <= 10);

  doc.setFillColor(...NAVY);
  doc.rect(12, scoreY, pageW - 24, 7, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('PERFORMANCE SUMMARY', pageW / 2, scoreY + 4.8, { align: 'center' });

  const kpiY = scoreY + 11;
  const gap = 5;
  const boxW = (pageW - 24 - gap * 2) / 3;
  const kpis = [
    { label: 'MARKS OBTAINED', value: marks !== null ? `${marks} / 50` : 'Absent', color: NAVY },
    { label: 'PERCENTAGE', value: marks !== null ? `${percentage}%` : '-', color: GREEN },
    { label: 'CLASS-WISE RANK', value: rankText, color: isTop10 ? GOLD : NAVY },
  ];

  kpis.forEach((k, idx) => {
    const x = 12 + idx * (boxW + gap);
    doc.setFillColor(...LIGHT);
    doc.setDrawColor(...k.color);
    doc.setLineWidth(0.7);
    doc.roundedRect(x, kpiY, boxW, 21, 2, 2, 'FD');
    doc.setTextColor(90, 95, 110);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(k.label, x + boxW / 2, kpiY + 7, { align: 'center' });
    doc.setTextColor(...k.color);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text(k.value, x + boxW / 2, kpiY + 16, { align: 'center' });
  });

  // Optional subject-wise breakdown table (Allen/PW Style SPR!)
  let nextY = kpiY + 26;
  const hasSubjectBreakdown =
    typeof reg.math_marks === 'number' ||
    typeof reg.science_marks === 'number' ||
    typeof reg.reasoning_marks === 'number';

  if (hasSubjectBreakdown) {
    const m = reg.math_marks ?? 0;
    const s = reg.science_marks ?? 0;
    const rs = reg.reasoning_marks ?? 0;
    const evalTag = (val: number, max: number) => {
      const p = (val / max) * 100;
      if (p >= 75) return 'Strong';
      if (p >= 50) return 'Good';
      return 'Needs Practice';
    };
    autoTable(doc, {
      startY: nextY,
      margin: { left: 12, right: 12 },
      head: [['Subject', 'Max Marks', 'Marks Scored', 'Percentage', 'Remark']],
      body: [
        ['Mathematics', '20', String(m), `${((m / 20) * 100).toFixed(0)}%`, evalTag(m, 20)],
        ['Science', '20', String(s), `${((s / 20) * 100).toFixed(0)}%`, evalTag(s, 20)],
        ['Mental Ability', '10', String(rs), `${((rs / 10) * 100).toFixed(0)}%`, evalTag(rs, 10)],
        ['TOTAL', '50', String(marks ?? m + s + rs), `${percentage}%`, isTop10 ? 'Top 10 Merit' : 'Evaluated'],
      ],
      theme: 'grid',
      headStyles: { fillColor: NAVY, textColor: WHITE, fontStyle: 'bold', fontSize: 8 },
      styles: { fontSize: 8.2, cellPadding: 2.3, halign: 'center' },
      columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
    });
    nextY = (doc as any).lastAutoTable.finalY + 6;
  }

  // Scholarship status box + QR code
  const qrBoxW = 28;
  const statusBoxW = pageW - 24 - qrBoxW - 4;
  doc.setFillColor(...(isTop10 ? GOLD_BG : LIGHT));
  doc.setDrawColor(...(isTop10 ? GOLD : NAVY));
  doc.setLineWidth(0.7);
  doc.roundedRect(12, nextY, statusBoxW, 25, 2, 2, 'FD');

  doc.setTextColor(...(isTop10 ? [146, 64, 14] : NAVY));
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(
    isTop10 ? 'CONGRATULATIONS! TOP 10 MERIT QUALIFIER' : 'MERIT & PARTICIPATION STATUS',
    12 + statusBoxW / 2,
    nextY + 8,
    { align: 'center' }
  );

  doc.setTextColor(...DARK);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  const statusMessage = isTop10
    ? reg.scholarship_percentage
      ? `Awarded ${reg.scholarship_percentage}% Scholarship on Sunrise Classes Tuition Fees. Visit campus to claim.`
      : 'Eligible for Up to 100% Scholarship! Contact Sunrise Classes Campus for counselling.'
    : reg.scholarship_percentage
    ? `Eligible for ${reg.scholarship_percentage}% Scholarship on Sunrise Classes Tuition Fees.`
    : 'Thank you for participating in STSE 2027-28! Visit campus for guidance & counselling.';

  const msgLines = doc.splitTextToSize(statusMessage, statusBoxW - 10);
  doc.text(msgLines, 12 + statusBoxW / 2, nextY + 15, { align: 'center' });

  const qrX = 12 + statusBoxW + 4;
  doc.setFillColor(...WHITE);
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.5);
  doc.rect(qrX, nextY, qrBoxW, 25, 'FD');
  if (qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', qrX + 4.5, nextY + 1.5, 19, 19);
  }
  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.5);
  doc.text('VERIFY RESULT', qrX + qrBoxW / 2, nextY + 23, { align: 'center' });

  const noteY = nextY + 32;
  doc.setTextColor(70, 75, 90);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  [
    'Bring this Scorecard & Admit Card to Sunrise Classes & Academy, Nikhar Gramin Vikash Sansthan Building, Champanagar',
    'for scholarship verification and admission counselling. Helpline: +91 99731 52070',
  ].forEach((line, i) => {
    doc.text(line, pageW / 2, noteY + i * 5, { align: 'center' });
  });

  drawSignatures(doc, pageW, pageH, 'Prepared By (Exam Cell)', 'Controller of Examinations');

  doc.setFillColor(...NAVY);
  doc.rect(9, pageH - 13, pageW - 18, 4, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(
    `Roll No: ${reg.roll_number}  |  Generated on: ${new Date().toLocaleDateString('en-IN')}  |  STSE 2027-28 Official Result - Sunrise Classes & Academy`,
    pageW / 2, pageH - 10.5, { align: 'center' }
  );

  doc.save(`STSE-2028-Result-${reg.roll_number || '101'}.pdf`);
}

// ═══════════════════════════════════════════════════════
// 3. LANDSCAPE MERIT / PARTICIPATION CERTIFICATE PDF (WhatsApp Shareable!)
// ═══════════════════════════════════════════════════════
export async function generateMeritCertificatePDF(
  reg: STSERegistration,
  config?: STSEConfig
): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const NAVY: [number, number, number] = [15, 42, 92];
  const GOLD: [number, number, number] = [196, 138, 22];
  const DARK: [number, number, number] = [35, 35, 35];
  const CREAM: [number, number, number] = [255, 253, 246];

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://sunriseclasses.in';
  const [logoDataUrl, qrDataUrl] = await Promise.all([
    loadLogoDataUrl(),
    generateQRDataUrl(`${origin}/stse?verify=${encodeURIComponent(reg.roll_number)}`),
  ]);

  // Cream certificate background + ornate double borders
  doc.setFillColor(...CREAM);
  doc.rect(0, 0, pageW, pageH, 'F');

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(3);
  doc.rect(8, 8, pageW - 16, pageH - 16);

  doc.setDrawColor(...GOLD);
  doc.setLineWidth(1.2);
  doc.rect(12, 12, pageW - 24, pageH - 24);

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.4);
  doc.rect(14.5, 14.5, pageW - 29, pageH - 29);

  // Corner gold accents
  doc.setFillColor(...GOLD);
  [[8, 8], [pageW - 18, 8], [8, pageH - 18], [pageW - 18, pageH - 18]].forEach(([x, y]) => {
    doc.rect(x, y, 10, 10, 'F');
  });

  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', pageW / 2 - 12, 20, 24, 24);
    } catch {
      // ignore
    }
  }

  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('SUNRISE CLASSES & ACADEMY', pageW / 2, 54, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(90, 95, 110);
  doc.text('Nikhar Gramin Vikash Sansthan Building, Champanagar, Purnia - 854201  |  +91 99731 52070', pageW / 2, 60.5, { align: 'center' });

  const isTop10 = Boolean(reg.rank && reg.rank <= 10);

  doc.setFillColor(...NAVY);
  doc.roundedRect(pageW / 2 - 68, 67, 136, 12, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(
    isTop10 ? 'CERTIFICATE OF MERIT' : 'CERTIFICATE OF PARTICIPATION',
    pageW / 2,
    75,
    { align: 'center' }
  );

  doc.setTextColor(80, 80, 80);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(12);
  doc.text('This is proudly presented to', pageW / 2, 92, { align: 'center' });

  // Student Name highlight
  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.text(cleanForPdf(reg.student_name).toUpperCase(), pageW / 2, 108, { align: 'center' });

  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.8);
  doc.line(pageW / 2 - 75, 112, pageW / 2 + 75, 112);

  doc.setTextColor(...DARK);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.text(
    `S/O / D/O: ${cleanForPdf(reg.father_name).toUpperCase()}   |   School: ${cleanForPdf(reg.school_name)}`,
    pageW / 2,
    121,
    { align: 'center' }
  );

  const clsClean = cleanForPdf(reg.class_target) || 'Class 10th';
  const bodyText = isTop10
    ? `for securing Rank #${reg.rank} in ${clsClean} in the Sunrise Talent Search Examination (STSE 2027-28) held on ${cleanForPdf(reg.exam_date || config?.exam_date || '3 January 2027')}, scoring ${reg.marks_obtained ?? '-'}/50 marks.`
    : `for successfully participating in the Sunrise Talent Search Examination (STSE 2027-28) - ${clsClean} held on ${cleanForPdf(reg.exam_date || config?.exam_date || '3 January 2027')}.`;

  const lines = doc.splitTextToSize(bodyText, pageW - 70);
  doc.setFontSize(12.5);
  doc.setTextColor(50, 50, 50);
  doc.text(lines, pageW / 2, 134, { align: 'center' });

  if (isTop10) {
    doc.setTextColor(146, 64, 14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(
      reg.scholarship_percentage
        ? `Eligible for ${reg.scholarship_percentage}% Merit Scholarship on Tuition Fees`
        : 'Top 10 Merit Qualifier - Eligible for Up to 100% Scholarship',
      pageW / 2,
      150,
      { align: 'center' }
    );
  }

  // Bottom verification QR + Signatures
  if (qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', 26, pageH - 52, 24, 24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...NAVY);
    doc.text(reg.roll_number, 38, pageH - 25, { align: 'center' });
  }

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.5);
  doc.line(78, pageH - 36, 138, pageH - 36);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY);
  doc.text('Date of Issue', 108, pageH - 30, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(cleanForPdf(config?.result_date || '6 January 2027'), 108, pageH - 40, { align: 'center' });

  doc.line(pageW - 95, pageH - 36, pageW - 30, pageH - 36);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Director / Controller of Exam', pageW - 62.5, pageH - 30, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Sunrise Classes & Academy', pageW - 62.5, pageH - 25, { align: 'center' });

  doc.save(`STSE-2028-Certificate-${reg.roll_number || '101'}.pdf`);
}

// ═══════════════════════════════════════════════════════
// 4. PRINTABLE A4 MARKETING POSTER PDF (With Scannable QR to /stse)
// ═══════════════════════════════════════════════════════
export async function generateSTSEPosterPDF(config?: STSEConfig): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const NAVY: [number, number, number] = [15, 42, 92];
  const GOLD: [number, number, number] = [245, 166, 35];
  const WHITE: [number, number, number] = [255, 255, 255];

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://sunriseclasses.in';
  const regUrl = `${origin}/stse`;
  const [logoDataUrl, qrDataUrl] = await Promise.all([
    loadLogoDataUrl(),
    generateQRDataUrl(regUrl),
  ]);

  // Bold Navy top half
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageW, 130, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 128, pageW, 6, 'F');

  if (logoDataUrl) {
    try {
      doc.setFillColor(...WHITE);
      doc.roundedRect(pageW / 2 - 16, 12, 32, 32, 4, 4, 'F');
      doc.addImage(logoDataUrl, 'PNG', pageW / 2 - 14, 14, 28, 28);
    } catch {
      // ignore
    }
  }

  doc.setTextColor(...GOLD);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('SUNRISE CLASSES & ACADEMY, CHAMPANAGAR', pageW / 2, 56, { align: 'center' });

  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(34);
  doc.text('STSE 2027-28', pageW / 2, 74, { align: 'center' });

  doc.setFontSize(16);
  doc.text('SUNRISE TALENT SEARCH EXAMINATION', pageW / 2, 86, { align: 'center' });

  doc.setFillColor(...GOLD);
  doc.roundedRect(pageW / 2 - 66, 94, 132, 14, 3, 3, 'F');
  doc.setTextColor(...NAVY);
  doc.setFontSize(14);
  doc.text('FOR CLASS 8th, 9th & 10th  |  100% FREE', pageW / 2, 103.5, { align: 'center' });

  doc.setTextColor(220, 232, 255);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('TOP 10 (CLASS-WISE): UP TO 100% SCHOLARSHIP', pageW / 2, 120, { align: 'center' });

  // Dates strip
  const dY = 148;
  doc.setFillColor(245, 247, 252);
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.7);
  doc.roundedRect(14, dY, pageW - 28, 30, 3, 3, 'FD');

  const cols = [
    { label: 'ADMIT CARD', val: cleanForPdf(config?.admit_card_date || '1 January 2027') },
    { label: 'OFFLINE EXAM', val: cleanForPdf(config?.exam_date || '3 January 2027 (Sunday)') },
    { label: 'ONLINE RESULT', val: cleanForPdf(config?.result_date || '6 January 2027') },
  ];
  cols.forEach((c, i) => {
    const cx = 14 + ((pageW - 28) / 3) * (i + 0.5);
    doc.setTextColor(100, 105, 120);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(c.label, cx, dY + 10, { align: 'center' });
    doc.setTextColor(...NAVY);
    doc.setFontSize(12.5);
    doc.text(c.val, cx, dY + 21, { align: 'center' });
  });

  // Big QR Code Center
  if (qrDataUrl) {
    doc.setDrawColor(...NAVY);
    doc.setLineWidth(1.5);
    doc.roundedRect(pageW / 2 - 36, 188, 72, 72, 3, 3, 'D');
    doc.addImage(qrDataUrl, 'PNG', pageW / 2 - 33, 191, 66, 66);
  }

  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('SCAN QR TO REGISTER FREE', pageW / 2, 269, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(70, 75, 90);
  doc.text(`${regUrl}   |   Helpline: +91 99731 52070`, pageW / 2, 277, { align: 'center' });

  doc.setFillColor(...NAVY);
  doc.rect(0, pageH - 12, pageW, 12, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Venue: Nikhar Gramin Vikash Sansthan Building, Champanagar, Purnia (Bihar) - 854201', pageW / 2, pageH - 4.5, { align: 'center' });

  doc.save('STSE-2028-Poster-QR.pdf');
}
