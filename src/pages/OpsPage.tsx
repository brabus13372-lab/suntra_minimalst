import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { PageShell } from '../components/layout/PageShell'
import { loadConstructorDraft } from '../services/constructorDraft'
import {
  getPortalSession,
  opsCreateInvite,
  opsCreateOrganization,
  opsImportAgentConfig,
  opsListOrganizations,
} from '../services/portalApi'
import type {
  OpsCreateOrgPayload,
  OpsInvitePayload,
  OpsInviteResponse,
  OpsOrganizationSummary,
} from '../types/portal'

type OpsNotice = {
  kind: 'ok' | 'error'
  text: string
}

const CONTOUR_OPTIONS: {
  value: OpsCreateOrgPayload['contourType']
  label: string
}[] = [
  { value: 'cloud-ru-152', label: 'cloud-ru-152 (152-ФЗ Облако)' },
  { value: 'cloud-ru-strict', label: 'cloud-ru-strict (Усиленный 152-ФЗ)' },
  { value: 'dedicated-vpc', label: 'dedicated-vpc (Выделенный VPC)' },
  { value: 'on-premise', label: 'on-premise (Локальный контур)' },
]

const RETENTION_OPTIONS: {
  value: OpsCreateOrgPayload['logRetentionDays']
  label: string
}[] = [
  { value: 30, label: '30 дней' },
  { value: 90, label: '90 дней' },
  { value: 365, label: '365 дней' },
]

const ROLE_OPTIONS: {
  value: OpsInvitePayload['role']
  label: string
}[] = [
  { value: 'client_owner', label: 'Владелец (client_owner)' },
  { value: 'client_operator', label: 'Оператор (client_operator)' },
  { value: 'client_viewer', label: 'Наблюдатель (client_viewer)' },
]

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

