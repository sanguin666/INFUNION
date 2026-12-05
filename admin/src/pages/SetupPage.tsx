import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { intlLocale } from '../i18n/translations';
import { Lockup } from '../components/LogoMark';
import { LanguagePicker } from '../components/LanguagePicker';
import { LineIcon, MODULE_ICON } from '../components/moduleIcons';
import { PayoutsBanner, PayoutsReadyNote, usePayoutsAccount } from '../components/PayoutsBanner';
import { PaymentMethodsCard } from '../components/BizumSection';
import { getPoi } from '../api/pois';
import { getActiveModules } from '../api/activeModules';
import { choosePlan, getBilling, startModule, startPlanTrial, stopModule } from '../api/billing';
import { createEvent, deleteEvent, getEvents } from '../api/events';
import { getVerification, sendVerification, setSetupDone, type Verification } from '../api/setup';
import type { ActiveModule, BillingSummary, Event, ModuleType, PlanTier, Poi } from '../api/types';
import { PersonalisePanel } from './PersonalisePanel';
import { CommunityInfoCard } from './CommunityInfoCards';
import { LocationCard } from './LocationCard';
import { JoiningTab } from './JoiningTab';
import { MODULES, ModuleDetails, type ModuleInfo } from './ModulesPage';

/**
 * The first sign-in setup steps (Seb, 5 Dec 2026): between the sign-up
 * and the dashboard, a few minutes to make the community look like itself
 * (look, address, opening hours), pick its modules, say how members join
 * and pay, and, for an express sign-up, send what infunion checks before
 * it goes live. Every card saves to the same places the dashboard does,
 * so nothing here is a second copy. Then the dashboard opens with its
 * welcome video and tips, as before.
 */

type StepKey = 'community' | 'modules' | 'how' | 'golive';
const STEPS: StepKey[] = ['community', 'modules', 'how', 'golive'];
const LIVE = new Set(['trial', 'active']);
const PLAN_ORDER: PlanTier[] = ['basic', 'essentials', 'complete'];
// Monday first, as a week reads in Spain; Date's days are 0 = Sunday.
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const MAX_FILE = 10 * 1024 * 1024;

type Slot = { from: string; to: string };
type Hours = Record<number, Slot[]>;
type RegularTime = { title: string; day: number; at: string };

const stepStore = (poiId: string) => `infunion-setup-step:${poiId}`;

