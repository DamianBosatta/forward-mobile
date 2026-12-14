import { EstadoParada, type ParadaDto } from '@/libs/api-client/types'
import { agruparParadasPorCliente, claveDeVisita, enEspera } from '../agruparParadas'

const p = (id: string, orden: number, cliente: string, direccion: string, estado: number = EstadoParada.Pendiente) =>
  ({ id, orden, clienteNombre: cliente, direccion, estado }) as unknown as ParadaDto
const n = (parada: ParadaDto) => ({ parada, numero: parada.orden })

describe('agruparParadasPorCliente', () => {
  it('agrupa los pedidos del mismo cliente y dirección aunque no sean consecutivos, en el orden de la ruta', () => {
    const grupos = agruparParadasPorCliente([
      n(p('b', 3, 'López Limpieza', 'Av. Mitre 1234')),
      n(p('k', 2, 'Kiosco Pasaje', 'San Martín 90')),
      n(p('a', 1, 'López Limpieza', 'Av. Mitre 1234')),
    ])
    expect(grupos.map((g) => g.miembros.map((m) => m.parada.id))).toEqual([['a', 'b'], ['k']])
  })

  it('ignora acentos, mayúsculas, puntuación y espacios de más', () => {
    const a = p('a', 1, 'Lopez  LIMPIEZA', 'av mitre 1234')
    const b = p('b', 2, 'López Limpieza', 'Av. Mitre, 1234')
    expect(claveDeVisita(a)).toBe(claveDeVisita(b))
  })

  it('el mismo cliente en otra dirección, o otro cliente en la misma dirección, no se agrupan', () => {
    const grupos = agruparParadasPorCliente([
      n(p('a', 1, 'López', 'Mitre 1')), n(p('b', 2, 'López', 'Mitre 2')), n(p('c', 3, 'Pérez', 'Mitre 1')),
    ])
    expect(grupos).toHaveLength(3)
  })

  it('sin dirección no agrupa: cada parada es su propia visita', () => {
    expect(agruparParadasPorCliente([n(p('a', 1, 'López', '')), n(p('b', 2, 'López', ''))])).toHaveLength(2)
  })

  it('cuenta los cerrados (entregado o no entregado)', () => {
    const [g] = agruparParadasPorCliente([
      n(p('a', 1, 'L', 'D', EstadoParada.NoEntregado)), n(p('b', 2, 'L', 'D', EstadoParada.Pendiente)),
    ])
    expect(g.cerrados).toBe(1)
    expect(g.completo).toBe(false)
  })
})

describe('enEspera', () => {
  const grupo = (e1: number, e2: number) => agruparParadasPorCliente([n(p('a', 1, 'L', 'D', e1)), n(p('b', 2, 'L', 'D', e2))])[0]
  it('el 1 nunca espera; el 2 espera mientras el 1 esté pendiente', () => {
    const g = grupo(EstadoParada.Pendiente, EstadoParada.Pendiente)
    expect(enEspera(g, 'a')).toBe(false)
    expect(enEspera(g, 'b')).toBe(true)
  })
  it.each([EstadoParada.Entregado, EstadoParada.NoEntregado])('el 2 se habilita al cerrar el 1 (estado %s)', (estado) => {
    expect(enEspera(grupo(estado, EstadoParada.Pendiente), 'b')).toBe(false)
  })
})
