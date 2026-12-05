import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { Screen } from '../components/Screen';
import { AccessibleText } from '../components/AccessibleText';
import { AccessibleButton } from '../components/AccessibleButton';
import { PlaceMark } from '../components/PlaceMark';
import { joinPoi } from '../api/auth';
import { getMyMembership, membersOnly, payMembership, type MyMembership } from '../api/membership';
import { openPayment } from '../utils/openPayment';
import { formatAmount } from '../utils/currency';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { Poi } from '../api/types';
import { cardSurface, colors, minTouchTarget, radii, spacing, themedStyles } from '../theme/theme';

const POLL_MS = 2000;

type Props = {
  poi: Poi;
  children: ReactNode;
  onSignIn: () => void;
  onSignUp: () => void;
  onBack: () => void;
};

/**
 * In front of a private community, or one with a paid membership (Seb,
 * 5 Dec 2026): a guest is asked to sign in, someone who joined pays the
 * fee first (once or every month), and a member who is up to date goes
 * straight in. Communities without either setting pass through untouched.
 */
export function MembershipGate({ poi, children, onSignIn, onSignUp, onBack }: Props) {
  const { t, language } = useI18n();
  const { me } = useAuth();
  const gated = membersOnly(poi);
  const [mine, setMine] = useState<MyMembership | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const check = useCallback(async () => {
    if (!gated || !me) return;
    setError(false);
    try {
      let current = await getMyMembership(poi.id);
      // Opened with the invitation and not joined yet: join now (the app
      // also joins on opening; this one waits for the answer).
      if (current.state === 'not_member') {
        await joinPoi(poi.qrCodeToken).catch(() => undefined);
        current = await getMyMembership(poi.id);
      }
      setMine(current);
    } catch {
      setError(true);
    }
  }, [poi.id, gated, me?.id]);

  useEffect(() => {
    void check();
  }, [check]);

  // On Stripe's page: ask until the payment lands.
  useEffect(() => {
    if (mine?.state !== 'paying') return;
    const timer = setInterval(() => {
      getMyMembership(poi.id)
        .then((current) => {
          if (current.state !== 'paying') {
            setMine(current);
            setCheckoutUrl(null);
          }
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [mine?.state, poi.id]);

  if (!gated || mine?.state === 'ok') return <>{children}</>;

  async function pay() {
    setBusy(true);
    setError(false);
    try {
      const result = await payMembership(poi.id);
      if (result.mode === 'stripe') {
        setCheckoutUrl(result.checkoutUrl);
        setMine((current) => (current ? { ...current, state: 'paying' } : current));
        if (Platform.OS !== 'web') await openPayment(result.checkoutUrl);
      } else {
        await check();
      }
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const fee = poi.membershipFee && poi.membershipPeriod ? poi.membershipFee : null;
  const monthly = poi.membershipPeriod === 'month';
  const header = (
    <View style={styles.header}>
      <PlaceMark place={poi} size={56} />
      <View style={styles.headerText}>
        <AccessibleText variant="title" accessibilityRole="header">
          {poi.name}
        </AccessibleText>
        <AccessibleText variant="body" color={colors.textMuted}>
          {poi.inviteOnly ? t('membership.privateTitle') : t('membership.membersOnlyTitle')}
        </AccessibleText>
      </View>
    </View>
  );
  const feeCard = fee !== null && (
    <View style={styles.card}>
      <AccessibleText variant="caption" style={styles.cap}>
        {t('membership.feeLabel')}
      </AccessibleText>
      <AccessibleText variant="title">
        {`${formatAmount(fee, 'eur', language)} `}
        <AccessibleText variant="body" color={colors.textMuted}>
          {monthly ? t('membership.perMonth') : t('membership.once')}
        </AccessibleText>
      </AccessibleText>
      {monthly && (
        <AccessibleText variant="body" color={colors.textMuted}>
          {t('membership.stopAnytime')}
        </AccessibleText>
      )}
    </View>
  );

  // A guest: an account first.
  if (!me) {
    return (
      <Screen>
        {header}
        <AccessibleText variant="bodyLarge">{t('membership.privateText')}</AccessibleText>
        {feeCard}
        <AccessibleButton label={t('membership.createAccount')} onPress={onSignUp} />
        <AccessibleButton label={t('membership.signIn')} variant="secondary" onPress={onSignIn} />
        <AccessibleButton label={t('membership.back')} variant="secondary" onPress={onBack} />
      </Screen>
    );
  }

  if (!mine) {
    return (
      <Screen>
        {header}
        {error ? (
          <>
            <AccessibleText variant="body" color={colors.danger}>
              {t('membership.error')}
            </AccessibleText>
            <AccessibleButton label={t('membership.tryAgain')} onPress={() => void check()} />
            <AccessibleButton label={t('membership.back')} variant="secondary" onPress={onBack} />
          </>
        ) : (
          <View style={styles.busy}>
            <ActivityIndicator color={colors.primary} />
          </View>
        )}
      </Screen>
    );
  }

  if (mine.state === 'not_member') {
    return (
      <Screen>
        {header}
        <AccessibleText variant="bodyLarge">{t('membership.notMemberText')}</AccessibleText>
        <AccessibleButton label={t('membership.back')} onPress={onBack} />
      </Screen>
    );
  }

  return (
    <Screen>
      {header}
      {mine.state === 'lapsed' && <AccessibleText variant="bodyLarge">{t('membership.lapsedText')}</AccessibleText>}
      {feeCard}
      {mine.state === 'paying' ? (
        <>
          <AccessibleText variant="body">{t('membership.waiting')}</AccessibleText>
          {checkoutUrl ? (
            <AccessibleButton label={t('membership.goToPayment')} onPress={() => void openPayment(checkoutUrl).catch(() => setError(true))} />
          ) : (
            <View style={styles.busy}>
              <ActivityIndicator color={colors.primary} />
            </View>
          )}
        </>
      ) : (
        <>
          <AccessibleButton
            label={mine.state === 'lapsed' ? t('membership.payAgain') : t('membership.joinAndPay')}
            onPress={() => void pay()}
            disabled={busy}
          />
          <AccessibleText variant="caption" color={colors.textMuted} style={styles.center}>
            {t('membership.payMethods')}
          </AccessibleText>
        </>
      )}
      {error && (
        <AccessibleText variant="body" color={colors.danger}>
          {t('membership.error')}
        </AccessibleText>
      )}
      <AccessibleButton label={t('membership.back')} variant="secondary" onPress={onBack} />
    </Screen>
  );
}

const styles = themedStyles(() => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  card: {
    ...cardSurface,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.xs,
  },
  cap: {
    fontWeight: '800',
    color: colors.primaryStrong,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  center: {
    textAlign: 'center',
  },
  busy: {
    minHeight: minTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
