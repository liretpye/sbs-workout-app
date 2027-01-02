-- Partner's 2-day program. Replace <partner-user-id> with her user id (run once).
insert into routine_exercises (user_id, day, position, name, kind, sets, rep_min, rep_max, rep_unit, target, increment) values
  ('<partner-user-id>', 1, 1, 'Back squat',             'weighted',   3, 4,  6,  'reps',      'RPE 7–8',           5),
  ('<partner-user-id>', 1, 2, 'Bench press',            'weighted',   3, 4,  6,  'reps',      'RPE 7–8',           2.5),
  ('<partner-user-id>', 1, 3, 'Barbell hip thrust',     'weighted',   3, 8,  10, 'reps',      'RPE 8–9',           5),
  ('<partner-user-id>', 1, 4, 'Barbell reverse lunges', 'weighted',   2, 8,  8,  'reps/leg',  'RPE 7–8',           5),
  ('<partner-user-id>', 1, 5, 'Negative pull-ups',      'negative',   2, 2,  2,  'reps',      'Timed progression', 0),
  ('<partner-user-id>', 1, 6, 'Turkish get-ups',        'controlled', 2, 2,  2,  'reps/side', 'Controlled',        0),
  ('<partner-user-id>', 2, 1, 'Conventional deadlift',  'weighted',   3, 3,  5,  'reps',      'RPE 7–8',           5),
  ('<partner-user-id>', 2, 2, 'Overhead press',         'weighted',   3, 4,  6,  'reps',      'RPE 7–8',           2.5),
  ('<partner-user-id>', 2, 3, 'DB or barbell row',      'weighted',   3, 8,  10, 'reps',      'RPE 8–9',           2.5),
  ('<partner-user-id>', 2, 4, 'Cossack squats',         'controlled', 2, 6,  6,  'reps/side', 'Controlled',        0),
  ('<partner-user-id>', 2, 5, 'Negative pull-ups',      'negative',   2, 2,  2,  'reps',      'Timed progression', 0),
  ('<partner-user-id>', 2, 6, 'Farmer carries',         'carry',      3, 30, 40, 'sec',       'Heavy, controlled', 5)
on conflict (user_id, day, position) do nothing;
