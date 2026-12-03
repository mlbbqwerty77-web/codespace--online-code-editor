import { describe, expect, it } from 'vitest'
import request from 'supertest'
import { app } from './app.js'

describe('CodeSpace API', () => {
  it('returns health status', async () => {
    const response = await request(app).get('/api/health')
    expect(response.status).toBe(200)
    expect(response.body).toEqual({ success: true, data: { status: 'ok' } })
  })

  it('rejects project access without authentication', async () => {
    const response = await request(app).get('/api/projects')
    expect(response.status).toBe(401)
  })
})
