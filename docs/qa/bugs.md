# QA bugs

What the user did, what happened, why, and the fix. Security details are left out on purpose, since this repo is public. Started Dec 30, 2026.

## 1. Old Word files (.doc) were turned away

- **Did:** Dropped a roster saved as .doc.
- **Got:** "We can't read that kind of file. Try ... a Word (.docx) file."
- **Cause:** Only .docx was recognized.
- **Fix:** A small reader for the old format, limited so a damaged file can't tie up the server. A row in a table stays a row.
- **Commit:** f03502c

## 2. A Word file with a photo of the roster pasted in had no roster

- **Did:** Dropped a .docx whose page holds a picture of the roster.
- **Got:** "We couldn't find a roster in that file."
- **Cause:** Only the file's typed words were read.
- **Fix:** When no roster is typed out, its pictures are read too. The page header is read as well, since the team's name is often there.
- **Commit:** f03502c

## 3. The file picker offered files the server refused

- **Did:** Picked a GIF, TIFF or AVIF photo of a roster, or a Word file for an old board.
- **Got:** "We can't read that kind of file."
- **Cause:** The picker's list was written by hand and said "any image"; the old-board box used the roster box's list.
- **Fix:** One shared list. GIF, TIFF and AVIF now read; the old-board box offers only photos and PDFs. BMP is no longer offered and says what to do.
- **Commit:** f03502c

## 4. A locked or damaged PDF said "Try again in a moment"

- **Did:** Dropped a PDF with a password, a cut-off download, or a broken file.
- **Got:** "Reading files isn't working right now. Try again in a moment." Trying again could never work.
- **Cause:** The AI service's "I can't open this" was treated like an outage.
- **Fix:** It now says the file has a password, is damaged, or is too long, and what to do.
- **Commit:** f03502c

## 5. Every other problem got the same line

- **Did:** Dropped an empty file, a cut-off Word file, a parking notice, a sunset photo, a PowerPoint, an old Excel file, a zip, a saved email.
- **Got:** "We couldn't find a roster in that file" or "We can't read that kind of file," with no hint what was wrong.
- **Cause:** The page had one message for nearly everything.
- **Fix:** Each says what the file looks like ("This looks like a parking notice, not a roster") and the next step. Several bad files at once each get their own line, by name.
- **Commit:** f03502c

## 6. A stats sheet quietly became a roster

- **Did:** Dropped a stats-only PDF where a roster is asked for.
- **Got:** A team was made straight away, with a line about a roster that didn't exist ("The roster didn't say..."). No chance to look or say no.
- **Cause:** The page sent whatever was read straight to the save, and the save built a roster from the stats on its own.
- **Fix:** The page says it looks like a stats sheet, lists the players it names and asks. Use these players, or Drop a different file. Nothing is saved first. The same question is asked on a team page with no players.
- **Commit:** 1bde202

## 7. The second team vanished

- **Did:** Dropped a game program with both teams in it, or two teams' rosters together.
- **Got:** Only the first team was made. From one file there was no message at all.
- **Cause:** The reader's answer had room for one team, and the save used the first roster it found.
- **Fix:** The reader says which team each player is on. The page asks which team first and offers the other right after, without reading again. On Create Game both lines are filled.
- **Commit:** 1bde202

## 8. A roster photographed in two halves lost its second half

- **Did:** Dropped two photos of one roster.
- **Got:** A team with the first photo's players, and "Only the first roster was used."
- **Cause:** Every roster after the first was taken for another team's.
- **Fix:** Pages of one roster are put together, everyone once. They count as two teams only when they name different schools or put different people in the same numbers.
- **Commit:** 1bde202

## 9. What went wrong with some of the files was never said

- **Did:** Added a team from Teams or Create Game with several files, one of them unreadable, or with two players wearing one number.
- **Got:** The team appeared with no word about the bad file. In onboarding it said "One file couldn't be read", not which or why.
- **Cause:** Teams and Create Game closed the box as soon as the team was saved, notes and all, and the server never knew the files' names.
- **Fix:** When there's something to say, the box stays with "Saved, with 14 players" and a line for each thing, by file name, until Done.
- **Commit:** 1bde202

## 10. A new roster could wipe out work with no warning

- **Did:** Fixed and added players by hand, then dropped a newer roster and chose New roster.
- **Got:** Players added by hand were gone and corrections overwritten. The only word was a count, afterwards.
- **Cause:** The page asked "new roster or add" without saying what a new one would do.
- **Fix:** The question now names who would come off, what would change for whom, and whether the file is from another season. If nobody matches, it says to check it's the right file. An initial in the file never replaces a full first name.
- **Commit:** 1bde202

## 11. No way to stop a read

- **Did:** Dropped the wrong file and wanted to stop.
- **Got:** Up to a minute and a half of waiting with nothing to press.
- **Cause:** No Cancel was made.
- **Fix:** Cancel, on every upload that's being read. A late answer is thrown away.
- **Commit:** 1bde202

## 12. A file dropped beside the box replaced the page

- **Did:** Let a file go a little outside the drop box, or on any other page, a live board included.
- **Got:** The browser opened the file in place of StatCast.
- **Cause:** Only the box itself took drops. Anywhere else, the browser does its own thing.
- **Fix:** The whole page around a drop box takes the file, and a drop on any other page does nothing.
- **Commit:** 1bde202

## 13. A pasted link got a baffling answer