export function OpsPage() {
  const [loading, setLoading] = useState(true)
  const [authorized, setAuthorized] = useState(false)
  const [orgs, setOrgs] = useState<OpsOrganizationSummary[]>([])
  const [orgsError, setOrgsError] = useState<string | null>(null)
  const [refreshingOrgs, setRefreshingOrgs] = useState(false)

  // Form 1: Create organization
  const [orgName, setOrgName] = useState('')
  const [orgInn, setOrgInn] = useState('')
  const [orgContract, setOrgContract] = useState('')
  const [orgContour, setOrgContour] =
    useState<OpsCreateOrgPayload['contourType']>('cloud-ru-152')
  const [orgRetention, setOrgRetention] =
    useState<OpsCreateOrgPayload['logRetentionDays']>(90)
  const [orgAgentName, setOrgAgentName] = useState('')
  const [creatingOrg, setCreatingOrg] = useState(false)
  const [createNotice, setCreateNotice] = useState<OpsNotice | null>(null)

  // Form 2: Import AgentConfig
  const [importOrgId, setImportOrgId] = useState('')
  const [importVersion, setImportVersion] = useState('')
  const [importChangelog, setImportChangelog] = useState('')
  const [importJson, setImportJson] = useState('')
  const [importingConfig, setImportingConfig] = useState(false)
  const [importNotice, setImportNotice] = useState<OpsNotice | null>(null)

  // Form 3: Create invite
  const [inviteOrgId, setInviteOrgId] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteFullName, setInviteFullName] = useState('')
  const [inviteRole, setInviteRole] =
    useState<OpsInvitePayload['role']>('client_owner')
  const [creatingInvite, setCreatingInvite] = useState(false)
  const [inviteNotice, setInviteNotice] = useState<OpsNotice | null>(null)
  const [createdInvite, setCreatedInvite] = useState<OpsInviteResponse | null>(
    null,
  )
  const [copiedInvite, setCopiedInvite] = useState(false)

  const syncSelectedOrgs = useCallback(
    (list: OpsOrganizationSummary[], preferredId?: string) => {
      if (list.length === 0) {
        setImportOrgId('')
        setInviteOrgId('')
        return
      }
      if (preferredId && list.some((org) => org.id === preferredId)) {
        setImportOrgId(preferredId)
        setInviteOrgId(preferredId)
        return
      }
      setImportOrgId((prev) =>
        prev && list.some((org) => org.id === prev) ? prev : list[0].id,
      )
      setInviteOrgId((prev) =>
        prev && list.some((org) => org.id === prev) ? prev : list[0].id,
      )
    },
    [],
  )

  const refreshOrganizations = useCallback(
    async (preferredId?: string) => {
      setRefreshingOrgs(true)
      setOrgsError(null)
      try {
        const list = await opsListOrganizations()
        setOrgs(list)
        syncSelectedOrgs(list, preferredId)
      } catch (err) {
        setOrgsError(
          getErrorMessage(err, 'Не удалось загрузить список организаций'),
        )
      } finally {
        setRefreshingOrgs(false)
      }
    },
    [syncSelectedOrgs],
  )

  useEffect(() => {
    let mounted = true
    void (async () => {
      try {
        const session = await getPortalSession()
        if (!mounted) return
        if (session?.role !== 'suntra_admin') {
          setAuthorized(false)
          return
        }
        setAuthorized(true)
        try {
          const list = await opsListOrganizations()
          if (!mounted) return
          setOrgs(list)
          syncSelectedOrgs(list)
        } catch (err) {
          if (mounted) {
            setOrgsError(
              getErrorMessage(err, 'Не удалось загрузить список организаций'),
            )
          }
        }
      } finally {
        if (mounted) {
          setLoading(false)
        }
      }
    })()

    return () => {
      mounted = false
    }
  }, [syncSelectedOrgs])

  async function handleCreateOrganization(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (creatingOrg) return

    const name = orgName.trim()
    const inn = orgInn.trim()
    const contractNumber = orgContract.trim()
    const agentName = orgAgentName.trim()

    if (!name || !inn || !contractNumber || !agentName) {
      setCreateNotice({
        kind: 'error',
        text: 'Заполните название организации, ИНН, номер договора и имя агента.',
      })
      return
    }

    setCreatingOrg(true)
    setCreateNotice(null)
    try {
      const created = await opsCreateOrganization({
        name,
        inn,
        contractNumber,
        contourType: orgContour,
        logRetentionDays: orgRetention,
        agentName,
      })
      setOrgName('')
      setOrgInn('')
      setOrgContract('')
      setOrgAgentName('')
      await refreshOrganizations(created.id)
      setCreateNotice({
        kind: 'ok',
        text: `Клиент «${created.name}» создан и выбран для импорта и приглашений.`,
      })
    } catch (err) {
      setCreateNotice({
        kind: 'error',
        text: getErrorMessage(err, 'Не удалось создать клиента'),
      })
    } finally {
      setCreatingOrg(false)
    }
  }

  function handleLoadConstructorDraft() {
    const draft = loadConstructorDraft()
    if (!draft?.config) {
      setImportNotice({
        kind: 'error',
        text: 'Черновик из Конструктора не найден в текущей сессии. Откройте Конструктор или вставьте JSON вручную.',
      })
      return
    }

    setImportJson(JSON.stringify(draft.config, null, 2))
    setImportNotice({
      kind: 'ok',
      text: `Подставлен черновик из Конструктора${draft.agentTitle ? ` (${draft.agentTitle})` : ''}.`,
    })
  }

  async function handleImportConfig(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (importingConfig) return

    if (!importOrgId) {
      setImportNotice({
        kind: 'error',
        text: 'Выберите организацию для импорта конфигурации.',
      })
      return
    }

    const raw = importJson.trim()
    if (!raw) {
      setImportNotice({
        kind: 'error',
        text: 'Вставьте JSON AgentConfig или подставьте черновик из Конструктора.',
      })
      return
    }

    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      setImportNotice({
        kind: 'error',
        text: 'Некорректный JSON. Проверьте синтаксис конфигурации.',
      })
      return
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setImportNotice({
        kind: 'error',
        text: 'Конфигурация должна быть JSON-объектом AgentConfig.',
      })
      return
    }

    setImportingConfig(true)
    setImportNotice(null)
    try {
      const res = await opsImportAgentConfig(importOrgId, {
        version: importVersion.trim() || undefined,
        changelog: importChangelog.trim() || undefined,
        config: parsed as Record<string, unknown>,
      })
      await refreshOrganizations(importOrgId)
      setImportNotice({
        kind: 'ok',
        text: `Версия ${res.version}, кейсов: ${res.casesCount}, каналов: ${res.connectionsCount}`,
      })
    } catch (err) {
      setImportNotice({
        kind: 'error',
        text: getErrorMessage(err, 'Не удалось импортировать конфигурацию'),
      })
    } finally {
      setImportingConfig(false)
    }
  }

  async function handleCreateInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (creatingInvite) return

    if (!inviteOrgId) {
      setInviteNotice({
        kind: 'error',
        text: 'Выберите организацию для приглашения сотрудника.',
      })
      return
    }

    const email = inviteEmail.trim()
    const fullName = inviteFullName.trim()
    if (!email || !fullName) {
      setInviteNotice({
        kind: 'error',
        text: 'Укажите email и имя сотрудника.',
      })
      return
    }

    setCreatingInvite(true)
    setInviteNotice(null)
    setCopiedInvite(false)
    try {
      const res = await opsCreateInvite(inviteOrgId, {
        email,
        fullName,
        role: inviteRole,
      })
      setCreatedInvite(res)
      setInviteEmail('')
      setInviteFullName('')
      setInviteNotice({
        kind: 'ok',
        text: `Одноразовое приглашение для ${res.email} создано.`,
      })
      await refreshOrganizations(inviteOrgId)
    } catch (err) {
      setInviteNotice({
        kind: 'error',
        text: getErrorMessage(err, 'Не удалось создать приглашение'),
      })
    } finally {
      setCreatingInvite(false)
    }
  }

  async function handleCopyInviteLink() {
    if (!createdInvite) return
    const inviteUrl = `${window.location.origin}${createdInvite.invitePath}`
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopiedInvite(true)
    } catch {
      setInviteNotice({
        kind: 'error',
        text: 'Не удалось скопировать ссылку в буфер обмена. Скопируйте вручную.',
      })
    }
  }

  if (loading) {
    return (
      <PageShell>
        <div className="cab-page">
          <div className="cab-container">
            <div className="cab-loading mono">Загрузка Suntra Ops...</div>
          </div>
        </div>
      </PageShell>
    )
  }

  if (!authorized) {
    return (
      <PageShell>
        <div className="cab-page">
          <div className="cab-container">
            <div className="cab-ops-denied">
              <div className="cab-login-eyebrow mono">SUNTRA OPS</div>
              <h1 className="cab-login-title">
                403 · Доступ только для Suntra Ops
              </h1>
              <p className="cab-login-sub">
                Управление организациями, сборками агентов и приглашениями
                доступно только администраторам Suntra.
              </p>
              <Link to="/portal" className="cab-btn-ghost">
                Вернуться в кабинет
              </Link>
            </div>
          </div>
        </div>
      </PageShell>
    )
  }

  const inviteUrl = createdInvite
    ? `${window.location.origin}${createdInvite.invitePath}`
    : ''

  return (
    <PageShell>
      <div className="cab-page">
        <div className="cab-container">
          <header className="cab-topbar">
            <div className="cab-topbar-meta">
              <span className="cab-org-label mono">
                SUNTRA OPS · УПРАВЛЕНИЕ КЛИЕНТАМИ И СБОРКАМИ
              </span>
            </div>

            <div className="cab-topbar-controls">
              <Link to="/portal" className="cab-logout-btn">
                ← В кабинет
              </Link>
            </div>
          </header>

          <section
            className="cab-ops-orgs-section"
            aria-label="Организации и активные сборки"
          >
            <div className="cab-section-bar">
              <h2 className="cab-section-title">
                Клиенты и активные сборки ({orgs.length})
              </h2>
              <button
                type="button"
                className="cab-btn-ghost cab-btn-sm"
                disabled={refreshingOrgs}
                onClick={() => void refreshOrganizations()}
              >
                {refreshingOrgs ? 'Обновление...' : 'Обновить'}
              </button>
            </div>

            {orgsError && (
              <p className="cab-ops-msg cab-ops-msg--error" role="alert">
                {orgsError}
              </p>
            )}

            {orgs.length === 0 ? (
              <div className="cab-panel">
                <p className="cab-role-text">
                  Организаций пока нет. Создайте первого клиента в панели ниже.
                </p>
              </div>
            ) : (
              <div className="cab-ops-orgs">
                {orgs.map((org) => {
                  const isSelected = org.id === importOrgId
                  return (
                    <article
                      key={org.id}
                      className={
                        isSelected
                          ? 'cab-ops-org-card cab-ops-org-card--active'
                          : 'cab-ops-org-card'
                      }
                    >
                      <div className="cab-ops-org-head">
                        <h3 className="cab-ops-org-name">{org.name}</h3>
                        <div className="cab-ops-org-badges">
                          <span className="cab-badge">{org.contourType}</span>
                          <span className="cab-badge cab-badge--muted">
                            {org.contractStatus}
                          </span>
                        </div>
                      </div>

                      <div className="cab-ops-org-meta mono">
                        <span>ИНН {org.inn}</span>
                        <span>Договор {org.contractNumber}</span>
                        <span>Хранение {org.logRetentionDays} дн.</span>
                      </div>

                      <div className="cab-ops-org-agent">
                        {org.agentName ? (
                          <>
                            <span className="cab-ops-agent-name">
                              {org.agentName}
                            </span>
                            {org.agentVersion && (
                              <span className="cab-version-tag">
                                {org.agentVersion}
                              </span>
                            )}
                            {org.agentStatus && (
                              <span className="cab-badge cab-badge--ok">
                                {org.agentStatus}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="cab-ops-agent-empty mono">
                            Агент ещё не развёрнут
                          </span>
                        )}
                      </div>

                      <div className="cab-ops-org-counts mono">
                        <span>
                          Пользователи: {org.usersCount} · Кейсы:{' '}
                          {org.casesCount} · Диалоги: {org.dialogsCount}
                        </span>
                        <button
                          type="button"
                          className="cab-btn-ghost cab-btn-sm"
                          onClick={() => syncSelectedOrgs(orgs, org.id)}
                        >
                          {isSelected ? 'Выбран' : 'Выбрать'}
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>

          <section className="cab-ops-grid" aria-label="Операции Suntra Ops">
            {/* Panel 1: Create Organization */}
            <div className="cab-panel">
              <h2 className="cab-panel-title">Создать клиента</h2>
              <form
                className="cab-form"
                onSubmit={(e) => void handleCreateOrganization(e)}
              >
                <div className="cab-field">
                  <label className="cab-label" htmlFor="ops-org-name">
                    Название организации
                  </label>
                  <input
                    id="ops-org-name"
                    type="text"
                    className="cab-input"
                    placeholder="ООО «Вектор Логистик»"
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    disabled={creatingOrg}
                  />
                </div>

                <div className="cab-ops-row">
                  <div className="cab-field">
                    <label className="cab-label" htmlFor="ops-org-inn">
                      ИНН
                    </label>
                    <input
                      id="ops-org-inn"
                      type="text"
                      className="cab-input mono"
                      placeholder="7701234567"
                      value={orgInn}
                      onChange={(e) => setOrgInn(e.target.value)}
                      disabled={creatingOrg}
                    />
                  </div>

                  <div className="cab-field">
                    <label className="cab-label" htmlFor="ops-org-contract">
                      Договор
                    </label>
                    <input
                      id="ops-org-contract"
                      type="text"
                      className="cab-input mono"
                      placeholder="SN-2026-041"
                      value={orgContract}
                      onChange={(e) => setOrgContract(e.target.value)}
                      disabled={creatingOrg}
                    />
                  </div>
                </div>

                <div className="cab-ops-row">
                  <div className="cab-field">
                    <label className="cab-label" htmlFor="ops-org-contour">
                      Контур
                    </label>
                    <select
                      id="ops-org-contour"
                      className="cab-select cab-ops-select-full"
                      value={orgContour}
                      onChange={(e) =>
                        setOrgContour(
                          e.target.value as OpsCreateOrgPayload['contourType'],
                        )
                      }
                      disabled={creatingOrg}
                    >
                      {CONTOUR_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="cab-field">
                    <label className="cab-label" htmlFor="ops-org-retention">
                      Срок хранения
                    </label>
                    <select
                      id="ops-org-retention"
                      className="cab-select cab-ops-select-full"
                      value={orgRetention}
                      onChange={(e) =>
                        setOrgRetention(
                          Number(
                            e.target.value,
                          ) as OpsCreateOrgPayload['logRetentionDays'],
                        )
                      }
                      disabled={creatingOrg}
                    >
                      {RETENTION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="cab-field">
                  <label className="cab-label" htmlFor="ops-org-agent">
                    Имя агента
                  </label>
                  <input
                    id="ops-org-agent"
                    type="text"
                    className="cab-input"
                    placeholder="B2B-ассистент продаж"
                    value={orgAgentName}
                    onChange={(e) => setOrgAgentName(e.target.value)}
                    disabled={creatingOrg}
                  />
                </div>

                {createNotice && (
                  <p
                    className={
                      createNotice.kind === 'error'
                        ? 'cab-ops-msg cab-ops-msg--error'
                        : 'cab-ops-msg'
                    }
                    role={createNotice.kind === 'error' ? 'alert' : 'status'}
                  >
                    {createNotice.text}
                  </p>
                )}

                <button
                  type="submit"
                  className="cab-btn-primary"
                  disabled={creatingOrg}
                >
                  {creatingOrg ? 'Создание...' : 'Создать клиента'}
                </button>
              </form>
            </div>

            {/* Panel 2: Import AgentConfig */}
            <div className="cab-panel">
              <h2 className="cab-panel-title">
                Импорт AgentConfig из Конструктора
              </h2>
              <form
                className="cab-form"
                onSubmit={(e) => void handleImportConfig(e)}
              >
                <div className="cab-field">
                  <label className="cab-label" htmlFor="ops-import-org">
                    Целевая организация
                  </label>
                  <select
                    id="ops-import-org"
                    className="cab-select cab-ops-select-full"
                    value={importOrgId}
                    onChange={(e) => setImportOrgId(e.target.value)}
                    disabled={importingConfig || orgs.length === 0}
                  >
                    {orgs.length === 0 ? (
                      <option value="">Нет доступных организаций</option>
                    ) : (
                      orgs.map((org) => (
                        <option key={org.id} value={org.id}>
                          {org.name} ({org.contractNumber})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="cab-ops-row">
                  <div className="cab-field">
                    <label className="cab-label" htmlFor="ops-import-version">
                      Версия (опционально)
                    </label>
                    <input
                      id="ops-import-version"
                      type="text"
                      className="cab-input mono"
                      placeholder="v1.5"
                      value={importVersion}
                      onChange={(e) => setImportVersion(e.target.value)}
                      disabled={importingConfig}
                    />
                  </div>

                  <div className="cab-field">
                    <label className="cab-label" htmlFor="ops-import-changelog">
                      Комментарий к релизу
                    </label>
                    <input
                      id="ops-import-changelog"
                      type="text"
                      className="cab-input"
                      placeholder="Обновление кейсов и guardrails"
                      value={importChangelog}
                      onChange={(e) => setImportChangelog(e.target.value)}
                      disabled={importingConfig}
                    />
                  </div>
                </div>

                <button
                  type="button"
                  className="cab-btn-ghost cab-btn-sm"
                  onClick={handleLoadConstructorDraft}
                  disabled={importingConfig}
                >
                  Подставить черновик из Конструктора
                </button>

                <div className="cab-field">
                  <label className="cab-label" htmlFor="ops-import-json">
                    JSON AgentConfig
                  </label>
                  <textarea
                    id="ops-import-json"
                    className="cab-ops-textarea mono"
                    rows={8}
                    placeholder='{"preset": "sales-b2b", ...}'
                    value={importJson}
                    onChange={(e) => setImportJson(e.target.value)}
                    disabled={importingConfig}
                  />
                </div>

                {importNotice && (
                  <p
                    className={
                      importNotice.kind === 'error'
                        ? 'cab-ops-msg cab-ops-msg--error'
                        : 'cab-ops-msg'
                    }
                    role={importNotice.kind === 'error' ? 'alert' : 'status'}
                  >
                    {importNotice.text}
                  </p>
                )}

                <button
                  type="submit"
                  className="cab-btn-primary"
                  disabled={importingConfig || orgs.length === 0}
                >
                  {importingConfig
                    ? 'Импорт конфигурации...'
                    : 'Импортировать AgentConfig'}
                </button>
              </form>
            </div>

            {/* Panel 3: Invite Employee */}
            <div className="cab-panel">
              <h2 className="cab-panel-title">Пригласить сотрудника</h2>
              <form
                className="cab-form"
                onSubmit={(e) => void handleCreateInvite(e)}
              >
                <div className="cab-field">
                  <label className="cab-label" htmlFor="ops-invite-org">
                    Организация
                  </label>
                  <select
                    id="ops-invite-org"
                    className="cab-select cab-ops-select-full"
                    value={inviteOrgId}
                    onChange={(e) => setInviteOrgId(e.target.value)}
                    disabled={creatingInvite || orgs.length === 0}
                  >
                    {orgs.length === 0 ? (
                      <option value="">Нет доступных организаций</option>
                    ) : (
                      orgs.map((org) => (
                        <option key={org.id} value={org.id}>
                          {org.name} ({org.contractNumber})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="cab-field">
                  <label className="cab-label" htmlFor="ops-invite-email">
                    Email сотрудника
                  </label>
                  <input
                    id="ops-invite-email"
                    type="email"
                    className="cab-input"
                    placeholder="director@company.ru"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    disabled={creatingInvite}
                  />
                </div>

                <div className="cab-field">
                  <label className="cab-label" htmlFor="ops-invite-name">
                    Имя и фамилия
                  </label>
                  <input
                    id="ops-invite-name"
                    type="text"
                    className="cab-input"
                    placeholder="Иванов Сергей"
                    value={inviteFullName}
                    onChange={(e) => setInviteFullName(e.target.value)}
                    disabled={creatingInvite}
                  />
                </div>

                <div className="cab-field">
                  <label className="cab-label" htmlFor="ops-invite-role">
                    Роль в кабинете
                  </label>
                  <select
                    id="ops-invite-role"
                    className="cab-select cab-ops-select-full"
                    value={inviteRole}
                    onChange={(e) =>
                      setInviteRole(e.target.value as OpsInvitePayload['role'])
                    }
                    disabled={creatingInvite}
                  >
                    {ROLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {inviteNotice && (
                  <p
                    className={
                      inviteNotice.kind === 'error'
                        ? 'cab-ops-msg cab-ops-msg--error'
                        : 'cab-ops-msg'
                    }
                    role={inviteNotice.kind === 'error' ? 'alert' : 'status'}
                  >
                    {inviteNotice.text}
                  </p>
                )}

                <button
                  type="submit"
                  className="cab-btn-primary"
                  disabled={creatingInvite || orgs.length === 0}
                >
                  {creatingInvite
                    ? 'Создание ссылки...'
                    : 'Сгенерировать приглашение'}
                </button>
              </form>

              {createdInvite && (
                <div className="cab-ops-invite-box">
                  <div className="cab-ops-invite-label mono">
                    Одноразовая ссылка для {createdInvite.email}
                  </div>
                  <code className="cab-ops-invite-url mono">{inviteUrl}</code>
                  <div className="cab-ops-invite-actions">
                    <button
                      type="button"
                      className="cab-btn-ghost cab-btn-sm"
                      onClick={() => void handleCopyInviteLink()}
                    >
                      {copiedInvite ? 'Скопировано' : 'Скопировать ссылку'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </PageShell>
  )
}
