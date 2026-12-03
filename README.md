# Engram · Memory Palace

Jules’ English-language personal memory space combines four personal photographs with five credited guest photographs. Each has a compact and a full Apple SHARP reconstruction.

## Explore

- On the entry page, drag Jules to spin the modeled character through 360 degrees. Drag vertically to tilt the view. Drag his shoes to move him across the platform, or tap his body to make him jump and wave. Touch his pink brain to enter the archive. With keyboard focus on the character, arrow keys turn, WASD walks, Space plays and Enter enters.
- After the portal, photographs hang in a pearl-grey fog as loose clouds of coloured Gaussians. Pick a collection at the top to fly toward its island. Scroll over a cloud, pinch, or select it to bring the particles together. Its full SHARP reconstruction comes into focus with feathered edges. Keep scrolling to travel farther into the image. The date above the fog comes from the photograph when known.
- Drag elsewhere to look around. WASD moves, Shift moves faster, Q/E change height and Shift-drag pans. The head-tracking control (T) optionally uses the front camera for local parallax. Leaving the fog releases the camera. Sound toggles the ambient air and the selected track. Tab to a memory and press Enter to approach it using the keyboard. Return to the fog or Escape pulls back from a photograph. Escape from the fog returns to the entry page. Browser Back also returns to the entrance.
- The entry page’s play button opens the official Spotify player for **Innerbloom** by RÜFÜS DU SOL. Playback availability depends on Spotify and browser autoplay settings.

## Add memories

Open **Add memories** from the entry page. Original uploads, thumbnails, optional face descriptors, visit counts and reconstructed scenes are saved in IndexedDB for this browser and origin. Clearing site data removes local additions. The starter collection ships with the app.

With **Build in 3D with Apple SHARP** enabled, a worker downloads the pinned ONNX graph and weight pack (approximately 662 MB total) from Hugging Face. Inference runs on the device. Desktop Chrome on Apple Silicon with WebGPU has been tested. Model conversion needs substantial free memory. After a failed or interrupted conversion, reopen **Add memories** to retry. A saved photo can also be converted later.

Repeated imports and visits bring the corresponding node closer to the centre and increase its size. Entering the same name on two images connects their nodes. **Link similar faces on this device** enables local descriptor comparison against the starter photographs and other opted-in memories. Matches are approximate.

## Development and checks

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright exercises the production build, including the Gaussian viewer, upload persistence, duplicate handling and navigation. Set CHROME_CHANNEL=chrome to use an installed Chrome. GitHub Actions runs the checks on pushes and pull requests. Vercel serves the static Vite build from dist.

## Reconstruction and credits

The nine starter images were reconstructed using the original [Apple SHARP implementation](https://github.com/apple/ml-sharp) (aed6527) and its official checkpoint. Each scene contains 1,179,648 anisotropic Gaussians, stored as an SPZ v3 asset with sRGB colour and a camera looking down negative Z. Camera intrinsics and depth statistics are in public/memories/cameras.json. Lightweight overview scenes share the room. The renderer streams one full-detail scene at a time using [Spark](https://sparkjs.dev/) and Three.js.

New photos use the [SHARP ONNX export](https://huggingface.co/sm079/sharp-onnx-webgpu/tree/1edfee8b806dec15daab30ef2c461de454bf5d79). It is a quantized derivative of the research checkpoint. Apple Machine Learning Research Model is licensed under the Apple Machine Learning Research Model License Agreement. See [the model license](public/SHARP-model-license.txt) for its research-use terms.

The inference worker, camera unprojection and PLY serialization are adapted from [SharpRig](https://github.com/sm079/sharp-rig/tree/52fa96792e8e095c2b4a7297cd5dc8ca3c560333), under its included MIT license. Optional local face matching uses [FaceAPI](https://github.com/vladmandic/face-api). The character is modeled from procedural meshes and animated with a joint hierarchy. Authors, source photographs and licensing terms for the five additions are in [guest photo credits](public/memories/guest-credits.json) and linked from the entry page.
