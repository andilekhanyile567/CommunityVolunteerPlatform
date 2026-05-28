// screens/ImageMapping.ts

/**
 * Image mapping for different volunteer opportunity categories
 * Each category has 3 related images that rotate
 */

export function getCategoryImageUrl(category: string, index: number): string {
  const images: { [key: string]: string[] } = {
    'Education': [
      'https://images.unsplash.com/photo-1427504494785-cdbe9dd1912a?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1522202176988-bf621b2cdf6c?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
    ],
    'Environment': [
      'https://images.unsplash.com/photo-1559027615-cd4628902d4a?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1532996996f7d46e3ed3b61e04e6f87b?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
    ],
    'Health': [
      'https://images.unsplash.com/photo-1576091160550-2173dba999ef?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1538108149393-fbbd81895907?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1631217b5f1f4a1d4f0e9f5c5f4f5f5f?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
    ],
    'Animal Welfare': [
      'https://images.unsplash.com/photo-1587300411107-dbe35650b8e0?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1599566150163-29194019aacb?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1611003228941-98852ba62227?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
    ],
    'Community Development': [
      'https://images.unsplash.com/photo-1552664730-d307ca884978?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1559027615-cd4628902d4a?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
    ],
    'Arts & Culture': [
      'https://images.unsplash.com/photo-1579783902614-e3fb5141b0cb?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1561070791-2526d30994b5?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1569654605572-450a44fd5f6f?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
    ],
    'Elderly Care': [
      'https://images.unsplash.com/photo-1576091160550-2173dba999ef?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1559294935-2345e8a3f0dd?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1581092161562-40038e37a52d?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
    ],
    'Youth Programs': [
      'https://images.unsplash.com/photo-1518895949257-7621c3c786d7?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1516534775068-bb57fbf82f45?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1544716278-ca5e3af4abd8?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
    ],
    'Disaster Relief': [
      'https://images.unsplash.com/photo-1559027615-cd4628902d4a?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1571019614242-c5c5dee9f50b?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1557804506-669714d2e6e9?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
    ],
    'Hunger & Food Security': [
      'https://images.unsplash.com/photo-1559699810-46d426f645d1?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
      'https://images.unsplash.com/photo-1515182629504-727d7753751f?w=400&h=250&q=80&crop=entropy&cs=tinysrgb&fit=max',
    ],
  };
  
  // Get images for category, or use Community Development as default
  const categoryImages = images[category] || images['Community Development'];
  
  // Return image at index, wrapping around if needed
  return categoryImages[index % categoryImages.length];
}

/**
 * Keywords for each category (for reference/future use)
 */
export const CATEGORY_IMAGE_KEYWORDS = {
  'Education': 'classroom learning students teachers',
  'Environment': 'nature trees beach cleanup recycling',
  'Health': 'healthcare medical nurse hospital wellness',
  'Animal Welfare': 'animals pets dogs cats wildlife',
  'Community Development': 'community volunteers helping people',
  'Arts & Culture': 'art painting museum culture creative',
  'Elderly Care': 'elderly senior care people compassion',
  'Youth Programs': 'youth children kids playing learning',
  'Disaster Relief': 'disaster relief emergency help support',
  'Hunger & Food Security': 'food bank donation meals helping',
};