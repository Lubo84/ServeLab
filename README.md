# ServeLab

[Open ServeLab](https://lubo84.github.io/ServeLab/)

A mobile tennis practice app. Use the live camera or import a video to follow the ball from racquet contact to its first bounce. Try the built-in simulated serve to see the flight trail and quarter-speed replay.

## On court

1. Prop your phone in landscape outside the sideline. Keep the toss, contact, both service lines and the rebound in view. Use a yellow ball in good light and record at 60 fps if available.
2. Choose **Live camera** or **10-serve challenge**. Allow camera access, then calibrate the court by tapping the four outer corners of the combined service boxes in the order shown.
3. Serve one ball at a time. Recalibrate if the phone moves. Review the contact, landing and assumed contact position before saving.
4. In the challenge, earn a point by reaching your target speed and landing in the correct box. Repeat a serve if the app misses the track.

## What the number means

ServeLab estimates average horizontal speed from contact to first bounce. It divides the estimated ground distance by elapsed time. Without calibration, the quick estimate assumes about 17.4 metres. The contact position is adjustable. Occlusion, motion blur, camera angle, slow-motion playback and frame timing can affect the result.

Use it for practice comparisons. Accuracy has not been validated against a radar gun. Check close line calls manually.

## Privacy and hosting

Video analysis runs on the device. ServeLab saves results to local browser storage when you choose to save them. The app does not send footage to a server. The included demo videos are simulated.

The site is static and requires no build step. For development run `python3 -m http.server 8000` in this folder and open `http://localhost:8000/` on the same computer. Use HTTPS for camera access on a phone.

Font licences are included in the assets folder for Barlow Condensed and DM Sans.
