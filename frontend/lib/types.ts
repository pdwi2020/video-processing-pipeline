export interface Video {
  id: string
  userId: string
  title: string
  description?: string
  filename: string
  originalUrl: string
  cloudinaryId?: string
  thumbnailUrl?: string
  duration?: number
  size: number
  format: string
  status: 'UPLOADING' | 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED'
  createdAt: string
  updatedAt: string
  resolutions?: Resolution[]
  analytics?: Analytics
}

export interface Resolution {
  id: string
  videoId: string
  quality: string
  url: string
  size: number
  bitrate: number
  codec: string
  createdAt: string
}

export interface Analytics {
  id: string
  videoId: string
  objects: any[]
  objectCounts: Record<string, number>
  scenes: any[]
  dominantColors: number[][]
  nsfwScore?: number
  isNsfw: boolean
  processingTime: number
  framesAnalyzed: number
}
