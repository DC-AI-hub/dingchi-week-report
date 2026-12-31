<script setup lang="ts">
import { computed, onMounted, ref } from "vue"
import { Eye, EyeOff, GripVertical, Pin, X, Columns3 } from "lucide-vue-next"
import { defaults, type Column, type Settings } from "../composables/useColumns"

const props = defineProps<{settings:Settings;saving:boolean;failed:boolean}>()
const emit = defineEmits<{apply:[value:Settings];close:[]}>()
const draft = ref({...props.settings,columns:props.settings.columns.map(c=>({...c}))})
const dialog = ref<HTMLDialogElement>()
const search = ref("")
const group = ref("")
const groups = [...new Set(props.settings.columns.map(c=>c.group))]
const filtered = computed(()=>draft.value.columns.filter(c=>
  (!group.value || c.group===group.value) && (c.label+c.group).includes(search.value.trim())))
const count = computed(()=>draft.value.columns.filter(c=>c.show).length)
const dragging = ref("")
function move(from:string,to:string) {
  const cols = draft.value.columns
  const i=cols.findIndex(c=>c.key===from)
  const j=cols.findIndex(c=>c.key===to)
  if (i>=0 && j>=0 && i!==j) cols.splice(j,0,...cols.splice(i,1))
}
function toggle(col:Column) {
  col.show=!col.show
  if (!col.show && col.key===draft.value.pinned) draft.value.pinned=""
}
function pin(col:Column) {
  col.show=true
  draft.value.pinned=draft.value.pinned===col.key?"":col.key
}
function reset() {
  draft.value=defaults()
  group.value=search.value=""
}
onMounted(()=>dialog.value?.showModal())
</script>
<template>
  <dialog ref="dialog" aria-label="列设置" @cancel="saving && $event.preventDefault()" @close="emit('close')">
    <form @submit.prevent="emit('apply',draft)">
      <header><Columns3 :size="20"/><strong>列设置</strong><small>显示 {{ count }} / {{ draft.columns.length }} 列</small>
        <button type="button" :disabled="saving" aria-label="关闭" @click="emit('close')"><X :size="20"/></button>
      </header>
      <div class="line"><b>显示模式</b>
        <button v-for="mode in ['紧凑','标准','宽松']" :key="mode" type="button"
          :aria-pressed="draft.density===mode" @click="draft.density=mode">{{ mode }}</button>
      </div>
      <div class="line">
        <input v-model="search" type="search" placeholder="搜索字段或分组" aria-label="搜索字段或分组">
        <select v-model="group" aria-label="字段分组"><option value="">全部分组</option>
          <option v-for="name in groups" :key="name">{{ name }}</option>
        </select>
      </div>
      <div class="row heading"><span>字段 · 拖动排序</span><span>宽度(px)</span><span>显示</span><span>冻结</span></div>
      <div class="fields">
        <div v-for="(col,i) in filtered" :key="col.key" class="row"
          @dragover.prevent @drop.prevent="move(dragging,col.key)">
          <button type="button" class="handle" draggable="true" :aria-label="col.label+'，按上下键调序'"
            @dragstart="dragging=col.key" @dragend="dragging=''"
            @keydown.up.prevent="move(col.key,filtered[i-1]?.key || '')"
            @keydown.down.prevent="move(col.key,filtered[i+1]?.key || '')">
            <GripVertical :size="16"/><span>{{ col.label }}<small>{{ col.group }}</small></span>
          </button>
          <input v-model.number="col.width" type="number" required min="100" max="600" :aria-label="col.label+'宽度'">
          <button type="button" :aria-label="'显示'+col.label" :aria-pressed="col.show" @click="toggle(col)">
            <component :is="col.show?Eye:EyeOff" :size="18"/>
          </button>
          <button type="button" :aria-label="'冻结'+col.label" :aria-pressed="draft.pinned===col.key" @click="pin(col)">
            <Pin :size="17"/>
          </button>
        </div>
        <p v-if="!filtered.length">没有匹配字段</p>
      </div>
      <footer>
        <button type="button" @click="reset">恢复默认</button>
        <button type="button" @click="draft.pinned=''">取消冻结</button>
        <button type="button" @click="draft.columns.forEach(c=>c.show=true)">全部显示</button>
        <span v-if="!count">请至少选择一列</span>
        <span v-if="failed" role="alert">保存失败，请重试</span>
        <button type="button" :disabled="saving" class="cancel" @click="emit('close')">取消</button>
        <button class="apply" :disabled="!count || saving">{{ saving?"保存中":"应用" }}</button>
      </footer>
    </form>
  </dialog>
</template>
<style scoped src="./ColumnSettings.css"></style>
