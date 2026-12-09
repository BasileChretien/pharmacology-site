-- A player chose every column of a new row, among them its date: a duel dated "infinity"
-- broke the other player's page, and a far-future date hid their real duels. The server
-- now sets ids and dates itself: a student may only write the columns listed here.
revoke insert on public.duels from authenticated;
grant insert (challenger, opponent, lesson, track, question_ids, challenger_results)
  on public.duels to authenticated;

revoke insert on public.profiles from authenticated;
grant insert (id, noun, adjective) on public.profiles to authenticated;
