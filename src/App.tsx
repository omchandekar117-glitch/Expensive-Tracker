import { useEffect, useMemo, useState } from 'react'
import type { FormEvent, PointerEvent } from 'react'
import {
  ArrowDownLeft, ArrowRight, ArrowUpRight, BarChart3, Bell, CalendarDays,
  Check, ChevronDown, CircleHelp, Coffee, CreditCard, Download, Ellipsis,
  FileText, Film, Home, LayoutDashboard, Lightbulb, Maximize2, Menu, Moon, Plus,
  Search, Settings2, ShoppingBag, Sparkles, Sun, Tag, Trash2, TrendingDown,
  Wallet, X, Zap,
} from 'lucide-react'
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts'
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth'
import type { User } from 'firebase/auth'
import { auth, getDatabase } from './lib/firebase'

type PaymentMethod = 'Cash' | 'UPI' | 'Card'
type Category = 'Food' | 'Transport' | 'Bills' | 'Shopping' | 'Entertainment' | 'Health' | 'Other'
type Transaction = {
  id: string
  title: string
  amount: number
  category: Category
  paymentMethod: PaymentMethod
  date: string
}
type CategoryInfo = { color: string; icon: typeof Coffee; budget: number }
type Account = { id: string; name: string; email: string }

const BUDGET_KEY = 'aetherspend-budget-v1'
const THEME_KEY = 'aetherspend-theme-v1'
const categoryInfo: Record<Category, CategoryInfo> = {
  Food: { color: '#b59bff', icon: Coffee, budget: 15000 },
  Transport: { color: '#61d8c6', icon: Zap, budget: 6000 },
  Bills: { color: '#ffa879', icon: Home, budget: 18000 },
  Shopping: { color: '#ff8dab', icon: ShoppingBag, budget: 9000 },
  Entertainment: { color: '#82aaff', icon: Film, budget: 5000 },
  Health: { color: '#85d6a6', icon: Sparkles, budget: 7000 },
  Other: { color: '#aeb8cc', icon: Ellipsis, budget: 5000 },
}
const categories = Object.keys(categoryInfo) as Category[]
const methods: PaymentMethod[] = ['Cash', 'UPI', 'Card']
const inr = (amount: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 2,
}).format(amount)
const isoDate = (date: Date) => {
  const adjusted = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return adjusted.toISOString().slice(0, 10)
}
function createDefaultCategoryBudgets(): Record<Category, number> {
  const budgets = {} as Record<Category, number>
  categories.forEach((category) => { budgets[category] = categoryInfo[category].budget })
  return budgets
}
const prettyDate = (value: string) => new Intl.DateTimeFormat('en-IN', {
  day: 'numeric', month: 'short',
}).format(new Date(`${value}T12:00:00`))

function createDemoTransactions(): Transaction[] {
  const dateInCurrentMonth = (daysAgo: number) => {
    const date = new Date()
    date.setDate(Math.max(1, date.getDate() - daysAgo))
    return isoDate(date)
  }
  return [
    { id: 'demo-coffee', title: 'Coffee and breakfast', amount: 380, category: 'Food', paymentMethod: 'UPI', date: dateInCurrentMonth(0) },
    { id: 'demo-groceries', title: 'Weekly groceries', amount: 2450, category: 'Food', paymentMethod: 'UPI', date: dateInCurrentMonth(1) },
    { id: 'demo-metro', title: 'Metro card top-up', amount: 420, category: 'Transport', paymentMethod: 'Card', date: dateInCurrentMonth(2) },
    { id: 'demo-electricity', title: 'Electricity bill', amount: 1850, category: 'Bills', paymentMethod: 'UPI', date: dateInCurrentMonth(3) },
    { id: 'demo-pharmacy', title: 'Pharmacy', amount: 690, category: 'Health', paymentMethod: 'UPI', date: dateInCurrentMonth(4) },
    { id: 'demo-dinner', title: 'Dinner with friends', amount: 1680, category: 'Food', paymentMethod: 'Card', date: dateInCurrentMonth(5) },
    { id: 'demo-taxi', title: 'Taxi home', amount: 510, category: 'Transport', paymentMethod: 'UPI', date: dateInCurrentMonth(6) },
    { id: 'demo-supplies', title: 'Household supplies', amount: 2120, category: 'Shopping', paymentMethod: 'Card', date: dateInCurrentMonth(8) },
    { id: 'demo-streaming', title: 'Streaming subscription', amount: 299, category: 'Entertainment', paymentMethod: 'Card', date: dateInCurrentMonth(10) },
    { id: 'demo-fuel', title: 'Fuel', amount: 1800, category: 'Transport', paymentMethod: 'Card', date: dateInCurrentMonth(12) },
    { id: 'demo-internet', title: 'Internet bill', amount: 999, category: 'Bills', paymentMethod: 'UPI', date: dateInCurrentMonth(16) },
    { id: 'demo-movie', title: 'Movie tickets', amount: 900, category: 'Entertainment', paymentMethod: 'UPI', date: dateInCurrentMonth(21) },
  ]
}

function accountFromUser(user: User | null): Account | null {
  if (!user) return null
  const email = user.email ?? ''
  const fallbackName = email.split('@')[0].replace(/[._-]+/g, ' ')
  const name = user.displayName?.trim()
    ? user.displayName.trim()
    : fallbackName.replace(/\b\w/g, (letter) => letter.toUpperCase()) || 'Guest'
  return { id: user.uid, name, email: email || 'Anonymous Firebase account' }
}

function touchFeedback(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== 'touch' || !(event.target instanceof Element)) return
  if (!event.target.closest('button:not(:disabled), a, [role="button"], select')) return
  if (typeof navigator.vibrate === 'function') navigator.vibrate(10)
}

function categoryForText(text: string): Category {
  const value = text.toLowerCase()
  if (/uber|ola|cab|auto|taxi|metro|bus|train|fuel|petrol|parking/.test(value)) return 'Transport'
  if (/bill|electric|water|rent|internet|wifi|jio|airtel|recharge|gas/.test(value)) return 'Bills'
  if (/movie|cinema|netflix|spotify|concert|game|theatre|theater|show/.test(value)) return 'Entertainment'
  if (/shop|shoes|clothes|dress|amazon|flipkart|gift|book/.test(value)) return 'Shopping'
  if (/doctor|medicine|pharmacy|health|gym|hospital/.test(value)) return 'Health'
  if (/food|lunch|dinner|breakfast|coffee|cafe|restaurant|grocery|groceries|snack|pizza|swiggy|zomato/.test(value)) return 'Food'
  return 'Other'
}

