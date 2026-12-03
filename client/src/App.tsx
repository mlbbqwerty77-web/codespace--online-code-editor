import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { Braces, Code2, Download, ExternalLink, Maximize2, Menu, Moon, Play, RotateCcw, Save, Search, Settings, Share2, Sun, Terminal, Trash2, X } from 'lucide-react'
import axios from 'axios'
import JSZip from 'jszip'
import { Toaster, toast } from 'react-hot-toast'
import './App.css'

const Editor = lazy(() => import('@monaco-editor/react'))
const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api', withCredentials: true })

type Code = { html: string; css: string; javascript: string }
const starter: Code = {
  html: '<main class="card">\n  <span class="eyebrow">CODESPACE</span>\n  <h1>Hello, developer.</h1>\n  <p>Edit this project and watch it update live.</p>\n  <button id="action">Run an action</button>\n</main>',
  css: 'body {\n  margin: 0;\n  min-height: 100vh;\n  display: grid;\n  place-items: center;\n  background: #111318;\n  color: #f7f7f8;\n  font-family: Inter, sans-serif;\n}\n.card { text-align: center; }\n.eyebrow { color: #8b8cf8; letter-spacing: .16em; }\nh1 { margin: 16px 0 8px; font-size: 48px; }\np { color: #a4a7b3; }\nbutton { margin-top: 18px; border: 0; border-radius: 8px; padding: 12px 18px; background: #7475ef; color: white; cursor: pointer; }',
  javascript: 'document.querySelector("#action")?.addEventListener("click", () => {\n  console.log("CodeSpace action completed");\n  alert("Hello from your playground!");\n});'
}

