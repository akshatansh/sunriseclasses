import { supabase } from './supabase';
import { STSERegistration, STSEConfig } from './admitCardPdf';

const DEFAULT_STSE_CONFIG: STSEConfig = {
  exam_date: '3 जनवरी 2027 (रविवार)',
  admit_card_date: '1 जनवरी 2027',
  result_date: '6 जनवरी 2027',
  admit_card_released: false,
  results_released: false,
  venue: 'Sunrise Classes & Academy, Champanagar, Nikhar Gramin Vikash Sansthan Building, Purnia (Bihar) - 854201',
  shifts: [
    'Shift 1: 09:30 AM - 10:30 AM',
    'Shift 2: 11:30 AM - 12:30 PM',
  ],
};

// Local storage fallback key for offline persistence if table is temporarily syncing
const LOCAL_STORAGE_KEY = 'stse_registrations_cache';

const normalizeName = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

export async function getSTSEConfig(): Promise<STSEConfig> {
  try {
    const { data } = await supabase
      .from('site_settings')
      .select('setting_value')
      .eq('setting_key', 'stse_config')
      .single();

    if (data?.setting_value) {
      return { ...DEFAULT_STSE_CONFIG, ...data.setting_value };
    }
  } catch (err) {
    console.warn('Could not fetch stse_config from site_settings, using default', err);
  }
  return DEFAULT_STSE_CONFIG;
}

export async function updateSTSEConfig(config: Partial<STSEConfig>): Promise<boolean> {
  try {
    const existing = await getSTSEConfig();
    const updated = { ...existing, ...config };
    const { error } = await supabase
      .from('site_settings')
      .upsert({
        setting_key: 'stse_config',
        setting_value: updated,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'setting_key' });

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to update STSE config', err);
    return false;
  }
}

// Generate next unique Roll Number using max existing suffix (safe against deletions)
export async function generateNextRollNumber(offset = 0): Promise<string> {
  try {
    const { data, error } = await supabase
      .from('stse_registrations')
      .select('roll_number')
      .ilike('roll_number', 'STSE-2028-%')
      .order('roll_number', { ascending: false })
      .limit(50);

    if (!error && data && data.length > 0) {
      let maxNum = 100;
      for (const row of data) {
        const match = row.roll_number?.match(/(\d+)$/);
        if (match) {
          const n = parseInt(match[1], 10);
          if (!isNaN(n) && n > maxNum) maxNum = n;
        }
      }
      return `STSE-2028-${maxNum + 1 + offset}`;
    }
    if (!error) {
      return `STSE-2028-${101 + offset}`;
    }
  } catch (e) {
    console.warn('Error fetching max roll number', e);
  }

  // Fallback unique numeric suffix from timestamp tail + random digit
  const rnd = `${String(Date.now()).slice(-4)}${Math.floor(Math.random() * 10)}`;
  return `STSE-2028-${rnd}`;
}

