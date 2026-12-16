// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { middleware } from '@/middleware'

function peticio(ruta: string) {
  return middleware(new NextRequest(`http://localhost${ruta}`))
}

describe('middleware sense sessió', () => {
  it('deixa passar les rutes de cron, que validen CRON_SECRET elles mateixes', async () => {
    const res = await peticio('/api/cron/purge-login-attempts')
    expect(res.headers.get('x-middleware-next')).toBe('1')
  })

  it('retorna 401 a la resta de l\'API', async () => {
    const res = await peticio('/api/animals')
    expect(res.status).toBe(401)
  })

  it('redirigeix les pàgines al login', async () => {
    const res = await peticio('/animals')
    expect(res.status).toBe(307)
    expect(res.headers.get('location')).toBe('http://localhost/login')
  })
})
