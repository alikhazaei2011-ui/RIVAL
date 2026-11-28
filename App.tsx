import { useEffect, useState } from 'react'
import { supabase, isSupabaseConfigured } from './supabase'
import { Activity, Check, LogIn, LogOut, Plus, RefreshCw, Swords, Trash2, Users } from 'lucide-react'

type Room = { id: string; invite_code: string; title: string }
type Profile = { id: string; display_name: string }
type Task = { id: string; title: string; category: string; points: number; completed_at: string | null; user_id: string }
const fa = (n: number) => n.toLocaleString('fa-IR')
const today = () => new Date().toISOString().slice(0, 10)

export default function App() {
  const [session, setSession] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [room, setRoom] = useState<Room | null>(null)
  const [members, setMembers] = useState<Profile[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [code, setCode] = useState('')
  const [taskTitle, setTaskTitle] = useState('')
  const [category, setCategory] = useState('سلامتی')
  const [points, setPoints] = useState(10)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [tab, setTab] = useState<'home'|'activities'|'competition'>('home')

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false) })
    const { data } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); setRoom(null); setTasks([]) })
    return () => data.subscription.unsubscribe()
  }, [])

  const loadRoom = async () => {
    if (!supabase || !session?.user) return
    const { data: memberships, error } = await supabase.from('rival_room_members').select('room_id').eq('user_id', session.user.id)
    if (error) { setMessage(error.message); return }
    if (!memberships?.length) { setRoom(null); return }
    const { data: rooms, error: roomError } = await supabase.from('rival_rooms').select('id,invite_code,title').eq('id', memberships[0].room_id).maybeSingle()
    if (roomError) { setMessage(roomError.message); return }
    setRoom(rooms)
  }

  const loadShared = async (roomId: string) => {
    if (!supabase) return
    const { data: rows, error } = await supabase.from('rival_activities').select('id,title,category,points,completed_at,user_id').eq('room_id', roomId).order('created_at', { ascending: false })
    if (error) setMessage(error.message); else setTasks(rows || [])
    const { data: links } = await supabase.from('rival_room_members').select('user_id').eq('room_id', roomId)
    if (links?.length) {
      const { data: people } = await supabase.from('rival_profiles').select('id,display_name').in('id', links.map(x => x.user_id))
      setMembers(people || [])
    }
  }

  useEffect(() => { if (session?.user) loadRoom() }, [session?.user?.id])
  useEffect(() => {
    if (!room || !supabase) return
    loadShared(room.id)
    const channel = supabase.channel('rival-room-' + room.id).on('postgres_changes', { event: '*', schema: 'public', table: 'rival_activities', filter: 'room_id=eq.' + room.id }, () => loadShared(room.id)).subscribe()
    return () => { supabase?.removeChannel(channel) }
  }, [room?.id])

  const sendCode = async () => {
    if (!supabase || !email.trim()) return
    setBusy(true); setMessage('')
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true },
    })
    if (error) setMessage(error.message)
    else { setOtpSent(true); setMessage('کد ورود به ایمیلت فرستاده شد. پوشه Spam را هم بررسی کن.') }
    setBusy(false)
  }

  const verifyCode = async () => {
    if (!supabase || !email.trim() || otp.trim().length < 6) return
    setBusy(true); setMessage('')
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim(),
      token: otp.trim(),
      type: 'email',
    })
    if (error) setMessage('کد درست نیست یا منقضی شده؛ دوباره بررسی کن.')
    setBusy(false)
  }

  const createRoom = async () => {
    if (!supabase) return
    setBusy(true); const { error } = await supabase.rpc('create_rival_room', { room_title: 'رقابت دونفره' })
    if (error) setMessage(error.message); else { await loadRoom(); setMessage('رقابت ساخته شد؛ کد دعوت را برای نفر دوم بفرست.') }
    setBusy(false)
  }
  const joinRoom = async () => {
    if (!supabase) return
    setBusy(true); const { error } = await supabase.rpc('join_rival_room', { code: code.trim().toUpperCase() })
    if (error) setMessage(error.message); else { setCode(''); await loadRoom(); setMessage('با موفقیت به رقابت پیوستی.') }
    setBusy(false)
  }
  const addTask = async () => {
    if (!supabase || !room || !session?.user || !taskTitle.trim()) return
    setBusy(true)
    const { error } = await supabase.from('rival_activities').insert({ room_id: room.id, user_id: session.user.id, title: taskTitle.trim(), category, points })
    if (error) setMessage(error.message); else { setTaskTitle(''); await loadShared(room.id); setMessage('فعالیت برای هر دو بازیکن ثبت شد.') }
    setBusy(false)
  }
  const completeTask = async (task: Task) => {
    if (!supabase || task.user_id !== session?.user?.id || task.completed_at) return
    const { error } = await supabase.from('rival_activities').update({ completed_at: new Date().toISOString() }).eq('id', task.id)
    if (error) setMessage(error.message); else if (room) await loadShared(room.id)
  }
  const deleteTask = async (task: Task) => {
    if (!supabase || task.user_id !== session?.user?.id) return
    const { error } = await supabase.from('rival_activities').delete().eq('id', task.id)
    if (error) setMessage(error.message); else if (room) await loadShared(room.id)
  }

  const score = (userId: string) => tasks.filter(t => t.user_id === userId && t.completed_at && t.completed_at.slice(0,10) === today()).reduce((s,t) => s+t.points,0)
  const myScore = session?.user ? score(session.user.id) : 0
  const other = members.find(m => m.id !== session?.user?.id)
  const otherScore = other ? score(other.id) : 0

  if (loading) return <div className="app-shell"><main className="main-content"><h2>RIVAL</h2><p>در حال بارگذاری…</p></main></div>
  if (!isSupabaseConfigured || !supabase) return <div className="app-shell"><main className="main-content"><h1>اتصال آنلاین تنظیم نشده</h1><p>تنظیمات Supabase در نسخه منتشرشده پیدا نشد. Secrets گیت‌هاب و اجرای مجدد Deploy باید بررسی شود.</p></main></div>

  return <div className="app-shell">
    <header className="topbar"><a className="brand" href="#home"><span className="brand-mark"><Swords size={19}/></span><span><b>RIVAL</b><small> BECOME BETTER.</small></span></a>{session && <button className="icon-button" onClick={() => supabase?.auth.signOut()} aria-label="خروج"><LogOut size={18}/></button>}</header>
    <main className="main-content">
      {!session ? <section className="auth-layout">
        <div className="auth-intro">
          <div className="auth-emblem"><Swords size={30}/></div>
          <div className="eyebrow">TWO PLAYERS · ONE RIVALRY</div>
          <h1>رقابتت رو <span>شروع کن.</span></h1>
          <p>بدون رمز عبور؛ فقط ایمیلت رو وارد کن و با کدی که برات می‌فرستیم وارد شو.</p>
          <div className="auth-points"><span><Check size={15}/> ورود امن با کد ایمیل</span><span><Check size={15}/> پیشرفت مشترک</span><span><Check size={15}/> رقابت دونفره</span></div>
        </div>
        <article className="glass-panel auth-card">
          <div className="auth-card-heading"><span>{otpSent?'کد تأیید رو وارد کن':'ورود یا ساخت حساب'}</span><small>{otpSent?'کد ۶ رقمی ارسال‌شده به ایمیلت رو بنویس':'برای شروع فقط به آدرس ایمیلت نیاز داری'}</small></div>
          <label htmlFor="rival-email">آدرس ایمیل</label>
          <input id="rival-email" className="auth-input" type="email" dir="ltr" autoComplete="email" value={email} onChange={e=>{setEmail(e.target.value);if(otpSent){setOtpSent(false);setOtp('')}}} placeholder="you@example.com" disabled={otpSent}/>
          {otpSent && <>
            <label htmlFor="rival-otp">کد ۶ رقمی</label>
            <input id="rival-otp" className="auth-input otp-input" type="text" inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={6} value={otp} onChange={e=>setOtp(e.target.value.replace(/\\D/g,'').slice(0,6))} placeholder="••••••" />
          </>}
          {!otpSent
            ? <button className="primary-button submit-button auth-submit" disabled={busy || !email.trim() || !email.includes('@')} onClick={sendCode}>{busy?'در حال ارسال کد…':'ارسال کد ورود به ایمیل'} <LogIn size={17}/></button>
            : <>
              <button className="primary-button submit-button auth-submit" disabled={busy || otp.trim().length!==6} onClick={verifyCode}>{busy?'در حال بررسی…':'تأیید کد و ورود'} <Check size={17}/></button>
              <button className="text-link auth-resend" disabled={busy} onClick={sendCode}>ارسال دوباره کد</button>
              <button className="text-link auth-resend" disabled={busy} onClick={()=>{setOtpSent(false);setOtp('');setMessage('')}}>تغییر ایمیل</button>
            </>}
          <p className="auth-switch-note">کد فقط برای ورود به حساب خودت استفاده می‌شه؛ اون رو در اختیار کسی نذار.</p>
        </article>
      </section>
      : <>
        <section className="welcome-row"><div><div className="eyebrow"><span className="pulse-dot"/> LIVE TWO-PLAYER CHALLENGE</div><h1>سلام، <span>بازیکن</span>.</h1><p>حساب: {session.user.email}</p></div></section>
        {!room ? <article className="glass-panel full-panel"><h3>شروع رقابت دونفره</h3><p>یک نفر رقابت را بسازد و کد را برای نفر دوم بفرستد.</p><button className="primary-button submit-button" disabled={busy} onClick={createRoom}><Plus size={17}/> ساخت رقابت و دریافت کد</button><div className="section-title"><h3>یا با کد دعوت وارد شو</h3></div><input value={code} onChange={e=>setCode(e.target.value)} placeholder="کد دعوت" dir="ltr" style={{textTransform:'uppercase'}}/><button className="primary-button submit-button" disabled={busy || code.trim().length<4} onClick={joinRoom}><Users size={17}/> پیوستن به رقابت</button></article>
        : <>
          <article className="glass-panel full-panel"><div className="section-title"><div><h3>{room.title}</h3><p>کد دعوت را فقط با رقیبت به اشتراک بگذار.</p></div><button className="text-link" onClick={()=>navigator.clipboard?.writeText(room.invite_code)}>کپی کد</button></div><div className="streak-number" dir="ltr">{room.invite_code}</div><p>{members.length}/2 بازیکن عضو هستند</p><button className="text-link" onClick={()=>loadShared(room.id)}><RefreshCw size={15}/> تازه‌سازی</button></article>
          <div className="activity-stats"><div className="glass-panel"><span>امتیاز امروز شما</span><b>{fa(myScore)}</b></div><div className="glass-panel"><span>امتیاز رقیب</span><b>{other?fa(otherScore):'—'}</b></div></div>
          <div className="bottom-nav" style={{position:'static',margin:'16px 0'}}>{(['home','activities','competition'] as const).map(x=><button className="nav-item" onClick={()=>setTab(x)} key={x}>{x==='home'?'خانه':x==='activities'?'فعالیت‌ها':'رقابت'}</button>)}</div>
          {tab==='activities' || tab==='home' ? <article className="glass-panel full-panel"><div className="section-title"><div><h3>فعالیت‌های مشترک</h3><p>تغییرات روی گوشی هر دو نفر به‌روز می‌شود.</p></div></div><label>عنوان فعالیت</label><input value={taskTitle} onChange={e=>setTaskTitle(e.target.value)} placeholder="مثلاً ۳۰ دقیقه مطالعه"/><label>دسته‌بندی</label><select value={category} onChange={e=>setCategory(e.target.value)}><option>سلامتی</option><option>یادگیری</option><option>ورزش</option><option>ذهن و تمرکز</option><option>نظم شخصی</option><option>سایر</option></select><label>امتیاز</label><div className="points-picker"><button onClick={()=>setPoints(p=>Math.max(1,p-5))}>−</button><strong>{fa(points)}</strong><button onClick={()=>setPoints(p=>Math.min(100,p+5))}>+</button></div><button className="primary-button submit-button" disabled={busy||!taskTitle.trim()} onClick={addTask}><Plus size={17}/> افزودن فعالیت</button><div className="task-list">{tasks.map(t=><div className="task-row" key={t.id}><button className="task-check" disabled={!!t.completed_at||t.user_id!==session.user.id} onClick={()=>completeTask(t)}>{t.completed_at?<Check size={15}/>:<Activity size={16}/>}</button><div className="task-copy"><b>{t.title}</b><small>{members.find(m=>m.id===t.user_id)?.display_name||'بازیکن'} · {t.category} · {fa(t.points)} امتیاز</small></div>{t.completed_at?<span className="task-points">انجام شد</span>:null}{t.user_id===session.user.id&&<button className="delete-task" onClick={()=>deleteTask(t)}><Trash2 size={15}/></button>}</div>)}</div></article> : <article className="glass-panel full-panel"><h3>جدول امتیاز امروز</h3><div className="rank-row"><b>{members.find(m=>m.id===session.user.id)?.display_name||'شما'}</b><strong>{fa(myScore)}</strong></div><div className="rank-row"><b>{other?.display_name||'در انتظار نفر دوم'}</b><strong>{other?fa(otherScore):'—'}</strong></div></article>}
        </>}
      </>}
      {message && <p className="local-warning" role="status">{message}</p>}
      <footer className="footer-note"><span>RIVAL / ONLINE</span><span>پیشرفت واقعی، امتیاز واقعی.</span></footer>
    </main>
  </div>
}
