export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      transactions: {
        Row: {
          id: string
          user_id: string
          legacy_id: string | null
          title: string
          amount: number
          category: string
          payment_method: string
          date: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          legacy_id?: string | null
          title: string
          amount: number
          category: string
          payment_method: string
          date: string
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          legacy_id?: string | null
          title?: string
          amount?: number
          category?: string
          payment_method?: string
          date?: string
          created_at?: string
        }
        Relationships: []
      }
      user_budgets: {
        Row: {
          user_id: string
          monthly_budget: number
          category_budgets: Json
          legacy_imported_at: string | null
          updated_at: string
        }
        Insert: {
          user_id: string
          monthly_budget?: number
          category_budgets?: Json
          legacy_imported_at?: string | null
          updated_at?: string
        }
        Update: {
          user_id?: string
          monthly_budget?: number
          category_budgets?: Json
          legacy_imported_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
