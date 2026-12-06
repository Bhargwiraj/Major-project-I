import { CheckCircle2, Cpu, Globe, Layers, ShieldAlert, Video } from 'lucide-react'

export default function AboutPage() {
  return (
    <div className="space-y-8 pb-8">
      <div>
        <h1 className="text-2xl font-bold text-white sm:text-3xl">About SignBridge</h1>
        <p className="mt-1 text-sm text-slate-400">
          System architecture, computer vision methodology, WebRTC networking details, and live
          examination demonstration guide.
        </p>
      </div>

      {/* Stack Overview */}
      <section className="grid gap-5 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-[#0b162c] p-5">
          <Layers className="mb-3 h-6 w-6 text-cyan-400" aria-hidden="true" />
          <h2 className="text-base font-bold text-white">Frontend Stack</h2>
          <p className="mt-2 text-sm text-slate-300">
            React 18, Vite, JavaScript, Tailwind CSS, React Router, WebRTC PeerConnection API,
            Web Speech API (SpeechSynthesis &amp; SpeechRecognition).
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0b162c] p-5">
          <Cpu className="mb-3 h-6 w-6 text-cyan-400" aria-hidden="true" />
          <h2 className="text-base font-bold text-white">Backend &amp; Computer Vision</h2>
          <p className="mt-2 text-sm text-slate-300">
            Python FastAPI, Uvicorn, WebSocket streaming, OpenCV frame decoding, and MediaPipe
            HandLandmarker (21 3D hand keypoints + normalized geometric classifier).
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0b162c] p-5">
          <Video className="mb-3 h-6 w-6 text-cyan-400" aria-hidden="true" />
          <h2 className="text-base font-bold text-white">Communication &amp; Translation</h2>
          <p className="mt-2 text-sm text-slate-300">
            In-memory room manager, WebSocket signaling relay (`/ws/room/{'{room_id}'}`), STUN
            ICE discovery, and verified EN / HI / ES phrase translation engine.
          </p>
        </div>
      </section>

      {/* Honest Scope & WebRTC Engineering Notes */}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-cyan-500/25 bg-[#0b162c] p-6">
          <div className="mb-3 flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-cyan-400" aria-hidden="true" />
            <h2 className="text-lg font-bold text-white">Scope &amp; Honest Capabilities</h2>
          </div>
          <ul className="space-y-2 text-sm text-slate-300">
            <li>
              • Recognizes 15 tested 1-hand and 2-hand gestures using actual MediaPipe 21-point
              landmark kinematics (joint angles, wrist radial ratios, thumb direction, and two-hand
              proximity).
            </li>
            <li>
              • Does not use random numbers or hardcoded predictions; returns &ldquo;No hand
              detected&rdquo; when no hand is visible and &ldquo;Gesture not recognized&rdquo; on
              unsupported hand poses.
            </li>
            <li>
              • Remaining conversational phrases are organized as clearly labeled quick-select
              buttons across 6 categories; does not falsely claim complete continuous Indian Sign
              Language (ISL) grammar coverage.
            </li>
          </ul>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0b162c] p-6">
          <div className="mb-3 flex items-center gap-2">
            <Globe className="h-5 w-5 text-cyan-400" aria-hidden="true" />
            <h2 className="text-lg font-bold text-white">STUN, TURN &amp; HTTPS Notes</h2>
          </div>
          <ul className="space-y-2 text-sm text-slate-300">
            <li>
              • Configured with public STUN servers (<code>stun:stun.l.google.com:19302</code>)
              plus local host ICE candidates for instant localhost and LAN calling.
            </li>
            <li>
              • Public-network calls across symmetric NATs or corporate firewalls require deploying a
              TURN relay server (e.g., coturn).
            </li>
            <li>
              • Browser webcam/microphone permissions on non-localhost origins require HTTPS.
            </li>
          </ul>
        </div>
      </section>

      {/* Examiner Live Walkthrough */}
      <section className="rounded-2xl border border-slate-800 bg-[#0b162c] p-6">
        <h2 className="mb-4 text-lg font-bold text-white">
          MCA Examination Live Demonstration Flow
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            '1. Verify FastAPI + MediaPipe Ready badge on Dashboard.',
            '2. Open Gesture Recognition, click Start Camera, and show Open Palm → Hello!.',
            '3. Show Closed Fist → I need help. and I Love You → I love you..',
            '4. Switch Language Dropdown to Hindi & Spanish and observe instant sentence translation.',
            '5. Click Speak Message to play Text-to-Speech output.',
            '6. Open Video Meeting in Tab 1 (Create Meeting) and Tab 2 (Join with Room ID).',
            '7. Verify both video feeds connect and toggle Mic/Camera/End Call controls.',
            '8. Perform a gesture in Tab 1 and verify Tab 2 receives it in Tab 2’s selected language.',
          ].map((step) => (
            <div
              key={step}
              className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-[#081123] p-3 text-sm text-slate-300"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>{step}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
