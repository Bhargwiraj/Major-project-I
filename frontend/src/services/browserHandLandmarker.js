import { API_BASE_URL } from './api'

const FALLBACK_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

let landmarkerInstance = null
let initPromise = null
let initError = null

async function createWithFallback(FilesetResolver, HandLandmarker, wasmFileset) {
  const modelUrls = [`${API_BASE_URL}/api/gesture/model`, FALLBACK_MODEL_URL]
  const delegates = ['GPU', 'CPU']
  let lastError = null

  for (const modelAssetPath of modelUrls) {
    for (const delegate of delegates) {
      try {
        return await HandLandmarker.createFromOptions(wasmFileset, {
          baseOptions: {
            modelAssetPath,
            delegate,
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        })
      } catch (err) {
        lastError = err
      }
    }
  }
  throw lastError || new Error('Unable to initialize browser MediaPipe HandLandmarker.')
}

export async function ensureBrowserHandLandmarker() {
  if (landmarkerInstance) return landmarkerInstance
  if (initPromise) return initPromise

  initError = null
  initPromise = (async () => {
    try {
      const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision')

      let wasmFileset
      try {
        wasmFileset = await FilesetResolver.forVisionTasks('/mediapipe-wasm')
      } catch {
        wasmFileset = await FilesetResolver.forVisionTasks()
      }

      landmarkerInstance = await createWithFallback(FilesetResolver, HandLandmarker, wasmFileset)
      return landmarkerInstance
    } catch (err) {
      initError = err?.message || 'Browser MediaPipe initialization failed.'
      initPromise = null
      throw err
    }
  })()

  return initPromise
}

export function getBrowserLandmarkerError() {
  return initError
}

export function detectHandsInVideo(videoElement, timestampMs) {
  if (
    !landmarkerInstance ||
    !videoElement ||
    videoElement.readyState < 2 ||
    videoElement.videoWidth === 0 ||
    videoElement.videoHeight === 0
  ) {
    return null
  }

  const result = landmarkerInstance.detectForVideo(videoElement, timestampMs)
  const rawHands = Array.isArray(result?.landmarks) ? result.landmarks : []

  const handsLandmarks = rawHands
    .filter((hand) => Array.isArray(hand) && hand.length === 21)
    .map((hand) =>
      hand.map((pt) => ({
        x: pt.x,
        y: pt.y,
        z: typeof pt.z === 'number' ? pt.z : 0,
      }))
    )

  const rawHandedness = Array.isArray(result?.handedness)
    ? result.handedness
    : Array.isArray(result?.handednesses)
    ? result.handednesses
    : []

  const handednessLabels = rawHandedness
    .map((cats) => cats?.[0]?.categoryName || cats?.[0]?.displayName || null)
    .filter(Boolean)

  const presenceScores = rawHands.map((_, idx) => {
    const score = rawHandedness?.[idx]?.[0]?.score
    return typeof score === 'number' ? score : 0.92
  })

  return {
    handsLandmarks,
    handedness: handednessLabels.length > 0 ? handednessLabels.join(', ') : null,
    presenceScores,
  }
}
