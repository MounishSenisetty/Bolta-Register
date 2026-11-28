import { useEffect, useState } from 'react';
import { getAlerts, getBeneficiaries, getPending, getVisits, subscribe } from '../lib/store';

/** Current stored data; re-renders whenever it changes (this tab or another). */
export function useData() {
  const [, bump] = useState(0);
  useEffect(() => subscribe(() => bump((n) => n + 1)), []);
  return { beneficiaries: getBeneficiaries(), visits: getVisits(), alerts: getAlerts(), pending: getPending() };
}
