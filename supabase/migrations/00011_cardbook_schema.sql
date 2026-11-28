-- ============ 打牌记账：rooms 扩展字段（茶/饭 用 card_ 前缀避免与感谢金 tea_cap 冲突）============
ALTER TABLE public.rooms
  ADD COLUMN quick_amounts jsonb NOT NULL DEFAULT '[5,10,20,50,100]'::jsonb,
  ADD COLUMN card_tea_pct integer NOT NULL DEFAULT 0,
  ADD COLUMN card_tea_cap integer NOT NULL DEFAULT 50,
  ADD COLUMN card_tea_fund integer NOT NULL DEFAULT 0,
  ADD COLUMN card_tea_rule_version integer NOT NULL DEFAULT 1,
  ADD COLUMN agent_mode boolean NOT NULL DEFAULT false;

-- ============ transfers 转账流水表 ============
CREATE TABLE public.transfers (
  transfer_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(room_id) ON DELETE CASCADE,
  payer_openid uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
  payee_openid uuid NOT NULL REFERENCES public.profiles(id),
  amount integer NOT NULL,
  fee integer NOT NULL DEFAULT 0,
  payee_received integer NOT NULL DEFAULT 0,
  tea_rule_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  operator_openid uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by uuid REFERENCES public.profiles(id)
);
CREATE INDEX idx_transfers_room ON public.transfers(room_id, created_at DESC);

-- ============ tea_logs 茶/饭事件表 ============
CREATE TABLE public.tea_logs (
  log_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(room_id) ON DELETE CASCADE,
  type text NOT NULL,
  amount integer NOT NULL DEFAULT 0,
  actor_openid uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_tea_logs_room ON public.tea_logs(room_id, created_at DESC);

-- ============ RLS ============
ALTER TABLE public.transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tea_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "transfers_select_authenticated" ON public.transfers
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "tea_logs_select_authenticated" ON public.tea_logs
  FOR SELECT TO authenticated USING (true);

-- ============ REALTIME ============
ALTER PUBLICATION supabase_realtime ADD TABLE public.transfers;
ALTER PUBLICATION supabase_realtime ADD TABLE public.tea_logs;