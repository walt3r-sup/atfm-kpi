import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select"

interface YearMonthSelectorProps {
  year: string
  fromMonth: string
  toMonth: string
  onYearChange: (year: string) => void
  onFromMonthChange: (month: string) => void
  onToMonthChange: (month: string) => void
}

const MONTHS = [
  { value: "01", label: "January" },
  { value: "02", label: "February" },
  { value: "03", label: "March" },
  { value: "04", label: "April" },
  { value: "05", label: "May" },
  { value: "06", label: "June" },
  { value: "07", label: "July" },
  { value: "08", label: "August" },
  { value: "09", label: "September" },
  { value: "10", label: "October" },
  { value: "11", label: "November" },
  { value: "12", label: "December" },
]

export function YearMonthSelector({
  year,
  fromMonth,
  toMonth,
  onYearChange,
  onFromMonthChange,
  onToMonthChange,
}: YearMonthSelectorProps) {
  const currentYear = new Date().getFullYear()
  const years = Array.from({ length: 5 }, (_, i) => String(currentYear - 2 + i))

  const handleFromChange = (v: string) => {
    onFromMonthChange(v)
    if (Number(v) > Number(toMonth)) onToMonthChange(v)
  }

  return (
    <div className="flex flex-col gap-4 w-full mb-6">
      <div className="flex items-center gap-4">
        <label className="text-error font-semibold min-w-[60px]">Year</label>
        <div className="flex-1 min-w-0">
          <Select value={year} onValueChange={onYearChange}>
            <SelectTrigger className="w-full border-error text-error bg-transparent h-8">
              <SelectValue placeholder="Select Year" />
            </SelectTrigger>
            <SelectContent>
              {years.map(y => (
                <SelectItem key={y} value={y}>{y}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <label className="text-error font-semibold min-w-[60px]">From</label>
        <div className="flex-1 min-w-0">
          <Select value={fromMonth} onValueChange={handleFromChange}>
            <SelectTrigger className="w-full border-error text-error bg-transparent h-8">
              <SelectValue placeholder="From Month" />
            </SelectTrigger>
            <SelectContent>
              {MONTHS.map(m => (
                <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <label className="text-error font-semibold min-w-[60px]">To</label>
        <div className="flex-1 min-w-0">
          <Select value={toMonth} onValueChange={onToMonthChange}>
            <SelectTrigger className="w-full border-error text-error bg-transparent h-8">
              <SelectValue placeholder="To Month" />
            </SelectTrigger>
            <SelectContent>
              {MONTHS.map(m => (
                <SelectItem
                  key={m.value}
                  value={m.value}
                  disabled={Number(m.value) < Number(fromMonth)}
                >
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  )
}
