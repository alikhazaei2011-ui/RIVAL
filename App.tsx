import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase, isSupabaseConfigured } from './supabase'
import { Capacitor } from '@capacitor/core'
import { App as CapacitorApp } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Activity, Bell, Check, ChevronLeft, CircleHelp, Clapperboard, ClipboardCheck, Crown, ExternalLink, Flame, Home, LogIn, LogOut, Lock, Moon, Play, Plus, Settings, Shield, Swords, Trash2, TrendingUp, Trophy, UserRound, Video, X, Zap } from 'lucide-react'

type Room = { id: string; invite_code: string; title: string }
type Profile = { id: string; display_name: string; username?: string | null; bio?: string | null; avatar_url?: string | null }
type Task = { id: string; title: string; category: string; points: number; negative_points:number; user_id: string; created_at:string }
type DailyTask = {id:string;activity_id:string;user_id:string;activity_date:string;completed_at:string|null;settled_at:string|null;points_applied:number|null}
type RivalVideo = { id: string; title: string; duration: string; description: string; youtube_url: string; points: number; user_id: string }
type VideoCompletion = { video_id: string; user_id: string; completed_at: string }
type ScoreEntry = { id: string; user_id: string; points: number; created_at: string; reason: string }
type Tab = 'home'|'activities'|'ranking'|'videos'|'chart'|'profile'|'settings'
const fa = (n: number) => n.toLocaleString('fa-IR')
const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const nav: {id:Tab;label:string;icon:any}[] = [
  {id:'home',label:'خانه',icon:Home},{id:'activities',label:'فعالیت‌ها',icon:ClipboardCheck},{id:'videos',label:'ویتو',icon:Clapperboard},{id:'chart',label:'نمودار',icon:TrendingUp}
]
function BrandMark(){return <svg className="brand-logo" viewBox="0 0 64 64" role="img" aria-label="RIVAL"><path d="M32 4 54 12v17c0 14-8.8 24.7-22 31C18.8 53.7 10 43 10 29V12L32 4Z" fill="#29251f" stroke="#d8a443" strokeWidth="2.5" strokeLinejoin="round"/><path d="M21 19 43 43M43 19 21 43" stroke="#f0c875" strokeWidth="4" strokeLinecap="round"/><path d="m18 16 7 1-3 7M46 16l-7 1 3 7M18 46l7-1-3-7M46 46l-7-1 3-7" fill="none" stroke="#d8a443" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/><path d="m32 25 6 7-6 7-6-7 6-7Z" fill="#f0c875"/></svg>}
export default function App() {
  const [session,setSession]=useState<any>(null),[loading,setLoading]=useState(true),[roomLoading,setRoomLoading]=useState(false),[room,setRoom]=useState<Room|null>(null)
  const [members,setMembers]=useState<Profile[]>([]),[tasks,setTasks]=useState<Task[]>([]),[dailyTasks,setDailyTasks]=useState<DailyTask[]>([]),[videos,setVideos]=useState<RivalVideo[]>([]),[videoCompletions,setVideoCompletions]=useState<VideoCompletion[]>([]),[ledger,setLedger]=useState<ScoreEntry[]>([]),[punishmentText,setPunishmentText]=useState('')
  const pendingActivityIds=useRef(new Set<string>())
  const [tab,setTab]=useState<Tab>('home'),[code,setCode]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[inviteModal,setInviteModal]=useState<Room|null>(null)
  const [selectedDate,setSelectedDate]=useState(today()),[freezeRows,setFreezeRows]=useState<{freeze_date:string}[]>([]),[editingTask,setEditingTask]=useState<string|null>(null),[taskTitle,setTaskTitle]=useState(''),[category,setCategory]=useState('سلامتی'),[points,setPoints]=useState(10),[negativePoints,setNegativePoints]=useState(5),[showTaskForm,setShowTaskForm]=useState(false)
  const [videoTitle,setVideoTitle]=useState(''),[videoDuration,setVideoDuration]=useState(''),[videoDescription,setVideoDescription]=useState(''),[videoUrl,setVideoUrl]=useState(''),[videoPoints,setVideoPoints]=useState(10),[showVideoForm,setShowVideoForm]=useState(false)
  const [dark,setDark]=useState(false),[displayName,setDisplayName]=useState('')
  const [editName,setEditName]=useState(''),[editUsername,setEditUsername]=useState(''),[editBio,setEditBio]=useState(''),[editAvatar,setEditAvatar]=useState('avatar01'),[editFrame,setEditFrame]=useState('bronze'),[galleryAvatarUrl,setGalleryAvatarUrl]=useState(''),[pushupCount,setPushupCount]=useState(0),[pushupAdd,setPushupAdd]=useState(''),[galleryFile,setGalleryFile]=useState<File|null>(null)
  useEffect(()=>{document.documentElement.dataset.theme=dark?'dark':'light'},[dark])
  const handledAuthCodes=useRef(new Set<string>())
  useEffect(()=>{
    if(!Capacitor.isNativePlatform()||!supabase)return
    const authClient=supabase
    let active=true
    const finishNativeOAuth=async(url:string)=>{
      try{
        const callback=new URL(url)
        const authError=callback.searchParams.get('error_description')||callback.searchParams.get('error')
        if(authError){if(active)setMessage(decodeURIComponent(authError));return}
        const authCode=callback.searchParams.get('code')
        if(!authCode||handledAuthCodes.current.has(authCode))return
        handledAuthCodes.current.add(authCode)
        const {data,error}=await authClient.auth.exchangeCodeForSession(authCode)
        if(error){
          handledAuthCodes.current.delete(authCode)
          if(active)setMessage('ورود کامل نشد. دوباره با گوگل وارد شو: '+error.message)
          return
        }
        if(data.session&&active)setSession(data.session)
        await Browser.close().catch(()=>{})
      }catch(error:any){
        if(active)setMessage(error?.message||'بازگشت از ورود گوگل کامل نشد.')
      }
    }
    const listener=CapacitorApp.addListener('appUrlOpen',({url})=>{void finishNativeOAuth(url)})
    void CapacitorApp.getLaunchUrl().then(launch=>{if(launch?.url)void finishNativeOAuth(launch.url)})
    return()=>{active=false;listener.then(handle=>handle.remove())}
  },[])

  useEffect(()=>{const timer=window.setInterval(()=>{const day=today();setSelectedDate(current=>current===day?current:day)},30000);return()=>window.clearInterval(timer)},[])
  useEffect(()=>{
    if(!supabase){setLoading(false);return}
    let active=true
    const {data}=supabase.auth.onAuthStateChange((event,next)=>{
      if(!active)return
      setSession(next)
      if(event==='SIGNED_OUT'){setRoom(null);setMembers([]);setTasks([]);setVideos([]);setVideoCompletions([]);setLedger([])}
    })
    supabase.auth.getSession().then(({data:sessionData,error})=>{
      if(!active)return
      if(error)setMessage('بازیابی ورود انجام نشد: '+error.message)
      setSession(sessionData.session)
      setLoading(false)
    }).catch(()=>{
      if(active){setMessage('بازیابی حساب انجام نشد. اتصال اینترنت را بررسی کن.');setLoading(false)}
    })
    return ()=>{active=false;data.subscription.unsubscribe()}
  },[])
  const loadRoom=async():Promise<Room|null>=>{
    if(!supabase||!session?.user)return null
    // Membership is the source of truth: select the most recently joined room,
    // then fetch that exact room. Do not guess from a list of historical rooms.
    const {data:membershipRows,error:membershipError}=await supabase
      .from('rival_room_members')
      .select('room_id,joined_at')
      .eq('user_id',session.user.id)
      .order('joined_at',{ascending:false})
      .limit(1)
    if(membershipError)throw membershipError
    const latestRoomId=membershipRows?.[0]?.room_id
    if(!latestRoomId){setRoom(null);return null}
    const {data,error:roomError}=await supabase
      .from('rival_rooms')
      .select('id,invite_code,title')
      .eq('id',latestRoomId)
      .maybeSingle()
    if(roomError)throw roomError
    if(!data)throw new Error('عضویت رقابت پیدا شد، اما اطلاعات اتاق قابل خواندن نیست. دسترسی جدول rival_rooms را بررسی کنید.')
    const restored:Room={id:data.id,invite_code:data.invite_code,title:data.title}
    setRoom(restored)
    return restored
  }
  const loadShared=async(roomId:string)=>{
    if(!supabase)return
    const [{data:acts,error:a},{data:vids,error:v},{data:links},{data:scoreRows,error:scoreError}]=await Promise.all([
      supabase.from('rival_activities').select('id,title,category,points,negative_points,user_id,created_at').eq('room_id',roomId).is('archived_at',null).order('created_at',{ascending:false}),
      supabase.from('rival_videos').select('id,title,duration,description,youtube_url,points,user_id').eq('room_id',roomId).order('created_at',{ascending:false}),
      supabase.from('rival_room_members').select('user_id').eq('room_id',roomId),
      supabase.from('rival_score_ledger').select('id,user_id,points,created_at,reason').eq('room_id',roomId).order('created_at',{ascending:false})
    ])
    if(a)setMessage(a.message);else setTasks(acts||[])
    const {data:daily,error:dailyError}=await supabase.from('rival_activity_daily').select('id,activity_id,user_id,activity_date,completed_at,settled_at,points_applied').eq('room_id',roomId).eq('activity_date',selectedDate);
    if(dailyError)setMessage(dailyError.message);else setDailyTasks(daily||[]);const monthStart=selectedDate.slice(0,7)+'-01';const {data:freezes,error:freezeError}=await supabase.from('rival_freezes').select('freeze_date').eq('room_id',roomId).eq('user_id',session?.user?.id).gte('freeze_date',monthStart).lte('freeze_date',selectedDate);if(freezeError)setMessage(freezeError.message);else setFreezeRows(freezes||[])
    if(scoreError)setMessage(scoreError.message);else setLedger(scoreRows||[]);const {data:outcomeRow,error:outcomeError}=await supabase.from('rival_outcomes').select('*').eq('room_id',roomId).maybeSingle();if(outcomeError)setMessage(outcomeError.message);else{setPunishmentText(outcomeRow?.punishment_text||'')}
    if(!v){setVideos(vids||[]);const ids=(vids||[]).map((x:any)=>x.id);if(ids.length){const {data}=await supabase.from('rival_video_completions').select('video_id,user_id,completed_at').in('video_id',ids);setVideoCompletions(data||[])}else setVideoCompletions([])}
    if(links?.length){const ids=links.map((x:any)=>x.user_id);const {data:profiles,error:profileError}=await supabase.from('rival_profiles').select('id,display_name,username,bio,avatar_url').in('id',ids);if(profileError)setMessage(profileError.message);const byId=new Map((profiles||[]).map((p:any)=>[p.id,p]));const fallback:Profile[] = ids.map((id:string)=>byId.get(id)||({id,display_name:id===session?.user?.id?(session.user.user_metadata?.full_name||session.user.email?.split('@')[0]||'بازیکن'):'بازیکن',username:null,bio:null,avatar_url:null} as Profile));setMembers(fallback)}else{setMembers([])}
  }
  useEffect(()=>{
    if(!session?.user)return
    let active=true
    setRoomLoading(true)
    setDisplayName(session.user.user_metadata?.full_name||session.user.email?.split('@')[0]||'بازیکن')
    ;(async()=>{try{await loadRoom()}catch(e:any){if(active)setMessage(e?.message||'بازیابی رقابت انجام نشد. دوباره صفحه را باز کن.')}finally{if(active)setRoomLoading(false)}})()
    return ()=>{active=false}
  },[session?.user?.id])
  useEffect(()=>{
    if(!room||!supabase)return
    loadShared(room.id)
    const ch=supabase.channel('rival-live-'+room.id)
      .on('postgres_changes',{event:'*',schema:'public',table:'rival_activities',filter:'room_id=eq.'+room.id},()=>loadShared(room.id))
      .on('postgres_changes',{event:'*',schema:'public',table:'rival_videos',filter:'room_id=eq.'+room.id},()=>loadShared(room.id))
      .on('postgres_changes',{event:'*',schema:'public',table:'rival_room_members',filter:'room_id=eq.'+room.id},()=>loadShared(room.id))
      .on('postgres_changes',{event:'*',schema:'public',table:'rival_video_completions'},()=>loadShared(room.id))
      .on('postgres_changes',{event:'*',schema:'public',table:'rival_score_ledger',filter:'room_id=eq.'+room.id},()=>loadShared(room.id)).subscribe()
    return ()=>{supabase?.removeChannel(ch)}
  },[room?.id])
  const signIn=async()=>{
    if(!supabase)return
    setBusy(true)
    if(Capacitor.isNativePlatform()){
      const {data,error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:'com.alikhazaei.rival://auth/callback',skipBrowserRedirect:true}})
      if(error){setMessage(error.message);setBusy(false);return}
      if(data.url){await Browser.open({url:data.url});setBusy(false)}
      return
    }
    const {error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:window.location.origin+window.location.pathname}})
    if(error){setMessage(error.message);setBusy(false)}
  }
  const createRoom=async()=>{
    if(!supabase||busy)return;setBusy(true);setMessage('')
    try{const {data,error}=await supabase.rpc('create_rival_room',{room_title:'رقابت دونفره'});if(error)throw error
      const val=Array.isArray(data)?data[0]:data;let created:Room|null=null
      if(val&&typeof val==='object'&&val.id&&val.invite_code){created={id:val.id,invite_code:val.invite_code,title:val.title||'رقابت دونفره'};setRoom(created)}
      else{created=await loadRoom();const id=typeof val==='string'?val:val?.room_id||val?.id;if(!created&&id){const {data:found,error:e}=await supabase.from('rival_rooms').select('id,invite_code,title').eq('id',id).maybeSingle();if(e)throw e;if(found){created=found;setRoom(found)}}}
      if(!created)throw new Error('ساخت رقابت ناموفق بود.');setInviteModal(created)
    }catch(e:any){setMessage(e.message||'خطا در ساخت رقابت')}finally{setBusy(false)}
  }
  const joinRoom=async()=>{if(!supabase)return;setBusy(true);const {error}=await supabase.rpc('join_rival_room',{code:code.trim().toUpperCase()});if(error)setMessage(error.message);else{setCode('');const r=await loadRoom();if(r)await loadShared(r.id);setMessage('به رقابت پیوستی.')}setBusy(false)}
  const startEditTask=(t:Task)=>{setEditingTask(t.id);setTaskTitle(t.title);setCategory(t.category);setPoints(t.points);setNegativePoints(t.negative_points);setShowTaskForm(true)}
  const saveTask=async()=>{if(!supabase||!taskTitle.trim()||!editingTask)return;setBusy(true);const {error}=await supabase.from('rival_activities').update({title:taskTitle.trim(),category,points,negative_points:negativePoints}).eq('id',editingTask).eq('user_id',session?.user?.id);if(error)setMessage(error.message);else{setTaskTitle('');setEditingTask(null);setShowTaskForm(false);if(room)await loadShared(room.id);setMessage('فعالیت ویرایش شد.')}setBusy(false)}
  const addTask=async()=>{if(!supabase||!room||!session?.user||!taskTitle.trim())return;setBusy(true);const {error}=await supabase.from('rival_activities').insert({room_id:room.id,user_id:session.user.id,title:taskTitle.trim(),category,points,negative_points:negativePoints});if(error)setMessage(error.message);else{setTaskTitle('');setShowTaskForm(false);await loadShared(room.id);setMessage('فعالیت مشترک برای هر دو نفر ثبت شد.')}setBusy(false)}
  const saveOutcome=async()=>{if(!supabase||!room||busy)return;setBusy(true);const {error}=await supabase.from('rival_outcomes').upsert({room_id:room.id,punishment_text:punishmentText.trim(),updated_by:session?.user?.id,updated_at:new Date().toISOString()},{onConflict:'room_id'});if(error)setMessage(error.message);else{setMessage('مجازات ذخیره شد.');await loadShared(room.id)}setBusy(false)}
  const useFreeze=async()=>{if(!supabase||busy)return;setBusy(true);const {error}=await supabase.rpc('use_rival_freeze_today');if(error)setMessage(error.message);else{setMessage('فریز امروز فعال شد؛ جریمه فعالیت‌های انجام‌نشده برای امروز اعمال نمی‌شود.');if(room)await loadShared(room.id)}setBusy(false)}
  const completeTask=async(t:Task)=>{if(!supabase||!session?.user||pendingActivityIds.current.has(t.id))return;const userId=session.user.id;const optimisticId='optimistic-'+t.id;const completedAt=new Date().toISOString();pendingActivityIds.current.add(t.id);setDailyTasks(current=>{const existing=current.find(d=>d.activity_id===t.id&&d.user_id===userId);if(existing?.completed_at||existing?.settled_at)return current;if(existing)return current.map(d=>d.id===existing.id?{...d,completed_at:completedAt,points_applied:t.points}:d);return [...current,{id:optimisticId,activity_id:t.id,user_id:userId,activity_date:selectedDate,completed_at:completedAt,settled_at:null,points_applied:t.points}]});try{const {error}=await supabase.rpc('complete_rival_activity_today',{p_activity_id:t.id});if(error){setDailyTasks(current=>current.filter(d=>d.id!==optimisticId).map(d=>d.activity_id===t.id&&d.user_id===userId?{...d,completed_at:null,points_applied:null}:d));setMessage(error.message);return}if(room)await loadShared(room.id)}catch(error:any){setDailyTasks(current=>current.filter(d=>d.id!==optimisticId).map(d=>d.activity_id===t.id&&d.user_id===userId?{...d,completed_at:null,points_applied:null}:d));setMessage(error?.message||'ثبت فعالیت انجام نشد.')}finally{pendingActivityIds.current.delete(t.id)}}
  const deleteTask=async(t:Task)=>{if(!supabase||t.user_id!==session?.user?.id)return;const {error}=await supabase.from('rival_activities').update({archived_at:new Date().toISOString()}).eq('id',t.id);if(error)setMessage(error.message);else if(room)loadShared(room.id)}
  const addVideo=async()=>{if(!supabase||!room||!session?.user||!videoTitle.trim()||!videoDuration.trim()||!videoUrl.trim())return;if(!/^https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(videoUrl.trim())){setMessage('لینک باید مربوط به یوتیوب باشد.');return}setBusy(true);const {error}=await supabase.from('rival_videos').insert({room_id:room.id,user_id:session.user.id,title:videoTitle.trim(),duration:videoDuration.trim(),description:videoDescription.trim(),youtube_url:videoUrl.trim(),points:videoPoints});if(error)setMessage(error.message);else{setVideoTitle('');setVideoDuration('');setVideoDescription('');setVideoUrl('');setShowVideoForm(false);await loadShared(room.id);setMessage('ویدئو اضافه شد.')}setBusy(false)}
  const toggleVideo=async(v:RivalVideo)=>{if(!supabase||!session?.user||!room)return;const done=videoCompletions.some(c=>c.video_id===v.id&&c.user_id===session.user.id);setBusy(true);const result=done?await supabase.from('rival_video_completions').delete().eq('video_id',v.id).eq('user_id',session.user.id):await supabase.from('rival_video_completions').insert({video_id:v.id,user_id:session.user.id});if(result.error)setMessage(result.error.message);else await loadShared(room.id);setBusy(false)}
  const deleteVideo=async(v:RivalVideo)=>{if(!supabase||v.user_id!==session?.user?.id||!room)return;const {error}=await supabase.from('rival_videos').delete().eq('id',v.id);if(error)setMessage(error.message);else loadShared(room.id)}
  const myId=session?.user?.id
  const score=(id:string)=>ledger.filter(x=>x.user_id===id&&new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(x.created_at))===today()).reduce((s,x)=>s+x.points,0)
  const totalScore=(id:string)=>ledger.filter(x=>x.user_id===id).reduce((s,x)=>s+x.points,0)
  useEffect(()=>{if(!supabase||!session?.user)return;const userId=session.user.id;let active=true;(async()=>{const {data,error}=await supabase.from('rival_pushup_challenge').select('reps').eq('user_id',userId).maybeSingle();if(active){if(data)setPushupCount(data.reps||0);else if(!error)setPushupCount(0)}})();return()=>{active=false}},[session?.user?.id])
  const addPushups=async()=>{if(!supabase||!session?.user)return;const userId=session.user.id;const amount=Math.floor(Number(pushupAdd));if(!Number.isFinite(amount)||amount<1||amount>500){setMessage('تعداد شنا باید بین ۱ تا ۵۰۰ باشد.');return}const next=Math.min(15000,pushupCount+amount);setBusy(true);try{const {error}=await supabase.from('rival_pushup_challenge').upsert({user_id:userId,reps:next,updated_at:new Date().toISOString()},{onConflict:'user_id'});if(error)setMessage(error.message);else{setPushupCount(next);setPushupAdd('');setMessage('تعداد شنا ثبت شد.')}}finally{setBusy(false)}}
  const uploadGalleryAvatar=async()=>{if(!supabase||!session?.user||!galleryFile)return;const userId=session.user.id;if(pushupCount<15000){setMessage('اول چالش ۱۵٬۰۰۰ شنا را کامل کن.');return}if(!['image/jpeg','image/png','image/webp'].includes(galleryFile.type)||galleryFile.size>5*1024*1024){setMessage('فقط JPG، PNG یا WebP تا حجم ۵ مگابایت مجاز است.');return}setBusy(true);try{const path=userId+'/'+Date.now()+'.'+(galleryFile.type==='image/png'?'png':galleryFile.type==='image/webp'?'webp':'jpg');const {error}=await supabase.storage.from('rival-avatars').upload(path,galleryFile,{upsert:true,contentType:galleryFile.type});if(error)setMessage(error.message);else{const {data}=supabase.storage.from('rival-avatars').getPublicUrl(path);setGalleryAvatarUrl(data.publicUrl);setMessage('عکس گالری آماده شد؛ ذخیره تغییرات را بزن.')}}finally{setBusy(false)}}
  const me=members.find(m=>m.id===myId)
  useEffect(()=>{if(me){setEditName(me.display_name||'');setEditUsername(me.username||'');setEditBio(me.bio||'');setGalleryAvatarUrl((me.avatar_url||'').startsWith('http')?me.avatar_url||'':'');setEditAvatar((me.avatar_url||'').startsWith('rival:')?(me.avatar_url||'').split(':')[1]||'avatar01':'avatar01');setEditFrame((me.avatar_url||'').startsWith('rival:')?(me.avatar_url||'').split(':')[2]||'bronze':'bronze')}},[me?.id,me?.display_name,me?.username,me?.bio,me?.avatar_url])
  const saveProfile=async()=>{if(!supabase||!session?.user)return;setBusy(true);const {error}=await supabase.from('rival_profiles').upsert({id:session.user.id,display_name:editName.trim()||displayName,username:editUsername.trim(),bio:editBio.trim(),avatar_url:galleryAvatarUrl||`rival:${editAvatar}:${editFrame}`},{onConflict:'id'});if(error)setMessage(error.message);else{setMessage('پروفایل ذخیره شد.');if(room)await loadShared(room.id)}setBusy(false)}
  const rankings=useMemo(()=>members.map(m=>({...m,points:totalScore(m.id)})).sort((a,b)=>b.points-a.points),[members,ledger])
  const prevMonthDate=new Date();prevMonthDate.setDate(1);prevMonthDate.setMonth(prevMonthDate.getMonth()-1);
  const prevMonthKey=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit'}).format(prevMonthDate);
  const previousMonthRanks=members.map(m=>({...m,monthPoints:ledger.filter(x=>x.user_id===m.id&&new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit'}).format(new Date(x.created_at))===prevMonthKey).reduce((sum,x)=>sum+x.points,0)})).sort((a,b)=>b.monthPoints-a.monthPoints);
  const previousMonthChampion=previousMonthRanks.length&&previousMonthRanks[0].monthPoints>0&&previousMonthRanks[0].monthPoints> (previousMonthRanks[1]?.monthPoints??-Infinity)?previousMonthRanks[0]:null;

  const myTasks=tasks,completed=dailyTasks.filter(t=>t.user_id===myId&&!!t.completed_at).length
  const todayPoints=score(myId||'')
  const chartDays=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-(6-i));const key=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);return {key,label:d.toLocaleDateString('fa-IR',{day:'numeric',month:'short'}),value:ledger.filter(x=>x.user_id===myId&&new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tehran',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(x.created_at))===key).reduce((sum,x)=>sum+x.points,0)}})
  const chartMax=Math.max(100,...chartDays.map(x=>x.value))
  const chartPoints=chartDays.map((x,i)=>({x:24+i*152/6,y:126-(x.value/chartMax)*104,value:x.value,label:x.label}))
  const chartPath=chartPoints.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ')
  const myTotalPoints=Math.max(0,totalScore(myId||''))
  // XP curve: early levels are quick; each new level requires progressively more points.
  const levelStart=(level:number)=>level<=1?0:100*(level-1)+75*(level-1)*(level-2)/2
  let myLevel=1
  while(myLevel<400&&myTotalPoints>=levelStart(myLevel+1)) myLevel++
  const currentLevelStart=levelStart(myLevel)
  const nextLevelTarget=levelStart(myLevel+1)
  const pointsIntoLevel=myTotalPoints-currentLevelStart
  const pointsForNextLevel=nextLevelTarget-currentLevelStart
  const levelProgress=Math.min(100,Math.max(0,Math.round(pointsIntoLevel/pointsForNextLevel*100)))
const completedVideos=videos.filter(v=>videoCompletions.some(c=>c.video_id===v.id&&c.user_id===myId)).length
  const greeting= new Date().getHours()<12?'صبح بخیر':new Date().getHours()<18?'روز بخیر':'شب بخیر'
  if(loading)return <div className="loading-screen"><BrandMark /><b>RIVAL</b><span>در حال آماده‌سازی فضای رقابت…</span></div>
  if(!isSupabaseConfigured||!supabase)return <div className="app-shell"><main className="content"><h1>اتصال برنامه تنظیم نشده</h1><p>تنظیمات Supabase در نسخه منتشرشده باید بررسی شود.</p></main></div>
  if(!session)return <div className="auth-page"><div className="auth-brand"><BrandMark /><span>RIVAL</span></div><div className="auth-hero"><span className="kicker">YOUR PERSONAL DUEL</span><h1>هر روز،<br/><em>یک قدم جلوتر.</em></h1><p>با یک رقیب همراه شو، هدف بساز و پیشرفتت رو به امتیاز تبدیل کن.</p><div className="auth-benefits"><span><Shield/> ورود امن با گوگل</span><span><Swords/> رقابت دونفره</span><span><Trophy/> رتبه‌بندی زنده</span></div></div><div className="auth-box"><h2>شروع رقابت</h2><p>برای ورود و ساخت پروفایل، حساب گوگل خودت رو متصل کن.</p><button className="btn btn-dark btn-wide" disabled={busy} onClick={signIn}><LogIn size={18}/> {busy?'در حال انتقال…':'ادامه با Google'}</button></div><small className="auth-foot">RIVAL · BECOME BETTER</small></div>
  if(roomLoading)return <div className="loading-screen"><BrandMark /><b>RIVAL</b><span>در حال بازیابی رقابت قبلی…</span></div>
  return <div className="app-shell">
    <header className="topbar"><button className="brand" onClick={()=>setTab('home')}><BrandMark /><span><b>RIVAL</b><small>BECOME BETTER</small></span></button><div className="topbar-actions"><span className="online-pill"><i/> رقابت آنلاین</span><button className="round-btn" onClick={()=>setTab('settings')} aria-label="تنظیمات"><Settings size={19}/></button></div></header>
    <div className="app-layout"><aside className="sidebar"><div className="side-label">منوی اصلی</div>{nav.map(n=><button key={n.id} className={'side-link '+(tab===n.id?'selected':'')} onClick={()=>setTab(n.id)}><n.icon size={18}/><span>{n.label}</span>{tab===n.id&&<i/>}</button>)}<div className="sidebar-bottom"><div className="sidebar-promo"><div className="promo-icon"><Flame/></div><b>هر روز بهتر شو</b><p>رقابت‌های کوچک، تغییرهای بزرگ می‌سازند.</p></div><button className="side-link" onClick={()=>supabase?.auth.signOut()}><LogOut size={18}/><span>خروج از حساب</span></button></div></aside>
    <main className="content">
      {!room&&tab==='home'?<section className="setup-wrap"><div className="page-kicker">WELCOME TO RIVAL</div><h1>رقابتت رو <em>بساز.</em></h1><p>یک اتاق خصوصی بساز و کد دعوت رو برای رقیبت بفرست؛ یا با کد اون وارد شو.</p><div className="setup-grid"><article className="surface setup-card"><div className="setup-icon"><Swords/></div><h2>ساخت رقابت جدید</h2><p>یک فضای اختصاصی برای رقابت دونفره‌تون ایجاد کن.</p><button className="btn btn-dark btn-wide" disabled={busy} onClick={createRoom}><Plus size={18}/> ساخت رقابت</button></article><article className="surface setup-card"><div className="setup-icon pale"><UsersIcon/></div><h2>پیوستن به رقابت</h2><p>کد دعوتی که دوستت فرستاده وارد کن.</p><input className="field code-field" value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="کد دعوت" dir="ltr"/><button className="btn btn-outline btn-wide" disabled={busy||code.trim().length<4} onClick={joinRoom}>ورود به رقابت <ChevronLeft size={17}/></button></article></div></section>
      : <>
        <div className="page-head"><div><div className="page-kicker">{tab==='home'?'YOUR DAILY OVERVIEW':nav.find(n=>n.id===tab)?.label.toUpperCase()}</div><h1>{tab==='home'?<>{greeting}، <em>{me?.display_name||displayName}</em></>:nav.find(n=>n.id===tab)?.label}</h1><p>{tab==='home'?'آماده‌ای امروز از دیروزت بهتر باشی؟':tab==='ranking'?'جایگاه بازیکن‌ها بر اساس مجموع امتیازها':'پیشرفتت رو دنبال کن و قدم بعدی رو بردار.'}</p></div><div className="date-chip">{new Date().toLocaleDateString('fa-IR',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</div></div>
        {tab==='home'&&<>
          <section className="hero-banner"><div className="hero-copy"><span className="hero-tag"><Zap size={13}/> MAKE EVERY DAY COUNT</span><h2>بزرگ‌ترین رقابت،<br/>با <em>خودته.</em></h2><p>امروز یک کار کوچک انجام بده؛ امتیازش رو ثبت کن و ادامه بده.</p><button className="btn btn-gold" onClick={()=>setTab('activities')}>ثبت فعالیت جدید <ChevronLeft size={17}/></button></div><div className="hero-art"><div className="hero-ring ring-one"/><div className="hero-ring ring-two"/><div className="hero-trophy"><Trophy size={78}/></div><span className="floating-score">+{fa(todayPoints)} امتیاز</span></div></section>
<section className="surface home-level"><div className="home-level-top"><div><small>پیشرفت سطح شما</small><b>لول {fa(myLevel)}</b></div><strong>{fa(levelProgress)}٪</strong></div><div className="level-progress"><i><span style={{width:`${levelProgress}%`}}/></i></div><p>{fa(pointsIntoLevel)} از {fa(pointsForNextLevel)} امتیاز این لول · {fa(Math.max(0,nextLevelTarget-myTotalPoints))} امتیاز تا لول {fa(myLevel+1)}</p></section>
          <div className="home-columns home-competition-layout"><section className="surface section-card"><div className="section-head"><div><h3>جدول رقابت</h3><p>مجموع امتیازهای دو بازیکن</p></div></div><div className="ranking-table"><div className="table-head"><span>رتبه</span><span>بازیکن</span><span>امتیاز</span></div>{rankings.length?rankings.map((p,i)=><div className={'table-row '+(p.id===myId?'is-me':'')} key={p.id}><b className="rank-number">{i+1===1?'۱':fa(i+1)}</b><span className="rank-person"><AvatarArt avatar={(p.avatar_url||'').startsWith('http')?(p.avatar_url||''):(p.avatar_url||'').startsWith('rival:')?(p.avatar_url||'').split(':')[1]||'avatar01':'avatar01'} frame={(p.avatar_url||'').startsWith('rival:')?(p.avatar_url||'').split(':')[2]||'bronze':'bronze'} compact/>{p.display_name}{p.id===myId&&<small>شما</small>}</span><strong>{fa(p.points)}</strong></div>):<div className="empty-note">هنوز بازیکنی وارد نشده است.</div>}</div><div className="room-code"><span>کد دعوت رقابت</span><b dir="ltr">{room?.invite_code||""}</b><button onClick={()=>{navigator.clipboard?.writeText(room?.invite_code||"");setMessage('کد دعوت کپی شد.')}}>کپی کد</button></div></section>
          </div>
          <div className="stats-grid"><div className="stat-card"><span className="stat-icon gold-bg"><Trophy/></span><small>امتیاز امروز شما</small><strong>{fa(todayPoints)}</strong><span className="stat-foot">امتیاز کسب‌شده</span></div><div className="stat-card"><span className="stat-icon peach-bg"><Flame/></span><small>ویدئوهای تماشا شده</small><strong>{fa(completedVideos)}</strong><span className="stat-foot">از کتابخانه رقابت</span></div></div>
          <div className="home-bottom-insights">            <section className="surface home-champion"><div className="champion-heading"><Crown/><span>تالار قهرمان‌ها</span></div>{previousMonthChampion?<><b>{previousMonthChampion.display_name}</b><small>{fa(previousMonthChampion.monthPoints)} امتیاز · قهرمان {prevMonthDate.toLocaleDateString('fa-IR',{month:'long'})}</small></>:<><b>قهرمان این ماه هنوز مشخص نشده</b><small>در پایان ماه، نفر اول جدول به تالار قهرمان‌ها اضافه می‌شود.</small></>}</section>            <section className="surface home-punishment"><div className="champion-heading"><Shield/><span>مجازات نفر آخر</span></div><textarea className="field" rows={2} value={punishmentText} onChange={e=>setPunishmentText(e.target.value)} placeholder="مجازات نفر آخر را اینجا بنویس..."/><button className="btn btn-outline btn-wide" disabled={busy} onClick={saveOutcome}>ذخیره مجازات</button></section></div>
        </>}
        {tab==='ranking'&&<section className="surface section-card"><div className="section-head"><div><h3>جدول رتبه‌بندی</h3><p>رتبه‌ها بر اساس مجموع امتیازهای کسب‌شده</p></div><Crown className="gold-text"/></div><div className="ranking-table ranking-full"><div className="table-head"><span>رتبه</span><span>نام بازیکن</span><span>امتیاز کل</span></div>{rankings.map((p,i)=><div className={'table-row '+(p.id===myId?'is-me':'')} key={p.id}><b className="rank-number">{fa(i+1)}</b><span className="rank-person"><AvatarArt avatar={(p.avatar_url||'').startsWith('http')?(p.avatar_url||''):(p.avatar_url||'').startsWith('rival:')?(p.avatar_url||'').split(':')[1]||'avatar01':'avatar01'} frame={(p.avatar_url||'').startsWith('rival:')?(p.avatar_url||'').split(':')[2]||'bronze':'bronze'} compact/>{p.display_name}{p.id===myId&&<small>شما</small>}</span><strong>{fa(p.points)}</strong></div>)}</div>{rankings.length<2&&<p className="helper-text">با دعوت نفر دوم، جدول رقابت کامل می‌شه.</p>}</section>}
        {tab==='chart'&&<section className="surface section-card analytics-page"><div className="section-head"><div><h3>تحلیل عملکرد</h3><p>روند امتیازهای هفت روز اخیر تو</p></div><span className="chart-period">۷ روز اخیر</span></div><div className="chart-summary"><div><small>مجموع امتیاز هفته</small><b>{fa(chartDays.reduce((sum,x)=>sum+x.value,0))}</b></div><div><small>میانگین روزانه</small><b>{fa(Math.round(chartDays.reduce((sum,x)=>sum+x.value,0)/7))}</b></div></div><div className="line-chart-wrap"><svg className="line-chart" viewBox="0 0 200 150" preserveAspectRatio="none" role="img" aria-label="نمودار خطی امتیازهای هفت روز اخیر"><defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#d8a443" stopOpacity=".32"/><stop offset="100%" stopColor="#d8a443" stopOpacity="0"/></linearGradient></defs>{[22,57,92,126].map(y=><line key={y} x1="20" x2="180" y1={y} y2={y} className="chart-gridline"/>)}<path d={chartPath+" L176 136 L24 136 Z"} fill="url(#chartFill)"/><path d={chartPath} className="chart-line"/>{chartPoints.map((p,i)=><g key={i}><circle cx={p.x} cy={p.y} r="3" className="chart-dot"/><title>{p.label}: {fa(p.value)} امتیاز</title></g>)}</svg><div className="chart-labels">{chartPoints.map((p,i)=><span key={i}>{p.label}</span>)}</div></div><div className="chart-footnote">اطلاعات نمودار بر اساس امتیازهای ثبت‌شده در رقابت به‌روزرسانی می‌شود.</div></section>}{tab==='activities'&&<section className="surface section-card activity-page"><div className="section-head activity-title"><div><h3>فعالیت‌های رقابت</h3><p>هر روز برای خودت امتیاز جمع کن</p></div><button className="add-icon-btn" aria-label="افزودن فعالیت" title="افزودن فعالیت" onClick={()=>{setEditingTask(null);setTaskTitle('');setShowTaskForm(x=>!x)}}><Plus size={21}/></button><span className="count-pill">{fa(tasks.length)} فعالیت</span></div>

{showTaskForm&&<div className="compact-form"><div className="section-head"><div><h3>{editingTask?'ویرایش فعالیت':'افزودن فعالیت'}</h3><p>عنوان و امتیاز فعالیت را تنظیم کن.</p></div><button className="close-mini" onClick={()=>{setShowTaskForm(false);setEditingTask(null)}}><X size={17}/></button></div><label className="field-label">عنوان فعالیت</label><input className="field" value={taskTitle} onChange={e=>setTaskTitle(e.target.value)} placeholder="مثلاً ۳۰ دقیقه مطالعه"/><label className="field-label">دسته‌بندی</label><select className="field" value={category} onChange={e=>setCategory(e.target.value)}><option>سلامتی</option><option>یادگیری</option><option>ورزش</option><option>ذهن و تمرکز</option><option>نظم شخصی</option><option>سایر</option></select><div className="two-fields"><div><label className="field-label">امتیاز انجام</label><input className="field" type="number" min="0" max="1000" value={points} onChange={e=>setPoints(Math.max(0,Math.min(1000,Number(e.target.value))))}/></div><div><label className="field-label">جریمه انجام‌ندادن</label><input className="field" type="number" min="0" max="1000" value={negativePoints} onChange={e=>setNegativePoints(Math.max(0,Math.min(1000,Number(e.target.value))))}/></div></div><p className="helper-text">اگر فعالیت تا پایان روز انجام نشود، جریمه آن نیمه‌شب به وقت تهران ثبت می‌شود.</p><button className="btn btn-dark btn-wide" disabled={busy||!taskTitle.trim()} onClick={editingTask?saveTask:addTask}>{editingTask?<Check size={17}/>:<Plus size={17}/>} {editingTask?'ذخیره تغییرات':'ثبت فعالیت'}</button></div>}
<div className="task-list activity-grid">{tasks.length?tasks.map(t=>{const mine=dailyTasks.find(d=>d.activity_id===t.id&&d.user_id===myId);return <div className="task-item activity-row activity-card" key={t.id}><div className="activity-negative">−{fa(t.negative_points)}<small>منفی</small></div><strong className="activity-positive">+{fa(t.points)} <small>امتیاز مثبت</small></strong><div className="task-detail"><b>{t.title}</b><small>{t.category}</small></div><button className={'task-toggle activity-check '+(mine?.completed_at?'done':'')} disabled={!mine||!!mine.completed_at||!!mine.settled_at||pendingActivityIds.current.has(t.id)} onClick={()=>completeTask(t)} aria-label={mine?.completed_at?'فعالیت ثبت شد':'ثبت انجام فعالیت'}>{mine?.completed_at?<Check size={20}/>:<span/>}</button><div className="activity-card-tools">{t.user_id===myId&&<button className="edit-task-btn" onClick={()=>startEditTask(t)} title="ویرایش فعالیت" aria-label="ویرایش فعالیت">✎</button>}{t.user_id===myId&&<button className="delete-btn" onClick={()=>deleteTask(t)} title="حذف فعالیت" aria-label="حذف فعالیت"><Trash2 size={15}/></button>}</div></div>}) : <div className="empty-state"><Activity/><b>هنوز فعالیتی وجود نداره</b><p>با دکمه + اولین فعالیت رو اضافه کن.</p></div>}</div><div className="freeze-card"><div className="freeze-copy"><b>🧊 فریز امروز</b><small>امروز جریمه فعالیت‌های انجام‌نشده برای تو اعمال نمی‌شود.</small><div className="freeze-dots">{Array.from({length:4},(_,i)=><i key={i} className={i<freezeRows.length?'used':''}/>)}</div><small>{fa(Math.max(0,4-freezeRows.length))} فریز از ۴ فریز این ماه باقی مانده</small></div><button className="freeze-btn" disabled={busy||freezeRows.some(x=>x.freeze_date===selectedDate)||freezeRows.length>=4} onClick={useFreeze}>{freezeRows.some(x=>x.freeze_date===selectedDate)?'فعال شد':'استفاده از فریز'}</button></div></section>}{tab==='videos'&&<section className="surface section-card video-page"><div className="section-head activity-title"><div><h3>کتابخانه ویدئوها</h3><p>ویدئوهای مشترک رقابت</p></div><button className="add-icon-btn" aria-label="افزودن ویدئو" title="افزودن ویدئو" onClick={()=>setShowVideoForm(x=>!x)}><Plus size={21}/></button><span className="count-pill">{fa(videos.length)} ویدئو</span></div>{showVideoForm&&<div className="compact-form"><div className="section-head"><div><h3>افزودن ویدئو</h3><p>عنوان، مدت و لینک یوتیوب را وارد کن.</p></div><button className="close-mini" onClick={()=>setShowVideoForm(false)}><X size={17}/></button></div><label className="field-label">عنوان ویدئو</label><input className="field" value={videoTitle} onChange={e=>setVideoTitle(e.target.value)} placeholder="عنوان ویدئو"/><div className="two-fields"><div><label className="field-label">مدت زمان</label><input className="field" value={videoDuration} onChange={e=>setVideoDuration(e.target.value)} placeholder="۱۲:۳۰"/></div><div><label className="field-label">امتیاز</label><input className="field" type="number" min="0" max="1000" value={videoPoints} onChange={e=>setVideoPoints(Math.max(0,Math.min(1000,Number(e.target.value))))}/></div></div><label className="field-label">توضیح کوتاه (اختیاری)</label><input className="field" value={videoDescription} onChange={e=>setVideoDescription(e.target.value)} placeholder="توضیح ویدئو"/><label className="field-label">لینک یوتیوب</label><input className="field" value={videoUrl} onChange={e=>setVideoUrl(e.target.value)} placeholder="https://youtube.com/..." dir="ltr"/><button className="btn btn-dark btn-wide" disabled={busy||!videoTitle.trim()||!videoDuration.trim()||!videoUrl.trim()} onClick={addVideo}><Plus size={17}/> افزودن به کتابخانه</button></div>}<div className="video-list">{videos.length?videos.map(v=>{const done=videoCompletions.some(c=>c.video_id===v.id&&c.user_id===myId);return <div className="video-item" key={v.id}><a className="video-play" href={v.youtube_url} target="_blank" rel="noreferrer"><Play size={19}/></a><div className="video-info"><b>{v.title}</b><small>{v.duration} · {fa(v.points)} امتیاز</small>{v.description&&<p>{v.description}</p>}</div><div className="video-actions"><button className={'watch-btn '+(done?'watched':'')} disabled={busy} onClick={()=>toggleVideo(v)}>{done?<Check size={15}/>:<Play size={15}/>} {done?'تماشا شد':'دیدم'}</button>{v.user_id===myId&&<button className="delete-btn" onClick={()=>deleteVideo(v)}><Trash2 size={15}/></button>}<a className="external-link" href={v.youtube_url} target="_blank" rel="noreferrer"><ExternalLink size={15}/></a></div></div>}) : <div className="empty-state"><Video/><b>کتابخانه خالیه</b><p>برای افزودن ویدئو دکمه + رو بزن.</p></div>}</div></section>}{tab==='profile'&&<div className="profile-layout"><section className="surface profile-card"><AvatarArt avatar={galleryAvatarUrl||editAvatar} frame={editFrame}/><h2>{me?.display_name||displayName}</h2><p>{me?.username?('@'+me.username):'عضو RIVAL'}</p><span className="member-chip">LEVEL {fa(myLevel)} · {myLevel>=10?"DIAMOND":myLevel>=6?"GOLD":myLevel>=3?"SILVER":"BRONZE"}</span><div className="profile-divider"/><div className="profile-metrics"><div><b>{fa(totalScore(myId||''))}</b><small>امتیاز کل</small></div><div><b>{fa(myTasks.length)}</b><small>فعالیت ثبت‌شده</small></div><div><b>{fa(completedVideos)}</b><small>ویدئو تکمیل‌شده</small></div></div></section><section className="surface section-card"><div className="section-head"><div><h3>ویرایش پروفایل</h3><p>اطلاعات و تصویر نمایشی خودت را تغییر بده.</p></div><UserRound/></div><label className="field-label">نام نمایشی</label><input className="field" value={editName} onChange={e=>setEditName(e.target.value)} maxLength={40}/><label className="field-label">نام کاربری</label><input className="field" value={editUsername} onChange={e=>setEditUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g,''))} dir="ltr" maxLength={24} placeholder="username"/><label className="field-label">درباره من</label><textarea className="field" value={editBio} onChange={e=>setEditBio(e.target.value)} maxLength={180} rows={3} placeholder="چند کلمه درباره خودت..."/><div className="surface section-card" style={{margin:'14px 0',padding:16}}><div className="section-head"><div><h3>چالش ۱۵٬۰۰۰ شنا</h3><p>هدف شخصی تا پایان اسفند ۱۴۰۵ · ۲۰ مارس ۲۰۲۷</p></div><Trophy/></div><div style={{fontSize:24,fontWeight:800}}>{fa(pushupCount)} <small style={{fontSize:13,opacity:.7}}>/ ۱۵٬۰۰۰ شنا</small></div><div style={{height:10,borderRadius:20,background:'var(--border,#333)',overflow:'hidden',margin:'10px 0'}}><div style={{height:'100%',width:(Math.min(100,pushupCount/15000*100))+'%',background:'linear-gradient(90deg,#d8a443,#f6d88c)',borderRadius:20}}/></div><div style={{display:'flex',gap:8}}><input className="field" type="number" min="1" max="500" value={pushupAdd} onChange={e=>setPushupAdd(e.target.value)} placeholder="تعداد شن امروز (۱ تا ۵۰۰)"/><button className="btn btn-dark" disabled={busy} onClick={addPushups}>ثبت</button></div>{pushupCount>=15000?<p className="gold-text">چالش کامل شد! آپلود عکس پروفایل باز است.</p>:<p className="helper-text">با تکمیل این چالش، امکان انتخاب عکس از گالری باز می‌شود.</p>}<label className="btn btn-dark btn-wide" style={{display:'block',textAlign:'center',opacity:pushupCount>=15000?1:.5,marginTop:8}}>{pushupCount>=15000?'انتخاب عکس از گالری':'🔒 عکس گالری پس از تکمیل چالش'}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={pushupCount<15000||busy} style={{display:'none'}} onChange={e=>setGalleryFile(e.target.files?.[0]||null)}/></label>{galleryFile&&<button className="btn btn-dark btn-wide" disabled={busy} onClick={uploadGalleryAvatar}>آپلود عکس انتخاب‌شده</button>}{galleryAvatarUrl&&<p className="helper-text">عکس گالری انتخاب شده؛ برای نهایی شدن «ذخیره تغییرات» را بزن.</p>}</div><label className="field-label">انتخاب آواتار</label><div className="avatar-picker">{Array.from({length:20},(_,i)=>"avatar"+String(i+1).padStart(2,"0")).map((id,i)=>{const unlockLevels=[1,3,6,10,15,22,31,43,58,76,98,125,158,198,245,300,355,380,395,400];const req=unlockLevels[i];const unlocked=myLevel>=req;return <button type="button" key={id} disabled={!unlocked} className={(editAvatar===id?"avatar-choice selected":"avatar-choice")+(unlocked?" unlocked":" locked")} onClick={()=>unlocked&&setEditAvatar(id)}><AvatarArt avatar={id} frame="none" compact/><span className="avatar-lock">{unlocked?null:<Lock size={13}/>}</span><small>{"لول "+fa(req)}</small></button>})}</div><label className="field-label">قاب پروفایل</label><div className="frame-picker">{["bronze","silver","gold","diamond","ruby","emerald","sapphire","amethyst","obsidian","plasma","inferno","arctic","toxic","royal","cosmic","prism","titanium","celestial","legend","titan"].map((f,i)=>{const unlockLevels=[1,3,6,10,15,22,31,43,58,76,98,125,158,198,245,300,355,380,395,400];const req=unlockLevels[i];const unlocked=myLevel>=req;return <button type="button" key={f} disabled={!unlocked} className={editFrame===f?"frame-choice selected":"frame-choice"} onClick={()=>unlocked&&setEditFrame(f)}><AvatarArt avatar={editAvatar} frame={f} compact/><b>{["برنز","نقره","طلایی","الماس","یاقوت","زمرد","یاقوت کبود","آمتیست","آبسیدین","پلاسما","دوزخ","قطبی","سمی","سلطنتی","کیهانی","منشوری","تیتانیوم","آسمانی","افسانه‌ای","تایتان"][i]}</b><small>{"لول "+fa(req)}</small></button>})}</div><button className="btn btn-dark btn-wide" disabled={busy} onClick={saveProfile}><Check size={17}/> ذخیره تغییرات</button><div className="profile-divider"/><h3>آمار عملکرد</h3><div className="profile-stat-row"><span>رتبه فعلی</span><b>{rankings.findIndex(p=>p.id===myId)+1>0?fa(rankings.findIndex(p=>p.id===myId)+1):'—'}</b></div><div className="profile-stat-row"><span>فعالیت‌های تکمیل‌شده</span><b>{fa(completed)}</b></div><div className="profile-stat-row"><span>امتیاز ویدئوها</span><b>{fa(videos.filter(v=>videoCompletions.some(c=>c.video_id===v.id&&c.user_id===myId)).reduce((s,v)=>s+v.points,0))}</b></div></section></div>}{tab==='settings'&&<section className="surface section-card settings-card"><div className="section-head"><div><h3>تنظیمات برنامه</h3><p>RIVAL رو مطابق سلیقه‌ات تنظیم کن.</p></div><Settings/></div><div className="setting-row"><span className="setting-icon"><Moon/></span><div><b>حالت تیره</b><small>تغییر ظاهر روشن و تیره برنامه</small></div><button className={'switch '+(dark?'on':'')} onClick={()=>setDark(!dark)}><i/></button></div><div className="setting-row"><span className="setting-icon"><Bell/></span><div><b>اعلان‌ها</b><small>مدیریت یادآوری‌ها و اطلاع‌رسانی‌ها</small></div><span className="setting-soon">به‌زودی</span></div><div className="setting-row"><span className="setting-icon"><Shield/></span><div><b>حریم خصوصی</b><small>اطلاعات رقابت فقط برای اعضای اتاق قابل مشاهده است.</small></div><Check className="gold-text"/></div><div className="setting-row"><span className="setting-icon"><CircleHelp/></span><div><b>راهنما و پشتیبانی</b><small>برای راهنمایی بیشتر با ما در ارتباط باش.</small></div><ChevronLeft/></div><button className="btn btn-danger btn-wide" onClick={()=>supabase?.auth.signOut()}><LogOut size={17}/> خروج از حساب</button></section>}
      </>}
      {message&&<div className="toast" role="status">{message}<button onClick={()=>setMessage('')}><X size={15}/></button></div>}
    </main></div>
    <nav className="mobile-nav">{nav.map(n=><button key={n.id} className={tab===n.id?'active':''} onClick={()=>setTab(n.id)}><n.icon size={21} strokeWidth={2.1}/><span>{n.label}</span></button>)}<button className={tab==='profile'?'active':''} onClick={()=>setTab('profile')}><UserRound size={21} strokeWidth={2.1}/><span>پروفایل</span></button></nav>
    {inviteModal&&<div className="modal-backdrop"><div className="modal-card"><button className="modal-x" onClick={()=>setInviteModal(null)}><X/></button><div className="modal-check"><Check/></div><span className="page-kicker">PRIVATE MATCH CREATED</span><h2>رقابتت ساخته شد!</h2><p>کد زیر رو برای دوستت بفرست.</p><div className="invite-code" dir="ltr">{inviteModal.invite_code}</div><button className="btn btn-dark btn-wide" onClick={()=>{navigator.clipboard?.writeText(inviteModal.invite_code);setMessage('کد دعوت کپی شد.');setInviteModal(null)}}>کپی کد دعوت</button><button className="modal-later" onClick={()=>setInviteModal(null)}>بعداً</button></div></div>}
  </div>
}
function UsersIcon(){return <UserRound/>}

function AvatarArt({avatar,frame,compact=false}:{avatar:string;frame:string;compact?:boolean}) {
  const emojis=["🔥","⚡","👑","💎","🐉","🦂","☄️","🦁","🐺","🦅","🛡️","🌙","☀️","🪐","🌊","🧊","♟️","🏆","🚀","🔱"];
  const colors=["#ff6a24","#e8bd42","#9b6cff","#49c7ff","#ff4c72","#45d6a5","#a78bfa","#e6a84b","#8ba4c8","#d2d7e2","#d8a443","#8d78e8","#ffc65c","#6b9cff","#26b9c9","#8ce4ff","#b5a7a0","#f2c14e","#7c8dff","#f08acb"];
  const frames:Record<string,{c:string;dark:string;light:string;style:number}>={
    bronze:{c:"#b87942",dark:"#633719",light:"#f4c18a",style:0},silver:{c:"#cbd5e1",dark:"#596575",light:"#ffffff",style:1},
    gold:{c:"#eabf45",dark:"#80520e",light:"#fff0a8",style:2},diamond:{c:"#6ee7f9",dark:"#087c9d",light:"#e8ffff",style:3},
    ruby:{c:"#fb456f",dark:"#76142e",light:"#ffc0cf",style:0},emerald:{c:"#36d399",dark:"#07583d",light:"#b6ffe0",style:1},
    sapphire:{c:"#4f8cff",dark:"#173a83",light:"#c6dcff",style:2},amethyst:{c:"#a78bfa",dark:"#4c2b91",light:"#e5d9ff",style:3},
    obsidian:{c:"#94a3b8",dark:"#171c2a",light:"#d9e1ef",style:0},plasma:{c:"#d946ef",dark:"#65106d",light:"#ffc2ff",style:1},
    inferno:{c:"#f97316",dark:"#7c210b",light:"#ffd0a1",style:2},arctic:{c:"#67e8f9",dark:"#155e75",light:"#e0fcff",style:3},
    toxic:{c:"#a3e635",dark:"#365314",light:"#eaffb5",style:0},royal:{c:"#f5d16b",dark:"#6d4c12",light:"#fff5c5",style:1},
    cosmic:{c:"#818cf8",dark:"#312e81",light:"#dddfff",style:2},prism:{c:"#f0abfc",dark:"#6b287b",light:"#fff0ff",style:3},
    titanium:{c:"#94a3b8",dark:"#374151",light:"#f8fafc",style:0},celestial:{c:"#fbbf24",dark:"#713f12",light:"#fff7c2",style:1},
    legend:{c:"#fb7185",dark:"#881337",light:"#ffe0e8",style:2},titan:{c:"#e2e8f0",dark:"#334155",light:"#ffffff",style:3}
  };
  const isCustomImage=avatar.startsWith('http');const n=Math.max(0,Number(avatar.replace("avatar",""))-1)%emojis.length;
  const glow=colors[n], f=frames[frame];
  const ornaments=Array.from({length:16},(_,i)=>{const angle=(i*22.5-90)*Math.PI/180;const x=50+39*Math.cos(angle),y=50+39*Math.sin(angle);return <g key={i} transform={`translate(${x} ${y}) rotate(${i*22.5})`}><circle r="2.1" fill={f?.light||"#cbd5e1"} stroke={f?.dark||"#64748b"} strokeWidth=".8"/><path d="M0 -4.5 2.2 0 0 4.5 -2.2 0Z" fill={f?.c||"#9ca3af"} stroke={f?.light||"#fff"} strokeWidth=".5"/></g>});
  return <div className={"avatar-art emoji-avatar frame-"+frame+(compact?" compact":"")}>
    <div className="avatar-core" style={{background:`radial-gradient(circle at 32% 22%,${glow} 0%,#343442 58%,#15151d 100%)`,boxShadow:`inset 0 3px 8px #ffffff45, inset 0 -7px 12px #0008,0 2px 8px #0008`}}>
      {isCustomImage?<img src={avatar} alt="عکس پروفایل" style={{width:"100%",height:"100%",objectFit:"cover"}}/>:<span role="img" aria-label={"RIVAL avatar "+(n+1)} style={{filter:"drop-shadow(0 3px 2px #0009)",textShadow:"0 2px 0 #ffffff66",fontSize:compact?"1.2rem":"2.65rem"}}>{emojis[n]}</span>}
    </div>
    {f&&<svg className="avatar-frame-art" viewBox="0 0 100 100" aria-hidden="true">
      <defs><linearGradient id={"frameMetal-"+frame} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={f.light}/><stop offset=".24" stopColor={f.c}/><stop offset=".5" stopColor={f.dark}/><stop offset=".72" stopColor={f.light}/><stop offset="1" stopColor={f.dark}/></linearGradient></defs>
      <circle cx="50" cy="50" r="47" fill="none" stroke={f.dark} strokeWidth="7"/>
      <circle cx="50" cy="50" r="46" fill="none" stroke={"url(#frameMetal-"+frame+")"} strokeWidth="5.5"/>
      <circle cx="50" cy="50" r="42.5" fill="none" stroke={f.light} strokeWidth="1.2"/>
      <circle cx="50" cy="50" r="39.5" fill="none" stroke={f.dark} strokeWidth="1.6"/>
      <circle cx="50" cy="50" r="36.8" fill="none" stroke={f.c} strokeWidth="1" strokeDasharray={f.style===1?"1.8 1.8":f.style===2?"3 1":"none"}/>
      {ornaments}
      {[0,90,180,270].map((deg,i)=><g key={i} transform={`rotate(${deg} 50 50)`}><path d="M50 3 C44 8 44 12 50 16 C56 12 56 8 50 3Z" fill={f.c} stroke={f.light} strokeWidth="1"/><circle cx="50" cy="8" r="1.8" fill={f.light}/></g>)}
      {f.style===0&&<circle cx="50" cy="50" r="44.5" fill="none" stroke={f.light} strokeWidth="1.2" strokeDasharray="2 3"/>}
      {f.style===1&&<circle cx="50" cy="50" r="33.5" fill="none" stroke={f.light} strokeWidth="1.4" strokeDasharray="5 2"/>}
      {f.style===2&&<path d="M50 5 Q58 12 50 19 Q42 12 50 5 M95 50 Q88 58 81 50 Q88 42 95 50 M50 95 Q42 88 50 81 Q58 88 50 95 M5 50 Q12 42 19 50 Q12 58 5 50" fill={f.c} stroke={f.light} strokeWidth="1.3"/>}
      {f.style===3&&<circle cx="50" cy="50" r="30.5" fill="none" stroke={f.light} strokeWidth="2" strokeDasharray="1 3"/>}
    </svg>}
  </div>
}
