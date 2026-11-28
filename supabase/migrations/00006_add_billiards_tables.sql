-- rooms 表扩展台球专属字段
ALTER TABLE public.rooms
  ADD COLUMN card_face_value integer NOT NULL DEFAULT 10,
  ADD COLUMN game_points integer NOT NULL DEFAULT 1,
  ADD COLUMN surplus_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN surplus_ratio real NOT NULL DEFAULT 1,
  ADD COLUMN elastic_handicap_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN handicap_cap integer NOT NULL DEFAULT 2,
  ADD COLUMN team_scoring_mode text NOT NULL DEFAULT 'split';

-- matches 对局表（台球）
CREATE TABLE public.matches (
  room_id uuid NOT NULL REFERENCES public.rooms(room_id) ON DELETE CASCADE,
  match_no integer NOT NULL,
  mode text NOT NULL DEFAULT '1v1',
  side_a uuid[] NOT NULL DEFAULT '{}',
  side_b uuid[] NOT NULL DEFAULT '{}',
  static_handicap text NOT NULL DEFAULT '',
  static_handicap_value integer NOT NULL DEFAULT 0,
  breaker uuid,
  score_a integer NOT NULL DEFAULT 0,
  score_b integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'playing',
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, match_no)
);
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "matches_select_auth" ON public.matches FOR SELECT TO authenticated USING (true);

-- games 局表（台球）
CREATE TABLE public.games (
  room_id uuid NOT NULL REFERENCES public.rooms(room_id) ON DELETE CASCADE,
  match_no integer NOT NULL,
  game_no integer NOT NULL,
  winner_side text NOT NULL DEFAULT 'a',
  surplus_balls integer NOT NULL DEFAULT 0,
  cards numeric NOT NULL DEFAULT 0,
  handicap_snapshot jsonb,
  score_delta jsonb NOT NULL DEFAULT '{}'::jsonb,
  tea_amount integer NOT NULL DEFAULT 0,
  tea_to_openid uuid,
  tea_rule_snapshot jsonb,
  tea_actual integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'settled',
  settled_by uuid,
  settled_at timestamptz,
  revision integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, match_no, game_no)
);
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
CREATE POLICY "games_select_auth" ON public.games FOR SELECT TO authenticated USING (true);

CREATE INDEX idx_matches_room ON public.matches(room_id);
CREATE INDEX idx_games_room ON public.games(room_id);