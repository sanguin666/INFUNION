import { useEffect, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { getVerification, setSetupDone, type Verification } from '../api/setup';

/**
 * Above every page of a community from the express sign-up until it is
 * approved (Seb, 5 Dec 2026): it is not visible yet, and why. "Finish
 * sign-up" reopens the setup steps on "Go live".
 */
export function GoLiveBanner({ poiId, onReopen }: { poiId: string; onReopen: () => void }) {
  const { t } = useI18n();
  const [state, setState] = useState<Verification | null>(null);

  useEffect(() => {
    setState(null);
    getVerification(poiId)
      .then(setState)
      .catch(() => setState(null));
  }, [poiId]);

  if (!state || state.status === 'live') return null;

  async function reopen() {
    sessionStorage.setItem(`infunion-setup-step:${poiId}`, 'golive');
    await setSetupDone(poiId, false).catch(() => undefined);
    onReopen();
  }

  const finish = (
    <button type="button" className="link-button" onClick={() => void reopen()}>
      {state.status === 'question' ? t('setup.bannerAnswer') : t('setup.bannerFinish')}
    </button>
  );

  return (
    <section className={`golive-banner golive-${state.status}`} role="status">
      {state.status === 'not_sent' && (
        <p>
          <strong>{t('setup.bannerNotSent')}</strong> {t('setup.bannerNotSentText')} {finish}
        </p>
      )}
      {state.status === 'checking' && (
        <p>
          <strong>{t('setup.bannerChecking')}</strong> {t('setup.bannerCheckingText')}
        </p>
      )}
      {state.status === 'question' && (
        <p>
          <strong>{t('setup.bannerQuestion')}</strong> “{state.question}” {finish}
        </p>
      )}
      {state.status === 'declined' && (
        <p>
          <strong>{t('setup.bannerDeclined')}</strong> {state.declineReason ? `“${state.declineReason}” ` : ''}
          <a href="mailto:support@infunion.app">support@infunion.app</a>
        </p>
      )}
    </section>
  );
}