function parseQuickAdd(raw: string): Omit<Transaction, 'id' | 'date'> | null {
  const amountMatch = raw.match(/(?:₹\s*)?(\d[\d,]*(?:\.\d{1,2})?)/)
  if (!amountMatch) return null
  const amount = Number(amountMatch[1].replace(/,/g, ''))
  if (!Number.isFinite(amount) || amount <= 0) return null
  const methodMatch = raw.match(/\b(cash|upi|card|credit card|debit card)\b/i)
  const paymentText = methodMatch?.[1].toLowerCase() ?? ''
  const paymentMethod: PaymentMethod = paymentText === 'cash'
    ? 'Cash'
    : paymentText.includes('card') ? 'Card' : 'UPI'
  const title = raw
    .replace(/₹?\s*\d[\d,]*(?:\.\d{1,2})?/, '')
    .replace(/\b(spent|paid|expense|for|on|at|via|using|with|by)\b/gi, ' ')
    .replace(/\b(cash|upi|card|credit|debit)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return {
    amount,
    title: title ? title[0].toUpperCase() + title.slice(1) : 'Quick expense',
    category: categoryForText(raw),
    paymentMethod,
  }
}

function CustomTooltip({ active, payload, label }: {
  active?: boolean
  payload?: Array<{ value: number; name: string; color: string }>
  label?: string
}) {
  if (!active || !payload?.length) return null
  return <div className="chart-tooltip"><p className="mb-2 text-xs text-[var(--muted)]">{label}</p>{payload.map((item) =>
    <p key={item.name} className="mb-1 text-sm font-medium" style={{ color: item.color }}>{item.name}: {inr(item.value)}</p>)}</div>
}

function App() {
  const demoMode = new URLSearchParams(window.location.search).get('demo') === '1'
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [account, setAccount] = useState<Account | null>(null)
  const [localMode, setLocalMode] = useState(!auth || demoMode)
  const [authReady, setAuthReady] = useState(false)
  const [authError, setAuthError] = useState('')
  const [accountDataReady, setAccountDataReady] = useState(false)
  const [accountDataError, setAccountDataError] = useState('')
  const [accountDataReload, setAccountDataReload] = useState(0)
  const [budget, setBudget] = useState<number>(() => {
    try { return Number(localStorage.getItem(BUDGET_KEY)) || 60000 } catch { return 60000 }
  })
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try { return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' }
  })
  const [quickText, setQuickText] = useState('')
  const [quickError, setQuickError] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [budgetModalOpen, setBudgetModalOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('All categories')
  const [methodFilter, setMethodFilter] = useState('All methods')
  const [toast, setToast] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [hasUnreadNotifications, setHasUnreadNotifications] = useState(true)
  const [graphDetail, setGraphDetail] = useState<'category' | 'weekly' | null>(null)
  const [editingCategory, setEditingCategory] = useState<Category | null>(null)
  const [categoryBudgetLimits, setCategoryBudgetLimits] = useState<Record<Category, number>>(() => {
    const defaults = {} as Record<Category, number>
    categories.forEach((category) => { defaults[category] = categoryInfo[category].budget })
    try {
      const saved: unknown = JSON.parse(localStorage.getItem('expensive-tracker-category-budgets') ?? 'null')
      if (saved && typeof saved === 'object') {
        categories.forEach((category) => {
          const value = (saved as Record<string, unknown>)[category]
          if (typeof value === 'number' && Number.isFinite(value) && value > 0) defaults[category] = value
        })
      }
    } catch (error) {
      console.error('Could not read category budgets.', error)
    }
    return defaults
  })

  useEffect(() => {
    if (demoMode) {
      setLocalMode(true)
      setAuthReady(true)
      return
    }

    const firebaseAuth = auth
    if (!firebaseAuth) {
      setLocalMode(true)
      setAuthReady(true)
      return
    }

    let active = true
    let signingIn = false
    const unsubscribe = onAuthStateChanged(firebaseAuth, (user) => {
      if (!active) return
      setAccount(accountFromUser(user))
      setAccountMenuOpen(false)
      if (user) {
        setLocalMode(false)
        setAuthError('')
        setAuthReady(true)
        return
      }

      setAuthReady(false)
      if (signingIn) return
      signingIn = true
      signInAnonymously(firebaseAuth).catch((error: unknown) => {
        if (!active) return
        console.error('Could not start an anonymous Firebase session.', error)
        setAuthError(error instanceof Error ? error.message : 'Anonymous sign-in failed.')
        setLocalMode(true)
        setAuthReady(true)
      })
    }, (error) => {
      if (!active) return
      console.error('Could not restore your anonymous Firebase session.', error)
      setAuthError(error.message)
      setAccount(null)
      setLocalMode(true)
      setAuthReady(true)
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [demoMode])
  useEffect(() => {
    if (demoMode) {
      setAccountDataReady(false)
      setAccountDataError('')
      setTransactions(createDemoTransactions())
      setBudget(60000)
      setCategoryBudgetLimits(createDefaultCategoryBudgets())
      setAccountDataReady(true)
      return
    }

    if (localMode) {
      setAccountDataReady(false)
      setAccountDataError('')
      import('./lib/accountData').then(({ loadLocalAccountData }) => loadLocalAccountData())
        .then((data) => {
          setTransactions(data.transactions)
          setBudget(data.budget)
          setCategoryBudgetLimits(data.categoryBudgets)
          setAccountDataReady(true)
        }).catch((error: unknown) => {
          console.error('Could not load browser-saved data.', error)
          setAccountDataError(error instanceof Error ? error.message : 'Could not load saved data.')
          setAccountDataReady(true)
        })
      return
    }
    if (!account) {
      setAccountDataReady(false)
      return
    }

    let active = true
    setAccountDataReady(false)
    setAccountDataError('')
    getDatabase().then(async (database) => {
      if (!database) throw new Error('Firebase is not configured.')
      const { loadAccountData } = await import('./lib/accountData')
      return loadAccountData(database, account.id)
    }).then((data) => {
      if (!active) return
      setTransactions(data.transactions)
      setBudget(data.budget)
      setCategoryBudgetLimits(data.categoryBudgets)
      setAccountDataReady(true)
    }).catch((error: unknown) => {
      if (!active) return
      console.error('Could not load account data.', error)
      setAccountDataError(error instanceof Error ? error.message : 'Could not load your data.')
      setAccountDataReady(true)
    })
    return () => { active = false }
  }, [account?.id, accountDataReload, demoMode, localMode])

  const currentMonthTransactions = useMemo(() => {
    const now = new Date()
    return transactions.filter((item) => {
      const date = new Date(`${item.date}T12:00:00`)
      return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear()
    }).sort((a, b) => b.date.localeCompare(a.date))
  }, [transactions])
  const totalSpent = currentMonthTransactions.reduce((sum, item) => sum + item.amount, 0)
  const remaining = budget - totalSpent
  const now = new Date()
  const remainingDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1
  const dailyAllowance = Math.max(remaining, 0) / remainingDays
  const budgetUsedPercent = budget > 0 ? Math.round(totalSpent / budget * 100) : 0
  const currentMonthLabel = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(now)
  const displayAccount = demoMode
    ? { name: 'Demo workspace', email: 'Sample data · resets on refresh' }
    : account ?? { name: 'Local workspace', email: 'Saved in this browser' }

  const categoryData = useMemo(() => categories.map((category) => ({
    name: category,
    value: currentMonthTransactions.filter((item) => item.category === category).reduce((sum, item) => sum + item.amount, 0),
    color: categoryInfo[category].color,
  })).filter((item) => item.value > 0), [currentMonthTransactions])
  const topCategory = useMemo(() =>
    [...categoryData].sort((a, b) => b.value - a.value)[0],
  [categoryData])
  const weekData = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date()
    date.setDate(date.getDate() - (6 - index))
    const key = isoDate(date)
    const value = transactions.filter((item) => item.date === key).reduce((sum, item) => sum + item.amount, 0)
    return { day: new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(date), spent: value }
  }), [transactions])
  const categoryBudgets = categories.filter((category) => category !== 'Other').map((category) => ({
    category,
    spent: currentMonthTransactions.filter((item) => item.category === category).reduce((sum, item) => sum + item.amount, 0),
    limit: categoryBudgetLimits[category],
    color: categoryInfo[category].color,
  }))
  const filteredTransactions = [...transactions].sort((a, b) => b.date.localeCompare(a.date)).filter((item) => {
    const matchesSearch = `${item.title} ${item.category} ${item.paymentMethod}`.toLowerCase().includes(search.toLowerCase())
    return matchesSearch &&
      (categoryFilter === 'All categories' || item.category === categoryFilter) &&
      (methodFilter === 'All methods' || item.paymentMethod === methodFilter)
  }).sort((a, b) => b.date.localeCompare(a.date))

  const notify = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 2800)
  }
  const addTransaction = async (values: Omit<Transaction, 'id'>) => {
    const transaction = { ...values, id: crypto.randomUUID() }
    if (demoMode) {
      setTransactions((current) => [transaction, ...current])
      setModalOpen(false)
      setQuickText('')
      setQuickError('')
      notify('Added to the demo. This change is not saved.')
      return
    }
    if (localMode) {
      const next = [transaction, ...transactions]
      try {
        const { saveLocalAccountData } = await import('./lib/accountData')
        saveLocalAccountData({ transactions: next, budget, categoryBudgets: categoryBudgetLimits })
      } catch (error) {
        console.error('Could not save expense in this browser.', error)
        notify(`Couldn’t save this expense: ${error instanceof Error ? error.message : 'Please try again.'}`)
        return
      }
      setTransactions(next)
      setModalOpen(false)
      setQuickText('')
      setQuickError('')
      notify('Expense saved in this browser.')
      return
    }
    if (!account) return
    try {
      const database = await getDatabase()
      if (!database) throw new Error('Firebase is not configured.')
      const { saveAccountTransaction } = await import('./lib/accountData')
      await saveAccountTransaction(database, account.id, transaction)
    } catch (error) {
      console.error('Could not save transaction.', error)
      notify(`Couldn’t save this expense: ${error instanceof Error ? error.message : 'Please try again.'}`)
      return
    }
    setTransactions((current) => [transaction, ...current])
    setModalOpen(false)
    setQuickText('')
    setQuickError('')
    notify('Expense added. You’ve got this.')
  }
  const submitQuickAdd = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const parsed = parseQuickAdd(quickText)
    if (!parsed) {
      setQuickError('Try something like “Spent 150 on Uber Auto via Cash”.')
      return
    }
    addTransaction({ ...parsed, date: isoDate(new Date()) })
  }
  const fillQuickAddExample = () => {
    setQuickText('Spent ₹150 on Uber Auto via UPI')
    setQuickError('')
    document.getElementById('quick-add')?.focus()
  }
  const deleteTransaction = async (id: string) => {
    if (demoMode) {
      setTransactions((current) => current.filter((item) => item.id !== id))
      notify('Removed from the demo. This change is not saved.')
      return
    }
    if (localMode) {
      const next = transactions.filter((item) => item.id !== id)
      try {
        const { saveLocalAccountData } = await import('./lib/accountData')
        saveLocalAccountData({ transactions: next, budget, categoryBudgets: categoryBudgetLimits })
      } catch (error) {
        console.error('Could not remove expense from this browser.', error)
        notify(`Couldn’t remove this expense: ${error instanceof Error ? error.message : 'Please try again.'}`)
        return
      }
      setTransactions(next)
      notify('Expense removed.')
      return
    }
    if (!account) return
    try {
      const database = await getDatabase()
      if (!database) throw new Error('Firebase is not configured.')
      const { deleteAccountTransaction } = await import('./lib/accountData')
      await deleteAccountTransaction(database, account.id, id)
    } catch (error) {
      console.error('Could not delete transaction.', error)
      notify(`Couldn’t remove this expense: ${error instanceof Error ? error.message : 'Please try again.'}`)
      return
    }
    setTransactions((current) => current.filter((item) => item.id !== id))
    notify('Expense removed.')
  }
  const downloadCsv = () => {
    const rows = [
      ['Date', 'Description', 'Category', 'Payment method', 'Amount (INR)'],
      ...filteredTransactions.map((item) => [item.date, item.title, item.category, item.paymentMethod, String(item.amount)]),
    ]
    const csv = rows.map((row) => row.map((field) => `"${field.replace(/"/g, '""')}"`).join(',')).join('\r\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    link.download = `aetherspend-${isoDate(new Date()).slice(0, 7)}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
    notify('Your CSV is ready.')
  }
  const changeBudget = async (value: number) => {
    if (!Number.isFinite(value) || value <= 0) return
    if (demoMode) {
      setBudget(value)
      setBudgetModalOpen(false)
      notify('Demo budget updated. This change is not saved.')
      return
    }
    if (localMode) {
      try {
        const { saveLocalAccountData } = await import('./lib/accountData')
        saveLocalAccountData({ transactions, budget: value, categoryBudgets: categoryBudgetLimits })
      } catch (error) {
        console.error('Could not save monthly budget in this browser.', error)
        notify(`Couldn’t save your monthly budget: ${error instanceof Error ? error.message : 'Please try again.'}`)
        return
      }
      setBudget(value)
      setBudgetModalOpen(false)
      notify('Monthly budget updated.')
      return
    }
    if (!account) return
    try {
      const database = await getDatabase()
      if (!database) throw new Error('Firebase is not configured.')
      const { saveAccountBudget } = await import('./lib/accountData')
      await saveAccountBudget(database, account.id, value, categoryBudgetLimits)
    } catch (error) {
      console.error('Could not save monthly budget.', error)
      notify(`Couldn’t save your monthly budget: ${error instanceof Error ? error.message : 'Please try again.'}`)
      return
    }
    setBudget(value)
    setBudgetModalOpen(false)
    notify('Monthly budget updated.')
  }
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    try {
      localStorage.setItem(THEME_KEY, next)
    } catch (error) {
      console.error('Could not save theme preference.', error)
      notify('Couldn’t save your theme preference.')
    }
  }
  const goToTransactions = () => {
    document.getElementById('transactions')?.scrollIntoView({ behavior: 'smooth' })
    setSidebarOpen(false)
  }
  const goToBudgets = () => {
    document.getElementById('budgets')?.scrollIntoView({ behavior: 'smooth' })
    setSidebarOpen(false)
  }
  const changeCategoryBudget = async (category: Category, value: number) => {
    if (!Number.isFinite(value) || value <= 0) return
    const next = { ...categoryBudgetLimits, [category]: value }
    if (demoMode) {
      setCategoryBudgetLimits(next)
      setEditingCategory(null)
      notify(`${category} demo budget updated. This change is not saved.`)
      return
    }
    if (localMode) {
      try {
        const { saveLocalAccountData } = await import('./lib/accountData')
        saveLocalAccountData({ transactions, budget, categoryBudgets: next })
      } catch (error) {
        console.error(`Could not save ${category} budget in this browser.`, error)
        notify(`Couldn’t save ${category} budget: ${error instanceof Error ? error.message : 'Please try again.'}`)
        return
      }
      setCategoryBudgetLimits(next)
      setEditingCategory(null)
      notify(`${category} budget updated.`)
      return
    }
    if (!account) return
    try {
      const database = await getDatabase()
      if (!database) throw new Error('Firebase is not configured.')
      const { saveAccountBudget } = await import('./lib/accountData')
      await saveAccountBudget(database, account.id, budget, next)
    } catch (error) {
      console.error('Could not save category budget.', error)
      notify(`Couldn’t save ${category} budget: ${error instanceof Error ? error.message : 'Please try again.'}`)
      return
    }
    setCategoryBudgetLimits(next)
    setEditingCategory(null)
    notify(`${category} budget updated.`)
  }

  if (!authReady || !accountDataReady) {
    return <main className="intro-screen" aria-live="polite"><div className="intro-brand"><img src="/logo.png" alt="Expensive Tracker" /><span>Getting your money space ready…</span><i className="intro-progress" /></div></main>
  }

  return (
    <div className="app" data-theme={theme} onPointerDownCapture={touchFeedback}>
      <aside className={`sidebar fixed inset-y-0 left-0 z-30 flex w-[248px] flex-col overflow-y-auto px-5 py-7 max-lg:-translate-x-full max-lg:transition-transform ${sidebarOpen ? 'max-lg:translate-x-0' : ''}`}>
        <a href="#overview" onClick={(event) => { event.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); setSidebarOpen(false) }} className="mb-12 flex items-center gap-3 px-2 no-underline" aria-label="Expensive Tracker home">
          <img src="/logo.png" alt="" className="h-12 w-12 object-contain" />
          <span className="text-[17px] font-semibold tracking-tight text-[var(--text)]">Expensive<span className="text-violet-400">Tracker</span></span>
        </a>
        <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--muted)]">Workspace</p>
        <nav className="grid gap-1">
          <button onClick={() => { window.scrollTo({ top: 0, behavior: 'smooth' }); setSidebarOpen(false) }} className="sidebar-link active flex h-11 items-center gap-3 rounded-xl px-3 text-left text-sm">
            <LayoutDashboard size={18} /><span>Overview</span>
          </button>
          <button onClick={goToTransactions} className="sidebar-link flex h-11 items-center gap-3 rounded-xl px-3 text-left text-sm">
            <BarChart3 size={18} /><span>Transactions</span><span className="ml-auto rounded-md bg-white/5 px-2 py-1 text-[10px]">{transactions.length}</span>
          </button>
          <button onClick={goToBudgets} className="sidebar-link flex h-11 items-center gap-3 rounded-xl px-3 text-left text-sm">
            <Wallet size={18} /><span>Budgets</span>
          </button>
        </nav>
        <div className="sidebar-plan mt-auto">
          <div className="sidebar-plan__heading"><span>Monthly limit</span><span>{currentMonthLabel}</span></div>
          <strong>{inr(budget)}</strong>
          <div className="sidebar-plan__track" role="progressbar" aria-label="Monthly budget used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(budgetUsedPercent, 100)}>
            <span style={{ width: `${Math.min(budgetUsedPercent, 100)}%` }} />
          </div>
          <p>{remaining < 0 ? `${inr(Math.abs(remaining))} over limit` : `${inr(remaining)} still available`}</p>
        </div>
        <button className="sidebar-link mt-5 flex h-10 items-center gap-3 rounded-lg px-3 text-left text-xs" onClick={() => notify('Help center coming soon.')}>
          <CircleHelp size={17} />Need a hand?
        </button>
        <div className="mt-2 flex items-center gap-3 border-t border-[var(--line)] px-2 pt-4">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-amber-200 to-rose-300 text-xs font-semibold text-slate-800">{displayAccount.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span>
          <span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium">{displayAccount.name}</span><span className="block truncate text-[10px] text-[var(--muted)]">{displayAccount.email}</span></span>
          <button title="Adjust monthly budget" aria-label="Adjust monthly budget" onClick={() => setBudgetModalOpen(true)} className="text-[var(--muted)] hover:text-[var(--text)]"><Settings2 size={17} /></button>
        </div>
      </aside>
      {sidebarOpen && <button aria-label="Close navigation" className="fixed inset-0 z-20 hidden bg-black/50 max-lg:block" onClick={() => setSidebarOpen(false)} />}

      <main id="overview" className="min-h-screen pl-[248px] max-lg:pl-0">
        <header className="flex h-[76px] items-center justify-between border-b border-[var(--line)] px-9 max-md:px-5">
          <div className="flex items-center gap-3">
            <button aria-label="Open navigation" className="hidden text-[var(--muted)] max-lg:block" onClick={() => setSidebarOpen(true)}><Menu size={21} /></button>
            <span className="text-xs text-[var(--muted)]">My workspace</span><span className="text-xs text-[var(--muted)]/50">/</span><span className="text-xs font-medium">Overview</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-[var(--muted)] sm:block">{new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date())}</span>
            <button aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={toggleTheme} className="grid h-9 w-9 place-items-center rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--muted)] hover:text-[var(--text)]">{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}</button>
            <div className="relative">
              <button aria-label="Notifications" aria-expanded={notificationsOpen} aria-controls="notification-panel" onClick={() => { setNotificationsOpen((open) => !open); setHasUnreadNotifications(false) }} className="relative grid h-9 w-9 place-items-center rounded-xl border border-[var(--line)] bg-[var(--surface-soft)] text-[var(--muted)] hover:text-[var(--text)]"><Bell size={17} />{hasUnreadNotifications && <i className="absolute right-[9px] top-[8px] h-1.5 w-1.5 rounded-full bg-violet-400" />}</button>
              {notificationsOpen && <div id="notification-panel" role="dialog" aria-label="Notifications" className="notification-panel absolute right-0 top-full z-50 mt-3 w-[min(340px,calc(100vw-32px))] rounded-2xl p-4 shadow-2xl">
                <div className="mb-3 flex items-center justify-between"><div><p className="mb-0 text-[10px] font-medium uppercase tracking-[.15em] text-[var(--muted)]">Your updates</p><h2 className="mb-0 mt-1 text-sm font-semibold">Notifications</h2></div><button aria-label="Close notifications" onClick={() => setNotificationsOpen(false)} className="text-[var(--muted)] hover:text-[var(--text)]"><X size={17} /></button></div>
                <div className="grid gap-2">
                  <div className="notification-item flex gap-3 rounded-xl p-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-violet-400/10 text-violet-300"><Wallet size={15} /></span><div><p className="mb-1 text-xs font-medium">{remaining < 0 ? 'Budget check-in' : 'Your monthly plan'}</p><p className="mb-0 text-[11px] leading-relaxed text-[var(--muted)]">{remaining < 0 ? `You’re ${inr(Math.abs(remaining))} over your monthly budget. Take a moment to review.` : `${inr(Math.max(remaining, 0))} remains in your monthly budget.`}</p></div></div>
                  {currentMonthTransactions[0] ? <div className="notification-item flex gap-3 rounded-xl p-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-cyan-300/10 text-cyan-300"><Check size={15} /></span><div><p className="mb-1 text-xs font-medium">Latest expense tracked</p><p className="mb-0 text-[11px] leading-relaxed text-[var(--muted)]">{currentMonthTransactions[0].title} · {inr(currentMonthTransactions[0].amount)}</p></div></div> : <div className="notification-item flex gap-3 rounded-xl p-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-cyan-300/10 text-cyan-300"><Sparkles size={15} /></span><div><p className="mb-1 text-xs font-medium">Your fresh start</p><p className="mb-0 text-[11px] leading-relaxed text-[var(--muted)]">Add your first expense to get a clearer picture.</p></div></div>}
                </div>
              </div>}
            </div>
            <div className="relative">
              <button type="button" aria-label="Open account menu" aria-expanded={accountMenuOpen} aria-controls="account-menu" onClick={() => setAccountMenuOpen((open) => !open)} className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-violet-400 to-cyan-300 text-[11px] font-semibold text-slate-900 transition hover:scale-105">{displayAccount.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</button>
              {accountMenuOpen && <div id="account-menu" className="notification-panel absolute right-0 top-full z-50 mt-3 w-64 rounded-2xl p-3 shadow-2xl">
                <p className="mb-1 truncate px-2 pt-1 text-xs font-semibold">{displayAccount.name}</p>
                <p className="mb-3 truncate px-2 text-[10px] text-[var(--muted)]">{displayAccount.email}</p>
                <button type="button" onClick={() => { setBudgetModalOpen(true); setAccountMenuOpen(false) }} className="account-menu-action"><Settings2 size={15} /> Adjust monthly budget</button>
              </div>}
            </div>
          </div>
        </header>

        {demoMode
          ? <div role="status" className="mx-auto mt-4 max-w-[1410px] border-l-2 border-violet-300/40 bg-violet-300/5 px-4 py-3 text-xs text-violet-100 max-md:mx-5 max-sm:mx-4">Sample demo · expense and budget changes are temporary and won’t be saved.</div>
          : localMode && <div role={authError ? 'alert' : 'status'} className="mx-auto mt-4 max-w-[1410px] rounded-xl border border-amber-300/20 bg-amber-200/5 px-4 py-3 text-xs text-amber-100 max-md:mx-5 max-sm:mx-4">{authError ? `Firebase anonymous sign-in failed: ${authError}. Your changes are saved only in this browser.` : 'Firebase is not configured. Your changes are saved only in this browser until Firebase is set up.'}</div>}
        {accountDataError && <div role="alert" className="mx-auto mt-4 flex max-w-[1410px] items-center justify-between gap-4 rounded-xl border border-rose-300/20 bg-rose-200/5 px-4 py-3 text-xs text-rose-100 max-md:mx-5 max-sm:mx-4"><span>Couldn’t load your saved data: {accountDataError}</span><button type="button" onClick={() => setAccountDataReload((value) => value + 1)} className="shrink-0 underline">Try again</button></div>}
        <div className="mx-auto max-w-[1480px] px-9 pb-10 pt-8 max-md:px-5 max-sm:px-4">
          <section className="welcome-hero mb-7 max-sm:mb-5">
            <div className="welcome-copy">
              <p className="welcome-kicker">{currentMonthLabel}<span>Month to date</span></p>
              <h1>{currentMonthTransactions.length ? 'Your month so far' : 'Start with your first expense'}</h1>
              <p className="welcome-description">{currentMonthTransactions.length
                ? `You’ve logged ${currentMonthTransactions.length} ${currentMonthTransactions.length === 1 ? 'expense' : 'expenses'} this month.`
                : 'No expenses recorded yet. Add a purchase or bill when you’re ready.'}</p>
              <div className="welcome-actions">
                <button onClick={() => setModalOpen(true)} className="welcome-action"><Plus size={16} /> Add expense</button>
                <a className="welcome-demo-link" href={demoMode ? '/' : '?demo=1'}>{demoMode ? 'Leave sample demo' : 'View sample dashboard'}</a>
              </div>
            </div>
            <div className="welcome-budget">
              <div className="welcome-budget-heading"><span>Budget used</span><strong>{budgetUsedPercent}%</strong></div>
              <div className="welcome-budget-track" role="progressbar" aria-label="Monthly budget used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(budgetUsedPercent, 100)}>
                <span style={{ width: `${Math.min(budgetUsedPercent, 100)}%` }} />
              </div>
              <div className="welcome-budget-values"><span>{inr(totalSpent)} spent</span><span>{inr(budget)} limit</span></div>
              <p>{remainingDays} {remainingDays === 1 ? 'day' : 'days'} left this month</p>
            </div>
          </section>

          <form onSubmit={submitQuickAdd} className="glass mb-6 rounded-2xl p-3 max-sm:p-2">
            <div className="flex items-center gap-3 max-sm:flex-wrap">
              <span className="ml-1 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-400/10 text-violet-300"><Zap size={19} /></span>
              <div className="min-w-0 flex-1">
                <label htmlFor="quick-add" className="sr-only">Describe your expense</label>
                <input id="quick-add" value={quickText} onChange={(event) => { setQuickText(event.target.value); setQuickError('') }} placeholder='For example, “Lunch ₹280 UPI”' className="h-10 w-full border-0 bg-transparent text-sm outline-none placeholder:text-[var(--muted)]/80" />
              </div>
              <button type="button" onClick={fillQuickAddExample} className="flex items-center gap-1 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-[10px] text-[var(--muted)] transition hover:border-violet-300/30 hover:text-[var(--text)]"><Sparkles size={12} /> Try an example</button>
              <button type="submit" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-400 text-slate-950 transition hover:bg-violet-300" aria-label="Add from description"><ArrowRight size={18} /></button>
            </div>
            {quickError ? <p role="alert" className="mb-0 ml-[54px] mt-1 text-[11px] text-rose-400">{quickError}</p> : <p className="mb-0 ml-[54px] mt-1 text-[10px] text-[var(--muted)]">Add an amount, then describe what it was for.</p>}
          </form>

          <section aria-label="Monthly budget summary" className="mb-6 grid grid-cols-4 gap-3 max-xl:grid-cols-2 max-sm:gap-2">
            <SummaryCard label="Monthly budget" amount={inr(budget)} icon={<Wallet size={17} />} accent="violet" footer={remaining < 0 ? `${inr(Math.abs(remaining))} over limit` : `${inr(remaining)} left this month`} progress={Math.min(budgetUsedPercent, 100)} progressText={`${budgetUsedPercent}% used`} action={() => setBudgetModalOpen(true)} />
            <SummaryCard label="Total spent" amount={inr(totalSpent)} icon={<ArrowUpRight size={17} />} accent="rose" footer={`Across ${currentMonthTransactions.length} ${currentMonthTransactions.length === 1 ? 'expense' : 'expenses'} this month`} />
            <SummaryCard label="Remaining" amount={inr(remaining)} icon={<TrendingDown size={17} />} accent={remaining < 0 ? 'rose' : 'green'} footer={remaining < 0 ? 'Above your monthly limit' : 'Available after recorded spending'} />
            <SummaryCard label="Daily allowance" amount={inr(dailyAllowance)} icon={<CalendarDays size={17} />} accent="cyan" footer={`Based on ${remainingDays} ${remainingDays === 1 ? 'day' : 'days'} left`} suffix="/ day" />
          </section>

          <section className="mb-6 grid grid-cols-[1.4fr_1fr] gap-3 max-xl:grid-cols-1">
            <article className="glass rounded-2xl p-5 max-sm:p-4">
              <div className="mb-5 flex items-start justify-between gap-3">
                <div><p className="mb-1 text-[11px] font-medium text-[var(--muted)]">{currentMonthLabel}</p><h2 className="mb-0 text-[17px] font-semibold">Spending by category</h2></div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-[10px] text-[var(--muted)]"><CalendarDays size={12} /> This month</span>
                  <button type="button" onClick={() => setGraphDetail('category')} aria-label="Open spending breakdown details" className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--line)] px-2 text-[10px] text-[var(--muted)] transition hover:text-[var(--text)]"><Maximize2 size={13} /><span>Explore</span></button>
                </div>
              </div>
              <div className="flex items-center gap-2 border-b border-[var(--line)] pb-4 text-[10px] text-[var(--muted)]"><span className="mr-2">Top categories</span>{categoryData.slice(0, 4).map((item) => <span className="flex items-center gap-1.5" key={item.name}><i className="h-1.5 w-1.5 rounded-full" style={{ background: item.color }} />{item.name}</span>)}</div>
              <div className="grid min-h-[225px] grid-cols-[minmax(150px,.8fr)_1.2fr] items-center gap-4 max-sm:grid-cols-1">
                <div role="button" tabIndex={0} aria-label="Click to explore the spending breakdown" onClick={() => setGraphDetail('category')} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setGraphDetail('category') } }} className="relative h-[220px] min-w-0 cursor-pointer rounded-xl transition hover:bg-[var(--surface-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart><Pie data={categoryData.length ? categoryData : [{ name: 'No expenses', value: 1, color: '#454c61' }]} dataKey="value" nameKey="name" innerRadius="66%" outerRadius="88%" paddingAngle={3} stroke="none">{(categoryData.length ? categoryData : [{ color: '#454c61' }]).map((item, index) => <Cell key={item.color + index} fill={item.color} />)}</Pie><Tooltip formatter={(value) => inr(Number(value))} contentStyle={{ background: 'var(--surface-strong)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 12 }} /></PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><span className="text-[10px] text-[var(--muted)]">Total spent</span><strong className="mt-1 text-lg font-semibold tracking-tight">{inr(totalSpent)}</strong><span className="mt-1 text-[9px] text-[var(--muted)]">this month</span></div>
                </div>
                <div className="grid gap-4 max-sm:grid-cols-2">{(categoryData.length ? categoryData : [{ name: 'No expenses', value: 0, color: '#454c61' }]).slice(0, 5).map((item) => <div key={item.name} className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-[11px] text-[var(--muted)]"><i className="h-2 w-2 rounded-[3px]" style={{ background: item.color }} />{item.name}</span><span className="text-xs font-medium">{inr(item.value)}</span></div>)}</div>
              </div>
              <p className="mb-0 mt-2 border-t border-[var(--line)] pt-3 text-[11px] leading-relaxed text-[var(--muted)]">
                {topCategory
                  ? `${topCategory.name} is your biggest spending area this month at ${inr(topCategory.value)}.`
                  : 'No spending has been recorded this month yet.'}
              </p>
            </article>
            <article className="glass rounded-2xl p-5 max-sm:p-4">
              <div className="mb-5 flex items-start justify-between"><div><p className="mb-1 text-[11px] font-medium text-[var(--muted)]">Daily totals</p><h2 className="mb-0 text-[17px] font-semibold">Last 7 days</h2></div><button type="button" onClick={() => setGraphDetail('weekly')} aria-label="Open last 7 days chart details" className="flex h-8 items-center gap-1.5 rounded-lg border border-[var(--line)] px-2 text-[10px] text-[var(--muted)] transition hover:text-[var(--text)]"><Maximize2 size={13} /><span>Explore</span></button></div>
              <div role="button" tabIndex={0} aria-label="Click to explore the last 7 days chart" onClick={() => setGraphDetail('weekly')} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setGraphDetail('weekly') } }} className="h-[225px] w-full cursor-pointer rounded-xl transition hover:bg-[var(--surface-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weekData} margin={{ top: 8, right: 2, left: -20, bottom: 0 }}><CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 10 }} dy={10} /><YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 9 }} tickFormatter={(value: number) => value >= 1000 ? `₹${Math.round(value / 1000)}k` : `₹${value}`} /><Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(114,214,189,.09)' }} /><Bar dataKey="spent" name="Spent" fill="var(--purple)" radius={[6, 6, 2, 2]} maxBarSize={28} /></BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 flex items-center gap-2 border-t border-[var(--line)] pt-3 text-[10px] text-[var(--muted)]"><span className="grid h-6 w-6 place-items-center rounded-md bg-violet-400/10 text-violet-300"><ArrowDownLeft size={13} /></span>Choose a day to see its total.</div>
            </article>
          </section>

          <section id="budgets" className="glass mb-6 rounded-2xl p-5 max-sm:p-4">
            <div className="mb-5 flex items-center justify-between gap-3"><div><p className="mb-1 text-[10px] font-medium text-[var(--muted)]">Monthly limits</p><h2 className="mb-0 text-[15px] font-semibold">Category budgets</h2></div><button onClick={() => setBudgetModalOpen(true)} className="flex items-center gap-1.5 text-[10px] text-violet-300 hover:text-violet-200"><Settings2 size={13} /> Adjust budget</button></div>
            <div className="grid grid-cols-5 gap-5 max-lg:grid-cols-3 max-sm:grid-cols-2">
              {categoryBudgets.slice(0, 5).map(({ category, spent, limit, color }) => {
                const percent = Math.round(spent / limit * 100)
                const progressColor = percent >= 100 ? 'var(--red)' : percent >= 80 ? 'var(--amber)' : color
                const Icon = categoryInfo[category].icon
                return <button type="button" key={category} onClick={() => setEditingCategory(category)} aria-label={`Edit ${category} budget`} className="category-budget rounded-xl p-2 text-left transition hover:bg-[var(--surface-soft)] focus-visible:outline">
                  <span className="mb-3 flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-lg" style={{ backgroundColor: `${color}15`, color }}><Icon size={15} /></span><span className="text-[11px] font-medium">{category}</span></span>
                  <span className="mb-2 flex items-center justify-between text-[10px]"><span className="font-medium">{inr(spent)}</span><span className="text-[var(--muted)]">{inr(limit)}</span></span>
                  <span className="block h-1.5 overflow-hidden rounded-full bg-white/5"><span className="block h-full rounded-full transition-all" style={{ width: `${Math.min(percent, 100)}%`, backgroundColor: progressColor }} /></span>
                  <span className="mb-0 mt-2 block text-[9px]" style={{ color: percent >= 100 ? 'var(--red)' : percent >= 80 ? 'var(--amber)' : 'var(--muted)' }}>{percent >= 100 ? `${inr(spent - limit)} over limit` : percent >= 80 ? `${percent}% used · close to limit` : `${inr(limit - spent)} available`}</span>
                </button>
              })}
            </div>
          </section>

          <section id="transactions" className="glass scroll-mt-5 rounded-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-[var(--line)] p-5 max-sm:flex-wrap max-sm:p-4">
              <div><p className="mb-1 text-[10px] font-medium text-[var(--muted)]">Your activity</p><h2 className="mb-0 text-[15px] font-semibold">Transactions <span className="ml-1 text-[10px] font-normal text-[var(--muted)]">({filteredTransactions.length})</span></h2></div>
              <button onClick={downloadCsv} className="flex h-9 items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] px-3 text-[10px] font-medium text-[var(--muted)] transition hover:text-[var(--text)]"><Download size={14} /> Download CSV</button>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] px-5 py-3 max-sm:px-4">
              <label className="field flex h-9 min-w-[170px] flex-1 items-center gap-2 rounded-lg px-3"><Search size={14} className="shrink-0 text-[var(--muted)]" /><span className="sr-only">Search transactions</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search expenses..." className="w-full border-0 bg-transparent text-[11px] outline-none" /></label>
              <label className="field flex h-9 items-center gap-2 rounded-lg px-3"><Tag size={13} className="text-[var(--muted)]" /><span className="sr-only">Filter by category</span><select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="filter-select max-w-[135px] border-0 text-[10px] outline-none"><option>All categories</option>{categories.map((category) => <option key={category}>{category}</option>)}</select><ChevronDown size={12} className="text-[var(--muted)]" /></label>
              <label className="field flex h-9 items-center gap-2 rounded-lg px-3"><CreditCard size={13} className="text-[var(--muted)]" /><span className="sr-only">Filter by payment method</span><select value={methodFilter} onChange={(event) => setMethodFilter(event.target.value)} className="filter-select max-w-[120px] border-0 text-[10px] outline-none"><option>All methods</option>{methods.map((method) => <option key={method}>{method}</option>)}</select><ChevronDown size={12} className="text-[var(--muted)]" /></label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] border-collapse text-left">
                <thead><tr className="text-[9px] uppercase tracking-[.12em] text-[var(--muted)]"><th className="px-5 py-3 font-medium">Description</th><th className="px-4 py-3 font-medium">Category</th><th className="px-4 py-3 font-medium">Date</th><th className="px-4 py-3 font-medium">Payment</th><th className="px-4 py-3 text-right font-medium">Amount</th><th className="w-12 px-4 py-3" /></tr></thead>
                <tbody>
                  {filteredTransactions.map((transaction) => {
                    const Icon = categoryInfo[transaction.category]?.icon ?? FileText
                    const color = categoryInfo[transaction.category]?.color ?? '#aeb8cc'
                    return <tr key={transaction.id} className="table-row group transition hover:bg-white/[.025]">
                      <td className="px-5 py-3"><div className="flex items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ backgroundColor: `${color}15`, color }}><Icon size={16} /></span><span className="text-[11px] font-medium">{transaction.title}</span></div></td>
                      <td className="px-4 py-3"><span className="rounded-md bg-white/[.045] px-2 py-1 text-[9px] text-[var(--muted)]">{transaction.category}</span></td>
                      <td className="px-4 py-3 text-[10px] text-[var(--muted)]">{prettyDate(transaction.date)}</td>
                      <td className="px-4 py-3"><span className="flex items-center gap-1.5 text-[10px] text-[var(--muted)]"><span className={`h-1.5 w-1.5 rounded-full ${transaction.paymentMethod === 'Cash' ? 'bg-amber-300' : transaction.paymentMethod === 'UPI' ? 'bg-cyan-300' : 'bg-violet-300'}`} />{transaction.paymentMethod}</span></td>
                      <td className="px-4 py-3 text-right text-[11px] font-semibold">{inr(transaction.amount)}</td>
                      <td className="px-4 py-3"><button onClick={() => deleteTransaction(transaction.id)} aria-label={`Delete ${transaction.title}`} title="Delete transaction" className="grid h-7 w-7 place-items-center rounded-lg text-[var(--muted)] opacity-0 transition hover:bg-rose-400/10 hover:text-rose-400 group-hover:opacity-100 focus:opacity-100"><Trash2 size={14} /></button></td>
                    </tr>
                  })}
                </tbody>
              </table>
              {filteredTransactions.length === 0 && <div className="grid min-h-40 place-content-center justify-items-center gap-2 text-center"><span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-400/10 text-violet-300"><Search size={17} /></span><strong className="text-xs">{transactions.length ? 'No matching expenses' : 'No expenses yet'}</strong><span className="text-[10px] text-[var(--muted)]">{transactions.length ? 'Try another search or clear the filters.' : 'Add your first one and it will appear here.'}</span>{transactions.length > 0 && <button onClick={() => { setSearch(''); setCategoryFilter('All categories'); setMethodFilter('All methods') }} className="mt-1 text-[10px] text-violet-300">Clear filters</button>}</div>}
            </div>
            <div className="flex items-center justify-between border-t border-[var(--line)] px-5 py-3 text-[9px] text-[var(--muted)]"><span>Showing {filteredTransactions.length} of {transactions.length} expenses</span><span>{filteredTransactions.length} {filteredTransactions.length === 1 ? 'entry' : 'entries'}</span></div>
          </section>
          <footer className="mt-6 flex items-center justify-between gap-3 px-1 text-[9px] text-[var(--muted)] max-sm:flex-col max-sm:items-start"><span>Made for real life, not perfect budgets.</span><span className="flex items-center gap-1.5"><Check size={12} className="text-emerald-400" />{demoMode ? 'Sample data · changes aren’t saved' : localMode ? 'Saved in this browser · not synced' : 'Anonymous Firebase account · this device only'}</span></footer>
        </div>
      </main>

      {modalOpen && <TransactionModal onClose={() => setModalOpen(false)} onSave={addTransaction} />}
      {budgetModalOpen && <BudgetModal budget={budget} onClose={() => setBudgetModalOpen(false)} onSave={changeBudget} />}
      {editingCategory && <CategoryBudgetModal category={editingCategory} budget={categoryBudgetLimits[editingCategory]} onClose={() => setEditingCategory(null)} onSave={(value) => changeCategoryBudget(editingCategory, value)} />}
      {graphDetail && <GraphDetailModal type={graphDetail} categoryData={categoryData} weekData={weekData} onClose={() => setGraphDetail(null)} />}
      {toast && <div role="status" className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] px-4 py-3 text-xs shadow-2xl"><span className="grid h-6 w-6 place-items-center rounded-full bg-emerald-400/10 text-emerald-300"><Check size={14} /></span>{toast}</div>}
    </div>
  )
}

