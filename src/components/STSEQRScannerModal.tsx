import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  X, Camera, CheckCircle2, AlertTriangle, Ban, Search,
  Volume2, VolumeX, RefreshCw, QrCode, Clock
} from 'lucide-react';
import { STSERegistration } from '../lib/admitCardPdf';
import { updateSTSEAttendance } from '../lib/stse';

interface STSEQRScannerModalProps {
  registrations: STSERegistration[];
  onClose: () => void;
  onMarkedPresent: (id: string) => void;
}

type ScanStatus = 'marked' | 'already' | 'rejected' | 'invalid';

interface ScanResult {
  status: ScanStatus;
  roll: string;
  message: string;
  student?: STSERegistration;
  time: string;
}

function extractRollNumber(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    const verify = url.searchParams.get('verify');
    if (verify) return verify.trim().toUpperCase();
  } catch {
    // Not a URL — check regex fallback
  }
  const verifyMatch = trimmed.match(/[?&]verify=([^&#]+)/i);
  if (verifyMatch) return decodeURIComponent(verifyMatch[1]).trim().toUpperCase();
  const rollMatch = trimmed.match(/STSE-\d{4}-\d+/i);
  if (rollMatch) return rollMatch[0].toUpperCase();
  return trimmed.toUpperCase();
}

function playFeedbackTone(kind: ScanStatus, enabled: boolean) {
  if (!enabled) return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const beep = (freq: number, start: number, duration: number, type: OscillatorType = 'sine') => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
      gain.gain.setValueAtTime(0.18, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + duration);
    };

    if (kind === 'marked') {
      beep(880, 0, 0.14);
      beep(1174, 0.1, 0.18);
      navigator.vibrate?.(100);
    } else if (kind === 'already') {
      beep(520, 0, 0.12);
      beep(520, 0.16, 0.12);
      navigator.vibrate?.([60, 60, 60]);
    } else {
      beep(210, 0, 0.35, 'sawtooth');
      navigator.vibrate?.([180, 80, 180]);
    }
    setTimeout(() => ctx.close().catch(() => {}), 600);
  } catch {
    // Audio playback optional
  }
}