- **Did:** Pasted a link to the roster page instead of the roster.
- **Got:** It was read as if it were a roster, then "We couldn't find a roster in that file."
- **Cause:** Any pasted text went to the reader.
- **Fix:** A link on its own says that StatCast can't open links, and what to do instead.
- **Commit:** 1bde202

## 14. Last season's roster made a team without a word

- **Did:** Dropped last season's roster by mistake.
- **Got:** A team, with last season in small type.
- **Cause:** The season was kept but never compared with today's.
- **Fix:** A line says which season the roster is from and what to do when this season's arrives.
- **Commit:** 1bde202

## 15. A database restart made the server throw

- **Did:** Nothing: the database dropped its idle connections, as it does on a restart.
- **Got:** The server logged a crash for each one, with the whole connection in it. Next kept it alive.
- **Cause:** Nobody listened for errors on idle connections. A transaction that lost its connection also reported the wrong error and gave the dead connection to the next request.
- **Fix:** The pool hears it, logs a code, and opens a new connection. A dead one is never handed out again.
- **Commit:** 6c07c2a

## 16. "TBD" became a jersey number

- **Did:** Uploaded a roster with TBD or a dash where a number goes.
- **Got:** A player called #TBD.
- **Cause:** Whatever was in the number column was kept.
- **Fix:** A number needs a digit in it. Otherwise the player has no number, and a # or a star around one is dropped.
- **Commit:** 85c817d

## 17. A failed save threw away the whole read

- **Did:** The wifi blipped just as the team was being saved.
- **Got:** "That didn't come through. Try again in a moment." The only way to try again was to find the file, drop it and wait for it to be read again.
- **Cause:** The page dropped what it had read as soon as anything failed.
- **Fix:** Try again, which saves what was already read, or sends the same files again when the read itself failed.
- **Commit:** e59778d

## 18. A huge file was sent whole before being turned away

- **Did:** Dropped a 130 MB video by mistake, or was offline.
- **Got:** Minutes of uploading on slow wifi before "too big". Offline said "Try again in a moment".
- **Cause:** Only the server knew the limits, and every failure had one message.
- **Fix:** The page checks sizes and counts before sending anything, sends the files that fit, and says when there's no internet.
- **Commit:** e59778d

## 19. An edit that couldn't be saved was thrown away

- **Did:** Typed a storyline or a number that was too long, or edited a player with the wifi down.
- **Got:** The cell went back to the old value, the typing was gone, and the reason showed at the very top of the page, off screen on a long roster.
- **Cause:** The cell closed before the save was answered, and every problem went to one line above the table.
- **Fix:** The cell stays open with what was typed and says why right under it. A delete that fails says so in that player's row.
- **Commit:** a839c4c

## 20. A player with one name couldn't be added

- **Did:** Added "Pelé" in the First name box.
- **Got:** The Add button stayed gray with no reason given.
- **Cause:** Only a last name counted.
- **Fix:** One name in either box is the player's name. "#10" typed with its # saves as 10.
- **Commit:** a839c4c

## 21. The keyboard lost its place after every edit

- **Did:** Edited players with the keyboard only.
- **Got:** After Enter or Escape, Tab started again from the top of the page.
- **Cause:** The cell went away and nothing took the focus.
- **Fix:** Focus goes back to the cell just edited, and to the first box after adding a player.
- **Commit:** a839c4c

## 22. The coach example looked like a real coach

- **Did:** Opened a new team's page.
- **Got:** "Dana Whitlow, 9th year, 171-98" looked already filled in, and a line said to drop a schedule "below" when the box is above.
- **Cause:** The example had no "Like" in front of it, as the others do. The box had moved.
- **Fix:** The example reads Like "Dana Whitlow, 9th year, 171-98", and the line no longer says where.
- **Commit:** a839c4c

## 23. A new roster's real changes were buried

- **Did:** Dropped a newer roster over a team with a height fixed by hand.
- **Got:** Every player was listed as changed ("class Sr. to Sr, height 6'1" to 6-1"), so the one hand edit about to be undone was lost in the list.
- **Cause:** Values were compared letter for letter.
- **Fix:** The same thing written another way isn't listed.
- **Commit:** 5ff168c

## 24. "Sign in first." with no idea how

- **Did:** Edited a team after being signed out in another tab.
- **Got:** "Sign in first."
- **Cause:** The message was written for the server, not for a person halfway through an edit.
- **Fix:** "You've been signed out. Sign in again in a new tab, then come back here and try again." The typing stays.
- **Commit:** 5ff168c

## 25. No way to open a football lineman by hand

- **Did:** Called a football game with the mic off and wanted the left guard.
- **Got:** Linemen aren't on the board (that's the design), and there was nowhere to look one up. Finding one of 100 players by eye was slow too.
- **Cause:** The spec says a lineman opens by saying or searching. Only saying was built.
- **Fix:** Find a player, at the top of the … menu: a number or part of a name, then Enter or a click.
- **Commit:** cbe9020

## 26. An opened player's last numbers were cut off

- **Did:** Used a two-teams-stacked board on a 1280-wide laptop and opened a player.
- **Got:** The last column (blocks) ran past the edge of the box.
- **Cause:** Eight columns in the wide typeface don't fit a 300 px box.
- **Fix:** Numbers use the narrow typeface in a narrow box. Every player in all 22 designs checked at two laptop sizes.
- **Commit:** cbe9020

## 27. Names sliced in half on an uploaded lineup card (the 40-player suspect)

