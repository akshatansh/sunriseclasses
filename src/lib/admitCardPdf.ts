import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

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
  marks_obtained?: number;
  rank?: number;
  scholarship_percentage?: number;
  prize_won?: string;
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

// Convert image file to base64 string
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// Clean and convert text to pure ASCII for jsPDF (standard jsPDF fonts don't support Devanagari glyphs)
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

  // For school/village labels with English in parentheses (skip date strings with day names)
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
    [/श्रीनगर/i, 'Srinagar'],
    [/खुटी धुनैली/i, 'Khuthi Dhunaili'],
    [/झौआरी|कदवा/i, 'Jhouari / Kadwa'],
    [/बनमनखी/i, 'Banmankhi Road Area'],
    [/महाराजपुर|रामपुर/i, 'Maharajpur / Rampur'],
  ];

  if (/[\u0900-\u097F]/.test(s)) {
    for (const [regex, replacement] of knownMaps) {
      if (regex.test(s)) {
        return replacement;
      }
    }
  }

  let cleaned = s.replace(/[\u0900-\u097F]/g, '').replace(/[—–]/g, '-').trim();
  cleaned = cleaned.replace(/\(\s*\)/g, '').replace(/\s{2,}/g, ' ').replace(/^[-/,:\s]+|[-/,:\s]+$/g, '').trim();

  return cleaned || 'As announced';
}

// Safely load public image as data URL for PDF embedding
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

  // Outer double border
  const pageH = doc.internal.pageSize.getHeight();
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(1.5);
  doc.rect(6, 6, pageW - 12, pageH - 12);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.5);
  doc.rect(8.5, 8.5, pageW - 17, pageH - 17);

  // Header band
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
      // Ignore logo error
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
  doc.text('Main Market, Champanagar, Purnia (Bihar) - 854201  |  Helpline: +91 99731 52070', textX, 28, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...GOLD);
  doc.text('SUNRISE TALENT SEARCH EXAMINATION - STSE 2028', textX, 37, { align: 'center' });

  // Sub-banner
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

  // Left signature box
  doc.setDrawColor(140, 145, 160);
  doc.setFillColor(...LIGHT);
  doc.setLineWidth(0.4);
  doc.rect(14, sigBaseY - 11, 52, 11, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...MID);
  doc.text(leftLabel, 40, sigBaseY + 4, { align: 'center' });

  // Center seal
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

  // Right signature box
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
// 1. OFFICIAL ADMIT CARD PDF (Released on 1 Jan 2027)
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

  const logoDataUrl = await loadLogoDataUrl();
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
    ['Category', 'General (Open Merit)'],
  ];

  autoTable(doc, {
    startY: infoStartY,
    margin: { left: 12, right: tableRightMargin },
    theme: 'grid',
    body: studentData,
    styles: {
      fontSize: 9,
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

  // Student-specific exam_date takes priority (for 2-day exams)
  const cleanExamDate = cleanForPdf(reg.exam_date || config?.exam_date || '3 January 2027 (Sunday)');
  const cleanResultDate = cleanForPdf(config?.result_date || '6 January 2027');
  const shift = cleanForPdf(reg.shift_preference) || 'Shift 1: 09:30 AM - 10:30 AM';
  const venue = cleanForPdf(config?.venue) || 'Sunrise Classes & Academy, Main Market, Champanagar, Purnia (Bihar)';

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
      fontSize: 8.5,
      cellPadding: { top: 2.5, bottom: 2.5, left: 3, right: 3 },
      lineColor: [210, 215, 225],
      lineWidth: 0.3,
    },
    columnStyles: {
      0: { fontStyle: 'bold', textColor: NAVY, fillColor: LIGHT, cellWidth: 38 },
      1: { fontStyle: 'bold', textColor: DARK, fillColor: WHITE, cellWidth: 54 },
      2: { fontStyle: 'bold', textColor: NAVY, fillColor: LIGHT, cellWidth: 38 },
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
      fontSize: 8.5,
      cellPadding: { top: 2.5, bottom: 2.5, left: 3, right: 3 },
      lineColor: [210, 215, 225],
      lineWidth: 0.3,
    },
    columnStyles: {
      0: { fontStyle: 'bold', textColor: NAVY, fillColor: LIGHT, cellWidth: 38 },
      1: { fontStyle: 'bold', textColor: DARK, fillColor: WHITE },
    },
  });

  // Scholarship & Benefits Box
  const prizeSectionY = (doc as any).lastAutoTable.finalY + 5;
  doc.setFillColor(...GOLD_BG);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.5);
  doc.rect(12, prizeSectionY, pageW - 24, 25, 'FD');

  doc.setFillColor(...GOLD);
  doc.rect(12, prizeSectionY, pageW - 24, 6, 'F');
  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('SCHOLARSHIP & MERIT BENEFITS', pageW / 2, prizeSectionY + 4.2, { align: 'center' });

  const prizeLines = [
    '- Top 10 Merit Rankers (Class-wise) : Eligible for Up to 100% Scholarship on Tuition Fees.',
    '- All Appearing Students : Online Scorecard, Rank Report & Participation Certificate.',
    `- Online Result Declaration : Check on sunriseclasses portal from ${cleanResultDate}.`,
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...DARK);
  prizeLines.forEach((line, i) => {
    doc.text(line, 15, prizeSectionY + 10.5 + i * 5);
  });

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

  // ─── INVIGILATOR ANTI-IMPERSONATION VERIFICATION BOX ───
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
  // Checkboxes
  doc.rect(15, verY + 8.5, 3.5, 3.5);
  doc.text('Face / Photo Matched', 20, verY + 11.5);

  doc.rect(62, verY + 8.5, 3.5, 3.5);
  doc.text('ID Proof Verified (Aadhaar / School ID)', 67, verY + 11.5);

  doc.line(pageW - 60, verY + 12, pageW - 16, verY + 12);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('Invigilator Signature', pageW - 38, verY + 14.8, { align: 'center' });

  drawSignatures(doc, pageW, pageH, "Candidate's Signature", 'Controller of Examinations');

  // Bottom strip
  doc.setFillColor(...NAVY);
  doc.rect(9, pageH - 13, pageW - 18, 4, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(
    `Roll No: ${reg.roll_number}  |  Generated on: ${new Date().toLocaleDateString('en-IN')}  |  STSE 2028 - Sunrise Classes & Academy, Champanagar`,
    pageW / 2, pageH - 10.5, { align: 'center' }
  );

  doc.save(`STSE-2028-AdmitCard-${reg.roll_number || '101'}.pdf`);
}

