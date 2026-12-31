import { onMounted, onUnmounted, ref, type Ref } from "vue"

export function useTopScroll(body: Ref<HTMLElement | undefined>) {
  const topBar = ref<HTMLElement>()
  const overflow = ref(0)
  let resize: ResizeObserver
  let changes: MutationObserver
  function sync(from?:HTMLElement,to?:HTMLElement) {
    if (from && to && Math.abs(to.scrollLeft-from.scrollLeft)>0.5) to.scrollLeft=from.scrollLeft
  }
  function measure() {
    const el=body.value
    if (el) overflow.value=Math.max(0,el.scrollWidth-el.clientWidth)
  }
  function observe() {
    if (!body.value) return
    resize.disconnect()
    resize.observe(body.value)
    body.value.querySelectorAll("table").forEach(t=>resize.observe(t))
    measure()
  }
  onMounted(()=>{
    resize=new ResizeObserver(measure)
    changes=new MutationObserver(observe)
    if (body.value) changes.observe(body.value,{subtree:true,childList:true})
    observe()
  })
  onUnmounted(()=>{resize.disconnect();changes.disconnect()})
  return { topBar, overflow, fromTop:()=>sync(topBar.value,body.value), fromBody:()=>sync(body.value,topBar.value) }
}
