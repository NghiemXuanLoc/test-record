import { useEffect, useRef, useState } from 'react'
import './App.css'

const uploadEndpoint =
  import.meta.env.VITE_AUDIO_UPLOAD_URL ?? 'http://localhost:3000/api/audio/upload'

const accessToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJodHRwOi8vc2NoZW1hcy54bWxzb2FwLm9yZy93cy8yMDA1LzA1L2lkZW50aXR5L2NsYWltcy91c2VyaWQiOiI0MzE2MDQ4Yy02Y2UyLTRkODYtYWZlNi1mMDIxODk1Y2I4NzIiLCJodHRwOi8vc2NoZW1hcy54bWxzb2FwLm9yZy93cy8yMDA1LzA1L2lkZW50aXR5L2NsYWltcy9lbWFpbGFkZHJlc3MiOiJhZG1pbkBtYWlsLmNvbSIsImh0dHA6Ly9zY2hlbWFzLnhtbHNvYXAub3JnL3dzLzIwMDUvMDUvaWRlbnRpdHkvY2xhaW1zL25hbWUiOiJOZ2hpZW0gWHVhbiBMb2MiLCJodHRwOi8vc2NoZW1hcy54bWxzb2FwLm9yZy93cy8yMDA1LzA1L2lkZW50aXR5L2NsYWltcy9sb2dpbnR5cGUiOiJVc2VybmFtZVBhc3N3b3JkIiwiaHR0cDovL3NjaGVtYXMubWljcm9zb2Z0LmNvbS93cy8yMDA4LzA2L2lkZW50aXR5L2NsYWltcy9yb2xlIjoiQWRtaW4iLCJleHAiOjE4MDgzMDI0MDgsImlzcyI6Imh0dHA6Ly9sb2NhbGhvc3Q6NTAxMSIsImF1ZCI6Imh0dHA6Ly9sb2NhbGhvc3Q6NDIwMCJ9.QtGew7Lzhcycnv78C16UxnZ8PL5h-06_hNwstN5e73k'

const preferredMimeTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']

function pickSupportedMimeType() {
  return (
    preferredMimeTypes.find((type) => MediaRecorder.isTypeSupported(type)) ??
    undefined
  )
}

function getFileExtension(mimeType: string) {
  if (mimeType.includes('mp4')) {
    return 'm4a'
  }
  if (mimeType.includes('ogg')) {
    return 'ogg'
  }
  return 'webm'
}

function App() {
  const [isRecording, setIsRecording] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [statusMessage, setStatusMessage] = useState('Sẵn sàng ghi âm')
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null)

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const mediaStreamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])

  useEffect(() => {
    return () => {
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop())
      if (audioPreviewUrl) {
        URL.revokeObjectURL(audioPreviewUrl)
      }
    }
  }, [audioPreviewUrl])

  async function uploadAudio(blob: Blob, mimeType: string) {
    const extension = getFileExtension(mimeType)
    const file = new File([blob], `record-${Date.now()}.${extension}`, {
      type: mimeType,
    })
    const formData = new FormData()
    formData.append('files', file)

    setIsUploading(true)
    setStatusMessage('Đang tải file lên backend...')

    try {
      const response = await fetch(uploadEndpoint, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`
        },
        body: formData,
      })

      if (!response.ok) {
        const message = await response.text()
        throw new Error(message || 'Upload thất bại')
      }

      setStatusMessage('Upload thành công, backend đã nhận file audio')
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Không thể upload audio'
      setStatusMessage(`Lỗi upload: ${message}`)
    } finally {
      setIsUploading(false)
    }
  }

  async function startRecording() {
    if (isRecording || isUploading) {
      return
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatusMessage('Trình duyệt không hỗ trợ ghi âm')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = stream

      const mimeType = pickSupportedMimeType()
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)

      chunksRef.current = []

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data)
        }
      }

      recorder.onstop = async () => {
        const finalMimeType = recorder.mimeType || 'audio/webm'
        const audioBlob = new Blob(chunksRef.current, { type: finalMimeType })

        if (audioPreviewUrl) {
          URL.revokeObjectURL(audioPreviewUrl)
        }

        const previewUrl = URL.createObjectURL(audioBlob)
        setAudioPreviewUrl(previewUrl)
        await uploadAudio(audioBlob, finalMimeType)
      }

      recorder.start()
      mediaRecorderRef.current = recorder
      setIsRecording(true)
      setStatusMessage('Đang ghi âm...')
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Không truy cập được microphone'
      setStatusMessage(`Lỗi ghi âm: ${message}`)
    }
  }

  function stopRecording() {
    const recorder = mediaRecorderRef.current
    if (!recorder || recorder.state === 'inactive') {
      return
    }

    recorder.stop()
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop())
    mediaStreamRef.current = null
    mediaRecorderRef.current = null
    setIsRecording(false)
    setStatusMessage('Đã dừng ghi âm, đang chuẩn bị upload...')
  }

  return (
    <main className="recorder-page">
      <section className="recorder-card">
        <h1>Record Audio</h1>
        <p className="subtitle">Nhấn Bắt đầu để thu âm, sau đó gửi file xuống backend.</p>

        <div className="actions">
          <button
            className="btn"
            onClick={startRecording}
            disabled={isRecording || isUploading}
          >
            Bắt đầu ghi âm
          </button>
          <button
            className="btn btn-stop"
            onClick={stopRecording}
            disabled={!isRecording}
          >
            Dừng ghi âm
          </button>
        </div>

        <p className="status" aria-live="polite">
          {statusMessage}
        </p>

        {audioPreviewUrl && (
          <div className="preview">
            <h2>Nghe lại</h2>
            <audio controls src={audioPreviewUrl}></audio>
          </div>
        )}

        <div className="hint">
          Endpoint upload: <code>{uploadEndpoint}</code>
        </div>
      </section>
    </main>
  )
}

export default App
