import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { logger } from '@/core/utils/logger';

/**
 * "Entrar con huella" is opt-in (audit tranche 1, S2, owner's decision "Opt-in, con botón"): after the first
 * password login the app asks. What the phone keeps is never the password: it is a device permission the server
 * issues and can revoke (`activarHuella`, api-contract "Permiso de dispositivo para la huella"), behind device
 * authentication (`requireAuthentication`). The login screen shows a button and never prompts on its own. A manual
 * logout keeps the permission and the decision (next login offers the button again). A forced one (session expired,
 * server rejected the refresh) deletes only the permission that session was opened with (SEG-04, `cerrarSesion`).
 * Both belong to one person.
 */
const PERMISSION_KEY = 'forward_biometric_permiso';
/** The permission's id, plain (no authentication): shows the button and revokes it without prompting. */
const PERMISSION_ID_KEY = 'forward_biometric_permiso_id';
/**
 * Only the "no" ('false'). The "yes" is the saved permission itself: older builds read a 'true' here as leave to store
 * the password at the next login, so after going back to one of them it must not be there.
 */
const BIOMETRIC_ENABLED_KEY = 'forward_biometric_enabled';
/** Who took the decision (plain, no authentication): compared at every password login. */
const BIOMETRIC_USER_KEY = 'forward_biometric_user';

/** Older builds kept the password here, with a plain marker. Only `deleteStoredPassword` touches them, to delete. */
const OLD_PASSWORD_KEY = 'forward_biometric_credentials';
const OLD_SAVED_KEY = 'forward_biometric_saved';
/** Set when an active fingerprint was turned off by that clean-up; the login explains it once. */
const REACTIVATE_NOTICE_KEY = 'forward_biometric_reactivar';

const mismaPersona = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const PROTEGIDA = { requireAuthentication: true } as const;

export interface DevicePermission {
  id: string;
  permiso: string;
  usuario: string;
  /** Kept for support; the phone never decides with it: only the server says whether the permission is good. */
  venceEn: string;
}

/**
 * `cancelled`: the person did not authenticate, nothing changes. `unavailable`: the phone has no fingerprint enrolled
 * right now; nothing is deleted, the system decides when there is one again. `unreadable`: the phone's key store failed, nothing
 * changes either. `lost`: the system no longer gives it back (the fingerprints of the phone changed), so it has to be
 * activated again. `someone-else`: it is not the permission of who turned the fingerprint on.
 */
export type PermissionRead =
  | { status: 'read'; permission: DevicePermission }
  | { status: 'cancelled' }
  | { status: 'unavailable' }
  | { status: 'unreadable' }
  | { status: 'lost' }
  | { status: 'someone-else' };

/**
 * expo-secure-store on Android names the failure. iOS gives one code for everything, the person cancelling included,
 * so anything else stays as a cancellation.
 */
const KEY_STORE_FAILURES = ['ERR_DECRYPT', 'ERR_KEY_STORE'];

/** `null` means the person was not asked yet, or has no permission on this phone. */
export type BiometricChoice = 'enabled' | 'disabled' | null;

export async function isBiometricsAvailable() {
  const hasHardware = await LocalAuthentication.hasHardwareAsync();
  const isEnrolled = await LocalAuthentication.isEnrolledAsync();
  return hasHardware && isEnrolled;
}

let deletingPassword: Promise<void> | null = null;

async function deletePasswordOfOlderBuilds(): Promise<void> {
  // First: no other step of the clean-up can fail and leave the password on the phone.
  await SecureStore.deleteItemAsync(OLD_PASSWORD_KEY);
  const wasActive = (await SecureStore.getItemAsync(OLD_SAVED_KEY)) === 'true';
  if (wasActive) await SecureStore.setItemAsync(REACTIVATE_NOTICE_KEY, 'true');
  if ((await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY)) === 'true') {
    // Only older builds write it. If one ran after a permission was saved, the recorded owner may not be the permission's.
    await deletePermission();
    await SecureStore.deleteItemAsync(BIOMETRIC_ENABLED_KEY);
  }
  // Last: while the marker is there, an interrupted clean-up runs again on the next start.
  if (wasActive) await SecureStore.deleteItemAsync(OLD_SAVED_KEY);
}

/**
 * Deletes the password an older build left on the phone, without reading it or sending it anywhere. Runs on every
 * start (`app/_layout.tsx`) and the login waits for the same run. If the fingerprint was active it leaves the notice
 * pending and forgets the decision, so the next password login offers it again. Never throws.
 */
export function deleteStoredPassword(): Promise<void> {
  deletingPassword ??= deletePasswordOfOlderBuilds()
    .catch((err) => logger.warn('Stored password clean-up failed:', err))
    .finally(() => { deletingPassword = null; });
  return deletingPassword;
}

/** True once, after `deleteStoredPassword` turned an active fingerprint off. */
export async function takeReactivateNotice(): Promise<boolean> {
  if ((await SecureStore.getItemAsync(REACTIVATE_NOTICE_KEY)) !== 'true') return false;
  await SecureStore.deleteItemAsync(REACTIVATE_NOTICE_KEY);
  return true;
}

/**
 * Saves the permission behind device authentication and turns the fingerprint on for its owner. It throws, leaving
 * nothing saved, if the person cancels that authentication or the phone cannot save it.
 */
