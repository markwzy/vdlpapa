import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Download, RefreshCw, Send } from 'lucide-react'
import { runInPage, type Command, type Video } from '../../utils/page'
import './style.css'

const size = (n: number) => (n / 1024 ** 2).toFixed(2) + ' MiB'
const resolution = (v: Video) => v.width ? v.width + ' × ' + v.height : '分辨率未知'

function Popup() {
  const [videos, list] = useState<Video[]>([])
  const [index, select] = useState(0)
  const [task, update] = useState<Awaited<ReturnType<typeof runInPage>>['task']>()
  const [error, report] = useState('')
  const [ready, enable] = useState(false)
  const [input, edit] = useState('')
  const [menu, showMenu] = useState<{ url: string; x: number; y: number }>()
  const video = videos[index]
  const busy = task?.status === '下载中'

  useEffect(() => {
    if (!menu) return
    const close = () => showMenu(undefined)
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    window.addEventListener('click', close)
    window.addEventListener('scroll', close, true)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('click', close)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('keydown', escape)
    }
  }, [menu])

  async function send(command: Command, value = '') {
    try {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
      if (!tab?.url?.startsWith('https://web.telegram.org/k/') || !tab.id) throw Error()
      const [reply] = await browser.scripting.executeScript({
        target: { tabId: tab.id }, world: 'MAIN', func: runInPage, args: [command, value],
      })
      const result = reply?.result
      if (!result) throw Error()
      enable(true)
      update(result.task)
      report(result.error)
      if (command === 'scan') {
        list(result.error ? [] : result.videos)
        select(0)
      }
    } catch {
      enable(false)
      update(undefined)
      report('请在 Telegram Web K 中打开视频，再点击插件图标。')
    }
  }

  useEffect(() => { void send('scan') }, [])
  useEffect(() => {
    if (!busy) return
    const timer = setTimeout(() => void send('status'), 500)
    return () => clearTimeout(timer)
  }, [busy, task])

  return <main className="space-y-4 bg-slate-50 p-5 text-sm text-slate-800">
    <header className="flex items-center gap-3">
      <span className="rounded-xl bg-sky-500 p-2.5 text-white"><Send size={19}/></span>
      <h1 className="text-base font-bold">Telegram 视频下载助手</h1>
      <button className="ml-auto rounded-lg p-2 hover:bg-sky-100" aria-label="重新扫描" onClick={() => send('scan')}><RefreshCw size={16}/></button>
    </header>
    {error && <p role="alert" className="text-amber-800">{error}</p>}
    {!ready ? <a className="block rounded-xl bg-sky-600 p-3 text-center font-semibold text-white" href="https://web.telegram.org/k/" target="_blank" rel="noreferrer">打开 Telegram Web K</a> : <>
      {video ? <section aria-label="选择视频" className="max-h-72 space-y-2 overflow-y-auto">
        {videos.map((v,i) => <button key={v.url} aria-pressed={i === index} onClick={() => select(i)}
          onContextMenu={event => {
            if (busy || event.shiftKey) return
            event.preventDefault()
            select(i)
            showMenu({url: v.url, x: Math.min(event.clientX, innerWidth - 150), y: Math.min(event.clientY, innerHeight - 52)})
          }}
          className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-2 text-left hover:border-sky-400 aria-pressed:border-sky-500 aria-pressed:bg-sky-50">
          <span className="relative flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-900 text-xs text-slate-300">
            {v.preview ? <img alt={v.name + ' 预览'} src={v.preview} className="size-full object-contain"/> : '暂无画面'}
            {v.duration > 0 && <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 text-white">
              {Math.floor(v.duration/60)}:{String(Math.floor(v.duration%60)).padStart(2,'0')}
            </span>}
          </span>
          <span className="min-w-0 space-y-1">
            <span className="block truncate font-semibold" title={v.name}>{v.name}</span>
            <span className="block text-xs text-slate-600">{resolution(v)} {v.width ? v.width === v.height ? '方形' : v.width > v.height ? '横屏' : '竖屏' : ''}</span>
            <span className="block text-xs text-slate-500">MP4 · {size(v.size)}</span>
          </span>
        </button>)}
      </section> : <p>未识别到 MP4 视频。请播放视频后重新扫描，或手动输入地址。</p>}
      {menu && !busy && <button autoFocus className="fixed z-10 rounded-xl bg-white px-5 py-3 font-semibold text-sky-700 shadow-lg ring-1 ring-slate-200 hover:bg-sky-50"
        style={{ left: menu.x, top: menu.y }} onClick={() => send('start', menu.url)}>↓　下载此视频</button>}
      {video && !video.preview && <p className="text-xs text-slate-500">请在网页播放该视频，再点击右上角重新扫描获取画面。</p>}
      {!busy && <details><summary className="text-sky-700">手动输入 stream 地址</summary>
        <form className="mt-2 flex gap-2" onSubmit={e => {e.preventDefault(); void send('scan', input.trim())}}>
          <input className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white p-2" placeholder="stream/%7B…" value={input} onChange={e => edit(e.target.value)}/>
          <button disabled={!input.trim()} className="px-2 text-sky-700">解析</button>
        </form>
      </details>}
      {task && <section role="status" className="space-y-1 text-xs">
        <div className="truncate">{task.name}</div>
        <progress className="w-full accent-sky-600" value={task.done} max={task.size}/>
        <p>{task.status} · {(100*task.done/task.size).toFixed(1)}% · {size(task.done)} / {size(task.size)}</p>
      </section>}
      {busy ? <button className="w-full rounded-xl bg-red-50 p-3 text-red-700" onClick={() => send('cancel')}>取消下载</button> :
        <button className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 p-3 font-semibold text-white hover:bg-sky-700" disabled={!video || video.size > 256*1024**2} onClick={() => video && send('start',video.url)}>
          <Download size={17}/>{video && video.size > 256*1024**2 ? '文件超过 256 MiB' : '下载所选视频'}
        </button>}
    </>}
    <p className="text-xs text-slate-500">仅保存有权下载的视频 · 下载期间请保留网页</p>
  </main>
}
createRoot(document.getElementById('root')!).render(<Popup />)
