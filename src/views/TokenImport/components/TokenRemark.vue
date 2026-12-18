<template>
  <div class="remark" :class="{ editing }" @dragstart.stop.prevent>
    <textarea
      v-if="editing"
      ref="editor"
      v-model="draft"
      rows="2"
      :aria-label="`编辑 ${name} 的备注`"
      placeholder="输入备注，回车保存"
      @keydown="handleKeydown"
      @blur="finish(true)"
    />
    <button
      v-else
      ref="trigger"
      type="button"
      :aria-label="`编辑 ${name} 的备注${value ? `，${value}` : ''}`"
      :title="value || '添加备注'"
      @click="edit"
    >
      <n-icon aria-hidden="true"><CreateOutline /></n-icon>
      <span>{{ value || "添加备注" }}</span>
    </button>
  </div>
</template>

<script setup>
import { CreateOutline } from "@vicons/ionicons5";
import { nextTick, ref } from "vue";

const props = defineProps({ name: String, value: String });
const emit = defineEmits(["save"]);
const editing = ref(false);
const draft = ref("");
const editor = ref(null);
const trigger = ref(null);

async function edit() {
  draft.value = props.value || "";
  editing.value = true;
  await nextTick();
  editor.value?.focus();
}

function finish(save) {
  if (!editing.value) return;
  editing.value = false;
  if (save && draft.value !== (props.value || "")) emit("save", draft.value);
}

async function handleKeydown(event) {
  // 输入法选词也可能触发 Enter 或 Escape。
  if (event.isComposing || event.keyCode === 229 || event.shiftKey) return;
  if (event.key !== "Enter" && event.key !== "Escape") return;
  event.preventDefault();
  event.stopPropagation();
  finish(event.key === "Enter");
  await nextTick();
  trigger.value?.focus();
}
</script>

<style scoped>
.remark {
  min-width: 0;
  position: relative;
  width: fit-content;
  max-width: 100%;
}

.remark.editing {
  width: 100%;
}

button {
  display: flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  min-height: 26px;
  font-size: 13px;
  color: var(--text-secondary);
}

button:hover {
  color: var(--primary-color);
}

span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

textarea {
  display: block;
  width: 100%;
  resize: vertical;
  padding: 6px 8px;
  font-size: 14px;
  border-radius: 6px;
  background: var(--bg-primary);
  color: var(--text-primary);
  border: 1px solid var(--border-light);
}

button:focus-visible,
textarea:focus {
  outline: 2px solid var(--primary-color);
  outline-offset: 2px;
}
</style>
