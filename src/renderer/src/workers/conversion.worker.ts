import { convertImage } from '../../../core/conversion'
import type { ConversionSettings, ImageSource } from '../../../shared/types'

self.onmessage = (event: MessageEvent<{ id: number; source: ImageSource; settings: ConversionSettings }>) => {
  const { id, source, settings } = event.data
  try {
    const result = convertImage(source, settings, progress => self.postMessage({ id, progress }))
    self.postMessage({ id, result }, [result.pixels.buffer])
  } catch (error) { self.postMessage({ id, error: error instanceof Error ? error.message : String(error) }) }
}
