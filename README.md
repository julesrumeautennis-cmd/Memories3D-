# Engram · Memory Palace

Jules’ English-language personal memory space combines four personal photographs with five credited guest photographs. Each has a compact and a full Apple SHARP reconstruction.

## Explore

- On the entry page, drag Jules to spin the modeled character through 360 degrees. Drag vertically to tilt the view. Drag his shoes to move him across the platform, or tap his body to make him jump and wave. Touch his pink brain to enter the archive. With keyboard focus on the character, arrow keys turn, WASD walks, Space plays and Enter enters.
- The memory room has one perspective camera, a shaded floor and floating photographs at different heights and depths. Its small coloured orbs are Gaussian reconstructions. Scroll over one or pinch toward it to unfold it in place. The detailed reconstruction streams into the same position. Drag for parallax and scroll outward to pull back.
- Drag elsewhere to look around. WASD moves, Q/E change height, Shift-drag pans. Tab to a memory and press Enter to approach it using the keyboard. Escape pulls back from a photograph, then returns to the entry page. Browser Back also returns to the entrance.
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
