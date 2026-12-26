import { Check, Copy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { isDesktopApp } from '@/app/api'
import { Button, IconButton, Input, Switch } from '@/app/components/ui'
import {
  claudeCodeCommand,
  connectAgentClient,
  disconnectAgentClient,
  getAgentStatus,
  listAgentClients,
  httpConfig,
  maskToken,
  regenerateAgentToken,
  stdioConfig,
  tableLink,
  updateAgentSettings,
  type AgentClient,
  type AgentSettingsPatch,
  type AgentStatus,
} from '@/app/modules/agents'
import RegenerateKey from './RegenerateKey'
import SettingGroup from './SettingGroup'
import SettingRow from './SettingRow'
import { common, useLocale } from '@/app/i18n'
import { txt } from '../i18n'

const toNumber = (v: string) => Number(v.replace(/\D/g, ''))

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setDone(true)
      setTimeout(() => setDone(false), 1500)
    } catch {
      toast.error(common.copyFailed)
    }
  }
  return (
    <IconButton size="sm" label={label} onClick={() => void copy()}>
      {done ? <Check size={13} /> : <Copy size={13} />}
    </IconButton>
  )
}

function Snippet({ title, hint, text }: { title: string; hint: string; text: string }) {
  return (
    <div className="border-b border-border py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[length:var(--fs-ui)] font-medium">{title}</p>
          <p className="mt-0.5 text-[11px] text-muted">{hint}</p>
        </div>
        <CopyButton text={text} label={txt.agentsSection.copyConfiguration(title)} />
      </div>
      <pre className="mt-2 max-h-48 overflow-auto rounded border border-border bg-bg p-2 font-mono text-[length:var(--fs-ui-sm)] whitespace-pre-wrap break-all">{text}</pre>
    </div>
  )
}

function clientText(c: AgentClient): string {
  if (c.outdated) return txt.agentsSection.connectedWithAnOldKey
  if (c.connected) return txt.agentsSection.connectedHint(c.hint)
  return c.installed ? txt.agentsSection.installedNodiDBIsntInIts : txt.agentsSection.doesntSeemToBeInstalled
}

/** Un botón por IA: añade o quita NodiDB de su configuración. */
function ClientRows({ status }: { status: AgentStatus }) {
  const [clients, setClients] = useState<AgentClient[]>([])
  const [busy, setBusy] = useState<string | null>(null)
  const locale = useLocale() // las indicaciones de cada IA vienen de Rust en el idioma actual
  useEffect(() => {
    listAgentClients().then(setClients, () => setClients([]))
  }, [status.token, status.port, status.running, locale])

  const act = async (c: AgentClient, connect: boolean) => {
    setBusy(c.id)
    try {
      setClients(await (connect ? connectAgentClient(c.id) : disconnectAgentClient(c.id)))
      if (connect) toast.success(txt.agentsSection.nodiDBAddedTo(c.name), { description: c.hint })
      else toast.success(txt.agentsSection.nodiDBRemovedFrom(c.name))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : txt.agentsSection.couldntChange(c.name))
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      {clients.map((c) => (
        <SettingRow key={c.id} label={c.name} description={clientText(c)}>
          <div className="flex items-center gap-1.5" title={c.configPath}>
            {c.connected && !c.outdated && <Check size={13} className="text-success" aria-label={txt.agentsSection.connected} />}
            {c.connected ? (
              <>
                {c.outdated && <Button size="sm" variant="primary" disabled={busy !== null} onClick={() => void act(c, true)}>{txt.agentsSection.update}</Button>}
                <Button size="sm" disabled={busy !== null} onClick={() => void act(c, false)}>{txt.agentsSection.disconnect}</Button>
              </>
            ) : (
              <Button size="sm" variant={c.installed ? 'primary' : 'secondary'} disabled={busy !== null} onClick={() => void act(c, true)}>{txt.agentsSection.connect}</Button>
            )}
          </div>
        </SettingRow>
      ))}
    </>
  )
}

