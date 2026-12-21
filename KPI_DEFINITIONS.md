# KPI Definitions — NTrip Pro v1.0.0

All KPIs are computed dynamically in `src/services/analyticsService.ts` from the active `DemoDatabase` scoped by company, property, and role permissions.

- **Occupancy Rate**: `soldRoomNights / availableRoomNights × 100` (returns `0` when available inventory is 0).
- **ADR (Average Daily Rate)**: `recognizedRoomRevenueVnd / soldRoomNights` (returns `0` when sold nights is 0).
- **RevPAR**: `recognizedRoomRevenueVnd / availableRoomNights`.
- **Average Length of Stay (ALOS)**: `completedStayNights / completedStaysCount`.
- **Cancellation Rate**: `cancellationsCount / newBookingsCount × 100`.
- **Direct Booking Ratio**: `directNonCancelledBookings / totalNonCancelledBookings × 100`.
- **Channel Commission**: `eligibleGrossRevenue × channelCommissionRate / 100`.
- **Refundable Security Deposits**: Stored separately in `refundableSecurityDepositVnd` and **never** counted as revenue.
- **Cancelled / No-Show / Draft / Held Bookings**: Excluded from sold room nights and recognized revenue.
- **Date Interval Rule**: Check-in date is **inclusive**; checkout date is **exclusive** (`[arrival, departure)`).
