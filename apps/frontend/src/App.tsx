import { useEffect, useMemo, useRef, useState } from 'react'
import { ToastContainer, toast } from 'react-toastify'
import 'react-toastify/dist/ReactToastify.css'
import { Icon } from './components/Icon'
import { WelcomeModal } from './components/WelcomeModal'
import { API, sampleExercises, sampleLessons } from './lib/catalog'
import type { Exercise, Learner, Submission, Lesson, ExerciseDetails, ProgressSummary } from './types'
import { WorkspacePage } from './features/workspace/WorkspacePage'
import { ResourcePage } from './features/resources/ResourcePage'
import { OverviewPage } from './features/overview/OverviewPage'
import { SiteFooter } from './components/SiteFooter'
import { LearningPathPage } from './features/learning/LearningPathPage'

type AppPage = 'overview' | 'learning' | 'workspace' | 'cheatsheet' | 'blogs'
function activityDays(): { day: string; count: number }[] {
  const end = new Date()
  end.setUTCHours(0, 0, 0, 0)
  const start = new Date(end)
  start.setUTCDate(end.getUTCDate() - end.getUTCDay() - (51 * 7))
  return Array.from({ length: 364 }, (_, index) => { const day = new Date(start); day.setUTCDate(start.getUTCDate() + index); return { day: day.toISOString().slice(0, 10), count: 0 } })
}
const emptyProgress: ProgressSummary = { submitted: 0, solved: 0, passRate: 0, averageRunMs: 0, activity: activityDays() }
function readStoredPage(): AppPage {
  const saved = localStorage.getItem('sqllab-page')
  return saved === 'learning' || saved === 'workspace' || saved === 'cheatsheet' || saved === 'blogs' ? saved : 'overview'
}

