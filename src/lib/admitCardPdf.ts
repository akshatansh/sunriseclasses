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
  created_at?: string;
  photo_base64?: string; // passport photo
}

export interface STSEConfig {
  exam_date?: string;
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

  // 1. Replace common Hindi words/phrases in-place so dates like "24 जनवरी 2027 (रविवार)" stay intact!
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

  // If string is a school/village dropdown value with English inside parentheses e.g. "चंपानगर (Champanagar)"
  // ONLY extract parentheses if the whole string is NOT a date containing a day name in parentheses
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

  // Known local school/village fallbacks if pure Hindi without English brackets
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

  // Strip any remaining Devanagari Unicode characters and normalize dashes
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

export async function generateAdmitCardPDF(
  reg: STSERegistration,
  config?: STSEConfig
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  // ─── COLOR PALETTE ───────────────────────────────────
  const NAVY     = [15, 42, 92]   as [number, number, number];
  const GOLD     = [200, 140, 20] as [number, number, number]; // deeper gold
  const GOLD_BG  = [253, 246, 220] as [number, number, number];
  const DARK     = [30, 30, 30]   as [number, number, number];
  const MID      = [80, 80, 80]   as [number, number, number];
  const LIGHT    = [245, 247, 250] as [number, number, number];
  const WHITE    = [255, 255, 255] as [number, number, number];
  const RED_DARK = [160, 20, 20]  as [number, number, number];

  // ─── OUTER DOUBLE BORDER ─────────────────────────────
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(1.5);
  doc.rect(6, 6, pageW - 12, pageH - 12);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.5);
  doc.rect(8.5, 8.5, pageW - 17, pageH - 17);

  // ─── HEADER BAND ─────────────────────────────────────
  doc.setFillColor(...NAVY);
  doc.rect(9, 9, pageW - 18, 40, 'F');

  // Gold accent line
  doc.setFillColor(...GOLD);
  doc.rect(9, 49, pageW - 18, 2.5, 'F');

  // Embed Sunrise Logo on left if available
  const logoDataUrl = await loadLogoDataUrl();
  if (logoDataUrl) {
    try {
      doc.setFillColor(...WHITE);
      doc.roundedRect(14, 15, 24, 24, 2, 2, 'F');
      doc.addImage(logoDataUrl, 'PNG', 15, 16, 22, 22);
    } catch {
      // Ignore if logo fails to render
    }
  }

  const headerTextX = logoDataUrl ? pageW / 2 + 6 : pageW / 2;

  // Institute name
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('SUNRISE CLASSES & ACADEMY', headerTextX, 21, { align: 'center' });

  // Address
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(200, 215, 240);
  doc.text(
    'Main Market, Champanagar, Purnia (Bihar) - 854330  |  Helpline: +91 99731 52070',
    headerTextX, 28, { align: 'center' }
  );

  // Exam title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...GOLD);
  doc.text('SUNRISE TALENT SEARCH EXAMINATION - STSE 2028', headerTextX, 37, { align: 'center' });

  // Red important bar
  doc.setFillColor(...RED_DARK);
  doc.rect(9, 51.5, pageW - 18, 7, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('OFFICIAL ADMIT CARD', pageW / 2, 56.5, { align: 'center' });

  // ─── CANDIDATE INFO SECTION ───────────────────────────
  const infoStartY = 64;
  const photoW = 33;
  const photoH = 40;
  const photoX = pageW - 9 - photoW - 6;
  const photoY = infoStartY;

  // Photo box
  doc.setFillColor(...LIGHT);
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.6);
  doc.rect(photoX, photoY, photoW, photoH);

