export const layoutProducts = {
  keychain: 'Keychain',
  magnet: 'Magnet',
  'framed-photo': 'Framed photo',
  'jacketed-print': 'Photo in a jacket',
  'metal-print': 'Metal print',
  'acrylic-display': 'Simple acrylic block',
  'premium-acrylic': 'Premium UV acrylic block',
  'photo-book': 'Photo book',
  album: 'Album',
  postcard: 'Postcard'
};

export const layoutOrientations = ['portrait', 'landscape'];

export const reusableLayoutProducts = ['framed-photo', 'jacketed-print', 'acrylic-display', 'premium-acrylic', 'metal-print'];

export const multiPhotoLayoutProducts = [...reusableLayoutProducts, 'photo-book', 'album'];

export const sharedPrintLayoutProduct = 'shared-print';

export const sharedPrintPreviewProducts = [...reusableLayoutProducts, 'postcard'];
