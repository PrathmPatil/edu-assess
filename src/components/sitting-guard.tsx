"use client"

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type DragEvent, type KeyboardEvent, type MouseEvent } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { captureVisibleExam } from "@/lib/page-preview"
import { OPEN_SITTING, screenShareMode, sittingNotes, type SittingKind, type SittingRules } from "@/lib/sitting"

function deviceLabel(rules: SittingRules) {
  if (rules.requireCamera && rules.requireMicrophone) return "the camera and the microphone"
  if (rules.requireCamera) return "the camera"
  return "the microphone"
}

function sendFrame(examId: string, kind: "screen" | "camera", video: HTMLVideoElement) {
  if (video.videoWidth === 0) return
  const width = 480
  const height = Math.max(1, Math.round((video.videoHeight / video.videoWidth) * width))
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d")
  if (!context) return
  context.drawImage(video, 0, 0, width, height)
  canvas.toBlob(
    (blob) => {
      if (!blob) return
      const body = new FormData()
      body.set("examId", examId)
      body.set("kind", kind)
      body.set("frame", blob, "frame.jpg")
      void fetch("/api/exams/preview", { method: "POST", body }).catch(() => undefined)
    },
    "image/jpeg",
    0.55,
  )
}

export function useSittingGuard(
  examId: string,
  rules: SittingRules | null | undefined,
  active: boolean,
  attemptId: string | null = null,
) {
  const router = useRouter()
  const policy = rules ?? OPEN_SITTING
  const needsDevices = active && (policy.requireCamera || policy.requireMicrophone)
  const needsScreen = active && policy.requireScreenShare
  const [devicesReady, setDevicesReady] = useState(false)
  const [deviceError, setDeviceError] = useState("")
  const [screenReady, setScreenReady] = useState(false)
  const [screenError, setScreenError] = useState("")
  const [pageFallback, setPageFallback] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)

  useEffect(() => {
    const handle = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener("fullscreenchange", handle)
    handle()
    return () => document.removeEventListener("fullscreenchange", handle)
  }, [])

  const detectedShare = useSyncExternalStore(
    () => () => {},
    () => screenShareMode(navigator),
    () => "unknown" as const,
  )
  const screenSupport = pageFallback ? "page" : detectedShare
  const [away, setAway] = useState(false)
  const [confirmingExit, setConfirmingExit] = useState<{ href: string } | null>(null)
  const [pendingExit, setPendingExit] = useState(false)
  const streamRef = useRef<MediaStream | null>(null)
  const screenRef = useRef<MediaStream | null>(null)
  const lastSignal = useRef<Record<string, number>>({})

  const report = useCallback(
    (kind: SittingKind) => {
      const now = Date.now()
      if (now - (lastSignal.current[kind] ?? 0) < 4000) return
      lastSignal.current[kind] = now
      void fetch("/api/exams/signals", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ examId, kind }),
      }).catch(() => undefined)
    },
    [examId],
  )

  const allowDevices = useCallback(async () => {
    setDeviceError("")
    if (!navigator.mediaDevices?.getUserMedia) {
      setDevicesReady(false)
      setDeviceError(`This browser did not open ${deviceLabel(policy)}.`)
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: policy.requireCamera
          ? { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 8 } }
          : false,
        audio: policy.requireMicrophone,
      })
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = stream
      setDevicesReady(true)
      if (policy.requireCamera) report("CAMERA_ON")
      if (policy.requireMicrophone) report("MICROPHONE_ON")
    } catch {
      setDevicesReady(false)
      setDeviceError(`Allow ${deviceLabel(policy)} in the browser to continue.`)
    }
  }, [policy, report])

  useEffect(() => {
    if (!needsScreen || screenSupport !== "page") return
    let stopped = false
    const send = () => {
      if (stopped || document.visibilityState === "hidden") return
      void captureVisibleExam().then((blob) => {
        if (!blob || stopped) return
        const body = new FormData()
        body.set("examId", examId)
        body.set("kind", "screen")
        body.set("frame", blob, "frame.jpg")
        void fetch("/api/exams/preview", { method: "POST", body }).catch(() => undefined)
      })
    }
    send()
    report("SCREEN_PAGE")
    const timer = window.setInterval(send, 4000)
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [examId, needsScreen, report, screenSupport])

  const allowScreen = useCallback(async () => {
    setScreenError("")
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setPageFallback(true)
      setScreenError("")
      return
    }
    try {
      const phoneShare = screenShareMode(navigator) === "phone"
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          displaySurface: phoneShare ? "browser" : "monitor",
          frameRate: { ideal: 2, max: 5 },
        },
        audio: false,
        preferCurrentTab: phoneShare,
        selfBrowserSurface: phoneShare ? "include" : "exclude",
        surfaceSwitching: "exclude",
        monitorTypeSurfaces: "include",
      } as any)
      const track = stream.getVideoTracks()[0]
      const surface = track?.getSettings().displaySurface
      if (!phoneShare && surface && surface !== "monitor") {
        stream.getTracks().forEach((item) => item.stop())
        setScreenReady(false)
        setScreenError("Share the entire screen. A window or a browser tab does not count.")
        report("SCREEN_WINDOW")
        return
      }
      screenRef.current?.getTracks().forEach((item) => item.stop())
      screenRef.current = stream
      track?.addEventListener("ended", () => {
        setScreenReady(false)
        report("SCREEN_OFF")
        if (document.fullscreenElement) {
          void document.exitFullscreen().catch(() => undefined)
        }
      })
      setScreenReady(true)
      report("SCREEN_ON")

      // Attempt to enter fullscreen to "lock" the view to the exam panel
      if (!phoneShare && !document.fullscreenElement) {
        void document.documentElement.requestFullscreen().catch(() => undefined)
      }
    } catch {
      if (screenShareMode(navigator) === "phone") {
        setPageFallback(true)
        setScreenError("")
        return
      }
      setScreenReady(false)
      setScreenError("Share the entire screen to continue. Choose the screen, not a window.")
    }
  }, [report])

  useEffect(() => {
    if (!needsDevices || !devicesReady || !policy.requireCamera) return
    const stream = streamRef.current
    if (!stream || typeof MediaRecorder === "undefined") return
    const hasAudio = stream.getAudioTracks().length > 0
    const mime = (hasAudio
      ? ["video/webm;codecs=vp8,opus", "video/webm"]
      : ["video/webm;codecs=vp8", "video/webm"]
    ).find((type) => MediaRecorder.isTypeSupported(type))
    const options: MediaRecorderOptions = { videoBitsPerSecond: 250_000 }
    if (mime) options.mimeType = mime
    if (hasAudio) options.audioBitsPerSecond = 32_000
    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(stream, options)
    } catch {
      return
    }
    recorder.ondataavailable = (event) => {
      if (event.data.size === 0) return
      const body = new FormData()
      body.set("examId", examId)
      body.set("chunk", event.data, "chunk.webm")
      void fetch("/api/exams/recording", { method: "POST", body }).catch(() => undefined)
    }
    try {
      recorder.start(4000)
    } catch {
      return
    }
    return () => {
      if (recorder.state !== "inactive") recorder.stop()
    }
  }, [devicesReady, examId, needsDevices, policy.requireCamera])

  useEffect(() => {
    if (!needsDevices || !devicesReady || !policy.requireCamera) return
    const video = document.createElement("video")
    video.muted = true
    video.playsInline = true
    video.srcObject = streamRef.current
    void video.play().catch(() => undefined)
    const timer = window.setInterval(() => sendFrame(examId, "camera", video), 3000)
    return () => {
      window.clearInterval(timer)
      video.srcObject = null
    }
  }, [devicesReady, examId, needsDevices, policy.requireCamera])

  useEffect(() => {
    if (!needsScreen || !screenReady) return
    const video = document.createElement("video")
    video.muted = true
    video.playsInline = true
    video.srcObject = screenRef.current
    void video.play().catch(() => undefined)
    const timer = window.setInterval(() => sendFrame(examId, "screen", video), 3000)
    return () => {
      window.clearInterval(timer)
      video.srcObject = null
    }
  }, [examId, needsScreen, screenReady])

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop())
      screenRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      screenRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!needsDevices || !devicesReady) return
    const timer = window.setInterval(() => {
      const tracks = streamRef.current?.getTracks() ?? []
      const video = tracks.find((track) => track.kind === "video")
      const audio = tracks.find((track) => track.kind === "audio")
      const videoLost = policy.requireCamera && (!video || video.readyState !== "live" || video.muted)
      const audioLost = policy.requireMicrophone && (!audio || audio.readyState !== "live" || audio.muted)
      if (!videoLost && !audioLost) return
      setDevicesReady(false)
      if (videoLost) report("CAMERA_OFF")
      if (audioLost) report("MICROPHONE_OFF")
    }, 2000)
    return () => window.clearInterval(timer)
  }, [devicesReady, needsDevices, policy.requireCamera, policy.requireMicrophone, report])

  const pausesOnLeave = needsScreen || (active && policy.restrictTabChange)

  useEffect(() => {
    if (!pausesOnLeave) return
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        setAway(true)
        report(needsScreen ? "SCREEN_AWAY" : "TAB_LEFT")
        return
      }
      setAway(false)
    }
    document.addEventListener("visibilitychange", onHide)
    return () => document.removeEventListener("visibilitychange", onHide)
  }, [needsScreen, pausesOnLeave, report])

  function blockTransfer(event: { preventDefault: () => void; type: string }) {
    if (!active || !policy.restrictCopyPaste) return
    event.preventDefault()
    report(event.type === "paste" || event.type === "drop" ? "PASTE_BLOCKED" : "COPY_BLOCKED")
  }

  function blockKeys(event: KeyboardEvent) {
    if (!active || !policy.restrictCopyPaste) return
    const key = event.key.toLowerCase()
    if ((event.metaKey || event.ctrlKey) && (key === "c" || key === "x" || key === "v")) {
      event.preventDefault()
      report(key === "v" ? "PASTE_BLOCKED" : "COPY_BLOCKED")
    }
  }

  function blockMenu(event: MouseEvent) {
    if (active && policy.restrictCopyPaste) event.preventDefault()
  }

  const titles = sittingNotes(policy).map((note) => note.title)
  const devicesBlocked = needsDevices && !devicesReady
  const screenBlocked = needsScreen && screenSupport !== "page" && !screenReady
  const screenChecking = screenBlocked && screenSupport === "unknown"
  const phoneShare = screenSupport === "phone"
  const fullscreenRequired = needsScreen && screenSupport !== "page"
  const fullscreenBlocked = active && fullscreenRequired && !fullscreen && screenReady
  const awayBlocked = pausesOnLeave && away && !devicesBlocked && !screenBlocked && !fullscreenBlocked
  const blocked = devicesBlocked || screenBlocked || awayBlocked || fullscreenBlocked

  const cover = blocked ? (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-background/95 p-6">
      <div className="max-w-md space-y-3 rounded-xl border border-border bg-card p-5">
        {devicesBlocked ? (
          <>
            <h2 className="font-heading text-2xl">Allow {deviceLabel(policy)}</h2>
            <p className="text-sm leading-6 text-muted-foreground">
              {policy.requireCamera
                ? "The examiner turned this on for the paper. After you allow it, the camera records while you write. The preview stays off this screen, and the school can watch it. The clock keeps running."
                : "The examiner turned this on for the paper. The microphone stays in this browser. Audio is not uploaded. The clock keeps running."}
            </p>
            {deviceError ? (
              <p role="alert" className="text-sm text-destructive">
                {deviceError}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Press Allow. The browser then asks for {deviceLabel(policy)}.
              </p>
            )}
            <Button type="button" className="h-10" onClick={() => void allowDevices()}>
              Allow {deviceLabel(policy)}
            </Button>
          </>
        ) : screenBlocked ? (
          <>
            <h2 className="font-heading text-2xl">Share the entire screen</h2>
            <p className="text-sm leading-6 text-muted-foreground">
              {phoneShare
                ? "Share this phone's screen. If the browser only offers this tab, choose that. If sharing is not available, the examiner watches this exam page instead."
                : "The examiner watches a preview of your screen while you write. Choose the whole screen. A single window or a browser tab is refused. The app will enter full screen once you start."}
            </p>
            {screenChecking ? (
              <p className="text-sm text-muted-foreground">Checking whether this browser can share the screen.</p>
            ) : screenError ? (
              <p role="alert" className="text-sm text-destructive">
                {screenError}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Press Share screen, then pick the screen in the browser prompt.
              </p>
            )}
            {screenChecking ? null : (
              <Button type="button" className="h-10" onClick={() => void allowScreen()}>
                Share screen
              </Button>
            )}
          </>
        ) : fullscreenBlocked ? (
          <>
            <h2 className="font-heading text-2xl">Enter full screen</h2>
            <p className="text-sm leading-6 text-muted-foreground">
              This exam requires full screen mode to hide distractions and ensure a fair testing environment.
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="button" className="h-10" onClick={() => void document.documentElement.requestFullscreen()}>
                Enter full screen
              </Button>
              <Button type="button" variant="outline" className="h-10" onClick={() => setConfirmingExit({ href: "/learn" })}>
                Close exam
              </Button>
            </div>
          </>
        ) : (
          <>
            <h2 className="font-heading text-2xl">Come back to this tab</h2>
            <p className="text-sm leading-6 text-muted-foreground">
              {screenSupport === "page"
                ? "The paper is paused because you left this tab. Come back to continue. The examiner watches this page while you are here."
                : "The paper is paused because you left this tab. Your screen is still shared with the examiner. Return to this tab to continue."}
            </p>
          </>
        )}
      </div>
    </div>
  ) : null

  useEffect(() => {
    if (!active) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if ((window as any)._isExitingExam) return
      e.preventDefault()
      e.returnValue = "Are you sure you want to close the exam? You will not be able to re-attend the exam."
    }
    const handlePopState = () => {
      setConfirmingExit({ href: "/learn" })
      window.history.pushState(null, "", window.location.href)
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    window.history.pushState(null, "", window.location.href)
    window.addEventListener("popstate", handlePopState)
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload)
      window.removeEventListener("popstate", handlePopState)
    }
  }, [active])

  useEffect(() => {
    if (!active) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        e.stopPropagation()
        // If an exit confirmation is already showing, Esc should just close it (Stay and finish)
        if (confirmingExit) {
          setConfirmingExit(null)
          return
        }
        // Otherwise, Esc acts as the Back button
        setConfirmingExit({ href: "/learn" })
      }
    }
    // Use both keydown and keyup to catch Escape more reliably across browsers
    window.addEventListener("keydown", onKeyDown, true)
    window.addEventListener("keyup", onKeyDown, true)
    return () => {
      window.removeEventListener("keydown", onKeyDown, true)
      window.removeEventListener("keyup", onKeyDown, true)
    }
  }, [active, confirmingExit])

  const exitModal = confirmingExit ? (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-background/80 p-4" role="dialog" aria-modal="true" aria-labelledby="exit-guard-title">
      <div className="w-full max-w-md space-y-3 rounded-xl border border-border bg-card p-5 shadow-2xl">
        <h2 id="exit-guard-title" className="font-heading text-2xl text-destructive">Close the exam?</h2>
        <p className="text-sm leading-6 text-muted-foreground font-medium">
          Are you sure you want to close the exam? You will not be able to re-attend the exam.
        </p>
        <p className="text-sm leading-6 text-muted-foreground">
          Your current progress is saved. If you leave now, your paper will be marked as submitted.
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          <Button type="button" variant="outline" className="h-10" onClick={() => setConfirmingExit(null)}>
            Stay and finish
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="h-10"
            disabled={pendingExit}
            onClick={async () => {
              setPendingExit(true)
              try {
                if (attemptId) {
                  await fetch("/api/exams/submit-force", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ attemptId }),
                  })
                }
                ;(window as any)._isExitingExam = true
                if (document.fullscreenElement) {
                  void document.exitFullscreen().catch(() => undefined)
                }
                window.location.href = confirmingExit.href
              } catch {
                setPendingExit(false)
              }
            }}
          >
            {pendingExit ? "Closing..." : "Close exam"}
          </Button>
        </div>
      </div>
    </div>
  ) : null

  return {
    handlers: {
      onCopyCapture: blockTransfer,
      onCutCapture: blockTransfer,
      onPasteCapture: blockTransfer,
      onDropCapture: (event: DragEvent) => blockTransfer(event),
      onDragStartCapture: blockTransfer,
      onKeyDownCapture: blockKeys,
      onContextMenu: blockMenu,
    },
    confirmExit: (href: string) => {
      setConfirmingExit({ href })
    },
    titles,
    tabWarning: "",
    dismissTab: () => undefined,
    cover: (
      <>
        {cover}
        {exitModal}
      </>
    ),
    notice:
      needsScreen && screenSupport === "page" ? (
        <p role="status" className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          This phone cannot share the whole screen. The examiner watches this exam page while you write.
        </p>
      ) : null,
    preview: null,
    microphoneOn: needsDevices && devicesReady && policy.requireMicrophone,
  }
}
