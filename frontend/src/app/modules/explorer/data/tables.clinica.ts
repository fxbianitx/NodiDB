import type { TableSpec } from '../types/catalog.types'
import { dinero, entero, esquema, estado, fecha, momento, texto } from './spec.es'

const { tabla, id, fk } = esquema('clinica')

/** Clínica: médicos con supervisor (autorrelación), citas con muchas FKs, recetas y facturación. */
export const CLINICA_TABLES: TableSpec[] = [
  tabla('sedes', 6, 'Sedes físicas de la clínica', [id('sedes'), texto('nombre'), texto('direccion', 200), texto('ciudad', 80)]),
  tabla('consultorios', 48, 'Consultorios de cada sede', [id('consultorios'), fk('sede_id', 'sedes'), texto('codigo', 10), entero('piso')]),
  tabla('especialidades', 22, 'Especialidades médicas', [id('especialidades'), texto('nombre'), texto('descripcion', 300, true)]),
  tabla('medicos', 140, 'Personal médico', [
    id('medicos'), fk('especialidad_id', 'especialidades'), fk('supervisor_id', 'medicos', true), fk('sede_id', 'sedes'),
    texto('nombres'), texto('apellidos'), texto('colegiatura', 20), fecha('fecha_ingreso'),
  ]),
  tabla('pacientes', 58_400, 'Pacientes registrados', [
    id('pacientes'), texto('documento', 15), texto('nombres'), texto('apellidos'), fecha('fecha_nacimiento'),
    texto('telefono', 30, true), texto('correo', 200, true), momento('registrado_en'),
  ], { uniques: [['documento']] }),
  tabla('historias_clinicas', 58_400, 'Una historia clínica por paciente', [
    id('historias_clinicas'), fk('paciente_id', 'pacientes'), fk('medico_responsable_id', 'medicos', true),
    texto('grupo_sanguineo', 3, true), texto('alergias', 500, true), momento('actualizada_en'),
  ], { uniques: [['paciente_id']] }),
  tabla('aseguradoras', 12, 'Compañías de seguros', [id('aseguradoras'), texto('nombre'), texto('ruc', 11)]),
  tabla('polizas', 31_200, 'Pólizas de seguro de los pacientes', [
    id('polizas'), fk('paciente_id', 'pacientes'), fk('aseguradora_id', 'aseguradoras'), texto('numero', 30), fecha('vigente_hasta'),
  ]),
  tabla('citas', 412_000, 'Citas programadas y atendidas', [
    id('citas'), fk('paciente_id', 'pacientes'), fk('medico_id', 'medicos'), fk('consultorio_id', 'consultorios'),
    fk('poliza_id', 'polizas', true), momento('programada_para'), estado('programada'), texto('motivo', 300, true),
  ]),
  tabla('enfermedades', 14_000, 'Catálogo CIE-10 (jerárquico)', [
    id('enfermedades'), fk('categoria_padre_id', 'enfermedades', true), texto('codigo', 8), texto('nombre', 300),
  ]),
  tabla('diagnosticos', 520_000, 'Diagnósticos emitidos en cada cita', [
    id('diagnosticos'), fk('cita_id', 'citas'), fk('enfermedad_id', 'enfermedades'), texto('observaciones', 500, true),
  ]),
  tabla('laboratorios', 85, 'Laboratorios farmacéuticos', [id('laboratorios'), texto('nombre'), texto('pais', 60)]),
  tabla('medicamentos', 3_400, 'Medicamentos disponibles', [
    id('medicamentos'), fk('laboratorio_id', 'laboratorios'), texto('nombre'), texto('presentacion', 80), dinero('precio'),
  ]),
  tabla('recetas', 300_000, 'Recetas emitidas', [id('recetas'), fk('cita_id', 'citas'), fk('medico_id', 'medicos'), momento('emitida_en')]),
  tabla('receta_items', 780_000, 'Medicamentos de cada receta', [
    id('receta_items'), fk('receta_id', 'recetas'), fk('medicamento_id', 'medicamentos'), texto('dosis', 120), entero('dias'),
  ]),
  tabla('facturas', 398_000, 'Facturas por atención', [
    id('facturas'), fk('cita_id', 'citas'), fk('paciente_id', 'pacientes'), fk('poliza_id', 'polizas', true),
    dinero('total'), dinero('cubierto_por_seguro'), estado('pendiente'), momento('emitida_en'),
  ]),
  tabla('pagos', 405_000, 'Pagos aplicados a facturas', [id('pagos'), fk('factura_id', 'facturas'), dinero('monto'), texto('metodo', 20), momento('pagado_en')]),
]
