# Event Day Guide: Kreo Glyde Booth

For the people running the booth. You don't need any technical knowledge.

## Setup (10 minutes before opening)

1. Connect the booth laptop to **Wi-Fi**. Some mobile hotspots block the game's address.
2. Open **http://147.93.28.61:1212** in Chrome. Type the `http://` part; don't let the browser change it to `https://`.
3. Press **F11** for full screen.
4. Turn the **MUSIC** switch (top right) on or off. **KEY SOUNDS** turns the typing clicks on or off.
5. Optional: open http://147.93.28.61:1212/#board on a second screen or TV to show the live leaderboard.

## How a player plays

1. They fill in **Name, Phone, Email** and tick the box, then press **Ready → Start**.
2. A paragraph appears. **The 30-second clock starts on their first key.**
3. They type as much as they can, as accurately as they can.
   - **Mistakes** cost "hull". If they fix a mistake before pressing space, it doesn't count.
   - **Clean words in a row** build a "warp" multiplier, which boosts the score.
4. When the time is up, their score saves by itself and their rank appears.
5. Press **Next Player →** for the next person.

## Rules to tell players

- **One try per person.** The try starts the moment you press **Ready → Start**, so be ready to type. The game checks phone numbers and emails, so the same number or email can't play twice, even if it's typed differently.
- Only their **name** appears on the leaderboard. Kreo uses the phone and email only to contact winners.
- Score = speed × accuracy. **Accuracy matters**: a fast run full of mistakes scores lower than a clean, steady one.

## If something goes wrong

| Problem | What to do |
|---|---|
| Page won't open on a phone | Switch to Wi-Fi. Mobile data sometimes blocks this address. |
| "You've Already Played Before" | That phone or email already has a score. It's one try per person, so show them their saved rank. |
| "Couldn't Save Your Score" | Press **Try Again**. If it keeps failing, check the internet connection. |
| "This run expired" | The run was left open for more than 30 minutes. Press Next Player. The player may need `allow-retry` to play again. |
| Screen looks stuck | Refresh the page (F5). Nothing saved is lost. If they were mid-run, that run is lost too, and the next row applies. |
| "…has already started a run" | Starting a run uses up the one try, so a crashed or closed page blocks a second start. If it was a genuine crash, write down their phone number and ask the developer to free them (`allow-retry`, see HANDOFF.md). |
| A player says their details were typed wrong | The developer can fix it in the database. Write down their name and the correct details. |

## After the event

Ask the developer for the **winners list** (a spreadsheet of everyone's name, phone, email and score, best first). See HANDOFF.md, "export every entry".
