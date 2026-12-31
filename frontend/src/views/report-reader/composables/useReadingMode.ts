import { onMounted, onUnmounted, ref } from "vue"

export function useReadingMode() {
  const fullscreen = ref(false)
  let native = false
  function sync() {
    if (native && !document.fullscreenElement) {
      native = false
      fullscreen.value = false
    }
  }
  async function toggleScreen() {
    if (fullscreen.value) {
      fullscreen.value = false
      if (native && document.fullscreenElement) await document.exitFullscreen()
      return
    }
    fullscreen.value = true
    // 整页全屏保留挂在 body 上的安全水印，不支持时使用窗口内全屏。
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      try {
        native = true
        await document.documentElement.requestFullscreen()
        if (!fullscreen.value && document.fullscreenElement) await document.exitFullscreen()
      } catch { native = false }
    }
  }
  function escape(e: KeyboardEvent) {
    if (e.key === "Escape" && fullscreen.value && !document.querySelector("dialog[open]")) void toggleScreen()
  }
  onMounted(() => {
    document.addEventListener("fullscreenchange",sync)
    document.addEventListener("keydown",escape)
  })
  onUnmounted(() => {
    document.removeEventListener("fullscreenchange",sync)
    document.removeEventListener("keydown",escape)
    if (fullscreen.value) void toggleScreen()
  })
  return { fullscreen, toggleScreen }
}
