import { ChangeEvent, useCallback, useEffect, useRef, useState } from 'react'
import styled from 'styled-components'
import {
  Button,
  Checkbox,
  Cutout,
  GroupBox,
  Hourglass,
  TextInput,
  Window,
  WindowContent,
  WindowHeader,
} from 'react95'

type StatusType = 'idle' | 'info' | 'success' | 'error'

interface GeneratorPopupProps {
  open: boolean
  onClose: () => void
}

const DEFAULT_FONT_SIZE = 8
const DEFAULT_DISTANCE = -2
const DEFAULT_FILE_LABEL = 'Select image'
const IMAGE_CONVERTER_URL = (import.meta.env.VITE_IMAGE_CONVERTER_URL as string | undefined)?.trim() || ''


const Section = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`

const Row = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
`

const FileName = styled.span`
  font-family: 'bitArray-A2', monospace;
  font-size: 0.9rem;
  color: #9cff9c;
  word-break: break-all;
`

const NumberControl = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`

const CheckboxRow = styled.label`
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  color: #d1ffd1;
  font-size: 0.9rem;
`

const StatusCutout = styled(Cutout)`
  background: #000;
  padding: 12px;
  border: 2px inset #0f380f;
  min-height: 48px;
`

const StatusText = styled.p<{ status: StatusType }>`
  margin: 0;
  font-family: 'bitArray-A2', monospace;
  color: ${({ status }) => {
    switch (status) {
      case 'error':
        return '#ff5555'
      case 'success':
        return '#2bd52d'
      case 'info':
        return '#ffea00'
      default:
        return '#d1ffd1'
    }
  }};
`

const PreviewCutout = styled(Cutout)`
  background: #000;
  padding: 12px;
  border: 2px inset #0f380f;
  min-height: 400px;
  
  display: flex;
  align-items: center;
  justify-content: center;
`

const PreviewImage = styled.img`
  max-width: 100%;
  max-height: 400px;
  object-fit: contain;

  image-rendering: pixelated;
  border: 1px solid #0f380f;
  box-shadow: 0 0 12px rgba(0, 255, 0, 0.35);
