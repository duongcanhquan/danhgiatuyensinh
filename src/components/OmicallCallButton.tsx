import { useMemo, useState } from 'react'
import { Headphones, Phone, PhoneCall } from 'lucide-react'
import type { LeadWorkMode, OmicallCallTarget } from '../types'
import { useOmicallOptional } from '../contexts/OmicallProvider'
import { normalizePhoneForDial } from '../utils/omicallConfig'
import { prefersNativePhoneDial } from '../utils/preferNativePhoneDial'

type Props = {
  leadId: string
  leadName: string
  phone: string
  target: OmicallCallTarget
  /** Chế độ xử lý hồ sơ — truyền sang panel đánh giá gọi. */
  workMode?: LeadWorkMode
  disabled?: boolean
  className?: string
  /**
   * `beside` — nút tròn to cạnh ô SĐT (mặc định).
   * `stack` — xếp dưới ô (fallback hẹp).
   */
  placement?: 'beside' | 'stack'
}

function nativeDialHref(raw: string): string | null {
  const localNumber = normalizePhoneForDial(raw, 'local')
  if (!localNumber) return null
  return `tel:${localNumber}`
}

/** Nút gọi chính — to, dễ bấm (tối thiểu ~44px). */
const PRIMARY_BTN =
  'inline-flex h-11 min-h-11 min-w-[5.5rem] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold shadow-sm transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:min-w-[6.25rem]'

const SECONDARY_BTN =
  'inline-flex h-11 min-h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50'

/**
 * Nút gọi hồ sơ.
 * - Điện thoại / cảm ứng: ưu tiên `tel:` (máy điện thoại) — WebRTC OMICall thường treo «Chờ tổng đài» trên mobile.
 * - Máy tính: ưu tiên softphone / máy bàn; vẫn có nút «Gọi máy» khi cần.
 */
