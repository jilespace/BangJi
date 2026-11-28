DO $$
DECLARE
  v_game_points int := 1; v_surplus_enabled boolean := true; v_sr real := 1; v_fv int := 10;
  v_surplus int; v_cards numeric; v_winner_share numeric; v_loser_share numeric;
BEGIN
  -- 场景1: 1v1, 余球3, cards=1+3=4, 每人±4*10=±40
  v_surplus := 3;
  v_cards := v_game_points + (CASE WHEN v_surplus_enabled THEN v_surplus * v_sr ELSE 0 END);
  RAISE NOTICE '场景1 1v1 余球3: cards=%, 赢方+%, 输方-%', v_cards, v_cards*v_fv, v_cards*v_fv;

  -- 场景2: 2v2 split, 余球3, cards=4, winner_share=floor(2)=2, loser_share=ceil(2)=2
  v_winner_share := floor(v_cards / 2.0);
  v_loser_share := ceil(v_cards / 2.0);
  RAISE NOTICE '场景2 2v2 余球3: cards=%, 赢方各+%, 输方各-%', v_cards, v_winner_share*v_fv, v_loser_share*v_fv;

  -- 场景3: 2v2, game_points=2, 余球1, cards=3 (奇数), winner_share=floor(1.5)=1, loser_share=ceil(1.5)=2
  v_game_points := 2; v_surplus := 1;
  v_cards := v_game_points + v_surplus * v_sr;
  v_winner_share := floor(v_cards / 2.0);
  v_loser_share := ceil(v_cards / 2.0);
  RAISE NOTICE '场景3 2v2 局分2余球1(奇数): cards=%, 赢方各+%, 输方各-%', v_cards, v_winner_share*v_fv, v_loser_share*v_fv;

  -- 场景4: 余球关闭, cards=局分=1
  v_game_points := 1; v_surplus_enabled := false; v_surplus := 5;
  v_cards := v_game_points + (CASE WHEN v_surplus_enabled THEN v_surplus * v_sr ELSE 0 END);
  RAISE NOTICE '场景4 余球关闭: cards=% (应为1)', v_cards;
END $$;