function SummaryCard({ label, amount, icon, accent, footer, progress, progressText, suffix, action }: {
  label: string
  amount: string
  icon: React.ReactNode
  accent: 'violet' | 'rose' | 'green' | 'cyan'
  footer: string
  progress?: number
  progressText?: string
  suffix?: string
  action?: () => void
}) {
  return <article className={`summary-card summary-card--${accent}`}>
    <div className="summary-card__top">
      <span className="summary-card__label">{label}</span>
      <span className="summary-card__icon">{icon}</span>
    </div>
    <div className="summary-card__value-row">
      <strong className="summary-card__value">{amount}</strong>
      {suffix && <span className="summary-card__suffix">{suffix}</span>}
    </div>
    {progress !== undefined && <div className="summary-card__track" role="progressbar" aria-label={progressText ?? label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
      <span style={{ width: `${Math.min(Math.max(progress, 0), 100)}%` }} />
    </div>}
    <div className="summary-card__footer">
      <span>{footer}</span>
      {progressText && <span className="summary-card__progress-text">{progressText}</span>}
      {action && <button type="button" onClick={action} aria-label="Edit monthly budget" title="Edit monthly budget"><Settings2 size={14} /></button>}
    </div>
  </article>
}

function TransactionModal({ onClose, onSave }: {
  onClose: () => void
  onSave: (values: Omit<Transaction, 'id'>) => void
}) {
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState<Category>('Food')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI')
  const [date, setDate] = useState(isoDate(new Date()))
  const [error, setError] = useState('')
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const numericAmount = Number(amount)
    if (!title.trim()) { setError('Add a short description for this expense.'); return }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) { setError('Enter an amount greater than zero.'); return }
    onSave({ title: title.trim(), amount: numericAmount, category, paymentMethod, date })
  }
  return <div className="modal-backdrop fixed inset-0 z-40 grid place-items-center p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <form onSubmit={submit} className="modal-card w-full max-w-[440px] rounded-2xl p-6 shadow-2xl max-sm:p-5">
      <div className="mb-6 flex items-start justify-between"><div><span className="text-[9px] font-semibold uppercase tracking-[.16em] text-violet-300">A small money moment</span><h2 className="mb-1 mt-2 text-xl font-semibold">Add an expense</h2><p className="mb-0 text-[11px] text-[var(--muted)]">No judgment here. Just keeping track.</p></div><button type="button" aria-label="Close" onClick={onClose} className="text-[var(--muted)] hover:text-[var(--text)]"><X size={19} /></button></div>
      <label className="mb-4 block text-[10px] font-medium text-[var(--muted)]">What was it for?<input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Groceries, movie night..." className="field mt-2 h-10 w-full rounded-lg px-3 text-xs" /></label>
      <div className="mb-4 grid grid-cols-2 gap-3"><label className="text-[10px] font-medium text-[var(--muted)]">Amount (₹)<input type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" required className="field mt-2 h-10 w-full rounded-lg px-3 text-xs" /></label><label className="text-[10px] font-medium text-[var(--muted)]">Date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} required className="field mt-2 h-10 w-full rounded-lg px-3 text-xs" /></label></div>
      <div className="mb-4 grid grid-cols-2 gap-3"><label className="text-[10px] font-medium text-[var(--muted)]">Category<select value={category} onChange={(event) => setCategory(event.target.value as Category)} className="field mt-2 h-10 w-full rounded-lg px-3 text-xs">{categories.map((item) => <option key={item}>{item}</option>)}</select></label><label className="text-[10px] font-medium text-[var(--muted)]">Paid with<select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)} className="field mt-2 h-10 w-full rounded-lg px-3 text-xs">{methods.map((item) => <option key={item}>{item}</option>)}</select></label></div>
      {error && <p role="alert" className="mb-3 text-[10px] text-rose-400">{error}</p>}
      <div className="mt-6 flex justify-end gap-2 border-t border-[var(--line)] pt-4"><button type="button" onClick={onClose} className="h-9 rounded-lg border border-[var(--line)] px-4 text-[10px] text-[var(--muted)] hover:text-[var(--text)]">Cancel</button><button type="submit" className="flex h-9 items-center gap-2 rounded-lg bg-violet-400 px-4 text-[10px] font-semibold text-slate-950 hover:bg-violet-300"><Plus size={14} /> Save expense</button></div>
    </form>
  </div>
}

