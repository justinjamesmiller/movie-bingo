import { createClient } from 'npm:@supabase/supabase-js@2.121.0';
import { HOST_ONLY_ACTIONS, SERVER_GAMEPLAY_ACTIONS } from '../../../src/net/gameplayActions.js';
import { executeGameplay } from './gameplay.js';
import { gateRelayRequest } from './requestGate.js';
import {
  reportGameCreated,
  reportSecurityEvent,
  sendProblemReport,
  sendTropeRecommendation,
} from './securityEvents.js';
import { broadcastMessages } from './broadcast.js';
import { createPhaseTimings } from './performance.js';
import { recordAwardTransitions } from '../../../src/utils/superlatives.js';
import { isVerifiedHostAccount } from '../../../src/utils/hostAccount.js';
import { requireHostCaptcha, requirePlayerCaptcha, signInEmailKey, verifyHostCaptcha } from './hostCaptcha.js';

const supabaseUrl = Deno.env.get('SUPABASE_URL');
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Expose-Headers': 'Retry-After',
  // Without this, browsers repeat the preflight request before most game actions.
  'Access-Control-Max-Age': '7200',
};
const MAX_ROOM_PLAYERS = 32;
const EMAIL_APPROVAL_MS = 5 * 60 * 1000;
const RECOVERY_PASSWORD_ITERATIONS = 310000;
const MIN_RECOVERY_PASSWORD_LENGTH = 2;
const MAX_RECOVERY_PASSWORD_LENGTH = 128;
const textEncoder = new TextEncoder();

const service = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function json(body, status = 200, headers = {}) {
  // Current clients ignore gameplayMode, but already-open older ones need it to keep using server gameplay.
  return new Response(JSON.stringify({ ...body, gameplayMode: 'server' }), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', ...headers },
  });
}

function validCode(code) {
  return typeof code === 'string' && /^[A-HJ-NP-Z2-9]{4}$/.test(code);
}

function validPlayerId(id) {
  return typeof id === 'string' && /^p[a-z0-9]{1,20}$/.test(id);
}

function encodeBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function decodeBase64(value) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

