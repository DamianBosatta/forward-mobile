import { plural } from '../plural'

describe('plural', () => {
  it('1 va en singular; 0 y el resto, en plural', () => {
    expect(plural(1, 'producto', 'productos')).toBe('1 producto')
    expect(plural(0, 'producto', 'productos')).toBe('0 productos')
    expect(plural(3, 'producto', 'productos')).toBe('3 productos')
  })
})