function buildDocument(code: Code, executionId: string) {
  const safeId = JSON.stringify(executionId)
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:"><style>${code.css}</style></head><body>${code.html}<script>
const send=(type,args)=>parent.postMessage({type,executionId:${safeId},args:args.map(v=>{if(v instanceof Error)return v.name+": "+v.message;try{return typeof v==="undefined"?"undefined":typeof v==="object"?JSON.stringify(v):String(v)}catch{return "[Circular]"}})}, "*");
["log","info","warn","error"].forEach(level=>{const original=console[level];console[level]=(...args)=>{send("console",{level,args});original(...args)}});window.onerror=(m,s,l,c,e)=>send("error",[e?.message||m,l,c]);window.onunhandledrejection=e=>send("error",[String(e.reason)]);
${code.javascript}
</script></body></html>`
}

function Header() {
  const [menu, setMenu] = useState(false)
  return <header className="nav"><Link className="brand" to="/"><span className="brand-mark"><Code2 size={18}/></span>CodeSpace</Link><button className="mobile-menu" onClick={() => setMenu(!menu)} aria-label="Toggle menu"><Menu size={20}/></button><nav className={menu ? 'open' : ''}><Link to="/explore">Explore</Link><Link to="/dashboard">Dashboard</Link><Link to="/playground">Playground</Link><Link className="nav-login" to="/login">Log in</Link><Link className="nav-primary" to="/register">Create account</Link></nav></header>
}

function Landing() {
  return <><Header/><main className="landing">
    <section className="hero-copy"><div className="eyebrow">Browser-based development</div><h1>Build ideas faster.<br/><span>Right in your browser.</span></h1><p>Write HTML, CSS and JavaScript in a fast, focused workspace. Preview instantly and share what you create.</p><div className="hero-actions"><Link className="button primary" to="/playground">Start coding <Code2 size={17}/></Link><Link className="button secondary" to="/explore">Explore projects</Link></div></section>
    <section className="demo"><div className="demo-toolbar"><div className="dots"><i/><i/><i/></div><span>Untitled project</span><span className="demo-run"><Play size={13}/> Run</span></div><div className="demo-body"><div className="demo-code"><b>HTML</b><pre>{'<main class="welcome">\n  <h1>Hello World</h1>\n  <button>Get started</button>\n</main>'}</pre></div><div className="demo-preview"><div><span className="demo-pill">LIVE PREVIEW</span><h2>Hello World</h2><button>Get started</button></div></div></div></section>
  </main></>
}

function AuthPage({ register = false }: { register?: boolean }) {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true); setError('')
    const form = new FormData(event.currentTarget)
    const payload = { email: String(form.get('email')), password: String(form.get('password')), ...(register ? { username: String(form.get('username')), confirmPassword: String(form.get('confirmPassword')) } : {}) }
    try { await api.post(register ? '/auth/register' : '/auth/login', payload); navigate('/dashboard') } catch (e: any) { setError(e.response?.data?.error || 'Unable to authenticate') } finally { setBusy(false) }
  }
  return <main className="auth-wrap"><Link className="brand auth-brand" to="/"><span className="brand-mark"><Code2 size={18}/></span>CodeSpace</Link><form className="auth-card" onSubmit={submit}><h1>{register ? 'Create an account' : 'Welcome back'}</h1><p>{register ? 'Start building and saving projects.' : 'Sign in to continue to CodeSpace.'}</p>{error && <div className="error-box">{error}</div>} {register && <label>Username<input name="username" required minLength={3}/></label>}<label>Email<input name="email" type="email" required/></label><label>Password<input name="password" type="password" required minLength={8}/></label>{register && <label>Confirm password<input name="confirmPassword" type="password" required minLength={8}/></label>}<button className="auth-submit" disabled={busy}>{busy ? 'Please wait...' : register ? 'Create account' : 'Log in'}</button><span className="auth-switch">{register ? 'Already have an account?' : 'New to CodeSpace?'} <Link to={register ? '/login' : '/register'}>{register ? 'Log in' : 'Create account'}</Link></span></form></main>
}

function Playground() {
  const { slug } = useParams()
  const [code, setCode] = useState<Code>(() => { try { const saved = localStorage.getItem('codespace-draft'); return saved ? JSON.parse(saved) : starter } catch { return starter } })
  const [active, setActive] = useState<'html' | 'css' | 'javascript'>('html')
  const [srcDoc, setSrcDoc] = useState('')
  const [consoleLines, setConsoleLines] = useState<{ level: string; text: string }[]>([])
  const [consoleOpen, setConsoleOpen] = useState(true)
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop')
  const [layout] = useState('beside')
  const [title, setTitle] = useState('Untitled project')
  const [runKey, setRunKey] = useState(0)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  useEffect(() => { localStorage.setItem('codespace-draft', JSON.stringify(code)) }, [code])
  useEffect(() => { const timer = setTimeout(() => { setRunKey(k => k + 1); setConsoleLines([]); setSrcDoc(buildDocument(code, crypto.randomUUID())) }, 700); return () => clearTimeout(timer) }, [code])
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!iframeRef.current || event.source !== iframeRef.current.contentWindow) return
      const data = event.data as { type?: string; executionId?: string; args?: { level?: string; args?: string[] } | string[] }
      if (!data || typeof data.type !== 'string') return
      if (data.type === 'console') {
        const payload = data.args as { level: string; args: string[] }
        setConsoleLines(lines => [...lines, { level: payload.level, text: payload.args.join(' ') }])
      } else if (data.type === 'error') setConsoleLines(lines => [...lines, { level: 'error', text: (data.args as unknown as string[]).join(' ') }])
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [runKey])
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => { if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { setRunKey(k => k + 1); setSrcDoc(buildDocument(code, crypto.randomUUID())) } }
    window.addEventListener('keydown', keydown); return () => window.removeEventListener('keydown', keydown)
  }, [code])

  useEffect(() => { if (!slug) return; api.get(`/public/projects/${slug}`).then(r => { const p=r.data.data; setTitle(p.title); setCode({html:p.html,css:p.css,javascript:p.javascript}) }).catch(()=>toast.error('Public project not found')) }, [slug])

  const run = () => { setConsoleLines([]); setSrcDoc(buildDocument(code, crypto.randomUUID())) }
  const save = () => {
    localStorage.setItem('codespace-draft', JSON.stringify(code))
    toast.success('Draft saved locally')
  }
  const download = async () => {
    const zip = new JSZip()
    zip.file('index.html', `<!doctype html>\n<html><head><meta charset="utf-8"><link rel="stylesheet" href="styles.css"></head><body>${code.html}<script src="script.js"></script></body></html>`)
    zip.file('styles.css', code.css); zip.file('script.js', code.javascript)
    const blob = await zip.generateAsync({ type: 'blob' }); const url = URL.createObjectURL(blob); const link=document.createElement('a'); link.href=url; link.download='codespace-project.zip'; link.click(); URL.revokeObjectURL(url)
  }

  return <div className="ide">
    <header className="ide-header"><Link className="brand ide-brand" to="/"><span className="brand-mark"><Code2 size={17}/></span></Link><input className="project-title" value={title} onChange={e => setTitle(e.target.value)} aria-label="Project title"/><div className="ide-actions"><button onClick={save} title="Save"><Save size={16}/><span>Save</span></button><button className="run-button" onClick={run} title="Run"><Play size={15} fill="currentColor"/><span>Run</span></button><button onClick={() => { navigator.clipboard.writeText(location.href); toast.success('Share link copied') }} title="Share"><Share2 size={16}/></button><button onClick={download} title="Download"><Download size={16}/></button><Link className="icon-button" to="/dashboard" title="Settings"><Settings size={16}/></Link></div></header>
    <main className={`ide-workspace layout-${layout}`}>
      <section className="editor-panel">
        <div className="editor-tabs">
          {(['html','css','javascript'] as const).map(tab => (
            <button key={tab} className={active === tab ? 'active' : ''} onClick={() => setActive(tab)}>
              {tab === 'javascript' ? 'JS' : tab.toUpperCase()}<span>{tab === 'html' ? '<>' : tab === 'css' ? '#' : 'JS'}</span>
            </button>
          ))}
        </div>
        <Suspense fallback={<div className="loading">Loading editor...</div>}>
          <Editor height="100%" language={active === 'javascript' ? 'javascript' : active} theme="vs-dark" value={code[active]} onChange={value => setCode(current => ({ ...current, [active]: value || '' }))} options={{ fontSize:14, minimap:{enabled:false}, fontFamily:'JetBrains Mono, monospace', wordWrap:'on', automaticLayout:true, padding:{top:12} }}/>
        </Suspense>
      </section>
      <section className="preview-panel"><div className="preview-toolbar"><span>Preview</span><div><button onClick={() => setViewport('desktop')} className={viewport==='desktop'?'active':''}>D</button><button onClick={() => setViewport('tablet')} className={viewport==='tablet'?'active':''}>T</button><button onClick={() => setViewport('mobile')} className={viewport==='mobile'?'active':''}>M</button><button onClick={run}><RotateCcw size={14}/></button><button onClick={() => document.querySelector('.preview-frame')?.requestFullscreen()}><Maximize2 size={14}/></button></div></div><div className="preview-stage"><iframe key={runKey} ref={iframeRef} className={`preview-frame ${viewport}`} title="Project preview" sandbox="allow-scripts" srcDoc={srcDoc || buildDocument(code, 'initial')}/></div>{consoleOpen && <section className="console"><div className="console-head"><span><Terminal size={14}/> Console</span><div><button onClick={()=>setConsoleLines([])}>Clear</button><button onClick={()=>setConsoleOpen(false)}><X size={14}/></button></div></div><div className="console-output">{consoleLines.length === 0 ? <span className="console-empty">Console output is empty</span> : consoleLines.map((line,i)=><div key={i} className={line.level}><time>{new Date().toLocaleTimeString()}</time><span>{line.text}</span></div>)}</div></section>} {!consoleOpen && <button className="console-closed" onClick={()=>setConsoleOpen(true)}><Terminal size={14}/> Console</button>}</section>
    </main>
  </div>
}

function Dashboard() {
  const [projects,setProjects]=useState<any[]>([])
  const [search,setSearch]=useState('')
  useEffect(()=>{api.get('/projects',{params:{search}}).then(r=>setProjects(r.data.data.projects)).catch(()=>setProjects([]))},[search])
  const remove = async (id:string) => { if(!confirm('Delete this project?')) return; try{await api.delete(`/projects/${id}`);setProjects(p=>p.filter(x=>x._id!==id));toast.success('Project deleted')}catch{toast.error('Could not delete project')} }
  return <><Header/><main className="content-page"><div className="page-heading"><div><div className="eyebrow">Workspace</div><h1>Dashboard</h1></div><Link className="button primary" to="/playground">New project</Link></div><div className="stats"><div><span>Total projects</span><strong>{projects.length}</strong></div><div><span>Public</span><strong>{projects.filter(p=>p.visibility==='public').length}</strong></div><div><span>Private</span><strong>{projects.filter(p=>p.visibility==='private').length}</strong></div></div><div className="search-row"><Search size={17}/><input placeholder="Search projects..." value={search} onChange={e=>setSearch(e.target.value)}/></div><section className="project-grid">{projects.map(p=><article className="project-card" key={p._id}><div className="project-preview"><Braces size={28}/></div><h2>{p.title}</h2><p>{p.description||'No description'}</p><div className="card-meta"><span>{p.visibility}</span><Link to={`/playground/${p.slug}`}>Open</Link><button onClick={()=>remove(p._id)} aria-label="Delete project"><Trash2 size={15}/></button></div></article>)}</section>{projects.length===0&&<div className="empty-state"><Braces size={32}/><h2>No projects yet</h2><p>Create your first project in the playground.</p><Link className="button primary" to="/playground">Create project</Link></div>}</main></>
}

function Explore() {
  const [projects,setProjects]=useState<any[]>([])
  const [search,setSearch]=useState('')
  useEffect(()=>{api.get('/public/projects',{params:{search}}).then(r=>setProjects(r.data.data.projects)).catch(()=>setProjects([]))},[search])
  return <><Header/><main className="content-page"><div className="page-heading"><div><div className="eyebrow">Community</div><h1>Explore projects</h1></div></div><div className="search-row"><Search size={17}/><input placeholder="Search public projects..." value={search} onChange={e=>setSearch(e.target.value)}/></div><section className="project-grid">{projects.map(p=><article className="project-card" key={p._id}><div className="project-preview"><Braces size={28}/></div><h2>{p.title}</h2><p>{p.description||'A community project created in CodeSpace.'}</p><div className="card-meta"><span>{p.viewsCount||0} views</span><Link to={`/playground/${p.slug}`}>Open <ExternalLink size={13}/></Link></div></article>)}</section>{projects.length===0&&<div className="empty-state"><Search size={32}/><h2>No public projects found</h2><p>Be the first to publish a project.</p></div>}</main></>
}

function SettingsPage() {
  const [theme,setTheme]=useState('dark')
  return <><Header/><main className="content-page narrow"><div className="page-heading"><div><div className="eyebrow">Account</div><h1>Settings</h1></div></div><section className="settings-card"><h2>Appearance</h2><div className="setting-row"><div><strong>Theme</strong><p>Choose your preferred interface theme.</p></div><button className="theme-button" onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Moon size={16}/>:<Sun size={16}/>} {theme}</button></div></section></main></>
}

export default function App() {
  return <BrowserRouter><Toaster position="bottom-right"/><Routes><Route path="/" element={<Landing/>}/><Route path="/login" element={<AuthPage/>}/><Route path="/register" element={<AuthPage register/>}/><Route path="/dashboard" element={<Dashboard/>}/><Route path="/explore" element={<Explore/>}/><Route path="/settings" element={<SettingsPage/>}/><Route path="/playground" element={<Playground/>}/><Route path="/playground/:slug" element={<Playground/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes></BrowserRouter>
}
