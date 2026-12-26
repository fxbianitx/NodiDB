import type { TableSpec } from '../types/catalog.types'
import { booleano, dinero, entero, esquema, estado, fecha, momento, texto } from './spec.es'
import { col } from './spec.helpers'

const { tabla, id, fk } = esquema('escuela')

/** Universidad: prerrequisitos (dos FKs a la misma tabla), jefes de departamento y matrículas. */
export const ESCUELA_TABLES: TableSpec[] = [
  tabla('edificios', 9, 'Edificios del campus', [id('edificios'), texto('nombre'), texto('codigo', 5)]),
  tabla('aulas', 160, 'Aulas y laboratorios', [id('aulas'), fk('edificio_id', 'edificios'), texto('codigo', 10), entero('capacidad'), booleano('es_laboratorio')]),
  tabla('departamentos', 14, 'Departamentos académicos', [id('departamentos'), fk('jefe_id', 'profesores', true), texto('nombre')]),
  tabla('profesores', 620, 'Docentes', [
    id('profesores'), fk('departamento_id', 'departamentos'), fk('mentor_id', 'profesores', true),
    texto('nombres'), texto('apellidos'), texto('grado', 30), fecha('fecha_contrato'),
  ]),
  tabla('carreras', 38, 'Carreras profesionales', [id('carreras'), fk('departamento_id', 'departamentos'), texto('nombre'), entero('ciclos')]),
  tabla('cursos', 1_150, 'Cursos del plan de estudios', [id('cursos'), fk('carrera_id', 'carreras'), texto('codigo', 10), texto('nombre'), entero('creditos'), entero('ciclo')]),
  tabla('prerrequisitos', 1_900, 'Curso que hay que aprobar antes de llevar otro', [
    id('prerrequisitos'), fk('curso_id', 'cursos'), fk('requisito_id', 'cursos'),
  ], { uniques: [['curso_id', 'requisito_id']] }),
  tabla('periodos', 24, 'Semestres académicos', [id('periodos'), texto('nombre', 10), fecha('inicio'), fecha('fin'), booleano('activo')]),
  tabla('secciones', 6_800, 'Grupos de un curso en un periodo', [
    id('secciones'), fk('curso_id', 'cursos'), fk('periodo_id', 'periodos'), fk('profesor_id', 'profesores'),
    fk('aula_id', 'aulas', true), texto('horario', 60), entero('vacantes'),
  ]),
  tabla('estudiantes', 21_500, 'Estudiantes matriculados alguna vez', [
    id('estudiantes'), fk('carrera_id', 'carreras'), fk('tutor_id', 'profesores', true),
    texto('codigo', 12), texto('nombres'), texto('apellidos'), texto('correo', 200), fecha('fecha_ingreso'),
  ], { uniques: [['codigo']] }),
  tabla('matriculas', 310_000, 'Inscripción de un estudiante en una sección', [
    id('matriculas'), fk('estudiante_id', 'estudiantes'), fk('seccion_id', 'secciones'), estado('inscrito'), momento('inscrito_en'),
  ]),
  tabla('evaluaciones', 41_000, 'Exámenes y trabajos de cada sección', [
    id('evaluaciones'), fk('seccion_id', 'secciones'), texto('nombre', 80), col('peso', 'numeric(5,2)'), fecha('fecha'),
  ]),
  tabla('calificaciones', 1_850_000, 'Nota de cada estudiante en cada evaluación', [
    id('calificaciones'), fk('matricula_id', 'matriculas'), fk('evaluacion_id', 'evaluaciones'), col('nota', 'numeric(4,2)', { null: true }),
  ]),
  tabla('asistencias', 4_200_000, 'Asistencia por clase', [id('asistencias'), fk('matricula_id', 'matriculas'), fecha('fecha'), booleano('presente', 'true')]),
  tabla('becas', 18, 'Tipos de beca', [id('becas'), texto('nombre'), col('porcentaje', 'numeric(5,2)')]),
  tabla('estudiante_becas', 2_300, 'Becas otorgadas', [
    id('estudiante_becas'), fk('estudiante_id', 'estudiantes'), fk('beca_id', 'becas'), fk('periodo_id', 'periodos'), dinero('monto'),
  ]),
]
