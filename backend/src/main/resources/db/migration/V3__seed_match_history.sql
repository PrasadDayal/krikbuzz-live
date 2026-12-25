INSERT INTO match_history (match_id, title, team_a, team_b, team_a_score, team_b_score, result, finished_at)
VALUES
    ('demo', 'IND vs AUS — Live T20', 'IND', 'AUS', '186/5 (20.0)', '178/8 (20.0)', 'IND won by 8 run(s)', NOW() - INTERVAL '2 hours'),
    ('hist-1', 'ENG vs SA — T20 Series', 'ENG', 'SA', '174/6 (20.0)', '175/4 (18.5)', 'SA won by 6 wicket(s)', NOW() - INTERVAL '1 day'),
    ('hist-2', 'IND vs NZ — T20 Clash', 'IND', 'NZ', '202/4 (20.0)', '185/9 (20.0)', 'IND won by 17 run(s)', NOW() - INTERVAL '2 days'),
    ('hist-3', 'PAK vs AUS — T20 Night', 'PAK', 'AUS', '165/8 (20.0)', '168/3 (17.4)', 'AUS won by 7 wicket(s)', NOW() - INTERVAL '3 days');
