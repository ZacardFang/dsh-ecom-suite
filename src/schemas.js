export const IMAGES_SCHEMA = {
  type: 'array',
  items: { type: 'string' },
  minItems: 1,
  maxItems: 16,
  description:
    'Product photo sources, 1 to 16 items. Each item is an http(s) URL, or a path of a local jpg/jpeg/png/webp file (relative to the session workspace or absolute).',
}

export const SIZE_SCHEMA = {
  type: 'string',
  description:
    'Output pixel size as "WxH", e.g. "1600x1600". Width*height must be within 655360..20000000 px and ratio within 1:3..3:1. Mutually exclusive with aspectRatio/area.',
}

export const ASPECT_SCHEMA = {
  type: 'string',
  description: 'Output aspect ratio "X:Y" (e.g. "1:1", "3:4"); default "1:1" for main images. Ignored when size is given.',
}

export const AREA_SCHEMA = {
  type: 'string',
  enum: ['1K', '2K', '4K'],
  description: 'Target area bucket; 1K=1024*1024, 2K=2048*2048, 4K=4096*4096 px. Default "2K". Ignored when size is given.',
}
