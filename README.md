# ServeLab · Courtside

[Open ServeLab on your phone](https://lubo84.github.io/ServeLab/)

ServeLab tracks a tennis ball from the toss through racquet contact and first bounce. Try the simulated serve with **Try demo**, or use a live camera or a video already on your phone.

## Set up once and serve

1. Open the link in Safari on iPhone or Chrome on Android. Prop the phone sideways on a steady support outside the sideline, level with the net. Include the toss, both service lines and the rebound. Use good light and a yellow ball. Choose 60 fps if available.
2. Tap **Start camera** and choose the serving side. Tap **Set court**. Check that the green outline follows the combined service boxes. If needed, choose **Manual** and tap their four outer corners. Confirm the outline only when all four dots match the intersections.
3. Under **Contact spot**, adjust how far inside the baseline and from the centre mark you typically hit the ball. Turn on **Auto-save clear serves** if you want to record results hands-free, then tap **Use court**.
4. Switch to **Scoreboard** for large numbers or turn on spoken results. Serve one ball at a time with a few seconds between balls. Set the court again whenever you move the phone or change the angle.
5. Tap **Stop** to review your set. Close line calls, uncertain tracks and assumed distances require review. For the **10-serve challenge**, serve from one side and aim to land ten serves at your chosen speed or faster.

**Import video** scans for multiple serves in one recording. Use a fixed side view and normal playback speed. Tap **Set court** to map the unsaved serves from that angle, then choose which ones to save. If a clip was exported in slow motion, select the correct playback factor in Details. Clips with changes in playback speed need manual review.

## What the number means

**Practice estimate** means average horizontal speed from contact to first bounce. ServeLab divides the distance across the ground by elapsed time. A radar gun measuring speed just off the strings can read higher. An extra metre of distance over 0.45 seconds changes the estimate by 8 km/h.

The tracker estimates contact from the change in the ball’s motion after the toss and checks for an upward rebound. It fits the flight between observed frames. The four corners map the bounce onto the court. The default contact spot is 0.5 m inside the baseline and 1 m from centre. Without court calibration the quick estimate assumes a flight of about 17.4 m.

Blur, occlusion, other yellow objects, camera movement, incorrect calibration and skipped frames can produce missed or incorrect readings. Check close calls yourself. Real-world speed accuracy has not been independently validated.

## Release checks

The earlier release is [c3f508d](https://github.com/Lubo84/ServeLab/commit/c3f508ddc903a81491d51749899d75a88370a5af). Each comparison feeds the same simulated serves to both versions. Average absolute speed error is calculated only on serves that both versions measured. Counts include all measured tracks, so misses remain visible.

| Simulated input | Earlier tracks | Courtside tracks | In both | Earlier error | Courtside error |
| --- | ---: | ---: | ---: | ---: | ---: |
| Development set, 960 trajectories | 934 | 945 | 934 | 0.99 km/h | 0.67 km/h |
| Fresh set, 960 trajectories | 925 | 934 | 925 | 1.02 km/h | 0.68 km/h |
| Development set, 96 rendered ball sequences | 94 | 95 | 94 | 0.97 km/h | 0.68 km/h |
| Fresh set, 96 rendered ball sequences | 93 | 93 | 93 | 1.10 km/h | 0.66 km/h |

These tests use synthetic motion at 24, 30, 60 and 120 frames per second, varied perspective, noisy positions, missing frames, distractors and known court geometry. The rendered sequences exercise pixel detection on simplified backgrounds. They draw from the same simulator as the trajectory sets. Neither test establishes the error to expect from a phone on court.

Courtside produced zero readings in each set of 200 negative controls covering a lost ball, no rebound, missing toss or camera shake. The earlier version produced one false reading in the development set and zero in the fresh set. The separate court test found all 36 complete simulated outlines and suggested none for 36 incomplete views. Each real outline still requires confirmation.

To reproduce the tests from a full Git clone with Node.js 24, run the following from the repository root. The last command also requires FFmpeg. It checks three repetitions of the bundled simulated clip.

```sh
previous=$(mktemp -d)
git archive c3f508d | tar -x -C "$previous"
node checks/smoke.mjs
node checks/courts.mjs
node checks/compare.mjs "$previous" 38741 --check
node checks/compare.mjs "$previous" 20261220 --check
node checks/compare.mjs "$previous" 38741 --pixels --check
node checks/compare.mjs "$previous" 20261220 --pixels --check
node checks/smoke.mjs --video
```

## Privacy and hosting

Video and microphone analysis run on the device. Saved measurements and unit preferences stay in this browser. Replays last for the session. Export a CSV from History before clearing site data. The app does not upload footage.

The site is static. Serve the repository root over HTTPS for phone camera access. For local development run `python3 -m http.server 8000` and open `http://localhost:8000/` on the same computer. Font licences for Barlow Condensed and DM Sans are in the assets folder.
