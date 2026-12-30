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
