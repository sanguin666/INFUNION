import { useEffect, useState, type MutableRefObject } from 'react';
import QRCode from 'qrcode';
import { useI18n } from '../i18n/I18nContext';
import {
  getMembershipSettings,
  newInviteCode,
  updateMembershipSettings,
  type MembershipSettings,
} from '../api/membership';

type Period = 'free' | 'once' | 'month';

// "12,50" or "12.50" as 12.5; null when it isn't an amount.
function parseAmount(text: string): number | null {
  const value = Number(text.trim().replace(/\s/g, '').replace(',', '.'));
  if (!text.trim() || !Number.isFinite(value) || value < 1 || value > 10000) return null;
  return Math.round(value * 100) / 100;
}

/**
 * Members › Joining (Seb, 5 Dec 2026): who can join (anyone, or only
 * people the team invites, with a code and a QR), and what joining
 * costs (free, once, or every month).
 */
export function JoiningTab({
  poiId,
  onChange,
  saveRef,
}: {
  poiId: string;
  onChange?: (settings: MembershipSettings) => void;
  // In the first sign-in setup, "Continue" saves the fee instead of a Save button.
  saveRef?: MutableRefObject<(() => Promise<boolean>) | null>;
}) {
  const { t } = useI18n();
  const [settings, setSettings] = useState<MembershipSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  // The fee form, as typed.
  const [period, setPeriod] = useState<Period>('free');
  const [amount, setAmount] = useState('');
  const [keepExisting, setKeepExisting] = useState(true);
  const [feeSaved, setFeeSaved] = useState(false);

  function apply(next: MembershipSettings) {
    setSettings(next);
    setPeriod(next.membershipPeriod ?? 'free');
    setAmount(next.membershipFee ? String(next.membershipFee).replace('.', ',') : '');
    onChange?.(next);
  }

  useEffect(() => {
    getMembershipSettings(poiId)
      .then(apply)
      .catch(() => setError(t('joining.loadError')));
  }, [poiId]);

  useEffect(() => {
    if (!settings?.inviteLink) {
      setQr(null);
      return;
    }
    QRCode.toDataURL(settings.inviteLink, { width: 480, margin: 1 })
      .then(setQr)
      .catch(() => setQr(null));
  }, [settings?.inviteLink]);

  async function save(body: Parameters<typeof updateMembershipSettings>[1]) {
    setBusy(true);
    setError(null);
    try {
      apply(await updateMembershipSettings(poiId, body));
      return true;
    } catch (e) {
      setError((e as Error).message === 'payments_not_set_up' ? t('joining.needsStripe') : t('joining.saveError'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function makeNewCode() {
    if (!window.confirm(t('joining.newCodeConfirm'))) return;
    setBusy(true);
    try {
      apply(await newInviteCode(poiId));
    } catch {
      setError(t('joining.saveError'));
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!settings?.inviteLink) return;
    await navigator.clipboard.writeText(settings.inviteLink).catch(() => undefined);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  async function saveFee() {
    setFeeSaved(false);
    const fee = period === 'free' ? null : parseAmount(amount);
    if (period !== 'free' && fee === null) return;
    const ok = await save({
      membershipFee: fee,
      membershipPeriod: period === 'free' ? null : period,
      keepExistingFree: keepExisting,
    });
    if (ok) setFeeSaved(true);
  }

  if (saveRef) {
    saveRef.current = async () => {
      if (!settings) return true;
      const changed =
        period !== (settings.membershipPeriod ?? 'free') ||
        (period !== 'free' && parseAmount(amount) !== (settings.membershipFee ?? null));
      if (!changed) return true;
      if (period !== 'free' && !settings.paymentsReady) {
        setError(t('joining.needsStripe'));
        return false;
      }
      if (period !== 'free' && parseAmount(amount) === null) {
        setError(t('joining.saveError'));
        return false;
      }
      return save({
        membershipFee: period === 'free' ? null : parseAmount(amount),
        membershipPeriod: period === 'free' ? null : period,
        keepExistingFree: keepExisting,
      });
    };
  }

  if (!settings) return error ? <p className="error-text">{error}</p> : <p className="muted">{t('members.loading')}</p>;

  const charging = settings.membershipPeriod !== null;
  const feeChanged =
    period !== (settings.membershipPeriod ?? 'free') ||
    (period !== 'free' && parseAmount(amount) !== (settings.membershipFee ?? null));
  const feeValid = period === 'free' || parseAmount(amount) !== null;

  return (
    <div className="joining-grid">
      <div>
        <section className="card">
          <h3 className="card-title" style={{ marginTop: 0 }}>{t('joining.whoCanJoin')}</h3>
          <div className="choice-rows" role="radiogroup" aria-label={t('joining.whoCanJoin')}>
            {([false, true] as const).map((inviteOnly) => (
              <label key={String(inviteOnly)} className={`choice-row${settings.inviteOnly === inviteOnly ? ' on' : ''}`}>
                <input
                  type="radio"
                  name="who-can-join"
                  checked={settings.inviteOnly === inviteOnly}
                  disabled={busy}
                  onChange={() => void save({ inviteOnly })}
                />
                <span>
                  <b>{inviteOnly ? t('joining.inviteOnly') : t('joining.anyone')}</b>
                  <span className="muted">{inviteOnly ? t('joining.inviteOnlyHint') : t('joining.anyoneHint')}</span>
                </span>
              </label>
            ))}
          </div>
          <p className="joining-note">{t('joining.existingStay')}</p>
        </section>

        {settings.inviteOnly && settings.inviteCode && (
          <section className="card">
            <h3 className="card-title" style={{ marginTop: 0 }}>{t('joining.invitationHeading')}</h3>
            <p className="muted" style={{ margin: 0 }}>{t('joining.invitationHint')}</p>
            <div className="invite-box">
              {qr && <img src={qr} alt="" />}
              <div>
                <p className="muted" style={{ margin: 0 }}>{t('joining.codeLabel')}</p>
                <p className="invite-code" style={{ margin: 0 }}>{settings.inviteCode}</p>
              </div>
            </div>
            <div className="card-actions" style={{ marginTop: 0 }}>
              <button type="button" className="btn" onClick={copyLink}>
                {copied ? t('joining.copied') : t('joining.copyLink')}
              </button>
              {qr && (
                <a className="btn" href={qr} download={`invitation-${settings.inviteCode}.png`}>
                  {t('joining.downloadQr')}
                </a>
              )}
            </div>
            <p style={{ marginBottom: 0 }}>
              <button type="button" className="link-button" onClick={makeNewCode} disabled={busy}>
                {t('joining.newCode')}
              </button>
              <br />
              <span className="muted" style={{ fontSize: 15 }}>{t('joining.newCodeHint')}</span>
            </p>
          </section>
        )}
      </div>

      <section className="card">
        <h3 className="card-title" style={{ marginTop: 0 }}>{t('joining.feeHeading')}</h3>
        <div className="choice-rows" role="radiogroup" aria-label={t('joining.feeHeading')}>
          {(['free', 'once', 'month'] as const).map((p) => (
            <label key={p} className={`choice-row${period === p ? ' on' : ''}`}>
              <input type="radio" name="fee-period" checked={period === p} onChange={() => setPeriod(p)} />
              <span>
                <b>
                  {p === 'free' ? t('joining.feeFree') : p === 'once' ? t('joining.feeOnce') : t('joining.feeMonth')}
                  {p !== 'free' && (
                    <span className="muted" style={{ fontWeight: 400, display: 'block' }}>
                      {p === 'once' ? t('joining.feeOnceHint') : t('joining.feeMonthHint')}
                    </span>
                  )}
                </b>
              </span>
            </label>
          ))}
        </div>
        {period !== 'free' && (
          <div className="form" style={{ marginTop: 16 }}>
            <label>
              {t('joining.amountLabel')}
              <span className="event-price-input">
                <input
                  inputMode="decimal"
                  value={amount}
                  placeholder="10"
                  aria-invalid={amount.trim() !== '' && parseAmount(amount) === null}
                  onChange={(e) => setAmount(e.target.value)}
                />
                € {period === 'month' ? t('joining.perMonth') : ''}
              </span>
            </label>
            {!charging && (
              <label className="switch-row">
                <input
                  type="checkbox"
                  role="switch"
                  className="switch"
                  checked={keepExisting}
                  onChange={(e) => setKeepExisting(e.target.checked)}
                />
                <span>
                  <b>{t('joining.keepExisting')}</b>
                </span>
              </label>
            )}
          </div>
        )}
        {period !== 'free' && !settings.paymentsReady && <p className="joining-note">{t('joining.needsStripe')}</p>}
        {period !== 'free' && settings.paymentsReady && (
          <p className="joining-note">
            {t('joining.feeMembersOnly')} {period === 'month' ? t('joining.graceNote', { days: 14 }) : ''}
          </p>
        )}
        {!saveRef && <div className="card-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !feeChanged || !feeValid || (period !== 'free' && !settings.paymentsReady)}
            onClick={saveFee}
          >
            {t('joining.save')}
          </button>
          {feeSaved && !feeChanged && <span className="muted">{t('joining.saved')}</span>}
        </div>}
        {error && <p className="error-text">{error}</p>}
      </section>
    </div>
  );
}