/** Ajustes → Agentes de IA: servidor MCP local, clave y conexión con las IAs en un clic. */
export default function AgentsSection() {
  const [s, setS] = useState<AgentStatus | null>(null)
  const [port, setPort] = useState('')
  const [heavy, setHeavy] = useState('')
  const [busy, setBusy] = useState(false)

  const show = (next: AgentStatus) => {
    setS(next)
    setPort(String(next.port))
    setHeavy(String(next.heavyQueryRows))
  }
  useEffect(() => {
    getAgentStatus().then(show, () => toast.error(txt.agentsSection.couldntReadTheAgentSettings))
  }, [])

  const run = async (job: () => Promise<AgentStatus>) => {
    setBusy(true)
    try {
      show(await job())
    } catch (e) {
      toast.error(e instanceof Error ? e.message : txt.agentsSection.couldntApply)
    } finally {
      setBusy(false)
    }
  }
  const save = (patch: AgentSettingsPatch) => run(() => updateAgentSettings(patch))

  if (!s) return null
  const ready = s.enabled && s.running && s.token !== ''
  return (
    <div>
      {!isDesktopApp() && <p className="py-2 text-[11px] text-warning">{txt.agentsSection.inTheBrowserThisIs}</p>}
      <SettingGroup title={txt.agentsSection.mcpServer} description={txt.agentsSection.agentsLikeClaudeCursorOr}>
        <SettingRow
          label={txt.agentsSection.allowAiAgents}
          description={s.error ? s.error : s.running ? txt.agentsSection.listeningOn(s.url) : txt.agentsSection.offNoAgentCanConnect}
        >
          <Switch aria-label={txt.agentsSection.allowAiAgents} checked={s.enabled} disabled={busy} onCheckedChange={(enabled) => void save({ enabled })} />
        </SettingRow>
        <SettingRow label={txt.agentsSection.port} description={txt.agentsSection.appliedWhenYouLeaveThe}>
          <Input
            size="sm"
            mono
            className="w-24 text-right"
            inputMode="numeric"
            aria-label={txt.agentsSection.mcpServerPort}
            value={port}
            onChange={(e) => setPort(e.target.value.replace(/\D/g, ''))}
            onBlur={() => {
              const p = toNumber(port)
              if (p >= 1024 && p <= 65535 && p !== s.port) void save({ port: p })
              else setPort(String(s.port))
            }}
          />
        </SettingRow>
        {s.token && (
          <SettingRow label={txt.agentsSection.key} description={txt.agentsSection.goesInTheAgentsConfiguration}>
            <div className="flex items-center gap-1">
              <span className="font-mono text-[length:var(--fs-ui-sm)] text-muted">{maskToken(s.token)}</span>
              <CopyButton text={s.token} label={txt.agentsSection.copyKey} />
              <RegenerateKey disabled={busy} onConfirm={() => void run(regenerateAgentToken)} />
            </div>
          </SettingRow>
        )}
        <SettingRow label={txt.agentsSection.rejectHeavyQueriesFrom} description={txt.agentsSection.inProductionAndStagingIf}>
          <Input
            size="sm"
            mono
            className="w-28 text-right"
            inputMode="numeric"
            aria-label={txt.agentsSection.scannedRowsBeforeRejecting}
            value={heavy}
            onChange={(e) => setHeavy(e.target.value.replace(/\D/g, ''))}
            onBlur={() => {
              const n = toNumber(heavy)
              if (n > 0 && n !== s.heavyQueryRows) void save({ heavyQueryRows: n })
              else setHeavy(String(s.heavyQueryRows))
            }}
          />
        </SettingRow>
      </SettingGroup>

      {ready ? (
        <>
          <SettingGroup title={txt.agentsSection.connectYourAiApps} description={txt.agentsSection.oneClickAddsNodiDBTo}>
            <ClientRows status={s} />
          </SettingGroup>
          <details className="group pt-4">
            <summary className="cursor-pointer text-[length:var(--fs-ui-sm)] text-muted hover:text-text">{txt.agentsSection.manualSetupOtherAiApps}</summary>
            <Snippet title="Claude Code" hint={txt.agentsSection.runItInTheTerminal} text={claudeCodeCommand(s)} />
            <Snippet title="Claude Desktop" hint={txt.agentsSection.addItToClaudeDesktop} text={stdioConfig(s)} />
            <Snippet title={txt.agentsSection.cursorVsCodeAndOthers} hint={txt.agentsSection.clientsThatConnectOverHttp} text={httpConfig(s)} />
          </details>
        </>
      ) : (
        s.enabled && !s.running && (
          <div className="py-3">
            <Button size="sm" disabled={busy} onClick={() => void save({ enabled: true })}>{common.retry}</Button>
          </div>
        )
      )}

      <SettingGroup title={txt.agentsSection.whatAnAgentCanDo}>
        <ul className="list-disc space-y-1 py-2 pl-5 text-[length:var(--fs-ui-sm)] text-muted">
          <li>{txt.agentsSection.seeYourConnectionsDatabasesTables}</li>
          <li>{txt.agentsSection.queryInReadOnlyMode}</li>
          <li>{txt.agentsSection.openAFilteredTableFor}</li>
        </ul>
      </SettingGroup>

      <SettingGroup title={txt.agentsSection.nodidbLinks} description={txt.agentsSection.theyOpenAFilteredTable}>
        <Snippet
          title={txt.agentsSection.example}
          hint={txt.agentsSection.connectionIsTheNameOr}
          text={tableLink(txt.agentsSection.myConnection, 'usuarios', ['activo = true', 'edad >= 18'])}
        />
      </SettingGroup>
    </div>
  )
}
