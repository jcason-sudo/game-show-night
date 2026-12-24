# James's Game Show

Game shows for the whole family. The TV is the stage, every phone is a controller. No app, no accounts.

**Play:** https://jcason-sudo.github.io/game-show-night/

## How to run a night

1. Open the link on the screen everyone can see and choose **This is the TV screen**. Press **Start the show** once to turn on sound.
2. **Host first.** The TV shows a host code. The person running the night scans it (or opens the link, types the room code, and types the host code on the join screen). Only that phone controls the night.
3. The TV then shows the code for everyone else. Each player scans it, types a name and picks a character and a color. A night starts with no teams.
4. Teams are the host's call. On the host's phone, tap 2, 3, 4 or 5 teams: everyone is dealt out evenly. Type the team names (Family Casey, Kids, Adults...), tap a team next to a name to move that person, or let people tap their own team on their phone.
5. The host taps a game, or taps **Line up** next to several games to set the running order (Up, Down, Drop). Every game opens with the rules and a worked example, read out by the host character; **Start now** skips it. When a game ends, the game list comes back: pick the next one, or finish the night to crown a winner.

Whoever joins first is not the host. Only the phone that scanned the host code is. To hand the night to someone else, use **Menu > Change the host** on the TV; it shows a fresh host code and the old one stops working.

## What the host can do

On the host's phone, the bar at the bottom has **Next / Skip this one**, **Pause** and **Host**. The Host panel holds:

| Control | What it does |
|---|---|
| Pause / Resume | Stops every clock and freezes the phones |
| Skip this question | Goes straight to the answer |
| Restart this game | Plays the current game again from its rules screen; scores go back to where the game began |
| Pick a different game | Leaves the game and returns to the game list |
| Finish the night | Shows the winner |
| New night | Same players and teams, scores back to zero |
| Start over | Everyone has to type a name and pick a team again; the host stays the host |
| Players | Move any player to another team (any time), remove a player, let a removed player back in, see each phone's signal |
| Points | Add or take 50 points from any player (no teams) or any team |
| Teams | No teams (every player for themselves), or 2, 3, 4 or 5 teams; shuffle everyone into even teams; rename teams; add or take 50 points |
| Short games | Fewer questions per game |

Destructive buttons ask for a second tap. The number of teams can change in the lobby or between games.

The TV has a Menu too (also Space or Enter for Next, P for Pause, M for Menu on a laptop).

## The buzzer

Zoom Out uses a buzzer. The button says **WAIT**. After a pause nobody can predict, it turns green.

- Everyone who buzzes after green gets in line. The line stays open for about a second, so slow phones and slow fingers make it.
- The front of the line is not the fastest finger. First come people who waited for green, then (in team play) teams that have not had a try, then whoever has had the fewest turns this game, and only then the quickest.
- The TV turns green and says "NAME, vote?" with a clock. In Zoom Out, wrong or too slow costs 100 points, and the next person in line gets a fresh clock. Anyone else can still tap **Get in line**.
- Tapping before green costs 50 points and sends you to the back of the line. Hammering the button keeps it locked.

## The twelve games

| Game | How it works |
|---|---|
| Everybody Votes | A question with four choices. Everyone answers. A team scores the share of its players who are right. |
| Most Likely To | Best for family who know each other well. Vote for the person in the room who fits best. You score when you vote with the biggest group. |
| The Board | The TV names whose turn it is to pick a category and value. Then everyone answers on their own phone, 20 seconds. Every right answer scores; the fastest earns a bonus, and the next pick goes to someone who was right and has picked the least. |
| True or False Blitz | A statement, 12 seconds. |
| Know Your Family | Everyone types one true thing about themselves that most people do not know. The game hides it among three made-up facts on the same topic. Everybody else votes for the true one: 100 points for picking it, and the person scores for everyone they fool. |
| Zoom Out | A real photograph of a famous place starts as a tight, blurry close-up and pulls back over 45 seconds. Two styles alternate: one only zooms out, the other creeps back in now and then. Nothing is sharp until past the half-way point. Wait for green, then buzz. |
| Closest Call | Every answer is a number. Closest guess wins. |
| Phrase Fever | Take turns picking letters. Anyone can try to solve, by saying the phrase into the phone or typing it. Close spelling counts. |
| Name That Decade | Something happened. In which decade? |
| Word Scramble | Unscramble the word. First in wins 150, everyone else can still earn 40. Close spelling counts. |
| Crillion | Everyone types one answer to the same question. The more obscure the answer, the more it is worth: Everybody says it 10, Common 30, Rare 60, Deep cut 85, One in a million 100. If two players type the same answer they split the points. The single most obscure answer in the room wins 50 extra. Spelling does not matter. A wrong answer scores zero. |
| Survey Says | Everybody votes. Eight answers; each player ranks the five they think are most popular. On the board 20 points, exactly the right place 50, best ballot in the room 50 extra. In team play a team scores its average. |

Questions do not repeat until a game's whole pool has been used. The TV remembers what it has shown, also across nights.

## Notes and limits

- Phones talk to the TV through four free public message relays at once. Nothing is installed and nothing is stored on a server.
- Close and sound-alike spelling is accepted in Crillion, Phrase Fever and Word Scramble. Words of three letters or fewer must be exact.
- Crillion is judged by a built-in answer sheet for each question (`crillion` in `src/content.js`; the "how many people would say it" numbers are estimates written by hand, not a poll). An answer that is not on the sheet goes to the host's phone as Correct or Wrong. `judgeUrl` in `src/content.js` is a hook for a private AI judge; it is empty by default, so no AI is called.
- Ace speaks with recorded lines (`voice/`), so he sounds the same on any TV browser that can play sound. If the recordings cannot be reached he falls back to the browser's own voice.
- Changing his voice: on the owner's phone, **Host controls > Ace's voice > Next voice**. The butler comes first, then whatever voices the browser offers.
- If the game page or the phones will not connect, a home filter such as NextDNS may be blocking it. Allow the game's address and the four relays listed as `BROKERS` in `src/app.js`.
- Zoom Out has 50 photographs (in `img/zoom/`). A game shows five, so it takes ten games before one repeats. The photographers and licences are in [CREDITS.md](CREDITS.md), and each credit shows under the picture once the answer is revealed (not before, so it cannot give the place away).
- The page is plain ES5 with flexbox so it also runs on older TV browsers.

