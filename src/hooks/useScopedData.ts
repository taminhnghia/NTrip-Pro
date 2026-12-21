import { useMemo } from 'react';
import { getPermittedProperties, useAppStore } from '../stores/useAppStore';

export function useScopedData() {
  const db = useAppStore((s) => s.db);
  const activeUserId = useAppStore((s) => s.activeUserId);
  const selectedCompanyId = useAppStore((s) => s.selectedCompanyId);
  const selectedPropertyId = useAppStore((s) => s.selectedPropertyId);

  return useMemo(() => {
    if (!db) {
      return {
        user: undefined,
        companies: [],
        permittedProperties: [],
        activeProperties: [],
        propertyIds: [] as string[],
        rooms: [],
        roomTypes: [],
        beds: [],
        reservations: [],
        housekeepingTasks: [],
        maintenanceTickets: [],
        transactions: [],
        agreements: [],
        inventoryBlocks: [],
        notifications: [],
        auditLogs: [],
      };
    }

    const user = db.employees.find((e) => e.id === activeUserId) ?? db.employees[0];
    const permittedProperties = getPermittedProperties({ db, activeUserId, selectedCompanyId });
    const activeProperties =
      selectedPropertyId === 'ALL'
        ? permittedProperties
        : permittedProperties.filter((p) => p.id === selectedPropertyId);
    const propSet = new Set(activeProperties.map((p) => p.id));
    const permPropSet = new Set(permittedProperties.map((p) => p.id));

    return {
      user,
      companies: db.companies.filter((c) => permittedProperties.some((p) => p.companyId === c.id) || user.roleCode === 'R01' || user.roleCode === 'R02'),
      permittedProperties,
      activeProperties,
      propertyIds: Array.from(propSet),
      rooms: db.physicalRooms.filter((r) => propSet.has(r.propertyId)),
      roomTypes: db.roomTypes.filter((rt) => propSet.has(rt.propertyId)),
      beds: db.beds.filter((b) => propSet.has(b.propertyId)),
      reservations: db.reservations.filter((r) => propSet.has(r.propertyId)),
      housekeepingTasks: db.housekeepingTasks.filter((t) => propSet.has(t.propertyId)),
      maintenanceTickets: db.maintenanceTickets.filter((m) => propSet.has(m.propertyId)),
      transactions: db.transactions.filter((t) => propSet.has(t.propertyId)),
      agreements: db.managementAgreements.filter((a) => permPropSet.has(a.propertyId)),
      inventoryBlocks: db.inventoryBlocks.filter((b) => propSet.has(b.propertyId)),
      notifications: db.notifications.filter((n) => !n.propertyId || permPropSet.has(n.propertyId)),
      auditLogs: db.auditLogs.filter((a) => !a.propertyId || permPropSet.has(a.propertyId)),
    };
  }, [db, activeUserId, selectedCompanyId, selectedPropertyId]);
}
