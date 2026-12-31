import { useEffect, useMemo, useRef, useState } from 'react';
import { clearSavedSession, getSavedSession, getSavedSnapshot } from './net/gameSessionStore.js';
import { GENRES, SUBGENRES_BY_GENRE, CENTER_INDEX } from './data/tropeSettings.js';
import { getCompletedLines, getCompletedLineCells } from './utils/bingoLines.js';
import { findNewBingo, getBingoBaseline } from './utils/bingoCelebration.js';
import { TEAM_INFO, getTeamName, getTeamStandings } from './utils/teams.js';
import GameRulesModal from './components/GameRulesModal.jsx';
import { isWakeLockSupported, useWakeLock } from './hooks/useWakeLock.js';
import {
  isSoundMuted,
  setSoundMuted,
  playNewClaimSound,
  playApprovedSound,
  playDeniedSound,
  playBingoSound,
  playGameOverSound,
  playPersonalMarkSound,
} from './utils/sound.js';
import { clearTabAlert, setTabAlert } from './utils/tabAlert.js';
import { blurActiveTextField } from './utils/focus.js';
import { loadTropeDescriptions } from './data/tropeDescriptions.js';
import Landing from './components/Landing.jsx';
import PlayersPanel from './components/PlayersPanel.jsx';
import BingoBoard from './components/BingoBoard.jsx';
import BingoBanner from './components/BingoBanner.jsx';
import FinaleBanner from './components/FinaleBanner.jsx';
import ReactionBar from './components/ReactionBar.jsx';
import ReactionOverlay from './components/ReactionOverlay.jsx';
import { lazyTool, preloadTools } from './components/lazyTool.jsx';
const CustomTropeModal = lazyTool(() => import('./components/CustomTropeModal.jsx'));
const TropeRecommendationModal = lazyTool(() => import('./components/TropeRecommendationModal.jsx'));
import ClaimModal from './components/ClaimModal.jsx';
const ClaimQueueModal = lazyTool(() => import('./components/ClaimQueueModal.jsx'));
const AccessibilityModal = lazyTool(() => import('./components/AccessibilityModal.jsx'));
const ResetModal = lazyTool(() => import('./components/ResetModal.jsx'));
const AcceptedTropesModal = lazyTool(() => import('./components/AcceptedTropesModal.jsx'));
const AllTropesModal = lazyTool(() => import('./components/AllTropesModal.jsx'));
const AllWagersModal = lazyTool(() => import('./components/AllWagersModal.jsx'));
const ActivityFeedModal = lazyTool(() => import('./components/ActivityFeedModal.jsx'));
const GameOverModal = lazyTool(() => import('./components/GameOverModal.jsx'));
const CallInfoModal = lazyTool(() => import('./components/CallInfoModal.jsx'));
import ConfirmModal from './components/ConfirmModal.jsx';
import StartGameModal from './components/StartGameModal.jsx';
import TropeInfoModal from './components/TropeInfoModal.jsx';
const ProposeReplaceModal = lazyTool(() => import('./components/ProposeReplaceModal.jsx'));
const ManageWagersModal = lazyTool(() => import('./components/ManageWagersModal.jsx'));
const JoinChoiceModal = lazyTool(() => import('./components/JoinChoiceModal.jsx'));
const JoinPendingModal = lazyTool(() => import('./components/JoinPendingModal.jsx'));
const JoinRequestModal = lazyTool(() => import('./components/JoinRequestModal.jsx'));
const KickConfirmModal = lazyTool(() => import('./components/KickConfirmModal.jsx'));
const ChangeNameModal = lazyTool(() => import('./components/ChangeNameModal.jsx'));
const HelpModal = lazyTool(() => import('./components/HelpModal.jsx'));
const ReportProblemModal = lazyTool(() => import('./components/ReportProblemModal.jsx'));
const HostCaptchaModal = lazyTool(() => import('./components/HostCaptchaModal.jsx'));
import GuidedTutorial from './components/GuidedTutorial.jsx';
import GameMenu from './components/GameMenu.jsx';
const InviteQrModal = lazyTool(() => import('./components/InviteQrModal.jsx'));
const HostTransferModal = lazyTool(() => import('./components/HostTransferModal.jsx'));
const PlayerManagementModal = lazyTool(() => import('./components/PlayerManagementModal.jsx'));
const BoardRecoveryModal = lazyTool(() => import('./components/BoardRecoveryModal.jsx'));
const ProfileChangeProposalModal = lazyTool(() => import('./components/ProfileChangeProposalModal.jsx'));
const HostPromotionModal = lazyTool(() => import('./components/HostPromotionModal.jsx'));
const SessionLifetimeModal = lazyTool(() => import('./components/SessionLifetimeModal.jsx'));
const HostRecoveryPasswordModal = lazyTool(() => import('./components/HostRecoveryPasswordModal.jsx'));
const MovieIdentityModal = lazyTool(() => import('./components/MovieIdentityModal.jsx'));
const ReplacementPickerModal = lazyTool(() => import('./components/ReplacementPickerModal.jsx'));
const SuperlativeModal = lazyTool(() => import('./components/SuperlativeModal.jsx'));
import BadgeAnnouncement from './components/BadgeAnnouncement.jsx';
import { formatPlayerName } from './utils/playerName.js';
const MarathonStandingsModal = lazyTool(() => import('./components/MarathonStandingsModal.jsx'));
const PlayerStatsModal = lazyTool(() => import('./components/PlayerStatsModal.jsx'));
const PlayerBoardModal = lazyTool(() => import('./components/PlayerBoardModal.jsx'));
const StatsDashboardModal = lazyTool(() => import('./components/StatsDashboardModal.jsx'));
const TropeAdvancedActionsModal = lazyTool(() => import('./components/TropeAdvancedActionsModal.jsx'));
import {
  createBadgeAchievementTracker,
  getBadgeProgress,
  getLatestPlayerAwards,
  getPlayerAwards,
} from './utils/superlatives.js';
import { getGameTheme } from './utils/gameTheme.js';
import { useTransientNotifications } from './hooks/useTransientNotifications.js';
import { GameCatchUpTracker, mergeCatchUp } from './utils/gameCatchUp.js';
import GameCatchUp from './components/GameCatchUp.jsx';
import { useHostAccount } from './hooks/useHostAccount.js';
import { useHostVerification } from './hooks/useHostVerification.js';
import { useSendingTaps } from './hooks/useSendingTaps.js';
import { getSupabaseClient } from './net/supabaseClient.js';
import { sendProblemReport } from './net/problemReport.js';
import { describeDiagnostics, recordDiagnostic } from './utils/diagnostics.js';

const MAX_WAGERS = 5;
const CONNECTION_LOST_GRACE_MS = 4000;
const TUTORIAL_PREFERENCE_KEY = 'bingo-tutorial-enabled';
const KEEP_AWAKE_KEY = 'movie-bingo-keep-awake';
const ACCESSIBILITY_KEY = 'bingo-accessibility';

function prepareGame() {
  import('./net/relay.js').catch(() => {
    console.warn('Could not preload the game engine. Starting a game will report any loading failure.');
  });
}

function initialAccessibility() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(ACCESSIBILITY_KEY) || '{}') || {};
  } catch {
    saved = {};
  }
  return Object.fromEntries(
    ['largeText', 'listView', 'showStateLabels', 'reduceMotion'].map((key) => [key, saved[key] === true]),
  );
}

