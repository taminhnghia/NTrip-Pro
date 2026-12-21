# Booking Integrity — NTrip Pro v1.3.2

## 1. Workshop Capacity & Hold Lifecycle (`workshopBookingService.ts`)
Previously `bookWorkshopSession` incremented `bookedCount` before checkout. In v1.3.2:
- `available = totalCapacity - confirmedCount - activeValidHolds`
- Adding to cart calls `holdWorkshopInCart`, creating a `WorkshopSessionHold` (`status: 'HELD'`, 10-minute expiry). `bookedCount` stays unchanged.
- Removing the cart item or clearing the cart marks linked holds `RELEASED`.
- Expired holds are marked `EXPIRED` and excluded from active seat calculation.
- `checkoutCart` runs `confirmWorkshopHoldsOnCheckout` atomically: verifies hold validity and remaining capacity, prevents duplicate enrollments per `sourceHoldId`/`orderId+sessionId`, increments `bookedCount`, and creates `WorkshopEnrollment` records.
- `cancelWorkshopEnrollment` restores seats to `bookedCount` and increments `cancelledCount`.

## 2. Sports Atomic Multi-Slot Booking (`sportsBookingService.ts`)
- `buildSportsAllocationPlan` validates **every** selected court, time slot, optional coach, equipment rental qty, and F&B add-on **before** returning any `HELD` `ResourceAllocation[]`.
- Any single conflict rejects the entire plan with **zero** partial holds.
- Cart holds are linked by `cartItemId` and promoted to `CONFIRMED` on checkout or released on removal.

## 3. Restaurant Table Reservation Integrity (`restaurantBookingService.ts`)
- Validates contact details, guest count (`adults + children`), table `maxGuests`, and turnaround-aware overlap (`isTableAvailableForSlot`).
- `TAKEAWAY` mode explicitly skips table assignment.
- Prevents duplicate overlapping bookings on the same table and time slot.

## 4. Spa Simultaneous Specialist Validation
- `SpaStorefront` checks availability across both selected specialists for `COUPLE` bookings before adding temporary holds to cart.
