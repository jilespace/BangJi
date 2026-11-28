-- ============ 扩展 create_room 支持 cardbook 配置 ============
CREATE OR REPLACE FUNCTION public.create_room(
  p_name text, p_game_type text, p_denominations jsonb, p_proxy_mode boolean,
  p_tea_enabled boolean DEFAULT false, p_tea_mode text DEFAULT 'ratio'::text, p_tea_ratio integer DEFAULT 10,
  p_tea_fixed integer DEFAULT 10, p_tea_cap integer DEFAULT 100,
  p_card_face_value integer DEFAULT 10, p_game_points integer DEFAULT 1, p_surplus_enabled boolean DEFAULT true,
  p_surplus_ratio real DEFAULT 1, p_elastic_enabled boolean DEFAULT false, p_handicap_cap integer DEFAULT 2,
  p_quick_amounts jsonb DEFAULT '[5,10,20,50,100]'::jsonb, p_card_tea_pct integer DEFAULT 0, p_card_tea_cap integer DEFAULT 50, p_agent_mode boolean DEFAULT false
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
    card_face_value, game_points, surplus_enabled, surplus_ratio, elastic_handicap_enabled, handicap_cap,
    quick_amounts, card_tea_pct, card_tea_cap, agent_mode)
    VALUES (v_code, COALESCE(NULLIF(p_name,''),'我的记分房间'), p_game_type, v_uid, p_denominations, COALESCE(p_proxy_mode,false),
    COALESCE(p_tea_enabled,false), COALESCE(p_tea_mode,'ratio'), COALESCE(p_tea_ratio,10), COALESCE(p_tea_fixed,10), COALESCE(p_tea_cap,100), v_uid,
    COALESCE(p_card_face_value,10), COALESCE(p_game_points,1), COALESCE(p_surplus_enabled,true), COALESCE(p_surplus_ratio,1), COALESCE(p_elastic_enabled,false), COALESCE(p_handicap_cap,2),
    COALESCE(p_quick_amounts,'[5,10,20,50,100]'::jsonb), COALESCE(p_card_tea_pct,0), COALESCE(p_card_tea_cap,50), COALESCE(p_agent_mode,false))
    RETURNING room_id INTO v_room_id;
  INSERT INTO public.room_members (room_id, openid, role) VALUES (v_room_id, v_uid, 'owner');
  INSERT INTO public.rounds (room_id, round_no, status) VALUES (v_room_id, 1, 'betting');
  RETURN jsonb_build_object('ok', true, 'room_id', v_room_id, 'room_code', v_code);
END; $function$;

