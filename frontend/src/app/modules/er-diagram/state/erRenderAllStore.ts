import { create } from 'zustand'

/**
 * Con muchas tablas el lienzo solo dibuja las que se ven (React Flow `onlyRenderVisibleElements`). Para
 * exportar la imagen completa hay que dibujarlas todas un momento: `withAllRendered` lo activa mientras dura.
 */
export const useErRenderAll = create<{ all: boolean }>(() => ({ all: false }))

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()))

export async function withAllRendered<T>(job: () => Promise<T>): Promise<T> {
  useErRenderAll.setState({ all: true })
  try {
    // Dos fotogramas: React pinta las tablas que faltaban y el navegador calcula su tamaño.
    await nextFrame()
    await nextFrame()
    return await job()
  } finally {
    useErRenderAll.setState({ all: false })
  }
}