- **Did:** Uploaded a wide baseball lineup card, then opened a game with 40 players a side.
- **Got:** Names and numbers in the Lineup and Bullpen rows were cut through the middle, a line ran down through every name, and "Rosenthal" broke into "Rosenth" and "al". On other boards "OBI" showed as "O" over "BI".
- **Cause:** The room set aside for a row didn't count how the board draws its numbers (a cell with the position under it, a circle, a box), and a pronunciation beside a name could squeeze the name instead of the other way round.
- **Fix:** Rows and boxes are given the height and width their number really takes. In a short row the position sits beside the number. In a narrow box the number's cell goes across the top. The name is always whole; a pronunciation shows whole or waits for the open player. Checked by drawing all 22 designs with every way a board writes numbers and names.
- **Commit:** 2f81035

## 28. A results or leaders box on a board ended with half a row

- **Did:** Used a hockey design and a football design on a 1280-wide laptop.
- **Got:** The last row of Results or Leaders was sliced through.
- **Cause:** Boxes placed in a spare spot among the players were never measured, so nothing knew where their rows end.
- **Fix:** They're measured like the other boxes and stop between rows.
- **Commit:** 2f81035

## 29. "No team matches" for a team that's right there

- **Did:** Picked a team as Home, then typed the same team's name under Away.
- **Got:** "No team matches 'Ridgeline Hawks'", with Ridgeline Hawks on the other line.
- **Cause:** A team can't play itself, so it's left out of the list, and the list only knew how to say nothing was found.
- **Fix:** It says "Ridgeline Hawks is already in Home. Pick another team."
- **Commit:** e0ee602

## 30. A deleted team left its scheduled games with dead buttons

- **Did:** Deleted a team that had a game scheduled, then opened the game from Games.
- **Got:** The game stayed on Home and Games as if nothing had happened. Print went to "Page not found", Test board said one of its teams was deleted, Start game failed, and Home called the team "Away team".
- **Cause:** Deleting a team empties its place in its games, but nothing looked for the empty place until a button was pressed, and only a started game kept the school's name.
- **Fix:** The undo line says "Its scheduled game will need another team." The game keeps the school's name, says "One of its teams was deleted", and offers Pick another team in place of the buttons that can't work.
- **Commit:** 671e387

## 31. Deleting a team during its game lost the board

- **Did:** Deleted a team from a second tab while its game was live.
- **Got:** The game vanished from "Live now", and the live board was gone on its next refresh.
- **Cause:** Nothing checked for a live game.
- **Fix:** The team stays, with "… is in a live game. End the game first, then delete the team." The server refuses it too.
- **Commit:** 671e387

## 32. An error on Games right after scheduling, anywhere but the server's time zone

- **Did:** Scheduled a game on a computer set to Pacific time.
- **Got:** The browser logged an error and drew the whole page twice, with the wrong time in the "Scheduled for" note first.
- **Cause:** The server wrote the note in its own time zone, and the browser in the announcer's.
- **Fix:** The note waits for the browser, which knows the announcer's time zone.
- **Commit:** d43cdb1

## 33. A storyline typed but not added was thrown away

- **Did:** Typed a storyline, didn't press Add storyline, and pressed Schedule game. Also pressed Done, or Edit on another storyline.
- **Got:** The game was scheduled without it, and nothing said so.
- **Cause:** An open form kept its words to itself until its own button was pressed.
- **Fix:** Schedule, Start, Done and Edit all save what's in the open form first. If it can't be saved (over 8 words), they stop and say so. Leaving a new game that has storylines asks first.
- **Commit:** 783aac3

## 34. A partner on an old invite link was told to "try again"

- **Did:** Opened an invite, waited, and pressed Join the game after the announcer had made a new link.
- **Got:** "That didn't work. Try again in a moment." It never would.
- **Cause:** The page knew only that joining failed, not why.
- **Fix:** It checks the link again and says what happened: replaced, full, over, or removed.
- **Commit:** 727633b

## 35. Broken wording for a host or partner with no name

- **Did:** Invited a partner from an account that skipped the name question.
- **Got:** "on your board and on theirs's", "ask Your booth partner to make room", and a button called "Keep Your".
- **Cause:** The stand-in name was cut up as if it were a real one.
- **Fix:** They read "on theirs", "ask your booth partner" and "Keep them".
- **Commit:** 727633b

## 36. A partner was told a game was over when it was short a team

- **Did:** Joined a scheduled game after the host had deleted one of its teams.
- **Got:** The partner landed on their own Games page, with no reason given.
- **Cause:** No team meant no board, and no board was treated as a finished game.
- **Fix:** The link says "This game isn't ready yet. It needs its second team."
- **Commit:** 727633b

## 37. Printed boards had a line through every number

- **Did:** Printed My board in any sport.
- **Got:** The line under each table's headings ran through the top of the numbers below it, and section names touched the edge of their black bars. The bigger the roster, the worse it got. On a football board it looked crossed out.
- **Cause:** Chrome places a line of type on a whole pixel. At 4 to 6 point type that shift is a tenth of the letter's height.
- **Fix:** Each page is laid out at four times its size and scaled down whole, so the shift is too small to see. Same pages, same type sizes.
- **Commit:** 6366e25

## 38. A long hyphenated name printed over the stats

- **Did:** Printed My board as Rows with a player called O'Shaughnessy-Nakamura.
- **Got:** The end of "O'SHAUGHNESSY-" sat on top of the stat names.
- **Cause:** The name's column had a fixed width, and nothing made room for a piece too long to break.
- **Fix:** A name with a long piece is set a little smaller.
- **Commit:** 6366e25

