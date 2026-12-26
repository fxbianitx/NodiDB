import { txt } from '../i18n'

/** Mensaje legible de un fallo del actualizador (sin red, sin versiones publicadas, firma inválida…). */
export function describeUpdateError(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e)
  const text = raw.toLowerCase()
  if (text.includes('signature')) return txt.updateError.theUpdateDoesntHaveA
  if (/decoding response|incomplete|body/.test(text)) return txt.updateError.theDownloadWasCutOff
  if (text.includes('404') || text.includes('could not fetch a valid release json')) return txt.updateError.noVersionsHaveBeenPublished
  if (text.includes('timed out') || text.includes('timeout')) return txt.updateError.theUpdateServerDidntRespond
  if (text.includes('network') || text.includes('dns') || text.includes('connect') || text.includes('error sending request'))
    return txt.updateError.couldntReachTheUpdateServer
  return txt.updateError.couldntCheckForOrInstall(raw)
}
