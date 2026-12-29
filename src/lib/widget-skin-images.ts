import type { WidgetFam, WidgetSkinId } from './widget-skin';

/** ウィジェットの着せ替えの絵（自作。scripts/item3d/widgets.py）。s=小、m=中 */
export const WIDGET_SKIN_IMAGES: Record<WidgetSkinId, Record<WidgetFam, number>> = {
  'wg-cafe': { s: require('../../assets/widget/wg-cafe-s.webp'), m: require('../../assets/widget/wg-cafe-m.webp') },
  'wg-letter': { s: require('../../assets/widget/wg-letter-s.webp'), m: require('../../assets/widget/wg-letter-m.webp') },
  'wg-cloud': { s: require('../../assets/widget/wg-cloud-s.webp'), m: require('../../assets/widget/wg-cloud-m.webp') },
  'wg-tv': { s: require('../../assets/widget/wg-tv-s.webp'), m: require('../../assets/widget/wg-tv-m.webp') },
  'wg-aqua': { s: require('../../assets/widget/wg-aqua-s.webp'), m: require('../../assets/widget/wg-aqua-m.webp') },
  'wg-crane': { s: require('../../assets/widget/wg-crane-s.webp'), m: require('../../assets/widget/wg-crane-m.webp') },
  'wg-globe': { s: require('../../assets/widget/wg-globe-s.webp'), m: require('../../assets/widget/wg-globe-m.webp') },
  'wg-live': { s: require('../../assets/widget/wg-live-s.webp'), m: require('../../assets/widget/wg-live-m.webp') },
  'wg-jewel': { s: require('../../assets/widget/wg-jewel-s.webp'), m: require('../../assets/widget/wg-jewel-m.webp') },
  'wg-wheel': { s: require('../../assets/widget/wg-wheel-s.webp'), m: require('../../assets/widget/wg-wheel-m.webp') },
};