## 39. Your own board left out stats with the box mostly empty

- **Did:** Opened or printed an uploaded football board, where a player has five or six stats.
- **Got:** Two or three of them, and a blank box under them.
- **Cause:** The page was built to give stats more rows when there's room, but the setting that says how many rows was never filled in.
- **Fix:** Room the notes don't use goes to the rest of the stats.
- **Commit:** 0f44378

## 40. A backup with a long name was only a number

- **Did:** Put a backup called O'Shaughnessy-Nakamura behind a starter on a formation board.
- **Got:** "46" with no name beside it.
- **Cause:** A name too wide for the bar dropped to a second line that's hidden.
- **Fix:** The bar shows as much of the name as fits, with three dots.
- **Commit:** 0f44378

## 41. The printed board had a Schedule button on it

- **Did:** Printed an uploaded board.
- **Got:** An underlined "Schedule" on the paper, which does nothing there.
- **Cause:** The button wasn't marked as screen-only.
- **Fix:** It's left off the paper.
- **Commit:** 0f44378

## 42. A team with no stats printed tiny, on a quarter of the page

- **Did:** Printed Rows for a team whose roster has no stats yet (any sport).
- **Got:** Everyone squeezed into a narrow strip on the left at under 6 points, and the rest of the page blank.
- **Cause:** The name's column was always sized to leave room for numbers and notes.
- **Fix:** With no numbers or notes to show, the name takes the row, and the type is about twice as big.
- **Commit:** 961aaeb

## 43. An unsaved board disappeared without a word

- **Did:** Uploaded an old board, moved a few boxes, then clicked Teams (or Start over, or closed the tab).
- **Got:** The board and every change to it were gone.
- **Cause:** The preview only lived on the page, and nothing asked before leaving it.
- **Fix:** It asks first, the same way Create game does. Saving with notes that haven't been used yet asks too.
- **Commit:** 15a7c6c

## 44. Undo threw away notes on other boxes

- **Did:** Wrote a note on a player's box, took another box off, then pressed Undo.
- **Got:** The box came back, and the note was gone.
- **Cause:** Undo dropped every note on a box, because the boxes' numbers had changed.
- **Fix:** A note goes back to the box it was on. One written since the change is kept as a note on the whole board.
- **Commit:** 15a7c6c

## 45. A game called tonight was filed months from now

- **Did:** Started a game scheduled for February 5 on December 30 ("Start it now"), called it and ended it.
- **Got:** Completed and the recap said "Fri, Feb 5, 7:00 PM". Its recap email would have waited for February too.
- **Cause:** Starting a game early kept its scheduled day.
- **Fix:** A game started on another day takes the day and time it was called. One that starts late on its own night keeps its own.
- **Commit:** 0fed084

## 46. Zooming in cut names and numbers off the board

- **Did:** Opened the board on a small laptop with Chrome zoomed to 125%, as someone who wants bigger type would.
- **Got:** Names stopped short ("YARBOROU", "CASTELLA") and the third number in each box was sliced.
- **Cause:** The board was made for windows at least 1280 wide. Zooming in makes the window narrower to the page.
- **Fix:** Under 1280 the whole board is drawn a little smaller so everything fits. Dragging, resizing and opening players take that into account. Still bigger than at 100%.
- **Commit:** c5da32b

## 47. Uploaded boards that write the whole name broke long ones

- **Did:** Used an uploaded board that writes "MATEO HERRERA" in wide letters, four boxes across.
- **Got:** "HERRER / A" and "ALBRECH / T". On another design the second line of "DeShawn Okafor" was sliced through.
- **Cause:** The rule that swaps to condensed letters in a narrow box only covered boards that write the last name alone. A name on two lines had more height than its place.
- **Fix:** Narrow boxes use the condensed letters either way, and two lines fit.
- **Commit:** b9d133a

## 48. When listening stopped mid-game, nothing said so

- **Did:** Lost the wifi for a while during a game with the mic on. Then the same signed out in another tab, and with the speech service refusing us.
- **Got:** Only a small "Not listening" at the top. The bottom line kept the last words heard, as if it were still working. A refusal showed setup notes meant for a developer. On the practice step, a new user's first try, nothing was said at all.
- **Cause:** The board knew why but only passed on one of the reasons, word for word.
- **Fix:** After a second and a half the bottom bar says what happened, whether it will fix itself, and that players still open with a click (or Skip, on the practice step). It clears itself when listening is back.
- **Commit:** eeb501b

## 49. Position and height printed on top of each other

- **Did:** Opened the board for two teams with only a roster (no stats) on an ordinary laptop, then on a big monitor.
- **Got:** "G · Sr." and "6'1" · 180" overlapped. The bigger the screen, the worse.
- **Cause:** The type grew with the box but the space between lines didn't. The demo teams had no heights, so nobody saw it.
- **Fix:** The spacing grows with the type, and the demo teams have heights and weights.
- **Commit:** 02c9be0

## 50. Yesterday's headset stopped today's mic

