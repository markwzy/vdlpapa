export type Video = {
  url: string
  name: string
  size: number
  preview?: string
  width: number
  height: number
  duration: number
}

type Task = { name: string; done: number; size: number; status: string; controller: AbortController }
export type Command = 'scan' | 'start' | 'cancel' | 'status'

// 浏览器只序列化此函数本身。请求必须留在网页主环境，才能使用当前页面的视频流服务。
export async function runInPage(command: Command, input: string) {
  if (location.origin !== 'https://web.telegram.org' || !location.pathname.startsWith('/k/')) {
    throw Error('请打开 Telegram Web K')
  }
  // 每个标签页独立持有任务，关闭工具栏弹窗不会中断下载。
  const host = window as Window & { __vdlTask?: Task }
  const videos = new Map<string, Video>()
  function parse(raw: string, video?: HTMLVideoElement): Video {
    const url = new URL(raw, location.origin + '/k/')
    const path = url.pathname.match(/^\/(?:k\/)?stream\/([^/]+)$/)
    if (url.origin !== location.origin || !path || url.username || url.password) throw Error('请输入 Telegram 的 stream 地址')
    const meta = JSON.parse(decodeURIComponent(path[1]!))
    const size = meta.size
    if (!Number.isSafeInteger(size) || size <= 0) throw Error('文件大小无效')
    if (meta.mimeType ? meta.mimeType !== 'video/mp4' : !/\.mp4$/i.test(meta.fileName)) throw Error('仅支持 MP4 视频')
    const name = String(meta.fileName || 'Telegram').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/\.mp4$/i, '').slice(0,120) + '.mp4'
    return { url: url.href, name, size, width: video?.videoWidth || 0, height: video?.videoHeight || 0,
      duration: video && Number.isFinite(video.duration) ? video.duration : 0 }
  }

  // 只截取已解码的画面或本地封面，不拖动播放器，也不为预览请求视频分块。
  async function capture(el: HTMLVideoElement) {
    try {
      let source: HTMLVideoElement | HTMLImageElement = el
      if (el.readyState < 2 || !el.videoWidth) {
        if (!/^(blob:|data:image\/)/.test(el.poster)) return
        source = new Image()
        source.src = el.poster
        await source.decode()
      }
      const width = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth
      const height = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight
      if (!width || !height) return
      const scale = Math.min(384 / width, 256 / height, 1)
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(width * scale))
      canvas.height = Math.max(1, Math.round(height * scale))
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
      return canvas.toDataURL('image/jpeg', 0.8)
    } catch {
      // 封面失效或画布受跨域限制时，保留视频信息和下载入口。
      return
    }
  }

  async function download(video: Video, task: Task) {
    const chunks: ArrayBuffer[] = []
    const { signal } = task.controller
    try {
      while (task.done < task.size) {
        const start = task.done
        const end = Math.min(task.size, start + 1024 * 1024) - 1
        const response = await fetch(video.url, { signal, redirect: 'error', headers: { Range: `bytes=${start}-${end}` } })
        if (!response.ok) throw Error(`请求失败（${response.status}），请重新播放视频`)
        const range = response.headers.get('Content-Range')?.match(/^bytes (\d+)-(\d+)\/(\d+)$/i)
        // 服务可能缩短分块，按实际长度推进。拒绝错位、重复或总大小变化的响应。
        const full = response.status === 200 && start === 0
        if (!full && (response.status !== 206 || !range || Number(range[1]) !== start ||
          Number(range[3]) !== task.size || Number(range[2]) > end)) throw Error('视频分块范围不匹配')
        const data = await response.arrayBuffer()
        if (!data.byteLength || data.byteLength !== (full ? task.size : Number(range![2]) - start + 1)) {
          throw Error('视频分块长度不匹配')
        }
        chunks.push(data)
        task.done += data.byteLength
      }
      signal.throwIfAborted()
      const link = document.createElement('a')
      link.href = URL.createObjectURL(new Blob(chunks, { type: 'video/mp4' }))
      link.download = task.name
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 60000)
      task.status = '已提交浏览器保存'
    } catch (e) {
      task.status = signal.aborted ? '已取消' : e instanceof Error ? e.message : '下载失败'
    }
  }

  let error = ''
  try {
    if (command === 'scan' || command === 'start') {
      const previews: Promise<void>[] = []
      for (const el of Array.from(document.querySelectorAll('video')).sort((a,b) => Number(a.paused)-Number(b.paused))) {
        for (const src of new Set([el.currentSrc, el.src, ...Array.from(el.querySelectorAll('source'), s => s.src)])) {
          if (!src.includes('stream/')) continue
          try {
            const item = parse(src, src === el.currentSrc ? el : undefined)
            const previous = videos.get(item.url)
            if (previous && (previous.width || !item.width)) continue
            videos.set(item.url, item)
            // 同一播放器可能列出多个来源，不能把当前帧套用到其他地址。
            if (command === 'scan' && src === (el.currentSrc || el.src)) {
              previews.push(capture(el).then(image => { item.preview = image }))
            }
          } catch { /* 页面还可能包含音频和非视频流，不能让它们中断扫描。 */ }
        }
      }
      await Promise.all(previews)
      if (input) {
        const item = parse(input)
        const video = videos.get(item.url) ?? item
        videos.clear()
        videos.set(item.url, video)
        if (command === 'start') {
          if (host.__vdlTask?.status === '下载中') throw Error('已有下载任务')
          if (video.size > 256 * 1024 ** 2) throw Error('文件超过 256 MiB')
          const p = Math.min(video.width, video.height)
          const name = p ? video.name.replace(/\.mp4$/, `_${p}P.mp4`) : video.name
          host.__vdlTask = { name, done: 0, size: video.size, status: '下载中', controller: new AbortController() }
          void download(video, host.__vdlTask)
        }
      }
    }
    if (command === 'cancel' && host.__vdlTask?.status === '下载中') host.__vdlTask.controller.abort()
  } catch (e) {
    error = e instanceof SyntaxError || e instanceof URIError ? '地址中的视频信息无效' : (e as Error).message
  }
  const task = host.__vdlTask
  return { videos: [...videos.values()], error, task: task && {
    name: task.name, done: task.done, size: task.size, status: task.status,
  } }
}
