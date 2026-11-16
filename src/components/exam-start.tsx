"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { sittingNotes, type SittingRules } from "@/lib/sitting"

function deviceLabel(rules: SittingRules) {
  if (rules.requireCamera && rules.requireMicrophone) return "the camera and the microphone"
  if (rules.requireCamera) return "the camera"
  return "the microphone"
}

export function ExamStart({
  examId,
  title,
  subjectName,
  classLabel,
  totalMarks,
  durationMinutes,
  instructions,
  rules,
}: {
  examId: string
  title: string
  subjectName: string
  classLabel: string
  totalMarks: number
  durationMinutes: number
  instructions: string
  rules: SittingRules
}) {
  const router = useRouter()
  const notes = sittingNotes(rules)
  const needsDevices = rules.requireCamera || rules.requireMicrophone
  const [ready, setReady] = useState(!needsDevices)
  const [deviceError, setDeviceError] = useState("")
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  useEffect(() => {
    const video = videoRef.current
    const stream = streamRef.current
    if (!video || !stream || !rules.requireCamera) return
    video.srcObject = stream
    void video.play().catch(() => undefined)
  }, [ready, rules.requireCamera])

  async function allowDevices() {
    setDeviceError("")
    setError("")
    if (!navigator.mediaDevices?.getUserMedia) {
      setReady(false)
      setDeviceError(`This browser did not open ${deviceLabel(rules)}.`)
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: rules.requireCamera,
        audio: rules.requireMicrophone,
      })
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = stream
      if (videoRef.current && rules.requireCamera) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => undefined)
      }
      setReady(true)
    } catch {
      setReady(false)
      setDeviceError(`Allow ${deviceLabel(rules)} before the clock starts.`)
    }
  }

  async function start() {
    if (needsDevices && !ready) return
    setPending(true)
    setError("")
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    try {
      const response = await fetch("/api/exams/start", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ examId }),
      })
      const data = (await response.json().catch(() => null)) as { error?: string } | null
      if (!response.ok) {
        setError(data?.error || "The exam did not start.")
        setPending(false)
        return
      }
      router.refresh()
    } catch {
      setError("The server did not receive that request. Try again.")
      setPending(false)
    }
  }

  return (
    <div className="max-w-lg space-y-4">
      <h1 className="font-heading text-3xl">{title}</h1>
      <p className="text-sm text-muted-foreground">
        {subjectName} · {classLabel} · {totalMarks} marks · {durationMinutes} minutes
      </p>
      {instructions ? <p className="text-sm leading-6">{instructions}</p> : null}
      <p className="text-sm leading-6">
        The clock starts when you begin, and it is kept on the server. Answers save as you go. You cannot change the script after you submit.
      </p>
      <div className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-medium">Sitting access</h2>
        {notes.length === 0 ? (
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            The examiner left copy and paste, the camera, the microphone, tab changes, and screen share open.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {notes.map((note) => (
              <li key={note.title}>
                <p className="text-sm font-medium">{note.title}</p>
                <p className="text-sm text-muted-foreground">{note.detail}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
      {needsDevices ? (
        <div className="space-y-3">
          <Button type="button" variant="outline" className="h-10" onClick={() => void allowDevices()}>
            Allow {deviceLabel(rules)}
          </Button>
          {rules.requireCamera && ready ? (
            <div className="space-y-2">
              <video
                ref={videoRef}
                muted
                playsInline
                autoPlay
                aria-label="Your camera preview"
                className="h-32 w-44 rounded-lg border border-border bg-black object-cover"
              />
              <p className="max-w-md text-sm text-muted-foreground">
                This check is only before you start. During the exam the preview is hidden and the video is recorded.
              </p>
            </div>
          ) : null}
          {ready && rules.requireMicrophone ? (
            <p className="text-sm text-primary">
              {rules.requireCamera
                ? "Microphone is on. It is included in the recording after you start."
                : "Microphone is on. Audio is not recorded."}
            </p>
          ) : null}
          {deviceError ? (
            <p role="alert" className="text-sm text-destructive">
              {deviceError}
            </p>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      <Button type="button" className="h-10" disabled={pending || (needsDevices && !ready)} onClick={() => void start()}>
        {pending ? "Starting…" : "Start exam"}
      </Button>
    </div>
  )
}
