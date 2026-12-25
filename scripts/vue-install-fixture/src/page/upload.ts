import type { Uploader } from '@formancy/vue'

export const upload: Uploader = (file) => Promise.resolve({ id: file.name, name: file.name, size: file.size, contentType: file.type, storageKey: file.name })
