export type LeadPayload = {
  name: string
  contact: string
  idea: string
  selectedAgent: string | null
  source: string
  file: File | null
  architectureBrief?: string
  architectureJson?: string
}

export type LeadSubmitResult =
  | { ok: true; mode: 'remote'; message: string }
  | { ok: false; code: 'validation' | 'network' | 'unconfigured'; error: string }

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024 // 10 MB

export const IS_REMOTE_LEAD_ENABLED = Boolean(
  (import.meta.env.VITE_LEAD_ENDPOINT as string | undefined)?.trim(),
)

const MAX_TELEGRAM_TEXT_LENGTH = 1750

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`
  return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`
}

export function buildLeadText(payload: LeadPayload): string {
  const lines: string[] = ['Запрос на внедрение · Suntra', '']
  const name = payload.name.trim()
  const contact = payload.contact.trim()
  const idea = payload.idea.trim()

  if (name) lines.push(`Контактное лицо: ${name}`)
  if (contact) lines.push(`Способ связи: ${contact}`)
  if (payload.selectedAgent) lines.push(`Направление: ${payload.selectedAgent}`)
  if (idea) lines.push(`Задача: ${idea}`)
  if (payload.file) {
    lines.push(`Вложение: ${payload.file.name} (${formatFileSize(payload.file.size)})`)
  }
  if (payload.architectureBrief?.trim()) {
    lines.push('', payload.architectureBrief.trim())
  }

  return lines.join('\n')
}

export function buildLeadTelegramUrl(baseUrl: string, payload: LeadPayload): string {
  const fullText = buildLeadText(payload)
  const text =
    fullText.length > MAX_TELEGRAM_TEXT_LENGTH
      ? `${fullText.slice(0, MAX_TELEGRAM_TEXT_LENGTH - 32).trimEnd()}\n\n[полный бриф скопирован]`
      : fullText
  const separator = baseUrl.includes('?') ? '&' : '?'
  return `${baseUrl}${separator}text=${encodeURIComponent(text)}`
}

export function buildLeadMailto(email: string, payload: LeadPayload): string {
  const subjectParts = ['Запрос на внедрение · Suntra']
  if (payload.selectedAgent) subjectParts.push(payload.selectedAgent)
  if (payload.name.trim()) subjectParts.push(payload.name.trim())

  const subject = encodeURIComponent(subjectParts.join(' — '))
  const body = encodeURIComponent(buildLeadText(payload))
  return `mailto:${email}?subject=${subject}&body=${body}`
}

export async function submitLead(payload: LeadPayload): Promise<LeadSubmitResult> {
  if (!payload.name.trim() || !payload.contact.trim()) {
    return {
      ok: false,
      code: 'validation',
      error: 'Укажите имя и контактные данные для обратной связи.',
    }
  }

  if (payload.file && payload.file.size > MAX_ATTACHMENT_BYTES) {
    return {
      ok: false,
      code: 'validation',
      error: 'Размер файла превышает 10 МБ. Прикрепите файл меньшего объёма или укажите ссылку в тексте запроса.',
    }
  }

  const endpoint = (import.meta.env.VITE_LEAD_ENDPOINT as string | undefined)?.trim()

  if (!endpoint) {
    return {
      ok: false,
      code: 'unconfigured',
      error: 'Бриф сформирован и готов к отправке через Telegram. Текст запроса уже подставлен в сообщение.',
    }
  }

  try {
    const formData = new FormData()
    formData.append('name', payload.name.trim())
    formData.append('contact', payload.contact.trim())
    formData.append('idea', payload.idea.trim())
    formData.append('source', payload.source)
    if (payload.selectedAgent) formData.append('agent', payload.selectedAgent)
    if (payload.file) formData.append('document', payload.file)
    if (payload.architectureBrief?.trim()) {
      formData.append('architecture_brief', payload.architectureBrief.trim())
    }
    if (payload.architectureJson?.trim()) {
      formData.append('architecture_json', payload.architectureJson.trim())
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      body: formData,
    })

    if (!response.ok) {
      return {
        ok: false,
        code: 'network',
        error: 'Не удалось отправить заявку на сервер. Попробуйте ещё раз или напишите нам напрямую в Telegram.',
      }
    }

    return {
      ok: true,
      mode: 'remote',
      message: 'Запрос принят. Профильный архитектор свяжется с вами в течение 2 рабочих часов.',
    }
  } catch {
    return {
      ok: false,
      code: 'network',
      error: 'Ошибка соединения при отправке. Проверьте интернет или напишите нам напрямую в Telegram.',
    }
  }
}
