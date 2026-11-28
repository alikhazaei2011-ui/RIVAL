import { useEffect, useState } from 'react'
import { supabase, isSupabaseConfigured } from './supabase'
import { Activity, Check, LogIn, LogOut, Plus, RefreshCw, Swords, Trash2, Users, PlayCircle, ExternalLink, Video, Trophy } from 'lucide-react'

type Room = { id: string; invite_code: string; title: string }
type Profile = { id: string; display_name: string }
type Task = { id: string; title: string; category: string; points: number; completed_at: string | null; user_id: string }
type RivalVideo = { id: string; title: string; duration: string; description: string; youtube_url: string; points: number; user_id: string }
type VideoCompletion = { video_id: string; user_id: string; completed_at: string }
const fa = (n: number) => n.toLocaleString('fa-IR')
const today = () => new Date().toISOString().slice(0, 10)

export default function App() {
  const [session, setSession] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [room, setRoom] = useState<Room | null>(null)
  const [members, setMembers] = useState<Profile[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [code, setCode] = useState('')
  const [taskTitle, setTaskTitle] = useState('')
  const [category, setCategory] = useState('سلامتی')
  const [points, setPoints] = useState(10)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [inviteModal, setInviteModal] = useState<Room | null>(null)
  const [tab, setTab] = useState<'home'|'activities'|'competition'|'videos'>('home')
  const [videos, setVideos] = useState<RivalVideo[]>([])
  const [videoCompletions, setVideoCompletions] = useState<VideoCompletion[]>([])
  const [videoTitle, setVideoTitle] = useState('')
  const [videoDuration, setVideoDuration] = useState('')
  const [videoDescription, setVideoDescription] = useState('')
  const [videoUrl, setVideoUrl] = useState('')
  const [videoPoints, setVideoPoints] = useState(10)

  useEffect(() => {
    if (!supabase) { setLoading(false); return }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false) })
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next)
      if (event === 'SIGNED_OUT') {
        setRoom(null)
        setMembers([])
        setTasks([])
        setInviteModal(null)
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const loadRoom = async (): Promise<Room | null> => {
    if (!supabase || !session?.user) return null
    const { data: memberships, error } = await supabase.from('rival_room_members').select('room_id').eq('user_id', session.user.id)
    if (error) throw error
    if (!memberships?.length) return null
    const { data: foundRoom, error: roomError } = await supabase.from('rival_rooms').select('id,invite_code,title').eq('id', memberships[0].room_id).maybeSingle()
    if (roomError) throw roomError
    setRoom(foundRoom)
    return foundRoom
  }

  const loadShared = async (roomId: string) => {
    if (!supabase) return
    const { data: rows, error } = await supabase.from('rival_activities').select('id,title,category,points,completed_at,user_id').eq('room_id', roomId).order('created_at', { ascending: false })
    if (error) setMessage(error.message); else setTasks(rows || [])
    const { data: videoRows, error: videoError } = await supabase.from('rival_videos').select('id,title,duration,description,youtube_url,points,user_id').eq('room_id', roomId).order('created_at', { ascending: false })
    if (!videoError) setVideos(videoRows || [])
    const { data: completionRows } = await supabase.from('rival_video_completions').select('video_id,user_id,completed_at').in('video_id', (videoRows || []).map((v:any) => v.id))
    setVideoCompletions(completionRows || [])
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
    const channel = supabase.channel('rival-room-' + room.id).on('postgres_changes', { event: '*', schema: 'public', table: 'rival_activities', filter: 'room_id=eq.' + room.id }, () => loadShared(room.id)).on('postgres_changes', { event: '*', schema: 'public', table: 'rival_videos', filter: 'room_id=eq.' + room.id }, () => loadShared(room.id)).on('postgres_changes', { event: '*', schema: 'public', table: 'rival_video_completions' }, () => loadShared(room.id)).subscribe()
    return () => { supabase?.removeChannel(channel) }
  }, [room?.id])

  const signInWithGoogle = async () => {
    if (!supabase) return
    setBusy(true); setMessage('')
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + window.location.pathname },
    })
    if (error) { setMessage(error.message); setBusy(false) }
  }

  const createRoom = async () => {
    if (!supabase || busy) return
    setBusy(true)
    setMessage('در حال ساخت رقابت…')
    try {
      const { data, error } = await supabase.rpc('create_rival_room', { room_title: 'رقابت دونفره' })
      if (error) throw error

      // The updated RPC returns the complete room payload, including invite_code.
      const returned = Array.isArray(data) ? data[0] : data
      let created: Room | null = null

      if (returned && typeof returned === 'object' && returned.id && returned.invite_code) {
        created = { id: returned.id, invite_code: returned.invite_code, title: returned.title || 'رقابت دونفره' }
        setRoom(created)
      } else {
        // Backward compatibility with the earlier UUID-returning SQL function.
        created = await loadRoom()
        const roomId = typeof returned === 'string' ? returned : returned?.room_id || returned?.id
        if (!created && roomId) {
          const { data: found, error: fetchError } = await supabase
            .from('rival_rooms')
            .select('id,invite_code,title')
            .eq('id', roomId)
            .maybeSingle()
          if (fetchError) throw fetchError
          if (found) { created = found; setRoom(found) }
        }
      }

      if (!created) throw new Error('تابع ساخت رقابت پاسخ معتبر نداد. فایل supabase-schema.sql را در SQL Editor اجرا کن.')
      setMessage('')
      setInviteModal(created)
    } catch (error: any) {
      setMessage('ساخت رقابت ناموفق بود: ' + (error?.message || 'خطای نامشخص'))
    } finally {
      setBusy(false)
    }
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
  const addVideo = async () => {
    if (!supabase || !room || !session?.user || !videoTitle.trim() || !videoDuration.trim() || !videoUrl.trim()) return
    if (!/^https?:\\/\\/(www\\.)?(youtube\\.com|youtu\\.be)\\//i.test(videoUrl.trim())) { setMessage('لینک باید مربوط به یوتیوب باشد.'); return }
    setBusy(true)
    const { error } = await supabase.from('rival_videos').insert({ room_id: room.id, user_id: session.user.id, title: videoTitle.trim(), duration: videoDuration.trim(), description: videoDescription.trim(), youtube_url: videoUrl.trim(), points: videoPoints })
    if (error) setMessage(error.message); else { setVideoTitle(''); setVideoDuration(''); setVideoDescription(''); setVideoUrl(''); setVideoPoints(10); await loadShared(room.id); setMessage('ویدیو اضافه شد.') }
    setBusy(false)
  }
  const toggleVideoComplete = async (video: RivalVideo) => {
    if (!supabase || !session?.user || !room) return
    const existing = videoCompletions.find(c => c.video_id === video.id && c.user_id === session.user.id)
    setBusy(true)
    const result = existing
      ? await supabase.from('rival_video_completions').delete().eq('video_id', video.id).eq('user_id', session.user.id)
      : await supabase.from('rival_video_completions').insert({ video_id: video.id, user_id: session.user.id })
    if (result.error) setMessage(result.error.message); else await loadShared(room.id)
    setBusy(false)
  }
  const deleteVideo = async (video: RivalVideo) => {
    if (!supabase || video.user_id !== session?.user?.id || !room) return
    const { error } = await supabase.from('rival_videos').delete().eq('id', video.id)
    if (error) setMessage(error.message); else await loadShared(room.id)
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
  const videoScore = (userId: string) => videos.filter(v => videoCompletions.some(c => c.video_id === v.id && c.user_id === userId)).reduce((sum, v) => sum + v.points, 0)
  const myScore = session?.user ? score(session.user.id) + videoScore(session.user.id) : 0
  const other = members.find(m => m.id !== session?.user?.id)
  const otherScore = other ? score(other.id) + videoScore(other.id) : 0
  const myVideoScore = session?.user ? videoScore(session.user.id) : 0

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
          <p>با حساب گوگل خودت وارد شو و رقابت دونفره‌ات رو شروع کن.</p>
          <div className="auth-points"><span><Check size={15}/> ورود امن با Google</span><span><Check size={15}/> پیشرفت مشترک</span><span><Check size={15}/> رقابت دونفره</span></div>
        </div>
        <article className="glass-panel auth-card">
          <div className="auth-card-heading"><span>ورود یا ساخت حساب</span><small>حساب گوگل خودت رو انتخاب کن</small></div>
          <button className="primary-button submit-button auth-submit" disabled={busy} onClick={signInWithGoogle}>
            {busy?'در حال انتقال به گوگل…':'ادامه با Google'} <LogIn size={17}/>
          </button>
          <p className="auth-switch-note">با انتخاب حساب گوگل، بدون ساخت رمز جداگانه وارد RIVAL می‌شی.</p>
        </article>
      </section>
      : <>
        <section className="welcome-row"><div><div className="eyebrow"><span className="pulse-dot"/> LIVE TWO-PLAYER CHALLENGE</div><h1>سلام، <span>بازیکن</span>.</h1><p>حساب: {session.user.email}</p></div></section>
        {!room ? <article className="glass-panel full-panel" style={{padding:24,borderRadius:24,background:'linear-gradient(145deg,rgba(124,92,255,.13),rgba(22,25,40,.72))'}}>
          <div style={{textAlign:'center',padding:'12px 4px 22px'}}>
            <div style={{width:64,height:64,borderRadius:20,margin:'0 auto 16px',display:'grid',placeItems:'center',background:'rgba(139,112,255,.18)',border:'1px solid rgba(164,143,255,.3)'}}><Swords size={29}/></div>
            <div className="eyebrow">YOUR NEXT CHALLENGE</div><h2 style={{margin:'10px 0'}}>رقابت دونفره‌ات رو بساز</h2>
            <p style={{maxWidth:330,margin:'0 auto',lineHeight:1.9,opacity:.75}}>یک رقابت اختصاصی بساز، کدش رو برای دوستت بفرست و پیشرفت‌هاتون رو کنار هم ببینید.</p>
          </div>
          <button className="primary-button submit-button" disabled={busy} onClick={createRoom}><Plus size={17}/> {busy?'در حال ساخت رقابت…':'ساخت رقابت و دریافت کد دعوت'}</button>
          <div style={{display:'flex',alignItems:'center',gap:12,margin:'22px 0',opacity:.55}}><span style={{height:1,background:'currentColor',flex:1}}/><small>یا با کد دوستت وارد شو</small><span style={{height:1,background:'currentColor',flex:1}}/></div>
          <input className="invite-code-input" value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="کد دعوت را اینجا وارد کن" dir="ltr" autoComplete="off"/>
          <button className="primary-button submit-button" disabled={busy || code.trim().length<4} onClick={joinRoom}><Users size={17}/> پیوستن به رقابت</button>
        </article>
        : <>
          <article className="glass-panel full-panel" style={{padding:22,borderRadius:24,background:'linear-gradient(135deg,rgba(124,92,255,.2),rgba(20,24,38,.78))'}}>
            <div className="eyebrow">PRIVATE MATCH · TWO PLAYERS</div>
            <div className="section-title"><div><h3>{room.title}</h3><p>کد اختصاصی رقابتت؛ برای دوستت بفرست.</p></div><button className="text-link" onClick={()=>{navigator.clipboard?.writeText(room.invite_code);setMessage('کد دعوت کپی شد.')}}>کپی کد</button></div>
            <div className="streak-number" dir="ltr" style={{textAlign:'center',fontSize:32,letterSpacing:5,padding:'18px 12px',margin:'14px 0',borderRadius:16,background:'rgba(0,0,0,.2)',border:'1px dashed rgba(170,150,255,.45)'}}>{room.invite_code}</div>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><p style={{margin:0}}>{members.length}/2 بازیکن عضو هستند</p><button className="text-link" onClick={()=>loadShared(room.id)}><RefreshCw size={15}/> تازه‌سازی</button></div>
          </article>
          <div className="activity-stats"><div className="glass-panel"><span>امتیاز امروز شما</span><b>{fa(myScore)}</b></div><div className="glass-panel"><span>امتیاز رقیب</span><b>{other?fa(otherScore):'—'}</b></div></div>
          <div className="bottom-nav" style={{position:'static',margin:'16px 0'}}>{(['home','activities','videos','competition'] as const).map(x=><button className={'nav-item'+(tab===x?' active':'')} onClick={()=>setTab(x)} key={x}>{x==='home'?'خانه':x==='activities'?'فعالیت‌ها':x==='videos'?'ویدئوها':'رقابت'}</button>)}</div>
          {tab==='videos' ? <article className="glass-panel full-panel"><div className="section-title"><div><h3>ویدئوهای رقابت</h3><p>ویدیوها رو اضافه کن و با تماشاشون امتیاز بگیر.</p></div><Video size={20}/></div><div className="video-form"><label>عنوان ویدیو</label><input value={videoTitle} onChange={e=>setVideoTitle(e.target.value)} placeholder="عنوان ویدیو را وارد کن"/><div className="video-form-grid"><div><label>مدت زمان</label><input value={videoDuration} onChange={e=>setVideoDuration(e.target.value)} placeholder="مثلاً ۱۲:۳۰"/></div><div><label>امتیاز ویدیو</label><div className="points-picker"><button onClick={()=>setVideoPoints(p=>Math.max(0,p-5))}>−</button><strong>{fa(videoPoints)}</strong><button onClick={()=>setVideoPoints(p=>Math.min(1000,p+5))}>+</button></div></div></div><label>توضیح کوتاه (اختیاری)</label><input value={videoDescription} onChange={e=>setVideoDescription(e.target.value)} placeholder="این ویدیو درباره چیست؟"/><label>لینک یوتیوب</label><input value={videoUrl} onChange={e=>setVideoUrl(e.target.value)} placeholder="https://youtube.com/..." dir="ltr"/><button className="primary-button submit-button" disabled={busy||!videoTitle.trim()||!videoDuration.trim()||!videoUrl.trim()} onClick={addVideo}><Plus size={17}/> افزودن ویدیو</button></div><div className="video-list">{videos.length===0?<div className="vito-empty"><PlayCircle size={34}/><h3>هنوز ویدیویی اضافه نشده</h3><p>عنوان، زمان، امتیاز و لینک یوتیوب ویدیو را وارد کن.</p></div>:videos.map(video=>{const done=videoCompletions.some(c=>c.video_id===video.id&&c.user_id===session.user.id);return <div className="video-card" key={video.id}><div className="video-card-top"><div className="video-play-icon"><PlayCircle size={22}/></div><div className="video-card-copy"><b>{video.title}</b><small>{video.duration} · {fa(video.points)} امتیاز</small></div><a className="video-open" href={video.youtube_url} target="_blank" rel="noreferrer" aria-label="تماشا در یوتیوب"><ExternalLink size={17}/></a></div>{video.description&&<p>{video.description}</p>}<div className="video-card-bottom"><label className="video-done-check"><input type="checkbox" checked={done} onChange={()=>toggleVideoComplete(video)} disabled={busy}/><span>تماشا کردم</span></label>{done?<strong className="video-earned"><Trophy size={14}/> +{fa(video.points)}</strong>:<span className="video-points">{fa(video.points)} امتیاز</span>}{video.user_id===session.user.id&&<button className="delete-task" onClick={()=>deleteVideo(video)}><Trash2 size={15}/></button>}</div></div>})}</div><div className="video-total"><span>امتیاز گرفته‌شده از ویدیوها</span><b>{fa(myVideoScore)}</b></div></article> : tab==='activities' || tab==='home' ? <article className="glass-panel full-panel"><div className="section-title"><div><h3>فعالیت‌های مشترک</h3><p>تغییرات روی گوشی هر دو نفر به‌روز می‌شود.</p></div></div><label>عنوان فعالیت</label><input value={taskTitle} onChange={e=>setTaskTitle(e.target.value)} placeholder="مثلاً ۳۰ دقیقه مطالعه"/><label>دسته‌بندی</label><select value={category} onChange={e=>setCategory(e.target.value)}><option>سلامتی</option><option>یادگیری</option><option>ورزش</option><option>ذهن و تمرکز</option><option>نظم شخصی</option><option>سایر</option></select><label>امتیاز</label><div className="points-picker"><button onClick={()=>setPoints(p=>Math.max(1,p-5))}>−</button><strong>{fa(points)}</strong><button onClick={()=>setPoints(p=>Math.min(100,p+5))}>+</button></div><button className="primary-button submit-button" disabled={busy||!taskTitle.trim()} onClick={addTask}><Plus size={17}/> افزودن فعالیت</button><div className="task-list">{tasks.length===0 ? <div style={{textAlign:'center',padding:'30px 16px',marginTop:16,borderRadius:18,border:'1px dashed rgba(160,150,190,.28)',background:'rgba(255,255,255,.025)'}}><div style={{fontSize:30,marginBottom:10}}>⚡</div><b>هنوز پیشرفتی ثبت نشده</b><p style={{margin:'8px auto 0',maxWidth:260,fontSize:13,lineHeight:1.8,opacity:.65}}>اولین فعالیت رو اضافه کن تا مسیر رقابتتون شروع بشه. هر امتیاز، یک قدم جلوتره.</p></div>:tasks.map(t=><div className="task-row" key={t.id}><button className="task-check" disabled={!!t.completed_at||t.user_id!==session.user.id} onClick={()=>completeTask(t)}>{t.completed_at?<Check size={15}/>:<Activity size={16}/>}</button><div className="task-copy"><b>{t.title}</b><small>{members.find(m=>m.id===t.user_id)?.display_name||'بازیکن'} · {t.category} · {fa(t.points)} امتیاز</small></div>{t.completed_at?<span className="task-points">انجام شد</span>:null}{t.user_id===session.user.id&&<button className="delete-task" onClick={()=>deleteTask(t)}><Trash2 size={15}/></button>}</div>)}</div></article> : <article className="glass-panel full-panel"><h3>جدول امتیاز امروز</h3><div className="rank-row"><b>{members.find(m=>m.id===session.user.id)?.display_name||'شما'}</b><strong>{fa(myScore)}</strong></div><div className="rank-row"><b>{other?.display_name||'در انتظار نفر دوم'}</b><strong>{other?fa(otherScore):'—'}</strong></div></article>}
        </>}
      </>}
      {message && <p className="local-warning" role="status">{message}</p>}

      {inviteModal && <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="invite-title">
        <section className="modal-card invite-modal">
          <button className="modal-close" aria-label="بستن" onClick={()=>setInviteModal(null)}>×</button>
          <div className="invite-success-mark"><Check size={27}/></div>
          <div className="eyebrow">RIVAL · PRIVATE MATCH</div>
          <h2 id="invite-title">رقابتت ساخته شد!</h2>
          <p>این کد رو برای دوستت بفرست تا وارد رقابتتون بشه.</p>
          <div className="invite-code-display" dir="ltr">{inviteModal.invite_code}</div>
          <button className="primary-button submit-button" onClick={()=>{navigator.clipboard?.writeText(inviteModal.invite_code);setMessage('کد دعوت کپی شد.');setInviteModal(null)}}>کپی کد دعوت</button>
          <button className="invite-later" onClick={()=>setInviteModal(null)}>بعداً</button>
        </section>
      </div>}

      <footer className="footer-note"><span>RIVAL / ONLINE</span><span>پیشرفت واقعی، امتیاز واقعی.</span></footer>
    </main>
  </div>
}
