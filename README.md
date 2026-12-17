# Gym tracker

A phone app for logging workouts between sets. It works offline, has no account, and keeps all data on the phone.

- Upper loads your exercises. Lower saves the ones you pick the first time. Custom is pick as you go.
- Each set starts with what you did last time. If nothing changed, logging is one tap.
- Smith machine: tap plates onto the bar. Total = bar + 2 × one side.
- A rest stopwatch starts after every set and stays right if the phone locks.
- Progress compares set 1 with set 1, set 2 with set 2, by workout or by week.

## Put it on your iPhone

The app needs an `https` address once, to install. After that it runs without signal.

1. Double-click `publish.cmd`. It creates the GitHub repository, then offers to put the app online with GitHub Pages. On a free GitHub plan, Pages needs a public repository.
2. Wait a minute or two for the address it prints to start working.
3. Open the address in Safari, tap **Share > Add to Home Screen**, and open it from the new icon.
4. Only then import or log anything. Safari and the installed app store data separately.

To publish a change later, commit it and run `publish.cmd` again. The app offers the update on its first screen.

Any static host works too: run `npm run build` and upload the `dist` folder.

### Check on the phone

These depend on a real iPhone and cannot be tested automatically:

- [ ] Opens from the Home Screen icon in airplane mode
- [ ] Screen stays on during a workout (iOS 18.4 or later)
- [ ] Lock the phone for two minutes mid-rest: the stopwatch includes them
- [ ] Copy instructions for AI, then paste the reply back in
- [ ] Save a backup through the share sheet and find it in Files

## Import old notes

**More > Import or restore > Copy instructions for AI.** Paste that into any AI chat, add your notes, and paste the reply back. The app shows everything before saving and flags sets it was unsure about. The format is described in [`src/import/instructions.md`](src/import/instructions.md), which is also the text the button copies.

## Develop

Needs Node 22.12 or later.

    npm install
    npm run dev       # local development
    npm test          # calculations, dates, import, backup
    npx playwright install webkit
    npm run e2e       # phone-size browser tests
    npm run check     # everything

If `node_modules` came from another operating system, delete it and run `npm install` again.

`upper-log.txt` and `history/` hold personal data and are ignored by Git. The tests that use them skip themselves when the files are missing.

See [PLAN.md](PLAN.md) for design decisions.
