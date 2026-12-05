import { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { AccessibleButton } from './AccessibleButton';
import { AccessibleText } from './AccessibleText';
import { cancelMySignup, getMySignup, signUpForEvent, type MySignupState } from '../api/events';
import { openPayment } from '../utils/openPayment';
import { formatAmount } from '../utils/currency';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { Event } from '../api/types';
import { colors, spacing, themedStyles } from '../theme/theme';

const DATE_LOCALES: Record<string, string> = { en: 'en-GB', es: 'es-ES', va: 'ca-ES', ca: 'ca-ES', gl: 'gl-ES', pt: 'pt-PT', fr: 'fr-FR' };
const POLL_MS = 2000;

/**
 * Signing up for an event from its sheet (Seb, 5 Dec 2026): places left,
 * the closing day, "Sign up" (and pay, when the team asks for the price
 * in the app), then "You're going" with a way to cancel. A paid place
 * goes through Stripe's page like a contribution, and the sheet waits
 * for the payment by asking the server.
 */
export function EventSignup({ poiId, event, onChanged }: { poiId: string; event: Event; onChanged?: () => void }) {
  const { t, language } = useI18n();
  const { me } = useAuth();
  const signup = event.signup;
  const [state, setState] = useState<MySignupState | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const locale = DATE_LOCALES[language] ?? language;
  const price = event.price ? formatAmount(event.price, 'eur', language) : null;

  const load = useCallback(() => {
    if (!me || !signup) return;
    getMySignup(poiId, event.id)
      .then((mine) => setState(mine.state))
      .catch(() => setState('none'));
  }, [poiId, event.id, me?.id, !!signup]);

  useEffect(load, [load]);

  // On Stripe's page: ask until the payment lands (no redirect back into
  // an app is possible, see DonateScreen).
  useEffect(() => {
    if (state !== 'paying') return;
    const timer = setInterval(() => {
      getMySignup(poiId, event.id)
        .then((mine) => {
          if (mine.state !== 'paying') {
            setState(mine.state);
            setCheckoutUrl(null);
            onChanged?.();
          }
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [state, poiId, event.id]);

  if (!signup) return null;

  async function signUp() {
    setBusy(true);
    setError(false);
    try {
      const result = await signUpForEvent(poiId, event.id);
      if (result.checkout?.mode === 'stripe') {
        setCheckoutUrl(result.checkout.checkoutUrl);
        setState('paying');
        // On the web the page opens from the button below: a window
        // opened after an await is blocked as a popup.
        if (Platform.OS !== 'web') await openPayment(result.checkout.checkoutUrl);
      } else {
        setState('going');
        onChanged?.();
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    try {
      await cancelMySignup(poiId, event.id);
      setState('cancelled');
      onChanged?.();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const facts = [
    signup.placesLeft === null
      ? null
      : signup.placesLeft === 0
        ? t('events.full')
        : signup.placesLeft === 1
          ? t('events.placesLeftOne')
          : t('events.placesLeft', { count: signup.placesLeft }),
    signup.closed
      ? t('events.signupClosed')
      : signup.closesAt
        ? t('events.signupCloses', { date: new Date(signup.closesAt).toLocaleDateString(locale, { day: 'numeric', month: 'long' }) })
        : null,
  ].filter(Boolean) as string[];

  if (state === 'going') {
    return (
      <View style={styles.box}>
        <AccessibleText variant="bodyLarge" style={styles.going}>
          {`✓ ${t('events.going')}`}
        </AccessibleText>
        {signup.payInApp && price && (
          <AccessibleText variant="body" color={colors.textMuted}>
            {t('events.goingPaid', { price })}
          </AccessibleText>
        )}
        <AccessibleButton label={t('events.cancelPlace')} variant="secondary" onPress={cancel} disabled={busy} />
        {signup.payInApp && (
          <AccessibleText variant="caption" color={colors.textMuted}>
            {t('events.cancelPaidNote')}
          </AccessibleText>
        )}
      </View>
    );
  }

  const canSignUp = signup.open && signup.placesLeft !== 0;
  return (
    <View style={styles.box}>
      {facts.length > 0 && (
        <AccessibleText variant="body" style={styles.bold}>
          {facts.join(' · ')}
        </AccessibleText>
      )}
      {state === 'paying' ? (
        <>
          <AccessibleText variant="body">{t('events.paying')}</AccessibleText>
          {checkoutUrl && (
            <AccessibleButton label={t('events.goToPayment')} onPress={() => void openPayment(checkoutUrl).catch(() => setError(true))} />
          )}
        </>
      ) : !me ? (
        canSignUp && (
          <AccessibleText variant="body" color={colors.textMuted}>
            {t('events.signInToSignUp')}
          </AccessibleText>
        )
      ) : (
        canSignUp && (
          <>
            <AccessibleButton
              label={signup.payInApp && price ? t('events.signUpPaid', { price }) : t('events.signUp')}
              onPress={signUp}
              disabled={busy || state === null}
            />
            {signup.payInApp && (
              <AccessibleText variant="caption" color={colors.textMuted} style={styles.center}>
                {t('events.payNext')}
              </AccessibleText>
            )}
          </>
        )
      )}
      {error && (
        <AccessibleText variant="body" color={colors.danger}>
          {t('events.signupError')}
        </AccessibleText>
      )}
    </View>
  );
}

const styles = themedStyles(() => ({
  box: {
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.cardBorder,
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
  },
  bold: {
    fontWeight: '700',
  },
  going: {
    fontWeight: '700',
    color: colors.primaryStrong,
  },
  center: {
    textAlign: 'center',
  },
}));
