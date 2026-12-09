import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim()
const supabaseKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  || import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

const isValidSupabaseUrl = (value: string | undefined): value is string => {
  if (!value) return false

  try {
    const url = new URL(value)
    return (url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.length > 0
  } catch {
    return false
  }
}

export const supabase = isValidSupabaseUrl(supabaseUrl) && supabaseKey
  ? createClient<Database>(supabaseUrl, supabaseKey)
  : null
