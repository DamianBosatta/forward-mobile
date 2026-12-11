/**
 * "Entrar con huella" is opt-in (audit tranche 1, S2, "Opt-in, con botón"), and since the device permission the
 * phone never stores the password: behind the fingerprint there is only `{ id, permiso, usuario, venceEn }`. A phone
 * that still has the password of an older build deletes it, and the person activates the fingerprint again.
 */
const mockStore = new Map<string, string>()
const mockOptions = new Map<string, unknown>()
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (k: string) => mockStore.get(k) ?? null),
  setItemAsync: jest.fn(async (k: string, v: string, o?: unknown) => { mockStore.set(k, v); mockOptions.set(k, o) }),
  deleteItemAsync: jest.fn(async (k: string) => { mockStore.delete(k); mockOptions.delete(k) }),
}))
const mockEnrolled = jest.fn(async () => true)
jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn(async () => true),
  isEnrolledAsync: () => mockEnrolled(),
}))
jest.mock('@/core/utils/logger', () => ({ logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() } }))

import * as SecureStore from 'expo-secure-store'
import {
  declineBiometricLogin,
  deleteStoredPassword,
  forgetBiometricLogin,
  forgetPermission,
  getBiometricChoice,
  getBiometricChoiceFor,
  hasSavedPermission,
  isBiometricLoginEnabled,
  readPermission,
  savePermission,
  takeReactivateNotice,
} from '../utils/biometrics'

const PERMISO = 'forward_biometric_permiso'
const DECISION = 'forward_biometric_enabled'
const DUENIO = 'forward_biometric_user'
const VIEJA = 'forward_biometric_credentials'
const MARCA_VIEJA = 'forward_biometric_saved'
const PERMISSION = { id: 'p-1', permiso: 'permiso-secreto', usuario: 'emanuel.p', venceEn: '2027-03-10T00:00:00Z' }

const phoneOfOlderBuild = () => {
  mockStore.set(VIEJA, JSON.stringify({ username: 'emanuel.p', password: 'secreta' }))
  mockStore.set(MARCA_VIEJA, 'true')
  mockStore.set(DECISION, 'true')
  mockStore.set(DUENIO, 'emanuel.p')
}

beforeEach(() => {
  jest.clearAllMocks()
  mockStore.clear()
  mockOptions.clear()
  mockEnrolled.mockResolvedValue(true)
})

