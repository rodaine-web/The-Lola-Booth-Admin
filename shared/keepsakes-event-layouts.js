export const layoutProducts = {
  keychain: ['Keychain', ['square'], 1],
  magnet: ['Magnet', ['portrait', 'landscape'], 1],
  'framed-photo': ['Framed photo', ['portrait', 'landscape'], 4],
  'jacketed-print': ['Photo in a jacket', ['portrait', 'landscape'], 4],
  'metal-print': ['Metal print', ['portrait', 'landscape'], 4],
  'acrylic-display': ['Simple acrylic block', ['portrait', 'landscape'], 1],
  'premium-acrylic': ['Premium UV acrylic block', ['portrait', 'landscape'], 1],
  'photo-book': ['Photo book', ['portrait', 'landscape'], 4],
  album: ['Album', ['portrait', 'landscape'], 4],
  postcard: ['Postcard', ['portrait', 'landscape'], 1]
};

export const layoutVariants = Object.entries(layoutProducts).flatMap(([product, [label, orientations, count]]) =>
  orientations.flatMap(orientation => Array.from({ length: count }, (_, index) => ({
    id: `${product}:${orientation}:${index + 1}`,
    label: `${label} · ${orientation} · ${index + 1} photo${index ? 's' : ''}`,
    count: index + 1
  }))));