export function SetupPage() {
  const { poiId = '' } = useParams<{ poiId: string }>();
  const { user, refreshUser } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [poi, setPoi] = useState<Poi | null>(null);
  const [modules, setModules] = useState<ActiveModule[]>([]);
  const [verification, setVerification] = useState<Verification | null>(null);
  const [step, setStepState] = useState<StepKey>(() => {
    const saved = sessionStorage.getItem(stepStore(poiId)) as StepKey | null;
    return saved && STEPS.includes(saved) ? saved : 'community';
  });
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);

  const saveInfo = useRef<(() => Promise<boolean>) | null>(null);
  const saveLocation = useRef<(() => Promise<boolean>) | null>(null);
  const saveHours = useRef<(() => Promise<boolean>) | null>(null);
  const saveTimes = useRef<(() => Promise<boolean>) | null>(null);
  const saveJoining = useRef<(() => Promise<boolean>) | null>(null);

  const memberPoi = user?.adminPois.find((p) => p.id === poiId);

  useEffect(() => {
    getPoi(poiId).then(setPoi).catch(() => setError(t('setup.loadError')));
    getActiveModules(poiId).then(setModules).catch(() => setModules([]));
    getVerification(poiId).then(setVerification).catch(() => setVerification(null));
  }, [poiId]);

  function setStep(next: StepKey) {
    setStepState(next);
    sessionStorage.setItem(stepStore(poiId), next);
    setError(null);
    top.current?.scrollIntoView({ block: 'start' });
    window.scrollTo({ top: 0 });
  }

  const refreshModules = () => getActiveModules(poiId).then(setModules).catch(() => undefined);
  const isLive = (type: ModuleType) => modules.some((m) => m.moduleType === type && LIVE.has(m.status));

  // Before approval, step 4 is "Go live"; for a community already live
  // (made by infunion, or set up again later) it is just "Ready".
  const needsGoLive = !!poi?.awaitingApproval && !!verification && ['not_sent', 'question'].includes(verification.status);

  async function next() {
    setBusy(true);
    setError(null);
    try {
      const savers =
        step === 'community' ? [saveInfo, saveLocation, saveHours] : step === 'how' ? [saveJoining, saveTimes] : [];
      for (const saver of savers) {
        if (saver.current && !(await saver.current())) {
          setError(t('setup.saveError'));
          return;
        }
      }
      const index = STEPS.indexOf(step);
      if (index < STEPS.length - 1) setStep(STEPS[index + 1]);
    } finally {
      setBusy(false);
    }
  }

  // Done (or "Do this later"): the dashboard, or the page a "Next" link names.
  async function finish(page = 'dashboard') {
    setBusy(true);
    try {
      await setSetupDone(poiId, true);
      sessionStorage.removeItem(stepStore(poiId));
      await refreshUser().catch(() => undefined);
      navigate(`/poi/${poiId}/${page}`, { replace: true });
    } catch {
      setError(t('setup.saveError'));
      setBusy(false);
    }
  }

  if (!user) return null;
  // Only the community's own team; the superadmin uses "Run setup again".
  if (!memberPoi && !user.isSuperadmin) return <Navigate to="/" replace />;

  const first = user.firstName;
  const stepLabel = (key: StepKey) =>
    key === 'golive' ? t(needsGoLive ? 'setup.stepGoLive' : 'setup.stepReady') : t(`setup.step_${key}`);

  return (
    <div className="setup-page" ref={top}>
      <header className="setup-top">
        <Lockup height={24} />
        <span className="setup-top-right">
          {poi && <span className="muted">{t('setup.settingUp', { name: poi.name })}</span>}
          <LanguagePicker compact />
        </span>
      </header>

      <div className="setup-wrap">
        <ol className="setup-steps">
          {STEPS.map((key, index) => {
            const at = STEPS.indexOf(step);
            const state = index < at ? 'done' : index === at ? 'on' : '';
            return (
              <li key={key} className={state} aria-current={state === 'on' ? 'step' : undefined}>
                <span className="setup-step-n">{state === 'done' ? '✓' : index + 1}</span>
                <span>{stepLabel(key)}</span>
              </li>
            );
          })}
        </ol>

        {!poi && !error && <p className="muted">{t('common.loading')}</p>}
        {error && <p className="error-text" role="alert">{error}</p>}

        {poi && step === 'community' && (
          <>
            <h1>{first ? t('setup.welcomeTitle', { name: first }) : t('setup.welcomeTitleNoName')}</h1>
            <p className="muted setup-lede">{t('setup.welcomeText')}</p>
            <PersonalisePanel poi={poi} modules={modules} onSaved={setPoi} preview={false} />
            <CommunityInfoCard key={`info-${poi.id}`} poi={poi} onSaved={setPoi} saveRef={saveInfo} />
            <LocationCard key={`loc-${poi.id}`} poi={poi} onSaved={setPoi} saveRef={saveLocation} />
            <OpeningHoursCard poiId={poiId} saveRef={saveHours} />
          </>
        )}

        {poi && step === 'modules' && <ModulesStep poiId={poiId} onChange={refreshModules} />}

        {poi && step === 'how' && (
          <>
            <h1>{t('setup.howTitle')}</h1>
            <p className="muted setup-lede">{t('setup.howText')}</p>
            <JoiningTab poiId={poiId} saveRef={saveJoining} />
            {isLive('donations') && <MoneyCards poiId={poiId} />}
            {isLive('events') && <RegularTimesCard poi={poi} saveRef={saveTimes} />}
          </>
        )}

        {poi && step === 'golive' && needsGoLive && !ready && (
          <GoLiveStep
            poiId={poiId}
            verification={verification!}
            onSent={(v) => {
              setVerification(v);
              setReady(true);
            }}
            onLater={() => setReady(true)}
          />
        )}

        {poi && step === 'golive' && (!needsGoLive || ready) && (
          <ReadyStep poi={poi} modules={modules} verification={verification} onGo={(page) => void finish(page)} />
        )}

        <div className="setup-actions">
          {step === 'community' ? (
            <button type="button" className="link-button" disabled={busy} onClick={() => void finish()}>
              {t('setup.later')}
            </button>
          ) : (
            <button type="button" className="btn" disabled={busy} onClick={() => setStep(STEPS[STEPS.indexOf(step) - 1])}>
              {t('setup.back')}
            </button>
          )}
          {step !== 'golive' && (
            <button type="button" className="btn btn-primary" disabled={busy || !poi} onClick={() => void next()}>
              {busy ? t('setup.saving') : t('setup.continue')}
            </button>
          )}
          {step === 'golive' && (!needsGoLive || ready) && (
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void finish()}>
              {t('setup.goAdmin')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- opening hours

function parseHours(events: Event[]): Hours {
  const hours: Hours = {};
  for (const event of events) {
    if (event.category !== 'office_hours' || event.recurrence !== 'weekly' || !event.endsAt) continue;
    const start = new Date(event.startsAt);
    const end = new Date(event.endsAt);
    const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const days = event.repeatDays?.length ? event.repeatDays : [start.getDay()];
    for (const day of days) (hours[day] ??= []).push({ from: hhmm(start), to: hhmm(end) });
  }
  for (const day of Object.keys(hours)) hours[Number(day)].sort((a, b) => a.from.localeCompare(b.from));
  return hours;
}

/** Today at hh:mm, local time: a weekly event's first day and its time every week. */
function todayAt(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

/**
 * Opening hours (Seb, 5 Dec 2026): what the app's "Open now" badge reads.
 * Stored the way the Events page stores them, as weekly "opening hours"
 * events, one per time range with the days that share it.
 */
function OpeningHoursCard({
  poiId,
  saveRef,
}: {
  poiId: string;
  saveRef: React.MutableRefObject<(() => Promise<boolean>) | null>;
}) {
  const { t, language } = useI18n();
  const [existing, setExisting] = useState<Event[] | null>(null);
  const [hours, setHours] = useState<Hours>({});
  const [none, setNone] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    getEvents(poiId)
      .then((events) => {
        const office = events.filter((e) => e.category === 'office_hours');
        setExisting(office);
        setHours(parseHours(office));
      })
      .catch(() => setExisting([]));
  }, [poiId]);

  const dayName = useMemo(() => {
    const format = new Intl.DateTimeFormat(intlLocale(language), { weekday: 'long' });
    // 4 Jan 2026 was a Sunday.
    return (day: number) => {
      const name = format.format(new Date(2026, 0, 4 + day));
      return name.charAt(0).toUpperCase() + name.slice(1);
    };
  }, [language]);

  function change(next: Hours) {
    setHours(next);
    setDirty(true);
    setProblem(null);
  }

  function setSlot(day: number, index: number, field: keyof Slot, value: string) {
    const slots = [...(hours[day] ?? [])];
    slots[index] = { ...slots[index], [field]: value };
    change({ ...hours, [day]: slots });
  }

  async function save(): Promise<boolean> {
    if (!dirty || existing === null) return true;
    const valid = Object.values(hours).every((slots) => slots.every((s) => s.from && s.to && s.from < s.to));
    if (!none && !valid) {
      setProblem(t('setup.hoursError'));
      return false;
    }
    // One event per time range, with every day that has it.
    const groups = new Map<string, number[]>();
    if (!none) {
      for (const day of WEEK) {
        for (const slot of hours[day] ?? []) {
          const key = `${slot.from}-${slot.to}`;
          groups.set(key, [...(groups.get(key) ?? []), day]);
        }
      }
    }
    try {
      for (const event of existing) await deleteEvent(poiId, event.id);
      const created: Event[] = [];
      for (const [key, days] of groups) {
        const [from, to] = key.split('-');
        created.push(
          await createEvent(poiId, {
            title: t('setup.hoursTitle'),
            startsAt: todayAt(from),
            endsAt: todayAt(to),
            category: 'office_hours',
            recurrence: 'weekly',
            repeatDays: days,
          }),
        );
      }
      setExisting(created);
      setDirty(false);
      return true;
    } catch {
      setProblem(t('setup.saveError'));
      return false;
    }
  }
  saveRef.current = save;

  return (
    <div className="card">
      <p className="card-title">{t('setup.hoursTitle')}</p>
      <p className="muted" style={{ marginTop: 4 }}>
        {t('setup.hoursText')}
      </p>
      {existing === null ? (
        <p className="muted">{t('common.loading')}</p>
      ) : (
        <>
          {!none && (
            <div className="setup-hours">
              {WEEK.map((day) => {
                const slots = hours[day] ?? [];
                return (
                  <div className="setup-hours-row" key={day}>
                    <span className="setup-hours-day">{dayName(day)}</span>
                    <span className="setup-hours-slots">
                      {slots.length === 0 && <span className="muted">{t('setup.closed')}</span>}
                      {slots.map((slot, index) => (
                        <span className="setup-slot" key={index}>
                          <input
                            type="time"
                            aria-label={`${dayName(day)} ${t('setup.from')}`}
                            value={slot.from}
                            onChange={(e) => setSlot(day, index, 'from', e.target.value)}
                          />
                          <span aria-hidden="true">–</span>
                          <input
                            type="time"
                            aria-label={`${dayName(day)} ${t('setup.to')}`}
                            value={slot.to}
                            onChange={(e) => setSlot(day, index, 'to', e.target.value)}
                          />
                          <button
                            type="button"
                            className="link-button"
                            aria-label={t('setup.remove')}
                            onClick={() => change({ ...hours, [day]: slots.filter((_, i) => i !== index) })}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </span>
                    <span className="setup-hours-actions">
                      <button
                        type="button"
                        className="link-button"
                        onClick={() =>
                          change({ ...hours, [day]: [...slots, slots.length ? { from: '17:00', to: '20:00' } : { from: '10:00', to: '13:00' }] })
                        }
                      >
                        {slots.length ? t('setup.addSlot') : t('setup.addHours')}
                      </button>
                      {slots.length > 0 && day === WEEK.find((d) => (hours[d] ?? []).length > 0) && (
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => change(Object.fromEntries(WEEK.map((d) => [d, d === 0 ? hours[0] ?? [] : slots.map((s) => ({ ...s }))])))}
                        >
                          {t('setup.copyAll')}
                        </button>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          <label className="setup-check">
            <input
              type="checkbox"
              checked={none}
              onChange={(e) => {
                setNone(e.target.checked);
                setDirty(true);
              }}
            />
            {t('setup.noHours')}
          </label>
        </>
      )}
      {problem && <p className="error-text">{problem}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- modules

function ModulesStep({ poiId, onChange }: { poiId: string; onChange: () => void }) {
  const { t, language } = useI18n();
  const [billing, setBilling] = useState<BillingSummary | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<ModuleInfo | null>(null);

  useEffect(() => {
    getBilling(poiId).then(setBilling).catch(() => setError(t('setup.loadError')));
  }, [poiId]);

  async function run(key: string, action: () => Promise<BillingSummary>) {
    setPending(key);
    setError(null);
    try {
      setBilling(await action());
      onChange();
    } catch (err) {
      setError(String((err as Error).message).includes('payment_method_required') ? t('setup.planNeedsPayment') : t('setup.saveError'));
    } finally {
      setPending(null);
    }
  }

  if (!billing) return error ? <p className="error-text">{error}</p> : <p className="muted">{t('common.loading')}</p>;

  const plan = billing.plan;
  const fixed = billing.comped || billing.planOffered;
  const rank = (tier: PlanTier) => PLAN_ORDER.indexOf(tier);
  const planOf = (type: ModuleType) => billing.plans.find((p) => p.adds.includes(type))?.tier ?? 'complete';
  const rowFor = (type: ModuleType) => billing.modules.find((m) => m.moduleType === type);
  const inPlan = (type: ModuleType) => !!rowFor(type)?.offered || rank(planOf(type)) <= rank(plan);
  const shown = MODULES.filter((m) => billing.availableModules.includes(m.type));
  const date = (iso: string) => new Date(iso).toLocaleDateString(intlLocale(language), { day: 'numeric', month: 'long' });

  function pickPlan(tier: PlanTier) {
    if (tier === plan || fixed) return;
    // From Basic, a paid plan starts its free month if it is still unused.
    if (plan === 'basic' && !billing!.trialUsed) return run(tier, () => startPlanTrial(poiId, tier));
    return run(tier, () => choosePlan(poiId, tier));
  }

  const status = fixed
    ? t('setup.planOffered')
    : billing.trialEndsAt
      ? t('setup.planTrial', { date: date(billing.trialEndsAt) })
      : plan === 'basic'
        ? t('setup.planFree')
        : '';

  return (
    <>
      <h1>{t('setup.modulesTitle')}</h1>
      <p className="muted setup-lede">{t('setup.modulesText')}</p>

      <div className="card">
        <p className="card-title">
          {t('setup.planIs', { plan: t(`plans.${plan}`) })} {status && <span className="muted">· {status}</span>}
        </p>
        {!fixed && (
          <div className="chips" role="radiogroup" aria-label={t('plans.yourPlan')} style={{ marginTop: 10 }}>
            {PLAN_ORDER.map((tier) => (
              <button
                key={tier}
                type="button"
                role="radio"
                aria-checked={tier === plan}
                className={`chip ${tier === plan ? 'chip-selected' : ''}`}
                disabled={!!pending}
                onClick={() => void pickPlan(tier)}
              >
                {t(`plans.${tier}`)}
              </button>
            ))}
          </div>
        )}
        <p className="muted" style={{ marginTop: 8, fontSize: 15 }}>
          {t('setup.planHint')}
        </p>
      </div>

      {error && <p className="error-text">{error}</p>}

      <div className="card card-list">
        {shown.map((info) => {
          const allowed = inPlan(info.type);
          const row = rowFor(info.type);
          const on = allowed && !!row && LIVE.has(row.status);
          return (
            <div className={`card-row setup-module${allowed ? '' : ' setup-module-locked'}`} key={info.type}>
              <span className="setup-module-icon" aria-hidden="true">
                <LineIcon path={MODULE_ICON[info.type]} />
              </span>
              <span className="setup-module-text">
                <span className="card-title">{t(info.name)}</span>
                <span className="muted">{t(info.description)}</span>
                <button type="button" className="link-button" onClick={() => setDetails(info)}>
                  {t('plans.learnMore')}
                </button>
              </span>
              {allowed ? (
                <input
                  type="checkbox"
                  role="switch"
                  className="switch"
                  aria-label={t(info.name)}
                  checked={on}
                  disabled={pending === info.type}
                  onChange={() => void run(info.type, () => (on ? stopModule(poiId, info.type) : startModule(poiId, info.type)))}
                />
              ) : (
                <span className="setup-module-plan">{t('plans.inPlan', { plan: t(`plans.${planOf(info.type)}`) })}</span>
              )}
            </div>
          );
        })}
      </div>

      <ModuleDetails
        info={details}
        planLabel={details ? t('plans.inPlan', { plan: t(`plans.${planOf(details.type)}`) }) : ''}
        action={null}
        onClose={() => setDetails(null)}
      />
    </>
  );
}

// ---------------------------------------------------------------- how it works

/** Where members' money lands: Stripe (cards, Apple Pay, Google Pay) and Bizum. */
function MoneyCards({ poiId }: { poiId: string }) {
  const { t } = useI18n();
  const { account, setAccount } = usePayoutsAccount(poiId);
  if (!account) return null;
  return (
    <>
      <h2 className="setup-subtitle">{t('setup.moneyTitle')}</h2>
      {account.ready ? <PayoutsReadyNote account={account} /> : <PayoutsBanner poiId={poiId} account={account} onChange={setAccount} />}
      <PaymentMethodsCard poiId={poiId} account={account} onChange={setAccount} />
    </>
  );
}

/**
 * Regular times (Seb, 5 Dec 2026): Mass times for a church, the weekly
 * meetings of anyone else. Optional; each becomes a weekly event.
 */
function RegularTimesCard({
  poi,
  saveRef,
}: {
  poi: Poi;
  saveRef: React.MutableRefObject<(() => Promise<boolean>) | null>;
}) {
  const { t, language } = useI18n();
  const church = poi.type === 'church';
  const blank = (): RegularTime => ({ title: church ? t('setup.massDefault') : '', day: 0, at: church ? '11:00' : '19:00' });
  const [rows, setRows] = useState<RegularTime[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [added, setAdded] = useState(0);

  const dayName = useMemo(() => {
    const format = new Intl.DateTimeFormat(intlLocale(language), { weekday: 'long' });
    return (day: number) => format.format(new Date(2026, 0, 4 + day));
  }, [language]);

  async function save(): Promise<boolean> {
    const filled = rows.filter((r) => r.title.trim() && r.at);
    try {
      for (const row of filled) {
        await createEvent(poi.id, {
          title: row.title.trim(),
          startsAt: todayAt(row.at),
          category: church ? 'mass' : 'other',
          recurrence: 'weekly',
          repeatDays: [row.day],
        });
      }
      setAdded((n) => n + filled.length);
      setRows([]);
      return true;
    } catch {
      setProblem(t('setup.saveError'));
      return false;
    }
  }
  saveRef.current = save;

  return (
    <div className="card">
      <p className="card-title">{church ? t('setup.massTimesTitle') : t('setup.timesTitle')}</p>
      <p className="muted" style={{ marginTop: 4 }}>
        {church ? t('setup.massTimesText') : t('setup.timesText')}
      </p>
      {rows.map((row, index) => (
        <div className="setup-time-row" key={index}>
          <input
            aria-label={t('setup.timesWhat')}
            placeholder={t('setup.timesWhat')}
            value={row.title}
            maxLength={120}
            onChange={(e) => setRows(rows.map((r, i) => (i === index ? { ...r, title: e.target.value } : r)))}
          />
          <select
            aria-label={t('setup.timesDay')}
            value={row.day}
            onChange={(e) => setRows(rows.map((r, i) => (i === index ? { ...r, day: Number(e.target.value) } : r)))}
          >
            {WEEK.map((day) => (
              <option key={day} value={day}>
                {dayName(day)}
              </option>
            ))}
          </select>
          <input
            type="time"
            aria-label={t('setup.timesAt')}
            value={row.at}
            onChange={(e) => setRows(rows.map((r, i) => (i === index ? { ...r, at: e.target.value } : r)))}
          />
          <button type="button" className="link-button" aria-label={t('setup.remove')} onClick={() => setRows(rows.filter((_, i) => i !== index))}>
            ×
          </button>
        </div>
      ))}
      <button type="button" className="link-button" style={{ marginTop: 8 }} onClick={() => setRows([...rows, blank()])}>
        {t('setup.addTime')}
      </button>
      {added > 0 && <p className="muted">{t('setup.timesAdded', { n: added })}</p>}
      {problem && <p className="error-text">{problem}</p>}
    </div>
  );
}

// ---------------------------------------------------------------- go live

function GoLiveStep({
  poiId,
  verification,
  onSent,
  onLater,
}: {
  poiId: string;
  verification: Verification;
  onSent: (v: Verification) => void;
  onLater: () => void;
}) {
  const { t } = useI18n();
  const { user } = useAuth();
  const [legalName, setLegalName] = useState(verification.legalName);
  const [taxId, setTaxId] = useState(verification.taxId);
  const [lastName, setLastName] = useState(user?.lastName ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (!legalName.trim() || !taxId.trim()) {
      setError(t('setup.required'));
      return;
    }
    if (!file && !verification.documentName) {
      setError(t('setup.documentRequired'));
      return;
    }
    if (file && file.size > MAX_FILE) {
      setError(t('setup.documentTooBig'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onSent(await sendVerification(poiId, { legalName: legalName.trim(), taxId: taxId.trim(), lastName: lastName.trim(), document: file }));
    } catch (err) {
      const code = String((err as Error).message);
      setError(code.includes('tax_id_invalid') ? t('setup.taxIdInvalid') : code.includes('blocked') ? t('setup.blocked') : t('setup.sendError'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>{t('setup.goLiveTitle')}</h1>
      <p className="muted setup-lede">{t('setup.goLiveText')}</p>
      {verification.status === 'question' && verification.question && (
        <div className="card setup-question" role="status">
          <p className="card-title">{t('setup.questionTitle')}</p>
          <p>“{verification.question}”</p>
          <p className="muted">{t('setup.questionHint')}</p>
        </div>
      )}
      <div className="card form">
        <label>
          {t('setup.legalName')}
          <input value={legalName} maxLength={160} onChange={(e) => setLegalName(e.target.value)} placeholder={t('setup.legalNamePlaceholder')} />
        </label>
        <label>
          {t('setup.taxId')}
          <input value={taxId} maxLength={30} onChange={(e) => setTaxId(e.target.value.toUpperCase())} autoCapitalize="characters" />
        </label>
        <label>
          {t('setup.lastName')}
          <input value={lastName} maxLength={80} onChange={(e) => setLastName(e.target.value)} autoComplete="family-name" />
        </label>
        <label>
          {t('setup.document')}
          <input
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <span className="field-hint">
            {verification.documentName && !file ? t('setup.documentKept', { name: verification.documentName }) : t('setup.documentHint')}
          </span>
        </label>
      </div>
      {error && <p className="error-text" role="alert">{error}</p>}
      <div className="setup-actions setup-actions-inner">
        <button type="button" className="link-button" disabled={busy} onClick={onLater}>
          {t('setup.goLiveLater')}
        </button>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void send()}>
          {busy ? t('setup.sending') : t('setup.send')}
        </button>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- ready

const MENU_ORDER: ModuleType[] = [
  'requests',
  'events',
  'announcements',
  'donations',
  'mass_intentions',
  'prayer_requests',
  'daily_readings',
  'livestreams',
  'remembrance',
  'community',
];

function ReadyStep({
  poi,
  modules,
  verification,
  onGo,
}: {
  poi: Poi;
  modules: ActiveModule[];
  verification: Verification | null;
  onGo: (page: string) => void;
}) {
  const { t } = useI18n();
  const live = MENU_ORDER.filter((type) => modules.some((m) => m.moduleType === type && LIVE.has(m.status)));
  const name = (type: ModuleType) => t(MODULES.find((m) => m.type === type)!.name);
  const hiddenNote =
    poi.awaitingApproval && verification?.status === 'checking'
      ? t('setup.readyChecking')
      : poi.awaitingApproval
        ? t('setup.readyHidden')
        : null;
  return (
    <>
      <h1>{t('setup.readyTitle')}</h1>
      <p className="muted setup-lede">{t('setup.readyText')}</p>
      {hiddenNote && (
        <div className="card setup-question" role="status">
          <p>{hiddenNote}</p>
        </div>
      )}
      <div className="setup-ready">
        <div className="card card-list">
          <div className="card-row">
            <span className="card-title">{t('setup.menuTitle')}</span>
          </div>
          {[t('layout.navDashboard'), t('layout.navHomePage'), t('layout.navMembers')].map((label) => (
            <div className="card-row" key={label}>
              {label}
            </div>
          ))}
          {live.map((type) => (
            <div className="card-row setup-ready-module" key={type}>
              <LineIcon path={MODULE_ICON[type]} />
              {name(type)}
            </div>
          ))}
        </div>
        <div className="card">
          <p className="card-title">{t('setup.nextTitle')}</p>
          <ul className="setup-next">
            <li>
              <button type="button" className="link-button" onClick={() => onGo('my-qr')}>
                {t('setup.nextQr')}
              </button>
            </li>
            <li>
              <button type="button" className="link-button" onClick={() => onGo('members/import')}>
                {t('setup.nextImport')}
              </button>
            </li>
            {live.includes('events') && (
              <li>
                <button type="button" className="link-button" onClick={() => onGo('events')}>
                {t('setup.nextEvent')}
              </button>
              </li>
            )}
          </ul>
        </div>
      </div>
    </>
  );
}
