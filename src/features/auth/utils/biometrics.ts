import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { logger } from '@/core/utils/logger';

/**
 * "Entrar con huella" is opt-in (audit tranche 1, S2, owner's decision "Opt-in, con botón"): after the first
 * password login the app asks. What the phone keeps is never the password: it is a device permission the server
 * issues and can revoke (`activarHuella`, api-contract "Permiso de dispositivo para la huella"), behind device
 * authentication (`requireAuthentication`). The login screen shows a button and never prompts on its own. A manual
 * logout keeps the permission and the decision (next login offers the button again); only a forced logout (session
 * expired, server rejected the refresh) forgets them (SEG-04, `cerrarSesion`). Both belong to one username.
 */
const PERMISSION_KEY = 'forward_biometric_permiso';
/** The permission's id, plain (no authentication): shows the button and revokes it without prompting. */
const PERMISSION_ID_KEY = 'forward_biometric_permiso_id';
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
 * `cancelled`: the person did not authenticate, nothing changes. `lost`: the system no longer gives it back (the
 * fingerprints of the phone changed), so it has to be activated again.
 */
export type PermissionRead = { status: 'read'; permission: DevicePermission } | { status: 'cancelled' } | { status: 'lost' };

/** `null` means the person was not asked yet, or has no permission on this phone. */
export type BiometricChoice = 'enabled' | 'disabled' | null;

export async function isBiometricsAvailable() {
  const hasHardware = await LocalAuthentication.hasHardwareAsync();
  const isEnrolled = await LocalAuthentication.isEnrolledAsync();
  return hasHardware && isEnrolled;
}

let deletingPassword: Promise<void> | null = null;

async function deletePasswordOfOlderBuilds(): Promise<void> {
  const wasActive = (await SecureStore.getItemAsync(OLD_SAVED_KEY)) === 'true';
  if (wasActive) await SecureStore.setItemAsync(REACTIVATE_NOTICE_KEY, 'true');
  await SecureStore.deleteItemAsync(OLD_PASSWORD_KEY);
  if (!wasActive) return;
  await SecureStore.deleteItemAsync(BIOMETRIC_ENABLED_KEY);
  // Last: while the marker is there, an interrupted clean-up runs again on the next start.
  await SecureStore.deleteItemAsync(OLD_SAVED_KEY);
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
    await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, 'true');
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
  if (!(await isBiometricsAvailable())) return { status: 'cancelled' };
  let json: string | null;
  try {
    json = await SecureStore.getItemAsync(PERMISSION_KEY, { ...PROTEGIDA, authenticationPrompt: 'Entrar con huella' });
  } catch {
    return { status: 'cancelled' };
  }
  try {
    const permission = json ? (JSON.parse(json) as DevicePermission) : null;
    return permission?.permiso && permission.usuario ? { status: 'read', permission } : { status: 'lost' };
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
 * The decision for this username. If it was taken by someone else, or nobody is recorded as its owner (an older
 * build saved it without one), the decision and the permission are deleted and the person is asked again: another
 * person's permission is never kept or overwritten silently.
 */
export async function getBiometricChoiceFor(username: string): Promise<BiometricChoice> {
  await deleteStoredPassword();
  const duenio = await SecureStore.getItemAsync(BIOMETRIC_USER_KEY);
  if (!duenio || !mismaPersona(duenio, username)) {
    await forgetBiometricLogin();
    return null;
  }
  return getBiometricChoice();
}

/**
 * The decision on this phone, whoever took it. A decision with no owner counts as nothing decided, and so does a
 * "yes" with no permission saved: there is nothing to enter with, so the person is asked again.
 */
export async function getBiometricChoice(): Promise<BiometricChoice> {
  if (!(await SecureStore.getItemAsync(BIOMETRIC_USER_KEY))) return null;
  const valor = await SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY);
  if (valor === 'false') return 'disabled';
  return valor === 'true' && (await hasSavedPermission()) ? 'enabled' : null;
}

/** "Entrar con huella" of Mi cuenta (bloque 12, T2). Nothing decided means off. */
export async function isBiometricLoginEnabled(): Promise<boolean> {
  return (await getBiometricChoice()) === 'enabled';
}

/**
 * "Ahora no" to the offer, or Mi cuenta's switch off: deletes the permission from the phone and does not offer it
 * to this person again. Returns the id it had, for the server to revoke it (`apagarHuella`), or null.
 */
export async function declineBiometricLogin(username: string): Promise<string | null> {
  const id = await SecureStore.getItemAsync(PERMISSION_ID_KEY);
  await SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, 'false');
  await SecureStore.setItemAsync(BIOMETRIC_USER_KEY, username);
  await deletePermission();
  return id;
}

/** A forced logout, another person or a permission the server no longer accepts: the next login asks again. */
export async function forgetBiometricLogin() {
  await deletePermission();
  await SecureStore.deleteItemAsync(BIOMETRIC_ENABLED_KEY);
  await SecureStore.deleteItemAsync(BIOMETRIC_USER_KEY);
}
