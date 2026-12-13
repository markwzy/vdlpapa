import { runInPage } from '../utils/page'

export default defineContentScript({
  matches: ['https://web.telegram.org/k/*'],
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    let menu: HTMLButtonElement | undefined
    function close() {
      menu?.remove()
      menu = undefined
    }

    function notify(message: string) {
      const notice = document.createElement('div')
      notice.textContent = message
      notice.setAttribute('role', 'status')
      notice.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:2147483647;background:#0f172a;color:white;padding:12px 18px;border-radius:12px;font:14px system-ui;pointer-events:none'
      document.body.append(notice)
      setTimeout(() => notice.remove(), 3500)
    }

    window.addEventListener('contextmenu', event => {
      close()
      if (!event.isTrusted || event.shiftKey) return
      // 播放控件可能覆盖视频。只接受点击位置与视频处于同一播放器的情况，避免误选弹层后的媒体。
      const target = event.target
      if (!(target instanceof Element)) return
      const video = target instanceof HTMLVideoElement ? target :
        document.elementsFromPoint(event.clientX, event.clientY).find((el): el is HTMLVideoElement =>
          el instanceof HTMLVideoElement && !!el.parentElement?.contains(target) && el.parentElement !== document.body)
      const src = video?.currentSrc || video?.src
      if (!src || !/^https:\/\/web\.telegram\.org\/(k\/)?stream\//.test(src)) return
      event.preventDefault()
      event.stopImmediatePropagation()

      const button = document.createElement('button')
      menu = button
      button.type = 'button'
      button.textContent = '↓　下载此视频'
      button.style.cssText = 'all:initial;position:fixed;z-index:2147483647;cursor:pointer;font:600 14px system-ui;background:white;color:#0369a1;border-radius:12px;box-shadow:0 4px 24px #0003;padding:14px 20px'
      document.body.append(button)
      button.style.left = Math.max(0, Math.min(event.clientX, innerWidth - button.offsetWidth - 6)) + 'px'
      button.style.top = Math.max(0, Math.min(event.clientY, innerHeight - button.offsetHeight - 6)) + 'px'
      button.focus({ preventScroll: true })
      button.onclick = async click => {
        if (!click.isTrusted) return
        close()
        // 固定右击时的地址，聊天列表复用播放器后也不会下载另一条消息。
        const { error, task } = await runInPage('start', src)
        notify(error || (task?.status === '下载中' ? '已开始下载，可在插件中查看进度或取消' : task?.status || '下载失败'))
      }
    }, true)
    window.addEventListener('pointerdown', event => {
      if (menu && event.target !== menu) close()
    }, true)
    window.addEventListener('keydown', event => {
      if (event.key === 'Escape') close()
    }, true)
    window.addEventListener('scroll', close, true)
    window.addEventListener('blur', close)
  },
})