async function deriveRecoveryVerifier(password, salt, iterations = RECOVERY_PASSWORD_ITERATIONS) {
  const key = await crypto.subtle.importKey('raw', textEncoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

async function hashRecoveryPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const verifier = await deriveRecoveryVerifier(password, salt);
  return `pbkdf2-sha256$${RECOVERY_PASSWORD_ITERATIONS}$${encodeBase64(salt)}$${encodeBase64(verifier)}`;
}

async function verifyRecoveryPassword(password, encoded) {
  try {
    const [algorithm, iterationText, saltText, verifierText] = encoded.split('$');
    const iterations = Number(iterationText);
    if (algorithm !== 'pbkdf2-sha256' || iterations !== RECOVERY_PASSWORD_ITERATIONS) return false;
    const expected = decodeBase64(verifierText);
    const actual = await deriveRecoveryVerifier(password, decodeBase64(saltText), iterations);
    if (actual.length !== expected.length) return false;
    let difference = 0;
    for (let index = 0; index < actual.length; index++) difference |= actual[index] ^ expected[index];
    return difference === 0;
  } catch {
    return false;
  }
}

function validState(state, code, playerId) {
  return (
    state &&
    typeof state === 'object' &&
    !Array.isArray(state) &&
    state.code === code &&
    state.players &&
    typeof state.players === 'object' &&
    !Array.isArray(state.players) &&
    Object.hasOwn(state.players, playerId) &&
    Array.isArray(state.seatOrder) &&
    Array.isArray(state.hostIds) &&
    Array.isArray(state.acceptedTropes) &&
    Object.keys(state.players).length <= MAX_ROOM_PLAYERS &&
    JSON.stringify(state).length <= 1_000_000
  );
}

function randomPlayerId() {
  return `p${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`;
}

function membershipQuery(code, userId, id) {
  let query = service
    .from('bingo_room_members')
    .select('room_code, player_id, user_id, is_host, status')
    .eq('room_code', code)
    .eq('user_id', userId);
  if (id) query = query.eq('player_id', id);
  return query;
}

async function setHostRecoveryPassword(user, body) {
  const { code, playerId, password } = body;
  if (
    !validCode(code) ||
    !validPlayerId(playerId) ||
    typeof password !== 'string' ||
    password.length < MIN_RECOVERY_PASSWORD_LENGTH ||
    password.length > MAX_RECOVERY_PASSWORD_LENGTH
  ) {
    return json({ error: 'Use a host recovery password between 2 and 128 characters.' }, 400);
  }
  const { data: member } = await membershipQuery(code, user.id, playerId).maybeSingle();
  if (!member?.is_host || member.status !== 'active') return json({ error: 'An active host seat is required.' }, 403);
  const { data: room } = await service
    .from('bingo_rooms')
    .select('state, host_account_player_id')
    .eq('code', code)
    .maybeSingle();
  if (room?.host_account_player_id)
    return json({ error: 'This game uses its host account, not a recovery password.' }, 400);
  if (room?.state?.seatOrder?.[0] !== playerId || !room.state.hostIds?.includes(playerId)) {
    return json({ error: 'Only the original host can set the host recovery password.' }, 403);
  }
  const passwordHash = await hashRecoveryPassword(password);
  const now = new Date().toISOString();
  const { error } = await service
    .from('bingo_rooms')
    .update({
      host_recovery_player_id: playerId,
      host_recovery_password_hash: passwordHash,
      host_recovery_attempts: 0,
      host_recovery_window_started_at: now,
      host_recovery_locked_until: null,
    })
    .eq('code', code);
  if (error) return json({ error: 'Could not save the host recovery password.' }, 500);
  return json({ ok: true });
}

async function recoverHost(user, body) {
  const { code, password, name } = body;
  if (
    !validCode(code) ||
    typeof password !== 'string' ||
    password.length < MIN_RECOVERY_PASSWORD_LENGTH ||
    password.length > MAX_RECOVERY_PASSWORD_LENGTH
  ) {
    return json({ error: 'The host recovery password is invalid.' }, 403);
  }
  const { data: room } = await service
    .from('bingo_rooms')
    .select('state, expires_at, host_seen_at, host_recovery_player_id, host_recovery_password_hash')
    .eq('code', code)
    .maybeSingle();
  if (!room || new Date(room.expires_at).getTime() <= Date.now() || room.state?.gameOver) {
    return json({ error: 'No recoverable host seat was found.' }, 404);
  }
  if (!room.host_recovery_password_hash || !room.host_recovery_player_id) {
    return json({ error: 'The host recovery password is incorrect or is not configured.' }, 403);
  }
  const { data: allowed, error: rateLimitError } = await service.rpc('consume_bingo_host_recovery_attempt', {
    p_code: code,
  });
  if (rateLimitError) return json({ error: 'Could not verify host recovery right now.' }, 500);
  if (!allowed) return json({ error: 'Too many recovery attempts. Try again in 15 minutes.' }, 429);
  if (!(await verifyRecoveryPassword(password, room.host_recovery_password_hash))) {
    return json({ error: 'The host recovery password is incorrect or is not configured.' }, 403);
  }

  const playerId = room.host_recovery_player_id;
  const { data: recovered, error: recoveryError } = await service.rpc('recover_bingo_host', {
    p_code: code,
    p_player_id: playerId,
    p_user_id: user.id,
    p_name: typeof name === 'string' ? name : '',
    p_expected_password_hash: room.host_recovery_password_hash,
  });
  if (recoveryError) return json({ error: 'Could not restore the host game state.' }, 500);
  if (recovered?.error) {
    const messages = {
      host_still_connected: 'The original host still appears connected. Try again after they disconnect.',
      not_recoverable: 'No recoverable host seat was found.',
      host_seat_missing: 'No recoverable host seat was found.',
      password_changed: 'The host recovery password changed. Try again with the current password.',
      host_membership_missing: 'Could not restore the original host seat.',
    };
    const status = recovered.error === 'not_recoverable' || recovered.error === 'host_seat_missing' ? 404 : 409;
    return json({ error: messages[recovered.error] || 'Could not restore the original host seat.' }, status);
  }
  try {
    await broadcast(code, { t: 'state', state: recovered.state }, playerId);
  } catch {
    // The restored host publishes this same authoritative state on channel join.
  }
  return json({ playerId, isHost: true, status: 'active', revision: recovered.revision, state: recovered.state });
}

function bearerToken(request) {
  const authorization = request.headers.get('authorization');
  return authorization?.startsWith('Bearer ') ? authorization.slice(7) : null;
}

// Verifies the token signature locally with asymmetric signing keys; otherwise asks the auth server.
async function identify(token) {
  if (!token) return null;
  const { data, error } = await service.auth.getClaims(token);
  const claims = data?.claims;
  return !error && claims?.role === 'authenticated' && claims.sub
    ? { id: claims.sub, sessionId: claims.session_id }
    : null;
}

async function authenticate(token) {
  const { data, error } = await service.auth.getUser(token);
  return error ? null : data.user;
}

// Frequent in-game traffic, authorized by room membership, so a signed token is enough.
const TOKEN_ONLY_OPERATIONS = new Set(['publish', 'heartbeat']);

async function broadcast(code, message, sender) {
  return broadcastMessages(service, code, [message], sender);
}

async function createRoom(user, body) {
  const accountHosted = isVerifiedHostAccount(user);
  const { code, playerId: hostPlayerId } = body;
  const state =
    body.state && typeof body.state === 'object' ? { ...body.state, serverRevision: 0, accountHosted } : body.state;
  const recoveryPassword = body.hostRecoveryPassword;
  if (!validCode(code) || !validPlayerId(hostPlayerId) || !validState(state, code, hostPlayerId)) {
    return json({ error: 'Invalid room setup.' }, 400);
  }
  if (accountHosted && recoveryPassword != null && recoveryPassword !== '') {
    return json({ error: 'Account-hosted games use your sign-in instead of a recovery password.' }, 400);
  }
  if (
    recoveryPassword != null &&
    recoveryPassword !== '' &&
    (typeof recoveryPassword !== 'string' ||
      recoveryPassword.length < MIN_RECOVERY_PASSWORD_LENGTH ||
      recoveryPassword.length > MAX_RECOVERY_PASSWORD_LENGTH)
  ) {
    return json({ error: 'Use a host recovery password between 2 and 128 characters.' }, 400);
  }
  const recoveryPasswordHash = !accountHosted && recoveryPassword ? await hashRecoveryPassword(recoveryPassword) : null;
  state.serverRevision = 0;
  const expiresAt = Number.isFinite(state.sessionExpiresAt)
    ? new Date(state.sessionExpiresAt).toISOString()
    : new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
  const { error: roomError } = await service.from('bingo_rooms').insert({
    code,
    state,
    expires_at: expiresAt,
    host_seen_at: new Date().toISOString(),
    host_recovery_player_id: recoveryPasswordHash ? hostPlayerId : null,
    host_recovery_password_hash: recoveryPasswordHash,
    host_account_user_id: accountHosted ? user.id : null,
    host_account_player_id: accountHosted ? hostPlayerId : null,
  });
  if (roomError) return json({ error: 'Could not create that game code.' }, 409);
  const { error: memberError } = await service.from('bingo_room_members').insert({
    room_code: code,
    player_id: hostPlayerId,
    user_id: user.id,
    is_host: true,
    status: 'active',
  });
  if (memberError) {
    await service.from('bingo_rooms').delete().eq('code', code);
    return json({ error: 'Could not register the host seat.' }, 500);
  }
  reportGameCreated(state, hostPlayerId, expiresAt);
  return json({ playerId: hostPlayerId, revision: 0, state });
}

async function recommendTropes(user, body) {
  const { data: member, error: memberError } = await membershipQuery(body.code, user.id, body.playerId).maybeSingle();
  if (memberError) return json({ error: 'Could not check your player seat.' }, 500);
  if (!member || member.status !== 'active') return json({ error: 'Active game membership is required.' }, 403);
  const { data: room, error: roomError } = await service
    .from('bingo_rooms')
    .select('state, expires_at')
    .eq('code', body.code)
    .maybeSingle();
  if (roomError) return json({ error: 'Could not check your game.' }, 500);
  const expiresAt = Date.parse(room?.expires_at);
  if (
    !room ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= Date.now() ||
    !Object.hasOwn(room.state?.players || {}, body.playerId)
  ) {
    return json({ error: 'That game is no longer available for recommendations.' }, 410);
  }
  try {
    await sendTropeRecommendation({
      text: body.text,
      email: body.email,
      playerName: room.state.players[body.playerId].name,
      code: body.code,
      submissionId: body.submissionId,
      part: body.part,
    });
  } catch (error) {
    return json({ error: error.message }, error.status || 502);
  }
  return json({ sent: true });
}

async function reportProblem(user, body) {
  const { code, playerId } = body;
  let playerName;
  // A report is still useful when the seat can't be verified, so only the name and code are dropped.
  if (code && playerId) {
    const { data: member } = await membershipQuery(code, user.id, playerId).maybeSingle();
    if (member?.status === 'active') {
      const { data: room } = await service.from('bingo_rooms').select('state').eq('code', code).maybeSingle();
      playerName = room?.state?.players?.[playerId]?.name;
    }
  }
  try {
    await sendProblemReport({
      text: body.text,
      details: body.details,
      email: body.email,
      playerName,
      code: playerName ? code : undefined,
    });
  } catch (error) {
    return json({ error: error.message }, error.status || 502);
  }
  return json({ sent: true });
}

async function listHostGames(user, body) {
  if (!isVerifiedHostAccount(user)) return json({ error: 'Sign in to view your hosted games.' }, 403);
  let query = service
    .from('bingo_rooms')
    .select('code, state, expires_at, host_account_player_id')
    .eq('host_account_user_id', user.id)
    .gt('expires_at', new Date().toISOString())
    .order('code')
    .limit(11);
  if (body.cursor) query = query.gt('code', body.cursor);
  const { data: rooms, error } = await query;
  if (error || !Array.isArray(rooms)) return json({ error: 'Could not load your hosted games.' }, 500);
  const page = rooms.slice(0, 10);
  const games = page
    .filter(
      (room) =>
        Object.hasOwn(room.state?.players || {}, room.host_account_player_id) &&
        room.state?.hostIds?.includes(room.host_account_player_id),
    )
    .map((room) => ({
      code: room.code,
      name: room.state.players[room.host_account_player_id].name,
      movie: room.state?.movie?.title || null,
      expiresAt: room.expires_at,
      started: room.state?.started === true,
      gameOver: room.state?.gameOver === true,
    }));
  return json({ games, nextCursor: rooms.length > 10 ? page.at(-1).code : null });
}

async function resumeHostGame(user, body) {
  if (!isVerifiedHostAccount(user)) return json({ error: 'Sign in to resume your hosted game.' }, 403);
  const { data: room, error } = await service
    .from('bingo_rooms')
    .select('host_account_player_id')
    .eq('code', body.code)
    .eq('host_account_user_id', user.id)
    .maybeSingle();
  if (error) return json({ error: 'Could not check your hosted game.' }, 500);
  if (!room?.host_account_player_id) return json({ error: 'No hosted game was found for this account.' }, 404);
  const { data: recovered, error: recoveryError } = await service.rpc('recover_bingo_host', {
    p_code: body.code,
    p_player_id: room.host_account_player_id,
    p_user_id: user.id,
    p_name: '',
    p_expected_password_hash: null,
  });
  if (recoveryError) return json({ error: 'Could not resume your hosted game.' }, 500);
  if (recovered?.error) return json({ error: 'That host seat is no longer available to resume.' }, 409);
  if (!validPlayerId(recovered?.playerId) || !validState(recovered?.state, body.code, recovered.playerId)) {
    return json({ error: 'Could not restore your host seat.' }, 500);
  }
  try {
    await broadcast(body.code, { t: 'state', state: recovered.state }, recovered.playerId);
  } catch {
    reportSecurityEvent('relay_delivery_pending', 'resume-host-game', 200);
  }
  return json({ playerId: recovered.playerId, state: recovered.state, revision: recovered.revision });
}

/** Lets the send-auth-email hook deliver one email to an address that just passed verification. */
async function approveSignInEmail(email) {
  const emailHash = await signInEmailKey(email);
  if (!emailHash) return true;
  const now = Date.now();
  await service.from('bingo_email_approvals').delete().lt('expires_at', new Date(now).toISOString());
  const { error } = await service
    .from('bingo_email_approvals')
    .upsert({ email_hash: emailHash, expires_at: new Date(now + EMAIL_APPROVAL_MS).toISOString() });
  return !error;
}

async function joinRoom(user, body, sessionId) {
  const { code, requestedPlayerId, newSeat = false } = body;
  if (!validCode(code) || (requestedPlayerId != null && !validPlayerId(requestedPlayerId))) {
    return json({ error: 'Invalid game code.' }, 400);
  }
  if (typeof body.hostRecoveryPassword === 'string' && body.hostRecoveryPassword.length > 0) {
    return recoverHost(user, { ...body, password: body.hostRecoveryPassword });
  }
  await service.from('bingo_rooms').delete().lt('expires_at', new Date().toISOString());
  const { data: room, error: roomError } = await service
    .from('bingo_rooms')
    .select('code, state, expires_at')
    .eq('code', code)
    .maybeSingle();
  if (roomError || !room) return json({ error: 'No game was found with that code.' }, 404);
  if (room.state?.gameOver) return json({ error: 'That game has ended.' }, 410);

  if (!newSeat && requestedPlayerId) {
    const { data: claimedSeat } = await service
      .from('bingo_room_members')
      .select('user_id')
      .eq('room_code', code)
      .eq('player_id', requestedPlayerId)
      .maybeSingle();
    if (claimedSeat && claimedSeat.user_id !== user.id) {
      return json({ error: 'That player seat belongs to another authenticated identity.' }, 403);
    }
    const { data: savedMember } = await membershipQuery(code, user.id, requestedPlayerId).maybeSingle();
    if (savedMember?.status === 'revoked') return json({ error: 'That seat is no longer available.' }, 403);
    if (savedMember) {
      return json({
        playerId: savedMember.player_id,
        isHost: savedMember.is_host,
        status: savedMember.status,
        needsApproval: savedMember.status === 'pending',
        state: savedMember.status === 'active' ? room.state : undefined,
      });
    }
  }
  if (Object.keys(room.state.players || {}).length >= MAX_ROOM_PLAYERS) {
    return json({ error: 'This game is full.' }, 409);
  }

  // Only new seats are challenged; returning members were answered above.
  try {
    await requirePlayerCaptcha({ receipt: body.hostCaptchaReceipt, user, sessionId });
  } catch (error) {
    if (!error.status) throw error;
    return json({ error: error.message }, error.status);
  }

  const assignedId = randomPlayerId();
  const needsApproval = !!room.state?.started;
  if (needsApproval && Date.now() - new Date(room.host_seen_at).getTime() > 60_000) {
    return json({ error: 'No authorized host is currently connected.' }, 409);
  }
  if (needsApproval && room.state.pendingJoinRequest) {
    return json({ error: 'Someone else is already waiting to join.' }, 409);
  }
  const { error: memberError } = await service.from('bingo_room_members').insert({
    room_code: code,
    player_id: assignedId,
    user_id: user.id,
    is_host: false,
    status: needsApproval ? 'pending' : 'active',
  });
  if (memberError) {
    return json(
      {
        error:
          memberError.code === '23505'
            ? 'Someone else is already waiting to join.'
            : 'Could not register a player seat.',
      },
      409,
    );
  }
  if (needsApproval) {
    try {
      await broadcast(code, { t: 'join', from: assignedId, name: body.name || 'Player', forceNew: true }, assignedId);
    } catch (error) {
      await service.from('bingo_room_members').delete().eq('room_code', code).eq('player_id', assignedId);
      return json({ error: error.message || 'Could not request to join this game.' }, 502);
    }
  }
  return json({ playerId: assignedId, isHost: false, status: needsApproval ? 'pending' : 'active', needsApproval });
}

async function claimSeat(user, body) {
  const { code, playerId: currentId, seatId } = body;
  if (!validCode(code) || !validPlayerId(currentId) || !validPlayerId(seatId)) {
    return json({ error: 'Invalid seat transfer.' }, 400);
  }
  const { data, error } = await service.rpc('claim_bingo_seat', {
    p_code: code,
    p_user_id: user.id,
    p_current_id: currentId,
    p_seat_id: seatId,
  });
  if (error) return json({ error: 'Could not transfer that seat.' }, 500);
  if (data?.error)
    return json({ error: 'That seat cannot be reclaimed.' }, data.error === 'membership_required' ? 403 : 409);
  try {
    await broadcast(code, { t: 'state', state: data.state }, 'pserver');
  } catch {
    reportSecurityEvent('relay_delivery_pending', 'claim-seat', 200);
  }
  return json(data);
}

async function commitRoomState(code, state, expectedRevision, expiresAt, newCode = null) {
  return service.rpc('commit_bingo_room_state', {
    p_code: code,
    p_expected_revision: expectedRevision,
    p_state: state,
    p_expires_at: expiresAt,
    p_new_code: newCode,
  });
}

async function processGameplay(code, playerId, action, userId, initialRoom, requestId, viewBatch, knownRevision) {
  const result = await executeGameplay({
    knownRevision,
    service,
    broadcast,
    broadcastMany: (roomCode, messages, sender) => broadcastMessages(service, roomCode, messages, sender),
    code,
    playerId,
    action,
    userId,
    initialRoom,
    requestId,
    viewBatch,
    defer: globalThis.EdgeRuntime && ((task) => globalThis.EdgeRuntime.waitUntil(task)),
  });
  return json(result.body, result.status);
}

async function publish(user, body) {
  const { code, playerId: senderId, message } = body;
  if (
    !validCode(code) ||
    !validPlayerId(senderId) ||
    !message ||
    typeof message !== 'object' ||
    Array.isArray(message)
  ) {
    return json({ error: 'Invalid relay message.' }, 400);
  }
  const [{ data: member }, { data: room }] = await Promise.all([
    membershipQuery(code, user.id, senderId).maybeSingle(),
    service.from('bingo_rooms').select('state, revision, expires_at, host_seen_at').eq('code', code).maybeSingle(),
  ]);
  if (!member || member.status === 'revoked') return json({ error: 'Player is not a member of this game.' }, 403);
  if (!room || new Date(room.expires_at).getTime() <= Date.now()) return json({ error: 'Game session expired.' }, 410);

  let outgoing = { ...message };
  if (message.t === 'action') {
    if (!message.action || typeof message.action !== 'object' || Array.isArray(message.action)) {
      return json({ error: 'Invalid game action.' }, 400);
    }
    if (HOST_ONLY_ACTIONS.has(message.action.t) && !member.is_host) {
      return json({ error: 'Only an authorized host can perform that action.' }, 403);
    }
    if (member.status !== 'active' && message.action.t !== 'join' && message.action.t !== 'rejoin') {
      return json({ error: 'This seat is awaiting host approval.' }, 403);
    }
    if (SERVER_GAMEPLAY_ACTIONS.has(message.action.t)) {
      return await processGameplay(
        code,
        member.player_id,
        message.action,
        user.id,
        room,
        body.requestId,
        message.viewBatch,
      );
    }
    if (!member.is_host && Date.now() - new Date(room.host_seen_at).getTime() > 60_000) {
      return json({ error: 'No authorized host is currently connected.' }, 409);
    }
    outgoing = { ...message, from: member.player_id, sender: member.player_id };
  } else if (message.t === 'join' || message.t === 'rejoin' || message.t === 'reaction') {
    outgoing = { ...message, from: member.player_id, sender: member.player_id };
  } else if (!member.is_host) {
    return json({ error: 'Only an authorized host can broadcast this message.' }, 403);
  } else {
    outgoing.sender = member.player_id;
  }

  if (message.t === 'state' || message.t === 'welcome') {
    if (!member.is_host || !validState(message.state, code, member.player_id)) {
      return json({ error: 'Only an authorized host may publish valid game state.' }, 403);
    }
  }

  if (message.t === 'migrate') {
    if (!member.is_host || !validCode(message.newCode) || message.newCode === code) {
      return json({ error: 'Invalid room migration.' }, 400);
    }
    if (!validState(message.state, message.newCode, member.player_id)) {
      return json({ error: 'Invalid migrated game state.' }, 400);
    }
  }

  const isSnapshot = message.t === 'state' || message.t === 'welcome' || message.t === 'migrate';
  let commit = null;
  if (isSnapshot) {
    if (!Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 0) {
      return json({ error: 'Refresh the game before publishing state.', code: 'client_update_required' }, 409);
    }
    if (message.state.serverRevision !== body.expectedRevision) {
      return json({ error: 'Invalid room revision.' }, 400);
    }
    const nextCode = message.t === 'migrate' ? message.newCode : null;
    const stateCode = nextCode || code;
    recordAwardTransitions(room.state, message.state);
    const expiresAt = Number.isFinite(message.state.sessionExpiresAt)
      ? new Date(message.state.sessionExpiresAt).toISOString()
      : room.expires_at;
    const result = await commitRoomState(code, message.state, body.expectedRevision, expiresAt, nextCode);
    if (result.error) {
      if (result.error.code === '23505') return json({ error: 'That new game code is already in use.' }, 409);
      return json({ error: `Could not save authoritative game state: ${result.error.message}` }, 500);
    }
    if (result.data?.error === 'room_not_found') return json({ error: 'Game session expired.' }, 410);
    if (result.data?.error === 'room_full') return json({ error: 'This game is full.' }, 409);
    if (result.data?.error || !result.data) return json({ error: 'Invalid authoritative game state.' }, 400);
    if (result.data.conflict) {
      try {
        await broadcast(code, { t: 'stateConflict', state: result.data.state }, member.player_id);
      } catch {
        // The client also receives the committed snapshot in this response.
      }
      return json({
        conflict: true,
        revision: result.data.revision,
        state: result.data.state,
        code: result.data.code,
      });
    }
    if (!result.data.saved || !validState(result.data.state, stateCode, member.player_id)) {
      return json({ error: 'The authoritative room save returned invalid state.' }, 500);
    }
    commit = result.data;
    outgoing = { ...message, state: commit.state };
  }

  try {
    await broadcast(code, outgoing, member.player_id);
  } catch (error) {
    if (commit)
      return json({
        ok: true,
        revision: commit.revision,
        state: commit.state,
        code: commit.code,
        deliveryPending: true,
      });
    return json({ error: error.message || 'Could not relay the message.' }, 502);
  }

  if (message.t === 'joinRejected' && typeof message.to === 'string') {
    await service
      .from('bingo_room_members')
      .update({ status: 'revoked' })
      .eq('room_code', code)
      .eq('player_id', message.to)
      .eq('status', 'pending');
  }
  return json({
    ok: true,
    ...(commit && { revision: commit.revision, state: commit.state, code: commit.code }),
  });
}

async function deleteGame(user, body) {
  const { code, playerId: memberId } = body;
  if (!validCode(code) || (memberId != null && !validPlayerId(memberId))) {
    return json({ error: 'Invalid delete request.' }, 400);
  }
  const { data: room, error: roomError } = await service
    .from('bingo_rooms')
    .select('code, host_account_user_id')
    .eq('code', code)
    .maybeSingle();
  if (roomError) return json({ error: 'Could not delete the game.' }, 500);
  if (!room) return json({ error: 'No game was found with that code.' }, 404);

  let allowed = isVerifiedHostAccount(user) && room.host_account_user_id === user.id;
  if (!allowed && memberId) {
    const { data: member } = await membershipQuery(code, user.id, memberId).maybeSingle();
    allowed = !!member?.is_host && member.status === 'active';
  }
  if (!allowed) return json({ error: 'Only a host can delete this game.' }, 403);

  // Members and action receipts are removed by their foreign-key cascades.
  const { error } = await service.from('bingo_rooms').delete().eq('code', code);
  if (error) return json({ error: 'Could not delete the game.' }, 500);
  try {
    await broadcast(code, { t: 'gameDeleted' }, 'pserver');
  } catch {
    reportSecurityEvent('relay_delivery_pending', 'delete-game', 200);
  }
  return json({ ok: true });
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  try {
    const timings = createPhaseTimings();
    const token = bearerToken(request);
    const identity = await timings.measure('authentication', () => identify(token));
    if (!identity) return json({ error: 'A valid authenticated session is required.' }, 401);
    return await gateRelayRequest({
      request,
      service,
      userId: identity.id,
      timings,
      respond: json,
      handle: async (body) => {
        const user = TOKEN_ONLY_OPERATIONS.has(body.operation) ? identity : await authenticate(token);
        if (!user) return json({ error: 'A valid authenticated session is required.' }, 401);
        if (body.operation === 'verify-host' || body.operation === 'create') {
          try {
            if (body.operation === 'verify-host') {
              const verification = await verifyHostCaptcha({ body, user, sessionId: identity.sessionId });
              if (body.email && verification.required === false && !(await approveSignInEmail(body.email))) {
                return json({ error: 'Could not prepare your sign-in email. Please retry.' }, 500);
              }
              return json(verification);
            }
            await requireHostCaptcha({ receipt: body.hostCaptchaReceipt, user, sessionId: identity.sessionId });
          } catch (error) {
            if (!error.status) throw error;
            return json({ error: error.message }, error.status);
          }
        }
        if (body.operation === 'create') return await createRoom(user, body);
        if (body.operation === 'recommend-tropes') return await recommendTropes(user, body);
        if (body.operation === 'report-problem') return await reportProblem(user, body);
        if (body.operation === 'list-host-games') return await listHostGames(user, body);
        if (body.operation === 'resume-host-game') return await resumeHostGame(user, body);
        if (body.operation === 'join') return await joinRoom(user, body, identity.sessionId);
        if (body.operation === 'set-host-recovery-password') return await setHostRecoveryPassword(user, body);
        if (body.operation === 'join-status') {
          const { code, playerId: memberId } = body;
          if (!validCode(code) || !validPlayerId(memberId)) return json({ error: 'Invalid join status request.' }, 400);
          const { data: member } = await membershipQuery(code, user.id, memberId).maybeSingle();
          if (!member) return json({ status: 'revoked' });
          if (member.status !== 'active') return json({ status: member.status });
          const { data: room, error } = await service
            .from('bingo_rooms')
            .select('state, expires_at')
            .eq('code', code)
            .maybeSingle();
          if (error) return json({ error: 'Could not check the saved game session.' }, 500);
          if (!room) return json({ status: 'revoked' });
          const expiresAt = new Date(room.expires_at).getTime();
          if (!Number.isFinite(expiresAt) || expiresAt <= Date.now() || room.state?.gameOver) {
            return json({ status: 'expired', expiresAt });
          }
          if (!Object.hasOwn(room.state.players || {}, memberId)) return json({ status: 'revoked' });
          return json({ status: 'active', state: room.state, expiresAt });
        }
        if (body.operation === 'cancel-join') {
          const { code, playerId: memberId } = body;
          if (!validCode(code) || !validPlayerId(memberId)) return json({ error: 'Invalid join cancellation.' }, 400);
          await service
            .from('bingo_room_members')
            .update({ status: 'revoked' })
            .eq('room_code', code)
            .eq('player_id', memberId)
            .eq('user_id', user.id)
            .eq('status', 'pending');
          return json({ ok: true });
        }
        if (body.operation === 'claim-seat') return await claimSeat(user, body);
        if (body.operation === 'delete-game') return await deleteGame(user, body);
        if (body.operation === 'publish') return await publish(user, body);
        if (body.operation === 'heartbeat') {
          const { code, playerId: memberId } = body;
          if (!validCode(code) || !validPlayerId(memberId)) return json({ error: 'Invalid heartbeat.' }, 400);
          const { data: member } = await membershipQuery(code, user.id, memberId).maybeSingle();
          if (!member) {
            const { data: room, error } = await service
              .from('bingo_rooms')
              .select('code')
              .eq('code', code)
              .maybeSingle();
            // Tells a player who missed the deletion notice to stop reconnecting.
            if (!error && !room) return json({ error: 'This game no longer exists.' }, 404);
          }
          if (!member || member.status !== 'active') return json({ error: 'Active membership required.' }, 403);
          if (member.is_host) {
            const { error } = await service
              .from('bingo_rooms')
              .update({ host_seen_at: new Date().toISOString() })
              .eq('code', code);
            if (error) return json({ error: 'Could not update host presence.' }, 500);
          }
          return await processGameplay(
            code,
            member.player_id,
            { t: 'settleClaim' },
            user.id,
            null,
            undefined,
            undefined,
            body.revision,
          );
        }
        if (body.operation === 'leave') {
          const { code, playerId: memberId } = body;
          if (!validCode(code) || !validPlayerId(memberId)) return json({ error: 'Invalid leave request.' }, 400);
          await service
            .from('bingo_room_members')
            .delete()
            .eq('room_code', code)
            .eq('user_id', user.id)
            .eq('player_id', memberId);
          return json({ ok: true });
        }
        return json({ error: 'Unknown relay operation.' }, 400);
      },
    });
  } catch (error) {
    return json({ error: error.message || 'Relay request failed.' }, 500);
  }
});