export async function registerForSTSE(
  formData: Omit<STSERegistration, 'id' | 'roll_number' | 'created_at' | 'status'>
): Promise<{ success: boolean; isDuplicate?: boolean; savedLocallyOnly?: boolean; registration?: STSERegistration; error?: string }> {
  try {
    const cleanPhone = formData.phone.trim();
    const cleanWhatsapp = (formData.whatsapp || cleanPhone).trim();
    const cleanName = normalizeName(formData.student_name);

    // 1. Check if same student (phone/whatsapp + same normalized name) already exists in Supabase
    const orFilters = [`phone.eq.${cleanPhone}`, `whatsapp.eq.${cleanPhone}`];
    if (cleanWhatsapp && cleanWhatsapp !== cleanPhone) {
      orFilters.push(`phone.eq.${cleanWhatsapp}`, `whatsapp.eq.${cleanWhatsapp}`);
    }

    const { data: existingFromDb } = await supabase
      .from('stse_registrations')
      .select('*')
      .or(orFilters.join(','));

    // Also check local storage cache
    const cached: STSERegistration[] = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || '[]');
    const combinedExisting = [...(existingFromDb || []), ...cached];

    const duplicate = combinedExisting.find((r) => {
      const phones = [r.phone, r.whatsapp].filter(Boolean);
      const phoneMatches = phones.includes(cleanPhone) || phones.includes(cleanWhatsapp);
      const nameMatches = normalizeName(r.student_name || '') === cleanName;
      return phoneMatches && nameMatches;
    });

    if (duplicate) {
      if (!duplicate.photo_base64 && duplicate.roll_number) {
        duplicate.photo_base64 = localStorage.getItem(`stse_photo_${duplicate.roll_number}`) || undefined;
      }
      return {
        success: false,
        isDuplicate: true,
        registration: duplicate,
        error: `छात्र "${duplicate.student_name}" एवं मोबाइल नंबर "${cleanPhone}" से पंजीकरण पहले ही हो चुका है (रोल नंबर: ${duplicate.roll_number})। दोबारा फॉर्म सबमिट नहीं किया जा सकता।`,
      };
    }

    // 2. Insert into Supabase with retry if roll_number collides (23505)
    let lastError: any = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const rollNumber = await generateNextRollNumber(attempt);
      const newRecord: STSERegistration = {
        ...formData,
        student_name: formData.student_name.trim().replace(/\s+/g, ' '),
        father_name: formData.father_name.trim().replace(/\s+/g, ' '),
        phone: cleanPhone,
        whatsapp: cleanWhatsapp,
        roll_number: rollNumber,
        status: 'registered',
        created_at: new Date().toISOString(),
      };

      const dbRecord: any = { ...newRecord };
      let { data, error } = await supabase
        .from('stse_registrations')
        .insert([dbRecord])
        .select()
        .single();

      // Handle gracefully if photo_base64 column is not yet added in DB schema
      if (error && (error.message?.includes('photo_base64') || error.details?.includes('photo_base64'))) {
        const { photo_base64, ...recordWithoutPhoto } = dbRecord;
        const retry = await supabase
          .from('stse_registrations')
          .insert([recordWithoutPhoto])
          .select()
          .single();
        if (!retry.error) {
          error = null;
          data = { ...retry.data, photo_base64 };
        } else {
          error = retry.error;
        }
      }

      if (!error) {
        const finalReg: STSERegistration = {
          ...(data || newRecord),
          photo_base64: newRecord.photo_base64 || (data as any)?.photo_base64,
        };
        if (finalReg.photo_base64 && finalReg.roll_number) {
          try {
            localStorage.setItem(`stse_photo_${finalReg.roll_number}`, finalReg.photo_base64);
          } catch {
            // Ignore quota errors
          }
        }
        return { success: true, registration: finalReg };
      }

      lastError = error;
      // Retry only on unique constraint violation for roll_number
      const isDuplicateRoll = error.code === '23505' || error.message?.includes('roll_number');
      if (!isDuplicateRoll) break;
    }

    // Do NOT silently pretend DB save succeeded — show clear error so no student registration is lost!
    console.error('Supabase insert failed for STSE registration:', lastError);
    return {
      success: false,
      error: 'सर्वर से कनेक्शन में समस्या आई और फॉर्म सेव नहीं हो पाया। कृपया थोड़ी देर बाद दोबारा कोशिश करें या +91 99731 52070 पर कॉल/WhatsApp करें।',
    };
  } catch (err: any) {
    console.error('STSE Registration Error:', err);
    return { success: false, error: err?.message || 'Registration failed' };
  }
}

// Returns ALL matches (supports siblings sharing father's mobile number)
export async function getRegistrationsByRollOrPhone(
  search: string
): Promise<STSERegistration[]> {
  const clean = search.trim();
  if (!clean) return [];

  const results: STSERegistration[] = [];
  const seenRolls = new Set<string>();

  const attachPhoto = (reg: STSERegistration): STSERegistration => {
    if (!reg.photo_base64 && reg.roll_number) {
      const cachedPhoto = localStorage.getItem(`stse_photo_${reg.roll_number}`);
      if (cachedPhoto) return { ...reg, photo_base64: cachedPhoto };
    }
    return reg;
  };

  try {
    const { data, error } = await supabase
      .from('stse_registrations')
      .select('*')
      .or(`roll_number.ilike.%${clean}%,phone.eq.${clean},whatsapp.eq.${clean}`)
      .order('created_at', { ascending: false });

    if (!error && data) {
      for (const row of data) {
        if (!seenRolls.has(row.roll_number)) {
          seenRolls.add(row.roll_number);
          results.push(attachPhoto(row));
        }
      }
    }
  } catch (err) {
    console.warn('Search in supabase failed, checking local cache', err);
  }

  // Also check local cache for legacy entries
  const cached: STSERegistration[] = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || '[]');
  for (const r of cached) {
    const matches =
      r.roll_number?.toLowerCase().includes(clean.toLowerCase()) ||
      r.phone === clean ||
      r.whatsapp === clean;
    if (matches && !seenRolls.has(r.roll_number)) {
      seenRolls.add(r.roll_number);
      results.push(attachPhoto(r));
    }
  }

  return results;
}

