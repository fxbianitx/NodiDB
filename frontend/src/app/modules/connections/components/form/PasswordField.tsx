import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { Input } from '@/app/components/ui'
import { txt } from '../../i18n'

interface Props {
  id: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  autoFocus?: boolean
}

export default function PasswordField({ id, value, onChange, placeholder, autoFocus }: Props) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input id={id} autoFocus={autoFocus} mono type={show ? 'text' : 'password'} className="pr-8" autoComplete="off" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      <button
        type="button"
        aria-label={show ? txt.passwordField.hidePassword : txt.passwordField.showPassword}
        onClick={() => setShow((s) => !s)}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-muted outline-none hover:text-text focus-visible:ring-1 focus-visible:ring-accent"
      >
        {show ? <EyeOff size={14} /> : <Eye size={14} />}
      </button>
    </div>
  )
}