describe('device permission behind the fingerprint', () => {
  it('nothing decided: it is off and nothing is saved', async () => {
    expect(await getBiometricChoice()).toBeNull()
    expect(await isBiometricLoginEnabled()).toBe(false)
    expect(await hasSavedPermission()).toBe(false)
  })

  it('declining stores no permission and records the decision', async () => {
    expect(await declineBiometricLogin('emanuel.p')).toBeNull()
    expect(await hasSavedPermission()).toBe(false)
    expect(await getBiometricChoice()).toBe('disabled')
  })

  it('stores exactly the permission, protected with device authentication, and turns the fingerprint on', async () => {
    await savePermission(PERMISSION)
    expect(JSON.parse(mockStore.get(PERMISO)!)).toEqual(PERMISSION)
    expect(mockOptions.get(PERMISO)).toMatchObject({ requireAuthentication: true })
    expect(await isBiometricLoginEnabled()).toBe(true)
  })

  it('the permission is only under the protected key: the plain ones never hold it', async () => {
    await savePermission(PERMISSION)
    for (const [clave, valor] of mockStore) {
      if (clave !== PERMISO) expect(valor).not.toContain('permiso-secreto')
    }
  })

  it('cancelling the device authentication throws and leaves nothing saved nor enabled', async () => {
    ;(SecureStore.setItemAsync as jest.Mock).mockImplementationOnce(async () => { throw new Error('cancelled') })
    await expect(savePermission(PERMISSION)).rejects.toThrow('cancelled')
    expect(mockStore.size).toBe(0)
    expect(await getBiometricChoice()).toBeNull()
  })

  it('a failure after the protected save does not leave the permission behind', async () => {
    ;(SecureStore.setItemAsync as jest.Mock)
      .mockImplementationOnce(async (k: string, v: string) => { mockStore.set(k, v) })
      .mockImplementationOnce(async () => { throw new Error('full') })
    await expect(savePermission(PERMISSION)).rejects.toThrow('full')
    expect(mockStore.size).toBe(0)
  })

  it('entering reads the permission behind device authentication', async () => {
    await savePermission(PERMISSION)
    expect(await readPermission()).toEqual({ status: 'read', permission: PERMISSION })
    expect(SecureStore.getItemAsync).toHaveBeenCalledWith(PERMISO, expect.objectContaining({ requireAuthentication: true }))
  })

  it('cancelling the fingerprint to enter keeps the permission', async () => {
    await savePermission(PERMISSION)
    ;(SecureStore.getItemAsync as jest.Mock).mockImplementationOnce(async () => { throw new Error('cancelled') })
    expect(await readPermission()).toEqual({ status: 'cancelled' })
    expect(await isBiometricLoginEnabled()).toBe(true)
  })

  it('a permission the system no longer gives back (the fingerprints changed) reads as lost', async () => {
    await savePermission(PERMISSION)
    mockStore.delete(PERMISO)
    expect(await readPermission()).toEqual({ status: 'lost' })
  })

  it.each(['ERR_DECRYPT', 'ERR_KEY_STORE'])('the phone fails to open it (%s): it is not a cancellation, and the permission stays', async (code) => {
    await savePermission(PERMISSION)
    ;(SecureStore.getItemAsync as jest.Mock).mockImplementationOnce(async () => { throw Object.assign(new Error('x'), { code }) })
    expect(await readPermission()).toEqual({ status: 'unreadable' })
    expect(mockStore.has(PERMISO)).toBe(true)
  })

  it('without fingerprints on the phone it asks nothing', async () => {
    await savePermission(PERMISSION)
    ;(SecureStore.getItemAsync as jest.Mock).mockClear()
    mockEnrolled.mockResolvedValue(false)
    expect(await readPermission()).toEqual({ status: 'unavailable' })
    expect(SecureStore.getItemAsync).not.toHaveBeenCalled()
    expect(mockStore.has(PERMISO)).toBe(true)
  })

  it('turning it off deletes the permission and returns its id to revoke it', async () => {
    await savePermission(PERMISSION)
    expect(await declineBiometricLogin('emanuel.p')).toBe('p-1')
    expect(mockStore.has(PERMISO)).toBe(false)
    expect(await hasSavedPermission()).toBe(false)
    expect(await isBiometricLoginEnabled()).toBe(false)
  })

  it('forgetting it (forced logout) deletes the permission and the decision', async () => {
    await savePermission(PERMISSION)
    await forgetBiometricLogin()
    expect(mockStore.size).toBe(0)
    expect(await getBiometricChoice()).toBeNull()
  })

  it('forgetting one permission leaves the decision, and never touches a different permission', async () => {
    await savePermission(PERMISSION)
    await forgetPermission('p-0')
    expect(await getBiometricChoice()).toBe('enabled')
    await forgetPermission('p-1')
    expect(mockStore.has(PERMISO)).toBe(false)
    expect(await getBiometricChoice()).toBeNull()
    await declineBiometricLogin('emanuel.p')
    await forgetPermission('p-1')
    expect(await getBiometricChoice()).toBe('disabled')
  })

  it('turning it off: if the phone cannot delete the permission it throws and it still reads as on', async () => {
    await savePermission(PERMISSION)
    ;(SecureStore.deleteItemAsync as jest.Mock).mockImplementationOnce(async () => { throw new Error('keystore') })
    await expect(declineBiometricLogin('emanuel.p')).rejects.toThrow('keystore')
    expect(await getBiometricChoice()).toBe('enabled')
  })

  it('turning it off: if only the decision cannot be written, the id still comes back to revoke it', async () => {
    await savePermission(PERMISSION)
    ;(SecureStore.setItemAsync as jest.Mock).mockImplementationOnce(async () => { throw new Error('keystore') })
    expect(await declineBiometricLogin('emanuel.p')).toBe('p-1')
    expect(await isBiometricLoginEnabled()).toBe(false)
  })

  it('a "yes" with no permission saved (turned on in Mi cuenta by an older build) is asked again', async () => {
    mockStore.set(DECISION, 'true')
    mockStore.set(DUENIO, 'emanuel.p')
    expect(await isBiometricLoginEnabled()).toBe(false)
    expect(await getBiometricChoiceFor('emanuel.p')).toBeNull()
  })
})

describe('the decision belongs to the person who took it', () => {
  it('another username forgets the permission and is asked again', async () => {
    await savePermission(PERMISSION)
    expect(await getBiometricChoiceFor('ana.g')).toBeNull()
    expect(mockStore.size).toBe(0)
  })

  it('the same username (any case or spaces) keeps the decision and the permission', async () => {
    await savePermission(PERMISSION)
    expect(await getBiometricChoiceFor(' Emanuel.P ')).toBe('enabled')
    expect(await hasSavedPermission()).toBe(true)
  })

  it('the email and the username of the profile are the same person', async () => {
    await savePermission(PERMISSION)
    expect(await getBiometricChoiceFor('emanuel@forward.test', 'emanuel.p', undefined)).toBe('enabled')
    expect(await getBiometricChoiceFor('ana@forward.test', 'ana.g', 'ana@forward.test')).toBeNull()
    expect(mockStore.has(PERMISO)).toBe(false)
  })

  it.each([['of someone else', 'ana.g'], ['not recorded', undefined]])('the owner is %s: the permission is not handed over', async (_caso, duenio) => {
    await savePermission(PERMISSION)
    if (duenio) mockStore.set(DUENIO, duenio)
    else mockStore.delete(DUENIO)
    expect(await readPermission()).toEqual({ status: 'someone-else' })
  })

  it('a decline by one person does not stop the offer for another', async () => {
    await declineBiometricLogin('emanuel.p')
    expect(await getBiometricChoiceFor('emanuel.p')).toBe('disabled')
    expect(await getBiometricChoiceFor('ana.g')).toBeNull()
  })

  it('a decision with no owner (legacy "true") reads as nothing decided and the person is asked again', async () => {
    mockStore.set(DECISION, 'true')
    expect(await getBiometricChoice()).toBeNull()
    expect(await getBiometricChoiceFor('emanuel.p')).toBeNull()
    expect(mockStore.has(DECISION)).toBe(false)
  })
})

