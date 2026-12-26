import { createClient } from '@supabase/supabase-js';

const ACTIVE_SUPABASE_URL = 'https://hooflmyjckscjotlxnne.supabase.co';
const ACTIVE_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imhvb2ZsbXlqY2tzY2pvdGx4bm5lIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgzMDc2OTgsImV4cCI6MjExMzg4MzY5OH0._ku4A-UqYfeADIfkvNMpAQa5LAn_0BLRsEOuY0w78Y4';
const OLD_REFS = ['cmvtmdtlcjxhiqiquzqr', 'ncjwrnibnueeeontayrt'];

let supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
let supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

const isOldOrMissing = (val?: string) =>
  !val || OLD_REFS.some((ref) => val.includes(ref));

// Always fall back to the active Supabase project if env is missing or still points to an old project
if (isOldOrMissing(supabaseUrl) || isOldOrMissing(supabaseAnonKey)) {
  supabaseUrl = ACTIVE_SUPABASE_URL;
  supabaseAnonKey = ACTIVE_SUPABASE_ANON_KEY;
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
