# CadenceLock (Lite) — Keystroke Rhythm Authenticator

A responsive, local-first keystroke dynamics demo built with **Vanilla HTML, CSS and JavaScript**. It checks both the passphrase and the rhythm between printable keystrokes.

## Run locally
1. Download or clone this folder.
2. Open `index.html` in a modern browser, or serve the folder with a local static server (recommended).
3. Enroll by typing the same passphrase and pressing **Capture rhythm** three times.
4. Type the same phrase in the verification panel and press **Verify identity**.

No build step, framework, backend, or biometric library is required. The optional Google Fonts import is decorative; the app itself works without it.

## How the algorithm works
- `performance.now()` records a high-resolution timestamp for each printable keydown.
- `intervals(times)` converts those timestamps into inter-key flight times.
- Enrollment collects three interval arrays and averages each position to create the saved cadence profile.
- `scoreRhythm(expected, actual, allowedDeviation, normalized)` computes a score for each gap and averages them:

  `gapScore = max(0, 100 × (1 − relativeDeviation / toleranceRatio))`

  where `relativeDeviation = abs(actual − expected) / expected` and `toleranceRatio = sliderValue / 100`.
- A mean score of **70% or higher** grants access. The slider controls the allowed relative deviation: increasing tolerance makes the scoring more forgiving.
- Normalized Rhythm Mode divides each profile's intervals by its own mean, comparing relative rhythm shape rather than overall typing speed.

### Example for README Question 02
If an expected gap is **200 ms** and the actual gap is **300 ms**, the relative deviation is 50%. At the default 60% tolerance:

`100 × (1 − 0.50 / 0.60) = 16.7%`

At 50% tolerance it scores 0%; at 100% tolerance it scores 50%. The slider changes the denominator, so higher tolerance raises the score for the same timing difference.

## README questions

### 01 — Backspace, Shift and timestamp alignment
The `bindRhythmInput()` function attaches the `keydown` and `input` handlers. A held key is ignored when `event.repeat` is true. `Shift` is not a printable character (`event.key.length !== 1`), so it does not add a timestamp; `Shift+A` records the printable `A` keydown. On Backspace, the handler removes the timestamp at the caret (or the selected range) before the browser edits the text. `reconcile()` then compares the text length with the timestamp array and trims or safely fills any difference. Clearing the field empties the timing array. Paste and drag/drop are prevented.

For example, after five typed characters, two Backspaces remove the final two corresponding timestamps. Holding Shift does not add an extra entry; the following capital letter adds exactly one. This keeps one timestamp per character in the supported typing flow.

### 02 — Exact score and tolerance slider
The scoring function is `scoreRhythm()`. For 200 ms expected and 300 ms actual, deviation is `abs(300 - 200) / 200 = 0.5`. At 60% tolerance, score is `max(0, 100 × (1 − 0.5 / 0.6)) = 16.7`. Lower tolerance reduces the score; higher tolerance increases it. A score of 70% is required to unlock.

## Screenshots / UI previews

These preview images illustrate the app's main states and are included in the repository so the README has visual documentation. They are generated UI previews, **not direct browser screenshots**. For a final coursework submission, replace them with direct screenshots from your own browser after running the app.

## 1. Initial dashboard and enrollment
<img width="1440" height="1120" alt="01-dashboard-enrollment" src="https://github.com/user-attachments/assets/1d862600-42a4-469e-876e-0172361d9153" />

## 2. Three-capture enrollment completed
<img width="1440" height="1120" alt="02-profile-enrolled" src="https://github.com/user-attachments/assets/84e47289-0319-4f77-897d-008cc79a76bd" />

## 3. Successful rhythm verification
<img width="1440" height="1120" alt="03-successful-verification" src="https://github.com/user-attachments/assets/bc604de1-9e5e-4f58-bdd2-4edf90dd9e73" />

## 4. Denied attempt and recent attempt history
<img width="1440" height="1120" alt="04-denied-attempt-history" src="https://github.com/user-attachments/assets/6d73576e-fbc1-4562-903a-b55e5a076350" />

## 5. Security settings and tolerance control
<img width="1440" height="1120" alt="05-security-settings" src="https://github.com/user-attachments/assets/aa04b7df-fbeb-4c51-a286-cf3aa6e37151" />


## Deploy
This is a static site. Deploy the project folder using GitHub Pages, Netlify, or Vercel:
- **GitHub Pages:** push the files to a repository, then enable Pages for the `main` branch and root folder in repository Settings.
- **Netlify:** choose *Add new site → Deploy manually* and drag the project folder into the deploy area, or connect the Git repository.
- **Vercel:** import the repository and keep the default static project settings.

## Important security note
This is an educational prototype, not production authentication. Browser storage is not secure against local inspection or tampering; a typed phrase can be observed; timing varies with device, keyboard, focus, browser scheduling and user condition. A client-side score can be modified by the user. Do not use this project to protect real accounts or sensitive data. A production system would require server-side verification, secure credential handling, replay/liveness defenses, rate limiting, privacy controls and a carefully evaluated biometric model.


## Author
**Advik Pandey**
