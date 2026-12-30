alter table public.bingo_rooms
  add column host_account_user_id uuid references auth.users(id) on delete set null,
  add column host_account_player_id text;

create index bingo_rooms_host_account_idx
  on public.bingo_rooms (host_account_user_id, code)
  where host_account_user_id is not null;

create or replace function public.recover_bingo_host(
  p_code text,
  p_player_id text,
  p_user_id uuid,
  p_name text,
  p_expected_password_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $function$
declare
  room_record public.bingo_rooms%rowtype;
  player_record jsonb;
  recovered_state jsonb;
  current_revision bigint;
  affected_members integer;
  account_recovery boolean;
begin
  select * into room_record from public.bingo_rooms where code = p_code for update;
  if not found or room_record.expires_at <= now() then
    return jsonb_build_object('error', 'not_recoverable');
  end if;

  account_recovery := room_record.host_account_player_id is not null;
  if account_recovery then
    if room_record.host_account_user_id is distinct from p_user_id
      or room_record.host_account_player_id is distinct from p_player_id
      or p_expected_password_hash is not null
    then
      return jsonb_build_object('error', 'account_required');
    end if;
  else
    if coalesce((room_record.state->>'gameOver')::boolean, false) then
      return jsonb_build_object('error', 'not_recoverable');
    end if;
    if p_expected_password_hash is null
      or room_record.host_recovery_password_hash is distinct from p_expected_password_hash
      or room_record.host_recovery_player_id is distinct from p_player_id
    then
      return jsonb_build_object('error', 'password_changed');
    end if;
  end if;

  if not (room_record.state->'hostIds') @> to_jsonb(p_player_id) then
    return jsonb_build_object('error', 'host_seat_missing');
  end if;
  player_record := room_record.state->'players'->p_player_id;
  if player_record is null then
    return jsonb_build_object('error', 'host_seat_missing');
  end if;
  if not account_recovery
    and coalesce((player_record->>'connected')::boolean, false)
    and room_record.host_seen_at > now() - interval '60 seconds'
  then
    return jsonb_build_object('error', 'host_still_connected');
  end if;

  update public.bingo_room_members
  set user_id = p_user_id, status = 'active'
  where room_code = p_code and player_id = p_player_id and is_host = true and status <> 'revoked'
    and (not account_recovery or user_id = p_user_id);
  get diagnostics affected_members = row_count;
  if affected_members <> 1 then
    return jsonb_build_object('error', 'host_membership_missing');
  end if;

  recovered_state := jsonb_set(room_record.state, array['players', p_player_id, 'connected'], 'true'::jsonb, false);
  if coalesce(trim(p_name), '') <> '' then
    recovered_state := jsonb_set(recovered_state, array['players', p_player_id, 'name'],
      to_jsonb(left(trim(p_name), 20)), false);
  end if;
  current_revision := room_record.revision + 1;
  recovered_state := jsonb_set(recovered_state, '{serverRevision}', to_jsonb(current_revision), true);
  recovered_state := jsonb_set(recovered_state, '{rev}',
    to_jsonb(coalesce((room_record.state->>'rev')::bigint, 0) + 1), true);
  update public.bingo_rooms
  set state = recovered_state, revision = current_revision, host_seen_at = now(),
    host_recovery_attempts = 0, host_recovery_window_started_at = now(), host_recovery_locked_until = null
  where code = p_code returning state into recovered_state;
  return jsonb_build_object('ok', true, 'playerId', p_player_id,
    'revision', current_revision, 'state', recovered_state);
end;
$function$;

revoke all on function public.recover_bingo_host(text, text, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.recover_bingo_host(text, text, uuid, text, text) to service_role;
