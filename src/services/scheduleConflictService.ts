import type { TripItineraryItem } from '../types/v13';
import { intervalsOverlap } from './sharedResourceService';

export interface ScheduleConflict {
  itemAId: string;
  itemBId: string;
  day: number;
  severity: 'CONFLICT' | 'TRAVEL_BUFFER_WARNING';
  message: string;
  suggestedStartTime: string;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n) || 0);
  return h * 60 + m;
}

function fromMinutes(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, total));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

/**
 * Multi-service schedule conflict detector.
 * Distinguishes PASSIVE reservations (accommodation nights, continuous vehicle rentals)
 * from ACTIVE appointments (tours, dining, spa, workshops).
 * Never lets an overnight hotel stay block a daytime spa session!
 */
export function detectScheduleConflicts(
  items: TripItineraryItem[],
  estimatedTravelBufferMinutes = 30,
): ScheduleConflict[] {
  const conflicts: ScheduleConflict[] = [];
  const active = items.filter((i) => !i.isPassive);

  const byDay = new Map<number, TripItineraryItem[]>();
  for (const item of active) {
    const arr = byDay.get(item.day) ?? [];
    arr.push(item);
    byDay.set(item.day, arr);
  }

  for (const [day, dayItems] of byDay.entries()) {
    const sorted = [...dayItems].sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const a = sorted[i];
        const b = sorted[j];
        if (intervalsOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) {
          conflicts.push({
            itemAId: a.id,
            itemBId: b.id,
            day,
            severity: 'CONFLICT',
            message: `Trùng lịch ngày ${day}: "${a.title}" (${a.startTime}–${a.endTime}) chồng với "${b.title}" (${b.startTime}–${b.endTime}).`,
            suggestedStartTime: fromMinutes(toMinutes(a.endTime) + estimatedTravelBufferMinutes),
          });
        } else if (a.locationArea !== b.locationArea) {
          const gap = toMinutes(b.startTime) - toMinutes(a.endTime);
          if (gap >= 0 && gap < estimatedTravelBufferMinutes) {
            conflicts.push({
              itemAId: a.id,
              itemBId: b.id,
              day,
              severity: 'TRAVEL_BUFFER_WARNING',
              message: `Thời gian di chuyển ước tính giữa "${a.title}" và "${b.title}" khá gấp (${gap} phút < ${estimatedTravelBufferMinutes} phút cấu hình).`,
              suggestedStartTime: fromMinutes(toMinutes(a.endTime) + estimatedTravelBufferMinutes),
            });
          }
        }
      }
    }
  }

  return conflicts;
}
