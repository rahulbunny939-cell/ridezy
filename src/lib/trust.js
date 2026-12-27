import { normalizePlate, validateRC, validateDL } from './indian-docs.js';
import { indiaTime } from './departure.js';

export const PHOTO_IDS = ['Student ID','Employee / Office ID','Government ID','SCCL ID','Driving Licence','Voter ID','Passport'];
export const mobileDigits = value => String(value || '').replace(/[\s()-]/g,'').replace(/^\+91/,'');
export const validMobile = value => /^[6-9]\d{9}$/.test(mobileDigits(value));
export const basicVerified = p => p?.mobile_verified === true && validMobile(p.phone) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email || '');
export const personVerified = p => basicVerified(p) && p.person_verified === true;
// From the moment an ID is sent in, the name on the account can't move away from the name on the ID.
export const nameLocked = p => p?.person_verified === true || Boolean(p?.pending_documents);
export const eligibleHost = (p, plate) => personVerified(p) && p.verification_status === 'verified' &&
  p.licence_verified && p.rc_verified && validateDL(p.approved_dl) && p.approved_expiry >= indiaTime().date &&
  validateRC(plate || '') && normalizePlate(plate) === p.approved_plate;
// Which stop someone is at: 0 phone, 1 photo ID, 2 licence, 3 can host.
export const verifyStep = p => !basicVerified(p) ? 0 : !personVerified(p) ? 1 : eligibleHost(p, p.approved_plate) ? 3 : 2;
export const prohibitedDocument = name => /a+d+h+a+r|uidai|\b\d{4}[- ]?\d{4}[- ]?\d{4}\b/i.test(name);
