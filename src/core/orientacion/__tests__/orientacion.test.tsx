// Phones are locked to portrait; tablets (shortest side >= 600 dp) keep free rotation.
import { renderHook } from '@testing-library/react-native'
import { Dimensions } from 'react-native'

const mockLockAsync = jest.fn()
jest.mock('expo-screen-orientation', () => ({
  lockAsync: (...args: unknown[]) => mockLockAsync(...args),
  OrientationLock: { PORTRAIT_UP: 'PORTRAIT_UP' },
}))

import { esTelefono, useFijarVerticalEnTelefono } from '../orientacion'

const ventana = (width: number, height: number) =>
  jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height, scale: 1, fontScale: 1 })

describe('esTelefono', () => {
  it('is a phone when the shortest side is 599 dp', () => {
    expect(esTelefono(599, 900)).toBe(true)
  })
  it('is a tablet when the shortest side is 600 dp', () => {
    expect(esTelefono(600, 900)).toBe(false)
  })
  it('classifies the same with the dimensions swapped (landscape)', () => {
    expect(esTelefono(900, 599)).toBe(true)
    expect(esTelefono(900, 600)).toBe(false)
  })
})

describe('useFijarVerticalEnTelefono', () => {
  beforeEach(() => {
    mockLockAsync.mockReset()
    mockLockAsync.mockResolvedValue(undefined)
  })
  afterEach(() => jest.restoreAllMocks())

  it('locks portrait on a phone', () => {
    ventana(390, 844)
    renderHook(() => useFijarVerticalEnTelefono())
    expect(mockLockAsync).toHaveBeenCalledTimes(1)
    expect(mockLockAsync).toHaveBeenCalledWith('PORTRAIT_UP')
  })

  it('locks portrait on a phone that starts in landscape', () => {
    ventana(844, 390)
    renderHook(() => useFijarVerticalEnTelefono())
    expect(mockLockAsync).toHaveBeenCalledWith('PORTRAIT_UP')
  })

  it('does not lock on a tablet', () => {
    ventana(800, 1280)
    renderHook(() => useFijarVerticalEnTelefono())
    expect(mockLockAsync).not.toHaveBeenCalled()
  })

  it('does not throw when lockAsync rejects', async () => {
    ventana(390, 844)
    mockLockAsync.mockRejectedValue(new Error('unsupported'))
    expect(() => renderHook(() => useFijarVerticalEnTelefono())).not.toThrow()
    await new Promise((r) => setImmediate(r))
  })

  it('does not throw when lockAsync throws synchronously', () => {
    ventana(390, 844)
    mockLockAsync.mockImplementation(() => { throw new Error('boom') })
    expect(() => renderHook(() => useFijarVerticalEnTelefono())).not.toThrow()
  })
})
