import { getDefaultReceptionMinutes, getUserReceptionMinutes } from '../db/card-reception.js';

export function isReceptionMinutes(value) {
  return Number.isInteger(value) && value >= 1 && value <= 2_147_483_647;
}

export async function getReceptionSettings(username) {
  const [defaultMinutes, userMinutes] = await Promise.all([
    getDefaultReceptionMinutes(),
    getUserReceptionMinutes(username),
  ]);
  return { defaultMinutes, userMinutes };
}