`

const ActionRow = styled.div`
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 8px;
`

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export default function GeneratorPopup({ open, onClose }: GeneratorPopupProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [fontSize, setFontSize] = useState(DEFAULT_FONT_SIZE)
  const [distance, setDistance] = useState(DEFAULT_DISTANCE)
  const [watermark, setWatermark] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [fileLabel, setFileLabel] = useState(DEFAULT_FILE_LABEL)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [status, setStatus] = useState<{ type: StatusType; message: string | null }>({
    type: 'idle',
    message: null,
  })
  const [isGenerating, setIsGenerating] = useState(false)

  const clearPreviewUrl = useCallback(() => {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
  }, [])

  useEffect(() => clearPreviewUrl, [clearPreviewUrl])

  useEffect(() => {
    if (!open) {
      setIsGenerating(false)
      setSelectedFile(null)
      setFileLabel(DEFAULT_FILE_LABEL)
      setWatermark(false)
      setFontSize(DEFAULT_FONT_SIZE)
      setDistance(DEFAULT_DISTANCE)
      setStatus({ type: 'idle', message: null })
      clearPreviewUrl()
    }
  }, [open, clearPreviewUrl])

  const sanitizeInput = useCallback((value: number | null | undefined, min: number, max: number) => {
    if (value === null || value === undefined || Number.isNaN(value)) return null
    return clamp(Math.round(value), min, max)
  }, [])

  const handleGenerate = useCallback(
    async (fileOverride?: File) => {
      const file = fileOverride ?? selectedFile

      if (!file) {
        setStatus({ type: 'error', message: 'Please select an image file.' })
        return
      }

      const safeFont = sanitizeInput(fontSize, 0, 50)
      const safeDistance = sanitizeInput(distance, -50, 50)

      if (safeFont === null) {
        setStatus({ type: 'error', message: 'Font size must be between 0 and 50.' })
        return
      }

      if (safeFont < 0) {
        setStatus({ type: 'error', message: "Font size can't be less than 0." })
        return
      }

      if (safeDistance === null) {
        setStatus({ type: 'error', message: 'Distance must be between -50 and 50.' })
        return
      }

      if (!IMAGE_CONVERTER_URL) {
        setStatus({ type: 'error', message: 'Image generator service is not configured in this environment.' })
        return
      }

      setIsGenerating(true)
      setStatus({ type: 'info', message: 'Generating image. This can take a few seconds...' })

      try {
        const formData = new FormData()
        formData.append('file', file)
        formData.append('font_size', String(safeFont))
        formData.append('density', String(safeDistance))
        formData.append('watermark', watermark ? 'true' : 'false')

        const response = await fetch(IMAGE_CONVERTER_URL, {
          method: 'POST',
          body: formData,
        })

        if (!response.ok) {
          throw new Error('Network response was not ok.')
        }

        const blob = await response.blob()
        clearPreviewUrl()
        const objectUrl = URL.createObjectURL(blob)
        setPreviewUrl(objectUrl)
        setStatus({ type: 'success', message: 'Image generated. Use Download to save your PNG.' })
      } catch (error) {
        console.error('Error while generating image:', error)
        setStatus({
          type: 'error',
          message: error instanceof Error ? error.message : 'An error occurred. Please try again.',
        })
      } finally {
        setIsGenerating(false)
      }
    },
    [selectedFile, sanitizeInput, fontSize, distance, watermark, clearPreviewUrl],
  )

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setSelectedFile(file)
    setFileLabel(file.name)
    setStatus({ type: 'info', message: 'Uploading image...' })
    void handleGenerate(file)
    event.target.value = ''
  }

  const handleReset = () => {
    setSelectedFile(null)
    setFileLabel(DEFAULT_FILE_LABEL)
    setStatus({ type: 'idle', message: null })
    setIsGenerating(false)
    clearPreviewUrl()
  }

  const openFilePicker = () => {
    fileInputRef.current?.click()
  }

  if (!open) {
    return null
  }

  return (

      <Window style={{ zIndex: 9999}} onClick={(e) => e.stopPropagation()}>
        <WindowHeader
          className="window-title w-full"
          style={{ justifyContent: 'space-between', display: 'flex', alignItems: 'center' }}
        >
          <span style={{ display: 'inline-block', transform: 'translateY(-1px)' }}>art_generator.exe</span>
          <Button
            onClick={onClose}
            style={{
              marginLeft: 'auto',
              transform: 'translate(3px, -1px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 22,
              height: 22,
              minWidth: 22,
              minHeight: 22,
              padding: 0,
            }}
          >
            <span className="close-icon" style={{ width: 12, height: 12, marginLeft: 0, marginTop: 0 }} />
          </Button>
        </WindowHeader>
        <WindowContent>

          <Section>
              {!selectedFile && (
                  <GroupBox label="Image">
                      <Row>
                          <Button  onClick={openFilePicker} disabled={isGenerating}>
                              {isGenerating ? 'Loading...' : 'Select image'}
                          </Button>
                      </Row>
                      <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={handleFileChange}
                      />
                  </GroupBox>
              )}
              {selectedFile && (
                  <GroupBox label="Preview">
                      <PreviewCutout>
                          {isGenerating ? (
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                                  <Hourglass size={32} />
                                  <span style={{ fontFamily: "'bitArray-A2', monospace" }}>Rendering...</span>
                              </div>
                          ) : previewUrl ? (
                              <div style={{ display: 'flex',justifyContent:"center"}}>
                                  <PreviewImage src={previewUrl} alt="Generated IQ art" />
                              </div>
                          ) : (
                              <span style={{ fontFamily: "'bitArray-A2', monospace" }}>No image yet.</span>
                          )}
                      </PreviewCutout>
                  </GroupBox>
              )}

            <GroupBox label="Parameters" >
              <Row style={{ justifyContent: 'space-between', fontSize: "0.9rem", }}>
                <NumberControl>
                  <span>Font size</span>
                  <Button size="sm" onClick={() => setFontSize((prev) => clamp(prev - 1, 0, 50))} disabled={isGenerating}>
                    -
                  </Button>
                  <TextInput
                    readOnly
                    value={fontSize.toString()}
                    style={{ width: 60, color:"#d1ffd1", textAlign: 'center' }}
                  />
                  <Button size="sm" onClick={() => setFontSize((prev) => clamp(prev + 1, 0, 50))} disabled={isGenerating}>
                    +
                  </Button>
                </NumberControl>

                <NumberControl>
                  <span>Distance</span>
                  <Button
                    size="sm"
                    onClick={() => setDistance((prev) => clamp(prev - 1, -50, 50))}
                    disabled={isGenerating}
                  >
                    -
                  </Button>
                  <TextInput
                    readOnly
                    value={distance.toString()}
                    style={{ width: 60, color:"#d1ffd1", textAlign: 'center' }}
                  />
                  <Button
                    size="sm"
                    onClick={() => setDistance((prev) => clamp(prev + 1, -50, 50))}
                    disabled={isGenerating}
                  >
                    +
                  </Button>
                </NumberControl>
              </Row>
              {/*<CheckboxRow>*/}
              {/*  <Checkbox*/}
              {/*    checked={watermark}*/}
              {/*    onChange={(event) => setWatermark(event.target.checked)}*/}
              {/*    disabled={isGenerating}*/}
              {/*  />*/}
              {/*  Include IQ watermark*/}
              {/*</CheckboxRow>*/}
            </GroupBox>




          </Section>

          <ActionRow>
            <Button onClick={handleReset} disabled={isGenerating}>
              Reset
            </Button>
            <Button onClick={() => void handleGenerate()} disabled={isGenerating || !selectedFile}>
              {isGenerating ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Hourglass size={16} />
                  Generating...
                </div>
              ) : previewUrl ? (
                'Re-Generate'
              ) : (
                'Generate'
              )}
            </Button>
            <Button
              as="a"
              href={previewUrl ?? undefined}
              download="IQ_Coded.png"
              disabled={!previewUrl}
              target="_blank"
              rel="noreferrer"
            >
              Download
            </Button>
            <Button onClick={onClose}>Close</Button>
          </ActionRow>
        </WindowContent>
      </Window>

  )
}