export async function getRegistrationByRollOrPhone(
  search: string
): Promise<STSERegistration | null> {
  const list = await getRegistrationsByRollOrPhone(search);
  return list[0] || null;
}

// Strict result lookup: requires BOTH Student Name + unique Roll Number (prevents peeking at others' results)
export async function getResultByNameAndRoll(
  studentName: string,
  rollNumber: string
): Promise<STSERegistration | null> {
  const cleanName = normalizeName(studentName);
  const cleanRoll = rollNumber.trim().toUpperCase();
  if (!cleanName || !cleanRoll) return null;

  try {
    const { data, error } = await supabase
      .from('stse_registrations')
      .select('*')
      .ilike('roll_number', cleanRoll)
      .limit(1);

    if (!error && data && data.length > 0) {
      const reg = data[0];
      const dbName = normalizeName(reg.student_name || '');
      if (dbName === cleanName) {
        if (!reg.photo_base64 && reg.roll_number) {
          const cachedPhoto = localStorage.getItem(`stse_photo_${reg.roll_number}`);
          if (cachedPhoto) reg.photo_base64 = cachedPhoto;
        }
        return reg;
      }
      return null;
    }
  } catch (err) {
    console.warn('Result lookup error:', err);
  }

  return null;
}

export async function getAllSTSERegistrations(): Promise<STSERegistration[]> {
  try {
    const { data, error } = await supabase
      .from('stse_registrations')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) {
      return data;
    }
  } catch (err) {
    console.warn('Failed to fetch from DB', err);
  }

  return JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || '[]');
}

export async function updateSTSERegistrationMarks(
  id: string,
  marks: number
): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('stse_registrations')
      .update({
        marks_obtained: marks,
        status: 'evaluated',
      })
      .eq('id', id);

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to update marks', err);
    return false;
  }
}

export async function updateSTSERegistrationScholarship(
  id: string,
  scholarshipPercentage: number | null,
  note?: string
): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('stse_registrations')
      .update({
        scholarship_percentage: scholarshipPercentage,
        prize_won: note ?? null,
      })
      .eq('id', id);

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to update scholarship', err);
    return false;
  }
}

export async function deleteSTSERegistration(id: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('stse_registrations')
      .delete()
      .eq('id', id);

    if (error) throw error;
    return true;
  } catch (err) {
    console.error('Failed to delete STSE registration', err);
    return false;
  }
}

export async function updateSTSERegistrationDetails(
  id: string,
  patch: Partial<STSERegistration>
): Promise<{ success: boolean; error?: string }> {
  try {
    const safePatch: Record<string, any> = { ...patch };
    const optionalCols = [
      'rejection_reason',
      'room_number',
      'seat_number',
      'attendance_status',
      'math_marks',
      'science_marks',
      'reasoning_marks',
      'followup_status',
    ];

    for (let attempt = 0; attempt <= optionalCols.length; attempt++) {
      const { error } = await supabase
        .from('stse_registrations')
        .update(safePatch)
        .eq('id', id);

      if (!error) return { success: true };

      const msg = `${error.message || ''} ${error.details || ''}`;
      const missingCol = optionalCols.find((col) => col in safePatch && msg.includes(col));
      if (missingCol) {
        delete safePatch[missingCol];
        continue;
      }
      throw error;
    }

    return { success: true };
  } catch (err: any) {
    console.error('Failed to update registration details', err);
    return { success: false, error: err?.message || 'Update failed' };
  }
}

export async function updateSTSESubjectMarks(
  id: string,
  mathMarks: number,
  scienceMarks: number,
  reasoningMarks: number
): Promise<boolean> {
  const total = Math.round((mathMarks + scienceMarks + reasoningMarks) * 100) / 100;
  const res = await updateSTSERegistrationDetails(id, {
    math_marks: mathMarks,
    science_marks: scienceMarks,
    reasoning_marks: reasoningMarks,
    marks_obtained: total,
    status: 'evaluated',
  });
  return res.success;
}

