-- rooms 表新增感谢金配置字段
ALTER TABLE public.rooms ADD COLUMN tea_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.rooms ADD COLUMN tea_mode text NOT NULL DEFAULT 'ratio';
ALTER TABLE public.rooms ADD COLUMN tea_ratio integer NOT NULL DEFAULT 10;
ALTER TABLE public.rooms ADD COLUMN tea_fixed integer NOT NULL DEFAULT 10;
ALTER TABLE public.rooms ADD COLUMN tea_cap integer NOT NULL DEFAULT 100;
ALTER TABLE public.rooms ADD COLUMN tea_owner_openid uuid;
ALTER TABLE public.rooms ADD COLUMN tea_rule_version integer NOT NULL DEFAULT 1;

-- room_members 表新增感谢金累计字段
ALTER TABLE public.room_members ADD COLUMN tea_total integer NOT NULL DEFAULT 0;

-- rounds 表新增感谢金结算字段
ALTER TABLE public.rounds ADD COLUMN tea_amount integer NOT NULL DEFAULT 0;
ALTER TABLE public.rounds ADD COLUMN tea_to_openid uuid;
ALTER TABLE public.rounds ADD COLUMN tea_rule_snapshot jsonb;
ALTER TABLE public.rounds ADD COLUMN tea_actual integer NOT NULL DEFAULT 0;

-- 回填已有房间的 tea_owner_openid = owner_openid
UPDATE public.rooms SET tea_owner_openid = owner_openid WHERE tea_owner_openid IS NULL;