function App() {
  const [lessons, setLessons] = useState<Lesson[]>(sampleLessons)
  const [exercises, setExercises] = useState<Exercise[]>(sampleExercises)
  const [apiOnline, setApiOnline] = useState(false)
  const [activeLesson, setActiveLesson] = useState<number | null>(null)
  const [activeExercise, setActiveExercise] = useState<Exercise>(() => sampleExercises.find((item) => item.id === Number(localStorage.getItem('sqllab-active-exercise'))) || sampleExercises[0]!)
  const [sql, setSql] = useState('')
  const [learner, setLearner] = useState<Learner | null>(() => { try { return JSON.parse(localStorage.getItem('sqllab-learner') || 'null') } catch { return null } })
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('signup')
  const [showWelcome, setShowWelcome] = useState(false)
  const [busy, setBusy] = useState(false)
  const [submission, setSubmission] = useState<Submission | null>(null)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [page, setPage] = useState<AppPage>(readStoredPage)
  const [exerciseDetails, setExerciseDetails] = useState<ExerciseDetails | undefined>()
  const [progress, setProgress] = useState<ProgressSummary>(emptyProgress)
  const [search, setSearch] = useState('')
  const [theme, setTheme] = useState<'light' | 'dark'>(() => localStorage.getItem('sqllab-theme') === 'dark' ? 'dark' : 'light')
  const notifiedSubmission = useRef('')
  const completedSubmissionKey = submission && ['SUCCEEDED', 'ACCEPTED', 'PASSED', 'FAILED', 'ERROR'].includes(submission.status.toUpperCase()) ? `${submission.id}:${submission.status}` : ''

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('sqllab-theme', theme)
  }, [theme])

  useEffect(() => { localStorage.setItem('sqllab-page', page) }, [page])
  useEffect(() => { localStorage.setItem('sqllab-active-exercise', String(activeExercise.id)) }, [activeExercise.id])

  useEffect(() => {
    if (!submission) return
    const status = submission.status.toUpperCase()
    if (!['SUCCEEDED', 'ACCEPTED', 'PASSED', 'FAILED', 'ERROR'].includes(status)) return
    const noticeKey = `${submission.id}:${status}`
    if (notifiedSubmission.current === noticeKey) return
    notifiedSubmission.current = noticeKey
    if (['SUCCEEDED', 'ACCEPTED', 'PASSED'].includes(status)) toast.success('Correct answer! Your query passed.')
    else toast.error(submission.error_message || 'Your answer needs another look.')
  }, [submission])

  useEffect(() => {
    let mounted = true
    Promise.all([fetch(`${API}/lessons?status=PUBLISHED&limit=100`), fetch(`${API}/exercises?limit=200`)]).then(async ([lr, er]) => {
      if (!lr.ok || !er.ok) throw new Error('API unavailable')
      const [lj, ej] = await Promise.all([lr.json(), er.json()])
      if (!mounted) return
      if (Array.isArray(lj.data) && lj.data.length) setLessons(lj.data)
      if (Array.isArray(ej.data) && ej.data.length) {
        const list = ej.data as Exercise[]
        setExercises(list)
        const savedId = Number(localStorage.getItem('sqllab-active-exercise'))
        setActiveExercise(list.find((exercise) => exercise.id === savedId) || list[0]!)
        setSql('')
      }
      setApiOnline(true)
    }).catch(() => { if (mounted) setApiOnline(false) })
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    let mounted = true
    fetch(`${API}/exercises/${activeExercise.id}`).then((response) => response.json()).then((json) => { if (mounted && json.data) setExerciseDetails(json.data as ExerciseDetails) }).catch(() => { if (mounted) setExerciseDetails(undefined) })
    return () => { mounted = false }
  }, [activeExercise.id])

  useEffect(() => {
    if (!learner) { setProgress(emptyProgress); return }
    const learnerId = learner.id
    let mounted = true
    async function loadProgress() {
      try {
        const submissions: Submission[] = []
        for (let offset = 0; offset < 2000; offset += 100) {
          const response = await fetch(`${API}/submission?user_id=${learnerId}&limit=100&offset=${offset}`)
          if (!response.ok) throw new Error('Unable to load learner progress')
          const result = await response.json()
          const pageRows = Array.isArray(result.data) ? result.data as Submission[] : []
          submissions.push(...pageRows)
          if (pageRows.length < 100) break
        }
        const successful = submissions.filter((item) => ['SUCCEEDED', 'ACCEPTED', 'PASSED'].includes(item.status.toUpperCase()))
        const solved = new Set(successful.map((item) => item.exercise_id).filter((id): id is number => typeof id === 'number'))
        const runTimes = submissions.map((item) => item.execution_time_ms).filter((time): time is number => typeof time === 'number' && time > 0)
        const calendar = activityDays()
        const daily = new Map<string, number>()
        for (const item of submissions) if (item.created_at) { const key = new Date(item.created_at).toISOString().slice(0, 10); daily.set(key, (daily.get(key) || 0) + 1) }
        if (mounted) setProgress({ submitted: submissions.length, solved: solved.size, passRate: submissions.length ? Math.round(successful.length / submissions.length * 100) : 0, averageRunMs: runTimes.length ? Math.round(runTimes.reduce((sum, time) => sum + time, 0) / runTimes.length) : 0, activity: calendar.map(({ day }) => ({ day, count: daily.get(day) || 0 })) })
      } catch { if (mounted) setProgress(emptyProgress) }
    }
    void loadProgress()
    return () => { mounted = false }
  }, [learner?.id, completedSubmissionKey])

  useEffect(() => {
    if (!submission || ['PASSED', 'SUCCEEDED', 'ACCEPTED', 'FAILED', 'ERROR'].includes(submission.status.toUpperCase())) return
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`${API}/submission/status/${submission.id}`)
        const json = await response.json()
        if (json.data) setSubmission(json.data)
      } catch { /* Keep the queued state visible while the API reconnects. */ }
    }, 1600)
    return () => window.clearTimeout(timer)
  }, [submission])

  const filteredLessons = useMemo(() => lessons.filter((lesson) => `${lesson.title} ${lesson.description}`.toLowerCase().includes(search.toLowerCase())), [lessons, search])
  const nextExercise = useMemo(() => {
    const ordered = exercises.filter((exercise) => exercise.lesson_id === activeExercise.lesson_id).sort((a, b) => a.position - b.position)
    const index = ordered.findIndex((exercise) => exercise.id === activeExercise.id)
    if (index >= 0 && ordered[index + 1]) return ordered[index + 1]
    const fullIndex = exercises.findIndex((exercise) => exercise.id === activeExercise.id)
    return fullIndex >= 0 ? exercises[fullIndex + 1] : undefined
  }, [activeExercise.id, activeExercise.lesson_id, exercises])

  function chooseLesson(id: number) {
    setActiveLesson(id)
    const found = exercises.find((exercise) => exercise.lesson_id === id)
    if (found) { setActiveExercise(found); setSql(''); setSubmission(null) }
    if (found) setPage('workspace')
    setMobileOpen(false)
  }

  function chooseExercise(exercise: Exercise) {
    setActiveExercise(exercise)
    setSql('')
    setSubmission(null)
    setPage('workspace')
    setMobileOpen(false)
  }

  async function startLearning() {
    if (!learner) { setShowWelcome(true); return }
    const first = exercises[0]
    if (first) chooseExercise(first)
    else setPage('workspace')
  }

  async function authenticate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    try {
      if (authMode === 'signup') {
        const signupResponse = await fetch(`${API}/users`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.trim(), email: email.trim() }) })
        const signupJson = await signupResponse.json()
        if (!signupResponse.ok) throw new Error(signupJson.message || 'Could not create your learner profile.')
      }
      const response = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim() }) })
      const json = await response.json()
      if (!response.ok) throw new Error(json.message || (authMode === 'signup' ? 'Account created, but login failed. Try logging in.' : 'Could not log in.'))
      const account = json.user as Learner | undefined
      if (!account || typeof json.token !== 'string') throw new Error('The server returned an invalid login response.')
      setLearner(account); localStorage.setItem('sqllab-learner', JSON.stringify(account)); localStorage.setItem('sqllab-token', json.token); setShowWelcome(false)
      const first = exercises[0]
      if (first) chooseExercise(first)
    } catch (error) { window.alert(error instanceof Error ? error.message : 'The API could not be reached. Start the backend and try again.') }
    finally { setBusy(false) }
  }

  function signOut() {
    setLearner(null)
    localStorage.removeItem('sqllab-learner')
    localStorage.removeItem('sqllab-token')
  }

  async function runSql() {
    const terminalStatuses = ['SUCCEEDED', 'ACCEPTED', 'PASSED', 'FAILED', 'ERROR']
    if (busy || (submission && !terminalStatuses.includes(submission.status.toUpperCase()))) return
    if (!learner) { setShowWelcome(true); return }
    setBusy(true); setSubmission(null)
    try {
      const response = await fetch(`${API}/submission`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId: learner.id, exerciseId: activeExercise.id, submittedSql: sql }) })
      const json = await response.json()
      if (!response.ok) throw new Error(json.message || 'Submission failed.')
      setSubmission(json.data || { id: json.submissionId, status: json.status })
    } catch (error) { setSubmission({ id: 'local-error', status: 'ERROR', error_message: error instanceof Error ? error.message : 'Could not reach the SQL runner.' }) }
    finally { setBusy(false) }
  }

  const sidebarItem = (active: boolean) => `flex h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition ${sidebarCollapsed ? 'md:justify-center md:px-0' : ''} ${active ? 'bg-violet-50 text-violet-800 dark:bg-violet-950 dark:text-violet-200' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'}`

  return <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
    {mobileOpen && <button className="fixed inset-0 z-20 bg-slate-950/45 md:hidden" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <aside className={`fixed inset-y-0 left-0 z-30 flex ${sidebarCollapsed ? 'w-60 md:w-20' : 'w-60'} flex-col border-r border-slate-200 bg-white px-4 py-5 shadow-sm transition-all duration-200 dark:border-slate-800 dark:bg-slate-900 ${mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}>
      <div className={`flex h-9 items-center ${sidebarCollapsed ? 'md:justify-center' : 'justify-between'}`}><a href="#top" className="flex items-center gap-2 font-heading text-xl font-extrabold tracking-tight text-slate-900 dark:text-white"><span className="grid size-8 place-items-center rounded-xl bg-violet-700 text-white shadow-md shadow-violet-900/20"><Icon name="terminal" size={18}/></span><span className={sidebarCollapsed ? 'md:hidden' : ''}>sql<span className="font-medium text-slate-500 dark:text-slate-300">labs</span></span></a><button className={`hidden size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-violet-700 dark:hover:bg-slate-800 md:grid ${sidebarCollapsed ? 'md:ml-0' : ''}`} aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setSidebarCollapsed(!sidebarCollapsed)}><Icon name="menu" size={17}/></button><button className="grid size-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 md:hidden" aria-label="Close sidebar" onClick={() => setMobileOpen(false)}><Icon name="close" size={18}/></button></div>
      <div className={`mb-3 mt-10 px-2 text-[10px] font-bold tracking-[.15em] text-slate-500 ${sidebarCollapsed ? 'md:hidden' : ''}`}>LEARN</div>
      <nav className="grid gap-1">
        <button className={sidebarItem(page === 'overview')} title="Overview" onClick={() => { setPage('overview'); setMobileOpen(false) }}><Icon name="grid"/><span className={sidebarCollapsed ? 'md:hidden' : ''}>Overview</span></button>
        <button className={sidebarItem(page === 'learning')} title="Learning path" onClick={() => { setPage('learning'); setMobileOpen(false) }}><Icon name="book"/><span className={sidebarCollapsed ? 'md:hidden' : ''}>Learning path</span></button>
        <button className={sidebarItem(page === 'workspace')} title="SQL playground" onClick={() => { if (exercises[0]) chooseExercise(activeExercise || exercises[0]); else setPage('workspace'); setMobileOpen(false) }}><Icon name="terminal"/><span className={sidebarCollapsed ? 'md:hidden' : ''}>SQL playground</span></button>
        <button className={sidebarItem(page === 'cheatsheet')} title="SQL cheat sheet" onClick={() => { setPage('cheatsheet'); setMobileOpen(false) }}><Icon name="book"/><span className={sidebarCollapsed ? 'md:hidden' : ''}>SQL cheat sheet</span></button>
        <button className={sidebarItem(page === 'blogs')} title="SQL articles" onClick={() => { setPage('blogs'); setMobileOpen(false) }}><Icon name="chart"/><span className={sidebarCollapsed ? 'md:hidden' : ''}>SQL articles</span></button>
      </nav>
      <div className="mt-auto"><div className={`mb-4 flex items-center gap-3 rounded-xl border border-violet-100 bg-violet-50 p-3 dark:border-violet-900 dark:bg-violet-950/50 ${sidebarCollapsed ? 'md:justify-center md:px-0' : ''}`}><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white text-orange-500 dark:bg-slate-800">✦</span><span className={sidebarCollapsed ? 'md:hidden' : ''}><b className="block text-xs text-slate-800 dark:text-slate-100">A little SQL, daily.</b><small className="text-xs text-slate-600 dark:text-slate-300">Small steps add up fast.</small></span></div><button onClick={() => learner ? signOut() : (setAuthMode('signup'), setShowWelcome(true))} className={`flex w-full items-center gap-3 border-t border-slate-200 pt-4 text-left dark:border-slate-700 ${sidebarCollapsed ? 'md:justify-center' : ''}`}><span className="grid size-9 shrink-0 place-items-center rounded-full bg-violet-100 text-sm font-bold text-violet-800 dark:bg-violet-950 dark:text-violet-200">{learner?.name?.[0]?.toUpperCase() || 'Y'}</span><span className={`min-w-0 flex-1 ${sidebarCollapsed ? 'md:hidden' : ''}`}><b className="block truncate text-sm text-slate-800 dark:text-slate-100">{learner?.name || 'Your profile'}</b><small className="block truncate text-xs text-slate-600 dark:text-slate-300">{learner?.email || 'Create account'}</small></span><span className={`text-xs text-slate-500 ${sidebarCollapsed ? 'md:hidden' : ''}`}>{learner ? 'Log out' : 'Join'}</span></button></div>
    </aside>
    <main className={`min-h-screen min-w-0 transition-[margin] duration-200 ${sidebarCollapsed ? 'md:ml-20' : 'md:ml-60'}`}>
      <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/90 sm:px-7"><div className="flex items-center gap-3"><button className="grid size-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open sidebar"><Icon name="menu"/></button><div className="text-xs text-slate-500 dark:text-slate-400">SQL Labs <span className="px-2 text-slate-300">/</span><b className="font-semibold text-slate-800 dark:text-slate-100">{page === 'overview' ? 'Overview' : page === 'learning' ? 'Learning path' : page === 'workspace' ? activeExercise.title : page === 'cheatsheet' ? 'SQL cheat sheet' : 'SQL articles'}</b></div></div><div className="flex items-center gap-3"><span className="hidden items-center gap-2 text-xs text-slate-600 dark:text-slate-300 sm:flex"><i className={`size-1.5 rounded-full ${apiOnline ? 'bg-emerald-500' : 'bg-amber-500'}`}/>{apiOnline ? 'Connected' : 'Demo mode'}</span><button aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} className="grid size-9 place-items-center rounded-lg border border-slate-200 bg-white text-violet-700 transition hover:bg-violet-50 dark:border-slate-700 dark:bg-slate-800 dark:text-violet-200 dark:hover:bg-slate-700"><Icon name={theme === 'light' ? 'moon' : 'sun'} size={16}/></button><button onClick={() => learner ? signOut() : (setAuthMode('signup'), setShowWelcome(true))} className="grid size-8 place-items-center rounded-full bg-violet-100 text-xs font-bold text-violet-800 dark:bg-violet-950 dark:text-violet-200" title={learner ? 'Log out' : 'Create account'}>{learner?.name?.[0]?.toUpperCase() || 'Y'}</button></div></header>
      <div className="mx-auto w-full max-w-[1600px] px-4 pb-4 pt-6 sm:px-7 lg:px-9">{page === 'workspace' ? <WorkspacePage exercise={activeExercise} nextExercise={nextExercise} details={exerciseDetails} sql={sql} setSql={setSql} busy={busy} submission={submission} runSql={() => void runSql()} onBack={() => setPage('overview')} onNext={chooseExercise}/> : page === 'learning' ? <LearningPathPage lessons={lessons} exercises={exercises} onBack={() => setPage('overview')} onChoose={chooseExercise}/> : page === 'cheatsheet' || page === 'blogs' ? <ResourcePage page={page} onBack={() => setPage('overview')}/> : <OverviewPage lessons={lessons} exercises={exercises} filteredLessons={filteredLessons} activeLesson={activeLesson} search={search} setSearch={setSearch} startLearning={() => void startLearning()} chooseLesson={chooseLesson} chooseExercise={chooseExercise} openResource={setPage} openLearningPath={() => setPage('learning')} progress={progress} learnerName={learner?.name}/>}<SiteFooter/></div>
+    </main>
    {showWelcome && <WelcomeModal mode={authMode} name={name} email={email} busy={busy} setName={setName} setEmail={setEmail} onModeChange={setAuthMode} onClose={() => setShowWelcome(false)} onSubmit={(event) => void authenticate(event)}/>}
    <ToastContainer position="bottom-right" autoClose={4200} theme={theme} newestOnTop/>
  </div>
}

export default App
