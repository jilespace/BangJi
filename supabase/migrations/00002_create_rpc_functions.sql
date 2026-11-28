-- ============ update_profile ============
CREATE FUNCTION public.update_profile(p_nickname text, p_avatar text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  UPDATE public.profiles SET nickname = COALESCE(NULLIF(p_nickname, ''), '微信用户'), avatar = COALESCE(p_avatar, '') WHERE id = v_uid;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ============ get_active_room ============
CREATE FUNCTION public.get_active_room()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_room_id uuid; v_name text; v_code text;
BEGIN
  SELECT m.room_id, r.name, r.room_code INTO v_room_id, v_name, v_code
    FROM public.room_members m JOIN public.rooms r ON r.room_id = m.room_id
    WHERE m.openid = v_uid AND m.left_at IS NULL AND r.status = 'active'
    ORDER BY m.joined_at DESC LIMIT 1;
  IF v_room_id IS NULL THEN RETURN jsonb_build_object('ok', true, 'room_id', null);
  ELSE RETURN jsonb_build_object('ok', true, 'room_id', v_room_id, 'name', v_name, 'room_code', v_code);
  END IF;
END;
$$;

-- ============ create_room ============
CREATE FUNCTION public.create_room(p_name text, p_game_type text, p_denominations jsonb, p_proxy_mode boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_code text; v_room_id uuid; v_count int := 0;
BEGIN
  IF EXISTS (SELECT 1 FROM public.room_members m JOIN public.rooms r ON r.room_id=m.room_id
    WHERE m.openid=v_uid AND m.left_at IS NULL AND r.status='active') THEN
    RETURN jsonb_build_object('error','ALREADY_IN_ROOM');
  END IF;
  LOOP
    v_code := lpad((floor(random()*1000000))::int::text, 6, '0');
    v_count := v_count + 1;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.rooms WHERE room_code=v_code) OR v_count > 100;
  END LOOP;
  INSERT INTO public.rooms (room_code, name, game_type, owner_openid, denominations, proxy_mode)
    VALUES (v_code, COALESCE(NULLIF(p_name,''),'我的记分房间'), p_game_type, v_uid, p_denominations, COALESCE(p_proxy_mode,false))
    RETURNING room_id INTO v_room_id;
  INSERT INTO public.room_members (room_id, openid, role) VALUES (v_room_id, v_uid, 'owner');
  INSERT INTO public.rounds (room_id, round_no, status) VALUES (v_room_id, 1, 'betting');
  RETURN jsonb_build_object('ok', true, 'room_id', v_room_id, 'room_code', v_code);
END;
$$;

-- ============ join_room ============
CREATE FUNCTION public.join_room(p_room_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_count int; v_existing uuid;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE room_code = p_room_code;
  IF v_room IS NULL THEN RETURN jsonb_build_object('error','房间码不存在'); END IF;
  IF v_room.status = 'archived' THEN RETURN jsonb_build_object('error','ARCHIVED','room_id',v_room.room_id); END IF;
  SELECT m.room_id INTO v_existing FROM public.room_members m JOIN public.rooms r ON r.room_id=m.room_id
    WHERE m.openid=v_uid AND m.left_at IS NULL AND r.status='active' AND r.room_id<>v_room.room_id LIMIT 1;
  IF v_existing IS NOT NULL THEN RETURN jsonb_build_object('error','ALREADY_IN_ROOM','existing_room_id',v_existing); END IF;
  IF EXISTS (SELECT 1 FROM public.room_members WHERE room_id=v_room.room_id AND openid=v_uid AND left_at IS NULL) THEN
    RETURN jsonb_build_object('ok', true, 'room_id', v_room.room_id, 'room_code', v_room.room_code);
  END IF;
  SELECT count(*) INTO v_count FROM public.room_members WHERE room_id=v_room.room_id AND left_at IS NULL;
  IF v_count >= 20 THEN RETURN jsonb_build_object('error','房间已满'); END IF;
  IF v_room.status='dormant' THEN UPDATE public.rooms SET status='active' WHERE room_id=v_room.room_id; END IF;
  INSERT INTO public.room_members (room_id, openid, role) VALUES (v_room.room_id, v_uid, 'player');
  RETURN jsonb_build_object('ok', true, 'room_id', v_room.room_id, 'room_code', v_room.room_code);
END;
$$;

-- ============ place_bet ============
CREATE FUNCTION public.place_bet(p_room_id uuid, p_amount int, p_target uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_target uuid := COALESCE(p_target, v_uid);
BEGIN
  IF p_amount <= 0 OR p_amount > 10000 THEN RETURN jsonb_build_object('error','面额范围 1-10000'); END IF;
  SELECT * INTO v_room FROM public.rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_room IS NULL OR v_room.status <> 'active' THEN RETURN jsonb_build_object('error','房间不存在或已解散'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','你不在房间中'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=v_target AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','目标玩家不在房间中'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.rounds WHERE room_id=p_room_id AND round_no=v_room.round_no AND status='betting') THEN
    RETURN jsonb_build_object('error','本局已结算'); END IF;
  INSERT INTO public.bets (room_id, round_no, operator_openid, target_openid, amount)
    VALUES (p_room_id, v_room.round_no, v_uid, v_target, p_amount);
  UPDATE public.room_members SET round_bet = round_bet + p_amount, bet_count = bet_count + 1
    WHERE room_id=p_room_id AND openid=v_target;
  UPDATE public.rounds SET pot = pot + p_amount WHERE room_id=p_room_id AND round_no=v_room.round_no;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ============ delete_bet (within 10s) ============
CREATE FUNCTION public.delete_bet(p_bet_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_bet public.bets%ROWTYPE;
BEGIN
  SELECT * INTO v_bet FROM public.bets WHERE bet_id=p_bet_id FOR UPDATE;
  IF v_bet IS NULL THEN RETURN jsonb_build_object('error','下注不存在'); END IF;
  IF v_bet.operator_openid <> v_uid THEN RETURN jsonb_build_object('error','只能删除自己的下注'); END IF;
  IF v_bet.status <> 'active' THEN RETURN jsonb_build_object('error','下注已删除'); END IF;
  IF now() - v_bet.created_at > interval '10 seconds' THEN RETURN jsonb_build_object('error','已超过10秒，请走修正流程'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.rounds WHERE room_id=v_bet.room_id AND round_no=v_bet.round_no AND status='betting') THEN
    RETURN jsonb_build_object('error','本局已结算'); END IF;
  UPDATE public.bets SET status='deleted' WHERE bet_id=p_bet_id;
  UPDATE public.room_members SET round_bet = round_bet - v_bet.amount, bet_count = bet_count - 1
    WHERE room_id=v_bet.room_id AND openid=v_bet.target_openid;
  UPDATE public.rounds SET pot = pot - v_bet.amount WHERE room_id=v_bet.room_id AND round_no=v_bet.round_no;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ============ settle_round (caller = winner) ============
CREATE FUNCTION public.settle_round(p_room_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_round public.rounds%ROWTYPE;
  v_winner_bet int; v_pot int; v_net int;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_room IS NULL OR v_room.status <> 'active' THEN RETURN jsonb_build_object('error','房间不存在或已解散'); END IF;
  SELECT * INTO v_round FROM public.rounds WHERE room_id = p_room_id AND round_no = v_room.round_no FOR UPDATE;
  IF v_round IS NULL OR v_round.status <> 'betting' THEN RETURN jsonb_build_object('error','本局已结算，请刷新'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','你不在房间中'); END IF;

  v_pot := v_round.pot;
  IF v_pot = 0 THEN
    UPDATE public.rounds SET status='void', settled_by=v_uid, settled_at=now() WHERE room_id=p_room_id AND round_no=v_room.round_no;
  ELSE
    SELECT round_bet INTO v_winner_bet FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid;
    v_net := v_pot - v_winner_bet;
    UPDATE public.room_members SET total_score = total_score + v_net, win_rounds = win_rounds + 1, round_bet = 0
      WHERE room_id=p_room_id AND openid=v_uid;
    UPDATE public.room_members SET total_score = total_score - round_bet, lose_rounds = lose_rounds + 1, round_bet = 0
      WHERE room_id=p_room_id AND openid <> v_uid AND round_bet > 0;
    UPDATE public.room_members SET round_bet = 0 WHERE room_id=p_room_id AND round_bet > 0;
    UPDATE public.rounds SET status='settled', winner_openid=v_uid, settled_by=v_uid, settled_at=now()
      WHERE room_id=p_room_id AND round_no=v_room.round_no;
  END IF;

  UPDATE public.rooms SET round_no = round_no + 1 WHERE room_id = p_room_id;
  INSERT INTO public.rounds (room_id, round_no, status) VALUES (p_room_id, v_room.round_no + 1, 'betting');
  RETURN jsonb_build_object('ok', true, 'round_no', v_room.round_no, 'pot', v_pot, 'winner', v_uid);
END;
$$;

-- ============ undo_last_round (correction: revert last settled round to betting) ============
CREATE FUNCTION public.undo_last_round(p_room_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_round public.rounds%ROWTYPE;
  v_winner uuid; v_winner_bet int; v_pot int;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_room IS NULL THEN RETURN jsonb_build_object('error','房间不存在'); END IF;
  IF v_room.round_no <= 1 THEN RETURN jsonb_build_object('error','没有可撤销的上一局'); END IF;
  SELECT * INTO v_round FROM public.rounds WHERE room_id = p_room_id AND round_no = v_room.round_no - 1 FOR UPDATE;
  IF v_round IS NULL OR v_round.status NOT IN ('settled','void') THEN RETURN jsonb_build_object('error','没有可撤销的上一局'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','你不在房间中'); END IF;

  IF v_round.status='settled' AND v_round.pot > 0 THEN
    v_winner := v_round.winner_openid; v_pot := v_round.pot;
    SELECT COALESCE(sum(amount),0) INTO v_winner_bet FROM public.bets
      WHERE room_id=p_room_id AND round_no=v_round.round_no AND target_openid=v_winner AND status='active';
    UPDATE public.room_members SET total_score = total_score - (v_pot - v_winner_bet), win_rounds = win_rounds - 1
      WHERE room_id=p_room_id AND openid=v_winner;
    UPDATE public.room_members m SET
      round_bet = COALESCE((SELECT sum(amount) FROM public.bets b WHERE b.room_id=p_room_id AND b.round_no=v_round.round_no AND b.target_openid=m.openid AND b.status='active'),0),
      total_score = total_score + COALESCE((SELECT sum(amount) FROM public.bets b WHERE b.room_id=p_room_id AND b.round_no=v_round.round_no AND b.target_openid=m.openid AND b.status='active'),0),
      lose_rounds = lose_rounds - 1
      WHERE room_id=p_room_id AND openid<>v_winner AND round_bet=0 AND lose_rounds>0;
    UPDATE public.room_members SET round_bet = v_winner_bet WHERE room_id=p_room_id AND openid=v_winner;
  END IF;

  UPDATE public.rounds SET status='betting', winner_openid=NULL, settled_by=NULL, settled_at=NULL, revision=revision+1
    WHERE room_id=p_room_id AND round_no=v_round.round_no;
  DELETE FROM public.rounds WHERE room_id=p_room_id AND round_no=v_room.round_no;
  UPDATE public.rooms SET round_no = v_room.round_no - 1 WHERE room_id=p_room_id;
  RETURN jsonb_build_object('ok', true, 'round_no', v_round.round_no);
END;
$$;

-- ============ change_winner (correction: modify last round winner) ============
CREATE FUNCTION public.change_winner(p_room_id uuid, p_new_winner uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_round public.rounds%ROWTYPE;
  v_old uuid; v_pot int; v_old_bet int; v_new_bet int;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_room IS NULL THEN RETURN jsonb_build_object('error','房间不存在'); END IF;
  IF v_room.round_no <= 1 THEN RETURN jsonb_build_object('error','没有可修改的上一局'); END IF;
  SELECT * INTO v_round FROM public.rounds WHERE room_id = p_room_id AND round_no = v_room.round_no - 1 FOR UPDATE;
  IF v_round IS NULL OR v_round.status<>'settled' OR v_round.pot=0 THEN RETURN jsonb_build_object('error','上一局无可修改的结算'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','你不在房间中'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=p_new_winner AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','目标玩家不在房间中'); END IF;

  v_old := v_round.winner_openid; v_pot := v_round.pot;
  SELECT COALESCE(sum(amount),0) INTO v_old_bet FROM public.bets WHERE room_id=p_room_id AND round_no=v_round.round_no AND target_openid=v_old AND status='active';
  SELECT COALESCE(sum(amount),0) INTO v_new_bet FROM public.bets WHERE room_id=p_room_id AND round_no=v_round.round_no AND target_openid=p_new_winner AND status='active';

  UPDATE public.room_members SET total_score = total_score - (v_pot - v_old_bet), win_rounds = win_rounds - 1
    WHERE room_id=p_room_id AND openid=v_old;
  UPDATE public.room_members m SET
    total_score = total_score + COALESCE((SELECT sum(amount) FROM public.bets b WHERE b.room_id=p_room_id AND b.round_no=v_round.round_no AND b.target_openid=m.openid AND b.status='active'),0),
    lose_rounds = lose_rounds - 1
    WHERE room_id=p_room_id AND openid<>v_old AND round_bet=0 AND lose_rounds>0;
  UPDATE public.room_members m SET round_bet = COALESCE((SELECT sum(amount) FROM public.bets b WHERE b.room_id=p_room_id AND b.round_no=v_round.round_no AND b.target_openid=m.openid AND b.status='active'),0)
    WHERE room_id=p_room_id;

  UPDATE public.room_members SET total_score = total_score + (v_pot - v_new_bet), win_rounds = win_rounds + 1, round_bet = 0
    WHERE room_id=p_room_id AND openid=p_new_winner;
  UPDATE public.room_members SET total_score = total_score - round_bet, lose_rounds = lose_rounds + 1, round_bet = 0
    WHERE room_id=p_room_id AND openid<>p_new_winner AND round_bet > 0;
  UPDATE public.room_members SET round_bet = 0 WHERE room_id=p_room_id AND round_bet > 0;

  UPDATE public.rounds SET winner_openid=p_new_winner, settled_by=v_uid, settled_at=now(), revision=revision+1
    WHERE room_id=p_room_id AND round_no=v_round.round_no;
  RETURN jsonb_build_object('ok', true, 'new_winner', p_new_winner);
END;
$$;

-- ============ leave_room ============
CREATE FUNCTION public.leave_room(p_room_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_role public.member_role; v_others int;
BEGIN
  SELECT role INTO v_role FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid AND left_at IS NULL;
  IF v_role IS NULL THEN RETURN jsonb_build_object('error','你不在房间中'); END IF;
  IF v_role='owner' THEN
    SELECT count(*) INTO v_others FROM public.room_members WHERE room_id=p_room_id AND openid<>v_uid AND left_at IS NULL;
    IF v_others > 0 THEN RETURN jsonb_build_object('error','OWNER_MUST_TRANSFER'); END IF;
  END IF;
  UPDATE public.room_members SET left_at=now() WHERE room_id=p_room_id AND openid=v_uid;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ============ transfer_owner ============
CREATE FUNCTION public.transfer_owner(p_room_id uuid, p_new_owner uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid AND role='owner' AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','仅房主可操作'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=p_new_owner AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','目标玩家不在房间中'); END IF;
  UPDATE public.room_members SET role='player' WHERE room_id=p_room_id AND openid=v_uid;
  UPDATE public.room_members SET role='owner' WHERE room_id=p_room_id AND openid=p_new_owner;
  UPDATE public.rooms SET owner_openid=p_new_owner WHERE room_id=p_room_id;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ============ kick_member ============
CREATE FUNCTION public.kick_member(p_room_id uuid, p_target uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_target_bet int; v_p public.profiles%ROWTYPE;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid AND role='owner' AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','仅房主可操作'); END IF;
  SELECT round_bet INTO v_target_bet FROM public.room_members WHERE room_id=p_room_id AND openid=p_target AND left_at IS NULL;
  IF v_target_bet IS NULL THEN RETURN jsonb_build_object('error','目标玩家不在房间中'); END IF;
  IF v_target_bet > 0 THEN RETURN jsonb_build_object('error','该玩家本局有投入，不可移出'); END IF;
  SELECT * INTO v_p FROM public.profiles WHERE id=p_target;
  IF v_p.avatar <> '' OR v_p.nickname <> '微信用户' THEN
    RETURN jsonb_build_object('error','仅可移出未设置头像昵称的成员'); END IF;
  UPDATE public.room_members SET left_at=now() WHERE room_id=p_room_id AND openid=p_target;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- ============ archive_room ============
CREATE FUNCTION public.archive_room(p_room_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid AND role='owner' AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','仅房主可解散房间'); END IF;
  UPDATE public.rooms SET status='archived', archived_at=now() WHERE room_id=p_room_id;
  RETURN jsonb_build_object('ok', true);
END;
$$;