import type { ComponentType } from 'react'
import type { ErTheme } from '../types/settings.types'

/** Miniatura del estilo NodiDB: tarjetas redondeadas sobre el fondo del tema y pata de gallo. */
function NodiThumb() {
  return (
    <svg viewBox="0 0 144 80" className="h-full w-full bg-[var(--er-canvas)]" aria-hidden>
      <g fill="var(--er-node-bg)" stroke="var(--er-node-border)">
        <rect x="10" y="14" width="46" height="44" rx="4" />
        <rect x="88" y="22" width="46" height="36" rx="4" />
      </g>
      <g fill="var(--er-node-header)"><rect x="10.5" y="14.5" width="45" height="10" rx="3.5" /><rect x="88.5" y="22.5" width="45" height="10" rx="3.5" /></g>
      <g fill="var(--text-muted)" opacity="0.55">
        <rect x="15" y="30" width="26" height="2.5" rx="1" /><rect x="15" y="37" width="20" height="2.5" rx="1" /><rect x="15" y="44" width="23" height="2.5" rx="1" />
        <rect x="93" y="38" width="22" height="2.5" rx="1" /><rect x="93" y="45" width="26" height="2.5" rx="1" />
      </g>
      <g stroke="var(--er-line)" strokeWidth="1.2" fill="none">
        <path d="M56 31 H72 V39 H88" />
        <path d="M60 27 V35" />
        <path d="M82 39 L88 35.5 M82 39 L88 39 M82 39 L88 42.5" />
      </g>
    </svg>
  )
}

/** Miniatura del estilo SQL Server: lienzo blanco, marco gris de ventana, rejilla y tubo con llave e infinito. */
function SsmsThumb() {
  return (
    <svg viewBox="0 0 144 80" className="h-full w-full" style={{ background: 'var(--ssms-canvas)' }} aria-hidden>
      {[{ x: 8, y: 10, rows: 3 }, { x: 90, y: 26, rows: 3 }].map((t) => (
        <g key={t.x}>
          <rect x={t.x} y={t.y} width="46" height={14 + t.rows * 7 + 9} fill="var(--ssms-window)" stroke="var(--ssms-window-border)" />
          <rect x={t.x + 3.5} y={t.y + 3.5} width="20" height="4" fill="var(--ssms-ink)" />
          <rect x={t.x + 2} y={t.y + 10} width="42" height={t.rows * 7 + 9} fill="var(--ssms-paper)" stroke="var(--ssms-grid-border)" strokeWidth="0.8" />
          <line x1={t.x + 7} x2={t.x + 7} y1={t.y + 10.5} y2={t.y + 19 + t.rows * 7} stroke="var(--ssms-grid-line)" strokeWidth="0.8" />
          {Array.from({ length: t.rows }, (_, i) => (
            <rect key={i} x={t.x + 10} y={t.y + 13 + i * 7} width={i === 0 ? 14 : 20 - i * 2} height="2.2" fill="var(--ssms-thumb-text)" opacity="0.75" />
          ))}
          <rect x={t.x + 3.5} y={t.y + 12} width="2.4" height="4" fill="var(--ssms-key)" stroke="var(--ssms-ink)" strokeWidth="0.4" />
        </g>
      ))}
      <path d="M54 30 H72 V42 H90" stroke="var(--ssms-pipe)" strokeWidth="3" fill="none" />
      <path d="M54 30 H72 V42 H90" stroke="var(--ssms-pipe-core)" strokeWidth="1.4" fill="none" />
      <g transform="translate(55 27)">
        <circle cx="6" cy="3" r="2.4" fill="var(--ssms-key)" stroke="var(--ssms-ink)" strokeWidth="0.5" />
        <path d="M0.5 2.2 H3.8 V3.8 H0.5 Z" fill="var(--ssms-key)" stroke="var(--ssms-ink)" strokeWidth="0.4" />
      </g>
      <g fill="var(--ssms-paper)" stroke="var(--ssms-ink)" strokeWidth="0.5"><circle cx="83.5" cy="42" r="2" /><circle cx="87.5" cy="42" r="2" /></g>
    </svg>
  )
}

