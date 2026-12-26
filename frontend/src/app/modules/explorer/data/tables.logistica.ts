import type { TableSpec } from '../types/catalog.types'
import { dinero, entero, esquema, estado, fecha, momento, texto } from './spec.es'
import { col } from './spec.helpers'

const { tabla, id, fk } = esquema('logistica')

/** Logística: rutas entre almacenes (origen y destino a la misma tabla), categorías jerárquicas y devoluciones. */
export const LOGISTICA_TABLES: TableSpec[] = [
  tabla('paises', 12, 'Países donde se opera', [id('paises'), texto('nombre', 80), texto('codigo_iso', 2)]),
  tabla('ciudades', 340, 'Ciudades', [id('ciudades'), fk('pais_id', 'paises'), texto('nombre', 80)]),
  tabla('almacenes', 18, 'Almacenes y centros de distribución', [id('almacenes'), fk('ciudad_id', 'ciudades'), fk('almacen_principal_id', 'almacenes', true), texto('nombre'), entero('capacidad_m3')]),
  tabla('proveedores', 260, 'Proveedores de mercadería', [id('proveedores'), fk('ciudad_id', 'ciudades'), texto('razon_social', 200), texto('ruc', 11)]),
  tabla('categorias', 95, 'Categorías de producto (árbol)', [id('categorias'), fk('padre_id', 'categorias', true), texto('nombre')]),
  tabla('productos', 12_400, 'Productos', [
    id('productos'), fk('categoria_id', 'categorias'), fk('proveedor_id', 'proveedores'), texto('sku', 30), texto('nombre', 200),
    col('peso_kg', 'numeric(8,3)'), dinero('precio'),
  ]),
  tabla('stock', 98_000, 'Existencias por almacén', [id('stock'), fk('almacen_id', 'almacenes'), fk('producto_id', 'productos'), entero('cantidad'), entero('minimo')], { uniques: [['almacen_id', 'producto_id']] }),
  tabla('clientes', 8_900, 'Clientes empresa', [id('clientes'), fk('ciudad_id', 'ciudades'), texto('razon_social', 200), texto('ruc', 11)]),
  tabla('pedidos', 160_000, 'Pedidos de clientes', [id('pedidos'), fk('cliente_id', 'clientes'), fk('almacen_id', 'almacenes'), estado('registrado'), momento('registrado_en'), fecha('entrega_estimada')]),
  tabla('pedido_items', 640_000, 'Líneas de cada pedido', [id('pedido_items'), fk('pedido_id', 'pedidos'), fk('producto_id', 'productos'), entero('cantidad'), dinero('precio_unitario')]),
  tabla('transportistas', 25, 'Empresas de transporte', [id('transportistas'), texto('razon_social', 200)]),
  tabla('vehiculos', 210, 'Flota de vehículos', [id('vehiculos'), fk('transportista_id', 'transportistas'), texto('placa', 10), col('capacidad_kg', 'integer')]),
  tabla('conductores', 340, 'Conductores', [id('conductores'), fk('transportista_id', 'transportistas'), texto('nombres'), texto('licencia', 15)]),
  tabla('rutas', 120, 'Rutas entre almacenes', [id('rutas'), fk('origen_id', 'almacenes'), fk('destino_id', 'almacenes'), entero('distancia_km')]),
  tabla('envios', 145_000, 'Envíos despachados', [
    id('envios'), fk('pedido_id', 'pedidos'), fk('ruta_id', 'rutas', true), fk('vehiculo_id', 'vehiculos'), fk('conductor_id', 'conductores'),
    estado('en_preparacion'), momento('despachado_en', true), momento('entregado_en', true),
  ]),
  tabla('envio_items', 600_000, 'Qué va en cada envío', [id('envio_items'), fk('envio_id', 'envios'), fk('pedido_item_id', 'pedido_items'), entero('cantidad')]),
  tabla('incidencias', 3_100, 'Problemas durante el envío', [id('incidencias'), fk('envio_id', 'envios'), fk('reportado_por_id', 'conductores', true), texto('tipo', 30), texto('detalle', 500)]),
  tabla('devoluciones', 7_800, 'Productos devueltos', [id('devoluciones'), fk('pedido_item_id', 'pedido_items'), fk('envio_id', 'envios', true), entero('cantidad'), texto('motivo', 300)]),
]