// ═══════════════════════════════════════════════════════
// 2. OFFICIAL RESULT / MERIT CARD PDF (Released on 6 Jan 2027)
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

  const logoDataUrl = await loadLogoDataUrl();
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
    ['Exam Date', cleanForPdf(config?.exam_date || '3 January 2027 (Sunday)')],
    ['Result Date', cleanForPdf(config?.result_date || '6 January 2027')],
  ];

  autoTable(doc, {
    startY: infoStartY,
    margin: { left: 12, right: tableRightMargin },
    theme: 'grid',
    body: studentData,
    styles: {
      fontSize: 9,
      cellPadding: { top: 2.5, bottom: 2.5, left: 3, right: 3 },
      lineColor: [210, 215, 225],
      lineWidth: 0.3,
    },
    columnStyles: {
      0: { fontStyle: 'bold', textColor: NAVY, fillColor: LIGHT, cellWidth: 36 },
      1: { fontStyle: 'bold', textColor: DARK, fillColor: WHITE },
    },
  });

  const scoreY = Math.max((doc as any).lastAutoTable.finalY + 10, photoY + photoH + 34);

  const marks = typeof reg.marks_obtained === 'number' ? reg.marks_obtained : null;
  const percentage = marks !== null ? ((marks / 50) * 100).toFixed(1) : 'N/A';
  const rankText = reg.rank ? `Rank #${reg.rank}` : 'Pending';
  const isTop10 = Boolean(reg.rank && reg.rank <= 10);

  // Result Summary Header
  doc.setFillColor(...NAVY);
  doc.rect(12, scoreY, pageW - 24, 8, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('PERFORMANCE SUMMARY', pageW / 2, scoreY + 5.5, { align: 'center' });

  // 3 Highlight KPI Boxes
  const kpiY = scoreY + 13;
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
    doc.roundedRect(x, kpiY, boxW, 24, 2, 2, 'FD');

    doc.setTextColor(90, 95, 110);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(k.label, x + boxW / 2, kpiY + 8, { align: 'center' });

    doc.setTextColor(...k.color);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(k.value, x + boxW / 2, kpiY + 18, { align: 'center' });
  });

  // Scholarship Eligibility Box
  const statusY = kpiY + 32;
  doc.setFillColor(...(isTop10 ? GOLD_BG : LIGHT));
  doc.setDrawColor(...(isTop10 ? GOLD : NAVY));
  doc.setLineWidth(0.7);
  doc.roundedRect(12, statusY, pageW - 24, 30, 2, 2, 'FD');

  doc.setTextColor(...(isTop10 ? [146, 64, 14] : NAVY));
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(
    isTop10
      ? 'CONGRATULATIONS! TOP 10 MERIT QUALIFIER'
      : 'MERIT & PARTICIPATION STATUS',
    pageW / 2,
    statusY + 10,
    { align: 'center' }
  );

  doc.setTextColor(...DARK);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const statusMessage = isTop10
    ? reg.scholarship_percentage
      ? `Awarded ${reg.scholarship_percentage}% Scholarship on Sunrise Classes Tuition Fees. Visit campus to claim.`
      : 'Eligible for Up to 100% Scholarship! Contact Sunrise Classes Campus for final counselling.'
    : reg.scholarship_percentage
      ? `Eligible for ${reg.scholarship_percentage}% Scholarship on Sunrise Classes Tuition Fees.`
      : 'Thank you for participating in STSE 2028! Visit campus for guidance & counselling.';

  const msgLines = doc.splitTextToSize(statusMessage, pageW - 38);
  doc.text(msgLines, pageW / 2, statusY + 19, { align: 'center' });

  // Note for campus verification
  const noteY = statusY + 38;
  doc.setTextColor(70, 75, 90);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  const noteLines = [
    'Next Step: Bring this Scorecard & Admit Card to Sunrise Classes & Academy, Main Market, Champanagar',
    'for scholarship verification, admission counselling, and detailed subject-wise feedback.',
    'Helpline: +91 99731 52070 (7:00 AM - 7:00 PM)',
  ];
  noteLines.forEach((line, i) => {
    doc.text(line, pageW / 2, noteY + i * 5.2, { align: 'center' });
  });

  drawSignatures(doc, pageW, pageH, 'Prepared By (Exam Cell)', 'Controller of Examinations');

  // Bottom strip
  doc.setFillColor(...NAVY);
  doc.rect(9, pageH - 13, pageW - 18, 4, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(
    `Roll No: ${reg.roll_number}  |  Generated on: ${new Date().toLocaleDateString('en-IN')}  |  STSE 2028 Official Result - Sunrise Classes & Academy`,
    pageW / 2, pageH - 10.5, { align: 'center' }
  );

  doc.save(`STSE-2028-Result-${reg.roll_number || '101'}.pdf`);
}
