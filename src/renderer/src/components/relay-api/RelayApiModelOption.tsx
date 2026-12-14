import { useId } from 'react'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

export function RelayApiModelOption({
  label,
  value,
  options,
  disabled,
  onChange
}: {
  label: string
  value: string
  options: { value: string; label: string }[]
  disabled: boolean
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-1 @[40rem]/relay-editor:flex-row @[40rem]/relay-editor:items-center @[40rem]/relay-editor:gap-2">
      <Label
        htmlFor={id}
        variant="settings"
        className="min-w-0 @[40rem]/relay-editor:whitespace-nowrap"
      >
        {label}
      </Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger
          id={id}
          size="xs"
          className="w-full min-w-0 @[40rem]/relay-editor:w-auto @[40rem]/relay-editor:min-w-20"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
