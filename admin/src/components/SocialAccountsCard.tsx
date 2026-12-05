import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useI18n } from '../i18n/I18nContext';
import { chooseSocialPage, connectSocial, disconnectSocial, getSocial, type SocialStatus } from '../api/social';
import { DestructiveButton } from './DestructiveButton';

const RESULTS = ['connected', 'choose', 'nopage', 'cancelled', 'error'] as const;

/**
 * The community's Facebook Page and Instagram (Seb, 5 Dec 2026): connected
 * once here, then each news post or event can also go out there from its
 * "Share it" panel. Hidden until the API has a Meta app set up.
 */
export function SocialAccountsCard({ poiId }: { poiId: string }) {
  const { t } = useI18n();
  const [status, setStatus] = useState<SocialStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const result = params.get('social');
  const [notice] = useState(() =>
    (RESULTS as readonly string[]).includes(result ?? '') ? (result as (typeof RESULTS)[number]) : null,
  );

  useEffect(() => {
    getSocial(poiId)
      .then(setStatus)
      .catch(() => setStatus(null));
    if (result) {
      params.delete('social');
      setParams(params, { replace: true });
    }
    // Reads the sign-in result once, when coming back from Facebook.
  }, [poiId]);

  async function connect() {
    setBusy(true);
    setError(null);
    try {
      window.location.href = (await connectSocial(poiId)).url;
    } catch {
      setError(t('social.error'));
      setBusy(false);
    }
  }

  async function run(action: () => Promise<SocialStatus>) {
    setBusy(true);
    setError(null);
    try {
      setStatus(await action());
    } catch {
      setError(t('social.error'));
    } finally {
      setBusy(false);
    }
  }

  if (!status?.available) return null;

  return (
    <div className="card form" style={{ marginTop: 20 }}>
      <p className="card-title">{t('social.title')}</p>
      <p className="muted">{t('social.hint')}</p>
      {notice && notice !== 'choose' && (
        <p className={notice === 'connected' ? 'muted' : 'error-text'}>{t(`social.result_${notice}`)}</p>
      )}

      {status.connected ? (
        <>
          <p>
            <b>{t('social.facebookPage')}</b> {status.connected.pageName}
            <br />
            <b>{t('social.instagram')}</b>{' '}
            {status.connected.instagramUsername ? `@${status.connected.instagramUsername}` : t('social.noInstagram')}
          </p>
          <div className="card-actions">
            <DestructiveButton quiet label={t('social.disconnect')} onConfirm={() => void run(() => disconnectSocial(poiId))} />
          </div>
        </>
      ) : status.choosing ? (
        <>
          <p>{t('social.choosePage')}</p>
          <div className="chips">
            {status.choosing.map((page) => (
              <button key={page.id} type="button" className="chip" disabled={busy} onClick={() => void run(() => chooseSocialPage(poiId, page.id))}>
                {page.name}
                {page.instagramUsername ? ` · @${page.instagramUsername}` : ''}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <p className="field-hint">{t('social.needs')}</p>
          <div className="card-actions">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void connect()}>
              {t('social.connect')}
            </button>
          </div>
        </>
      )}
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}
