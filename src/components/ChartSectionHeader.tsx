interface Props {
  icon: string // Material Symbols Outlined name, e.g. "flight_takeoff"
  title: string
  subtitle?: string
  size?: "md" | "sm"
}

export function ChartSectionHeader({ icon, title, subtitle, size = "md" }: Props) {
  const titleClass =
    size === "md"
      ? "font-headline-md text-on-surface"
      : "font-headline-sm text-on-surface"

  return (
    <div className="mb-md">
      <h3 className={`${titleClass} flex items-center gap-sm`}>
        <span
          className="material-symbols-outlined text-secondary"
          aria-hidden
          style={{ fontSize: size === "md" ? 24 : 20 }}
        >
          {icon}
        </span>
        {title}
      </h3>
      {subtitle && (
        <p className="text-sm text-on-surface-variant mt-1">{subtitle}</p>
      )}
    </div>
  )
}