/** Miniatura del estilo MySQL Workbench: rejilla, tablas redondeadas con cabecera azul, rombos y pata de gallo discontinua. */
function MysqlThumb() {
  return (
    <svg viewBox="0 0 144 80" className="h-full w-full" style={{ background: 'var(--wb-canvas)' }} aria-hidden>
      <defs>
        <pattern id="wb-grid" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M8 0 H0 V8" fill="none" stroke="var(--wb-thumb-grid)" strokeWidth="0.6" /></pattern>
        <linearGradient id="wb-head" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--wb-thumb-head-top)" /><stop offset="1" stopColor="var(--wb-thumb-head-bottom)" /></linearGradient>
      </defs>
      <rect width="144" height="80" fill="url(#wb-grid)" />
      {[{ x: 8, y: 8, rows: 4 }, { x: 88, y: 20, rows: 3 }].map((t) => (
        <g key={t.x}>
          <rect x={t.x} y={t.y} width="48" height={10 + t.rows * 7 + 10} rx="3" fill="var(--wb-table-bg)" stroke="var(--wb-border)" strokeWidth="0.7" />
          <path d={`M${t.x + 0.4} ${t.y + 10} V${t.y + 3} a2.6 2.6 0 0 1 2.6 -2.6 H${t.x + 45} a2.6 2.6 0 0 1 2.6 2.6 V${t.y + 10} Z`} fill="url(#wb-head)" />
          <rect x={t.x + 3} y={t.y + 3.5} width="4" height="3.4" fill="var(--wb-thumb-icon)" />
          <rect x={t.x + 9} y={t.y + 4} width="16" height="2.6" fill="var(--wb-ink)" />
          {Array.from({ length: t.rows }, (_, i) => (
            <g key={i}>
              <path d={`M${t.x + 4.5} ${t.y + 12.2 + i * 7} l1.6 1.6 l-1.6 1.6 l-1.6 -1.6 Z`} fill={i === 0 ? 'var(--wb-thumb-key)' : i === 1 ? 'var(--wb-thumb-fk)' : 'var(--wb-notnull)'} />
              <rect x={t.x + 8} y={t.y + 13 + i * 7} width={26 - i * 3} height="2" fill="var(--wb-thumb-text)" opacity="0.75" />
            </g>
          ))}
          <rect x={t.x + 0.4} y={t.y + 10 + t.rows * 7 + 2} width="47.2" height="4.5" fill="var(--wb-thumb-indexes)" />
          <path d={`M${t.x + 0.4} ${t.y + 10 + t.rows * 7 + 6.5} H${t.x + 47.6} V${t.y + 10 + t.rows * 7 + 7.4} a2.6 2.6 0 0 1 -2.6 2.6 H${t.x + 3} a2.6 2.6 0 0 1 -2.6 -2.6 Z`} fill="url(#wb-head)" />
        </g>
      ))}
      <path d="M56 30 H72 V36 H88" stroke="var(--wb-line)" strokeWidth="0.9" strokeDasharray="3 2" fill="none" />
      <path d="M59 27 V33 M61.5 27 V33" stroke="var(--wb-line)" strokeWidth="0.9" />
      <path d="M82 36 L88 32.5 M82 36 L88 36 M82 36 L88 39.5 M81 32.5 V39.5" stroke="var(--wb-line)" strokeWidth="0.9" fill="none" />
    </svg>
  )
}

/** Una miniatura por estilo: si se añade un estilo y falta aquí, TypeScript lo avisa. */
export const ER_THEME_THUMBS: Record<ErTheme, ComponentType> = { nodidb: NodiThumb, ssms: SsmsThumb, mysql: MysqlThumb }