function BudgetModal({ budget, onClose, onSave }: {
  budget: number
  onClose: () => void
  onSave: (value: number) => void
}) {
  const [value, setValue] = useState(String(budget))
  const [error, setError] = useState('')
  return <div className="modal-backdrop fixed inset-0 z-40 grid place-items-center p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <form onSubmit={(event) => { event.preventDefault(); const amount = Number(value); if (!Number.isFinite(amount) || amount <= 0) { setError('Enter a monthly budget greater than zero.'); return } onSave(amount) }} className="modal-card w-full max-w-[390px] rounded-2xl p-6 shadow-2xl">
      <div className="mb-5 flex items-start justify-between"><div><span className="text-[9px] font-semibold uppercase tracking-[.16em] text-violet-300">Make it yours</span><h2 className="mb-1 mt-2 text-lg font-semibold">Monthly budget</h2><p className="mb-0 text-[11px] text-[var(--muted)]">A guide, not a rulebook.</p></div><button type="button" aria-label="Close" onClick={onClose} className="text-[var(--muted)]"><X size={18} /></button></div>
      <label className="block text-[10px] text-[var(--muted)]">Monthly amount in rupees<input type="number" min="1" value={value} onChange={(event) => setValue(event.target.value)} className="field mt-2 h-11 w-full rounded-lg px-3 text-sm" /></label>
      {error && <p role="alert" className="mb-0 mt-2 text-[10px] text-rose-400">{error}</p>}
      <button type="submit" className="mt-5 h-10 w-full rounded-lg bg-violet-400 text-xs font-semibold text-slate-950 hover:bg-violet-300">Save monthly budget</button>
    </form>
  </div>
}