export async function updateSTSEAttendance(
  id: string,
  attendanceStatus: 'pending' | 'present' | 'absent'
): Promise<boolean> {
  const res = await updateSTSERegistrationDetails(id, { attendance_status: attendanceStatus });
  return res.success;
}

export async function updateSTSEFollowup(
  id: string,
  followupStatus: 'pending' | 'called' | 'interested' | 'admitted'
): Promise<boolean> {
  const res = await updateSTSERegistrationDetails(id, { followup_status: followupStatus });
  return res.success;
}

export async function autoAllocateRoomsAndSeats(
  registrations: STSERegistration[],
  roomCapacity = 30
): Promise<{ updated: number; rooms: number; error?: string }> {
  try {
    const active = registrations
      .filter((r) => r.id && r.status !== 'rejected')
      .sort((a, b) => {
        const dateCmp = (a.exam_date || '').localeCompare(b.exam_date || '');
        if (dateCmp !== 0) return dateCmp;
        const shiftCmp = (a.shift_preference || '').localeCompare(b.shift_preference || '');
        if (shiftCmp !== 0) return shiftCmp;
        const clsCmp = (a.class_target || '').localeCompare(b.class_target || '');
        if (clsCmp !== 0) return clsCmp;
        return (a.roll_number || '').localeCompare(b.roll_number || '');
      });

    if (active.length === 0) return { updated: 0, rooms: 0 };

    let roomNum = 0;
    let maxRoom = 0;
    const groupedBySlot = new Map<string, STSERegistration[]>();
    for (const r of active) {
      const slot = `${r.exam_date || 'default'}|${r.shift_preference || 'Shift 1'}`;
      const list = groupedBySlot.get(slot) || [];
      list.push(r);
      groupedBySlot.set(slot, list);
    }

    let updated = 0;
    for (const list of groupedBySlot.values()) {
      let localRoom = 1;
      let seatIdx = 1;
      for (const r of list) {
        const roomLabel = `Room ${localRoom}`;
        const seatLabel = `R${localRoom}-${String(seatIdx).padStart(2, '0')}`;
        const res = await updateSTSERegistrationDetails(r.id!, {
          room_number: roomLabel,
          seat_number: seatLabel,
        });
        if (res.success) updated++;
        if (localRoom > maxRoom) maxRoom = localRoom;
        seatIdx++;
        if (seatIdx > roomCapacity) {
          seatIdx = 1;
          localRoom++;
        }
      }
      roomNum = Math.max(roomNum, maxRoom);
    }

    return { updated, rooms: roomNum };
  } catch (err: any) {
    console.error('Room allocation failed', err);
    return { updated: 0, rooms: 0, error: err?.message || 'Room allocation failed' };
  }
}

// Fast lookup for Gate QR verification (/stse?verify=STSE-2028-101)
export async function getRegistrationForVerify(rollNumber: string): Promise<STSERegistration | null> {
  const cleanRoll = rollNumber.trim().toUpperCase();
  if (!cleanRoll) return null;
  try {
    const { data, error } = await supabase
      .from('stse_registrations')
      .select('roll_number,student_name,father_name,class_target,school_name,village_area,exam_date,shift_preference,room_number,seat_number,status,rejection_reason,photo_base64')
      .ilike('roll_number', cleanRoll)
      .limit(1);
    if (!error && data && data.length > 0) return data[0] as STSERegistration;
  } catch {
    // Fallback without new columns
    try {
      const { data, error } = await supabase
        .from('stse_registrations')
        .select('roll_number,student_name,father_name,class_target,school_name,village_area,exam_date,shift_preference,status')
        .ilike('roll_number', cleanRoll)
        .limit(1);
      if (!error && data && data.length > 0) return data[0] as STSERegistration;
    } catch {
      return null;
    }
  }
  return null;
}

