<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { formatAmountDraft, toLatinDigits } from '../../utils/localization'

const value = defineModel<string>({ required: true })
const control = ref<{ inputRef: HTMLInputElement }>()
let inputType = ''
let insertedText = ''
let previousValid = true

function isSeparator(char: string) {
  return char === '٬' || char === ','
}

async function update(draft: string) {
  const input = control.value?.inputRef
  const start = input?.selectionStart ?? draft.length
  let characters = [...draft.slice(0, start)].filter(char => !isSeparator(char)).length
  const normalizeTyping = previousValid && (
    (inputType === 'insertText' && !/[,٬]/.test(insertedText)) || inputType.startsWith('delete')
  )
  const normalized = normalizeTyping ? draft.replace(/٬/g, '') : draft
  const formatted = formatAmountDraft(normalized)
  const valid = !/[,٬]/.test(normalized) || formatAmountDraft(normalized) !== normalized
    || /^[+-]?[0-9۰-۹٠-٩]{1,3}(?:[,٬][0-9۰-۹٠-٩]{3})+(?:[.٫][0-9۰-۹٠-٩]*)?$/.test(normalized)
  previousValid = valid
  inputType = ''
  insertedText = ''
  value.value = valid ? toLatinDigits(formatted).replace(/٬/g, '').replace('٫', '.') : normalized
  await nextTick()
  if (!input || input.value !== draft && input.value !== formatted) return
  if (!valid) {
    input.value = formatted
    if (document.activeElement === input) input.setSelectionRange(start, start)
    return
  }
  let cursor = 0
  while (characters > 0 && cursor < formatted.length) {
    if (!isSeparator(formatted[cursor]!)) characters--
    cursor++
  }
  input.value = formatted
  if (document.activeElement === input) input.setSelectionRange(cursor, cursor)
}

function movePastSeparator(event: KeyboardEvent) {
  const input = event.target as HTMLInputElement
  const cursor = input.selectionStart
  if (cursor === null || cursor !== input.selectionEnd) return
  if (event.key === 'Backspace' && input.value[cursor - 1] === '٬') {
    input.setSelectionRange(cursor - 1, cursor - 1)
  } else if (event.key === 'Delete' && input.value[cursor] === '٬') {
    input.setSelectionRange(cursor + 1, cursor + 1)
  }
}
</script>

<template>
  <UInput ref="control" :model-value="formatAmountDraft(value)" inputmode="decimal" dir="ltr" maxlength="40"
    placeholder="مثلاً ۱٬۲۵۰٬۰۰۰" class="w-full" :ui="{ base: 'min-h-11' }"
    @beforeinput="inputType = ($event as InputEvent).inputType; insertedText = ($event as InputEvent).data ?? ''"
    @update:model-value="update" @keydown="movePastSeparator" />
</template>
