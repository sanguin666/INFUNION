import { useCallback, useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { PoiShell, hubMenu, type HubTab } from '../components/PoiShell';
import { AnnouncementsScreen } from './AnnouncementsScreen';
import { AnnouncementScreen } from './AnnouncementScreen';
import { CommunityScreen } from './CommunityScreen';
import { CommunityThreadScreen } from './CommunityThreadScreen';
import { ComposeAnnouncementScreen } from './ComposeAnnouncementScreen';
import { DonateScreen } from './DonateScreen';
import type { DonationProject } from '../api/donations';
import { EventsScreen } from './EventsScreen';
import { CalendarScreen } from './CalendarScreen';
import { LivestreamScreen } from './LivestreamScreen';
import { RemembranceScreen, RememberedPersonScreen } from './RemembranceScreen';
import { MassIntentionsScreen } from './MassIntentionsScreen';
import { MoreScreen } from './MoreScreen';
import { ReadingsScreen } from './ReadingsScreen';
import { MessagesScreen } from './MessagesScreen';
import { NotificationsScreen } from './NotificationsScreen';
import { PoiHomeScreen } from './PoiHomeScreen';
import { NewRequestScreen } from './NewRequestScreen';
import { PrayerRequestsScreen } from './PrayerRequestsScreen';
import { ProfileScreen } from './ProfileScreen';
import { RequestDetailScreen } from './RequestDetailScreen';
import { RequestsScreen } from './RequestsScreen';
import { AssistantScreen, type AssistantItem } from './AssistantScreen';
import { getAssistantStatus } from '../api/assistant';
import { translationAvailable } from '../translation/useTranslations';
import { useAuth } from '../auth/AuthContext';
import { getActiveModules } from '../api/pois';
import { getAnnouncements } from '../api/announcements';
import { getMessagesUnread } from '../api/messages';
import { getRequestsAttention } from '../api/requests';
import type { PushTarget } from '../notifications/push';
import type { ActiveModule, Announcement, CommunityPost, Poi } from '../api/types';

type Props = {
  poi: Poi;
  onOpenPlaces: () => void;
  onAddPlace: () => void;
  onLeavePlace: () => Promise<void>;
  onSignIn: () => void;
  // The same screen, titled "Create your account", for a guest.
  onSignUp: () => void;
  // A tapped notification for this place, to open once it arrives.
  pushTarget?: (PushTarget & { nonce: number }) | null;
};

// A drill-down opened from within a tab. It replaces the tab's own content
// while the banner and tab bar stay exactly where they are — selecting any
// tab drops back to `list`.
type Drilldown =
  | { kind: 'list' }
  | { kind: 'compose-announcement' }
  | { kind: 'announcement'; item: Announcement }
  | { kind: 'community-thread'; post: CommunityPost }
  | { kind: 'new-request' }
  | { kind: 'request'; id: string }
  | { kind: 'calendar' }
  | { kind: 'notifications' }
  | { kind: 'assistant' }
  | { kind: 'project'; project: DonationProject }
  | { kind: 'remembered'; id: string };

/**
 * Everything under one POI. The banner and the bottom menu live in
 * `PoiShell` and stay mounted for the whole visit: picking a module swaps
 * only what sits between them, so the chrome never moves and the selected
 * button is the one thing that changes.
 */
export function PoiHubScreen({ poi, onOpenPlaces, onAddPlace, onLeavePlace, onSignIn, onSignUp, pushTarget }: Props) {
  const { isAdminOf, me } = useAuth();
  const isStaff = isAdminOf(poi.id);
  const [modules, setModules] = useState<ActiveModule[] | null>(null);
  const [tab, setTab] = useState<HubTab>('home');
  const [drilldown, setDrilldown] = useState<Drilldown>({ kind: 'list' });
  const [profileOpen, setProfileOpen] = useState(false);
  // The office wrote and the member has not opened Messages since.
  const [messagesUnread, setMessagesUnread] = useState(false);
  // The member assistant (Complete plan): shown once the server says so,
  // and its conversation kept for the visit.
  const [assistantOn, setAssistantOn] = useState(false);
  const [assistantItems, setAssistantItems] = useState<AssistantItem[]>([]);
  const [assistantLeft, setAssistantLeft] = useState<number | null>(null);
  const assistantPossible = translationAvailable(poi, !!me);
  const messagesLive = !!modules?.some((m) => m.moduleType === 'messages' && m.status !== 'expired' && m.status !== 'cancelled');
  // The team answered a request, or asked for a paper the member has not
  // sent yet.
  const [requestsAttention, setRequestsAttention] = useState(0);
  const requestsLive = !!modules?.some((m) => m.moduleType === 'requests' && m.status !== 'expired' && m.status !== 'cancelled');
  // Checked again each time the member moves within Requests or leaves
  // it, so the dot goes once the answer is read or the paper is sent.
  const requestsStep = tab === 'requests' ? drilldown.kind : 'away';

  useEffect(() => {
    setMessagesUnread(false);
    if (!me || !messagesLive) return;
    let cancelled = false;
    const check = () =>
      getMessagesUnread(poi.id)
        .then((result) => {
          if (!cancelled) setMessagesUnread(result.unread);
        })
        .catch(() => undefined);
    check();
    const timer = setInterval(check, 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [poi.id, me, messagesLive]);

  useEffect(() => {
    if (!me || !requestsLive) {
      setRequestsAttention(0);
      return;
    }
    let cancelled = false;
    const check = () =>
      getRequestsAttention(poi.id)
        .then((result) => {
          // An older server sends only `attention`: a dot, counted as one.
          if (!cancelled) setRequestsAttention(result.count ?? (result.attention ? 1 : 0));
        })
        .catch(() => undefined);
    check();
    const timer = setInterval(check, 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [poi.id, me, requestsLive, requestsStep]);

  useEffect(() => {
    setAssistantOn(false);
    setAssistantItems([]);
    setAssistantLeft(null);
    if (!assistantPossible) return;
    let cancelled = false;
    getAssistantStatus(poi.id)
      .then((status) => {
        if (cancelled) return;
        setAssistantOn(status.available);
        setAssistantLeft(status.remaining);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [poi.id, assistantPossible]);

  // Where an answer's button goes.
  function goFromAssistant(action: string) {
    switch (action) {
      case 'home':
        selectTab('home');
        break;
      case 'calendar':
        setTab('events');
        setDrilldown({ kind: 'calendar' });
        break;
      case 'new_request':
        setTab('requests');
        setDrilldown({ kind: 'new-request' });
        break;
      default:
        selectTab(action as HubTab);
    }
  }

  useEffect(() => {
    let cancelled = false;
    getActiveModules(poi.id)
      .then((result) => {
        if (!cancelled) setModules(result);
      })
      // The tab bar just stays empty on a failure — the home page below
      // still renders whatever it can.
      .catch(() => {
        if (!cancelled) setModules([]);
      });
    return () => {
      cancelled = true;
    };
  }, [poi.id]);

  useEffect(() => {
    if (!pushTarget) return;
    let cancelled = false;
    setProfileOpen(false);
    switch (pushTarget.screen) {
      case 'request':
        setTab('requests');
        setDrilldown({ kind: 'request', id: pushTarget.id });
        break;
      case 'event':
        selectTab('events');
        break;
      case 'livestream':
        selectTab('livestreams');
        break;
      case 'readings':
        selectTab('daily_readings');
        break;
      case 'messages':
        selectTab('messages');
        break;
      case 'remembrance':
        setTab('remembrance');
        setDrilldown({ kind: 'remembered', id: pushTarget.id });
        break;
      case 'announcement':
        // The news list first, so there is something on screen at once;
        // the item itself once it has loaded.
        selectTab('announcements');
        getAnnouncements(poi.id)
          .then((items) => {
            const item = items.find((candidate) => candidate.id === pushTarget.id);
            if (item && !cancelled) setDrilldown({ kind: 'announcement', item });
          })
          .catch(() => undefined);
        break;
    }
    return () => {
      cancelled = true;
    };
  }, [pushTarget?.nonce]);

  function selectTab(next: HubTab) {
    setTab(next);
    setDrilldown({ kind: 'list' });
  }

  /**
   * One step back, innermost first: the settings sheet, then a
   * drill-down inside a tab, then the tab itself. Says whether it had
   * anywhere to go, which is what Android's back button needs to know —
   * false there lets the press fall through and close the app, which is
   * what it should do from a place's home page.
   */
  const goBack = useCallback(() => {
    if (profileOpen) {
      setProfileOpen(false);
      return true;
    }
    if (drilldown.kind !== 'list') {
      setDrilldown({ kind: 'list' });
      return true;
    }
    if (tab !== 'home') {
      selectTab('home');
      return true;
    }
    return false;
  }, [profileOpen, drilldown.kind, tab]);

  // The phone's own back button, which people who have used Android for
  // years reach for before they look at the screen. Android only; the
  // listener is a no-op elsewhere.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', goBack);
    return () => subscription.remove();
  }, [goBack]);

  return (
    <PoiShell
      poi={poi}
      modules={modules}
      me={me}
      activeTab={tab}
      onSelectTab={selectTab}
      alerts={{ messages: messagesUnread, requests: requestsAttention }}
      onBack={tab === 'home' && drilldown.kind === 'list' ? undefined : goBack}
      onOpenPlaces={onOpenPlaces}
      onOpenProfile={() => setProfileOpen(true)}
      onAsk={
        assistantOn && !(tab === 'home' && drilldown.kind === 'assistant')
          ? () => {
              setProfileOpen(false);
              setTab('home');
              setDrilldown({ kind: 'assistant' });
            }
          : undefined
      }
      scrollEndKey={tab === 'home' && drilldown.kind === 'assistant' ? assistantItems.length : undefined}
      scrollKey={`${tab}:${drilldown.kind}:${drilldown.kind === 'project' ? projectKey(drilldown.project) : drilldown.kind === 'announcement' ? drilldown.item.id : ''}`}
    >
      <ProfileScreen
        visible={profileOpen}
        onClose={() => setProfileOpen(false)}
        onSignIn={onSignIn}
        onSignUp={onSignUp}
      />

      {tab === 'home' && drilldown.kind === 'assistant' && (
        <AssistantScreen
          poi={poi}
          items={assistantItems}
          onItems={setAssistantItems}
          remaining={assistantLeft}
          onRemaining={setAssistantLeft}
          onGo={goFromAssistant}
        />
      )}

      {tab === 'home' && drilldown.kind !== 'assistant' && (
        <PoiHomeScreen
          poi={poi}
          modules={modules}
          onSelectTab={selectTab}
        />
      )}

      {tab === 'more' && drilldown.kind === 'notifications' && <NotificationsScreen poi={poi} />}

      {tab === 'more' && drilldown.kind !== 'notifications' && (
        <MoreScreen
          poi={poi}
          modules={modules}
          onSelectTab={selectTab}
          onOpenPlaces={onOpenPlaces}
          onAddPlace={onAddPlace}
          onLeavePlace={onLeavePlace}
          onSignUp={onSignUp}
          onOpenNotifications={() => setDrilldown({ kind: 'notifications' })}
          alerts={{ messages: messagesUnread, requests: requestsAttention }}
        />
      )}

      {tab === 'donations' && (
        <DonateScreen
          key={drilldown.kind === 'project' ? projectKey(drilldown.project) : 'donate'}
          poi={poi}
          project={drilldown.kind === 'project' ? drilldown.project : null}
          onOpenProject={(project) => setDrilldown({ kind: 'project', project })}
          onDone={() => selectTab('home')}
          onSignIn={onSignIn}
        />
      )}

      {tab === 'requests' &&
        (drilldown.kind === 'new-request' ? (
          <NewRequestScreen poi={poi} onCreated={(id) => setDrilldown({ kind: 'request', id })} />
        ) : drilldown.kind === 'request' ? (
          <RequestDetailScreen key={drilldown.id} poi={poi} requestId={drilldown.id} />
        ) : (
          <RequestsScreen
            poi={poi}
            onNew={() => setDrilldown({ kind: 'new-request' })}
            onOpen={(id) => setDrilldown({ kind: 'request', id })}
            onSignIn={onSignIn}
          />
        ))}

      {tab === 'mass_intentions' && <MassIntentionsScreen poi={poi} />}

      {tab === 'daily_readings' && <ReadingsScreen poi={poi} />}

      {tab === 'messages' && (
        <MessagesScreen poi={poi} onSignIn={onSignIn} onRead={() => setMessagesUnread(false)} />
      )}

      {tab === 'events' &&
        (drilldown.kind === 'calendar' ? (
          <CalendarScreen poi={poi} />
        ) : (
          <EventsScreen
            poi={poi}
            onWatchLive={
              hubMenu(poi, modules).livestreamInEvents ? () => setTab('livestreams') : undefined
            }
            onOpenCalendar={() => setDrilldown({ kind: 'calendar' })}
          />
        ))}

      {tab === 'announcements' &&
        (drilldown.kind === 'compose-announcement' ? (
          <ComposeAnnouncementScreen
            poi={poi}
            onBack={() => setDrilldown({ kind: 'list' })}
            onCreated={() => setDrilldown({ kind: 'list' })}
          />
        ) : drilldown.kind === 'announcement' ? (
          <AnnouncementScreen key={drilldown.item.id} poi={poi} item={drilldown.item} />
        ) : (
          <AnnouncementsScreen
            poi={poi}
            canCompose={isStaff}
            onCompose={() => setDrilldown({ kind: 'compose-announcement' })}
            onOpen={(item) => setDrilldown({ kind: 'announcement', item })}
          />
        ))}

      {tab === 'prayer_requests' && <PrayerRequestsScreen poi={poi} onSignIn={onSignIn} />}

      {tab === 'livestreams' && <LivestreamScreen poi={poi} />}

      {tab === 'remembrance' &&
        (drilldown.kind === 'remembered' ? (
          <RememberedPersonScreen key={drilldown.id} poi={poi} id={drilldown.id} onSignIn={onSignIn} />
        ) : (
          <RemembranceScreen poi={poi} onOpen={(id) => setDrilldown({ kind: 'remembered', id })} />
        ))}

      {tab === 'community' &&
        (drilldown.kind === 'community-thread' ? (
          <CommunityThreadScreen
            poi={poi}
            post={drilldown.post}
            onBack={() => setDrilldown({ kind: 'list' })}
            onSignIn={onSignIn}
          />
        ) : (
          <CommunityScreen
            poi={poi}
            onOpenPost={(post) => setDrilldown({ kind: 'community-thread', post })}
            onSignIn={onSignIn}
          />
        ))}
    </PoiShell>
  );
}

function projectKey(project: DonationProject): string {
  return project.campaign.id;
}
