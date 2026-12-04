import type { TenantBarangay, UserAccount } from '../types/bpms.ts';

export interface FormattedBarangayHeader {
  republicLine: string;
  regionLine: string;
  provinceLine: string;
  lguLine: string;
  locationLine: string;
  barangayName: string;
  contactLine: string;
  fiscalYear: number;
}

export interface OfficialSignatory {
  name: string;
  designation: string;
}

export interface ResolvedOfficialSignatories {
  punongBarangay: OfficialSignatory;
  barangaySecretary: OfficialSignatory;
  barangayTreasurer: OfficialSignatory;
  peaceAndOrderChair: OfficialSignatory;
  preparedByCurrent: OfficialSignatory;
}

/**
 * Formats official Philippine LGU letterhead lines from live Barangay Settings
 * with zero duplicate prefixes (e.g. avoids "City / Municipality of General Santos City"
 * or appending "PMS" to the Barangay name).
 */
export function formatBarangayHeaderLines(tenant: TenantBarangay): FormattedBarangayHeader {
  const rawName = (tenant.name || '').trim();
  const barangayName = rawName
    ? /^(barangay|brgy\.?)\s+/i.test(rawName)
      ? rawName.replace(/^brgy\.?\s+/i, 'Barangay ')
      : `Barangay ${rawName}`
    : 'Barangay Office';

  const regionLine = (tenant.region || '').trim();

  const rawProvince = (tenant.province || '').trim();
  let provinceLine = '';
  if (rawProvince) {
    if (/^(province of|metro manila|ncr|national capital region)/i.test(rawProvince)) {
      provinceLine = rawProvince;
    } else {
      provinceLine = `Province of ${rawProvince}`;
    }
  }

  const rawCity = (tenant.municipalityOrCity || '').trim();
  let lguLine = '';
  if (rawCity) {
    if (/\b(city|municipality)\b/i.test(rawCity)) {
      lguLine = rawCity;
    } else {
      lguLine = `Municipality of ${rawCity}`;
    }
  }

  const locationLine = [regionLine, provinceLine].filter(Boolean).join(' · ');

  const contactParts: string[] = [];
  if (tenant.hallAddress?.trim()) contactParts.push(tenant.hallAddress.trim());
  if (tenant.contactNumber?.trim()) contactParts.push(`Tel: ${tenant.contactNumber.trim()}`);
  if (tenant.email?.trim()) contactParts.push(tenant.email.trim());

  const fiscalYear =
    typeof tenant.budgetYear === 'number' && Number.isFinite(tenant.budgetYear) && tenant.budgetYear >= 2000
      ? tenant.budgetYear
      : new Date().getFullYear();

  return {
    republicLine: 'Republic of the Philippines',
    regionLine,
    provinceLine,
    lguLine,
    locationLine,
    barangayName,
    contactLine: contactParts.join(' · '),
    fiscalYear,
  };
}

/**
 * Resolves official signatories strictly from live Barangay Settings and active Official Accounts.
 * Never returns hardcoded placeholder names (e.g., "Hon. Maria Clara Santos", "Hon. Jun Santos").
 */
export function resolveOfficialSignatories(
  tenant: TenantBarangay,
  allUsers: UserAccount[] = [],
  currentUser?: UserAccount
): ResolvedOfficialSignatories {
  const activeUsers = allUsers.filter((u) => Boolean(u && u.name));
  const findByRole = (role: string) => activeUsers.find((u) => u.role === role);

  const captainUser = findByRole('punong_barangay');
  const secretaryUser = findByRole('barangay_secretary');
  const treasurerUser = findByRole('barangay_treasurer');

  const peaceOrderUser =
    activeUsers.find(
      (u) =>
        /peace|order|lupon/i.test(`${u.designation || ''} ${u.committee || ''}`) &&
        u.role !== 'punong_barangay' &&
        u.role !== 'barangay_secretary'
    ) ||
    findByRole('lupon_member') ||
    findByRole('barangay_kagawad');

  const punongBarangay: OfficialSignatory = {
    name: tenant.captainName?.trim() || captainUser?.name?.trim() || 'Punong Barangay',
    designation: 'Punong Barangay',
  };

  const barangaySecretary: OfficialSignatory = {
    name: tenant.secretaryName?.trim() || secretaryUser?.name?.trim() || 'Barangay Secretary',
    designation: 'Barangay Secretary',
  };

  const barangayTreasurer: OfficialSignatory = {
    name: tenant.treasurerName?.trim() || treasurerUser?.name?.trim() || 'Barangay Treasurer',
    designation: 'Barangay Treasurer',
  };

  const peaceAndOrderChair: OfficialSignatory = peaceOrderUser
    ? {
        name: peaceOrderUser.name,
        designation: peaceOrderUser.designation || 'Chairman, Committee on Peace and Order',
      }
    : {
        name: barangaySecretary.name,
        designation: 'Lupon Secretary / Peace & Order Desk',
      };

  const preparedByCurrent: OfficialSignatory =
    currentUser && currentUser.name?.trim()
      ? {
          name: currentUser.name.trim(),
          designation: currentUser.designation?.trim() || 'Authorized Barangay Official',
        }
      : barangaySecretary;

  return {
    punongBarangay,
    barangaySecretary,
    barangayTreasurer,
    peaceAndOrderChair,
    preparedByCurrent,
  };
}

/**
 * Safely formats YYYY-MM-DD or ISO timestamps without UTC off-by-one day shifts.
 */
export function formatPrintDate(dateInput?: string | Date | null): string {
  if (!dateInput) {
    return new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  if (dateInput instanceof Date) {
    if (Number.isNaN(dateInput.getTime())) return '—';
    return dateInput.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }

  const trimmed = String(dateInput).trim();
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (ymdMatch) {
    const localDate = new Date(Number(ymdMatch[1]), Number(ymdMatch[2]) - 1, Number(ymdMatch[3]));
    if (!Number.isNaN(localDate.getTime())) {
      return localDate.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    }
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function formatPesoAmount(amount?: number | string | null): string {
  const num = Number(amount || 0);
  const safe = Number.isFinite(num) ? num : 0;
  return `₱${safe.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function sanitizePrintFilename(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
}
