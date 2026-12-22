# Customer Journey Matrix (Release 06)

| Industry / Vertical | Storefront / Entry | Primary Actions | Accommodation Required? | Capacity / Validation Engine |
| --- | --- | --- | --- | --- |
| Hotel / Accommodation | `/:locale/storefront/hotel` | Date-range room search, multi-room checkout | Yes (self) | Deduplicated date-range sweep-line |
| Coffee / Bakery / Restaurant | `/:locale/marketplace`, `/:locale/cart` | Table reservation, pre-order, mid-visit add-ons | No | Pooled table sweep-line + prep queue |
| Spa / Wellness / Hair / Nail | `/:locale/app/multi-service/builder` | Sequential/parallel visit, preferred staff, couple booking | No | Staff + bed + room sweep-line |
| Motorbike / Car Rental | `/:locale/app/fleet`, `/:locale/cart` | Exact vehicle interval, separate deposit | No | Serialized vehicle (`capacity = 1`) + buffers |
| Sports Courts / Golf / Fitness | `/:locale/cart`, `/:locale/app/command-center` | Slot booking + equipment add-on | No | Authoritative pooled cap sweep-line |
| Workshops / Tours / Attractions | `/:locale/app/mega/equipment-tours` | Seat/ticket booking with exact capacity | No | Canonical session/departure capacity |
| Multi-Supplier Trip | `/:locale/app/multi-service/builder`, `/:locale/cart` | Grouped supplier confirmations, printable itinerary | No | Parent/suborder reconciliation + DEMO transfer buffer |
