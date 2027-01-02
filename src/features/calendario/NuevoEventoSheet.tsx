import React, { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { Check } from 'lucide-react-native'
import { marcaDeContorno, radii, space, typeScale, useColors } from '@/libs/theme'
import { BottomSheet, Button, Field, Notice, Segmented, enmascararHora, pesoSemibold } from '@/core/ui/fw'
import { useCrearEvento } from '@/libs/api-client/calendario'
import { useAuthStore } from '@/core/auth/store/auth.store'
import { hasCapability } from '@/core/auth/lib/capabilities'
import { mensajeDelServidor } from '@/features/compras/lib/mensaje-error'
import { leerDecimal } from '@/core/utils/numero'
import { Cuerpo } from './Cuerpo'
import { SelectorDia } from './SelectorDia'
import { ElegirCliente } from './ElegirCliente'
import type { FormularioTarea } from './tarea'
import { DIAS_SEMANA, MAX_DESCRIPCION, MAX_TITULO, TIPOS_MANUALES, diaDeLaSemana, esHoraValida, textoDeVisibilidad, textoSemanal, type TipoManual } from './presentacion'

export interface Precarga {
  titulo: string
  descripcion?: string
  /** Número de la venta de la que viene ("A00421"). */
  origen?: string
  /** Id de esa venta: el evento queda vinculado ("agendado desde la venta A00421"). */
  ventaId?: string
}

interface Props {
  /** Día propuesto (YYYY-MM-DD). */
  fecha: string
  precarga?: Precarga | null
  onCerrar: () => void
  onCreado: (fecha: string) => void
}

/** Límites del servidor (EventoCalendario.MaxTitulo / MaxDescripcion). */

type Aviso = '0' | '1' | '3'
type Repite = 'no' | 'semanal' | 'mensual' | 'anual'
type Visibilidad = 'Personal' | 'Administracion'

/**
 * Lámina CalendarioEvento. Es personal. Con hora opcional ("HH:mm", sin hora = todo el día) y
 * "Se repite" semanal por días de la semana. "Agendar" desde una venta precarga el texto y deja el
 * evento vinculado a la venta (el servidor verifica que el usuario la pueda ver).
 */
export function NuevoEventoSheet({ fecha: inicial, precarga, onCerrar, onCreado }: Props) {
  const c = useColors()
  const crear = useCrearEvento()
  const [tipo, setTipo] = useState<TipoManual>('Manual')
  const [titulo, setTitulo] = useState((precarga?.titulo ?? '').slice(0, MAX_TITULO))
  const [descripcion, setDescripcion] = useState((precarga?.descripcion ?? '').slice(0, MAX_DESCRIPCION))
  const [fecha, setFecha] = useState(inicial)
  const [aviso, setAviso] = useState<Aviso>('1')
  const [hora, setHora] = useState('')
  const [repite, setRepite] = useState<Repite>('no')
  const [dias, setDias] = useState<number[]>([])
  const [monto, setMonto] = useState('')
  const [visibilidad, setVisibilidad] = useState<Visibilidad>('Personal')
  // Solo la gestión (CAP_VER_TESORERIA) crea eventos de Administración, como la web; el servidor decide igual.
  const puedeAdministracion = hasCapability(useAuthStore((s) => s.user?.permissions), 'CAP_VER_TESORERIA')
  const [cliente, setCliente] = useState<FormularioTarea['cliente']>(null)
  // Buscar clientes exige leerlos (MOD_CLIENTES): sin ese permiso el campo no se ofrece.
  const puedeElegirCliente = useAuthStore((s) => s.canDo('MOD_CLIENTES', 'read'))
  const [error, setError] = useState<string | null>(null)
  const montoNumero = leerDecimal(monto)
  const montoValido = monto.trim() === '' || montoNumero !== null
  const horaValida = esHoraValida(hora.trim())
  // Sin días elegidos, el del primer día del evento (lo mismo que hace el servidor).
  const diasElegidos = dias.length > 0 ? dias : [diaDeLaSemana(fecha)]

  const alternarDia = (valor: number) =>
    setDias(diasElegidos.includes(valor) ? diasElegidos.filter((d) => d !== valor) : [...diasElegidos, valor])

  const guardar = async () => {
    setError(null)
    try {
      await crear.mutateAsync({
        tipo,
        titulo: titulo.trim(),
        descripcion: descripcion.trim() || null,
        fechaInicio: fecha,
        avisarDiasAntes: Number(aviso),
        visibilidad: puedeAdministracion ? visibilidad : 'Personal',
        ...(montoNumero !== null ? { montoEstimado: montoNumero } : {}),
        ...(hora.trim() ? { hora: hora.trim() } : {}),
        ...(cliente ? { socioComercialId: cliente.id } : {}),
        ...(precarga?.ventaId ? { ventaId: precarga.ventaId } : {}),
        ...(repite === 'semanal'
          ? { recurrencia: { frecuencia: 'Semanal' as const, intervalo: 1, diasSemana: diasElegidos } }
          : repite === 'no'
            ? {}
            : { recurrencia: { frecuencia: repite === 'mensual' ? ('Mensual' as const) : ('Anual' as const), intervalo: 1 } }),
      })
      onCreado(fecha)
    } catch (e) {
      setError(mensajeDelServidor(e, 'No se pudo guardar el evento.'))
    }
  }

  return (
    <BottomSheet visible onClose={onCerrar} accessibilityLabel="Nuevo evento">
      <Cuerpo
        cabecera={
          <>
            <Text accessibilityRole="header" style={{ ...typeScale.titulo, color: c.text }}>Agendar</Text>
            <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{textoDeVisibilidad(puedeAdministracion ? visibilidad : 'Personal')}</Text>
            {precarga?.origen ? (
              <Notice tone="info">
                {precarga.ventaId
                  ? `Queda agendado desde la venta ${precarga.origen}: el título y la descripción ya están cargados.`
                  : `Viene de la venta ${precarga.origen}: el título y la descripción ya están cargados.`}
              </Notice>
            ) : null}
          </>
        }
        pie={
          <>
            {error ? <Notice tone="peligro">{error}</Notice> : null}
            <Button label="Guardar evento" disabled={!titulo.trim() || !horaValida || !montoValido} loading={crear.isPending} onPress={guardar} />
          </>
        }
      >
        <Text style={{ ...typeScale.secundario, ...pesoSemibold, color: c.text }}>Tipo de evento</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="Tipo de evento" style={{ gap: space[2] }}>
          {TIPOS_MANUALES.map((t) => {
            const activo = t.value === tipo
            return (
              <Pressable
                key={t.value}
                onPress={() => setTipo(t.value)}
                accessibilityRole="radio"
                accessibilityLabel={t.label}
                accessibilityState={{ checked: activo }}
                android_ripple={{ color: c.surface2 }}
                style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: space[3], borderRadius: radii.contorno, ...marcaDeContorno(c, activo) }}
              >
                {activo ? <Check size={18} color={c.text} strokeWidth={2.5} /> : null}
                <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{t.label}</Text>
              </Pressable>
            )
          })}
        </View>
        <Field label="Título" value={titulo} onChangeText={setTitulo} maxLength={MAX_TITULO} />
        {puedeElegirCliente ? <ElegirCliente opcional valor={cliente} onCambiar={setCliente} /> : null}
        <SelectorDia fecha={fecha} onCambiar={setFecha} />
        <Field
          label="Hora (opcional)"
          value={hora}
          onChangeText={(t) => setHora(enmascararHora(t))}
          placeholder="09:30"
          keyboardType="number-pad"
          maxLength={5}
          help="Sin hora, es de todo el día."
          error={horaValida ? undefined : 'Escribí la hora como 09:30.'}
        />
        <Text style={{ ...typeScale.secundario, ...pesoSemibold, color: c.text }}>Se repite</Text>
        <Segmented<Repite>
          accessibilityLabel="Se repite"
          value={repite}
          onChange={setRepite}
          options={[
            { value: 'no', label: 'Una vez' },
            { value: 'semanal', label: 'Todas las semanas' },
            { value: 'mensual', label: 'Todos los meses' },
            { value: 'anual', label: 'Todos los años' },
          ]}
        />
        {repite === 'semanal' ? (
          <>
            <View accessibilityLabel="Días de la semana" style={{ flexDirection: 'row', gap: space[1] }}>
              {DIAS_SEMANA.map((d) => {
                const activo = diasElegidos.includes(d.valor)
                return (
                  <Pressable
                    key={d.valor}
                    accessibilityRole="checkbox"
                    accessibilityLabel={d.largo}
                    accessibilityState={{ checked: activo }}
                    onPress={() => alternarDia(d.valor)}
                    android_ripple={{ color: c.surface2 }}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: radii.contorno,
                      ...marcaDeContorno(c, activo, c.surfaceAlt),
                      flexDirection: 'row',
                      gap: 2,
                    }}
                  >
                    {activo ? <Check size={14} color={c.text} strokeWidth={2.5} /> : null}
                    <Text style={{ ...typeScale.cuerpoDestacado, color: c.text }}>{d.corto}</Text>
                  </Pressable>
                )
              })}
            </View>
            <Text style={{ ...typeScale.secundario, color: c.textSecondary }}>{textoSemanal(diasElegidos)}</Text>
          </>
        ) : null}
        <Text style={{ ...typeScale.secundario, ...pesoSemibold, color: c.text }}>Avisarme</Text>
        <Segmented<Aviso>
          accessibilityLabel="Avisarme"
          value={aviso}
          onChange={setAviso}
          options={[
            { value: '0', label: 'El mismo día' },
            { value: '1', label: '1 día antes' },
            { value: '3', label: '3 días antes' },
          ]}
        />
        <Field label="Monto estimado (opcional)" prefijo="$" alignRight keyboardType="decimal-pad" placeholder="0,00" value={monto} onChangeText={setMonto} error={montoValido ? undefined : 'El monto no puede ser negativo.'} />
        <Field label="Descripción (opcional)" value={descripcion} onChangeText={setDescripcion} maxLength={MAX_DESCRIPCION} />
        {puedeAdministracion ? (
          <>
            <Text style={{ ...typeScale.secundario, ...pesoSemibold, color: c.text }}>Quién lo ve</Text>
            <Segmented<Visibilidad>
              accessibilityLabel="Quién lo ve"
              value={visibilidad}
              onChange={setVisibilidad}
              options={[
                { value: 'Personal', label: 'Solo yo' },
                { value: 'Administracion', label: 'Administración' },
              ]}
            />
          </>
        ) : null}
      </Cuerpo>
    </BottomSheet>
  )
}
