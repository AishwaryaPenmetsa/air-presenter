# ✋ Air Presenter

A hands-free slide presenter that runs entirely in your browser. Point, pinch and swipe in front of your webcam to move through slides, point with a laser, draw, highlight and erase, with no clicker or mouse.

<!-- Add a screen-recording GIF here, e.g. ![Demo](demo.gif) -->

## Features

- **Laser pointer** with a fading trail, or a **spotlight** that dims everything except where you point
- **Pen, highlighter and eraser**, with 5 colours and 2 thicknesses
- **Gesture toolbar**: hold your finger on a button to select it, no mouse needed
- **Slide navigation** by holding at the screen edge or swiping an open palm
- **Load your own slides** as images (export from PowerPoint or Google Slides as PNG/JPG)
- **Save annotated slides** as PNG
- Live **camera preview with hand skeleton**, FPS counter, presentation timer and progress bar
- **Automatic camera selection**: prefers the built-in webcam, detects a black feed and tries the next camera
- Keyboard shortcuts as a backup

## Gestures

| Gesture | Action |
|---|---|
| ☝ Point (index finger only) | Laser pointer / spotlight |
| ☝ Hold on a toolbar button (~0.7 s) | Select tool, colour, size, undo, clear, save |
| ☝ Hold at the left or right screen edge (~0.8 s) | Previous / next slide |
| ✋ Open palm, swipe sideways | Previous / next slide |
| 🤏 Pinch (thumb + index) | Draw, highlight or erase, depending on the selected tool |
| ✊ Hold a fist (1 s) | Clear drawings on the current slide |

**Keyboard:** `←` `→` slides · `P` pen · `H` highlighter · `E` eraser · `S` spotlight · `1`-`5` colours · `Z` undo · `C` clear · `F` fullscreen

## Run it

1. Download or clone this repository.
2. Open `index.html` in **Chrome or Edge** and allow camera access. (An internet connection is needed the first time, to load the hand-tracking model.)
3. Optional: serve it locally instead, with `python -m http.server` and then open `http://localhost:8000`.

### Using your own slides
Export your deck as images (PowerPoint: *File → Export → Change File Type → PNG → All Slides*), click **Load slides**, and select all the images. They are ordered by file name.

## How it works

- **Hand tracking:** [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) returns 21 landmarks per frame, running in the browser (GPU if available, CPU otherwise).
- **Gesture recognition:** rule-based. Finger extension is the distance from the wrist to a fingertip compared with the distance to the finger's middle joint. A pinch is the thumb-to-index distance divided by hand size, with hysteresis so it doesn't flicker. A pose must hold for 3 frames before it counts.
- **Stable pointer:** hand position is mapped to the screen with comfort margins and smoothed adaptively, so small jitters are filtered while fast moves still follow.
- **Dwell selection:** toolbar buttons and screen edges trigger after a short hold with a progress ring, which avoids accidental activation.
- **Rendering:** slides and annotations are drawn on an HTML canvas. Strokes are stored in slide-relative coordinates, so exports line up with the original image.

## Tips and troubleshooting

- Face a light source and keep your hand about an arm's length from the camera.
- **Preview is black?** Close other tabs and apps using the camera, check for a privacy shutter, or press **Switch camera**.
- **Phone camera showing up?** Pick your laptop webcam in the dropdown. The choice is remembered.
- Low FPS: close other tabs and check that your browser has hardware acceleration enabled.

## Privacy

Video is processed locally in your browser. Nothing is recorded or uploaded. The hand-tracking model and library are downloaded from a CDN when the page loads.

## Limitations

- It presents its own slide viewer. It cannot control PowerPoint or other apps, because web pages cannot send keystrokes to them.
- Rule-based gestures can misfire in poor lighting or with a cluttered background. Only one hand is tracked.
- The eraser removes whole strokes, not parts of them.

## Ideas for next steps

- Direct PDF import
- Left-handed mode and adjustable gesture sensitivity
- Partial-stroke eraser and shapes
- Learned gesture classifier instead of rules

## Tech

HTML, CSS, vanilla JavaScript, Canvas API, MediaPipe Tasks Vision.

## License

MIT, see [LICENSE](LICENSE). MediaPipe is licensed under Apache 2.0 by Google.
