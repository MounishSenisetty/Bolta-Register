import { useState } from 'react'
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { getRole, setRole } from './api'
import { B, LANGS, useLang } from './lang'
import Dashboard from './pages/Dashboard'
import Beneficiaries from './pages/Beneficiaries'
import BeneficiaryForm from './pages/BeneficiaryForm'
import BeneficiaryDetail from './pages/BeneficiaryDetail'
import NewVisit from './pages/NewVisit'
import VisitReview from './pages/VisitReview'
import History from './pages/History'
import Tasks from './pages/Tasks'
import Incentives from './pages/Incentives'
import AnmDashboard from './pages/AnmDashboard'
import AnmAlert from './pages/AnmAlert'
import Settings from './pages/Settings'
import Assistant from './pages/Assistant'

const ASHA_NAV = [
  { to: '/', hi: 'होम', en: 'Home', icon: '🏠', end: true },
  { to: '/beneficiaries', hi: 'लाभार्थी', en: 'People', icon: '👩' },
  { to: '/visits/new', hi: 'नई विज़िट', en: 'New Visit', icon: '➕', primary: true },
  { to: '/history', hi: 'विज़िट रिकॉर्ड', en: 'Visit records', icon: '📒' },
  { to: '/tasks', hi: 'कार्य', en: 'Tasks', icon: '✅' },
]
const ANM_NAV = [
  { to: '/anm', hi: 'अलर्ट', en: 'Alerts', icon: '🚨', end: true },
  { to: '/history', hi: 'विज़िट रिकॉर्ड', en: 'Visit records', icon: '📒' },
  { to: '/beneficiaries', hi: 'लाभार्थी', en: 'People', icon: '👩' },
]
const EXTRA_NAV = [
  { to: '/incentives', hi: 'प्रोत्साहन', en: 'Incentives', icon: '💰', role: 'asha' },
  { to: '/settings', hi: 'सेटिंग्स / भाषा', en: 'Settings / Language', icon: '⚙️' },
]

export default function App() {
  const [role, setRoleState] = useState(getRole())
  const navigate = useNavigate()
  const nav = role === 'anm' ? ANM_NAV : ASHA_NAV

  const switchRole = (r) => {
    setRole(r)
    setRoleState(r)
    navigate(r === 'anm' ? '/anm' : '/')
  }

  const sideLink = (n) => (
    <NavLink key={n.to} to={n.to} end={n.end}
      className={({ isActive }) => 'flex min-h-[48px] items-center gap-3 rounded-xl px-3 font-semibold ' + (isActive ? 'bg-white text-brand-700' : 'text-brand-50 hover:bg-brand-600')}>
      <span className="text-xl" aria-hidden="true">{n.icon}</span>
      <B hi={n.hi} en={n.en} />
    </NavLink>
  )

  return (
    <div className="min-h-screen md:flex">
      {/* Sidebar: tablet/laptop */}
      <aside className="hidden md:flex md:w-72 md:shrink-0 md:flex-col md:bg-brand-700 md:text-white md:sticky md:top-0 md:h-screen">
        <div className="px-5 py-5">
          <div className="text-xl font-extrabold leading-tight">बोलता रजिस्टर</div>
          <div className="text-sm text-brand-100">Bolta Register</div>
        </div>
        <nav className="flex-1 space-y-1 px-3" aria-label="Main">
          {nav.map(sideLink)}
          {EXTRA_NAV.filter((n) => !n.role || n.role === role).map(sideLink)}
        </nav>
        <div className="space-y-3 p-4">
          <LangSwitch />
          <RoleSwitch role={role} onChange={switchRole} />
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        {/* Top bar: phones only */}
        <header className="sticky top-0 z-20 bg-brand-700 px-4 py-3 text-white shadow md:hidden">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-lg font-extrabold leading-tight">बोलता रजिस्टर</div>
              <div className="text-xs text-brand-100">Bolta Register</div>
            </div>
            <div className="flex items-center gap-2">
              <LangSwitch compact />
              <RoleSwitch role={role} onChange={switchRole} compact />
              <NavLink to="/settings" aria-label="Settings" className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-900/50 text-lg">⚙️</NavLink>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl px-4 py-4 pb-28 md:px-8 md:py-8 md:pb-10">
          <Routes>
            <Route path="/" element={role === 'anm' ? <Navigate to="/anm" replace /> : <Dashboard />} />
            <Route path="/anm" element={<AnmDashboard />} />
            <Route path="/anm/alerts/:id" element={<AnmAlert />} />
            <Route path="/beneficiaries" element={<Beneficiaries />} />
            <Route path="/beneficiaries/new" element={<BeneficiaryForm />} />
            <Route path="/beneficiaries/:id" element={<BeneficiaryDetail />} />
            <Route path="/visits/new" element={<NewVisit />} />
            <Route path="/assistant" element={<Assistant />} />
            <Route path="/visits/:id" element={<VisitReview />} />
            <Route path="/history" element={<History />} />
            <Route path="/tasks" element={<Tasks />} />
            <Route path="/incentives" element={<Incentives />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<div className="card"><B hi="पेज नहीं मिला।" en="Page not found." /> <NavLink className="font-bold text-brand-700 underline" to="/"><B hi="होम पर जाएँ" en="Go home" /></NavLink></div>} />
          </Routes>
        </main>
      </div>

      {/* Bottom nav: phones only */}
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t-2 border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Main (mobile)">
        <ul className="mx-auto flex max-w-3xl">
          {nav.map((n) => (
            <li key={n.to} className="flex-1">
              <NavLink to={n.to} end={n.end}
                className={({ isActive }) => 'flex min-h-[64px] flex-col items-center justify-center gap-0.5 text-xs font-semibold ' + (isActive ? 'text-brand-700' : 'text-slate-600') + (n.primary ? ' bg-brand-50' : '')}>
                <span className="text-xl" aria-hidden="true">{n.icon}</span>
                <B hi={n.hi} en={n.en} stack className="text-center leading-tight" />
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}

function RoleSwitch({ role, onChange, compact }) {
  return (
    <div className="flex rounded-xl bg-brand-900/50 p-1 text-sm font-semibold" role="group" aria-label="Switch view">
      {[['asha', 'आशा', 'ASHA'], ['anm', 'एएनएम', 'ANM']].map(([r, hi, en]) => (
        <button key={r} onClick={() => onChange(r)} aria-pressed={role === r}
          className={'min-h-[40px] flex-1 rounded-lg px-2 ' + (role === r ? 'bg-white text-brand-700' : 'text-brand-100')}>
          {compact ? en : <B hi={hi} en={en} />}
        </button>
      ))}
    </div>
  )
}

function LangSwitch({ compact }) {
  const { lang, setLang } = useLang()
  return (
    <div className="flex rounded-xl bg-brand-900/50 p-1 text-sm font-semibold" role="group" aria-label="Language / भाषा">
      {LANGS.map((l) => (
        <button key={l.code} onClick={() => setLang(l.code)} aria-pressed={lang === l.code}
          className={'min-h-[40px] flex-1 rounded-lg px-2 ' + (lang === l.code ? 'bg-white text-brand-700' : 'text-brand-100')}>
          {compact ? (l.code === 'hi' ? 'हि' : 'EN') : l.native}
        </button>
      ))}
    </div>
  )
}
