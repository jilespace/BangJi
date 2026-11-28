-- 计算感谢金的辅助函数：根据房间规则与净赢、赢家、归属人，返回应收取的感谢金
CREATE OR REPLACE FUNCTION public.calc_tea(
  p_tea_enabled boolean, p_tea_mode text, p_tea_ratio int, p_tea_fixed int, p_tea_cap int,
  p_tea_owner uuid, p_net int, p_winner uuid
) RETURNS int LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE v_tea int := 0;
BEGIN
  IF p_tea_enabled AND p_net > 0 AND p_tea_owner IS NOT NULL AND p_winner <> p_tea_owner THEN
    IF p_tea_mode = 'fixed' THEN
      v_tea := LEAST(p_tea_fixed, p_net);
    ELSE
      v_tea := LEAST((floor(p_net * p_tea_ratio / 100.0))::int, p_tea_cap, p_net);
    END IF;
  END IF;
  RETURN v_tea;
END;
$$;

-- 结算：在事务内原子计算感谢金
CREATE OR REPLACE FUNCTION public.settle_round(p_room_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_round public.rounds%ROWTYPE;
  v_winner_bet int; v_pot int; v_net int; v_tea int; v_actual int; v_tea_owner uuid; v_note text := '';
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_room IS NULL OR v_room.status <> 'active' THEN RETURN jsonb_build_object('error','房间不存在或已解散'); END IF;
  SELECT * INTO v_round FROM public.rounds WHERE room_id = p_room_id AND round_no = v_room.round_no FOR UPDATE;
  IF v_round IS NULL OR v_round.status <> 'betting' THEN RETURN jsonb_build_object('error','本局已结算，请刷新'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','你不在房间中'); END IF;

  v_pot := v_round.pot;
  v_tea := 0; v_actual := 0; v_tea_owner := NULL;
  IF v_pot = 0 THEN
    UPDATE public.rounds SET status='void', settled_by=v_uid, settled_at=now() WHERE room_id=p_room_id AND round_no=v_room.round_no;
  ELSE
    SELECT round_bet INTO v_winner_bet FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid;
    v_net := v_pot - v_winner_bet;
    v_tea_owner := v_room.tea_owner_openid;
    v_tea := public.calc_tea(v_room.tea_enabled, v_room.tea_mode, v_room.tea_ratio, v_room.tea_fixed, v_room.tea_cap, v_tea_owner, v_net, v_uid);
    v_actual := v_net - v_tea;
    IF v_room.tea_enabled AND v_net > 0 THEN
      IF v_tea_owner IS NOT NULL AND v_uid = v_tea_owner THEN v_note := '你是归属人，本局免收感谢金';
      ELSIF v_tea = v_net AND v_tea > 0 THEN v_note := '净赢不足，感谢金按净赢收取';
      END IF;
    END IF;
    UPDATE public.room_members SET total_score = total_score + v_actual, win_rounds = win_rounds + 1, round_bet = 0
      WHERE room_id=p_room_id AND openid=v_uid;
    UPDATE public.room_members SET total_score = total_score - round_bet, lose_rounds = lose_rounds + 1, round_bet = 0
      WHERE room_id=p_room_id AND openid <> v_uid AND round_bet > 0;
    UPDATE public.room_members SET round_bet = 0 WHERE room_id=p_room_id AND round_bet > 0;
    IF v_tea > 0 AND v_tea_owner IS NOT NULL THEN
      UPDATE public.room_members SET tea_total = tea_total + v_tea WHERE room_id=p_room_id AND openid=v_tea_owner;
    END IF;
    UPDATE public.rounds SET status='settled', winner_openid=v_uid, settled_by=v_uid, settled_at=now(),
      tea_amount=v_tea, tea_to_openid=v_tea_owner, tea_actual=v_actual,
      tea_rule_snapshot=jsonb_build_object('mode', v_room.tea_mode, 'ratio', v_room.tea_ratio, 'fixed', v_room.tea_fixed, 'cap', v_room.tea_cap, 'owner', v_tea_owner, 'enabled', v_room.tea_enabled)
      WHERE room_id=p_room_id AND round_no=v_room.round_no;
  END IF;

  UPDATE public.rooms SET round_no = round_no + 1 WHERE room_id = p_room_id;
  INSERT INTO public.rounds (room_id, round_no, status) VALUES (p_room_id, v_room.round_no + 1, 'betting');
  RETURN jsonb_build_object('ok', true, 'round_no', v_room.round_no, 'pot', v_pot, 'winner', v_uid, 'net', v_net, 'tea', v_tea, 'tea_owner', v_tea_owner, 'note', v_note);
END;
$$;

-- 撤销上一局：回滚赢家分值（按实际入账）与归属人 tea_total
CREATE OR REPLACE FUNCTION public.undo_last_round(p_room_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_round public.rounds%ROWTYPE;
  v_winner uuid; v_winner_bet int; v_pot int; v_tea int; v_tea_owner uuid; v_actual int;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_room IS NULL THEN RETURN jsonb_build_object('error','房间不存在'); END IF;
  IF v_room.round_no <= 1 THEN RETURN jsonb_build_object('error','没有可撤销的上一局'); END IF;
  SELECT * INTO v_round FROM public.rounds WHERE room_id = p_room_id AND round_no = v_room.round_no - 1 FOR UPDATE;
  IF v_round IS NULL OR v_round.status NOT IN ('settled','void') THEN RETURN jsonb_build_object('error','没有可撤销的上一局'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','你不在房间中'); END IF;

  IF v_round.status='settled' AND v_round.pot > 0 THEN
    v_winner := v_round.winner_openid; v_pot := v_round.pot; v_tea := v_round.tea_amount; v_tea_owner := v_round.tea_to_openid; v_actual := v_round.tea_actual;
    SELECT COALESCE(sum(amount),0) INTO v_winner_bet FROM public.bets
      WHERE room_id=p_room_id AND round_no=v_round.round_no AND target_openid=v_winner AND status='active';
    UPDATE public.room_members SET total_score = total_score - v_actual, win_rounds = win_rounds - 1
      WHERE room_id=p_room_id AND openid=v_winner;
    UPDATE public.room_members m SET
      round_bet = COALESCE((SELECT sum(amount) FROM public.bets b WHERE b.room_id=p_room_id AND b.round_no=v_round.round_no AND b.target_openid=m.openid AND b.status='active'),0),
      total_score = total_score + COALESCE((SELECT sum(amount) FROM public.bets b WHERE b.room_id=p_room_id AND b.round_no=v_round.round_no AND b.target_openid=m.openid AND b.status='active'),0),
      lose_rounds = lose_rounds - 1
      WHERE room_id=p_room_id AND openid<>v_winner AND round_bet=0 AND lose_rounds>0;
    UPDATE public.room_members SET round_bet = v_winner_bet WHERE room_id=p_room_id AND openid=v_winner;
    IF v_tea > 0 AND v_tea_owner IS NOT NULL THEN
      UPDATE public.room_members SET tea_total = tea_total - v_tea WHERE room_id=p_room_id AND openid=v_tea_owner;
    END IF;
  END IF;

  UPDATE public.rounds SET status='betting', winner_openid=NULL, settled_by=NULL, settled_at=NULL, tea_amount=0, tea_to_openid=NULL, tea_actual=0, tea_rule_snapshot=NULL, revision=revision+1
    WHERE room_id=p_room_id AND round_no=v_round.round_no;
  DELETE FROM public.rounds WHERE room_id=p_room_id AND round_no=v_room.round_no;
  UPDATE public.rooms SET round_no = v_room.round_no - 1 WHERE room_id = p_room_id;
  RETURN jsonb_build_object('ok', true, 'round_no', v_round.round_no);
END;
$$;

-- 修改本局赢家：按新赢家重新计算感谢金，差值在归属人 tea_total 间增减
CREATE OR REPLACE FUNCTION public.change_winner(p_room_id uuid, p_new_winner uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_round public.rounds%ROWTYPE;
  v_old uuid; v_pot int; v_old_bet int; v_new_bet int; v_net int;
  v_tea_old int; v_tea_new int; v_actual_old int; v_actual_new int; v_tea_owner uuid;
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

  v_old := v_round.winner_openid; v_pot := v_round.pot; v_tea_old := v_round.tea_amount; v_actual_old := v_round.tea_actual; v_tea_owner := v_round.tea_to_openid;
  SELECT COALESCE(sum(amount),0) INTO v_old_bet FROM public.bets WHERE room_id=p_room_id AND round_no=v_round.round_no AND target_openid=v_old AND status='active';
  SELECT COALESCE(sum(amount),0) INTO v_new_bet FROM public.bets WHERE room_id=p_room_id AND round_no=v_round.round_no AND target_openid=p_new_winner AND status='active';
  v_net := v_pot - v_new_bet;
  v_tea_new := public.calc_tea(v_room.tea_enabled, v_room.tea_mode, v_room.tea_ratio, v_room.tea_fixed, v_room.tea_cap, v_tea_owner, v_net, p_new_winner);
  v_actual_new := v_net - v_tea_new;

  UPDATE public.room_members SET total_score = total_score - v_actual_old, win_rounds = win_rounds - 1
    WHERE room_id=p_room_id AND openid=v_old;
  UPDATE public.room_members m SET
    total_score = total_score + COALESCE((SELECT sum(amount) FROM public.bets b WHERE b.room_id=p_room_id AND b.round_no=v_round.round_no AND b.target_openid=m.openid AND b.status='active'),0),
    lose_rounds = lose_rounds - 1
    WHERE room_id=p_room_id AND openid<>v_old AND round_bet=0 AND lose_rounds>0;
  UPDATE public.room_members m SET round_bet = COALESCE((SELECT sum(amount) FROM public.bets b WHERE b.room_id=p_room_id AND b.round_no=v_round.round_no AND b.target_openid=m.openid AND b.status='active'),0)
    WHERE room_id=p_room_id;

  UPDATE public.room_members SET total_score = total_score + v_actual_new, win_rounds = win_rounds + 1, round_bet = 0
    WHERE room_id=p_room_id AND openid=p_new_winner;
  UPDATE public.room_members SET total_score = total_score - round_bet, lose_rounds = lose_rounds + 1, round_bet = 0
    WHERE room_id=p_room_id AND openid<>p_new_winner AND round_bet > 0;
  UPDATE public.room_members SET round_bet = 0 WHERE room_id=p_room_id AND round_bet > 0;

  IF v_tea_owner IS NOT NULL AND v_tea_new <> v_tea_old THEN
    UPDATE public.room_members SET tea_total = tea_total + (v_tea_new - v_tea_old) WHERE room_id=p_room_id AND openid=v_tea_owner;
  END IF;

  UPDATE public.rounds SET winner_openid=p_new_winner, settled_by=v_uid, settled_at=now(), tea_amount=v_tea_new, tea_actual=v_actual_new, revision=revision+1
    WHERE room_id=p_room_id AND round_no=v_round.round_no;
  RETURN jsonb_build_object('ok', true, 'new_winner', p_new_winner, 'tea', v_tea_new, 'tea_owner', v_tea_owner);
END;
$$;

-- 转让房主：可选将感谢金归属人跟随变更
CREATE OR REPLACE FUNCTION public.transfer_owner(p_room_id uuid, p_new_owner uuid, p_move_tea_owner boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_uid uuid := auth.uid(); v_tea_owner uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid AND role='owner' AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','仅房主可操作'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=p_new_owner AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','目标玩家不在房间中'); END IF;
  UPDATE public.room_members SET role='player' WHERE room_id=p_room_id AND openid=v_uid;
  UPDATE public.room_members SET role='owner' WHERE room_id=p_room_id AND openid=p_new_owner;
  SELECT tea_owner_openid INTO v_tea_owner FROM public.rooms WHERE room_id=p_room_id;
  IF p_move_tea_owner AND v_tea_owner = v_uid THEN
    UPDATE public.rooms SET owner_openid=p_new_owner, tea_owner_openid=p_new_owner WHERE room_id=p_room_id;
  ELSE
    UPDATE public.rooms SET owner_openid=p_new_owner WHERE room_id=p_room_id;
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 更新感谢金规则（仅房主）
CREATE OR REPLACE FUNCTION public.update_tea_rule(
  p_room_id uuid, p_enabled boolean, p_mode text, p_ratio int, p_fixed int, p_cap int, p_owner uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid AND role='owner' AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','仅房主可操作');
  END IF;
  IF p_mode NOT IN ('ratio','fixed') THEN
    RETURN jsonb_build_object('error','收取模式无效');
  END IF;
  IF p_enabled THEN
    IF p_mode='ratio' AND (p_ratio < 1 OR p_ratio > 20) THEN
      RETURN jsonb_build_object('error','比例需在1%-20%之间');
    END IF;
    IF p_mode='fixed' AND (p_fixed < 1 OR p_fixed > 200) THEN
      RETURN jsonb_build_object('error','固定值需在1-200之间');
    END IF;
    IF p_cap < 1 OR p_cap > 500 THEN
      RETURN jsonb_build_object('error','封顶需在1-500之间');
    END IF;
    IF p_owner IS NULL OR NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=p_owner AND left_at IS NULL) THEN
      RETURN jsonb_build_object('error','归属人不在房间中');
    END IF;
  END IF;
  UPDATE public.rooms SET tea_enabled=p_enabled, tea_mode=p_mode, tea_ratio=p_ratio, tea_fixed=p_fixed, tea_cap=p_cap,
    tea_owner_openid = CASE WHEN p_enabled THEN p_owner ELSE tea_owner_openid END,
    tea_rule_version = tea_rule_version + 1
    WHERE room_id = p_room_id;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 创建房间：支持感谢金初始配置
DROP FUNCTION IF EXISTS public.create_room(text, text, jsonb, boolean);
CREATE OR REPLACE FUNCTION public.create_room(
  p_name text, p_game_type text, p_denominations jsonb, p_proxy_mode boolean,
  p_tea_enabled boolean DEFAULT false, p_tea_mode text DEFAULT 'ratio',
  p_tea_ratio int DEFAULT 10, p_tea_fixed int DEFAULT 10, p_tea_cap int DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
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
  INSERT INTO public.rooms (room_code, name, game_type, owner_openid, denominations, proxy_mode,
    tea_enabled, tea_mode, tea_ratio, tea_fixed, tea_cap, tea_owner_openid)
    VALUES (v_code, COALESCE(NULLIF(p_name,''),'我的记分房间'), p_game_type, v_uid, p_denominations, COALESCE(p_proxy_mode,false),
    COALESCE(p_tea_enabled,false), COALESCE(p_tea_mode,'ratio'), COALESCE(p_tea_ratio,10), COALESCE(p_tea_fixed,10), COALESCE(p_tea_cap,100), v_uid)
    RETURNING room_id INTO v_room_id;
  INSERT INTO public.room_members (room_id, openid, role) VALUES (v_room_id, v_uid, 'owner');
  INSERT INTO public.rounds (room_id, round_no, status) VALUES (v_room_id, 1, 'betting');
  RETURN jsonb_build_object('ok', true, 'room_id', v_room_id, 'room_code', v_code);
END;
$$;