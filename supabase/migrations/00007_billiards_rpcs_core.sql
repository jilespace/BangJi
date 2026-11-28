-- 开新对局（场）
CREATE OR REPLACE FUNCTION public.create_billiards_match(
  p_room_id uuid, p_mode text, p_side_a uuid[], p_side_b uuid[],
  p_static_handicap text DEFAULT '', p_static_value integer DEFAULT 0, p_breaker uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_match_no int;
  v_a uuid[] := COALESCE(p_side_a,'{}'); v_b uuid[] := COALESCE(p_side_b,'{}');
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_room IS NULL OR v_room.game_type <> 'billiards8' THEN RETURN jsonb_build_object('error','房间不存在或非台球房间'); END IF;
  IF v_room.status <> 'active' THEN RETURN jsonb_build_object('error','房间已解散'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','你不在房间中'); END IF;
  IF EXISTS (SELECT 1 FROM public.matches WHERE room_id=p_room_id AND status='playing') THEN
    RETURN jsonb_build_object('error','当前已有进行中的对局，请先结束本场'); END IF;
  IF p_mode = '1v1' THEN
    IF array_length(v_a,1) <> 1 OR array_length(v_b,1) <> 1 THEN RETURN jsonb_build_object('error','1v1 每方需 1 人'); END IF;
  ELSIF p_mode = '2v2' THEN
    IF array_length(v_a,1) <> 2 OR array_length(v_b,1) <> 2 THEN RETURN jsonb_build_object('error','2v2 每队需 2 人'); END IF;
  ELSE RETURN jsonb_build_object('error','对局模式错误'); END IF;
  IF v_a && v_b THEN RETURN jsonb_build_object('error','双方不能有重复成员'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members m WHERE m.room_id=p_room_id AND m.openid=ANY(v_a) AND m.left_at IS NULL) THEN
    RETURN jsonb_build_object('error','A方成员不在房间中'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members m WHERE m.room_id=p_room_id AND m.openid=ANY(v_b) AND m.left_at IS NULL) THEN
    RETURN jsonb_build_object('error','B方成员不在房间中'); END IF;

  SELECT COALESCE(MAX(match_no),0)+1 INTO v_match_no FROM public.matches WHERE room_id=p_room_id;
  INSERT INTO public.matches (room_id, match_no, mode, side_a, side_b, static_handicap, static_handicap_value, breaker)
    VALUES (p_room_id, v_match_no, p_mode, v_a, v_b, COALESCE(NULLIF(p_static_handicap,''),''), COALESCE(p_static_value,0), p_breaker);
  RETURN jsonb_build_object('ok', true, 'match_no', v_match_no);
END; $function$;

-- 结算一局
CREATE OR REPLACE FUNCTION public.settle_billiards_game(
  p_room_id uuid, p_match_no integer, p_winner_side text, p_surplus_balls integer, p_settled_by uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_match public.matches%ROWTYPE;
  v_game_no int; v_gp int; v_se boolean; v_sr real; v_fv int; v_tsm text;
  v_cards numeric; v_winner uuid[]; v_loser uuid[]; v_delta jsonb := '{}'::jsonb;
  v_share numeric; v_loser_share numeric; v_winner_share numeric; v_oid uuid;
  v_tea int := 0; v_tea_owner uuid; v_net int; v_actual int; v_note text := '';
  v_handicap jsonb; v_cur_handicap int;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_room IS NULL OR v_room.status <> 'active' THEN RETURN jsonb_build_object('error','房间不存在或已解散'); END IF;
  SELECT * INTO v_match FROM public.matches WHERE room_id = p_room_id AND match_no = p_match_no FOR UPDATE;
  IF v_match IS NULL OR v_match.status <> 'playing' THEN RETURN jsonb_build_object('error','对局已结束，请刷新'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','你不在房间中'); END IF;
  IF p_winner_side NOT IN ('a','b') THEN RETURN jsonb_build_object('error','赢方参数错误'); END IF;
  IF p_surplus_balls < 0 OR p_surplus_balls > 7 THEN RETURN jsonb_build_object('error','余球范围为 0-7'); END IF;

  v_gp := v_room.game_points; v_se := v_room.surplus_enabled; v_sr := v_room.surplus_ratio; v_fv := v_room.card_face_value; v_tsm := v_room.team_scoring_mode;
  v_cards := v_gp + (CASE WHEN v_se THEN p_surplus_balls * v_sr ELSE 0 END);

  IF p_winner_side = 'a' THEN v_winner := v_match.side_a; v_loser := v_match.side_b;
  ELSE v_winner := v_match.side_b; v_loser := v_match.side_a; END IF;

  IF v_tsm = 'split' AND v_match.mode = '2v2' THEN
    v_winner_share := floor(v_cards / 2.0);
    v_loser_share := ceil(v_cards / 2.0);
    FOREACH v_oid IN ARRAY v_winner LOOP
      v_delta := v_delta || jsonb_build_object(v_oid::text, (v_winner_share * v_fv)::int);
    END LOOP;
    FOREACH v_oid IN ARRAY v_loser LOOP
      v_delta := v_delta || jsonb_build_object(v_oid::text, (-(v_loser_share) * v_fv)::int);
    END LOOP;
  ELSE
    FOREACH v_oid IN ARRAY v_winner LOOP
      v_delta := v_delta || jsonb_build_object(v_oid::text, (v_cards * v_fv)::int);
    END LOOP;
    FOREACH v_oid IN ARRAY v_loser LOOP
      v_delta := v_delta || jsonb_build_object(v_oid::text, (-(v_cards) * v_fv)::int);
    END LOOP;
  END IF;

  -- 感谢金：基于赢方净赢分值
  v_tea_owner := v_room.tea_owner_openid;
  v_net := (v_cards * v_fv)::int;
  IF v_tea_owner IS NOT NULL AND v_tea_owner = ANY(v_winner) THEN
    v_tea := 0; v_note := '赢方为归属人，本局免收感谢金';
  ELSE
    v_tea := public.calc_tea(v_room.tea_enabled, v_room.tea_mode, v_room.tea_ratio, v_room.tea_fixed, v_room.tea_cap, v_tea_owner, v_net, COALESCE(v_winner[1], v_uid));
    IF v_room.tea_enabled AND v_net > 0 THEN
      IF v_tea = v_net AND v_tea > 0 THEN v_note := '净赢不足，感谢金按净赢收取'; END IF;
    END IF;
  END IF;
  v_actual := v_net - v_tea;
  IF v_tea > 0 THEN
    v_delta := jsonb_set(v_delta, v_winner[1]::text, to_jsonb((v_delta->>v_winner[1]::text)::int - v_tea));
  END IF;

  -- 写入成员累计分
  FOREACH v_oid IN ARRAY v_winner LOOP
    UPDATE public.room_members SET total_score = total_score + (v_delta->>v_oid::text)::int,
      win_rounds = win_rounds + 1 WHERE room_id=p_room_id AND openid=v_oid;
  END LOOP;
  FOREACH v_oid IN ARRAY v_loser LOOP
    UPDATE public.room_members SET total_score = total_score + (v_delta->>v_oid::text)::int,
      lose_rounds = lose_rounds + 1 WHERE room_id=p_room_id AND openid=v_oid;
  END LOOP;
  IF v_tea > 0 AND v_tea_owner IS NOT NULL THEN
    UPDATE public.room_members SET tea_total = tea_total + v_tea WHERE room_id=p_room_id AND openid=v_tea_owner;
  END IF;

  -- 弹性让尾快照
  v_cur_handicap := 0;
  IF v_room.elastic_handicap_enabled THEN
    v_cur_handicap := LEAST(ABS(v_match.score_a - v_match.score_b), v_room.handicap_cap);
  END IF;
  v_handicap := jsonb_build_object('elastic_enabled', v_room.elastic_handicap_enabled, 'cap', v_room.handicap_cap,
    'current_handicap', v_cur_handicap, 'game_points', v_gp, 'surplus_ratio', v_sr, 'card_face_value', v_fv, 'surplus_enabled', v_se);

  SELECT COALESCE(MAX(game_no),0)+1 INTO v_game_no FROM public.games WHERE room_id=p_room_id AND match_no=p_match_no;
  INSERT INTO public.games (room_id, match_no, game_no, winner_side, surplus_balls, cards, handicap_snapshot, score_delta,
    tea_amount, tea_to_openid, tea_rule_snapshot, tea_actual, settled_by, settled_at)
    VALUES (p_room_id, p_match_no, v_game_no, p_winner_side, p_surplus_balls, v_cards, v_handicap, v_delta,
      v_tea, v_tea_owner, jsonb_build_object('mode', v_room.tea_mode, 'ratio', v_room.tea_ratio, 'fixed', v_room.tea_fixed, 'cap', v_room.tea_cap, 'owner', v_tea_owner, 'enabled', v_room.tea_enabled),
      v_actual, p_settled_by, now());

  IF p_winner_side = 'a' THEN
    UPDATE public.matches SET score_a = score_a + 1 WHERE room_id=p_room_id AND match_no=p_match_no;
  ELSE
    UPDATE public.matches SET score_b = score_b + 1 WHERE room_id=p_room_id AND match_no=p_match_no;
  END IF;

  RETURN jsonb_build_object('ok', true, 'game_no', v_game_no, 'winner_side', p_winner_side, 'cards', v_cards,
    'score_delta', v_delta, 'tea', v_tea, 'tea_owner', v_tea_owner, 'tea_actual', v_actual, 'note', v_note, 'net', v_net);
END; $function$;

-- 撤销上一局
CREATE OR REPLACE FUNCTION public.undo_last_billiards_game(p_room_id uuid, p_match_no integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_match public.matches%ROWTYPE; v_game public.games%ROWTYPE;
  v_oid uuid; v_delta jsonb; v_tea int; v_tea_owner uuid;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_room IS NULL THEN RETURN jsonb_build_object('error','房间不存在'); END IF;
  SELECT * INTO v_match FROM public.matches WHERE room_id = p_room_id AND match_no = p_match_no FOR UPDATE;
  IF v_match IS NULL OR v_match.status <> 'playing' THEN RETURN jsonb_build_object('error','对局已结束'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','你不在房间中'); END IF;
  SELECT * INTO v_game FROM public.games WHERE room_id = p_room_id AND match_no = p_match_no
    AND game_no = (SELECT MAX(game_no) FROM public.games WHERE room_id=p_room_id AND match_no=p_match_no) FOR UPDATE;
  IF v_game IS NULL OR v_game.status <> 'settled' THEN RETURN jsonb_build_object('error','没有可撤销的上一局'); END IF;

  v_delta := v_game.score_delta; v_tea := v_game.tea_amount; v_tea_owner := v_game.tea_to_openid;
  FOR v_oid IN SELECT jsonb_object_keys(v_delta) LOOP
    UPDATE public.room_members SET total_score = total_score - (v_delta->>v_oid)::int WHERE room_id=p_room_id AND openid=v_oid::uuid;
  END LOOP;
  IF v_tea > 0 AND v_tea_owner IS NOT NULL THEN
    UPDATE public.room_members SET tea_total = tea_total - v_tea WHERE room_id=p_room_id AND openid=v_tea_owner;
  END IF;
  IF v_game.winner_side = 'a' THEN
    UPDATE public.matches SET score_a = score_a - 1 WHERE room_id=p_room_id AND match_no=p_match_no;
    UPDATE public.room_members SET win_rounds = win_rounds - 1 WHERE room_id=p_room_id AND openid=ANY(v_match.side_a) AND win_rounds>0;
    UPDATE public.room_members SET lose_rounds = lose_rounds - 1 WHERE room_id=p_room_id AND openid=ANY(v_match.side_b) AND lose_rounds>0;
  ELSE
    UPDATE public.matches SET score_b = score_b - 1 WHERE room_id=p_room_id AND match_no=p_match_no;
    UPDATE public.room_members SET win_rounds = win_rounds - 1 WHERE room_id=p_room_id AND openid=ANY(v_match.side_b) AND win_rounds>0;
    UPDATE public.room_members SET lose_rounds = lose_rounds - 1 WHERE room_id=p_room_id AND openid=ANY(v_match.side_a) AND lose_rounds>0;
  END IF;
  UPDATE public.games SET status='void', revision=revision+1 WHERE room_id=p_room_id AND match_no=p_match_no AND game_no=v_game.game_no;
  RETURN jsonb_build_object('ok', true, 'game_no', v_game.game_no);
END; $function$;

-- 结束本场
CREATE OR REPLACE FUNCTION public.finish_billiards_match(p_room_id uuid, p_match_no integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_match public.matches%ROWTYPE;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_room IS NULL THEN RETURN jsonb_build_object('error','房间不存在'); END IF;
  SELECT * INTO v_match FROM public.matches WHERE room_id = p_room_id AND match_no = p_match_no FOR UPDATE;
  IF v_match IS NULL OR v_match.status <> 'playing' THEN RETURN jsonb_build_object('error','对局已结束'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=v_uid AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','你不在房间中'); END IF;
  UPDATE public.matches SET status='finished', finished_at=now() WHERE room_id=p_room_id AND match_no=p_match_no;
  RETURN jsonb_build_object('ok', true, 'match_no', p_match_no);
END; $function$;