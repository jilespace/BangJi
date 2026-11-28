-- ============ ENUM / TYPES ============
CREATE TYPE public.room_status AS ENUM ('active', 'dormant', 'archived');
CREATE TYPE public.round_status AS ENUM ('betting', 'settled', 'void');
CREATE TYPE public.member_role AS ENUM ('owner', 'player');
CREATE TYPE public.bet_status AS ENUM ('active', 'deleted');

-- ============ TABLES ============
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nickname text NOT NULL DEFAULT '微信用户',
  avatar text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.anon_credential_map (
  credential_id uuid PRIMARY KEY,
  auth_uid uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE
);

CREATE TABLE public.rooms (
  room_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code text UNIQUE NOT NULL,
  name text NOT NULL DEFAULT '我的记分房间',
  game_type text NOT NULL DEFAULT 'zjh',
  owner_openid uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
  denominations jsonb NOT NULL DEFAULT '[5,10,20,50,100]'::jsonb,
  proxy_mode boolean NOT NULL DEFAULT false,
  round_no integer NOT NULL DEFAULT 1,
  status public.room_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz
);

CREATE TABLE public.room_members (
  room_id uuid NOT NULL REFERENCES public.rooms(room_id) ON DELETE CASCADE,
  openid uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
  role public.member_role NOT NULL DEFAULT 'player',
  total_score integer NOT NULL DEFAULT 0,
  win_rounds integer NOT NULL DEFAULT 0,
  lose_rounds integer NOT NULL DEFAULT 0,
  round_bet integer NOT NULL DEFAULT 0,
  bet_count integer NOT NULL DEFAULT 0,
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  PRIMARY KEY (room_id, openid)
);

CREATE TABLE public.rounds (
  room_id uuid NOT NULL REFERENCES public.rooms(room_id) ON DELETE CASCADE,
  round_no integer NOT NULL,
  status public.round_status NOT NULL DEFAULT 'betting',
  winner_openid uuid REFERENCES public.profiles(id),
  pot integer NOT NULL DEFAULT 0,
  settled_by uuid REFERENCES public.profiles(id),
  settled_at timestamptz,
  revision integer NOT NULL DEFAULT 0,
  PRIMARY KEY (room_id, round_no)
);

CREATE TABLE public.bets (
  bet_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(room_id) ON DELETE CASCADE,
  round_no integer NOT NULL,
  operator_openid uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id),
  target_openid uuid NOT NULL REFERENCES public.profiles(id),
  amount integer NOT NULL,
  status public.bet_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(room_id) ON DELETE CASCADE,
  round_no integer NOT NULL,
  type text NOT NULL,
  applicant uuid REFERENCES public.profiles(id),
  approver uuid REFERENCES public.profiles(id),
  before jsonb,
  after jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_bets_room_round ON public.bets(room_id, round_no);
CREATE INDEX idx_room_members_openid ON public.room_members(openid);
CREATE INDEX idx_room_members_room ON public.room_members(room_id);
CREATE INDEX idx_rounds_room ON public.rounds(room_id);

-- ============ TRIGGER: sync auth.users -> profiles ============
CREATE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, nickname, avatar)
  VALUES (NEW.id, '微信用户', '');
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============ RLS ============
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.anon_credential_map ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.room_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.adjustments ENABLE ROW LEVEL SECURITY;

-- profiles: authenticated can read all (to show member info); update own
CREATE POLICY "profiles_select_authenticated" ON public.profiles
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- anon_credential_map: no client access (service-role only)
-- (no policies = denied for anon & authenticated)

-- rooms: authenticated can read all (join lookup + view)
CREATE POLICY "rooms_select_authenticated" ON public.rooms
  FOR SELECT TO authenticated USING (true);

-- room_members: authenticated can read all
CREATE POLICY "room_members_select_authenticated" ON public.room_members
  FOR SELECT TO authenticated USING (true);

-- rounds: authenticated can read all
CREATE POLICY "rounds_select_authenticated" ON public.rounds
  FOR SELECT TO authenticated USING (true);

-- bets: authenticated can read all
CREATE POLICY "bets_select_authenticated" ON public.bets
  FOR SELECT TO authenticated USING (true);

-- adjustments: authenticated can read all
CREATE POLICY "adjustments_select_authenticated" ON public.adjustments
  FOR SELECT TO authenticated USING (true);

-- ============ REALTIME ============
ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
ALTER PUBLICATION supabase_realtime ADD TABLE public.room_members;
ALTER PUBLICATION supabase_realtime ADD TABLE public.rounds;
ALTER PUBLICATION supabase_realtime ADD TABLE public.bets;

-- ============ STORAGE BUCKET for QR codes ============
INSERT INTO storage.buckets (id, name, public) VALUES ('qrcodes', 'qrcodes', true);
CREATE POLICY "qrcodes_public_read" ON storage.objects
  FOR SELECT TO authenticated, anon USING (bucket_id = 'qrcodes');