function CategoryBudgetModal({ category, budget, onClose, onSave }: {
  category: Category
  budget: number
  onClose: () => void
  onSave: (value: number) => void
}) {
  const [value, setValue] = useState(String(budget))
  const [error, setError] = useState('')
  const Icon = categoryInfo[category].icon
  return <div className="modal-backdrop fixed inset-0 z-40 grid place-items-center p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <form onSubmit={(event) => { event.preventDefault(); const amount = Number(value); if (!Number.isFinite(amount) || amount <= 0) { setError('Enter an amount greater than zero.'); return } onSave(amount) }} className="modal-card w-full max-w-[390px] rounded-2xl p-6 shadow-2xl">
      <div className="mb-5 flex items-start justify-between"><div><span className="mb-3 grid h-9 w-9 place-items-center rounded-xl" style={{ backgroundColor: `${categoryInfo[category].color}15`, color: categoryInfo[category].color }}><Icon size={17} /></span><span className="text-[9px] font-semibold uppercase tracking-[.16em] text-violet-300">Personalize your plan</span><h2 className="mb-1 mt-2 text-lg font-semibold">{category} budget</h2><p className="mb-0 text-[11px] text-[var(--muted)]">Set a monthly guide that works for you.</p></div><button type="button" aria-label="Close" onClick={onClose} className="text-[var(--muted)]"><X size={18} /></button></div>
      <label className="block text-[10px] text-[var(--muted)]">Monthly amount in rupees<input type="number" min="1" value={value} onChange={(event) => setValue(event.target.value)} className="field mt-2 h-11 w-full rounded-lg px-3 text-sm" /></label>
      {error && <p role="alert" className="mb-0 mt-2 text-[10px] text-rose-400">{error}</p>}
      <button type="submit" className="mt-5 h-10 w-full rounded-lg bg-violet-400 text-xs font-semibold text-slate-950 hover:bg-violet-300">Save {category} budget</button>
    </form>
  </div>
}