## Live Ace

With live Ace on, he reacts to what really happens: the TV sends a short report (names, answers, scores) to a small private service, which writes one joke and says it in the same voice. The recorded lines play first and cover the wait. If the service is slow, off or out of money, the recorded jokes take over.

- **Turning it on:** the owner opens a private link once on their phone, then **Host controls > Live Ace**, and picks a PIN. After that it goes live by itself each night.
- **Know Your Family:** the service also writes the three false facts, two close cousins of the true one and one wild card.
- **Who can use it:** only a TV the owner's phone has let in. The address is not in this page or repo. Six wrong PINs lock it for 15 minutes.
- **What it can touch:** the AI models, its own spending table, and its own off switch. It holds no keys.
- **Cost:** it stops at $3 a day, and sleeps when nobody is playing.
- **Code:** `server/ace.py` (service), `server/butler.py` (voice), `server/persona.txt` (who Ace is; edit this to change his humor), `src/live.js` (the TV side). A change to `server/` goes live only after a new Azure deployment.

To record new lines after changing the content: `node tools/voice_lines.js > lines.json`, then `python tools/make_voice.py lines.json voice 0 1 MODEL_DIR`, then `node tools/voice_index.js`. `node test/voice_cover.js` lists anything Ace would have to skip. `server/butler.py` holds how names are said (Mia is MEE-uh).

## Files

- `src/content.js` holds every question, phrase, survey and answer sheet.
- `src/engine.js` holds the rules. It has no screen and no network, so it can be tested alone.
- `src/app.js` is the TV screen, the phone controller and the relay connection.
- `build.js` packs everything into the single `index.html`.

- In Know Your Family the made-up facts come from a bank of 270 written in advance (`fam` in `src/content.js`), matched to the topic of what the player typed and to whether they said they are a kid or a grown-up. They are not written live by an AI model; that needs a private server with a model key.

- Crillion questions with a complete list of right answers (countries, U.S. states and capitals, presidents, NFL and NBA teams, elements) are marked `closed` in `src/content.js`. On those, an answer that is not on the list is wrong and scores nothing; it never goes to the host to judge. Open questions (fruits, birds, dog breeds...) still send an unknown answer to the host.

- Know Your Family fixes the spelling of each typed fact before it goes on the TV, so a typo does not give the true one away. It runs in the page with no server: `src/spell.js` holds 22,000 common English words to correct towards and a bit filter of 50,000 rarer English, Spanish and Portuguese words that are left alone. Names with a capital, players' names and words with accents are never changed. Rebuild the data with `node tools/make_spell.js`.
- Sound: when OK is pressed on the TV the host says a sound-check line, and the corner of the TV shows `Voice on`, `No voice in this browser` or `Voice is not working here`. Menu > Test the sound repeats the check. The voice is the browser's own; Chrome or Edge on a laptop has one, many TV browsers do not.

- Avatar host (prototype, off by default): add `?avatar=demo` to the link to see where a talking avatar would stand and how the show flows. The real Azure connection needs a token address on a private server; see `docs/avatar-plan.md`.

- Every game is five rounds (three with short games on). After every question the leaderboard shows, and Ace says a word about whoever is last. After five rounds the owner is asked: more rounds, yes or no? **Switch game** leaves at any time. Roasts are spoken, never written on the TV.
- Crillion: the host never judges. Without a live AI judge, an answer that is not on the sheet scores nothing. The prompt for an Opus judge is in `docs/crillion-judge-prompt.md`.
- Phrase Fever (teams): anyone on the team whose turn it is taps a letter (first tap counts, 14 seconds). Anyone in the room can solve at any time.
- The host has a British, teasing script. TV Menu > Voice cycles through the voices.

- Ace, the host character, is the Astronaut from react-kawaii by Elizabet "Miuki Miu" (MIT licence, github.com/elizabetdev/react-kawaii), converted to plain SVG. His face changes with the game: happy, delighted on a right answer, shocked then sad on a wrong one, and a moving mouth while he talks.
- If the TV's browser has no voice (Samsung's does not seem to), the host can turn on "Ace speaks from this phone" in the Host panel and connect the phone to a speaker.

## Tests

- `node test/engine.test.js` plays 300 simulated nights (2 to 5 teams and no teams) and checks the host, team, buzzer, Crillion and no-repeat rules.
- `node test/fuzzy.test.js` checks spelling tolerance.
- `python3 test/e2e.py [2|3|4|5|solo]` plays a full night in real browsers against a local relay (`node test/serve.js`).
- `python3 test/host_tour.py` plays the host: it taps every host control once and checks the result.
- `python3 test/zoom_shots.py` plays two Zoom In pictures at TV size and saves screenshots through the minute-long pull-back.
- `python3 test/fam_shots.py` plays Know Your Family with four phones and saves screenshots.
- `python3 test/teams_shots.py` checks that people join with only a name and that the host can make, name and fill teams.
- `python3 test/live.py ADDRESS` plays with live Ace against the service running on this machine.
- `python3 test/avatar_shots.py` shows the avatar demo and runs the connection code against a stand-in for Azure.

- The page checks `version.txt` when it opens and reloads itself if the browser kept an old copy.
