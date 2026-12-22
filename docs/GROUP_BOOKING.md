# NTrip Pro — Group Booking Support

Supported across `smartSchedulingEngine.ts`, `multiServiceOrchestrationService.ts`, and `MultiServiceBuilderPage.tsx`.

## Features
- Multiple named `BookingParticipant` entries under a single parent `MultiServiceBooking`.
- Optional per-participant `preferredArrivalAt` and `preferredStaffId`.
- Private multi-staff / multi-bed rooms (e.g., `Couple Aroma Massage Suite` atomically reserving `rm-couple-1`, 2 qualified therapists, and 2 beds).
- Real capacity enforcement: requesting more simultaneous services than available staff, rooms, beds, or shared machines returns an honest unavailability reason.
- Billing modes: `UNIFIED`, `BY_PARTICIPANT`, `BY_DEPARTMENT`, and `ROOM_CHARGE`.
