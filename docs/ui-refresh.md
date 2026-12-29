# UI refresh plan

Three goals, in this order when they conflict: **easy to use**, **easy to understand**, **looks like
a AAA game**. Scope is the game at `/play/`: every screen, HUD and overlay. Simulation rules,
balance, save format and the landing page layout do not change.

Style frames (1600×900, built on real renders of the game, real prices and real forecasts) fix the
target look: `title`, `newrun`, `howto`, `welcome` (first visit, no vehicle yet), `placing`, `noplace` (a spot that
does not fit), `first`, `deploy`, `weak` (all in reach, too little firepower), `details`, `launch`, `yard` (worst case: 448 balloons, 8 vehicles), `combat`,
`rush` (a late wave), `endwave`, `results`, `shop`, `garage`, `abilities`, `drive`, `aim` (driving a vehicle whose
tool you fire), `pause`, `settings`, `victory`, `defeat`, `compact` (1280×720) and `text130` (largest text). `strip-*`
shows the motion of one wave as film strips, rendered in the game's engine (where their wording, colours or vehicle models differ, the
frames decide).

## 1. What is wrong today

| #   | Observed                                                                                                                                                                                    | Hurts           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| 1   | The game opens straight into deployment. No title, no way to tell a saved run from a new one. "New run" hides behind a sliders icon.                                                        | Use, AAA        |
| 2   | The one idea a player must learn, that a tool only hits balloons inside its height band, exists only as numbers in prose ("0.6–2.8 m high", "Layered · partial").                           | Understand      |
| 3   | At 1440×900 the bottom tray mixes owned vehicles with purchases and scrolls, so the Mixer is never visible and later slots are cut in half.                                                 | Use             |
| 4   | About 180 size declarations are 10 px or smaller. Fleet states, ability names, stat labels and the start button's risk line are unreadable at arm's length.                                 | Use, understand |
| 5   | Three unrelated materials (cream sign, dark-green glass, cream workshop) and about 700 distinct colours. Dark-green panels sit on a green world, so nothing separates.                      | AAA             |
| 6   | Upgrades: four cards, each with its own rail, preview, rule text and buy button, below the fold. Unavailable paths take as much room as available ones.                                     | Use, understand |
| 7   | Shop cards explain eight vehicles in full sentences at once. Two are visible without scrolling.                                                                                             | Understand      |
| 8   | A won round has no moment. The receipt is a strip in a modal.                                                                                                                               | AAA             |
| 9   | Help is one wall of text whose vehicle row overflows the dialog.                                                                                                                            | Understand      |
| 10  | Driving keeps the whole overview HUD over the cockpit; the key hint floats unbacked over the scene.                                                                                         | Use             |
| 11  | No settings: no volume, text size or motion control.                                                                                                                                        | Use             |
| 12  | Keyboard focus escapes the pause dialog and is not returned (issue #7).                                                                                                                     | Use             |
| 13  | On rounds with oil or rough ground, drei `<Text>` suspends on a font from `cdn.jsdelivr.net`. If that host is blocked the whole arena is blank. UI fonts also load from Google at run time. | Use             |

## 2. Rules every screen follows

1. **One grammar of place.** Left is the wave. Right is your fleet. Bottom is what you can do now. Top
   is the state of the run and the system buttons. On the play screens and in the garage, bottom right
   is the way forward; on title and end screens it is the first button of the menu column.
2. **Gold is the best next step; Enter is the way forward.** Every screen with a way forward has exactly one gold
   button: the fix while a gap has an affordable one, the forward button otherwise. In combat and at the wheel
   nothing waits for you, so nothing is gold. **Enter always presses the forward button,
   which always shows the Enter chip.** Enter never spends money and never ends or replaces a run (placing a vehicle pays, and that is a click on the floor): Buy,
   Install, "Replace and start" and "End wave" need a click, or Tab onto the button and then
   Enter. A mouse click on such a button leaves no focus behind (`spends` on `Key`), so clicking Buy and then pressing
   Enter can never buy twice; this is tested. With a gap open, Enter on
   Start wave opens the launch check once; it never goes round in a circle (see Launch check). Every key shown on a button works because the
   keyboard handler looks the button up by the key it shows; there is no second list to drift. Selected
   tabs and segments are cream. **Esc** steps back one level.
3. **Show, then name, then explain.** Picture first, two or three words second, sentences on demand.
   The only sentence permanently on screen is the one recommendation.
4. **One recommendation at a time**, given as a button that does it.
5. **Panels never cover what matters.** Each phase tells the camera which part of the screen is free (`safeArea` on the renderer). Before a wave the whole arena is framed inside it, with 3.5 m of air above the floor. During a wave the floor may run under the panels, so that the fight is larger, but the camera frames every balloon and vehicle clear of the panels; while it catches up with a fast one, that can last a moment. The lean towards a fight
   keeps every balloon and every vehicle in the free part, idle ones included (tested).
6. **Nothing essential below the fold** at 1280×720 and above. No horizontal scrolling anywhere.
7. **Colour is never the only signal.** Every state pairs colour, icon and word. Balloon types differ by
   mark and silhouette.
8. **One word per thing.** _Round_ is the number, _wave_ is the balloons in it. _Reach_ is height,
   _range_ is distance. A distance on screen always says "away". A vehicle is deployed or _parked_, never "in the garage", and to _place_ is never called parking. Parked is always orange with an alert. Verbs: Buy (garage, pays at once), Place (arena, pays when it lands), Deploy (one you own), Move, Rotate, Recall, Sell, Install, Drive. Sentence case.

## 3. The reach chart, our signature element

Height is the game's core puzzle, so one picture answers "can my fleet hit that?" everywhere.

- **Columns:** one per balloon kind, five at most, ordered by flight height. Within a column, plain and
  armored balloons stand side by side as two narrow capsules when their verdicts differ, and merge into one when they agree, so 54
  hittable high-flyers never look blocked by the 11 with armor. A carrier column also has the capsule of the
  cargo it drops, at 0.8 m. Nothing the forecast reports as a gap can be merged away (unit tested
  against `forecast` for three waves and five fleets).
- **Same balloon on the chart and in the arena.** Both are drawn from the same colours and the same marks:
  an arrow on high-flyers, the next layer showing inside layered ones, straps on armor, a crate under
  carriers. Layered balloons share no colour with the high-flyers, and every kind has its own outline.
- **The balloon floats at its height.** Each balloon picture sits in its capsule, and the capsule is as tall as the band it flies
  in. Count and name stand above the plot (count alone from four columns on). Nobody has to read a number to see that
  high-flyers are high.
- **Your reach** is always drawn: a light mint zone with a dashed edge, where the fleet's tools work, with a hole
  where nobody works. A balloon above the zone is out of reach before anyone reads a word.
- **Out of reach looks out of reach at every size.** Where nobody works the plot is faintly hatched, and a real gap between the zone and a balloon takes at least 1.75 rem on the axis, however small it is in metres (`openGaps`, tested).
- **Axis:** metres, 0 at the ground. 0–3 m takes 46 % of the height, 3–6 m 20 %, the rest above; each
  tick is labelled. Waves that stay below 3 m use a plain 0–3 m axis.
- **Strong colour lives only in capsules**, each with a badge. Mint with a tick: covered. Hazard stripes with an alert: that part of
  a real threat is out of reach. Steel with a shield: in height, but armor stops the damage. A partly
  covered kind is a split capsule.
- **Who:** under each column, one portrait of a vehicle that covers all of it, plus "+n" for more of those; for a carrier
  that includes the cargo it drops. A vehicle that reaches only part of the **height** shows as a half-filled portrait with
  the word "part"; one that is only stopped by the **armored** ones among them shows a shield instead. Neither is ever
  counted in "+n". From three columns on only full cover is shown, with the rest on hover. With
  nobody, the word "None".
- **Hover or select** a vehicle anywhere (rail, dock, shop) and its reach is drawn as a cream frame across
  the columns. Hover a column: vehicles that can hit it stay lit in the rail and arena.
- Verdicts come from the existing `forecast`/`coverageFor`, so the chart cannot disagree with the
  simulation. The same content is a table for screen readers.

**Firepower, the second question.** Reach says whether a tool can touch a balloon. It does not say whether the fleet
is strong enough to pop them all in time. A meter under the chart does: **Too weak, Close or Strong**, in three bars and
words. It is an estimate from each vehicle's damage, tool speed, targets per swing and travel, against the pops, layers
and armor of what it can reach, fitted to 1,000 simulated waves. On waves kept out of the fit, 95 % of those called Strong, 82 % of those called Close and 8 % of those called Too weak were cleared. Close spans from an even chance to nearly safe, so it never sounds like a promise.

- **It never sounds like an all-clear while there is a gap.** With balloons out of reach it reads "Firepower for the rest" and has no
  green in it.
- **It has its own recommendation** (frame `weak`): "In reach, but too much for the time", and it **says the result before the click**: "With a harvester as well: Too weak → Close", and then one more line, "Use your abilities too." The estimate is run for every affordable vehicle and upgrade; the cheapest one that is enough wins, else the one that adds most, and then the card says so: "It helps, but the fleet stays too weak. Use your abilities and drive one yourself."
- **It is not hidden behind a gap nobody can afford to close** (frame `yard`): then the recommendation is about firepower, and one more line names what it leaves open: "11 armored high-flyers can't be hurt." The same line works the other way round when closing a gap leaves the fleet too weak.
- **Start wave asks once** when the fleet is too weak, exactly as it does for a gap.

The chart appears full size in Next wave, in the shop ("With this crane") and in the launch check; the upgrade detail says
it in one line ("With this tier: all heights, was part"), and it is a one-line strip (icon, count, tick or alert) in the garage header.

**Height in the arena.** The same idea is visible in the world, not only in the panel. Every balloon has a
soft shadow on the floor under it. A balloon that nothing in the fleet can hit carries an amber ring and a
thin line down to the ground. Selecting or hovering a vehicle outlines the balloons it can hit and dims the
rest.

## 4. Screens

### Title (new)

Hero shot: the first deployed vehicle, or a stock harvester when there is none, low perspective camera
with slow drift, balloons lit by the sun behind them floating by, the arena's own wall and countryside behind.
Nothing dark or busy behind the logo; the scrim is only as wide as the menu. Logo, then the menu. The gold button waits for physics ("Loading", with progress) and Enter presses it.

| Saved state                                   | Gold button                                                                                               | Also                           |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Nothing saved, or round 1 with an empty fleet | **Play**: Barn, Easy, straight to deploy                                                                  | New run, How to play, Settings |
| Run in garage or setup                        | **Continue**, "Round 9 of 20, Barn, Easy"                                                                 | same                           |
| Quit or closed mid-wave                       | **Continue**, "Round 9, from before the wave" (the save is taken at setup; Quit asks first and says this) | same                           |
| After defeat                                  | **Continue**, "Round 9, from before the wave". Defeat is never written over the save                      | same                           |
| Won                                           | **Continue**, "Round 21, freeplay" (saved the moment the last wave is won)                                | same                           |

There is one save. **Anything that would replace it asks first** and names the run that goes.

### New run

Two arena cards with real renders, three difficulty cards (who it is for, rounds, lives), Barn and Easy
preselected. If a run exists, a line names the run that goes and the button says "Replace and start" and needs a
click. Without one it says "Start" and Enter presses it. Esc returns.

### Deploy

- **Left, Next wave:** count, reach chart, then the recommendation card. Order: deploy an owned counter;
  then whatever closes the gap for the money in hand; if nothing affordable does and the fleet is too weak, whatever adds the most firepower. A fix is a vehicle or an upgrade, priced **as the whole
  fix**: an upgrade that needs three tiers shows the price of all three. If nothing affordable helps at all, the card says what to save for ("Save $365 more for Attack tier 3 on your blower. Abilities can help
  until then"), has no button, and Start wave is gold. All covered: one mint line, "Your fleet reaches all of them",
  and what to prepare for. **Details** opens the full briefing in a drawer: each kind with its height, how it behaves
  (fleeing, regrowth, cargo) and who hits all or part of it; firepower; hay and oil; what the next three rounds bring.
- **No vehicle yet** (`welcome`): the harvester in the dock is the gold button, with the first coach mark on it. There
  is no recommendation card and Start wave rests, so one thing on the screen asks to be clicked.
- **Right, your fleet:** one card per vehicle with portrait, name, state. The **selected card opens in
  place**: Move (M), Rotate (R), Upgrade (U), Recall (Del) and "Goes for" with a plain description per
  choice. Duplicates are numbered; hovering a card lights the vehicle in the arena and the reverse. More
  than five vehicles: cards become one line. The rail scrolls inside itself past what fits, and keeps the
  selected card in view.
- **Bottom, shop dock:** Garage (G) and all eight vehicles, always visible: key 1–8, portrait, name, price.
  A kind you own that is still parked reads **"Deploy yours"** instead of a price and places that one first.
  Not affordable yet: muted portrait, small lock, quiet price, shortfall on hover; coral is kept for a refused click.
  The dock never scrolls.
- **Placing:** the vehicle follows the cursor on a filled footprint: mint with an arrow at its front, or coral with a cross and
  the reason beside it ("Hay in the way"). The dock is replaced by
  one plate: "$340 when you place it", Click place, R rotate, "Esc cancel, costs nothing". **You pay when it lands**,
  so a wrong key costs nothing. The chart already counts it: its reach is a cream frame, the balloons it can hit turn green, and one line says "With this crane you reach all of them." A rejected click says why at
  the cursor. "Deploy crane" or "Place crane, $595" anywhere in the arena starts exactly this. Rotate and Cancel are real buttons.
- **Start wave** (bottom right) shows the count, or what is wrong in plain words: "22 can't be hit", "Firepower too weak".

### Launch check

Opens when Start wave is pressed with a gap, a parked vehicle or too little firepower ("Your fleet reaches them all, but time will run out"). Its gold button always does something good and always has Enter, because in the arena nothing is paid until the vehicle lands. It says what the gap costs ("They cost you 44
lives if they are still up when the clock runs out"), shows the chart, and offers three ways on.

| Situation                | Gold, with Enter                                                               | Plain                    |
| ------------------------ | ------------------------------------------------------------------------------ | ------------------------ |
| You own a counter        | **Deploy crane**                                                               | Back (Esc), Start anyway |
| A counter is affordable  | **Place crane, $595**: it hangs at the cursor, nothing is paid yet             | Back (Esc), Start anyway |
| An upgrade is affordable | **Upgrade harvester, $816**: opens the garage on that tier; Install is a click | Back (Esc), Start anyway |
| Nothing affordable helps | **Start anyway**                                                               | Back (Esc)               |

It asks once. After it has been closed, Start wave starts. A new gap, another round or
a changed fleet asks again.

### Combat

- **Countdown:** "Ready?", "Pop!" over the arena while the camera settles, one second. Esc goes back to deploy.
- **Top plate:** round, clock, one bar for the whole wave, "51 balloons left", and the chain docked in the same
  plate. The number is what you can count: balloons in the arena plus those still to come, so it goes up by one
  when a layered balloon splits. The bar is green for done, coral for on the field, empty for still to come. It
  counts nested pops (a balloon with n layers is 2ⁿ−1, a carrier 4), so it moves evenly and never backwards.
- **Left by type:** a slim strip under lives and cash with the balloon icons and how many of each are left, amber
  with an alert for a type nothing in the fleet reaches. The same icons in the same order as in the reach chart, from the
  ground up, so no icon ever changes places; adding up to the
  number in the plate. Clock turns amber at 0:30, coral at 0:10, each with a tick sound.
- **Chain:** hidden below 3, then the count and ten segments, "2 more for Pop Rush", and a
  thin cream line that runs out with the 2.5 seconds the chain has left. A Rush draws the
  title and rays across the arena, gone after 1.3 s, **for the first Rush of a wave only**; every Rush brings the gold screen edge and the gold floor light, and turns the segments
  into a five-second fuse. Nothing of it stays over the fight, and no pop word shows while the title is up.
  During a Rush the fleet cards get a gold edge; their states stay, because Stuck matters most then.
- **Right, your fleet:** one-word states with icons (Chasing, Cutting, Waiting, Stuck, Clearing hay,
  Nothing in reach, Armor needs upgrades). Selected card opens in place: **Drive it yourself** (F), its
  ability with key and recharge, Goes for, pops this wave. With no card open, "Drive one yourself" (F) sits at the
  foot of the rail. A star marks any vehicle whose ability is ready; a small label shows Goes for when it is not
  Nearest.
- **Bottom centre:** three abilities at 88 px, key, name, radial recharge with seconds, a second pip when
  a second charge is owned. Not owned: the name with a lock and its price in the garage on hover; the row is not there at all until one is owned. Arming one dims the others and replaces the advice under the clock with aiming instructions and a Cancel button (Esc). **Gust:** "Drag where the wind should blow", an arrow on the floor follows the drag. **Boost:** "Click a vehicle", the vehicles that can take it get a pulsing outline. **Pitchfork:** "Click where it should land", a circle in its real size (1.5 m) follows the pointer and turns mint over balloons.
- **Under the top plate:** a single live line when it matters, and it says **what helps now**: "22 high-flyers are out of reach. Gust brings 20 of them down for 10 s (Q)" (the count comes from the reach of the fleet), with a ring around that key in the belt. If Gust would not bring them low enough,
  or is spent, Pitchfork, which pops at any height. Only with nothing ready does it say what to buy after the wave (`logic/rescue.ts`, tested).
- **Bottom right:** 1×, 2×, 3×, always. When the rest is out of reach, "End wave now, costs 44 lives" appears
  **above** them. It is a plain key while an ability could still help, and coral after that. It ignores clicks for its first 500 ms and is not on Enter.

### Driving

Resources, types left and the top plate stay; the fleet rail, dock and view buttons go. A compass strip under the
top plate. Reticle in the free middle of the view. **What to do** stands right under it in two or three words ("Hold to spray", "3 m closer"); what is in front of the tool, with name and distance ("3 m away"), is docked above the instrument plate, where it covers no balloon.

| State                                | At the reticle                                                                      |
| ------------------------------------ | ----------------------------------------------------------------------------------- |
| Contact tool (harvester, dozer)      | "Drive into it". The tool runs by itself                                            |
| Aimed tool (the other six), in range | Reticle turns mint, mouse icon, **"Hold to spray"** (swing, dig, press, blow, pour) |
| Too far, too high, too low           | "3 m closer", "2 m above your reach"                                                |
| Armor, scenery in the way            | "Armor needs upgrades", "Shot blocked by scenery"                                   |
| Stuck                                | "Reverse with S and steer clear"                                                    |

"Click to look around" shows until the pointer is captured; where capture is not available it reads "Hold the right
mouse button and drag to look". Every vehicle has its own modelled cab, and **the
dash is the instrument panel**: a working speedometer at the left, a working tool gauge at the right (reel, pressure, air),
the tool itself in the middle of the picture. The interface leaves the dash free and adds only what a dial cannot say: speed and
gear as a number at bottom left, with your own pops in this wave; one slim plate between the dials with the vehicle, what its tool is doing, its reach,
and the keys for its ability (X as everywhere, E still works; or what unlocks it), Boost (Q, recharge ring), Look back (C, harvester with a rear header) and
Next (Tab). Taking the wheel sets the speed to 1×; 1, 2 and 3 change it, and leaving brings back the speed from before. Radar at top right with north marked, hay, the fleet, you as an arrow that points where the vehicle does, with the view cone from the same point, solid dots for balloons in
reach and rings for those too high. Fullscreen, mute and pause stay at top right. The movement key guide sits in the lower right corner, leaves after ten seconds of
driving and is always in the pause menu.

The view stays readable: the next balloon first, the tool second, the road third. Balloons that come close without being in
front of the tool give way, and bursts throw their scraps down and outwards, away from the reticle. Neighbouring
machines retract their tools before they reach the cab. The dashboard and the driver's own tools keep their
depth order in front of nearby scenery. Looking back in the harvester shows the low deck and cutter, with
the tall grain tank and exhaust visible only from outside.

What the tool does can be seen: a spray cone with droplets, a bale leaving the chute, rings of air, the hook and the bucket
swinging to the point they hit, a blob of concrete. Balloons burst into curved scraps of rubber. The cab leans into
braking and turning, wheels throw dust, grit streaks past; all of that rests with reduced motion.

### Results

Over the still arena: lives and cash stay on top, "Round cleared!" in the lettering of the film strip, "No lives lost" or the number, then four plates:
best vehicle with its portrait and pops, money counting up with its parts and flying to the cash plate, best chain (stamped "Your best" when it is),
and "121 pops, layers included" from 55 balloons with the time. A wave without a loss is stamped "Flawless". One line says
what comes next. **It waits for you**: "To the garage" is gold and on Enter. Input is ignored for the first
500 ms so a held key cannot eat it. Afterwards a "Last round" chip beside the garage's cash opens the same
plates again, with **Save replay**.

- **Victory:** "Barn saved!" over the player's **whole fleet, lined up in low evening sun with the tools they built**,
  balloons drifting off, confetti, totals, best vehicle in front. Gold and Enter: **Keep playing**, round 21
  in freeplay. Then "Next: the yard", which opens New run with the yard chosen and asks before it replaces the
  save, Save replay, Title.
- **Defeat:** the arena drains of colour. "They got through", the round reached, and the useful part: **what got
  past you**, the two costliest groups with the lives each cost, their height against your fleet's or "reached, but the time
  ran out", and **what you can do about it with the money you go back with**, one fix for as much of it as
  possible: "Buy a blower, $510. With it your fleet reaches both", or, when nothing affordable helps, "Sell a vehicle or start over". Gold and Enter: **Retry
  round 9**, from the save made before the wave. Then New run (asks), Save replay, Title.
- **Totals** (pops, best chain, Rushes, best vehicle) are counted round by round under their own storage key. The save
  format does not change; an old save starts counting now.

### Garage

A full-screen 3D workshop, not a dialog: tools on a pegboard, shelves, tyres, a trolley, roller door, lamps with
warm pools of light, a hazard-edged turntable. The camera frames each vehicle, booms and upgrades included, inside
the space the panels leave free. The selected vehicle stands on it wearing its real upgrades; drag to turn, wheel to zoom, "Run tool" (T)
to see it work, both named on the screen. Sell stands beside them, on the vehicle's side, far from the way out. Vehicle tiles say Parked when they are not deployed. Replaces the inspect dialog. Tabs top left, wave strip beside them, cash top right, "To the
arena" bottom right. The strip is a button: it opens the same Details as Next wave. Under it, the biggest news of the next three rounds (`logic/ahead.ts`, tested): a balloon kind you have not met first, with its picture and what it does, then the ground. An upgrade is only named for a vehicle that can still take it.

- **Shop:** eight tiles bottom left, a mint tick on those that close the gap. Name with a "good at" chip and up
  to two "can't" chips. Right: the reach chart with this vehicle added; damage per second, range, speed and grip against
  the best of the eight; Buy, by click only; here you pay at once and it waits in the garage. If you own one that is still parked, the plate says so and offers
  "Deploy yours" first. "Strengths, weaknesses and partners" opens the full text.
- **Upgrades:** all four paths in one board, no scrolling. Rule in one line: "Pick two. One can reach tier 5,
  the other stops at 2." Closed paths fold to one line that says why, and
  open read-only on a click, so all tiers can still be browsed. Tier art is enamel badges in the path's
  colour; tier 3 of the special path carries a star because it unlocks the vehicle's ability. The tier that
  fixes the coming wave is preselected, otherwise the next affordable one. **One detail card**: before and after,
  whether it fixes this wave and if not why, what it closes for good, Install with price. The model wears the
  tier while it is inspected. Sell asks once and shows the refund; when
  selling or an ability would leave you unable to buy a vehicle, the button says so.
- **Abilities:** three rows with level pips (bought, faster recharge, second charge), and the effect drawn at its
  real size on the player's own arena, which keeps rendering for this tab and is framed in the free space. One
  detail line, one Install.
- The gold follows rule 2 here too: "Deploy crane to close the gap" sits on To the arena when that is the fix;
  Buy or Install is gold when that is.

### Pause, settings, how to play

- **Pause:** Resume, Settings, How to play, Quit to title (with what happens to the round). All keys of the current
  mode are listed beside, view and zoom included.
- **Settings:** volume for everything, music and effects, mute, text size (100, 115, 130 %), motion (follow system, full, reduced), camera
  leans to the fight, camera shake, graphics (high, low), grid. Own storage key, separate from the save.
- **How to play:** four cards with short looping clips from the engine. Reach and Armor show both sides, with a cross and a tick: the harvester passes under a high-flyer, the crane gets it; the header bounces off armor, the bucket breaks it. Pop Rush and Drive show one. The clips load when the dialog opens (2 MB), and reduced motion shows stills. Then a Controls tab, a Vehicles tab.
- Every dialog traps focus, closes on Esc and returns focus to its opener (issue #7).

### First run

Play, then three hints from the foreman tied to state, never blocking, one at a time and with nothing else in gold: "This one
reaches them" on the harvester in the dock; "Put it on the floor. Click a free spot"; "Your harvester drives itself. Pop them all
in 3 minutes. Any left cost lives." on Start wave. Before a wave, cream chevrons on the floor show the gates balloons
really use, with a few balloons of the right kinds waiting there. Each leaves when done and never returns. The first
drive gets one more. A gap, the chain and an armed ability need none: the advice card, the chain panel and the instructions under the
clock already say in words what to do.

**Settled after the last review.** These points override the frames where they differ.

- **Vehicles stay readable in a crowd.** A balloon behind a machine disappears behind its solid parts. A balloon
  passing in front of a cab softens as a whole, keeping its rim, fins and badges together. The front row shows
  the clearest armor straps, wings and regrowth. When two vehicles overlap on screen, their names from the rail
  appear in nearby clear space. A name waits if it would cover a vehicle, a balloon, another name or a panel.
- **Placing shows the real toy** in its final size and outline, lifted a little, on a footprint that lies on the floor under it. The
  outline is mint where it fits and coral where it does not. After each landing the next parked vehicle comes into the hand,
  and the plate says "Next: crane" while more wait. "To the arena" does the same when something is parked.
- **The cab stays free.** No speed plate, since the dial shows it: gear and "pops by you" sit in the centre plate, which stays between the
  dials. The key guide is small and leaves after 10 s. The outlined balloon is always the one the plate describes.
- **The radar keeps what it had:** range circle, colour per balloon kind, ring for armor. Balloons too high are hollow. Dense spots grow
  with their number, and the count stands beside it.
- **Lowered high-flyers** show their remaining seconds as a ring that runs out.
- **Victory** keeps the left third free of vehicles, tall booms on the right.
- **Results** add up: the cash plate counts to the balance after the round. The forward button stands bottom right, where Start wave is.
- **Balloon names** come back on hover in a crowded chart, and the shield says "of these armored".

## 5. Where every old control goes

| Today                                                          | New place                                                                                                               |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Rotate view V, zoom +/−, grid                                  | Top right buttons in deploy and combat, same keys, shown on hover and in the pause menu; grid in deploy and in settings |
| Mute                                                           | Top right, one click, at the wheel too; volume in settings                                                              |
| Pause Space, P/Esc while driving                               | Top right and keys. Before a wave nothing runs, so the button there shows a menu sign                                   |
| New run (sliders icon)                                         | Title                                                                                                                   |
| Help                                                           | Title, Pause                                                                                                            |
| Buy 1–8, rotate R, recall Del, garage G, Enter                 | Same keys, shown on the controls                                                                                        |
| Inspect dialog, run tool, compare upgrades                     | Garage turntable                                                                                                        |
| Vehicle hover card                                             | Dock and shop hover: portrait, chips, reach frame in the chart                                                          |
| Targeting select                                               | "Goes for" on the open fleet card                                                                                       |
| Briefing: hay, oil, fleeing, regrowth, matchups, future rounds | Details drawer                                                                                                          |
| Coverage warning during the wave                               | Line under the top plate                                                                                                |
| End wave early with price in lives                             | Bottom right                                                                                                            |
| Launch check                                                   | Kept, with the chart                                                                                                    |
| Fleet status texts                                             | Fleet cards, one or two words, full text on hover                                                                       |
| Sell value                                                     | Upgrades tab                                                                                                            |
| Replay export after any round                                  | "Last round" chip in the garage, victory, defeat                                                                        |
| Fullscreen                                                     | Top right, one click, at the wheel too                                                                                  |
| Pan with right mouse drag                                      | Same                                                                                                                    |
| Chain countdown                                                | Line under the chain segments                                                                                           |
| Pops per vehicle in a wave                                     | Open fleet card; at the wheel beside the speed; best one in results                                                     |
| Tool range in metres                                           | Shop and upgrade stats                                                                                                  |
| Freeplay                                                       | Victory                                                                                                                 |
| Drive F, Q/W/E, 1/2/3 speed                                    | Same                                                                                                                    |
| Focus the aim, Shift                                           | Same, in the key guide at the wheel and in the pause menu                                                               |
| Tab to the next vehicle                                        | Same, only while driving. From above, Tab moves the focus as on any page                                                |
| "Layered · partial"                                            | Half-filled portrait with "part" under the chart                                                                        |
| Browsing tiers of a closed path                                | A folded path opens read-only                                                                                           |
| Deployed or parked in the garage                               | "Parked" on the vehicle tile                                                                                            |
| Hold left mouse to fire an aimed tool                          | Same, said on the target plate                                                                                          |
| "Click to engage mouse look", right-drag fallback              | Same, one plate until captured                                                                                          |
| Driver compass and headings                                    | Compass strip, north on the radar                                                                                       |
| Tool recovery, shot blocked, stuck hints                       | Tool gauge and target plate                                                                                             |
| Balloon types and pop total in a wave                          | Types-left strip; pops and time in results                                                                              |
| Targeting at a glance in the fleet list                        | Label on the card when it is not Nearest                                                                                |
| "Ready" countdown                                              | "Ready?", "Pop!"                                                                                                        |
| Vehicle ability: button only                                   | X, from above and in the cockpit, where E still works                                                                   |
| Enter leaves the garage, starts, ends a hopeless wave          | Leaves and starts as before; ending a wave now needs a click                                                            |

## 6. Look

**A die-cast toy range presented like a console game.** The interface is made of the same stuff as the
vehicles: moulded, painted, chunky, lit from above.

- **Material.** _Plate_: navy moulding, lit top edge, dark outline, thick lower lip, contact shadow. _Well_: a
  recess in a plate. _Key_: a raised button whose lip compresses when pressed. These three make every small surface. _Panel_: enamelled steel with bolts, worn edges and a grain, for dialogs and every large panel (Next wave, shop, upgrades, abilities, what got past you).
- **One real thing per dialog** hangs over the edge of its panel, rendered from the game's own 3D parts: an alarm clock (Paused), a toolbox (Settings), a blueprint (How to play), keys (New run), a clipboard (Details), a warning lantern (Launch check).
- **The foreman** is the one person in the game: yellow helmet, red braid, dungarees. They point in the first-run hints and How to play, cheer over a round without a loss and the victory, and worry in the launch check and the defeat. Always beside a panel, never over a button, and never more than one short line. Narrow screens leave them out of dialogs.
- **Portraits are the toys from the floor.** The eight vehicles in dock, rail and results have the colours, white cab roof and outline of the arena models, in front of a lit stage in a colour of their own; under the reach chart stands a simpler set drawn for 20 px (`public/vehicles/small`). The detailed models are for the garage and the driving view.
- **The place shows in the interface.** Each main panel carries a _sign_ made of what the place is made of: barn boards in the barn, steel with hazard ends in the yard and the garage. The garage key in the dock is a little roller door. Signs only carry a panel's name, never a
  state, and stay within three materials.
- **Colour.** Navy 950–600 for structure, because the world is green, sand, red and grey. Cream text. Gold
  is "go" and money. Mint good, orange risk, coral danger, sky for abilities. Four path colours. Nothing
  outside the token file.
- **Type.** Lilita One for names, numbers and actions; Rubik for reading. Self-hosted.
- **Scale.** All sizes in rem; the root follows the smaller of width and height (16 px at 1600×900, 19.2 at
  1080p, 25.6 at 1440p) and never drops below 14 px. Reading text has its own factor, the
  text-size setting, and a floor of `max(13px, …)`, axis labels included. 1280×720 fits everything with a
  shorter chart (see the `compact` frame). At 130 % the words grow and wrap, the chart shortens, and the rails
  scroll inside themselves; nothing leaves the screen. Below 1280×720 the rails narrow and the dock shows portraits and prices
  only; below 960 px wide the panels become tabs over the arena. Nothing gets unreachable.
- **Icons.** One solid SVG set, one meaning each: chevrons are Boost, a dial is Speed, a star is a vehicle's own
  ability, a flame is Pop Rush, a crosshair is the Attack path, a burst is a tool at work, a turning tile is the
  camera, a mirror is Look back, a roller door is the garage, a wrench is Upgrades, a pressing finger is Abilities.
  Each of the eight special paths has its own.
- **Each arena leaves its mark** on the round plate: barn red, yard steel.
- **Hazard tape** only for risk, the logo and the turntable's edge.
- **World.** The arena sits in a patchwork of fields with trees, a sky dome with a horizon glow in perspective
  shots, softer fog, a vignette. No void at any camera angle. (Prototyped in the renderer.)
- **The floor is worked ground**, not a flat colour: packed dirt with ruts, straw and worn paint in the barn; slabs,
  joints, oil stains and painted bays in the yard; gates with posts, lamps and flags where the balloons enter.
- **Combat is the showpiece.** The arena runs on beneath the panels and off the screen, and the camera leans towards the
  fight, slowly and with no cuts: as close as it can while no balloon, no vehicle and no gate that balloons still come through
  sits under a panel. The panels are data, `COMBAT_ZONES` in `src/ui/logic/layout.ts` (resources, round plate, advice line,
  ability keys, fleet side); a panel that moves has to move there too. Zooming, panning or an armed ability stops the
  camera, and a setting turns it off. From above, vehicles are **simple toys of their own** (`toy-fleet.ts`): one signature
  body colour, white cab roof, dark running gear, no decals, nothing thinner than about 1.5 px, and one broad part per upgrade
  path. The detailed models belong to the garage and the driving view. Vehicles grow to 1.32 times their size in
  open space. At close quarters the tools retract and each vehicle fits the space left by its neighbours, walls and
  live obstacles. The fit includes steering, recoil and swinging loads. Each vehicle has its own ink outline, with
  a second coloured line for placement and abilities. Debris stays beneath the balloons and clear of the fleet.
  **Every kind of balloon has an outline of its own**, the same from above
  (`balloon-sprites.ts`), from the cab (`balloon-batch.ts`) and in the interface (`BalloonIcon.tsx`): plain ones are round,
  layers are five petals round the next colour, armor is a bolted steel box, a high-flyer is a pointed dart with fins and a
  white arrow, a hay carrier has an angry face, a tuft of straw and its crate. Added armor is a steel belt that sticks out on both
  sides, wings mean it runs away, a bright green edge that it heals. Colours come from `balloon-paint.ts`: layers are a
  sunset (yellow, orange, magenta, violet, each darker than the last), so blue belongs to the high-flyers alone, and the
  outlines still tell the kinds apart without red and green. From above a balloon is a picture that faces the camera, drawn from
  back to front in one draw call. In a pile the **first row is large, bright and whole**; those behind it shrink, lose
  colour and fall into its shade. In a crowd one burst per gate leads and the others shrink to crumbs. At most 18
  scraps live at a gate, they are gone within about half a second, and they **lie under every living balloon**. Pop words are
  one at a time and only for big hits. During a Rush the floor
  darkens and every vehicle stands in a pool of gold light. Coins fly from big pops to
  the cash plate. Warm key light, crisp shadows, cool fill.
- **Upgrade art.** All 160 tier badges share one cream enamel tile with a path-colour foot and a tier stamp.

**Motion.** One slice of about sixteen seconds (buy, place, start, Rush, results, garage) plays in the real engine and is the bar for every
screen. The parts live in `src/ui/kit/` (`motion.css` and one file per effect) and `src/render/ArrivalFx.tsx`.

**Rules.** Heavy things fall, squash and settle. Fast in, soft out. Only transform and opacity move, apart from the lip of a
pressed key and the confetti canvas. State changes first and the picture follows, so no input ever waits; copies of old panels
and all effects ignore clicks. What stays on both screens (cash, round, buttons) does not move. Every effect removes itself.
Rays and rings last under half a second and nothing but the Rush frame, which has a slow shimmer, stays over the fight.

| Moment                   | What moves                                                                                                                                    | Time and easing                                                     | Sound cue                                         | Reduced                 |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------- | ----------------------- |
| Key pressed              | Key drops onto its lip, springs back past its rest; also when pressed from the keyboard                                                       | 50 ms down, 240 ms spring back                                      | `press`                                           | Down, no spring         |
| Panels come              | From beyond their own edge, a small overshoot, 30 to 60 ms apart                                                                              | 340 ms, ease out                                                    | none                                              | 100 ms fade             |
| Panels go                | A lifeless copy slides back to its edge, the next screen is live already                                                                      | 140 ms, ease in                                                     | none                                              | Gone at once            |
| Buy                      | Price drops out of the cash plate, coins arc to the vehicle                                                                                   | 640 ms a coin, 38 ms apart; quick, slow at the top, quick           | `buy`                                             | Number changes          |
| Vehicle placed           | Falls 1.7 m with a stretch, squashes to 70 %, hops once, rocks; ring, dust and clods                                                          | 220 ms fall (gravity), 600 ms settle, dust gone after 800 ms        | `place`                                           | Stands there at once    |
| "Ready?"                 | Letters drop one by one, stretch, squash, settle                                                                                              | 440 ms a letter, 30 ms apart; leaves in 150 ms                      | `count`                                           | 100 ms fade             |
| "Pop!"                   | The whole word is thrown at the screen, squash, short rays                                                                                    | Hits after 130 ms, settles by 420 ms                                | `go`                                              | 100 ms fade             |
| Chain step               | Segment pops out white hot, higher the closer the Rush is; the count jumps                                                                    | 260 to 380 ms                                                       | pop, pitch rises with the chain                   | Segment fills           |
| Pop Rush                 | Segments fuse into a burning fuse, gold frame thumps in; first Rush of a wave: rays, title drops letter by letter, a band of light crosses it | Frame 380 ms, title 660 ms, gone after 1.3 s                        | `rush`                                            | Fade; frame, no rays    |
| Money comes in           | 3 to 12 coins arc to the cash plate; it jumps and counts with each one                                                                        | 640 ms a coin, 38 ms apart                                          | `coin` per landing                                | Number changes          |
| "Round cleared!"         | Letters drop, rays, light band, two paper cannons                                                                                             | 830 ms, light 520 ms, paper 3.4 s                                   | stinger `cleared`                                 | Fade, no paper          |
| Verdict or tier stamped  | Comes down large and tilted, squashes, ring and rays run out                                                                                  | Hits after 170 ms, settles by 420 ms                                | `install`                                         | 100 ms fade             |
| Results plates           | Four plates fall one after the other, a line of light and dust under each, numbers count up and jump at the end                               | Land after 200 ms, 110 ms apart; count 500 to 700 ms                | `place`, quieter each time; `tick` while counting | Fade, final numbers     |
| Arena to garage and back | Roller door falls, bounces, dust; scene changes while it is shut; it rolls up                                                                 | 250 ms down, 90 ms shut, 300 ms up: 640 ms plus building the garage | `place` (a `door` thud is still to be made)       | Cut, then a 100 ms fade |

**Order in the results.** Title at 0, stamp at 0.62 s, plates from 0.78 s, coins at 1.99 s. Everything has settled at 3 s; then it waits.
Enter moves on at any time after the first half second; money still in the air is simply there.

**The door never waits in normal play.** `prepareGarage()` (`src/render/showroom-prepare.ts`) starts on the deploy screen and builds the
garage in slices of about 8 ms between frames, long before anyone can need it; the results never share a moment with it. Measured with software
rendering, opening then blocks the page for 0.26 s in a small window instead of 2.8 s, and what is left is mostly the drawing of one frame.
On a real graphics card this is still to be measured. Someone who opens the garage in the first seconds sees the shut door with a small
"Opening" light a little longer.

**Cost.** 55 animations at most at once in the slice, one draw call and about 94 triangles for the landing dust and only while it lasts, one canvas for
the paper at screen size. Nothing runs between effects except the Rush frame and the spark on the fuse.

Title to arena: the camera pulls up from the hero shot.

**Sound.** A toy brass band meets a workshop, all of it synthesised: no audio files. The score is in G, in 4/4, at
92, 115 and 138 beats a minute, so scenes hand over on a bar line. Title, deploy, garage and wave have their own piece;
the wave adds players as the arena fills, again in the last thirty seconds, and an anvil and brass during a Rush.
Short pieces mark wave start, round cleared, victory and defeat. Under it lies a quiet bed for the barn, the yard and
the garage. Cues: hover, press, buy, install stamp, refuse, countdown, each of the last ten seconds, chain steps that
climb the scale of the music, Rush, coin roll. Volume, music and effects are separate settings; everything sleeps
when muted, and music and ambience stop while the wave is paused.

## 7. Build

`App.tsx` (2,012 lines) becomes a shell that picks the screen. State, actions and the loop move to `useGame`.

```
src/ui/kit/       Plate, Key, Dialog (focus trap), Icon, BalloonIcon, Meter, ReachChart, RollingNumber
src/ui/screens/   Title, NewRun, Deploy, LaunchCheck, WaveDetails, Combat, Driving, Garage, Results,
                  EndScreen, Pause, Quit, Settings, HowToPlay
src/ui/hud/       TopBar (resources, round plate, system bar), FleetRail, Notice, World
src/ui/game/      useGame (state, actions, keys), storage
src/ui/logic/     advice (the one recommendation), firepower, rescue (what helps against balloons out of reach), reach (chart geometry), wave-progress (pops to go),
                  settings, coach, postmortem (what got past you),
                  run-stats (totals)
src/ui/styles/    tokens, kit, one file per screen, in cascade layers. The old styles.css and driver.css go.
src/render/       Countryside, SkyDome, ArenaTerrain, CinematicStage (title and victory), Showroom, safe-area framing, balloon marks and reach
                  rings, gate chevrons, bursts, Rush light
```

`src/ui/logic` is pure and unit tested. Copy in `data.ts`, previews and tooltips follows rule 8.

**Performance.** One arena canvas for title, deploy, combat and driving; one showroom canvas that is prepared
once and draws nothing while the garage is closed (it keeps about 80 MB of graphics memory). While it is open the arena stops rendering (except on the Abilities tab,
which shows the arena instead of the showroom). HUD at 10 Hz. Only transform and opacity
animate. No `backdrop-filter` over a running canvas. **Budget** at 1080p on a mid-range laptop GPU, busiest wave: 700
draw calls, 1 M triangles, 200 live shreds, one shadow map. Measured in the frame `rush` (393 balloons, nine vehicles): 144 draw calls,
626,000 triangles, at most 18 scraps at a gate; driving about 65 and 570,000. The frame rate on a real graphics card is still to be measured. Graphics "low" drops shadows, sparks, pixel ratio above
1 and far scenery. If ten seconds of a wave run below 40 frames a second the game offers low once, and never
switches by itself.

**Order of work**

1. Foundation: tokens, fonts, kit, icons, logic with tests, settings, and the blank-arena fix.
2. In parallel, one owner each, no shared files: (a) title, new run, pause, settings, how to play; (b) deploy and
   launch check; (c) combat, results, end screens; (d) garage; (e) driving.
3. Integration: `App.tsx`, transitions, sound, old CSS and components deleted.
4. Review of the running game at 1280×720, 1440×900, 1920×1080 and 2560×1440, at 100 and 130 % text; README.

## 8. Done means

- Every scene shot at all four sizes: no overlap, clipping or horizontal scroll.
- No text under 13 px; text contrast at least 4.5:1.
- From a first visit to a running wave in four inputs: Play, pick the harvester, place it, Start wave.
- Every row of section 5 works, with its key.
- The `rush` moment is a pass or fail picture: every vehicle can be found at a glance and every balloon type told apart.
- Existing tests pass. Pause focus is tested by behaviour, not by reading source text.
- Rounds with oil and rough ground render with third-party hosts blocked.
- A fresh reviewer scores the running game on the three goals, and what they find gets fixed.
