import type { ReactNode } from 'react'

interface PageOverviewProps {
  /** Optional bold lead line above the description. */
  title?: string
  /** Material Symbols icon name. Defaults to "insights" (overview) / "tips_and_updates" (tip). */
  icon?: string
  /** Render the lighter single-line "tip" style instead of a full overview. */
  tip?: boolean
  children: ReactNode
}

/**
 * A small intro callout shown at the top of a page — either a full "overview"
 * (bold lead + description) or a lighter "tip" line. Apple-styled: hairline
 * border, white surface, single blue accent on the icon.
 */
export function PageOverview({ title, icon, tip = false, children }: PageOverviewProps) {
  const glyph = icon ?? (tip ? 'tips_and_updates' : 'insights')
  return (
    <div className="flex items-start gap-3 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 py-3">
      <span className={`material-symbols-outlined text-primary ${tip ? 'text-[18px]' : 'mt-0.5 text-[20px]'}`}>
        {glyph}
      </span>
      <div className="flex-1 text-sm">
        {title && <p className="font-semibold text-on-surface">{title}</p>}
        <p className={`text-on-surface-variant ${title ? 'mt-0.5' : ''}`}>{children}</p>
      </div>
    </div>
  )
}