function GraphDetailModal({ type, categoryData, weekData, onClose }: {
  type: 'category' | 'weekly'
  categoryData: Array<{ name: Category; value: number; color: string }>
  weekData: Array<{ day: string; spent: number }>
  onClose: () => void
}) {
  const isCategory = type === 'category'
  return <div className="modal-backdrop fixed inset-0 z-40 grid place-items-center p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="modal-card w-full max-w-[760px] rounded-2xl p-6 shadow-2xl max-sm:p-4" role="dialog" aria-modal="true" aria-labelledby="graph-detail-title">
      <div className="mb-4 flex items-start justify-between"><div><span className="text-[9px] font-semibold uppercase tracking-[.16em] text-violet-300">Spending insights</span><h2 id="graph-detail-title" className="mb-1 mt-2 text-lg font-semibold">{isCategory ? 'Spending breakdown' : 'Last 7 days'}</h2><p className="mb-0 text-[11px] text-[var(--muted)]">{isCategory ? 'Explore how this month’s spending is distributed.' : 'A closer look at your daily spending.'}</p></div><button type="button" aria-label="Close chart details" onClick={onClose} className="text-[var(--muted)]"><X size={18} /></button></div>
      <div className="h-[360px] w-full max-sm:h-[280px]">
        <ResponsiveContainer width="100%" height="100%">
          {isCategory
            ? <PieChart><Pie data={categoryData.length ? categoryData : [{ name: 'No expenses' as Category, value: 1, color: '#454c61' }]} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="82%" paddingAngle={3} stroke="none">{(categoryData.length ? categoryData : [{ name: 'No expenses' as Category, color: '#454c61', value: 1 }]).map((item, index) => <Cell key={item.color + index} fill={item.color} />)}</Pie><Tooltip formatter={(value) => inr(Number(value))} contentStyle={{ background: 'var(--surface-strong)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 12 }} /></PieChart>
            : <BarChart data={weekData} margin={{ top: 12, right: 12, left: 0, bottom: 8 }}><CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5" /><XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} dy={10} /><YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 10 }} tickFormatter={(value: number) => value >= 1000 ? `₹${Math.round(value / 1000)}k` : `₹${value}`} /><Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(114,214,189,.09)' }} /><Bar dataKey="spent" name="Spent" fill="var(--purple)" radius={[6, 6, 2, 2]} maxBarSize={42} /></BarChart>}
        </ResponsiveContainer>
      </div>
      <p className="graph-guide"><Lightbulb size={15} />{isCategory ? 'Each coloured slice is a spending category. Hover or tap a slice to see its amount; a larger slice means a bigger share of this month’s spending.' : 'Each bar is one day. Hover or tap a bar for the exact total; taller bars show days when you spent more.'}</p>
      {isCategory && <div className="mt-3 flex flex-wrap gap-2">{(categoryData.length ? categoryData : [{ name: 'No expenses' as Category, color: '#454c61', value: 0 }]).map((item) => <span key={item.name} className="flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-[10px]"><i className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />{item.name}: {inr(item.value)}</span>)}</div>}
    </section>
  </div>
}

export default App