- **Did:** Picked a headset for one game, then came back the next day without it and pressed Turn on mic.
- **Got:** "The selected input device is not available. Plug it in or pick another device." No sign of where to pick one (it's in the … menu). When another app had the mic, the message didn't say what to do either.
- **Cause:** The mic asked for that exact headset and gave up.
- **Fix:** The computer's own mic comes on instead, and the bar says "The mic you picked isn't plugged in. Using MacBook Microphone." The headset is used again when it's back. The other messages name the app to close and the … menu.
- **Commit:** c343085

## 51. In a fast sequence, a player said again didn't open

- **Did:** "Carter brings it up, to Nguyen, to Okonkwo, to Wynn, back to Carter", all in a few seconds.
- **Got:** Wynn's tile pushed Carter's off (three are up at most), and "back to Carter" opened nothing. Said over and over, he could stay closed for as long as the ball kept coming back to him.
- **Cause:** A name said again within 4 seconds counts as already on the board, and nobody checked whether it still was.
- **Fix:** Said again, a player whose tile has gone opens again. One that's still up stays as it is.
- **Commit:** 2d97da4

## 52. Esc didn't close a player who'd been said twice

- **Did:** Said a name twice in a row, then pressed Esc (or X, 2 or 3).
- **Got:** The tile closed and opened again in the same instant, so the key looked broken. It took a second press.
- **Cause:** The key took back the last time the name was heard, which put the time before it back up.
- **Fix:** One press takes back every hearing of that tile. It opens again the next time the name is said.
- **Commit:** 2d97da4

## 53. A final score was lost by a refresh

- **Did:** Typed both scores on the Game over page and refreshed, or closed the tab, without clicking anywhere else first.
- **Got:** The score was gone, with no word that it hadn't saved.
- **Cause:** It only saved on Enter or on leaving both boxes.
- **Fix:** It also saves itself a second after both are typed, and says "Saved."
- **Commit:** 54a1fc5

## 54. A mistyped email said "The link didn't send. Try again in a moment."

- **Did:** Typed an address with a slip in it, like dana@gmail.c or one with an accent, and pressed Send me a sign-in link. Tried again, and again.
- **Got:** The same line every time. It could never work, and nothing said the address was the problem.
- **Cause:** The page had a looser check than the server.
- **Fix:** One check for every email typed (sign-in, invites, Contact), the same one the server makes. A period or comma after the address, "mailto:" and "Todd <todd@...>" are taken off by themselves.
- **Commit:** 348d065

## 55. Invite buttons spun forever with no wifi

- **Did:** Pressed Send the email, Make a new link or Remove on the Invite page as the wifi dropped, or after signing out in another tab.
- **Got:** The button spun and never stopped. Only a refresh got the page back.
- **Cause:** The page waited for an answer that never came and didn't plan for that.
- **Fix:** It stops, and says what happened.
- **Commit:** a7b5c47

## 56. Signed out, and told to check the connection

- **Did:** Left StatCast open until the sign-in ran out, or signed out in another tab, then pressed Start game, changed a name in the profile, a reminder switch, a score or a board.
- **Got:** "The game didn't start. Check your connection and try again." or "Try again in a moment." Neither would ever work, an hour before a game.
- **Cause:** Those saves only came back as yes or no, and the page guessed at the reason.
- **Fix:** A failed save now finds out why: "You've been signed out. Sign in again in a new tab, then come back here and try again." or "You're not connected to the internet. Check your wifi, then try again." What was typed stays.
- **Commit:** a7b5c47

## 57. A card code typed a little wrong wasn't recognized

- **Did:** On the card page, typed #2095, SC:2095, SC-2O95 with a letter O, or pasted a code with quotes around it.
- **Got:** "We don't recognize that code", though the card was good.
- **Cause:** Only spaces, dashes and dots were ignored.
- **Fix:** All punctuation is ignored, and a letter O, I or L in the four digits counts as 0 or 1.
- **Commit:** 5aa2bdf

## 58. Typing your own card code again said someone had used it

- **Did:** Redeemed a card, then typed the same code again to be sure.
- **Got:** "That code has already been used", as if someone else had taken it.
- **Cause:** The page didn't check whether the used card was yours.
- **Fix:** Your own card says "You're in. StatCast is free for you, for life." again.
- **Commit:** 5aa2bdf

## 59. Typing thestatcast.com/login was a dead end

- **Did:** Typed /login, /signup, /signin or /register after the site's address, the way people do.
- **Got:** "Page not found. The link may be old, or it belongs to another account."
- **Cause:** Only /sign-in existed.
- **Fix:** All of them go to the sign-in page.
- **Commit:** 36e3fce

## 60. Renaming a board you'd deleted in another tab blamed the name

- **Did:** Deleted a board in one tab, then renamed it in another.
- **Got:** "That name didn't save. Give the board a name of up to 60 letters." No name would have worked.
- **Cause:** One message covered both a bad name and a missing board.
- **Fix:** It says the board isn't in your account anymore, and to reload.
- **Commit:** 36e3fce

## 61. Zoomed in, StatCast told a laptop to go find a laptop

- **Did:** Zoomed Chrome to 200%, or put it on half of a small laptop's screen, and opened Home.
- **Got:** "Games are called on a laptop, in Chrome or Edge. Send to my laptop", with Create game, Start game, Edit, Print and Resume all gone. No way back into a live game.
- **Cause:** Any narrow window counted as a phone.
- **Fix:** It takes a touch screen as well as a narrow window. A laptop keeps every button at any zoom.
- **Commit:** d0a46b6

## 62. Teams and Games printed words on top of words on a phone or a narrow window

- **Did:** Opened Teams or Games on a phone, at 150% to 200% zoom, or with Chrome on half the screen.
- **Got:** Headings and values drawn over the team's name, columns off the right edge, Delete out of sight, buttons squeezed into a sliver. Boards ran off a phone's side too.
- **Cause:** Fixed column widths that only fit a full laptop window. The test for it couldn't see it on a phone, because it measured a page the phone had already zoomed out.
- **Fix:** Under a laptop's full width each row stacks, with every value labelled. The headings stay, so sorting still works. The test now measures the right thing and looks for words over words.
- **Commit:** 34757ae

## 63. The profile window was a sliver on a phone

- **Did:** Opened Your account on a phone, or on a laptop zoomed to 150% or more.
- **Got:** On a phone, a column so thin the email ran one letter to a line. Zoomed in, Sign out and Close were below the window's edge with no way to scroll to them.
- **Cause:** The section list had a fixed width and didn't scroll.
- **Fix:** On a phone the sections go on top and the window scrolls. In a short window the list scrolls. Emptying your name puts the old one back without still saying "Saved."
- **Commit:** d8c2304

## 64. The front page's demo cut the numbers off

- **Did:** Opened the front page and watched the demo board open a player.
- **Got:** Every other tile on that team had PPG, RPG and APG sliced in half. That's the first thing a new visitor sees.
- **Cause:** The board measured the open tile as the front page draws it, about 15% smaller than it is, and gave its teammates too little room.
- **Fix:** It measures in the board's own size. The real board already did at full size, and still does at every size.
- **Commit:** 0ad64ba

## 65. A long message or storyline lost its end without a word

- **Did:** Pasted a long message on Contact, and a long storyline on a team's page.
- **Got:** The end was dropped and the rest was sent or saved as if it were all there. The message arrived half finished.
- **Cause:** The boxes have a length limit, and browsers cut a paste to fit without saying so.
- **Fix:** Contact keeps every word and says how many characters too long it is. Any other box with a limit says so the moment the words reach it.
- **Commit:** 0e7fb3a

## 66. Turning an email back on didn't last

- **Did:** Followed "Turn off" in an email by mistake, pressed Turn back on, then refreshed (or the browser reopened its tabs the next day). Then tried the link with the internet down.
- **Got:** The refresh turned the emails off again. With no internet, a good link said "That link doesn't work".
- **Cause:** The page turns the email off every time it opens, and any failure counted as a bad link.
- **Fix:** Once turned back on, the page stays that way. A failed save says to check the connection and has Try again. Recap emails also no longer run off the side of a phone.
- **Commit:** db558ad

## 67. Copy link failed into a dead end

- **Did:** On a phone, inside another app's browser that doesn't allow copying, when the laptop email also hadn't sent. Same button in Firefox's "Use Chrome or Edge".
- **Got:** One line said the email didn't send, copy the link instead. The next said "Couldn't copy. Use the link in the email instead." In Firefox the button did nothing at all.
- **Cause:** The failure message assumed the email went, and the other page had no message.
- **Fix:** Both now show the link itself, ready to press and select.
- **Commit:** 601b581

## 68. "Send me a sign-in link" spun forever with no wifi

- **Did:** Pressed it on Sign in with the wifi off. Then the same with Continue with Google, and Sign out.
- **Got:** The button spun and never stopped, with no message. The first screens, deleting a team, deleting an account and saving a team's color only said "Try again in a moment." Typing "delete" in small letters to confirm left the button gray, without a reason.
- **Cause:** With no connection the sign-in library throws instead of answering, and nothing caught it. The rest were left out of the earlier fix (bugs 55 and 56).
- **Fix:** Each one stops and says there's no internet, or that you've been signed out. Google's failure points to email. "delete" typed small says to use capital letters.
- **Commit:** c935f16

## 69. Typing both teams' names on Create game went nowhere

- **Did:** Typed the home team, pressed Tab, typed the away team, clicked somewhere else. The way you'd fill in any form.
- **Got:** Both names sat in their boxes looking done, and nothing else ever showed up: no date, no Start game, no message. Clicking back into a box also wiped what was typed. With more than five teams, the arrow keys moved past the end of what you could see.
- **Cause:** Only a click or Enter on the list counted, and leaving the box just closed it.
- **Fix:** Leaving the box picks the team when only one fits. When several or none do, the line says so and what to do, and keeps what was typed. The list scrolls with the arrow keys.
- **Commit:** 1505f0f

## 70. In Safari, every click on Teams opened a team, whatever you clicked

- **Did:** Opened Teams in Safari's engine and clicked Add a team. Then the search line, a column heading, the menu.
- **Got:** The last team in the list opened every time. Games did the same with its last game. On a Mac with Safari there was no way to add a second team from that page.
- **Cause:** Each row's link is stretched over its row so a click anywhere works. Safari doesn't let a table row hold it in place, so it stretched over the whole window.
- **Fix:** The link covers its own cell and the row's other cells each get the same link. A new check fails on anything placed against a table row, since the tests run in Chrome, which hides this.
- **Commit:** 8159881

## 71. Soccer, lacrosse and other sports: the newest open player's name was cut in half

- **Did:** Opened three players on one team, on a small laptop, in a sport without its own board.
- **Got:** "Newest: Esc closes" took the middle of the row, so the first name, position, class, height and weight stacked up on the left and the last name was sliced off underneath. The numbers were cut too, even with a normal roster. A team with no stats saved also kept three empty columns, which pushed out most first names.
- **Cause:** The tag shared a line with the name instead of giving way to it, and an open row could get shorter than what's in it. This is the same kind of squeeze as the baseball one, on the one board I hadn't checked with three open.
- **Fix:** The last name has the full width, the tag shows only where it fits, and an open row is always tall enough for the name and numbers. Empty stat columns are gone.
- **Commit:** 437aad0

## 72. Printing from Safari left players off the page

- **Did:** Printed a game's board in Rows from Safari's engine.
- **Got:** The preview showed all 14 basketball players. The paper stopped after 11, and soccer stopped after 17 of 20. Nothing said so.
- **Cause:** Safari ignores CSS columns when it prints. The type was sized for two columns, then everything went down one, off the bottom.
- **Fix:** Once the type is sized, each player and storyline is pinned where the preview shows it, so the paper matches in every browser. Checked by printing every sport from WebKit and looking for every last name. The new test switches columns off and expects nothing to move.
- **Commit:** ea1170e

## 73. A backup's long name ended in "…" on an uploaded football board

- **Did:** Opened an uploaded formation board with a hyphenated backup, like Oyelaran-Whitcombe.
- **Got:** "70 Oyelaran-W…"
- **Cause:** My own earlier fix in this branch. It used to show the number alone, and I made it show the start of the name, which still cuts a word.
- **Fix:** The name wraps: its first piece sits on the empty half of the line above.
- **Commit:** 3b3a873

## 74. A database hiccup looked like being signed out

- **Did:** Took the database away with a game open, then refreshed the board and opened Home and Teams.
- **Got:** "Welcome to StatCast. Sign in, or make an account." The sign-in form couldn't work either, so mid-game it looked like the account was gone.
- **Cause:** The gate treats "I can't check" the same as "signed out".
- **Fix:** The page now says StatCast isn't answering, that teams and games are saved, and has Try again, at the same address. Nobody is let in without a session. The open board itself kept opening players the whole time.
- **Commit:** e7db8f3

## 75. A Word or Excel board got "Upload a photo or a PDF of your board" and nothing else

- **Did:** Uploaded a board kept in Excel, then one in Word, then dropped a roster in the board box by mistake.
- **Got:** No word on how to turn it into a PDF. The roster was told to "try a clearer photo".
- **Cause:** One flat line for every type the box doesn't take.
- **Fix:** It says to open it in Word or Excel, save it as a PDF and upload that, or take a photo. A file that isn't a board also hears that rosters and stats go in Teams.
- **Commit:** f3ef83b

## 76. A roster texted by a coach was turned away

- **Did:** Pasted "starters are Reyes 3, Tanaka 12 and Whitlock number 44, plus Osei (21) off the bench" where a roster goes.
- **Got:** "This looks like a short note about a few players, not a roster."
- **Cause:** The reader was only told a roster is a list.
- **Fix:** A message naming several players with their numbers counts as one. Checked for real, twice each: two coach's texts now build a team, and a news story, a practice reminder, a greeting and a single name are still turned away with a reason.
- **Commit:** 65b00ff

## 77. The number box kept a name as a jersey number

- **Did:** Typed "Ana" in the # column by mistake, then "No. 7".
- **Got:** "Ana" was saved as the number. "No. 7" was refused with "Keep it to 4 characters."
- **Cause:** Uploads check that a number has a digit in it. Typing one in didn't.
- **Fix:** Same check when typed. "No. 7" and "#7" are 7, and a name in that box says it isn't a number and to leave it empty.
- **Commit:** 09dd526

## 78. A batter's spot ran into the jersey number: 6 and 22 read as 622

- **Did:** Opened a baseball board with a long last name batting sixth, and a volleyball one with a long name in the rotation.
- **Got:** "622 DELACROIX-HUME". In volleyball, spot 4 beside number 7 read as 47, which can be somebody else.
- **Cause:** A box with a long name drops the circle around the number to save room, and the small gray spot number sat right against it.
- **Fix:** The number keeps clear of the spot when it has no circle, and the name still fits. Found by looking at the final run's screenshots, so there's now a test that measures the gap.
- **Commit:** aca6e0e

## 79. In Safari, a school's heading lost its last line on an uploaded football board

- **Did:** Opened an uploaded football board in Safari's engine, in a window small enough that the board is drawn smaller.
- **Got:** The bottom line of the heading was cut off.
- **Cause:** Every box is measured at full size. Safari's letters don't shrink as evenly as the boxes, so the heading wrapped to one more line afterwards.
- **Fix:** Its height is read again once the board is drawn, and the board makes room.
- **Commit:** 90cc4c1

## 80. A damaged or oversized Word or Excel file could tie up the server

- **Did:** Uploaded damaged and far too big Word and Excel files (made up for the test).
- **Got:** They took far too long to be refused.
- **Cause:** The readers had limits on parts of a file, not on the whole.
- **Fix:** One limit for the whole file. It's read or refused in a moment, and one picture that's too big is left out without refusing the rest.
- **Commit:** 4699289

## 81. A block of numbers in pasted stats could vanish

- **Did:** Pasted stats with the names first and a grid of two-digit numbers under them.
- **Got:** The grid never reached the reader, and nothing said so.
- **Cause:** Rich text files write their pictures out as letters and numbers, and those are taken out. A grid of two-digit numbers looked the same.
- **Fix:** Only runs with no space in them are taken out. A rich text file with a very big picture reads now too, where it was called damaged.
- **Commit:** 3f07723

## 82. A very long made-up email address kept the server busy

- **Did:** Sent far more text than an address can hold where an email goes.
- **Got:** It took far too long to be refused.
- **Cause:** It was tidied up before its length was checked.
- **Fix:** The length is checked first.
- **Commit:** 94316a7

## 83. A new roster could give one player's stats and pronunciation to another

- **Did:** Dropped a newer roster that lists J. Harrow #3 above Jonas Harrow #12, on a team with Jonas saved.
- **Got:** J. Harrow got Jonas's stats and pronunciation, and Jonas came in as somebody new.
- **Cause:** Each line of the roster was matched in turn, so an initial higher on the page could take the place of the player named in full below.
- **Fix:** The surest names are matched first across the whole roster. An initial is matched last, and only when nobody else it could be is left.
- **Commit:** cff34cf

## 84. A schedule or another sport's list was called a second roster

- **Did:** Dropped a roster with another sport's schedule that has no school name on it.
- **Got:** "There was a second roster too. Only the first one was used."
- **Cause:** One line for everything without a name.
- **Fix:** It says which sport it was, or what it looks like, and that it wasn't used.
- **Commit:** 3cf0760

## 85. The offer to use a stats sheet's players could name the visitors

- **Did:** Dropped a stats sheet with both teams on it, visitors first, on a team with no players.
- **Got:** The offer listed the visitors, and saving used the right team.
- **Cause:** The offer took the first team in the file.
- **Fix:** It lists this team's players, the ones that are saved.
- **Commit:** 3cf0760

## 86. Esc on a tile a repeated name brought back wasn't counted as wrong

- **Did:** Had a player pushed off by three others, said a name that brought them back by mistake, and pressed Esc.
- **Got:** The tile closed, and the game's log never said it was wrong.
- **Cause:** The matcher had already let go of that player, so it had nothing to take back.
- **Fix:** The hearing that brought the tile back is logged as the wrong one.
- **Commit:** 6987418

## 87. An open player's first name or class could end in dots

- **Did:** Opened a player with a long first name on a number-row board (soccer, lacrosse and others).
- **Got:** The line over the last name ended in "...".
- **Cause:** It was held to one line by cutting it.
- **Fix:** What doesn't fit is left out whole, the newest tag first.
- **Commit:** 08ae998

## 88. Two onboarding questions had no Not now

- **Did:** As a new user, dropped a file with two teams, then a stats sheet.
- **Got:** The only ways on were to answer or to drop another file.
- **Cause:** The two questions are new and were made without it.
- **Fix:** Both have Not now.
- **Commit:** 00ec609

## 89. After saving one of two teams, Cancel hid it until a reload

- **Did:** On Teams and on Create Game, added the first of two teams in a file, then dropped another file and pressed Cancel.
- **Got:** The saved team wasn't in the list. Uploading it again would make it twice.
- **Cause:** Cancel only closed the form.
- **Fix:** Once a team is saved the button is Done, and it puts every saved team in the list.
- **Commit:** 00ec609

## 90. Start was refused for a storyline that wasn't on the screen

- **Did:** Half typed a storyline, cleared a team's line, picked the same team again and pressed Start.
- **Got:** "One of your storylines isn't finished. Fix it or cancel it first." with nothing to fix.
- **Cause:** The storylines went away with the team, and what was typed was still remembered.
- **Fix:** They're only out of sight while the line is empty, so what was typed is there again.
- **Commit:** 43647bc

## 91. The recap asked for a final score it already had

- **Did:** Opened a finished game whose score was saved.
- **Got:** "Type the final score, if you'd like." under the score.
- **Cause:** The line only knew about saves made since the page opened.
- **Fix:** It says Saved while the score there is the saved one.
- **Commit:** 014e311

## 92. A button pressed while the page was still loading did nothing

- **Did:** On slow wifi, opened a booth partner's link and pressed Join the game as soon as it showed.
- **Got:** Nothing. No spinner, no message, and still on the invite half a minute later. A slow run of the browser tests found it.
- **Cause:** The page shows before its code has arrived, and a press before then has nobody listening. Sign-in, onboarding and codes were guarded, the other pages weren't.
- **Fix:** The button every page shares is off until it can answer.
- **Commit:** 7476518

## 93. The Leaders box lost the end of its names and numbers

- **Did:** Put Leaders in a side column of an uploaded board.
- **Got:** The second team's column ran off the side of the box: half a school name, and "17." for 17.9. The first team's numbers touched the next name. Score by quarter did the same in the thinnest columns.
- **Cause:** A cell never took a second line, so the table came out wider than its box and the box cut it. No test had put Leaders in a side column with long names.
- **Fix:** A table that's too wide goes to narrow letters, then to more lines, then puts each label on its own line. The two teams always have a gap between them.
- **Commit:** 4a1265f

## 94. A long last name in wide letters left its last letter on a second line

- **Did:** Opened a football design with a 13-letter last name on it.
- **Got:** All of the name but its last letter, with that letter alone under it.
- **Cause:** Narrow letters only took over in boxes too thin for a 10-letter name.
- **Fix:** Longer names switch to them sooner.
- **Commit:** 4a1265f

## 95. A libero with a long last name lost the bottom of their stats

- **Did:** Opened two players on an uploaded volleyball board whose libero, in a very narrow box, is "Oyelaran-Whitcombe".
- **Got:** The labels under the libero's numbers were cut off at the bottom of the box.
- **Cause:** In a box that narrow a long last name goes under the number, on up to two lines, but the layout counted the height as if it sat beside it. The name bar's second line of next games took the spare height that had hidden this.
- **Fix:** The layout counts those lines, for the box's height and for how many notes fit.
- **Commit:** 6d3637d
