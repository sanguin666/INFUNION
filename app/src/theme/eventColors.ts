import type { EventCategory } from '../api/types';
import { currentColorScheme } from './theme';

// A pale fill and a strong edge per kind, so the kinds tell apart at a
// glance while the dark text on the fill stays easy to read. In dark mode
// the fill goes dark and the edge light, so the light text still reads.
export const CATEGORY_COLORS: Record<EventCategory, { fill: string; edge: string }> = {
  mass: { fill: '#FBE3D9', edge: '#B8502E' },
  confession: { fill: '#EFE6FB', edge: '#6B4EA8' },
  adoration: { fill: '#E4F1E8', edge: '#2F7A4A' },
  meditation: { fill: '#E3EEF7', edge: '#2F6F9A' },
  prayer: { fill: '#E4F1E8', edge: '#2F7A4A' },
  office_hours: { fill: '#F1ECE4', edge: '#7A6A55' },
  other: { fill: '#FDF0D5', edge: '#A86A00' },
};
const CATEGORY_COLORS_DARK: Record<EventCategory, { fill: string; edge: string }> = {
  mass: { fill: '#4A2C20', edge: '#F2916B' },
  confession: { fill: '#352A4A', edge: '#B89CF0' },
  adoration: { fill: '#22382A', edge: '#7CC897' },
  meditation: { fill: '#1F3240', edge: '#7DB6DE' },
  prayer: { fill: '#22382A', edge: '#7CC897' },
  office_hours: { fill: '#3A3229', edge: '#C9B79E' },
  other: { fill: '#43341A', edge: '#E8B04A' },
};

export function categoryColors() {
  return currentColorScheme() === 'dark' ? CATEGORY_COLORS_DARK : CATEGORY_COLORS;
}

