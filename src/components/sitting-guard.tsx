"use client"

import { useCallback, useEffect, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from "react"
import { Button } from "@/components/ui/button"
import { OPEN_SITTING, sittingNotes, type SittingKind, type SittingRules } from "@/lib/sitting"

function deviceLabel(rules: SittingRules) {
  if (rules.requireCamera && rules.requireMicrophone) return "the camera and the microphone"
  if (rules.requireCamera) return "the camera"
  return "the microphone"
}

export function useSittingGuard(examId: string, rules: SittingRules | null | undefined, active: boolean) {
  const policy = rules ?? OPEN_SITTING
  const needsDevices = active && (policy.requireCamera || policy.requireMicrophone)
  const [devicesReady, setDevicesReady] = useState(false)
  const [deviceError, setDeviceError] = useState("")
  const [tabWarning, setTabWarning] = useState("")
  const streamRef = useRef<MediaStream | null>(null)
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
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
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

  useEffect(() => {
    if (!active || !policy.restrictTabChange) return
    const onHide = () => {
      if (document.visibilityState !== "hidden") return
      setTabWarning("You left this exam tab. The invigilator can see that.")
      report("TAB_LEFT")
    }
    document.addEventListener("visibilitychange", onHide)
    return () => document.removeEventListener("visibilitychange", onHide)
  }, [active, policy.restrictTabChange, report])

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
  const blocked = needsDevices && !devicesReady

  const cover = blocked ? (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-background/95 p-6">
      <div className="max-w-md space-y-3 rounded-xl border border-border bg-card p-5">
        <h2 className="font-heading text-2xl">Allow {deviceLabel(policy)}</h2>
        <p className="text-sm leading-6 text-muted-foreground">
          {policy.requireCamera
            ? "The examiner turned this on for the paper. After you allow it, the camera records while you write. The preview stays off this screen, and the school can watch the recording. The clock keeps running."
            : "The examiner turned this on for the paper. The microphone stays in this browser. Audio is not uploaded. The clock keeps running."}
        </p>
        {deviceError ? (
          <p role="alert" className="text-sm text-destructive">
            {deviceError}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {policy.requireCamera
              ? `Press Allow. The browser then asks for ${deviceLabel(policy)}. Recording starts when the camera is on.`
              : `Press Allow. The browser then asks for ${deviceLabel(policy)}. Nothing is uploaded.`}
          </p>
        )}
        <Button type="button" className="h-10" onClick={() => void allowDevices()}>
          Allow {deviceLabel(policy)}
        </Button>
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
    titles,
    tabWarning,
    dismissTab: () => setTabWarning(""),
    cover,
    preview: null,
    microphoneOn: needsDevices && devicesReady && policy.requireMicrophone,
  }
}
