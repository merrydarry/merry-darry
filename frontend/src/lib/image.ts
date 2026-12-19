/** 올리기 전에 브라우저에서 사진을 줄인다 (긴 변 max px, JPEG). 원본이 작으면 그대로 다시 인코딩만 한다. */
export async function shrinkImage(file: File, max = 1080, quality = 0.86): Promise<Blob> {
  const source = await decode(file)
  const scale = Math.min(1, max / Math.max(source.width, source.height))
  const width = Math.max(1, Math.round(source.width * scale))
  const height = Math.max(1, Math.round(source.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('이 브라우저에서는 사진을 처리할 수 없습니다.')
  ctx.fillStyle = '#ffffff' // 투명 PNG가 검게 나오지 않게
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(source.image, 0, 0, width, height)
  source.release()

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('사진을 변환하지 못했습니다.'))), 'image/jpeg', quality)
  })
}

type Decoded = { image: CanvasImageSource; width: number; height: number; release: () => void }

async function decode(file: File): Promise<Decoded> {
  if ('createImageBitmap' in window) {
    try {
      // 휴대폰 사진의 회전 정보(EXIF)를 반영
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { image: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() }
    } catch {
      /* 아래 <img> 방식으로 다시 시도 */
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('이 사진은 열 수 없습니다. JPG나 PNG로 올려 주세요.'))
      el.src = url
    })
    return { image: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) }
  } catch (e) {
    URL.revokeObjectURL(url)
    throw e
  }
}
