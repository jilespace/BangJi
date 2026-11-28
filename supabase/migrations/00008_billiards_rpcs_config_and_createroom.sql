-- 更新台球专属配置（房主）
CREATE OR REPLACE FUNCTION public.update_billiards_config(
  p_room_id uuid, p_card_face_value integer, p_game_points integer, p_surplus_enabled boolean,
  p_surplus_ratio real, p_elastic_enabled boolean, p_handicap_cap integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_room IS NULL THEN RETURN jsonb_build_object('error','房间不存在'); END IF;
  IF v_room.owner_openid <> v_uid THEN RETURN jsonb_build_object('error','仅房主可修改配置'); END IF;
  IF p_card_face_value < 1 OR p_card_face_value > 100 THEN RETURN jsonb_build_object('error','牌面分值范围 1-100'); END IF;
  IF p_game_points < 1 OR p_game_points > 10 THEN RETURN jsonb_build_object('error','局分范围 1-10'); END IF;
  IF p_surplus_ratio NOT IN (0.5, 1) THEN RETURN jsonb_build_object('error','余球折算仅支持 0.5 或 1'); END IF;
  IF p_handicap_cap < 1 OR p_handicap_cap > 3 THEN RETURN jsonb_build_object('error','让尾封顶范围 1-3'); END IF;
  UPDATE public.rooms SET card_face_value=p_card_face_value, game_points=p_game_points, surplus_enabled=p_surplus_enabled,
    surplus_ratio=p_surplus_ratio, elastic_handicap_enabled=p_elastic_enabled, handicap_cap=p_handicap_cap
    WHERE room_id = p_room_id;
  RETURN jsonb_build_object('ok', true);
END; $function$;

-- 2v2 局间替换队员（房主）
CREATE OR REPLACE FUNCTION public.replace_billiards_player(
  p_room_id uuid, p_match_no integer, p_side text, p_old_openid uuid, p_new_openid uuid
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_match public.matches%ROWTYPE;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_room IS NULL THEN RETURN jsonb_build_object('error','房间不存在'); END IF;
  IF v_room.owner_openid <> v_uid THEN RETURN jsonb_build_object('error','仅房主可替换队员'); END IF;
  SELECT * INTO v_match FROM public.matches WHERE room_id = p_room_id AND match_no = p_match_no FOR UPDATE;
  IF v_match IS NULL OR v_match.status <> 'playing' THEN RETURN jsonb_build_object('error','对局已结束'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=p_new_openid AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','新队员不在房间中'); END IF;
  IF p_side = 'a' THEN
    IF NOT (p_old_openid = ANY(v_match.side_a)) THEN RETURN jsonb_build_object('error','该成员不在 A 队'); END IF;
    UPDATE public.matches SET side_a = array_replace(side_a, p_old_openid, p_new_openid) WHERE room_id=p_room_id AND match_no=p_match_no;
  ELSIF p_side = 'b' THEN
    IF NOT (p_old_openid = ANY(v_match.side_b)) THEN RETURN jsonb_build_object('error','该成员不在 B 队'); END IF;
    UPDATE public.matches SET side_b = array_replace(side_b, p_old_openid, p_new_openid) WHERE room_id=p_room_id AND match_no=p_match_no;
  ELSE RETURN jsonb_build_object('error','队伍参数错误'); END IF;
  RETURN jsonb_build_object('ok', true);
END; $function$;

-- 扩展 create_room 支持台球配置
CREATE OR REPLACE FUNCTION public.create_room(
  p_name text, p_game_type text, p_denominations jsonb, p_proxy_mode boolean,
  p_tea_enabled boolean DEFAULT false, p_tea_mode text DEFAULT 'ratio'::text, p_tea_ratio integer DEFAULT 10,
  p_tea_fixed integer DEFAULT 10, p_tea_cap integer DEFAULT 100,
  p_card_face_value integer DEFAULT 10, p_game_points integer DEFAULT 1, p_surplus_enabled boolean DEFAULT true,
  p_surplus_ratio real DEFAULT 1, p_elastic_enabled boolean DEFAULT false, p_handicap_cap integer DEFAULT 2
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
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
    tea_enabled, tea_mode, tea_ratio, tea_fixed, tea_cap, tea_owner_openid,
    card_face_value, game_points, surplus_enabled, surplus_ratio, elastic_handicap_enabled, handicap_cap)
    VALUES (v_code, COALESCE(NULLIF(p_name,''),'我的记分房间'), p_game_type, v_uid, p_denominations, COALESCE(p_proxy_mode,false),
    COALESCE(p_tea_enabled,false), COALESCE(p_tea_mode,'ratio'), COALESCE(p_tea_ratio,10), COALESCE(p_tea_fixed,10), COALESCE(p_tea_cap,100), v_uid,
    COALESCE(p_card_face_value,10), COALESCE(p_game_points,1), COALESCE(p_surplus_enabled,true), COALESCE(p_surplus_ratio,1), COALESCE(p_elastic_enabled,false), COALESCE(p_handicap_cap,2))
    RETURNING room_id INTO v_room_id;
  INSERT INTO public.room_members (room_id, openid, role) VALUES (v_room_id, v_uid, 'owner');
  INSERT INTO public.rounds (room_id, round_no, status) VALUES (v_room_id, 1, 'betting');
  RETURN jsonb_build_object('ok', true, 'room_id', v_room_id, 'room_code', v_code);
END; $function$;