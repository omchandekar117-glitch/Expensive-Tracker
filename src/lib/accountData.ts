import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

export type ExpenseCategory = 'Food' | 'Transport' | 'Bills' | 'Shopping' | 'Entertainment' | 'Health' | 'Other'
export type ExpensePaymentMethod = 'Cash' | 'UPI' | 'Card'
export type Expense = {
  id: string
  title: string
  amount: number
  category: ExpenseCategory
  paymentMethod: ExpensePaymentMethod
  date: string
}
export type CategoryBudgets = Record<ExpenseCategory, number>
export type AccountData = {
  transactions: Expense[]
  budget: number
  categoryBudgets: CategoryBudgets
}

const categories: ExpenseCategory[] = ['Food', 'Transport', 'Bills', 'Shopping', 'Entertainment', 'Health', 'Other']
const defaultCategoryBudgets: CategoryBudgets = {
  Food: 15000,
  Transport: 6000,
  Bills: 18000,
  Shopping: 9000,
  Entertainment: 5000,
  Health: 7000,
  Other: 5000,
}
const paymentMethods: ExpensePaymentMethod[] = ['Cash', 'UPI', 'Card']
const TRANSACTIONS_KEY = 'aetherspend-transactions-v1'
const BUDGET_KEY = 'aetherspend-budget-v1'
const CATEGORY_BUDGETS_KEY = 'expensive-tracker-category-budgets'

function isCategory(value: unknown): value is ExpenseCategory {
  return typeof value === 'string' && categories.includes(value as ExpenseCategory)
}

function isPaymentMethod(value: unknown): value is ExpensePaymentMethod {
  return typeof value === 'string' && paymentMethods.includes(value as ExpensePaymentMethod)
}

function readLegacyTransactions(): Array<Omit<Expense, 'id'> & { legacyId: string }> {
  const saved = localStorage.getItem(TRANSACTIONS_KEY)
  if (!saved) return []
  const parsed: unknown = JSON.parse(saved)
  if (!Array.isArray(parsed)) throw new Error('Saved browser transactions have an unsupported format.')

  return parsed.map((item, index) => {
    if (!item || typeof item !== 'object') throw new Error(`Saved browser transaction ${index + 1} is invalid.`)
    const row = item as Record<string, unknown>
    if (typeof row.id !== 'string' || typeof row.title !== 'string' || !row.title.trim() ||
      typeof row.amount !== 'number' || !Number.isFinite(row.amount) || row.amount <= 0 ||
      !isCategory(row.category) || !isPaymentMethod(row.paymentMethod) ||
      typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) {
      throw new Error(`Saved browser transaction ${index + 1} is invalid.`)
    }
    return {
      legacyId: row.id,
      title: row.title.trim(),
      amount: row.amount,
      category: row.category,
      paymentMethod: row.paymentMethod,
      date: row.date,
    }
  })
}

function readLegacyBudget(): number {
  const saved = localStorage.getItem(BUDGET_KEY)
  if (!saved) return 60000
  const amount = Number(saved)
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Saved browser budget is invalid.')
  return amount
}

function readLegacyCategoryBudgets(): CategoryBudgets {
  const result = { ...defaultCategoryBudgets }
  const saved = localStorage.getItem(CATEGORY_BUDGETS_KEY)
  if (!saved) return result
  const parsed: unknown = JSON.parse(saved)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Saved browser category budgets have an unsupported format.')
  }
  categories.forEach((category) => {
    const amount = (parsed as Record<string, unknown>)[category]
    if (amount === undefined) return
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
      throw new Error(`Saved browser ${category} budget is invalid.`)
    }
    result[category] = amount
  })
  return result
}

function budgetsFromJson(value: unknown, fallback: CategoryBudgets): CategoryBudgets {
  const result = { ...fallback }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result
  categories.forEach((category) => {
    const amount = (value as Record<string, unknown>)[category]
    if (typeof amount === 'number' && Number.isFinite(amount) && amount > 0) result[category] = amount
  })
  return result
}

export async function loadAccountData(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<AccountData> {
  const [transactionsResult, budgetResult] = await Promise.all([
    client.from('transactions').select('*').eq('user_id', userId).order('date', { ascending: false }),
    client.from('user_budgets').select('*').eq('user_id', userId).maybeSingle(),
  ])
  if (transactionsResult.error) throw transactionsResult.error
  if (budgetResult.error) throw budgetResult.error

  let rows = transactionsResult.data
  let budgetRow = budgetResult.data
  if (!budgetRow?.legacy_imported_at) {
    const legacyTransactions = readLegacyTransactions()
    const monthlyBudget = budgetRow?.monthly_budget ?? readLegacyBudget()
    const legacyBudget = budgetRow
      ? budgetsFromJson(budgetRow.category_budgets, { ...defaultCategoryBudgets })
      : readLegacyCategoryBudgets()
    const transactionsToImport = legacyTransactions.map((transaction) => ({
      id: crypto.randomUUID(),
      user_id: userId,
      legacy_id: transaction.legacyId,
      title: transaction.title,
      amount: transaction.amount,
      category: transaction.category,
      payment_method: transaction.paymentMethod,
      date: transaction.date,
    }))

    if (transactionsToImport.length) {
      const { error } = await client.from('transactions').upsert(transactionsToImport, {
        onConflict: 'user_id,legacy_id',
        ignoreDuplicates: true,
      })
      if (error) throw error
      const refreshed = await client.from('transactions').select('*')
        .eq('user_id', userId).order('date', { ascending: false })
      if (refreshed.error) throw refreshed.error
      rows = refreshed.data
    }

    const { error } = await client.from('user_budgets').upsert({
      user_id: userId,
      monthly_budget: monthlyBudget,
      category_budgets: legacyBudget,
      legacy_imported_at: new Date().toISOString(),
    })
    if (error) throw error
    budgetRow = {
      user_id: userId,
      monthly_budget: monthlyBudget,
      category_budgets: legacyBudget,
      legacy_imported_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
  }

  return {
    transactions: rows.map((row) => ({
      id: row.id,
      title: row.title,
      amount: Number(row.amount),
      category: row.category as ExpenseCategory,
      paymentMethod: row.payment_method as ExpensePaymentMethod,
      date: row.date,
    })),
    budget: Number(budgetRow?.monthly_budget ?? 60000),
    categoryBudgets: budgetsFromJson(budgetRow?.category_budgets, { ...defaultCategoryBudgets }),
  }
}