export async function bulkAssignSTSESchedule(
  ids: string[],
  examDate?: string,
  shiftPreference?: string
): Promise<{ updated: number; error?: string }> {
  try {
    const patch: Partial<STSERegistration> = {};
    if (examDate && examDate.trim()) patch.exam_date = examDate.trim();
    if (shiftPreference && shiftPreference.trim()) patch.shift_preference = shiftPreference.trim();

    if (Object.keys(patch).length === 0 || ids.length === 0) {
      return { updated: 0 };
    }

    const { error } = await supabase
      .from('stse_registrations')
      .update(patch)
      .in('id', ids);

    if (error) throw error;
    return { updated: ids.length };
  } catch (err: any) {
    console.error('Bulk schedule update failed', err);
    return { updated: 0, error: err?.message || 'Bulk update failed' };
  }
}

export interface BulkMarksRow {
  roll_number: string;
  marks_obtained: number;
  scholarship_percentage?: number | null;
}

export async function bulkImportSTSEMarks(
  rows: BulkMarksRow[]
): Promise<{ updated: number; notFound: string[]; errors: string[] }> {
  let updated = 0;
  const notFound: string[] = [];
  const errors: string[] = [];

  for (const row of rows) {
    const roll = row.roll_number.trim().toUpperCase();
    if (!roll) continue;
    if (isNaN(row.marks_obtained) || row.marks_obtained < 0 || row.marks_obtained > 50) {
      errors.push(`${roll}: Invalid marks (${row.marks_obtained})`);
      continue;
    }

    const patch: Record<string, any> = {
      marks_obtained: row.marks_obtained,
      status: 'evaluated',
    };
    if (typeof row.scholarship_percentage === 'number' && !isNaN(row.scholarship_percentage)) {
      patch.scholarship_percentage = row.scholarship_percentage;
    }

    const { data: existingRows, error: fetchErr } = await supabase
      .from('stse_registrations')
      .select('id, status, attendance_status')
      .ilike('roll_number', roll)
      .limit(1);

    if (fetchErr) {
      errors.push(`${roll}: ${fetchErr.message}`);
      continue;
    }
    if (!existingRows || existingRows.length === 0) {
      notFound.push(roll);
      continue;
    }
    const existing = existingRows[0];
    if (existing.status === 'rejected') {
      errors.push(`${roll}: Rejected (skipped)`);
      continue;
    }
    if (existing.attendance_status !== 'present') {
      errors.push(`${roll}: Not marked PRESENT (skipped)`);
      continue;
    }

    const { error } = await supabase
      .from('stse_registrations')
      .update(patch)
      .eq('id', existing.id);

    if (error) {
      errors.push(`${roll}: ${error.message}`);
    } else {
      updated += 1;
    }
  }

  return { updated, notFound, errors };
}

// Compute CLASS-WISE ranks from marks_obtained (only PRESENT & non-rejected students)
export async function recalculateSTSERanks(registrations: STSERegistration[]): Promise<{ updated: number; error?: string }> {
  try {
    const groups = new Map<string, STSERegistration[]>();
    for (const r of registrations) {
      if (
        !r.id ||
        r.status === 'rejected' ||
        r.attendance_status !== 'present' ||
        typeof r.marks_obtained !== 'number'
      ) {
        continue;
      }
      const clsKey = (r.class_target || 'Class 10th').trim();
      const list = groups.get(clsKey) || [];
      list.push(r);
      groups.set(clsKey, list);
    }

    if (groups.size === 0) {
      return { updated: 0 };
    }

    let updatedCount = 0;

    for (const [clsName, list] of groups.entries()) {
      list.sort((a, b) => (b.marks_obtained ?? 0) - (a.marks_obtained ?? 0));

      let currentRank = 0;
      let prevMarks: number | null = null;

      for (let i = 0; i < list.length; i++) {
        const r = list[i];
        const marks = r.marks_obtained ?? 0;
        if (prevMarks === null || marks < prevMarks) {
          currentRank = i + 1;
          prevMarks = marks;
        }

        const prizeNote =
          currentRank <= 10
            ? `${clsName} Top 10 Merit (Rank ${currentRank}) - Up to 100% Scholarship Eligible`
            : `${clsName} Rank ${currentRank} - Participation Certificate & Scorecard`;

        const { error } = await supabase
          .from('stse_registrations')
          .update({
            rank: currentRank,
            prize_won: prizeNote,
          })
          .eq('id', r.id!);

        if (!error) updatedCount++;
      }
    }

    return { updated: updatedCount };
  } catch (err: any) {
    console.error('Failed to recalculate ranks', err);
    return { updated: 0, error: err?.message || 'Rank calculation failed' };
  }
}