  // Try to draw photo if available
  if (reg.photo_base64) {
    try {
      // Determine format from base64 header
      const fmt = reg.photo_base64.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(reg.photo_base64, fmt, photoX, photoY, photoW, photoH);
    } catch (_) {
      // If image fails, draw placeholder text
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

  // Photo caption
  doc.setDrawColor(...NAVY);
  doc.setFillColor(...NAVY);
  doc.rect(photoX, photoY + photoH, photoW, 5, 'F');
  doc.setTextColor(...WHITE);
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'bold');
  doc.text("Candidate's Photo", photoX + photoW / 2, photoY + photoH + 3.5, { align: 'center' });

  // ─── ROLL NUMBER BOX ─────────────────────────────────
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
  doc.setFontSize(12);
  doc.text(reg.roll_number || 'STSE-2028-001', rollX + photoW / 2, rollY + 12, { align: 'center' });

  // ─── CANDIDATE DETAILS TABLE ──────────────────────────
  const tableRightMargin = pageW - photoX + 2;
  const studentData = [
    ['Candidate Name', cleanForPdf(reg.student_name).toUpperCase()],
    ["Father's Name", cleanForPdf(reg.father_name).toUpperCase()],
    ['Mobile / Contact', reg.phone || 'N/A'],
    ['Target Class', cleanForPdf(reg.class_target) || 'Class 10th (Matric 2028)'],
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
      0: {
        fontStyle: 'bold',
        textColor: NAVY,
        fillColor: LIGHT,
        cellWidth: 36,
      },
      1: {
        fontStyle: 'bold',
        textColor: DARK,
        fillColor: WHITE,
      },
    },
  });

  // ─── EXAMINATION DETAILS SECTION ──────────────────────
  const examY = Math.max(
    (doc as any).lastAutoTable.finalY + 6,
    photoY + photoH + 32
  );

  // Section header
  doc.setFillColor(...NAVY);
  doc.rect(12, examY, pageW - 24, 7, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('EXAMINATION DETAILS & SCHEDULE', pageW / 2, examY + 4.8, { align: 'center' });

  const rawExamDate = config?.exam_date || reg.exam_date || 'Date will be notified via WhatsApp / Call';
  const cleanExamDate = cleanForPdf(rawExamDate) || 'To be announced';
  const shift = cleanForPdf(reg.shift_preference) || 'Shift 1: 09:30 AM - 10:30 AM';
  const venue = cleanForPdf(config?.venue) || 'Sunrise Classes & Academy, Main Market, Champanagar, Purnia (Bihar)';

  const examDetails = [
    ['Exam Date', cleanExamDate, 'Exam Mode', 'Offline (OMR Sheet)'],
    ['Exam Shift', shift, 'Reporting Time', '30 min. before shift'],
    ['Duration', '60 Minutes (1 Hour)', 'Total Questions', '50 MCQs (No Negative)'],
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
      0: { fontStyle: 'bold', textColor: NAVY, fillColor: LIGHT, cellWidth: 44 },
      1: { fontStyle: 'bold', textColor: DARK, fillColor: WHITE, cellWidth: 46 },
      2: { fontStyle: 'bold', textColor: NAVY, fillColor: LIGHT, cellWidth: 44 },
      3: { fontStyle: 'bold', textColor: DARK, fillColor: WHITE },
    },
  });

  // Venue row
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
      0: { fontStyle: 'bold', textColor: NAVY, fillColor: LIGHT, cellWidth: 44 },
      1: { fontStyle: 'bold', textColor: DARK, fillColor: WHITE },
    },
  });

  // ─── SCHOLARSHIP / PRIZE HIGHLIGHTS ───────────────────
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
  doc.text('SCHOLARSHIP & PRIZE DETAILS', pageW / 2, prizeSectionY + 4.2, { align: 'center' });

  const prizeLines = [
    '- Top 10 Merit Rankers : Eligible for Up to 100% Scholarship on Class 10th Batch Tuition Fees.',
    '- All Appearing Students : Official Participation Certificate & Subject-wise Performance Report.',
    '- Felicitation Ceremony  : Special honors for top performers (details announced on Result Day).',
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...DARK);
  prizeLines.forEach((line, i) => {
    doc.text(line, 15, prizeSectionY + 10.5 + i * 5);
  });

  // ─── INSTRUCTIONS ─────────────────────────────────────
  const instrY = prizeSectionY + 30;
  doc.setFillColor(...NAVY);
  doc.rect(12, instrY, pageW - 24, 6, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('IMPORTANT INSTRUCTIONS FOR CANDIDATES', pageW / 2, instrY + 4.2, { align: 'center' });

  const instructions = [
    '1. Carry a printed copy of this Admit Card along with School ID Card / Aadhaar Card.',
    '2. Bring your own blue or black ballpoint pen for filling the OMR sheet.',
    '3. Mobile phones, calculators, and electronic devices are strictly NOT allowed in the exam hall.',
    '4. Report at the examination center at least 30 minutes before the start of your shift.',
    '5. Parents / Guardians are welcome to attend the FREE 15-minute Guidance Session during the exam.',
  ];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...DARK);
  instructions.forEach((inst, i) => {
    doc.text(inst, 15, instrY + 10 + i * 4.8);
  });

  // ─── SIGNATURE ROW ────────────────────────────────────
  const sigBaseY = pageH - 28;

  // Candidate signature box (FD = Fill + Draw border)
  doc.setDrawColor(140, 145, 160);
  doc.setFillColor(...LIGHT);
  doc.setLineWidth(0.4);
  doc.rect(14, sigBaseY - 11, 52, 11, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...MID);
  doc.text("Candidate's Signature", 40, sigBaseY + 4, { align: 'center' });

  // Center official seal box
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

  // Controller signature box (FD = Fill + Draw border)
  doc.setDrawColor(140, 145, 160);
  doc.setFillColor(...LIGHT);
  doc.setLineWidth(0.4);
  doc.rect(pageW - 66, sigBaseY - 11, 52, 11, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  doc.text('Controller of Examinations', pageW - 40, sigBaseY + 4, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...MID);
  doc.text('Sunrise Classes & Academy', pageW - 40, sigBaseY + 8.5, { align: 'center' });

  // ─── BOTTOM STRIP ─────────────────────────────────────
  doc.setFillColor(...NAVY);
  doc.rect(9, pageH - 13, pageW - 18, 4, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(
    `Roll No: ${reg.roll_number}  |  Generated on: ${new Date().toLocaleDateString('en-IN')}  |  STSE 2028 - Sunrise Classes & Academy, Champanagar`,
    pageW / 2, pageH - 10.5, { align: 'center' }
  );

  // ─── SAVE ─────────────────────────────────────────────
  doc.save(`STSE-AdmitCard-${reg.roll_number || '2028'}.pdf`);
}