function initialKeepAwake() {
  try {
    return localStorage.getItem(KEEP_AWAKE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function initialTutorialPreference() {
  try {
    return localStorage.getItem(TUTORIAL_PREFERENCE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function VersionLabel() {
  const buildDate = new Date(import.meta.env.VITE_BUILD_DATE || '');
  if (!Number.isFinite(buildDate.getTime())) return null;
  const dateLabel = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(buildDate);
  const commit = import.meta.env.VITE_BUILD_SHA;
  const details = `Built ${buildDate.toISOString()} (UTC)${commit ? ` | Commit ${commit}` : ''}`;
  return (
    <span className="app-version" title={details}>
      {`Built ${dateLabel}`}
    </span>
  );
}

function formatNameList(names) {
  if (names.length <= 1) return names[0] || '';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

function formatApprovedBy(approvedBy) {
  const names = (approvedBy || []).map((player) => formatPlayerName(player)).filter(Boolean);
  return names.length > 0 ? ` Approved by ${formatNameList(names)}.` : '';
}

function formatDisagreeRationales(counts) {
  const reasons = Object.entries(counts || {}).map(([reason, count]) => `${reason} (${count})`);
  return reasons.length > 0 ? ` Reasons: ${reasons.join(', ')}.` : '';
}

function App() {
  const hostVerification = useHostVerification();
  const account = useHostAccount(hostVerification.verifyHost);
  const clientRef = useRef(null);
  const previousIdentityRef = useRef(null);
  const [screen, setScreen] = useState('landing');
  const [busy, setBusy] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [error, setError] = useState('');
  const [gameState, setGameState] = useState(null);
  const [myId, setMyId] = useState(null);
  const { toast, reactions, showToast, dismissToast, addReaction } = useTransientNotifications();
  const [dismissedClaimId, setDismissedClaimId] = useState(null);
  const [expiredClaimId, setExpiredClaimId] = useState(null);
  const [pendingSubmissions, setPendingSubmissions] = useState(0);
  const [sendingTaps, sendTap] = useSendingTaps();
  const [readyPending, setReadyPending] = useState(false);
  const [catchUp, setCatchUp] = useState(null);
  const catchUpTrackerRef = useRef(null);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [tropesModalOpen, setTropesModalOpen] = useState(false);
  const [allTropesModalOpen, setAllTropesModalOpen] = useState(false);
  const [claimQueueOpen, setClaimQueueOpen] = useState(false);
  const [accessibilityOpen, setAccessibilityOpen] = useState(false);
  const [accessibility, setAccessibility] = useState(initialAccessibility);
  const [allWagersModalOpen, setAllWagersModalOpen] = useState(false);
  const [replaceProposal, setReplaceProposal] = useState(null);
  const [manageWagersOpen, setManageWagersOpen] = useState(false);
  const [advancedGameplay, setAdvancedGameplay] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [savedSession, setSavedSession] = useState(getSavedSession);
  const [savedSessionStatus, setSavedSessionStatus] = useState(() => (savedSession ? 'checking' : 'none'));
  const [joinChoice, setJoinChoice] = useState(null);
  const [joinApprovalPending, setJoinApprovalPending] = useState(false);
  const [kickTarget, setKickTarget] = useState(null);
  const [changeNameModalOpen, setChangeNameModalOpen] = useState(false);
  const [managedPlayer, setManagedPlayer] = useState(null);
  const [profileProposalTarget, setProfileProposalTarget] = useState(null);
  const [hostPromotion, setHostPromotion] = useState(null);
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [reportProblemOpen, setReportProblemOpen] = useState(false);
  const [tutorialEnabled, setTutorialEnabled] = useState(initialTutorialPreference);
  const [tutorialActive, setTutorialActive] = useState(false);
  const [tutorialRun, setTutorialRun] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activityFeedOpen, setActivityFeedOpen] = useState(false);
  const [gameOverModalOpen, setGameOverModalOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [hostTransferOpen, setHostTransferOpen] = useState(false);
  const [sessionLifetimeModalOpen, setSessionLifetimeModalOpen] = useState(false);
  const [hostRecoveryPasswordOpen, setHostRecoveryPasswordOpen] = useState(false);
  const [movieIdentityModalOpen, setMovieIdentityModalOpen] = useState(false);
  const [startGameConfirmOpen, setStartGameConfirmOpen] = useState(false);
  const [endGameConfirmOpen, setEndGameConfirmOpen] = useState(false);
  const [deleteGameConfirmOpen, setDeleteGameConfirmOpen] = useState(false);
  const [inviteQrOpen, setInviteQrOpen] = useState(false);
  const [soundMuted, setSoundMutedState] = useState(() => isSoundMuted());
  const [customTropeModalOpen, setCustomTropeModalOpen] = useState(false);
  const [tropeRecommendationOpen, setTropeRecommendationOpen] = useState(false);
  const [boardSwapConfirmOpen, setBoardSwapConfirmOpen] = useState(false);
  const [tropeInfo, setTropeInfo] = useState(null);
  const [connectionStatus, setConnectionStatus] = useState('connected');
  const [connectionLost, setConnectionLost] = useState(false);
  const [reconnectCancelled, setReconnectCancelled] = useState(false);
  const [browserOffline, setBrowserOffline] = useState(() => !navigator.onLine);
  const [bingoBanner, setBingoBanner] = useState(null);
  const [finaleBanner, setFinaleBanner] = useState(false);
  const [highlightedCells, setHighlightedCells] = useState(new Set());
  const [superlativeInfo, setSuperlativeInfo] = useState(null);
  const [badgeProgressOpen, setBadgeProgressOpen] = useState(false);
  const [badgeAnnouncements, setBadgeAnnouncements] = useState([]);
  const [callInfoPlayer, setCallInfoPlayer] = useState(null);
  const [marathonStandingsOpen, setMarathonStandingsOpen] = useState(false);
  const [playerStatsTargetId, setPlayerStatsTargetId] = useState(null);
  const [boardViewerPlayerId, setBoardViewerPlayerId] = useState(null);
  const [statsDashboardOpen, setStatsDashboardOpen] = useState(false);
  const [tropeAdvancedActions, setTropeAdvancedActions] = useState(null);
  const [missedCall, setMissedCall] = useState(null);
  const loadingRequestRef = useRef(0);
  const pregameWagersRef = useRef(null);
  const pregameWagerRequestRef = useRef(0);
  const prevClaimIdRef = useRef(null);
  const prevJoinRequestIdRef = useRef(null);
  const gameStateRef = useRef(null);
  const myIdRef = useRef(null);
  const bingoBannerTimeoutRef = useRef(null);
  const bingoBannerIdRef = useRef(0);
  const pendingBingoRef = useRef(null);
  const finaleBannerTimeoutRef = useRef(null);
  const [theme, setTheme] = useState('dark');
  const [keepAwake, setKeepAwake] = useState(initialKeepAwake);
  useWakeLock(keepAwake && screen === 'game' && !!gameState && !gameState.gameOver);

  function toggleKeepAwake() {
    setKeepAwake((enabled) => {
      try {
        localStorage.setItem(KEEP_AWAKE_KEY, String(!enabled));
      } catch {
        return !enabled;
      }
      return !enabled;
    });
  }
  const players = useMemo(
    () => (gameState ? Object.values(gameState.players).sort((a, b) => a.seat - b.seat) : []),
    [gameState],
  );
  const playerAwards = useMemo(() => (gameState ? getPlayerAwards(players, gameState) : {}), [players, gameState]);
  const latestPlayerAwards = useMemo(
    () => (gameState ? getLatestPlayerAwards(players, gameState, playerAwards) : {}),
    [players, gameState, playerAwards],
  );

  function dispatchWithPendingStatus(send) {
    setPendingSubmissions((count) => count + 1);
    const finish = () => setPendingSubmissions((count) => Math.max(0, count - 1));
    try {
      Promise.resolve(send()).then(finish, finish);
    } catch {
      finish();
    }
  }

  async function handleSetReady(ready) {
    setReadyPending(true);
    try {
      await clientRef.current.setReady(ready);
    } catch (err) {
      showToast(err.message || 'Could not update readiness. Please retry.');
    } finally {
      setReadyPending(false);
    }
  }

  useEffect(() => {
    document.body.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    document.body.classList.toggle('large-text', accessibility.largeText);
    document.body.classList.toggle('reduce-motion', accessibility.reduceMotion);
    try {
      localStorage.setItem(ACCESSIBILITY_KEY, JSON.stringify(accessibility));
    } catch {
      return;
    }
    return () => {
      document.body.classList.remove('large-text', 'reduce-motion');
    };
  }, [accessibility]);

  useEffect(() => {
    const gameTheme = gameState
      ? getGameTheme(
          gameState.movie?.themeGenres || gameState.genres,
          gameState.movie?.themeSubgenreSelections || gameState.subgenreSelections,
          theme,
        )
      : null;
    if (gameTheme) {
      document.body.style.setProperty('--theme-accent', gameTheme.accent);
      document.body.style.setProperty('--theme-accent-hover', gameTheme.accentHover);
    } else {
      document.body.style.removeProperty('--theme-accent');
      document.body.style.removeProperty('--theme-accent-hover');
    }
  }, [gameState?.genres, gameState?.subgenreSelections, gameState?.movie, theme]);

  useEffect(() => {
    return () => clientRef.current?.destroy();
  }, []);

  useEffect(() => {
    const previous = previousIdentityRef.current;
    previousIdentityRef.current = account.identity?.id || null;
    if (previous && previous !== previousIdentityRef.current && screen === 'game') {
      clientRef.current?.destroy();
      clientRef.current = null;
      clearSavedSession();
      setSavedSession(null);
      setScreen('landing');
      setGameState(null);
      setMyId(null);
      setError('Your sign-in changed. Sign in again or rejoin the game.');
    }
  }, [account.identity?.id, screen]);

  useEffect(() => {
    return () => clearTimeout(finaleBannerTimeoutRef.current);
  }, []);

  useEffect(() => {
    function handleOffline() {
      catchUpTrackerRef.current?.setConnected(false);
      setBrowserOffline(true);
    }
    function handleOnline() {
      setBrowserOffline(false);
    }
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Don't let a leftover confirmation reappear after a start, reset or game change.
  useEffect(() => {
    setStartGameConfirmOpen(false);
  }, [gameState?.code, gameState?.started]);

  useEffect(() => {
    let current = true;
    // Only the home screen offers Rejoin. Checking mid-game can read a just-resumed game as
    // still ended and discard the saved session.
    if (account.loading || screen !== 'landing') return;
    if (!savedSession) {
      setSavedSessionStatus('none');
      return () => {
        current = false;
      };
    }
    if (browserOffline) {
      setSavedSessionStatus('unavailable');
      return () => {
        current = false;
      };
    }
    setSavedSessionStatus('checking');
    import('./net/relay.js')
      .then(({ GameClient }) => (current ? GameClient.isSavedSessionActive(savedSession, account.client) : false))
      .then((active) => {
        if (!current) return;
        if (active) {
          setSavedSessionStatus('active');
        } else {
          clearSavedSession();
          setSavedSession(null);
          setSavedSessionStatus('none');
        }
      })
      .catch(() => {
        if (current) setSavedSessionStatus('unavailable');
      });
    return () => {
      current = false;
    };
  }, [savedSession, browserOffline, account.loading, account.client, account.identity?.id, screen]);

  // Only surface a drop that persists -- a transient websocket blip usually
  // heals within a second or two and isn't worth alarming the table over.
  useEffect(() => {
    const lost = connectionStatus === 'disconnected' || browserOffline;
    if (!lost) {
      setConnectionLost(false);
      return undefined;
    }
    const timer = setTimeout(() => {
      setConnectionLost(true);
      recordDiagnostic('Connection-lost banner shown');
    }, CONNECTION_LOST_GRACE_MS);
    return () => clearTimeout(timer);
  }, [connectionStatus, browserOffline]);

  function celebrateBingo(message) {
    bingoBannerIdRef.current += 1;
    setBingoBanner({ id: bingoBannerIdRef.current, message });
    playBingoSound();
    clearTimeout(bingoBannerTimeoutRef.current);
    bingoBannerTimeoutRef.current = setTimeout(() => setBingoBanner(null), 4000);
  }

  useEffect(() => {
    const showMissedBingo = () => {
      if (document.visibilityState === 'hidden' || !pendingBingoRef.current) return;
      celebrateBingo(pendingBingoRef.current.message);
      pendingBingoRef.current = null;
    };
    document.addEventListener('visibilitychange', showMissedBingo);
    return () => document.removeEventListener('visibilitychange', showMissedBingo);
  }, []);

  useEffect(() => {
    recordDiagnostic('App opened');
    const onVisibilityChange = () =>
      recordDiagnostic(document.visibilityState === 'hidden' ? 'App hidden' : 'App visible');
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  useEffect(() => {
    if (error) recordDiagnostic(`Error: ${error}`);
  }, [error]);

  useEffect(() => {
    setTutorialActive(tutorialEnabled && screen === 'game' && !gameState?.gameOver);
  }, [screen, gameState?.started, gameState?.gameOver, tutorialEnabled]);

  function saveTutorialPreference(enabled) {
    setTutorialEnabled(enabled);
    try {
      localStorage.setItem(TUTORIAL_PREFERENCE_KEY, String(enabled));
    } catch {
      return;
    }
  }

  function pauseTutorial() {
    setTutorialActive(false);
    document.querySelector('[data-tutorial="menu"]')?.focus({ preventScroll: true });
  }

  function startTutorial() {
    saveTutorialPreference(true);
    setTutorialRun((run) => run + 1);
    setTutorialActive(true);
    setFocusMode(false);
  }

  // Highlights every completed line on the local board.
  useEffect(() => {
    if (!gameState || !myId) return;
    const me = gameState.players[myId];
    if (!me) return;
    setHighlightedCells(getCompletedLineCells(me.marked, gameState.winPatterns));
  }, [gameState, myId]);

  useEffect(() => {
    const pending = gameState?.pendingClaim;
    if (!pending || !Number.isFinite(pending.expiresAt)) return;
    const remaining = pending.expiresAt - Date.now();
    if (remaining <= 0) {
      setExpiredClaimId(pending.claimId);
      return;
    }
    const timer = setTimeout(() => setExpiredClaimId(pending.claimId), remaining);
    return () => clearTimeout(timer);
  }, [gameState?.pendingClaim?.claimId, gameState?.pendingClaim?.expiresAt]);

  useEffect(() => {
    const pending = gameState?.pendingClaim || null;
    const claimId = pending?.claimId || null;
    const needsMyVote =
      !!pending &&
      pending.claimId !== expiredClaimId &&
      pending.byId !== myId &&
      !Object.prototype.hasOwnProperty.call(pending.votes, myId);
    if (claimId && claimId !== prevClaimIdRef.current && needsMyVote) {
      playNewClaimSound();
    }
    prevClaimIdRef.current = claimId;
  }, [gameState?.pendingClaim?.claimId, myId, expiredClaimId]);

  // Same alert for the host, who is the one deciding on a mid-game join.
  useEffect(() => {
    const state = gameState;
    const amHost = !!state && state.seatOrder.find((id) => state.players[id]?.connected) === myId;
    const requesterId = amHost ? state?.pendingJoinRequest?.id || null : null;
    if (requesterId && requesterId !== prevJoinRequestIdRef.current) {
      playNewClaimSound();
    }
    prevJoinRequestIdRef.current = requesterId;
  }, [gameState, myId]);

  // Keeps flashing the tab title for as long as the answer is outstanding.
  useEffect(() => {
    const state = gameState;
    const pending = state?.pendingClaim || null;
    const needsMyVote =
      !!pending &&
      pending.claimId !== expiredClaimId &&
      pending.byId !== myId &&
      !Object.prototype.hasOwnProperty.call(pending.votes, myId);
    const amHost = !!state && state.seatOrder.find((id) => state.players[id]?.connected) === myId;
    const needsMyApproval = amHost && !!state?.pendingJoinRequest;
    if (needsMyVote || needsMyApproval) setTabAlert('🔔 Your answer is needed!');
    else clearTabAlert();
    return clearTabAlert;
  }, [gameState, myId, expiredClaimId]);

  // Fetch the explanations in the background once a game exists, so tapping a
  // space doesn't wait on a network round trip.
  useEffect(() => {
    if (gameState) loadTropeDescriptions().catch(() => {});
  }, [!gameState]);

  // Download the menu windows once the game has settled, so each opens without a loading step.
  useEffect(() => {
    if (!gameState || navigator.connection?.saveData) return;
    const timer = setTimeout(preloadTools, 2000);
    return () => clearTimeout(timer);
  }, [!gameState]);

  function toggleSoundMuted() {
    const next = !soundMuted;
    setSoundMuted(next);
    setSoundMutedState(next);
  }

  function handleSendReaction(emoji) {
    clientRef.current.sendReaction(emoji);
  }

  function handleSubmitCustomTrope(text, sceneContext, replaceText, poolOnly = false) {
    dispatchWithPendingStatus(() =>
      poolOnly || !gameState.started
        ? clientRef.current.proposeCustomTrope(text, sceneContext, replaceText, true)
        : clientRef.current.proposeCustomTrope(text, sceneContext, replaceText),
    );
    setCustomTropeModalOpen(false);
  }

  async function handleRecommendTropes(text, email, submissionId, part) {
    if (!clientRef.current) throw new Error('Join a game before sending recommendations.');
    await clientRef.current.recommendPermanentTropes(text, email, submissionId, part);
  }

  async function handleReportProblem(text, email, details) {
    const seat = gameState ? { code: gameState.code, myId } : savedSession;
    await sendProblemReport({
      text,
      details,
      ...(email && { email }),
      ...(seat?.code && seat.myId && { code: seat.code, playerId: seat.myId }),
    });
  }

  function renderReportProblemModal() {
    return (
      reportProblemOpen && (
        <ReportProblemModal
          details={() => describeDiagnostics({ connectionStatus, gameState, myId })}
          onSubmit={handleReportProblem}
          onClose={() => setReportProblemOpen(false)}
        />
      )
    );
  }

  async function handleCopyInviteLink() {
    const url = inviteUrl;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Invite link copied to clipboard!');
    } catch {
      showToast('Could not copy — please copy it manually.');
    }
  }

  function handleShowInviteQr() {
    setInviteQrOpen(true);
  }

  function handleEndGame() {
    clientRef.current.declareGameOver();
  }

  function handleResumeGame() {
    clientRef.current.resumeGame();
  }

  function handleUpdateSessionLifetime(extended, hours) {
    clientRef.current.updateSessionLifetime(extended, hours);
    setSessionLifetimeModalOpen(false);
  }

  function handleUpdateMovie(movie) {
    clientRef.current.updateMovie(movie);
    setMovieIdentityModalOpen(false);
  }

  function handleChooseReplacement(text) {
    clientRef.current.chooseReplacement(text);
  }

  function handleCycleReplacement() {
    clientRef.current.cycleReplacement();
  }

  function handleCancelReplacement() {
    clientRef.current.cancelReplacement();
  }

  function handleConfirmEndGame() {
    setEndGameConfirmOpen(false);
    handleEndGame();
  }

  function handleDismissFinaleBanner() {
    clearTimeout(finaleBannerTimeoutRef.current);
    setFinaleBanner(false);
  }

  function handleConfirmLeave() {
    setLeaveConfirmOpen(false);
    const remainingPlayers = Object.values(gameState?.players || {}).filter(
      (player) => player.id !== myId && player.connected,
    );
    if (isHost && remainingPlayers.length > 0) {
      setHostTransferOpen(true);
    } else {
      handleLeaveGame();
    }
  }

  async function handleAssignHostAndLeave(targetId) {
    await clientRef.current?.addHost(targetId);
    setHostTransferOpen(false);
    handleLeaveGame();
  }

  function handleResignHost() {
    clientRef.current?.resignHost();
  }

  function handleLeaveWithoutHostAssignment() {
    setHostTransferOpen(false);
    handleLeaveGame();
  }

  async function makeClient(requestId, previousSnapshot = null) {
    const [{ GameClient }, supabase] = await Promise.all([
      import('./net/relay.js'),
      account.client || getSupabaseClient().catch(() => undefined),
    ]);
    if (loadingRequestRef.current !== requestId) throw new Error('Game request cancelled.');
    const catchUpTracker = new GameCatchUpTracker(previousSnapshot?.state, previousSnapshot?.playerId);
    catchUpTrackerRef.current = catchUpTracker;
    setCatchUp(null);
    setBoardViewerPlayerId(null);
    const badgeTracker = createBadgeAchievementTracker();
    setBadgeAnnouncements([]);
    let previousBingo = previousSnapshot?.state ? getBingoBaseline(previousSnapshot.state) : null;
    pendingBingoRef.current = null;
    const client = new GameClient({
      supabase,
      onState: (state, id) => {
        const summary = catchUpTracker.update(state, id);
        if (summary) setCatchUp((previous) => mergeCatchUp(previous, summary));
        let visibleState = state;
        const pendingWagers = pregameWagersRef.current;
        if (pendingWagers?.code === state.code && pendingWagers.playerId === id && !state.started) {
          const authoritative = state.players[id]?.wagered || [];
          const board = state.players[id]?.board;
          if (!board || board.some((text, index) => text !== pendingWagers.board[index])) {
            pregameWagersRef.current = null;
            pregameWagerRequestRef.current += 1;
          } else if (
            authoritative.length === pendingWagers.indices.length &&
            authoritative.every((index, position) => index === pendingWagers.indices[position])
          ) {
            pregameWagersRef.current = null;
          } else {
            visibleState = {
              ...state,
              players: {
                ...state.players,
                [id]: { ...state.players[id], wagered: [...pendingWagers.indices] },
              },
            };
          }
        }
        const previousBadgeWatch = badgeTracker.watchVersion;
        const achievements = badgeTracker.update(state);
        if (badgeTracker.watchVersion !== previousBadgeWatch) setBadgeAnnouncements([]);
        if (achievements.length) setBadgeAnnouncements((queue) => [...queue, achievements].slice(-12));
        const nextBingo = getBingoBaseline(visibleState);
        const completion = findNewBingo(previousBingo, nextBingo, visibleState, id);
        previousBingo = nextBingo;
        const pending = pendingBingoRef.current;
        if (pending && !(nextBingo.counts[pending.playerId] >= pending.count)) pendingBingoRef.current = null;
        if (completion) {
          const team = visibleState.teams?.mode === 'shared' && TEAM_INFO[completion.player.team];
          const name = team
            ? ` for ${getTeamName(visibleState.teamNames, completion.player.team)}`
            : completion.playerId === id
              ? ''
              : ` for ${formatPlayerName(completion.player)}`;
          const celebration = {
            playerId: completion.playerId,
            count: completion.count,
            message: `🎉 BINGO${name}!${completion.count > 1 ? ` (${completion.count} lines!)` : ''}`,
          };
          // A locked or backgrounded phone would let the banner expire unseen.
          if (document.visibilityState === 'hidden') pendingBingoRef.current = celebration;
          else celebrateBingo(celebration.message);
        }
        setGameState({ ...visibleState });
        setMyId(id);
        setMissedCall((previous) =>
          previous && visibleState.started && !visibleState.gameOver && visibleState.calls?.[id] === previous.text
            ? previous
            : null,
        );
        gameStateRef.current = visibleState;
        myIdRef.current = id;
      },
      onEvent: (evt) => {
        if (evt.type === 'claimResolved') {
          const undo = evt.kind === 'unmark';
          const replace = evt.kind === 'replace';
          const wagerChange = evt.kind === 'wagerChange';
          const reroll = evt.kind === 'reroll';
          const rules = evt.kind === 'rules';
          const mark = evt.kind === 'mark' && !evt.poolOnly;
          const state = gameStateRef.current;
          const me = state && myIdRef.current ? state.players[myIdRef.current] : null;
          const affectsMe = mark && !!me && (evt.byId === myIdRef.current || me.board.includes(evt.text));
          const missed = evt.approved && mark && evt.missedCalls?.find((call) => call.playerId === myIdRef.current);
          if (missed) setMissedCall({ text: missed.text, acceptedText: evt.text });
          if (evt.approved) {
            const approvedByText = formatApprovedBy(evt.approvedBy);
            if (mark && affectsMe) {
              playPersonalMarkSound();
            } else {
              playApprovedSound();
            }
            if (replace) {
              showToast(
                evt.replacementText
                  ? `✅ "${evt.text}" was replaced with "${evt.replacementText}", which starts unmarked.${approvedByText}${evt.wagerFreed ? ' Your wager on the old trope was freed.' : ''}`
                  : evt.wagerFreed
                    ? `✅ "${evt.text}" was approved for replacement.${approvedByText} Your wager will be freed when the proposer confirms a new trope.`
                    : `✅ "${evt.text}" was approved for replacement.${approvedByText}`,
              );
              if (evt.wagerFreed && state?.started) setManageWagersOpen(true);
            } else if (wagerChange) {
              showToast(`✅ Wager changes approved!${approvedByText}`);
            } else if (rules) {
              showToast(`✅ The rules changed. ${evt.text}.${approvedByText}`);
              if (evt.wagerFreed && state?.started) setManageWagersOpen(true);
            } else if (reroll) {
              showToast(
                evt.byId === myIdRef.current
                  ? `🔀 Approved — here is your fresh board!${approvedByText}`
                  : `🔀 A player was dealt a fresh board.${approvedByText}`,
              );
              if (evt.wagerFreed && state?.started) setManageWagersOpen(true);
            } else if (evt.kind === 'mark' && evt.custom) {
              showToast(
                evt.poolOnly
                  ? `📝 Custom trope "${evt.text}" was added to the pool unmarked.${approvedByText}`
                  : `📝 Custom trope "${evt.text}" was approved and added!${approvedByText}`,
              );
            } else {
              showToast(
                undo
                  ? `✅ "${evt.text}" was unmarked.${approvedByText}`
                  : `✅ "${evt.text}" was confirmed and marked!${approvedByText}`,
              );
            }
          } else {
            playDeniedSound();
            showToast(
              wagerChange
                ? '❌ The proposed wager changes did not reach majority agreement.'
                : reroll
                  ? '❌ The request for a fresh board did not reach majority agreement.'
                  : rules
                    ? '❌ The rule change did not reach majority agreement.'
                    : evt.replacementText
                      ? `❌ Replacing "${evt.text}" with "${evt.replacementText}" did not reach majority agreement.${formatDisagreeRationales(evt.disagreeRationaleCounts)}`
                      : `❌ "${evt.text}" did not reach majority agreement.${formatDisagreeRationales(evt.disagreeRationaleCounts)}`,
            );
          }
        } else if (evt.type === 'proposalRejected') {
          showToast(evt.message);
        } else if (evt.type === 'stateConflict') {
          showToast('A newer game update was saved first. Your change was not saved; please retry.');
        } else if (evt.type === 'relayError') {
          recordDiagnostic(`Server error: ${evt.message || 'update rejected'}`);
          showToast(evt.message || 'The secure game relay rejected an update.');
        } else if (evt.type === 'reaction') {
          const state = gameStateRef.current;
          const from = state?.players?.[evt.from];
          const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const entry = {
            id,
            emoji: evt.emoji,
            name: from ? formatPlayerName(from) : 'Someone',
            offset: 10 + Math.random() * 80,
          };
          addReaction(entry);
        } else if (evt.type === 'claimCancelled') {
          showToast(`"${evt.text}" claim was cancelled.`);
        } else if (evt.type === 'promotedToHost') {
          showToast('The host disconnected — you are now the host.');
        } else if (evt.type === 'hostAdded') {
          setHostPromotion({ byName: evt.byName, byAvatar: evt.byAvatar });
        } else if (evt.type === 'gameReset') {
          catchUpTracker.reset();
          pendingBingoRef.current = null;
          setCatchUp(null);
          setMissedCall(null);
          showToast('The host reset the game — new boards have been dealt.');
          setGameOverModalOpen(false);
          setAdvancedGameplay(false);
        } else if (evt.type === 'gameRestored') {
          showToast('Nobody else was still connected — your game was restored from where you left off.');
        } else if (evt.type === 'gameOver') {
          setSavedSession(null);
          playGameOverSound();
          setFinaleBanner(true);
          clearTimeout(finaleBannerTimeoutRef.current);
          finaleBannerTimeoutRef.current = setTimeout(() => setFinaleBanner(false), 5000);
          showToast('🏁 The game has ended — check out the recap!');
          setGameOverModalOpen(true);
        } else if (evt.type === 'gameResumed') {
          setSavedSession(getSavedSession());
          setFinaleBanner(false);
          clearTimeout(finaleBannerTimeoutRef.current);
          showToast('▶️ The game was resumed — after-credits tropes are back in play.');
          setGameOverModalOpen(false);
        } else if (evt.type === 'sessionLifetimeUpdated') {
          showToast(`Session countdown restarted for ${evt.hours} hours.`);
        } else if (evt.type === 'sessionExpired') {
          setScreen('landing');
          setGameState(null);
          setMyId(null);
          setSavedSession(null);
          setError('This game session expired while everyone was away.');
          setConnectionStatus('connected');
        } else if (evt.type === 'replacementResolved' && evt.wagerFreed && gameStateRef.current?.started) {
          setManageWagersOpen(true);
        } else if (evt.type === 'connectionStatus') {
          const summary = catchUpTracker.setConnected(evt.status === 'connected' && navigator.onLine);
          if (summary) setCatchUp((previous) => mergeCatchUp(previous, summary));
          setConnectionStatus(evt.status);
          recordDiagnostic(evt.status === 'connected' ? 'Connected' : 'Disconnected');
          if (evt.status === 'connected') setReconnectCancelled(false);
        } else if (evt.type === 'reconnectCancelled') {
          setReconnectCancelled(true);
        } else if (evt.type === 'reconnectStarted') {
          setReconnectCancelled(false);
        } else if (evt.type === 'codeChanged') {
          showToast('A player was removed — the game code was rotated for security.');
        } else if (evt.type === 'joinApproved') {
          setJoinApprovalPending(false);
          blurActiveTextField();
          setScreen('game');
        } else if (evt.type === 'joinDenied') {
          clientRef.current = null;
          setJoinApprovalPending(false);
          setError(evt.reason || 'The host declined your request to join.');
          setConnectionStatus('connected');
        } else if (evt.type === 'kicked') {
          clientRef.current = null;
          setJoinApprovalPending(false);
          setDeleteGameConfirmOpen(false);
          setScreen('landing');
          setGameState(null);
          setMyId(null);
          setSavedSession(null);
          setError(evt.reason || 'You were removed from the game by the host.');
          setConnectionStatus('connected');
        }
      },
    });
    clientRef.current = client;
    return client;
  }

  function discardClient() {
    clientRef.current?.destroy();
    clientRef.current = null;
    setConnectionStatus('connected');
  }

  async function handleHost(
    name,
    genres,
    subgenreSelections,
    freeSpace,
    generalPercents,
    totalTropes,
    customTropes,
    genrePercents,
    subgenrePercents,
    movie,
    hostRecoveryPassword,
    rules,
  ) {
    blurActiveTextField();
    const requestId = ++loadingRequestRef.current;
    setError('');
    setAdvancedGameplay(false);
    setLoadingMessage('Checking host verification...');
    setBusy(true);
    try {
      await hostVerification.verifyHost();
      if (loadingRequestRef.current !== requestId) return;
      setLoadingMessage('Creating game...');
      const client = await makeClient(requestId);
      await client.hostGame(
        name,
        genres,
        subgenreSelections,
        freeSpace,
        generalPercents,
        totalTropes,
        customTropes,
        genrePercents,
        subgenrePercents,
        movie,
        hostRecoveryPassword,
        rules,
      );
      if (loadingRequestRef.current !== requestId) return;
      blurActiveTextField();
      setScreen('game');
    } catch (err) {
      if (loadingRequestRef.current !== requestId) return;
      discardClient();
      setSavedSession(getSavedSession());
      setError(err.message || 'Could not host a game.');
    } finally {
      if (loadingRequestRef.current === requestId) {
        setBusy(false);
        setLoadingMessage('');
      }
    }
  }

  // If the server asks a new player to verify, show the CAPTCHA and retry the join once.
  async function joinWithVerification(requestId, join) {
    try {
      return await join();
    } catch (error) {
      if (error.status !== 428 || loadingRequestRef.current !== requestId) throw error;
      discardClient();
      await hostVerification.verifyHost(undefined, { purpose: 'join' });
      if (loadingRequestRef.current !== requestId) throw error;
      return join();
    }
  }

  async function handleJoin(name, code, hostRecoveryPassword) {
    setError('');
    setAdvancedGameplay(false);
    if (code.length !== 4) {
      setError('Enter the 4-character game code.');
      return;
    }

    blurActiveTextField();
    const requestId = ++loadingRequestRef.current;
    setLoadingMessage('Joining game...');
    setBusy(true);
    try {
      const result = await joinWithVerification(requestId, async () => {
        const client = await makeClient(requestId);
        return client.joinGame(code, name, hostRecoveryPassword);
      });
      if (loadingRequestRef.current !== requestId) return;
      if (result.needsChoice) {
        setJoinChoice({ name: result.name, options: result.options, allowNew: result.allowNew });
      } else if (result.needsApproval) {
        setJoinApprovalPending(true);
      } else {
        blurActiveTextField();
        setScreen('game');
      }
    } catch (err) {
      if (loadingRequestRef.current !== requestId) return;
      discardClient();
      setError(err.message || 'Could not join that game.');
    } finally {
      if (loadingRequestRef.current === requestId) {
        setBusy(false);
        setLoadingMessage('');
      }
    }
  }

  async function handleResumeHostedGame(code) {
    const requestId = ++loadingRequestRef.current;
    setError('');
    setLoadingMessage('Restoring your hosted game...');
    setBusy(true);
    try {
      const client = await makeClient(requestId);
      await client.resumeHostedGame(code);
      if (loadingRequestRef.current !== requestId) return;
      setScreen('game');
    } catch (failure) {
      if (loadingRequestRef.current !== requestId) return;
      discardClient();
      setError(failure.message || 'Could not resume your hosted game.');
    } finally {
      if (loadingRequestRef.current === requestId) {
        setBusy(false);
        setLoadingMessage('');
      }
    }
  }

  async function handleSetHostRecoveryPassword(password) {
    try {
      await clientRef.current.setHostRecoveryPassword(password);
      setHostRecoveryPasswordOpen(false);
      showToast('Host recovery password saved. Keep it somewhere safe.');
    } catch (err) {
      showToast(err.message || 'Could not save the host recovery password.');
    }
  }

  async function handleClaimSeat(seatId) {
    setError('');
    setBusy(true);
    try {
      await clientRef.current.claimDisconnectedSeat(seatId, joinChoice.name);
      setJoinChoice(null);
      blurActiveTextField();
      setScreen('game');
    } catch (err) {
      setError(err.message || 'Could not reconnect as that player.');
      setJoinChoice(null);
      discardClient();
    } finally {
      setBusy(false);
    }
  }

  async function handleJoinAsNew() {
    setError('');
    setBusy(true);
    try {
      const result = await clientRef.current.confirmNewJoin(joinChoice.name);
      setJoinChoice(null);
      if (result.needsApproval) {
        setJoinApprovalPending(true);
      } else {
        blurActiveTextField();
        setScreen('game');
      }
    } catch (err) {
      setError(err.message || 'Could not join that game.');
      setJoinChoice(null);
      discardClient();
    } finally {
      setBusy(false);
    }
  }

  function handleCancelJoinChoice() {
    clientRef.current?.destroy();
    clientRef.current = null;
    setJoinChoice(null);
    setConnectionStatus('connected');
  }

  function handleCancelJoinApproval() {
    clientRef.current?.destroy();
    clientRef.current = null;
    setJoinApprovalPending(false);
    setConnectionStatus('connected');
  }

  async function handleRejoin() {
    const requestId = ++loadingRequestRef.current;
    setError('');
    setLoadingMessage('Reconnecting to game...');
    setBusy(true);
    try {
      const saved = getSavedSession();
      const previousSnapshot = saved ? getSavedSnapshot(saved.code) : null;
      await joinWithVerification(requestId, async () => {
        const client = await makeClient(
          requestId,
          previousSnapshot ? { state: previousSnapshot.state, playerId: saved.myId } : null,
        );
        await client.rejoinGame();
      });
      if (loadingRequestRef.current !== requestId) return;
      blurActiveTextField();
      setScreen('game');
    } catch (err) {
      if (loadingRequestRef.current !== requestId) return;
      discardClient();
      setError(err.message || 'Could not reconnect to that game.');
      setSavedSession(getSavedSession());
    } finally {
      if (loadingRequestRef.current === requestId) {
        setBusy(false);
        setLoadingMessage('');
      }
    }
  }

  function handleCancelLoading() {
    loadingRequestRef.current++;
    hostVerification.cancel();
    discardClient();
    setBusy(false);
    setLoadingMessage('');
  }

  function handleCellClick(index) {
    if (!gameState) return;
    if (gameState.freeSpace && index === CENTER_INDEX) return;
    const me = gameState.players[myId];
    recordTropeView(me.board[index]);

    if (!gameState.started) {
      const wagered = me.wagered.includes(index);
      const accepted = gameState.acceptedTropes.includes(me.board[index]);
      setTropeInfo({
        text: me.board[index],
        marked: false,
        title: wagered ? 'Remove this wager?' : 'Wager this trope?',
        confirmLabel: wagered ? '🎯 Remove wager' : '🎯 Wager this trope',
        onConfirm: () => handleTogglePregameWager(index),
        showWagerInfo: true,
        onProposeSwap: accepted ? undefined : () => handleProposeSwapFromInfo(me.board[index]),
      });
      return;
    }

    setTropeInfo({
      text: me.board[index],
      marked: me.marked.includes(index),
      onConfirm: (sceneContext) => handleConfirmTropeClaim(index, sceneContext),
      onAdvancedActions: gameState.acceptedTropes.includes(me.board[index])
        ? undefined
        : () => setTropeAdvancedActions({ text: me.board[index] }),
    });
  }

  function recordTropeView(text) {
    clientRef.current?.recordTropeView(text);
  }

  function handleTogglePregameWager(index) {
    setTropeInfo(null);
    if (!gameState || gameState.started) return;
    const me = gameState.players[myId];
    const pending = pregameWagersRef.current;
    const current = pending?.code === gameState.code && pending.playerId === myId ? pending.indices : me.wagered;
    const pos = current.indexOf(index);
    const next = current.slice();
    if (pos !== -1) {
      next.splice(pos, 1);
    } else {
      if (next.length >= MAX_WAGERS) {
        showToast(`You can only wager ${MAX_WAGERS} spaces.`);
        return;
      }
      next.push(index);
    }
    pregameWagersRef.current = { code: gameState.code, playerId: myId, indices: next, board: [...me.board] };
    const optimistic = {
      ...gameState,
      players: { ...gameState.players, [myId]: { ...me, wagered: next } },
    };
    gameStateRef.current = optimistic;
    setGameState(optimistic);
    const requestId = ++pregameWagerRequestRef.current;
    const reconcile = (result) => {
      if (requestId !== pregameWagerRequestRef.current) return;
      pregameWagersRef.current = null;
      const authoritative = result?.state || clientRef.current?.state;
      if (authoritative) {
        gameStateRef.current = authoritative;
        setGameState({ ...authoritative });
      }
    };
    try {
      Promise.resolve(clientRef.current.setWager(next, me.board)).then(reconcile, () => reconcile(null));
    } catch {
      reconcile(null);
    }
  }

  function handleConfirmTropeClaim(index, sceneContext) {
    setTropeInfo(null);
    if (index == null) return;
    const tap = { kind: 'claim', code: gameState.code, text: gameState.players[myId].board[index] };
    dispatchWithPendingStatus(() => sendTap(tap, () => clientRef.current.claim(index, sceneContext)));
  }

  function handleAcceptedTropeInfo(text) {
    recordTropeView(text);
    setTropeInfo({
      text,
      marked: true,
      title: 'Challenge this trope?',
      actionHint: 'This asks the group to vote on undoing this accepted trope.',
      confirmLabel: '👍 Challenge it',
      onConfirm: (sceneContext) => handleChallenge(text, sceneContext),
    });
  }

  function acceptedSceneContexts(text) {
    const proposal = [...(gameState?.claimHistory || [])]
      .reverse()
      .find((entry) => entry.text === text && entry.approved);
    return (Array.isArray(proposal?.sceneContexts) ? proposal.sceneContexts : [])
      .filter((context) => context && typeof context === 'object')
      .map((context) => ({
        playerId: typeof context.playerId === 'string' ? context.playerId : '',
        playerName: gameState.players[context.playerId]?.name || 'A player',
        timestamp: typeof context.timestamp === 'string' ? context.timestamp : '',
        note: typeof context.note === 'string' ? context.note : '',
      }));
  }

  function handlePoolTropeInfo(text, accepted) {
    recordTropeView(text);
    setTropeInfo({
      text,
      marked: accepted,
      title: accepted ? 'Accepted trope' : 'Propose this trope?',
      actionHint: accepted
        ? 'The group already accepted this trope. You can still challenge it.'
        : "This asks the group to vote on marking it as having happened, even if it's not on your board.",
      confirmLabel: accepted ? '👍 Challenge it' : '👍 Propose it happened',
      onConfirm: (sceneContext) =>
        accepted ? handleChallenge(text, sceneContext) : handleProposeAccept(text, sceneContext),
      onProposeSwap: accepted ? undefined : () => handleProposeSwapFromInfo(text),
    });
  }

  function handleReadOnlyTropeInfo(text, accepted = false) {
    recordTropeView(text);
    setTropeInfo({
      text,
      marked: accepted,
      title: accepted ? 'Accepted wagered trope' : 'Wagered trope',
      actionHint: accepted
        ? 'This wager has already been accepted by the group.'
        : 'This is one of the wagered tropes in this game.',
      onConfirm: null,
      onProposeSwap: accepted ? undefined : () => handleProposeSwapFromInfo(text),
    });
  }

  function handleManagedWagerInfo({ text, marked, title, actionHint, confirmLabel, onConfirm }) {
    recordTropeView(text);
    setTropeInfo({
      text,
      marked,
      title,
      actionHint,
      confirmLabel,
      onConfirm: () => {
        setTropeInfo(null);
        onConfirm();
      },
      onProposeSwap: marked ? undefined : () => handleProposeSwapFromInfo(text),
    });
  }

  function handleCloseTropeInfo() {
    setTropeInfo(null);
  }

  function handleResetGame() {
    setResetModalOpen(true);
  }

  function handleConfirmReset(
    genres,
    subgenreSelections,
    freeSpace,
    generalPercents,
    totalTropes,
    customTropes,
    genrePercents,
    subgenrePercents,
    movie,
    rules,
  ) {
    setResetModalOpen(false);
    clientRef.current.resetGame(
      genres,
      subgenreSelections,
      freeSpace,
      generalPercents,
      totalTropes,
      customTropes,
      genrePercents,
      subgenrePercents,
      movie,
      rules,
    );
  }

  function handleUpdateRules(rules) {
    setRulesModalOpen(false);
    clientRef.current.updateRules(rules);
  }

  function handleChallenge(text, sceneContext) {
    dispatchWithPendingStatus(() => clientRef.current.challengeTrope(text, sceneContext));
    setTropeInfo(null);
  }

  function handleRequestReplace(text) {
    if (!gameState || !text) return;
    setReplaceProposal({ text });
  }

  function handleConfirmReplace(genre, subgenre) {
    dispatchWithPendingStatus(() => clientRef.current.proposeReplace(replaceProposal.text, genre, subgenre));
    setReplaceProposal(null);
    setTropeInfo(null);
  }

  function handleCancelReplace() {
    setReplaceProposal(null);
  }

  function handleProposeAccept(text, sceneContext) {
    if (!gameState) return;
    dispatchWithPendingStatus(() => clientRef.current.proposeAccept(text, sceneContext));
    setTropeInfo(null);
  }

  function handleProposeSwapFromInfo(text) {
    setTropeInfo(null);
    handleRequestReplace(text);
  }

  function handleToggleCall(text) {
    const pending = sendingTaps.findLast((tap) => tap.kind === 'call' && tap.code === gameState.code);
    const current = pending ? pending.next : gameState.calls?.[myId];
    const tap = { kind: 'call', code: gameState.code, text, next: current === text ? undefined : text };
    sendTap(tap, () => clientRef.current.toggleCall(text));
    setTropeAdvancedActions(null);
    setTropeInfo(null);
  }

  function handleVote(...vote) {
    const { claimId } = gameState.pendingClaim;
    sendTap({ kind: 'vote', code: gameState.code, claimId }, () => clientRef.current.vote(claimId, ...vote));
  }

  function handleAdvancedSwap(text) {
    setTropeAdvancedActions(null);
    handleProposeSwapFromInfo(text);
  }

  function handleSubmitWagerChange(add, remove) {
    if (!add.length && !remove.length) return;
    if (gameState.pendingClaim) {
      showToast('A claim is already being voted on.');
      return;
    }
    dispatchWithPendingStatus(() => clientRef.current.proposeWagerChange(add, remove));
    setManageWagersOpen(false);
  }

  function handleRequestBoardSwap() {
    if (gameState.pendingClaim) {
      showToast('A claim is already being voted on.');
      return;
    }
    setBoardSwapConfirmOpen(true);
  }

  function handleConfirmBoardSwap() {
    setBoardSwapConfirmOpen(false);
    dispatchWithPendingStatus(() => clientRef.current.proposeBoardSwap());
  }

  function handleKickPlayer(id, name) {
    setKickTarget({ id, name, avatar: gameState.players[id]?.avatar });
  }

  function handleConfirmKick() {
    clientRef.current.kickPlayer(kickTarget.id);
    setKickTarget(null);
  }

  function handleApproveJoin() {
    clientRef.current.approveJoinRequest();
  }

  function handleDenyJoin() {
    clientRef.current.denyJoinRequest(false);
  }

  function handleDenyAndRotateJoin() {
    clientRef.current.denyJoinRequest(true);
  }

  function handleConfirmChangeName(name, avatar) {
    clientRef.current.changeName(name);
    clientRef.current.changeAvatar(avatar);
    setChangeNameModalOpen(false);
  }

  function handleManagePlayer(player) {
    if (player.id === myId || isHost) setManagedPlayer(player);
  }

  function handleAddManagedHost() {
    clientRef.current?.addHost(managedPlayer.id);
    setManagedPlayer(null);
  }

  function handleRequestBoardRecovery(sourceId, timeoutSeconds) {
    clientRef.current?.requestBoardRecovery(managedPlayer.id, sourceId, timeoutSeconds);
    setManagedPlayer(null);
  }

  function handleOpenProfileProposal() {
    setProfileProposalTarget(managedPlayer);
    setManagedPlayer(null);
  }

  function handleProposeProfileChange(name, avatar) {
    clientRef.current?.proposeProfileChange(profileProposalTarget.id, name, avatar);
    setProfileProposalTarget(null);
  }

  function handleLeaveGame() {
    clientRef.current?.leaveGame();
    clientRef.current = null;
    setScreen('landing');
    setGameState(null);
    setMyId(null);
    setSavedSession(null);
    setConnectionStatus('connected');
    setMissedCall(null);
  }

  async function handleConfirmDeleteGame() {
    setDeleteGameConfirmOpen(false);
    const client = clientRef.current;
    try {
      await client?.deleteGame();
    } catch (failure) {
      showToast(failure.message || 'Could not delete the game.');
      return;
    }
    // The player may have moved to another game while this one was being deleted.
    if (clientRef.current !== client) return;
    // Already destroyed; there is no seat left to leave.
    clientRef.current = null;
    handleLeaveGame();
  }

  function handleHostedGameDeleted(code) {
    if (getSavedSession()?.code !== code) return;
    clearSavedSession();
    setSavedSession(null);
  }

  function handleDropMissedCall() {
    if (gameStateRef.current?.calls?.[myIdRef.current] === missedCall?.text) {
      clientRef.current?.toggleCall(missedCall.text);
    }
    setMissedCall(null);
  }

  function handleCancelReconnect() {
    clientRef.current?.cancelReconnect();
  }

  function handleRetryReconnect() {
    clientRef.current?.retryReconnect();
  }

  if (screen === 'landing' || !gameState) {
    return (
      <>
        {connectionLost && <div className="connection-banner">⚠️ Connection lost — trying to reconnect…</div>}
        <header className="app-header">
          <div className="app-brand">
            <h1>🎬 Movie/TV Trope Bingo</h1>
            <VersionLabel />
          </div>
          <div className="header-actions">
            <button
              className="icon-btn"
              onClick={toggleSoundMuted}
              data-tutorial="sound"
              aria-label={soundMuted ? 'Unmute sound' : 'Mute sound'}
              title={soundMuted ? 'Unmute sound' : 'Mute sound'}
            >
              {soundMuted ? '🔇' : '🔊'}
            </button>
            <button className="icon-btn" onClick={() => setHelpModalOpen(true)} aria-label="Help" title="Help">
              ❓
            </button>
            <button
              className="icon-btn"
              onClick={() => setReportProblemOpen(true)}
              aria-label="Report a problem"
              title="Report a problem"
            >
              🐞
            </button>
          </div>
        </header>
        <main id="app">
          <Landing
            account={account}
            onPrepareGame={prepareGame}
            onResumeHostGame={handleResumeHostedGame}
            onHostGameDeleted={handleHostedGameDeleted}
            onHost={handleHost}
            onJoin={handleJoin}
            error={error}
            onDismissError={() => setError('')}
            busy={busy}
            loadingMessage={hostVerification.challenge ? '' : loadingMessage}
            onCancelLoading={handleCancelLoading}
            savedSession={savedSessionStatus === 'active' ? savedSession : null}
            onRejoin={handleRejoin}
          />
        </main>
        {joinChoice && (
          <JoinChoiceModal
            name={joinChoice.name}
            options={joinChoice.options}
            allowNew={joinChoice.allowNew}
            busy={busy}
            onClaimSeat={handleClaimSeat}
            onJoinAsNew={handleJoinAsNew}
            onCancel={handleCancelJoinChoice}
          />
        )}
        {joinApprovalPending && <JoinPendingModal onCancel={handleCancelJoinApproval} />}
        {helpModalOpen && <HelpModal onClose={() => setHelpModalOpen(false)} />}
        {renderReportProblemModal()}
        {hostVerification.challenge && (
          <HostCaptchaModal
            joining={hostVerification.challenge.purpose === 'join'}
            onSubmit={hostVerification.submit}
            onClose={hostVerification.cancel}
          />
        )}
      </>
    );
  }

  const me = gameState.players[myId];
  if (!me) return null;
  const playerStatsTarget = players.find((player) => player.id === playerStatsTargetId) || null;
  const gameTaps = sendingTaps.filter((tap) => tap.code === gameState.code);
  const pendingCall = gameTaps.findLast((tap) => tap.kind === 'call');
  const calledText = pendingCall ? pendingCall.next : gameState.calls?.[myId];
  const calledIndexes = calledText ? [me.board.indexOf(calledText)].filter((index) => index !== -1) : [];
  const sendingTexts = new Set(gameTaps.map((tap) => tap.text).filter(Boolean));
  const sendingIndexes = me.board.flatMap((text, index) => (sendingTexts.has(text) ? [index] : []));
  const callersByText = Object.create(null);
  for (const player of players) {
    const text = player.id === myId ? calledText : gameState.calls?.[player.id];
    if (!text) continue;
    callersByText[text] ||= [];
    callersByText[text].push(player);
  }
  const activePlayerCount = players.filter((player) => player.connected).length;
  const successfulCallersByText = Object.fromEntries(
    Object.entries(gameState.acceptedCalls || {})
      .filter(([text]) => gameState.acceptedTropes.includes(text))
      .map(([text, callers]) => [
        text,
        callers.map((caller) => players.find((player) => player.id === caller.id) || caller),
      ]),
  );
  const bingoCounts = Object.fromEntries(
    players.map((p) => [p.id, getCompletedLines(p.marked, gameState.winPatterns).length]),
  );
  const teamStandings = getTeamStandings(players, gameState.teams, bingoCounts, gameState.teamNames);
  const hostIds = gameState.hostIds?.length ? gameState.hostIds : [gameState.seatOrder[0]];
  const isHost = hostIds.includes(myId);
  const genreLabels = gameState.genres.map((id) => GENRES.find((g) => g.id === id)?.label || id).join(', ');
  const subgenreLabels = gameState.subgenreSelections.length
    ? gameState.subgenreSelections
        .map((s) => (SUBGENRES_BY_GENRE[s.genre] || []).find((sg) => sg.id === s.subgenre)?.label || s.subgenre)
        .join(', ')
    : 'Classic / Mixed only';
  const generalMixLabels = gameState.genres
    .filter((id) => gameState.subgenreSelections.some((selection) => selection.genre === id))
    .map((id) => `${GENRES.find((g) => g.id === id)?.label || id} ${gameState.generalPercents[id]}%`)
    .join(', ');
  const inviteUrl = `${window.location.origin}${window.location.pathname}?code=${gameState.code}`;
  const badgePlayer = players.find((player) => player.id === superlativeInfo?.playerId) || me;
  const badgePlayerAwards = playerAwards[badgePlayer.id] || { badges: [], superlatives: [] };
  const focusedAward = superlativeInfo?.awardId
    ? [...badgePlayerAwards.superlatives, ...badgePlayerAwards.badges].find(
        (award) => award.id === superlativeInfo.awardId,
      )
    : null;
  const selectedAward =
    focusedAward ||
    (superlativeInfo || badgeProgressOpen
      ? latestPlayerAwards[badgePlayer.id]?.badge || latestPlayerAwards[badgePlayer.id]?.superlative
      : null);

  return (
    <>
      {connectionLost && (
        <div className="connection-banner" role="status" aria-live="polite">
          {reconnectCancelled ? '⚠️ Connection lost — reconnect paused.' : '⚠️ Connection lost — trying to reconnect…'}
        </div>
      )}
      {!focusMode && (
        <header className="app-header">
          <div className="app-brand">
            <h1>🎬 Movie/TV Trope Bingo</h1>
            <VersionLabel />
          </div>
          <div className="header-actions">
            <button
              className="icon-btn"
              onClick={toggleSoundMuted}
              data-tutorial="sound"
              aria-label={soundMuted ? 'Unmute sound' : 'Mute sound'}
              title={soundMuted ? 'Unmute sound' : 'Mute sound'}
            >
              {soundMuted ? '🔇' : '🔊'}
            </button>
            <button className="icon-btn" onClick={() => setHelpModalOpen(true)} aria-label="Help" title="Help">
              ❓
            </button>
            <button
              className="icon-btn"
              onClick={() => setReportProblemOpen(true)}
              aria-label="Report a problem"
              title="Report a problem"
            >
              🐞
            </button>
          </div>
        </header>
      )}
      <BingoBanner key={bingoBanner?.id} message={bingoBanner?.message} />
      <FinaleBanner visible={finaleBanner} onDismiss={handleDismissFinaleBanner} />
      <ReactionOverlay reactions={reactions} />
      <main id="app" className={focusMode ? 'focus-mode' : ''}>
        <section className="screen-game">
          <GameCatchUp summary={catchUp} onDismiss={() => setCatchUp(null)} />
          {gameState.pendingClaim?.claimId === dismissedClaimId &&
            gameState.pendingClaim.claimId !== expiredClaimId &&
            !gameState.gameOver && (
              <button className="btn primary vote-restore" onClick={() => setDismissedClaimId(null)}>
                Restore vote
              </button>
            )}
          {focusMode ? (
            <button className="btn focus-toggle-btn" onClick={() => setFocusMode(false)}>
              ✕ Unfocus
            </button>
          ) : (
            <div className="game-topbar">
              <div className="code-display">Code: {gameState.code}</div>
              {gameState.movie && (
                <button
                  className={`movie-banner${isHost ? ' movie-banner-editable' : ''}`}
                  onClick={() => setMovieIdentityModalOpen(true)}
                >
                  {gameState.movie.poster && <img src={gameState.movie.poster} alt="" />}
                  <span className="movie-banner-copy">
                    <small>Now watching</small>
                    <strong>{gameState.movie.title}</strong>
                  </span>
                </button>
              )}
              {!gameState.started && (
                <div className="game-status">Waiting for players — the host can start when everyone is ready.</div>
              )}
              <GameMenu
                open={menuOpen}
                onToggle={() => setMenuOpen((v) => !v)}
                onClose={() => setMenuOpen(false)}
                genreLabels={genreLabels}
                subgenreLabels={subgenreLabels}
                generalMixLabels={generalMixLabels}
                started={gameState.started}
                gameOver={gameState.gameOver}
                isHost={isHost}
                acceptedCount={gameState.acceptedTropes.length}
                tropePoolCount={gameState.tropePool.length}
                onShowAcceptedTropes={() => setTropesModalOpen(true)}
                onShowAssignWager={() => setManageWagersOpen(true)}
                onShowAllTropes={() => setAllTropesModalOpen(true)}
                onShowAllWagers={() => setAllWagersModalOpen(true)}
                onShowActivityFeed={() => setActivityFeedOpen(true)}
                onBoardFocus={() => setFocusMode(true)}
                onResignHost={handleResignHost}
                hostCount={hostIds.length}
                onResetGame={handleResetGame}
                onEditRules={() => setRulesModalOpen(true)}
                onEndGame={() => setEndGameConfirmOpen(true)}
                onDeleteGame={() => setDeleteGameConfirmOpen(true)}
                onResumeGame={handleResumeGame}
                onConfigureSession={() => setSessionLifetimeModalOpen(true)}
                onSetHostRecoveryPassword={
                  isHost && myId === gameState.seatOrder[0] && !gameState.accountHosted
                    ? () => setHostRecoveryPasswordOpen(true)
                    : undefined
                }
                onViewRecap={() => setGameOverModalOpen(true)}
                onLeaveGame={() => setLeaveConfirmOpen(true)}
                onCopyInviteLink={handleCopyInviteLink}
                onShowInviteQr={handleShowInviteQr}
                advancedGameplay={advancedGameplay}
                onToggleAdvancedGameplay={() => setAdvancedGameplay((enabled) => !enabled)}
                onSubmitCustomTrope={() => setCustomTropeModalOpen(true)}
                onRecommendTropes={() => setTropeRecommendationOpen(true)}
                onRequestBoardSwap={handleRequestBoardSwap}
                onShowMarathonStandings={() => setMarathonStandingsOpen(true)}
                onShowStatsDashboard={() => setStatsDashboardOpen(true)}
                queueCount={gameState.claimQueue?.length || 0}
                onShowClaimQueue={() => setClaimQueueOpen(true)}
                onAccessibility={() => setAccessibilityOpen(true)}
                keepAwake={keepAwake}
                onToggleKeepAwake={isWakeLockSupported() ? toggleKeepAwake : undefined}
                theme={theme}
                onToggleTheme={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
                tutorialActive={tutorialActive}
                onStartTutorial={startTutorial}
                onPauseTutorial={pauseTutorial}
              />
            </div>
          )}

          {!focusMode && gameState.started && <ReactionBar onReact={handleSendReaction} />}

          <div className="game-layout">
            {!focusMode && (
              <PlayersPanel
                players={players}
                hostIds={hostIds}
                myId={myId}
                isHost={isHost}
                wagerCount={me.wagered.length}
                maxWagers={MAX_WAGERS}
                started={gameState.started}
                bingoCounts={bingoCounts}
                onSetReady={handleSetReady}
                onStartGame={() => setStartGameConfirmOpen(true)}
                readyPending={readyPending}
                connected={connectionStatus === 'connected' && !browserOffline}
                onKick={handleKickPlayer}
                onEditSelf={() => handleManagePlayer(me)}
                onManagePlayer={handleManagePlayer}
                onViewPlayerStats={(player) => setPlayerStatsTargetId(player.id)}
                callStats={gameState.callStats}
                onCallScoreClick={setCallInfoPlayer}
                latestAwards={latestPlayerAwards}
                onAwardClick={(player, award) => setSuperlativeInfo({ playerId: player.id, awardId: award.id })}
                teams={gameState.teams}
                teamStandings={teamStandings}
                onSetTeam={(playerId, team) => clientRef.current.setTeam(playerId, team)}
                teamNames={gameState.teamNames}
                onRenameTeam={(team, name) => clientRef.current.renameTeam(team, name)}
              />
            )}
            <div className="board-wrap" data-tutorial="board">
              {connectionLost && !gameState.started && (
                <div className="reconnect-panel" role="status" aria-live="polite">
                  {reconnectCancelled ? (
                    <>
                      <strong>Disconnected</strong>
                      <p>Reconnect was paused. Your board is still here.</p>
                      <button className="btn primary" onClick={handleRetryReconnect}>
                        ↻ Reconnect
                      </button>
                    </>
                  ) : (
                    <>
                      <span className="loading-spinner" aria-hidden="true" />
                      <strong>Reconnecting…</strong>
                      <p>Your board is preserved while we restore the connection.</p>
                      <button className="btn" onClick={handleCancelReconnect}>
                        Cancel reconnect
                      </button>
                    </>
                  )}
                </div>
              )}
              <BingoBoard
                board={me.board}
                wagered={me.wagered}
                marked={me.marked}
                calledIndexes={calledIndexes}
                sendingIndexes={sendingIndexes}
                callersByText={callersByText}
                successfulCallersByText={successfulCallersByText}
                listView={accessibility.listView}
                showStateLabels={accessibility.showStateLabels}
                freeSpace={gameState.freeSpace}
                pending={!!gameState.pendingClaim}
                highlightedCells={highlightedCells}
                onCellClick={handleCellClick}
              />
            </div>
          </div>
        </section>
      </main>

      <ClaimModal
        started={gameState.started}
        pendingClaim={
          gameState.pendingClaim?.claimId !== dismissedClaimId &&
          gameState.pendingClaim?.claimId !== expiredClaimId &&
          !gameState.gameOver
            ? gameState.pendingClaim
            : null
        }
        myId={myId}
        players={players}
        sending={gameTaps.some((tap) => tap.kind === 'vote' && tap.claimId === gameState.pendingClaim?.claimId)}
        onAgree={() => handleVote(true)}
        onDisagree={(rationale) => handleVote(false, rationale)}
        onCancel={() => clientRef.current.cancelClaim(gameState.pendingClaim.claimId)}
        onClose={() => setDismissedClaimId(gameState.pendingClaim.claimId)}
        onBrowseQueue={() => setAllTropesModalOpen(true)}
        onShowQueue={() => setClaimQueueOpen(true)}
      />
      {claimQueueOpen && (
        <ClaimQueueModal
          queue={gameState.claimQueue || []}
          players={players}
          myId={myId}
          onWithdraw={(id) => clientRef.current.withdrawQueuedClaim(id)}
          onBrowse={() => {
            setClaimQueueOpen(false);
            setAllTropesModalOpen(true);
          }}
          onClose={() => setClaimQueueOpen(false)}
        />
      )}

      {resetModalOpen && (
        <ResetModal
          currentGenres={gameState.genres}
          currentSubgenreSelections={gameState.subgenreSelections}
          currentFreeSpace={gameState.freeSpace}
          currentGeneralPercents={gameState.generalPercents}
          currentGenrePercents={gameState.genrePercents}
          currentSubgenrePercents={gameState.subgenrePercents}
          currentTotalTropes={gameState.totalTropes}
          currentWinPatterns={gameState.winPatterns}
          currentTeams={gameState.teams}
          onConfirm={handleConfirmReset}
          onCancel={() => setResetModalOpen(false)}
        />
      )}

      {rulesModalOpen && isHost && (
        <GameRulesModal
          winPatterns={gameState.winPatterns}
          teams={gameState.teams}
          started={gameState.started}
          busy={!!gameState.pendingClaim || !!gameState.pendingReplacement}
          onConfirm={handleUpdateRules}
          onCancel={() => setRulesModalOpen(false)}
        />
      )}

      {inviteQrOpen && <InviteQrModal inviteUrl={inviteUrl} onClose={() => setInviteQrOpen(false)} />}

      {tropesModalOpen && (
        <AcceptedTropesModal
          board={me.board}
          wageredTexts={me.wagered.map((index) => me.board[index])}
          calledTexts={[...Object.values(gameState.calls || {}), ...Object.keys(gameState.acceptedCalls || {})]}
          acceptedTropes={gameState.acceptedTropes}
          onTropeClick={handleAcceptedTropeInfo}
          onClose={() => setTropesModalOpen(false)}
        />
      )}

      {allTropesModalOpen && (
        <AllTropesModal
          board={me.board}
          wageredTexts={me.wagered.map((index) => me.board[index])}
          calledTexts={[...Object.values(gameState.calls || {}), ...Object.keys(gameState.acceptedCalls || {})]}
          tropePool={gameState.tropePool}
          acceptedTropes={gameState.acceptedTropes}
          onTropeClick={handlePoolTropeInfo}
          onClose={() => setAllTropesModalOpen(false)}
        />
      )}

      {allWagersModalOpen && (
        <AllWagersModal
          players={players}
          acceptedTropes={gameState.acceptedTropes}
          onTropeClick={handleReadOnlyTropeInfo}
          onClose={() => setAllWagersModalOpen(false)}
        />
      )}

      {replaceProposal && (
        <ProposeReplaceModal
          text={replaceProposal.text}
          defaultGenre={gameState.genres[0]}
          defaultSubgenre="general"
          playerCount={activePlayerCount}
          onConfirm={handleConfirmReplace}
          onCancel={handleCancelReplace}
        />
      )}

      {manageWagersOpen && (
        <ManageWagersModal
          board={me.board}
          wagered={me.wagered}
          marked={me.marked}
          freeSpaceIndex={gameState.freeSpace ? CENTER_INDEX : -1}
          playerCount={activePlayerCount}
          onSubmit={handleSubmitWagerChange}
          onTropeClick={handleManagedWagerInfo}
          onCancel={() => setManageWagersOpen(false)}
        />
      )}

      {kickTarget && (
        <KickConfirmModal
          playerName={kickTarget.name}
          playerAvatar={kickTarget.avatar}
          onConfirm={handleConfirmKick}
          onCancel={() => setKickTarget(null)}
        />
      )}

      {isHost && gameState.pendingJoinRequest && (
        <JoinRequestModal
          name={gameState.pendingJoinRequest.name}
          avatar={gameState.pendingJoinRequest.avatar}
          onApprove={handleApproveJoin}
          onDeny={handleDenyJoin}
          onDenyAndRotate={handleDenyAndRotateJoin}
        />
      )}

      {changeNameModalOpen && (
        <ChangeNameModal
          currentName={me.name}
          currentAvatar={me.avatar}
          onConfirm={handleConfirmChangeName}
          onCancel={() => setChangeNameModalOpen(false)}
        />
      )}

      {boardViewerPlayerId && (
        <PlayerBoardModal
          players={players}
          initialPlayerId={boardViewerPlayerId}
          calls={gameState.calls}
          callStats={gameState.callStats}
          callersByText={callersByText}
          successfulCallersByText={successfulCallersByText}
          freeSpace={gameState.freeSpace}
          listView={accessibility.listView}
          showStateLabels={accessibility.showStateLabels}
          winPatterns={gameState.winPatterns}
          onClose={() => setBoardViewerPlayerId(null)}
        />
      )}
      {managedPlayer && (
        <PlayerManagementModal
          player={managedPlayer}
          isHost={hostIds.includes(managedPlayer.id)}
          isSelf={managedPlayer.id === myId}
          canRestoreBoard={
            isHost &&
            managedPlayer.connected &&
            gameState.started &&
            !gameState.gameOver &&
            !gameState.pendingClaim &&
            !gameState.pendingReplacement &&
            !gameState.claimQueue?.length &&
            !gameState.pendingBoardRecovery &&
            !gameState.pendingJoinRequest
          }
          onAddHost={handleAddManagedHost}
          onBadgeProgress={() => {
            setManagedPlayer(null);
            setSuperlativeInfo(null);
            setBadgeProgressOpen(true);
          }}
          recoverablePlayers={players.filter(
            (player) => !hostIds.includes(player.id) && player.id !== managedPlayer.id,
          )}
          onRequestBoardRecovery={handleRequestBoardRecovery}
          onProposeProfile={handleOpenProfileProposal}
          onEditProfile={() => {
            setManagedPlayer(null);
            setChangeNameModalOpen(true);
          }}
          onViewStats={() => {
            setPlayerStatsTargetId(managedPlayer.id);
            setManagedPlayer(null);
          }}
          onViewBoard={() => {
            setBoardViewerPlayerId(managedPlayer.id);
            setManagedPlayer(null);
          }}
          onCancel={() => setManagedPlayer(null)}
        />
      )}

      {gameState.pendingBoardRecovery &&
        (gameState.pendingBoardRecovery.sourceId === myId || gameState.pendingBoardRecovery.byId === myId) && (
          <BoardRecoveryModal
            key={gameState.pendingBoardRecovery.id}
            request={gameState.pendingBoardRecovery}
            source={gameState.players[gameState.pendingBoardRecovery.sourceId]}
            target={gameState.players[gameState.pendingBoardRecovery.targetId]}
            isSource={gameState.pendingBoardRecovery.sourceId === myId}
            onKeepPlaying={() => clientRef.current?.respondToBoardRecovery(gameState.pendingBoardRecovery.id)}
            onCancel={() => clientRef.current?.cancelBoardRecovery(gameState.pendingBoardRecovery.id)}
          />
        )}

      {profileProposalTarget && (
        <ChangeNameModal
          currentName={profileProposalTarget.name}
          currentAvatar={profileProposalTarget.avatar}
          title={`Propose a name & avatar for ${formatPlayerName(profileProposalTarget)}`}
          confirmLabel="Send Proposal"
          onConfirm={handleProposeProfileChange}
          onCancel={() => setProfileProposalTarget(null)}
        />
      )}

      {gameState.pendingProfileChanges?.[myId] && (
        <ProfileChangeProposalModal
          proposal={gameState.pendingProfileChanges[myId]}
          onAccept={() => clientRef.current?.respondToProfileChange(true)}
          onDecline={() => clientRef.current?.respondToProfileChange(false)}
        />
      )}

      {hostPromotion && (
        <HostPromotionModal
          promotedBy={hostPromotion.byName}
          promotedByAvatar={hostPromotion.byAvatar}
          onClose={() => setHostPromotion(null)}
        />
      )}

      {activityFeedOpen && (
        <ActivityFeedModal activityLog={gameState.activityLog || []} onClose={() => setActivityFeedOpen(false)} />
      )}

      {marathonStandingsOpen && (
        <MarathonStandingsModal marathon={gameState.marathon} onClose={() => setMarathonStandingsOpen(false)} />
      )}

      {playerStatsTarget && (
        <PlayerStatsModal
          player={playerStatsTarget}
          marathon={gameState.marathon}
          freeSpace={gameState.freeSpace}
          callStats={gameState.callStats?.[playerStatsTarget.id]}
          winPatterns={gameState.winPatterns}
          onCallScoreClick={setCallInfoPlayer}
          onViewBoard={() => {
            setBoardViewerPlayerId(playerStatsTarget.id);
            setPlayerStatsTargetId(null);
          }}
          onClose={() => setPlayerStatsTargetId(null)}
        />
      )}

      {statsDashboardOpen && (
        <StatsDashboardModal
          players={players}
          acceptedTropes={gameState.acceptedTropes}
          freeSpace={gameState.freeSpace}
          callStats={gameState.callStats}
          winPatterns={gameState.winPatterns}
          onCallScoreClick={setCallInfoPlayer}
          onClose={() => setStatsDashboardOpen(false)}
        />
      )}

      {gameOverModalOpen && (
        <GameOverModal
          watchState={gameState}
          onCallScoreClick={setCallInfoPlayer}
          players={players}
          bingoCounts={bingoCounts}
          callStats={gameState.callStats}
          movie={gameState.movie}
          isHost={isHost}
          teamStandings={teamStandings}
          onPlayAgain={
            isHost
              ? () => {
                  setGameOverModalOpen(false);
                  handleResetGame();
                }
              : undefined
          }
          onMovieClick={() => setMovieIdentityModalOpen(true)}
          awards={playerAwards}
          latestAwards={latestPlayerAwards}
          onAwardClick={(player, award) => setSuperlativeInfo({ playerId: player.id, awardId: award.id })}
          onClose={() => setGameOverModalOpen(false)}
        />
      )}

      {callInfoPlayer && (
        <CallInfoModal
          player={players.find((player) => player.id === callInfoPlayer.id) || callInfoPlayer}
          stats={gameState.callStats?.[callInfoPlayer.id]}
          history={gameState.callHistory?.[callInfoPlayer.id]}
          activeCall={gameState.calls?.[callInfoPlayer.id]}
          successfulCalls={gameState.acceptedCalls}
          gameOver={gameState.gameOver}
          onClose={() => setCallInfoPlayer(null)}
        />
      )}

      {sessionLifetimeModalOpen && (
        <SessionLifetimeModal
          currentExtended={gameState.sessionExtended}
          currentHours={gameState.sessionLifetimeHours}
          onConfirm={handleUpdateSessionLifetime}
          onCancel={() => setSessionLifetimeModalOpen(false)}
        />
      )}

      {hostRecoveryPasswordOpen && (
        <HostRecoveryPasswordModal
          onConfirm={handleSetHostRecoveryPassword}
          onCancel={() => setHostRecoveryPasswordOpen(false)}
        />
      )}

      {movieIdentityModalOpen && (
        <MovieIdentityModal
          currentMovie={gameState.movie}
          readOnly={!isHost}
          onConfirm={handleUpdateMovie}
          onCancel={() => setMovieIdentityModalOpen(false)}
        />
      )}

      {gameState.pendingReplacement && gameState.pendingReplacement.byId === myId && (
        <ReplacementPickerModal
          replacement={gameState.pendingReplacement}
          onCycle={handleCycleReplacement}
          onChoose={handleChooseReplacement}
          onCancel={handleCancelReplacement}
        />
      )}

      {(superlativeInfo || badgeProgressOpen) && (
        <SuperlativeModal
          award={selectedAward}
          awards={[...badgePlayerAwards.superlatives, ...badgePlayerAwards.badges]}
          playerName={badgePlayer.name}
          playerAvatar={badgePlayer.avatar}
          progress={getBadgeProgress(badgePlayer, gameState)}
          onSelectAward={(award) => setSuperlativeInfo({ playerId: badgePlayer.id, awardId: award.id })}
          onClose={() => {
            setSuperlativeInfo(null);
            setBadgeProgressOpen(false);
          }}
        />
      )}

      {badgeAnnouncements[0] && (
        <BadgeAnnouncement
          achievements={badgeAnnouncements[0]}
          suspended={!!toast || !!bingoBanner || finaleBanner || focusMode || connectionLost || tutorialActive}
          onDismiss={() => setBadgeAnnouncements((queue) => queue.slice(1))}
        />
      )}

      {leaveConfirmOpen && (
        <ConfirmModal
          title="Leave the game?"
          message="You'll be disconnected and returned to the home screen. You can rejoin later with the game code if it's still active."
          confirmLabel="🚪 Leave"
          onConfirm={handleConfirmLeave}
          onCancel={() => setLeaveConfirmOpen(false)}
        />
      )}

      {hostTransferOpen && (
        <HostTransferModal
          players={players.filter((player) => player.id !== myId && player.connected && !hostIds.includes(player.id))}
          onAssign={handleAssignHostAndLeave}
          onLeaveWithoutAssign={handleLeaveWithoutHostAssignment}
          onCancel={() => setHostTransferOpen(false)}
        />
      )}

      {startGameConfirmOpen && isHost && !gameState.started && (
        <StartGameModal
          players={players}
          myId={myId}
          wagerCount={me.wagered.length}
          maxWagers={MAX_WAGERS}
          onConfirm={() => {
            setStartGameConfirmOpen(false);
            clientRef.current.startGame();
          }}
          onCancel={() => setStartGameConfirmOpen(false)}
        />
      )}

      {endGameConfirmOpen && (
        <ConfirmModal
          title="End the game?"
          message="This shows the final recap to everyone and stops further claims/wagers. You can still reset afterward to start a new game."
          confirmLabel="🏁 End Game"
          onConfirm={handleConfirmEndGame}
          onCancel={() => setEndGameConfirmOpen(false)}
        />
      )}

      {deleteGameConfirmOpen && isHost && (
        <ConfirmModal
          title="Delete this game?"
          message={`This permanently removes game ${gameState.code} for everyone and sends them to the home screen. It can't be undone. To show the recap instead, use End Game.`}
          confirmLabel="🗑️ Delete Game"
          onConfirm={handleConfirmDeleteGame}
          onCancel={() => setDeleteGameConfirmOpen(false)}
        />
      )}

      {accessibilityOpen && (
        <AccessibilityModal
          value={accessibility}
          onChange={setAccessibility}
          onClose={() => setAccessibilityOpen(false)}
        />
      )}

      {customTropeModalOpen && (
        <CustomTropeModal
          playerCount={activePlayerCount}
          started={gameState.started}
          tropePool={gameState.tropePool}
          acceptedTropes={gameState.acceptedTropes}
          onSubmit={handleSubmitCustomTrope}
          onCancel={() => setCustomTropeModalOpen(false)}
        />
      )}

      {tropeRecommendationOpen && (
        <TropeRecommendationModal onSubmit={handleRecommendTropes} onClose={() => setTropeRecommendationOpen(false)} />
      )}

      {tropeInfo && (
        <TropeInfoModal
          key={tropeInfo.text}
          text={tropeInfo.text}
          marked={tropeInfo.marked}
          title={tropeInfo.title}
          actionHint={tropeInfo.actionHint}
          confirmLabel={tropeInfo.confirmLabel}
          showWagerInfo={tropeInfo.showWagerInfo}
          maxWagers={MAX_WAGERS}
          playerCount={activePlayerCount}
          onConfirm={tropeInfo.onConfirm}
          callers={callersByText[tropeInfo.text] || []}
          successfulCallers={successfulCallersByText[tropeInfo.text] || []}
          onCancel={handleCloseTropeInfo}
          onProposeSwap={tropeInfo.onProposeSwap}
          onAdvancedActions={tropeInfo.onAdvancedActions}
          actionsAvailable={!gameState.acceptedTropes.includes(tropeInfo.text)}
          allowSceneContext={gameState.started && !gameState.gameOver}
          sceneContextReadOnly={gameState.acceptedTropes.includes(tropeInfo.text)}
          sceneContexts={gameState.acceptedTropes.includes(tropeInfo.text) ? acceptedSceneContexts(tropeInfo.text) : []}
        />
      )}

      {tropeAdvancedActions && !gameState.acceptedTropes.includes(tropeAdvancedActions.text) && (
        <TropeAdvancedActionsModal
          text={tropeAdvancedActions.text}
          called={calledText === tropeAdvancedActions.text}
          onToggleCall={() => handleToggleCall(tropeAdvancedActions.text)}
          onSwap={() => handleAdvancedSwap(tropeAdvancedActions.text)}
          onClose={() => setTropeAdvancedActions(null)}
        />
      )}

      {boardSwapConfirmOpen && (
        <ConfirmModal
          title={activePlayerCount === 1 ? 'Swap for a fresh board?' : 'Ask for a fresh board?'}
          message={
            !gameState.started
              ? `Your 25 spaces will be re-dealt from the same trope pool. Your wagers and ready status will be cleared so you can review your new board. ${activePlayerCount === 1 ? 'Playing alone, this applies immediately.' : 'The other players vote on this.'}`
              : activePlayerCount === 1
                ? 'This re-deals your 25 spaces from the same trope pool. Tropes already accepted stay marked, and your current wagers are cleared so you can re-place them.'
                : 'The other players vote on this. If they agree, your 25 spaces are re-dealt from the same trope pool — tropes the group already accepted stay marked, and your current wagers are cleared so you can re-place them.'
          }
          confirmLabel={activePlayerCount === 1 ? '🔀 Confirm' : '🔀 Ask the group'}
          onConfirm={handleConfirmBoardSwap}
          onCancel={() => setBoardSwapConfirmOpen(false)}
        />
      )}

      {helpModalOpen && <HelpModal onClose={() => setHelpModalOpen(false)} />}
      {renderReportProblemModal()}
      {hostVerification.challenge && (
        <HostCaptchaModal onSubmit={hostVerification.submit} onClose={hostVerification.cancel} />
      )}

      {tutorialEnabled && tutorialActive && !gameState.gameOver && (
        <GuidedTutorial
          key={tutorialRun}
          isHost={isHost}
          started={gameState.started}
          soundMuted={soundMuted}
          suspended={focusMode || connectionLost || !!bingoBanner || finaleBanner}
          onEnableSound={() => {
            setSoundMuted(false);
            setSoundMutedState(false);
          }}
          onBrowse={() => {
            const index = me.board.findIndex(
              (text, position) => !me.marked.includes(position) && !(gameState.freeSpace && position === CENTER_INDEX),
            );
            handleCellClick(index === -1 ? 0 : index);
          }}
          onMenu={() => setMenuOpen(true)}
          onAdvanced={() => {
            setAdvancedGameplay(true);
            setMenuOpen(true);
          }}
          onPause={pauseTutorial}
          onFinish={pauseTutorial}
          onDisable={() => {
            saveTutorialPreference(false);
            pauseTutorial();
          }}
        />
      )}

      {missedCall &&
        calledText === missedCall.text &&
        !gameState.gameOver &&
        !gameState.pendingClaim &&
        !gameState.pendingReplacement && (
          <ConfirmModal
            title="Your call didn't happen next"
            message={`"${missedCall.acceptedText}" was accepted after your call of "${missedCall.text}", so your called trope didn't happen next. Would you like to keep the call or drop it?`}
            confirmLabel="Drop my call"
            cancelLabel="Keep my call"
            onConfirm={handleDropMissedCall}
            onCancel={() => setMissedCall(null)}
          />
        )}

      {toast && (
        <div className="toast" role="status">
          <button className="btn notification-close" aria-label="Close notification" onClick={dismissToast}>
            X
          </button>
          {toast}
        </div>
      )}
      {pendingSubmissions > 0 && (
        <div className="submission-status" role="status" aria-live="polite">
          <span className="loading-spinner" aria-hidden="true" />
          Sending to the game…
          {pendingSubmissions > 1 && ` (${pendingSubmissions} actions)`}
        </div>
      )}
    </>
  );
}

export default App;
