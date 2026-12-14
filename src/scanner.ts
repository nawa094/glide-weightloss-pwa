// Barcode scanning: native BarcodeDetector where it exists, else a WASM ponyfill (needed on iPhone).
interface Detector { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> }
interface DetectorCtor {
  new (o: { formats: string[] }): Detector;
  getSupportedFormats?(): Promise<string[]>;
}

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
const PONYFILL = 'https://cdn.jsdelivr.net/npm/barcode-detector@3/ponyfill/+esm';

async function getDetector(): Promise<Detector> {
  const Native = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (Native?.getSupportedFormats) {
    try { if ((await Native.getSupportedFormats()).includes('ean_13')) return new Native({ formats: FORMATS }); } catch { /* fall through */ }
  }
  const mod = (await import(/* @vite-ignore */ PONYFILL)) as { BarcodeDetector: DetectorCtor };
  return new mod.BarcodeDetector({ formats: FORMATS });
}

let stream: MediaStream | null = null;
let running = false;

export function stopScan() {
  running = false;
  stream?.getTracks().forEach(t => t.stop());
  stream = null;
}

/** Start the camera in `video` and call `onCode` once with the first barcode seen. */
export async function startScan(video: HTMLVideoElement, onCode: (code: string) => void) {
  const det = await getDetector();
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  video.srcObject = stream;
  await video.play();
  running = true;
  const tick = async () => {
    if (!running) return;
    try {
      const hit = (await det.detect(video))[0];
      if (hit) { stopScan(); onCode(hit.rawValue); return; }
    } catch { /* frame not ready */ }
    setTimeout(tick, 250);
  };
  void tick();
}