export function OmicallCallButton({
  leadId,
  leadName,
  phone,
  target,
  workMode,
  disabled,
  className,
  placement = 'beside',
}: Props) {
  const omicall = useOmicallOptional()
  const [busy, setBusy] = useState<'sdk' | 'c2c' | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const preferNative = useMemo(() => prefersNativePhoneDial(), [])
  const dialable = Boolean(normalizePhoneForDial(phone))
  const nativeHref = nativeDialHref(phone)
  const omicallEnabled = omicall?.config.enabled === true
  const useDeskMode = omicall?.config.callMode === 'deskPhone'
  const sipConnecting =
    omicall?.connectionStatus === 'registering' || omicall?.connectionStatus === 'loading'
  const canSdk =
    (Boolean(omicall?.canCall) || (omicallEnabled && sipConnecting)) &&
    dialable &&
    !disabled &&
    !useDeskMode
  const canClick2 = Boolean(omicall?.canClick2Call) && dialable && !disabled
  const softphoneAvailable = (useDeskMode ? canClick2 : canSdk) || (!canSdk && canClick2)

  /** Luôn cho phép gọi bằng máy khi có số — đặc biệt quan trọng trên điện thoại. */
  const canNative = Boolean(nativeHref && !disabled && dialable)

  /**
   * Primary:
   * - Mobile + có tel → luôn tel (đáng tin nhất)
   * - Desktop desk mode → click2call
   * - Desktop softphone sẵn sàng → SDK
   * - Còn lại: tel nếu có, không thì softphone / disabled
   */
  const primaryIsNative = canNative && (preferNative || !softphoneAvailable)
  const primaryIsSoftphone = !primaryIsNative && softphoneAvailable
  const showNativeSecondary = canNative && primaryIsSoftphone
  const showDeskSecondary = canClick2 && !useDeskMode && canSdk && !preferNative

  const callInput = { leadId, leadName, phone, target, workMode }

  const titleSdk = omicall?.canCall
    ? 'Gọi qua micro trình duyệt'
    : sipConnecting
      ? 'Đang kết nối tổng đài — bấm sẽ chờ rồi gọi (trên điện thoại nên dùng «Gọi máy»)'
      : omicallEnabled && dialable
        ? omicall?.connectionLabel || 'Chờ tổng đài sẵn sàng'
        : 'Chưa gọi được qua micro'

  const titleDesk = 'Gọi máy bàn / app nội bộ'
  const titleNative = 'Gọi bằng ứng dụng Điện thoại của máy này'

  let primaryLabel = '—'
  if (busy) primaryLabel = 'Đang gọi…'
  else if (primaryIsNative) primaryLabel = 'Gọi máy'
  else if (primaryIsSoftphone) primaryLabel = 'Gọi'
  else if (dialable && omicallEnabled) primaryLabel = 'Chờ…'

  const runSdk = async () => {
    if (!omicall || !canSdk) return
    setBusy('sdk')
    setErr(null)
    try {
      await omicall.makeLeadCall(callInput)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không gọi được')
    } finally {
      setBusy(null)
    }
  }

  const runClick2 = async () => {
    if (!omicall || !canClick2) return
    setBusy('c2c')
    setErr(null)
    try {
      await omicall.makeLeadCallClick2Call(callInput)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không gọi được')
    } finally {
      setBusy(null)
    }
  }

  const onSoftphoneClick = () => {
    if (useDeskMode || (!canSdk && canClick2)) void runClick2()
    else void runSdk()
  }

  if (!dialable && !String(phone ?? '').trim()) return null

  const primaryClass = [
    PRIMARY_BTN,
    primaryIsNative || primaryIsSoftphone
      ? primaryIsNative
        ? 'border border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
        : 'border border-emerald-600 bg-indigo-600 text-white hover:bg-indigo-700'
      : dialable && omicallEnabled
        ? 'border border-amber-300 bg-amber-50 text-amber-900'
        : 'border border-slate-200 bg-slate-100 text-slate-400',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  const secondaryClass = `${SECONDARY_BTN} border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100`
  const deskClass = `${SECONDARY_BTN} border-violet-300 bg-violet-50 text-violet-900 hover:bg-violet-100`

  const helperText =
    err ||
    (preferNative && softphoneAvailable
      ? 'Điện thoại: «Gọi máy» mở ứng dụng gọi. Micro trình duyệt thường không ổn định trên mobile.'
      : '') ||
    (!softphoneAvailable && omicallEnabled && dialable && canNative && !preferNative
      ? omicall?.connectionLabel || 'Tổng đài chưa sẵn sàng — vẫn gọi được bằng «Gọi máy».'
      : '') ||
    (!omicallEnabled && dialable && canNative ? 'Gọi bằng ứng dụng điện thoại của máy.' : '') ||
    (showDeskSecondary ? 'Micro: nút chính · Máy bàn/app: nút phụ.' : '')

  const primaryInner = (
    <>
      <Phone className="h-5 w-5 shrink-0" strokeWidth={2.25} aria-hidden />
      <span>{primaryLabel}</span>
    </>
  )

  const primaryControl = primaryIsNative ? (
    <a href={nativeHref!} title={titleNative} className={primaryClass} aria-label={titleNative}>
      {primaryInner}
    </a>
  ) : primaryIsSoftphone ? (
    <button
      type="button"
      title={useDeskMode || (!canSdk && canClick2) ? titleDesk : titleSdk}
      disabled={Boolean(busy)}
      onClick={onSoftphoneClick}
      className={primaryClass}
      aria-label={useDeskMode || (!canSdk && canClick2) ? titleDesk : titleSdk}
    >
      {primaryInner}
    </button>
  ) : (
    <button type="button" title={titleSdk} disabled className={primaryClass} aria-label={titleSdk}>
      {primaryInner}
    </button>
  )

  const nativeSecondary = showNativeSecondary ? (
    <a
      href={nativeHref!}
      title={titleNative}
      className={secondaryClass}
      aria-label={titleNative}
    >
      <PhoneCall className="h-5 w-5" strokeWidth={2.25} aria-hidden />
      <span className="sr-only">Gọi máy</span>
    </a>
  ) : null

  const deskControl = showDeskSecondary ? (
    <button
      type="button"
      title={titleDesk}
      disabled={Boolean(busy)}
      onClick={() => void runClick2()}
      className={deskClass}
      aria-label={titleDesk}
    >
      <Headphones className="h-5 w-5" strokeWidth={2.25} aria-hidden />
      <span className="sr-only">{busy === 'c2c' ? 'Đang gọi máy bàn' : 'Gọi máy bàn'}</span>
    </button>
  ) : null

  const rowClass =
    placement === 'beside'
      ? 'inline-flex shrink-0 items-center gap-1.5'
      : 'flex w-full flex-wrap items-center gap-1.5'

  return (
    <span className="flex min-w-0 flex-col items-stretch">
      <span className={rowClass}>
        {primaryControl}
        {nativeSecondary}
        {deskControl}
      </span>
      {helperText ? (
        <span
          className={`mt-0.5 max-w-[14rem] text-[10px] leading-snug ${err ? 'text-red-700' : 'text-slate-500'}`}
        >
          {helperText}
        </span>
      ) : null}
    </span>
  )
}
