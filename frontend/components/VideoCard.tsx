'use client'

import { Video } from '@/lib/types'
import Link from 'next/link'
import Image from 'next/image'
import { api } from '@/lib/api'
import { useState } from 'react'

interface VideoCardProps {
  video: Video
  onDelete: () => void
}

export default function VideoCard({ video, onDelete }: VideoCardProps) {
  const [deleting, setDeleting] = useState(false)

  const handleDelete = async () => {
    if (!confirm('Are you sure you want to delete this video?')) return

    setDeleting(true)
    try {
      await api.delete(`/videos/${video.id}`)
      onDelete()
    } catch (error) {
      console.error('Failed to delete video:', error)
      alert('Failed to delete video')
    } finally {
      setDeleting(false)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return 'bg-green-100 text-green-800'
      case 'PROCESSING':
        return 'bg-yellow-100 text-yellow-800'
      case 'FAILED':
        return 'bg-red-100 text-red-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  return (
    <div className="bg-white rounded-lg shadow-md overflow-hidden hover:shadow-lg transition">
      <Link href={`/videos/${video.id}`}>
        <div className="relative aspect-video bg-gray-200">
          {video.thumbnailUrl ? (
            <Image
              src={video.thumbnailUrl}
              alt={video.title}
              fill
              className="object-cover"
            />
          ) : (
            <div className="flex items-center justify-center h-full">
              <span className="text-gray-400">No thumbnail</span>
            </div>
          )}
        </div>
      </Link>

      <div className="p-4">
        <Link href={`/videos/${video.id}`}>
          <h3 className="text-lg font-semibold text-gray-900 hover:text-primary-600 truncate">
            {video.title}
          </h3>
        </Link>

        {video.description && (
          <p className="text-sm text-gray-600 mt-1 line-clamp-2">{video.description}</p>
        )}

        <div className="mt-3 flex items-center justify-between">
          <span className={`px-2 py-1 text-xs font-medium rounded ${getStatusColor(video.status)}`}>
            {video.status}
          </span>

          <button
            onClick={handleDelete}
            disabled={deleting}
            className="text-sm text-red-600 hover:text-red-800 disabled:opacity-50"
          >
            {deleting ? 'Deleting...' : 'Delete'}
          </button>
        </div>

        <div className="mt-2 text-xs text-gray-500">
          <span>{(video.size / 1048576).toFixed(2)} MB</span>
          {video.duration && <span> • {Math.round(video.duration)}s</span>}
        </div>
      </div>
    </div>
  )
}
