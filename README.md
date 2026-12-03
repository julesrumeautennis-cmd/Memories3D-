# Engram · Memory Palace

An English-language personal memory space built around four photographs from Jules Rumeau. Select the glowing brain to enter, or open a photograph directly from its orbit.

## Explore

- Drag to rotate the constellation. Scroll or pinch toward a point to reveal its photograph. Shift-drag pans. Arrow keys and WASD move through the space.
- Click or tap a point to enter the reconstructed photograph. Drag sideways to see parallax, and scroll or pinch to change depth. The camera stays near the original viewpoint.
- Press Escape to go back one level. On touch devices, the browser’s Back gesture does the same.
- The play button on the entry page opens the official Spotify player for **Innerbloom** by RÜFÜS DU SOL. Playback availability depends on Spotify, the account and browser autoplay settings. The player offers a link to the track when direct playback is unavailable.

## Add memories

Open **Add memories** from the entry page. Original uploads, thumbnails, optional face descriptors, visit counts and reconstructed scenes are saved in IndexedDB for this browser and origin. Clearing site data removes local additions. The four starter photographs ship with the app.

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

The four full-resolution starter images were reconstructed using the original [Apple SHARP implementation](https://github.com/apple/ml-sharp) (aed6527) and its official checkpoint. Each scene contains 1,179,648 anisotropic Gaussians, stored as an SPZ v3 asset with sRGB colour and a camera looking down negative Z. Camera intrinsics and depth statistics are in public/memories/cameras.json. The web renderer loads one scene at a time using [Spark](https://sparkjs.dev/) and Three.js.

New photos use the [SHARP ONNX export](https://huggingface.co/sm079/sharp-onnx-webgpu/tree/1edfee8b806dec15daab30ef2c461de454bf5d79). It is a quantized derivative of the research checkpoint. Apple Machine Learning Research Model is licensed under the Apple Machine Learning Research Model License Agreement. See [the model license](public/SHARP-model-license.txt) for its research-use terms.

The inference worker, camera unprojection and PLY serialization are adapted from [SharpRig](https://github.com/sm079/sharp-rig/tree/52fa96792e8e095c2b4a7297cd5dc8ca3c560333), under its included MIT license. Optional local face matching uses [FaceAPI](https://github.com/vladmandic/face-api). The illustrated avatar was generated from the supplied portrait.