export async function savePermission(permission: DevicePermission): Promise<void> {
  try {
    await SecureStore.setItemAsync(PERMISSION_KEY, JSON.stringify(permission), {
      ...PROTEGIDA,
      authenticationPrompt: 'Confirmá que sos vos para activar la huella',
    });
    await SecureStore.setItemAsync(BIOMETRIC_USER_KEY, permission.usuario);
    await SecureStore.deleteItemAsync(BIOMETRIC_ENABLED_KEY);
    // Last: the id is what makes the fingerprint read as on.
    await SecureStore.setItemAsync(PERMISSION_ID_KEY, permission.id);
  } catch (err) {
    await forgetBiometricLogin();
    throw err;
  }
  await SecureStore.deleteItemAsync(REACTIVATE_NOTICE_KEY);
}

/** True when a permission is saved; reads only the plain id, so it never prompts. */
export async function hasSavedPermission(): Promise<boolean> {
  return !!(await SecureStore.getItemAsync(PERMISSION_ID_KEY));
}

/** The "Entrar con huella" button. Reading the protected permission is what asks for the fingerprint: one prompt. */
export async function readPermission(): Promise<PermissionRead> {
  if (!(await isBiometricsAvailable())) return { status: 'unavailable' };
  let json: string | null;
  let duenio: string | null;
  try {
    json = await SecureStore.getItemAsync(PERMISSION_KEY, { ...PROTEGIDA, authenticationPrompt: 'Entrar con huella' });
    duenio = await SecureStore.getItemAsync(BIOMETRIC_USER_KEY);
  } catch (err) {
    const code = (err as { code?: unknown } | null)?.code;
    if (typeof code !== 'string' || !KEY_STORE_FAILURES.includes(code)) return { status: 'cancelled' };
    logger.warn('Fingerprint permission could not be read:', code);
    return { status: 'unreadable' };
  }
  try {
    const permission = json ? (JSON.parse(json) as DevicePermission) : null;
    if (!permission?.permiso || !permission.usuario) return { status: 'lost' };
    if (!duenio || !mismaPersona(duenio, permission.usuario)) return { status: 'someone-else' };
    return { status: 'read', permission };
  } catch {
    return { status: 'lost' };
  }
}

async function deletePermission(): Promise<void> {
  // The id goes last: while it is there, the fingerprint still reads as active and can be turned off again.
  await SecureStore.deleteItemAsync(PERMISSION_KEY);
  await SecureStore.deleteItemAsync(PERMISSION_ID_KEY);
}

/**
 * The decision of the person who just signed in, by any of their names: what they typed, and the username and email of
 * their profile (the decision may have been taken with another one of them). If it was taken by someone else, or nobody is recorded as its owner (an older
 * build saved it without one), the decision and the permission are deleted and the person is asked again: another
 * person's permission is never kept or overwritten silently.
 */
export async function getBiometricChoiceFor(...nombres: (string | undefined)[]): Promise<BiometricChoice> {
  await deleteStoredPassword();
  const duenio = await SecureStore.getItemAsync(BIOMETRIC_USER_KEY);
  if (!duenio || !nombres.some((nombre) => !!nombre && mismaPersona(duenio, nombre))) {
    await forgetBiometricLogin();
    return null;
  }
  return getBiometricChoice();
}

/**
 * The decision on this phone, whoever took it: "no" is written, "yes" is having a permission saved. A decision with no
 * owner counts as nothing decided, and so does the 'true' of an older build: the person is asked again.
 */
export async function getBiometricChoice(): Promise<BiometricChoice> {
  if (!(await SecureStore.getItemAsync(BIOMETRIC_USER_KEY))) return null;
  const valor = await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY);
  if (valor === 'false') return 'disabled';
  return valor === null && (await hasSavedPermission()) ? 'enabled' : null;
}

/** "Entrar con huella" of Mi cuenta (bloque 12, T2). Nothing decided means off. */
export async function isBiometricLoginEnabled(): Promise<boolean> {
  return (await getBiometricChoice()) === 'enabled';
}

/**
 * "Ahora no" to the offer, or Mi cuenta's switch off: deletes the permission from the phone and does not offer it
 * to this person again. Returns the id it had, for the server to revoke it (`apagarHuella`), or null. It throws if the
 * permission could not be deleted: the fingerprint still reads as on and can be turned off again.
 */
export async function declineBiometricLogin(username: string): Promise<string | null> {
  const id = await SecureStore.getItemAsync(PERMISSION_ID_KEY);
  await deletePermission();
  try {
    await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, 'false');
    await SecureStore.setItemAsync(BIOMETRIC_USER_KEY, username);
  } catch (err) {
    // The permission is gone and its id must reach the server; the worst left is being asked again.
    logger.warn('Fingerprint decision not saved:', err);
  }
  return id;
}

/** Deletes this permission if it is the one saved; the decision and any other permission stay. */
export async function forgetPermission(id: string): Promise<void> {
  if ((await SecureStore.getItemAsync(PERMISSION_ID_KEY)) === id) await deletePermission();
}

/** Another person, or a permission the server no longer accepts: nothing is left, and the next login asks again. */
export async function forgetBiometricLogin() {
  await deletePermission();
  await SecureStore.deleteItemAsync(BIOMETRIC_ENABLED_KEY);
  await SecureStore.deleteItemAsync(BIOMETRIC_USER_KEY);
}
