# Shared Equipment Availability and Allocation Engine

## Purpose

Backstage uses one equipment availability model for event production, Portaloo bookings and the planned Dry Hire workflow. A unit or quantity must not be promised to two overlapping bookings.

The compatibility implementation currently lives in the legacy application runtime so existing screens keep working. It is exposed as `window.BackstageAllocationEngine` for new modules to use while the legacy UI is migrated.

## Current API

- `inventory()`: returns the supported equipment inventory records.
- `availability(itemId, startDate, endDate, excludeSourceId)`: returns the quantity available for the requested date range.
- `reserve(itemId, sourceId, quantity, startDate, endDate)`: reserves stock if sufficient quantity is available; returns true/false.
- `release(itemId, sourceId, quantity)`: releases part or all of a source's allocation.
- `allocations(itemId)`: returns a copy of the allocation rows for an item.
- `overlaps(startA, endA, startB, endB)`: inclusive date-range overlap check.

## Allocation record

New allocations retain the legacy `jobId` field for compatibility and add:

- `allocationId`: unique allocation identifier.
- `sourceId`: the originating event/job/Portaloo/Dry Hire record ID.
- `sourceType`: event, job, portaloo, dryHire or legacy.
- `qty`: quantity reserved.
- `date` / `endDate`: date snapshot for traceability and legacy compatibility.
- `status`: reserved or released.
- `createdAt` / `releasedAt`: audit timestamps.

For availability calculations, current source dates take precedence over the snapshot so editing a booking's dates moves its reservation with it.

## Supported inventory collections

- General equipment: `data.items`
- Portaloo equipment: `data.portalooEquipment`
- Furniture: `data.furnitureProps`
- Power and distro: `data.powerEquipment`
- PA chillers: `data.paChillersEquipment`
- Marquee equipment: `data.marqueeEquipment`

## Booking source resolution

The allocation resolver recognises event jobs, legacy jobs, Portaloo jobs and `data.dryHireBookings`. Dry Hire bookings are initialized as an empty array for backward-compatible local data migration. A Dry Hire booking is active until its status is returned, complete, closed or cancelled.

## Invariants

1. Availability is calculated over inclusive date ranges.
2. Missing dates are treated conservatively as overlapping, avoiding accidental double-booking when a record has incomplete dates.
3. A reservation cannot exceed available quantity.
4. A source's own allocation is excluded when calculating additional quantity for that same source.
5. Returned, completed, closed, cancelled or released allocations do not consume stock.
6. Event jobs, Portaloo bookings and Dry Hire bookings use the same inventory records and availability calculation.
7. Releasing an allocation does not delete the equipment record.
8. Browser-side allocation checks are currently local compatibility logic only. Multi-user production must move the same invariant into an atomic server-side/database transaction with tenant isolation. Two concurrent browser sessions cannot safely reserve the final unit without that backend transaction.

## Required automated acceptance tests

- Same-day event booking blocks an overlapping Dry Hire booking.
- Multi-day event booking blocks a Dry Hire pickup/return window that intersects it.
- Non-overlapping bookings can reserve the same asset/quantity.
- Two bookings competing for the last bulk-stock quantity cannot both succeed in a serialized transaction.
- Increasing an existing booking quantity checks only the additional quantity.
- Editing source booking dates moves the effective reservation dates.
- Closing/cancelling/returning a source releases its availability.
- Partial release leaves the remaining quantity reserved.
- Missing dates conservatively block conflicting allocations.
- Portaloo equipment and general AV equipment follow the same rules.
- Legacy `jobId` allocations remain readable and releaseable.
- Stock-count-pending items remain unavailable.

## Next implementation steps

1. Build the Dry Hire booking UI on this API.
2. Add a real automated test harness for the engine and date overlap edge cases.
3. Move allocation operations to a server-side atomic transaction when tenant authentication/backend work begins.
4. Add allocation audit history and maintenance/repair holds as additional source types.
