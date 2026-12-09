import {
  collection, deleteDoc, doc, getDoc, getDocs, orderBy, query, setDoc, writeBatch,
} from 'firebase/firestore'
import type { Firestore } from 'firebase/firestore'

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
    if (typeof row.id !== 'string' || !row.id || typeof row.title !== 'string' || !row.title.trim() ||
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

export function loadLocalAccountData(): AccountData {
  return {
    transactions: readLegacyTransactions().map(({ legacyId, ...transaction }) => ({
      ...transaction,
      id: legacyId,
    })),
    budget: readLegacyBudget(),
    categoryBudgets: readLegacyCategoryBudgets(),
  }
}

export function saveLocalAccountData(data: AccountData) {
  localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(data.transactions))
  localStorage.setItem(BUDGET_KEY, String(data.budget))
  localStorage.setItem(CATEGORY_BUDGETS_KEY, JSON.stringify(data.categoryBudgets))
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

function expenseFromDocument(id: string, value: unknown): Expense {
  if (!value || typeof value !== 'object') throw new Error(`Saved transaction ${id} is invalid.`)
  const row = value as Record<string, unknown>
  if (typeof row.title !== 'string' || !row.title.trim() ||
    typeof row.amount !== 'number' || !Number.isFinite(row.amount) || row.amount <= 0 ||
    !isCategory(row.category) || !isPaymentMethod(row.paymentMethod) ||
    typeof row.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) {
    throw new Error(`Saved transaction ${id} is invalid.`)
  }
  return {
    id,
    title: row.title,
    amount: row.amount,
    category: row.category,
    paymentMethod: row.paymentMethod,
    date: row.date,
  }
}

function budgetFromDocument(value: unknown, fallback: number): number {
  if (value === undefined) return fallback
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    throw new Error('Saved monthly budget is invalid.')
  }
  return value
}

function transactionCollection(db: Firestore, userId: string) {
  return collection(db, 'users', userId, 'transactions')
}

function budgetDocument(db: Firestore, userId: string) {
  return doc(db, 'users', userId, 'settings', 'budget')
}

export async function loadAccountData(db: Firestore, userId: string): Promise<AccountData> {
  const [transactionsSnapshot, budgetSnapshot] = await Promise.all([
    getDocs(query(transactionCollection(db, userId), orderBy('date', 'desc'))),
    getDoc(budgetDocument(db, userId)),
  ])
  let transactions = transactionsSnapshot.docs.map((snapshot) =>
    expenseFromDocument(snapshot.id, snapshot.data()))
  let budgetData: Record<string, unknown> | null = budgetSnapshot.exists()
    ? budgetSnapshot.data()
    : null

  if (!budgetData?.legacyImportedAt) {
    const legacyTransactions = readLegacyTransactions()
    const monthlyBudget = budgetFromDocument(
      budgetData?.monthlyBudget,
      budgetData?.monthlyBudget == null ? readLegacyBudget() : 60000,
    )
    const categoryBudgets = budgetData
      ? budgetsFromJson(budgetData.categoryBudgets, { ...defaultCategoryBudgets })
      : readLegacyCategoryBudgets()

    for (let start = 0; start < legacyTransactions.length; start += 450) {
      const batch = writeBatch(db)
      legacyTransactions.slice(start, start + 450).forEach((transaction) => {
        const id = `legacy_${encodeURIComponent(transaction.legacyId)}`
        batch.set(doc(transactionCollection(db, userId), id), {
          title: transaction.title,
          amount: transaction.amount,
          category: transaction.category,
          paymentMethod: transaction.paymentMethod,
          date: transaction.date,
        })
      })
      await batch.commit()
    }

    const importedAt = new Date().toISOString()
    await setDoc(budgetDocument(db, userId), {
      monthlyBudget,
      categoryBudgets,
      legacyImportedAt: importedAt,
      updatedAt: importedAt,
    })
    const transactionsById = new Map(transactions.map((transaction) => [transaction.id, transaction]))
    legacyTransactions.forEach((transaction) => {
      const imported = {
        id: `legacy_${encodeURIComponent(transaction.legacyId)}`,
        title: transaction.title,
        amount: transaction.amount,
        category: transaction.category,
        paymentMethod: transaction.paymentMethod,
        date: transaction.date,
      }
      transactionsById.set(imported.id, imported)
    })
    transactions = [...transactionsById.values()].sort((a, b) => b.date.localeCompare(a.date))
    budgetData = { monthlyBudget, categoryBudgets, legacyImportedAt: importedAt }
  }

  return {
    transactions,
    budget: budgetFromDocument(budgetData?.monthlyBudget, 60000),
    categoryBudgets: budgetsFromJson(budgetData?.categoryBudgets, { ...defaultCategoryBudgets }),
  }
}

export async function saveAccountTransaction(db: Firestore, userId: string, transaction: Expense) {
  const { id, ...data } = transaction
  await setDoc(doc(transactionCollection(db, userId), id), data)
}

export async function deleteAccountTransaction(db: Firestore, userId: string, transactionId: string) {
  await deleteDoc(doc(transactionCollection(db, userId), transactionId))
}

export async function saveAccountBudget(
  db: Firestore,
  userId: string,
  monthlyBudget: number,
  categoryBudgets: CategoryBudgets,
) {
  const updatedAt = new Date().toISOString()
  await setDoc(budgetDocument(db, userId), {
    monthlyBudget,
    categoryBudgets,
    legacyImportedAt: updatedAt,
    updatedAt,
  }, { merge: true })
}
