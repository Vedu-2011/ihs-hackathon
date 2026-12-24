# Record your voice, about 5 minutes

**Done Dec 23, 2026:** all 22 lines are recorded and in the video. See "The versions with my voice" in [VIDEO.md](VIDEO.md). This page is only needed to record a line again.

1. Open Voice Memos in a quiet room. Hold the phone a hand away from your mouth.
2. Read one line, stop, save. One recording per line. Talk like you're showing a friend.
3. Name each one as shown: 01, 02, 03. If you slip, just do that line again.
4. AirDrop them to the Mac mini. They land in Downloads. Leave them there.
5. Tell the planner "voice is in". That's all.

Say "LineLess" like two words: line, less. Say the web address as "get line less dot vercel dot app".

## Lines

1. **01.m4a** · 0:00.4 · up to 5.2 seconds
   "In November, this cafe's link was a dead end. Only one made-up restaurant worked."
2. **02.m4a** · 0:05.8 · up to 7.3 seconds
   "Same link today: a guest types a name, joins the line and sees their place."
3. **03.m4a** · 0:13.3 · up to 6.8 seconds
   "LineLess is a waitlist for small restaurants. Guests see their wait, go for a walk and get called back."
4. **04.m4a** · 0:20.3 · up to 7.9 seconds
   "I built it alone for a hackathon, and it didn't place. My plan ruled out sign-up, more restaurants and a table map."
5. **05.m4a** · 0:28.4 · up to 7.3 seconds
   "Now any owner can open a line: type a name, count the tables, add a drink."
6. **06.m4a** · 0:35.9 · up to 11.3 seconds
   "A script with typing and reading pauses built in did it in 38 seconds. I have not timed a real owner yet."
7. **07.m4a** · 0:47.4 · up to 6.8 seconds
   "Print the sign and tape it to the door. Guests scan it with the phone's camera."
8. **08.m4a** · 0:54.4 · up to 6.0 seconds
   "Later, the room is full. This guest's phone is set to Spanish. In November, she got English."
9. **09.m4a** · 1:00.6 · up to 6.6 seconds
   "Now the page follows her phone. She sees her place, and a wait of about 30 to 41 minutes."
10. **10.m4a** · 1:07.4 · up to 7.7 seconds
   "She turns on the alert, closes the page and goes for a walk."
11. **11.m4a** · 1:15.3 · up to 4.4 seconds
   "In November, the host took a suggestion or picked from a list."
12. **12.m4a** · 1:19.9 · up to 5.2 seconds
   "Now it's the room itself. A table for two is clean."
13. **13.m4a** · 1:25.3 · up to 4.2 seconds
   "The host drags Lucia onto it."
14. **14.m4a** · 1:29.7 · up to 5.6 seconds
   "One tap tells her it's ready and holds the table."
15. **15.m4a** · 1:35.5 · up to 7.1 seconds
   "The alert arrived 1.4 seconds later, with the page closed."
16. **16.m4a** · 1:42.8 · up to 6.4 seconds
   "She opens it, and her whole screen says her table is ready."
17. **17.m4a** · 1:49.4 · up to 9.8 seconds
   "I ran 50 made-up restaurants and 400 simulated guests at once. Not one answer came from the wrong restaurant."
18. **18.m4a** · 1:59.4 · up to 8.2 seconds
   "The patch notes: one restaurant became any restaurant. A list became the room. English became English or Spanish."
19. **19.m4a** · 2:07.8 · up to 8.4 seconds
   "A chime on an open page became an alert with the page closed. And 200 tests became 431."
20. **20.m4a** · 2:16.4 · up to 5.6 seconds
   "No real restaurant has used it yet. Next: one real restaurant, for one busy evening."
21. **21.m4a** · 2:22.2 · up to 6.0 seconds
   "Then a Spanish speaker to check the words, and alerts on real iPhones and Android phones."
22. **22.m4a** · 2:28.4 · up to 7.4 seconds
   "Open your own line at getlineless.vercel.app. AI wrote the code. I chose what to build."

431 was the count when I recorded. The final count is higher and is in the write-up.

## If alerts stay off

The planner tells you which version you need. For the one without alerts, **skip 10 and 15**, and record these four in place of 03, 16, 19 and 21:

- **03b.m4a** · 0:13.3 · up to 6.8 seconds
  "LineLess is a waitlist for small restaurants. Guests see their place and their wait on their own phone."
- **16b.m4a** · 1:27.8 · up to 6.4 seconds
  "Her open page changes by itself and says her table is ready."
- **19b.m4a** · 1:52.8 · up to 4.0 seconds
  "And 200 tests became 431."
- **21b.m4a** · 2:02.8 · up to 4.2 seconds
  "Then a Spanish speaker to check the words."

Every other line is the same recording. Not decided yet? Record all 26 and either version works.

## For the builder

`$LL` is my own folder for the pictures, video and helper scripts. It is not in this repo.

First move every recording (01 to 22, plus 03b, 16b, 19b and 21b if recorded) from Downloads into `$LL/video/voice/`.

`bash $LL/video/scripts/sound.sh $LL/video/voice $LL/video/out/lineless-v2-voice.mp4`

For the version without alerts:

`PIC=picture-off.mp4 TIMELINE=timeline-off.js bash $LL/video/scripts/sound.sh $LL/video/voice $LL/video/out/lineless-v2-voice-alerts-off.mp4`

It puts each file at its time, turns the music down under the voice and warns if a line is too long for its slot. Captions stay on.
Never fill a missing line with an AI voice.