describe('password stored by an older build', () => {
  it('is deleted without ever being read, and the fingerprint is off until it is activated again', async () => {
    phoneOfOlderBuild()
    await deleteStoredPassword()
    expect(mockStore.has(VIEJA)).toBe(false)
    expect(SecureStore.getItemAsync).not.toHaveBeenCalledWith(VIEJA)
    expect(SecureStore.getItemAsync).not.toHaveBeenCalledWith(VIEJA, expect.anything())
    expect(await isBiometricLoginEnabled()).toBe(false)
    expect(await getBiometricChoiceFor('emanuel.p')).toBeNull()
  })

  it('is deleted too when it has no marker, without any notice', async () => {
    mockStore.set(VIEJA, JSON.stringify({ username: 'a', password: 'b' }))
    await deleteStoredPassword()
    expect(mockStore.size).toBe(0)
    expect(await takeReactivateNotice()).toBe(false)
  })

  it('the notice comes out once, also after more starts', async () => {
    phoneOfOlderBuild()
    await deleteStoredPassword()
    expect(await takeReactivateNotice()).toBe(true)
    expect(await takeReactivateNotice()).toBe(false)
    await deleteStoredPassword()
    expect(await takeReactivateNotice()).toBe(false)
  })

  it('activating the fingerprint before seeing the notice drops it', async () => {
    phoneOfOlderBuild()
    await deleteStoredPassword()
    await savePermission(PERMISSION)
    expect(await takeReactivateNotice()).toBe(false)
  })

  it('a decline of the older build is respected', async () => {
    mockStore.set(DECISION, 'false')
    mockStore.set(DUENIO, 'emanuel.p')
    await deleteStoredPassword()
    expect(await getBiometricChoiceFor('emanuel.p')).toBe('disabled')
    expect(await takeReactivateNotice()).toBe(false)
  })

  it.each([
    ['reading the marker', () => (SecureStore.getItemAsync as jest.Mock).mockImplementationOnce(async () => { throw new Error('locked') })],
    ['leaving the notice', () => (SecureStore.setItemAsync as jest.Mock).mockImplementationOnce(async () => { throw new Error('locked') })],
  ])('%s fails: the password is already gone, and the next start finishes the clean-up', async (_caso, romper) => {
    phoneOfOlderBuild()
    romper()
    await expect(deleteStoredPassword()).resolves.toBeUndefined()
    expect(mockStore.has(VIEJA)).toBe(false)
    await deleteStoredPassword()
    expect(await takeReactivateNotice()).toBe(true)
    expect(mockStore.has(MARCA_VIEJA)).toBe(false)
  })

  it('a delete that fails does not throw and the next start tries again', async () => {
    phoneOfOlderBuild()
    ;(SecureStore.deleteItemAsync as jest.Mock).mockImplementationOnce(async () => { throw new Error('locked') })
    await expect(deleteStoredPassword()).resolves.toBeUndefined()
    await deleteStoredPassword()
    expect(mockStore.has(VIEJA)).toBe(false)
    expect(await takeReactivateNotice()).toBe(true)
  })

  it('activating never writes the "yes" of older builds: going back to one would store the password with it', async () => {
    mockStore.set(DECISION, 'false')
    await savePermission(PERMISSION)
    expect(mockStore.has(DECISION)).toBe(false)
    expect(await getBiometricChoice()).toBe('enabled')
  })

  it('a "yes" left by an older build after going back to it: that permission goes too and the person is asked again', async () => {
    await savePermission(PERMISSION)
    mockStore.set(DECISION, 'true')
    await deleteStoredPassword()
    expect(mockStore.has(PERMISO)).toBe(false)
    expect(await getBiometricChoiceFor('emanuel.p')).toBeNull()
  })

  it('a later start never touches a permission already activated', async () => {
    await savePermission(PERMISSION)
    await deleteStoredPassword()
    expect(await isBiometricLoginEnabled()).toBe(true)
    expect(mockStore.has(PERMISO)).toBe(true)
  })
})