export default function STSEQRScannerModal({
  registrations,
  onClose,
  onMarkedPresent,
}: STSEQRScannerModalProps) {
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [manualRoll, setManualRoll] = useState('');
  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState<ScanResult | null>(null);
  const [history, setHistory] = useState<ScanResult[]>([]);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const cooldownRef = useRef<Map<string, number>>(new Map());
  const regsRef = useRef(registrations);
  const soundRef = useRef(soundOn);

  useEffect(() => {
    regsRef.current = registrations;
  }, [registrations]);

  useEffect(() => {
    soundRef.current = soundOn;
  }, [soundOn]);

  const activeTotal = registrations.filter((r) => r.status !== 'rejected').length;
  const presentTotal = registrations.filter(
    (r) => r.status !== 'rejected' && r.attendance_status === 'present'
  ).length;

  const processRoll = useCallback(
    async (rawCode: string, bypassCooldown = false) => {
      const roll = extractRollNumber(rawCode);
      if (!roll) return;

      const now = Date.now();
      const lastSeen = cooldownRef.current.get(roll) || 0;
      if (!bypassCooldown && now - lastSeen < 2800) return;
      cooldownRef.current.set(roll, now);

      const time = new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      const student = regsRef.current.find(
        (r) => (r.roll_number || '').trim().toUpperCase() === roll
      );

      let result: ScanResult;

      if (!student) {
        result = {
          status: 'invalid',
          roll,
          message: 'यह Roll Number रिकॉर्ड में नहीं मिला!',
          time,
        };
      } else if (student.status === 'rejected') {
        result = {
          status: 'rejected',
          roll,
          student,
          message: student.rejection_reason || 'यह छात्र Reject/Block है — एंट्री नहीं दें!',
          time,
        };
      } else if (student.attendance_status === 'present') {
        result = {
          status: 'already',
          roll,
          student,
          message: 'इस छात्र की Attendance पहले ही PRESENT लग चुकी है!',
          time,
        };
      } else {
        setBusy(true);
        const ok = student.id ? await updateSTSEAttendance(student.id, 'present') : false;
        setBusy(false);

        if (ok && student.id) {
          onMarkedPresent(student.id);
          result = {
            status: 'marked',
            roll,
            student: { ...student, attendance_status: 'present' },
            message: 'PRESENT MARKED — Database में सेव हो गया!',
            time,
          };
        } else {
          result = {
            status: 'invalid',
            roll,
            student,
            message: 'Database सेव करने में दिक्कत आई, दोबारा स्कैन करें।',
            time,
          };
        }
      }

      playFeedbackTone(result.status, soundRef.current);
      setLastResult(result);
      setHistory((prev) => [result, ...prev].slice(0, 15));
    },
    [onMarkedPresent]
  );

  const startCamera = useCallback(async () => {
    setCameraError(null);
    setCameraReady(false);

    try {
      if (scannerRef.current) {
        try {
          if (scannerRef.current.isScanning) {
            await scannerRef.current.stop();
          }
          scannerRef.current.clear();
        } catch {
          // ignore cleanup errors
        }
      }

      const scanner = new Html5Qrcode('stse-qr-reader');
      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 10,
          qrbox: { width: 220, height: 220 },
          aspectRatio: 1,
        },
        (decodedText) => {
          processRoll(decodedText);
        },
        () => {
          // Ignore per-frame decode misses
        }
      );

      setCameraReady(true);
    } catch (err: any) {
      const msg = String(err?.message || err || '');
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
        setCameraError('Camera permission blocked hai. Browser settings mein Camera Allow karein.');
      } else {
        setCameraError('Camera start nahi ho paya. Mobile browser mein HTTPS par kholein ya neeche Roll Number daalein.');
      }
    }
  }, [processRoll]);

  useEffect(() => {
    startCamera();
    return () => {
      const scanner = scannerRef.current;
      if (scanner) {
        scanner
          .stop()
          .catch(() => {})
          .finally(() => {
            try {
              scanner.clear();
            } catch {
              // ignore
            }
          });
      }
    };
  }, [startCamera]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualRoll.trim()) return;
    processRoll(manualRoll, true);
    setManualRoll('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto">
        {/* Header */}
        <div className="bg-[#0f2a5c] text-white px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-[#f5a623]" />
            <div>
              <h3 className="text-sm sm:text-base font-extrabold leading-tight">
                Gate QR Attendance Scanner
              </h3>
              <p className="text-[11px] text-blue-100">
                Present: <strong className="text-green-300">{presentTotal}</strong> / {activeTotal} Active Students
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSoundOn((s) => !s)}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
              title={soundOn ? 'Mute Beep' : 'Unmute Beep'}
            >
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-white/10 hover:bg-red-500 transition-colors"
              title="Close Scanner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-3 sm:p-4 space-y-3 max-h-[85vh] overflow-y-auto">
          {/* Camera Viewfinder */}
          <div className="relative bg-slate-950 rounded-xl overflow-hidden border-2 border-[#0f2a5c] min-h-[240px] flex items-center justify-center">
            <div id="stse-qr-reader" className="w-full" />

            {!cameraReady && !cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white text-xs gap-2 bg-slate-900/90">
                <Camera className="w-8 h-8 text-[#f5a623] animate-pulse" />
                <span>Camera chalu ho raha hai...</span>
              </div>
            )}

            {cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-5 bg-slate-900 text-white gap-3">
                <AlertTriangle className="w-9 h-9 text-amber-400" />
                <p className="text-xs text-slate-200 max-w-xs">{cameraError}</p>
                <button
                  type="button"
                  onClick={startCamera}
                  className="px-4 py-2 bg-[#f5a623] text-[#0f2a5c] font-bold rounded-lg text-xs flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry Camera
                </button>
              </div>
            )}

            {busy && (
              <div className="absolute top-2 right-2 bg-[#0f2a5c] text-white text-[10px] font-bold px-2.5 py-1 rounded-full">
                Saving...
              </div>
            )}
          </div>

          {/* Instant Result Banner */}
          {lastResult && (
            <div
              className={`rounded-xl p-3 border-2 transition-all ${
                lastResult.status === 'marked'
                  ? 'bg-green-50 border-green-500'
                  : lastResult.status === 'already'
                  ? 'bg-amber-50 border-amber-500'
                  : 'bg-red-50 border-red-500'
              }`}
            >
              <div className="flex items-start gap-3">
                {lastResult.student?.photo_base64 ? (
                  <img
                    src={lastResult.student.photo_base64}
                    alt={lastResult.student.student_name}
                    className="w-14 h-16 object-cover rounded-lg border border-slate-300 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 bg-white border">
                    {lastResult.status === 'marked' ? (
                      <CheckCircle2 className="w-7 h-7 text-green-600" />
                    ) : lastResult.status === 'already' ? (
                      <AlertTriangle className="w-7 h-7 text-amber-600" />
                    ) : (
                      <Ban className="w-7 h-7 text-red-600" />
                    )}
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div
                    className={`text-xs font-black uppercase tracking-wide ${
                      lastResult.status === 'marked'
                        ? 'text-green-800'
                        : lastResult.status === 'already'
                        ? 'text-amber-800'
                        : 'text-red-800'
                    }`}
                  >
                    {lastResult.status === 'marked'
                      ? 'PRESENT MARKED'
                      : lastResult.status === 'already'
                      ? 'ALREADY PRESENT'
                      : lastResult.status === 'rejected'
                      ? 'BLOCKED / REJECTED'
                      : 'INVALID QR'}
                  </div>

                  {lastResult.student ? (
                    <>
                      <div className="text-sm font-extrabold text-[#0f2a5c] truncate">
                        {lastResult.student.student_name}
                      </div>
                      <div className="text-[11px] text-slate-700 leading-snug">
                        <strong>{lastResult.roll}</strong> • {(lastResult.student.class_target || '').split(' (')[0]}
                        {lastResult.student.room_number
                          ? ` • ${lastResult.student.room_number} (${lastResult.student.seat_number || '-'})`
                          : ''}
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Father: {lastResult.student.father_name}
                      </div>
                    </>
                  ) : (
                    <div className="text-xs font-bold text-slate-800">{lastResult.roll}</div>
                  )}

                  <div className="text-[11px] font-semibold mt-1 text-slate-700">
                    {lastResult.message}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Manual Fallback Input */}
          <form onSubmit={handleManualSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={manualRoll}
                onChange={(e) => setManualRoll(e.target.value)}
                placeholder="QR kharab ho to Roll No. daalein (e.g. STSE-2028-101)"
                className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-xs focus:ring-2 focus:ring-[#0f2a5c] outline-none"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-[#0f2a5c] hover:bg-[#1a3a7a] text-white rounded-xl text-xs font-bold shrink-0"
            >
              Present
            </button>
          </form>

          {/* Recent Scans Log */}
          {history.length > 0 && (
            <div className="border-t border-slate-200 pt-2.5">
              <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1 mb-1.5">
                <Clock className="w-3 h-3" /> Recent Scans ({history.length})
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1">
                {history.map((item, idx) => (
                  <div
                    key={`${item.roll}-${idx}`}
                    className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                  >
                    <div className="truncate pr-2">
                      <span className="font-bold text-[#0f2a5c]">{item.roll}</span>
                      {item.student && (
                        <span className="text-slate-600"> — {item.student.student_name}</span>
                      )}
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded font-bold text-[10px] shrink-0 ${
                        item.status === 'marked'
                          ? 'bg-green-100 text-green-800'
                          : item.status === 'already'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {item.status === 'marked'
                        ? 'PRESENT'
                        : item.status === 'already'
                        ? 'ALREADY'
                        : 'ERROR'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

