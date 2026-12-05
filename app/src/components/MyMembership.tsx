import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { AccessibleText } from './AccessibleText';
import { AccessibleButton } from './AccessibleButton';
import { getMyMembership, membershipCardUrl, stopMembership, type MyMembership as Mine } from '../api/membership';
import { openPayment } from '../utils/openPayment';
import { useI18n } from '../i18n/I18nContext';
import type { Poi } from '../api/types';
import { cardSurface, colors, radii, spacing, themedStyles } from '../theme/theme';

const DATE_LOCALES: Record<string, string> = { en: 'en-GB', es: 'es-ES', va: 'ca-ES', ca: 'ca-ES', gl: 'gl-ES', pt: 'pt-PT', fr: 'fr-FR' };

/**
 * More › My membership (Seb, 5 Dec 2026), in a community with a fee:
 * where the member stands, and for a monthly fee a way to change the
 * card or stop paying. Shown only to someone who pays (or is let off).
 */
export function MyMembership({ poi }: { poi: Poi }) {
  const { t, language } = useI18n();
  const [mine, setMine] = useState<Mine | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const charging = (poi.membershipFee ?? 0) > 0 && !!poi.membershipPeriod;

  useEffect(() => {
    if (!charging) return;
    getMyMembership(poi.id)
      .then(setMine)
      .catch(() => setMine(null));
  }, [poi.id, charging]);

  if (!charging || !mine || mine.state === 'not_member') return null;
  const date = (iso: string) => new Date(iso).toLocaleDateString(DATE_LOCALES[language] ?? language, { day: 'numeric', month: 'long', year: 'numeric' });

  const line =
    mine.access === 'offered'
      ? t('membership.offered')
      : mine.access === 'free'
        ? t('membership.freeForYou')
        : mine.paymentProblem === 'failed' && !mine.stopped
          ? t('membership.cardProblem')
          : mine.recurring && mine.paidThrough
            ? mine.stopped
              ? t('membership.stopped', { date: date(mine.paidThrough) })
              : t('membership.paidUntil', { date: date(mine.paidThrough) })
            : t('membership.paidOnce');
  const running = mine.access === 'fee' && mine.recurring && !mine.stopped;

  async function stop() {
    setBusy(true);
    setError(false);
    try {
      setMine(await stopMembership(poi.id));
      setConfirming(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function changeCard() {
    setError(false);
    try {
      const { url } = await membershipCardUrl(poi.id);
      await openPayment(url);
    } catch {
      setError(true);
    }
  }

  return (
    <View style={styles.box}>
      <AccessibleText variant="bodyLarge" style={styles.bold}>
        {t('membership.myMembership')}
      </AccessibleText>
      <AccessibleText variant="body" color={mine.paymentProblem === 'failed' && running ? colors.danger : colors.textMuted}>
        {line}
      </AccessibleText>
      {running && (
        <>
          <AccessibleButton label={t('membership.changeCard')} variant="secondary" onPress={() => void changeCard()} />
          {confirming ? (
            <>
              <AccessibleText variant="body">{t('membership.stopConfirm')}</AccessibleText>
              <AccessibleButton label={t('membership.stopMonthly')} variant="destructive" onPress={() => void stop()} disabled={busy} />
            </>
          ) : (
            <AccessibleButton label={t('membership.stopMonthly')} variant="secondary" onPress={() => setConfirming(true)} />
          )}
        </>
      )}
      {error && (
        <AccessibleText variant="body" color={colors.danger}>
          {t('membership.error')}
        </AccessibleText>
      )}
    </View>
  );
}

const styles = themedStyles(() => ({
  box: {
    ...cardSurface,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  bold: {
    fontWeight: '700',
  },
}));
