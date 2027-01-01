import type { MetadataRoute } from 'next';
import { surfaces } from '../theme/theme';

/** Lets a phone keep the application on its home screen. It opens at the map of the own yard. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Green Street',
    short_name: 'Green Street',
    start_url: '/yards',
    display: 'standalone',
    background_color: surfaces.light,
    theme_color: surfaces.light,
    icons: [192, 512].map((size) => ({ src: `/icons/${size}.png`, sizes: `${size}x${size}`, type: 'image/png' })),
  };
}