-- ============ create_transfer：转账事务三方入账 ============
CREATE OR REPLACE FUNCTION public.create_transfer(
  p_room_id uuid, p_payer_openid uuid, p_payee_openid uuid, p_amount integer, p_operator_openid uuid DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_fee int; v_received int; v_snapshot jsonb;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_room IS NULL THEN RETURN jsonb_build_object('error','房间不存在'); END IF;
  IF v_room.status <> 'active' THEN RETURN jsonb_build_object('error','房间已结束'); END IF;
  IF p_payer_openid = p_payee_openid THEN RETURN jsonb_build_object('error','不能转账给自己'); END IF;
  IF p_amount < 1 OR p_amount > 10000 THEN RETURN jsonb_build_object('error','金额范围 1-10000'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=p_payer_openid AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','付款人不在房间中'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=p_payee_openid AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','该成员已退出'); END IF;
  -- 茶饭扣除：从到账金额中扣除，向下取整
  IF v_room.card_tea_pct > 0 THEN
    v_fee := LEAST(FLOOR(p_amount * v_room.card_tea_pct / 100.0)::int, v_room.card_tea_cap);
  ELSE v_fee := 0; END IF;
  v_received := p_amount - v_fee;
  v_snapshot := jsonb_build_object('pct', v_room.card_tea_pct, 'cap', v_room.card_tea_cap, 'version', v_room.card_tea_rule_version);
  UPDATE public.room_members SET total_score = total_score - p_amount WHERE room_id=p_room_id AND openid=p_payer_openid;
  UPDATE public.room_members SET total_score = total_score + v_received WHERE room_id=p_room_id AND openid=p_payee_openid;
  IF v_fee > 0 THEN UPDATE public.rooms SET card_tea_fund = card_tea_fund + v_fee WHERE room_id=p_room_id; END IF;
  INSERT INTO public.transfers (room_id, payer_openid, payee_openid, amount, fee, payee_received, tea_rule_snapshot, operator_openid)
    VALUES (p_room_id, p_payer_openid, p_payee_openid, p_amount, v_fee, v_received, v_snapshot, COALESCE(p_operator_openid, v_uid));
  IF v_fee > 0 THEN
    INSERT INTO public.tea_logs (room_id, type, amount, actor_openid, detail)
      VALUES (p_room_id, 'deduct', v_fee, COALESCE(p_operator_openid, v_uid), jsonb_build_object('transfer_amount', p_amount, 'payer', p_payer_openid, 'payee', p_payee_openid));
  END IF;
  RETURN jsonb_build_object('ok', true, 'fee', v_fee, 'received', v_received);
END; $function$;

-- ============ revoke_transfer：撤销转账回滚三方账目 ============
CREATE OR REPLACE FUNCTION public.revoke_transfer(p_transfer_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_uid uuid := auth.uid(); v_t public.transfers%ROWTYPE; v_room public.rooms%ROWTYPE; v_is_owner boolean;
BEGIN
  SELECT * INTO v_t FROM public.transfers WHERE transfer_id = p_transfer_id FOR UPDATE;
  IF v_t IS NULL THEN RETURN jsonb_build_object('error','转账记录不存在'); END IF;
  IF v_t.status <> 'active' THEN RETURN jsonb_build_object('error','该笔已撤销'); END IF;
  SELECT * INTO v_room FROM public.rooms WHERE room_id = v_t.room_id;
  v_is_owner := (v_room.owner_openid = v_uid);
  -- 5 分钟内付款人可撤；超时仅房主可撤
  IF v_t.payer_openid <> v_uid AND NOT v_is_owner THEN
    RETURN jsonb_build_object('error','仅付款人或房主可撤销'); END IF;
  IF v_t.payer_openid <> v_uid AND (now() - v_t.created_at) > interval '5 minutes' AND NOT v_is_owner THEN
    RETURN jsonb_build_object('error','超过5分钟仅房主可撤销'); END IF;
  -- 回滚三方
  UPDATE public.room_members SET total_score = total_score + v_t.amount WHERE room_id=v_t.room_id AND openid=v_t.payer_openid;
  UPDATE public.room_members SET total_score = total_score - v_t.payee_received WHERE room_id=v_t.room_id AND openid=v_t.payee_openid;
  IF v_t.fee > 0 THEN UPDATE public.rooms SET card_tea_fund = card_tea_fund - v_t.fee WHERE room_id=v_t.room_id; END IF;
  UPDATE public.transfers SET status='revoked', revoked_at=now(), revoked_by=v_uid WHERE transfer_id=p_transfer_id;
  RETURN jsonb_build_object('ok', true);
END; $function$;

-- ============ tea_treat：请客清零基金 ============
CREATE OR REPLACE FUNCTION public.tea_treat(p_room_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_fund int;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_room IS NULL THEN RETURN jsonb_build_object('error','房间不存在'); END IF;
  IF v_room.owner_openid <> v_uid THEN RETURN jsonb_build_object('error','仅房主可操作'); END IF;
  v_fund := v_room.card_tea_fund;
  IF v_fund <= 0 THEN RETURN jsonb_build_object('error','基金为空'); END IF;
  INSERT INTO public.tea_logs (room_id, type, amount, actor_openid, detail)
    VALUES (p_room_id, 'treat', v_fund, v_uid, jsonb_build_object('before', v_fund));
  UPDATE public.rooms SET card_tea_fund = 0 WHERE room_id=p_room_id;
  RETURN jsonb_build_object('ok', true, 'amount', v_fund);
END; $function$;

-- ============ tea_transfer_out：基金转给成员 ============
CREATE OR REPLACE FUNCTION public.tea_transfer_out(p_room_id uuid, p_target_openid uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_fund int;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_room IS NULL THEN RETURN jsonb_build_object('error','房间不存在'); END IF;
  IF v_room.owner_openid <> v_uid THEN RETURN jsonb_build_object('error','仅房主可操作'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.room_members WHERE room_id=p_room_id AND openid=p_target_openid AND left_at IS NULL) THEN
    RETURN jsonb_build_object('error','成员不在房间中'); END IF;
  v_fund := v_room.card_tea_fund;
  IF v_fund <= 0 THEN RETURN jsonb_build_object('error','基金为空'); END IF;
  UPDATE public.room_members SET total_score = total_score + v_fund WHERE room_id=p_room_id AND openid=p_target_openid;
  INSERT INTO public.tea_logs (room_id, type, amount, actor_openid, detail)
    VALUES (p_room_id, 'transfer_out', v_fund, v_uid, jsonb_build_object('target', p_target_openid));
  UPDATE public.rooms SET card_tea_fund = 0 WHERE room_id=p_room_id;
  RETURN jsonb_build_object('ok', true, 'amount', v_fund);
END; $function$;

-- ============ update_cardbook_tea_rule：茶/饭规则变更（下一笔生效）============
CREATE OR REPLACE FUNCTION public.update_cardbook_tea_rule(
  p_room_id uuid, p_card_tea_pct integer, p_card_tea_cap integer
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE v_uid uuid := auth.uid(); v_room public.rooms%ROWTYPE; v_pct int; v_cap int;
BEGIN
  SELECT * INTO v_room FROM public.rooms WHERE room_id = p_room_id FOR UPDATE;
  IF v_room IS NULL THEN RETURN jsonb_build_object('error','房间不存在'); END IF;
  IF v_room.owner_openid <> v_uid THEN RETURN jsonb_build_object('error','仅房主可修改'); END IF;
  v_pct := GREATEST(0, LEAST(p_card_tea_pct, 30));
  v_cap := GREATEST(1, LEAST(p_card_tea_cap, 500));
  IF v_pct <> v_room.card_tea_pct OR v_cap <> v_room.card_tea_cap THEN
    INSERT INTO public.tea_logs (room_id, type, amount, actor_openid, detail)
      VALUES (p_room_id, 'rule_change', 0, v_uid, jsonb_build_object('old_pct', v_room.card_tea_pct, 'new_pct', v_pct, 'old_cap', v_room.card_tea_cap, 'new_cap', v_cap));
    UPDATE public.rooms SET card_tea_pct=v_pct, card_tea_cap=v_cap, card_tea_rule_version=card_tea_rule_version+1 WHERE room_id=p_room_id;
  END IF;
  RETURN jsonb_build_object('ok', true);
END; $function$;