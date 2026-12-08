'use client'

import { useActionState } from 'react'
import { Button } from '@/components/ui/Button'
import { PasswordField } from '@/components/ui/PasswordField'
import { t } from '@/lib/i18n'
import { PASSWORD_MIN } from '@/lib/limits'
import { changePasswordCodeAction, resetPasswordAction } from '../actions'
import { submitWith, useFormError } from './submit'
import { CodeField } from './VerifyEmail'

// "Change password" from your own profile (client feedback 261208): a code to your email first, then
// the code and the new password. Every other device is logged out; this one logs in again.
export function ChangePassword({ community }: { community: string }) {
  const [sendState, send, sending] = useActionState(changePasswordCodeAction, undefined)
  const [resetState, reset, resetting] = useActionState(resetPasswordAction, undefined)
  const login = resetState?.resetFor ?? sendState?.resetFor
  const resetError = useFormError(resetState, resetting)
  const sendError = useFormError(sendState, sending)

  if (login) {
    return (
      <form action={reset} onSubmit={submitWith(reset, true)} onChange={resetError.clear} className="grid gap-4">
        <input type="hidden" name="community" value={community} />
        <input type="hidden" name="login" value={login} />
        <p className="text-ink-soft">{t.changePassword.codeSent}</p>
        <CodeField />
        <PasswordField id="password" name="password" label={t.reset.password} hint={t.join.passwordHint} autoComplete="new-password" minLength={PASSWORD_MIN} required />
        <PasswordField id="repeatPassword" name="repeatPassword" label={t.reset.repeatPassword} autoComplete="new-password" required />
        {resetError.error ? (
          <p role="alert" className="text-sm text-danger">
            {resetError.error}
          </p>
        ) : null}
        <Button type="submit" disabled={resetting}>
          {resetting ? t.reset.submitting : t.reset.submit}
        </Button>
        <p className="text-center text-[13px] text-muted">{t.verify.spam}</p>
      </form>
    )
  }

  return (
    <form action={send} onSubmit={submitWith(send)} onChange={sendError.clear} noValidate className="grid gap-4">
      <input type="hidden" name="community" value={community} />
      <p className="text-ink-soft">{t.changePassword.intro}</p>
      {sendError.error ? (
        <p role="alert" className="text-sm text-danger">
          {sendError.error}
        </p>
      ) : null}
      <Button type="submit" disabled={sending}>
        {sending ? t.changePassword.sending : t.changePassword.send}
      </Button>
    </form>
  )
}
