import { onlineManager } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react-native'
import { useFotoEntrega } from '../consola/FotoEntrega'

/**
 * MR-05 keeps the photo on the phone only for the signed remito (`FirmarRemito` passes `onLocal`). The other photos of
 * the delivery that share this hook (payment receipt, cheque, place of a failed delivery) keep today's behavior: they
 * are uploaded at once, and without signal they show the upload error and are not saved anywhere.
 */

const mockSubir = jest.fn()
jest.mock('@/libs/api-client/media', () => ({ uploadFotoEntrega: (...a: unknown[]) => mockSubir(...a) }))
const mockCopiar = jest.fn()
jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  makeDirectoryAsync: jest.fn(async () => undefined),
  copyAsync: (...a: unknown[]) => mockCopiar(...a),
}))

afterEach(() => {
  act(() => onlineManager.setOnline(true))
  mockSubir.mockReset()
  mockCopiar.mockReset()
})

describe('useFotoEntrega without onLocal (photos other than the remito)', () => {
  it('offline it still tries the upload and shows its error; nothing is kept on the phone', async () => {
    act(() => onlineManager.setOnline(false))
    mockSubir.mockRejectedValueOnce(new TypeError('Network request failed'))
    const onUrl = jest.fn()
    const { result } = renderHook(() => useFotoEntrega(onUrl, jest.fn()))

    await act(async () => { await result.current.subir('file:///foto-1.jpg') })

    expect(mockSubir).toHaveBeenCalledWith('file:///foto-1.jpg')
    expect(onUrl).not.toHaveBeenCalled()
    expect(result.current.error).toBeTruthy()
    expect(mockCopiar).not.toHaveBeenCalled()
  })

  it('with onLocal and no answer from the upload, the remito photo is kept on the phone instead of failing', async () => {
    mockSubir.mockRejectedValueOnce(new TypeError('Network request failed'))
    const onLocal = jest.fn()
    const { result } = renderHook(() => useFotoEntrega(jest.fn(), jest.fn(), { onLocal }))

    await act(async () => { await result.current.subir('file:///foto-2.jpg') })

    expect(mockCopiar).toHaveBeenCalledWith(expect.objectContaining({ from: 'file:///foto-2.jpg' }))
    expect(onLocal).toHaveBeenCalledWith(expect.stringMatching(/^remito-.*\.jpg$/))
    expect(result.current.error).toBeNull()
  })
})
