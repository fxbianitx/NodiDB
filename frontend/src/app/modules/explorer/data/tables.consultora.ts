import type { TableSpec } from '../types/catalog.types'
import { booleano, dinero, entero, esquema, estado, fecha, momento, texto } from './spec.es'
import { col } from './spec.helpers'

const { tabla, id, fk } = esquema('consultora')

/**
 * Consultora de software. Incluye un ciclo de 4 tablas:
 * empleados → equipos → proyectos → areas → empleados (areas.director_id).
 * La FK que cierra el ciclo es opcional (NULL): si no, no se podría insertar la primera fila.
 */
export const CONSULTORA_TABLES: TableSpec[] = [
  tabla('sedes', 5, 'Oficinas de la consultora', [id('sedes'), texto('nombre'), texto('ciudad', 80)]),
  tabla('cargos', 22, 'Puestos de trabajo', [id('cargos'), texto('nombre'), dinero('sueldo_base')]),
  // --- Ciclo de 4 tablas ---
  tabla('areas', 8, 'Áreas de negocio; cada una tiene un director', [
    id('areas'), fk('director_id', 'empleados', true), texto('nombre'), dinero('presupuesto'),
  ]),
  tabla('proyectos', 140, 'Proyectos de cada área', [
    id('proyectos'), fk('area_id', 'areas'), fk('cliente_id', 'clientes'), texto('nombre'), fecha('inicio'), fecha('fin', true), estado('activo'),
  ]),
  tabla('equipos', 310, 'Equipos que trabajan en un proyecto', [id('equipos'), fk('proyecto_id', 'proyectos'), texto('nombre', 80)]),
  tabla('empleados', 1_200, 'Personal; cada empleado pertenece a un equipo', [
    id('empleados'), fk('equipo_id', 'equipos'), fk('cargo_id', 'cargos'), fk('sede_id', 'sedes'),
    texto('nombres'), texto('apellidos'), texto('correo', 200), fecha('fecha_ingreso'),
  ], { uniques: [['correo']] }),
  // --- Resto del esquema ---
  tabla('clientes', 95, 'Empresas cliente', [id('clientes'), texto('razon_social', 200), texto('ruc', 11), texto('pais', 60)], { uniques: [['ruc']] }),
  tabla('contactos', 260, 'Personas de contacto del cliente', [id('contactos'), fk('cliente_id', 'clientes'), texto('nombre'), texto('correo', 200)]),
  tabla('contratos', 180, 'Contratos firmados por proyecto', [
    id('contratos'), fk('proyecto_id', 'proyectos'), dinero('monto'), fecha('firmado_en'), texto('moneda', 3),
  ], { uniques: [['proyecto_id']] }),
  tabla('facturas', 2_400, 'Facturas emitidas por contrato', [
    id('facturas'), fk('contrato_id', 'contratos'), texto('numero', 20), dinero('total'), fecha('emitida'), booleano('pagada'),
  ]),
  tabla('tareas', 48_000, 'Tareas de cada proyecto', [
    id('tareas'), fk('proyecto_id', 'proyectos'), fk('asignado_id', 'empleados', true), fk('padre_id', 'tareas', true),
    texto('titulo', 200), estado('pendiente'), entero('estimacion_horas', true),
  ]),
  tabla('registro_horas', 410_000, 'Horas trabajadas por empleado y tarea', [
    id('registro_horas'), fk('empleado_id', 'empleados'), fk('tarea_id', 'tareas'), fecha('dia'), col('horas', 'numeric(4,2)'), momento('creado_en'),
  ]),
  tabla('habilidades', 75, 'Tecnologías y habilidades', [id('habilidades'), texto('nombre', 60)]),
  tabla('empleado_habilidades', 5_300, 'Habilidades de cada empleado', [
    id('empleado_habilidades'), fk('empleado_id', 'empleados'), fk('habilidad_id', 'habilidades'), entero('nivel'),
  ], { uniques: [['empleado_id', 'habilidad_id']] }),
  tabla('vacaciones', 3_100, 'Solicitudes de vacaciones', [
    id('vacaciones'), fk('empleado_id', 'empleados'), fk('aprobado_por', 'empleados', true), fecha('desde'), fecha('hasta'), estado('solicitada'),
  ]),
]
